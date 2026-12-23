/* 운영판에서 겪은 동선을 390px 터치 화면으로 재현합니다. 시간만 건너뛰고 주문·정산은 실제 서버가 처리합니다. */
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { Hub } from '../server/src/hub';
import { GameRoom } from '../server/src/room';

const hub = new Hub({ staticDir: path.resolve('dist') });
const base = `http://127.0.0.1:${await hub.listen(0)}`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
page.setDefaultTimeout(6000);
const out = 'e2e-output/playtest';
mkdirSync(out, { recursive: true });
const errors: string[] = [];
page.on('pageerror', e => errors.push(e.message));
const check = (condition: boolean, name: string) => { if (!condition) errors.push(name); };
const shot = (name: string) => page.screenshot({ path: `${out}/${name}.png` });
const tab = async (name: string) => {
  await page.locator('.tabs button', { hasText: name }).tap();
};
const room = GameRoom.create({ mode: 'solo', code: '847312', seed: 8, now: Date.now(),
  settings: { level: 'easy', rounds: 5, trade: 45, stocks: 10 }, forcedArcs: ['semorium', 'dividend'] });
hub.rooms.set(room.s.code, room);
const buy = async (qty: number) => {
  await page.locator('.news button.ghost').first().tap();
  await page.locator('.favorite-toggle[aria-pressed=false]').first().tap();
  await page.locator('#order-qty').fill(String(qty));
  await page.locator('.go').tap();
  await page.locator('.toast').filter({ hasText: new RegExp('매수 ' + qty + '주') }).waitFor();
  await page.locator('.sheet-head button').first().tap();
};
try {
  await page.addInitScript(() => localStorage.setItem('tteoksang::tutorial', '1'));
  await page.goto(`${base}/#/room/${room.s.code}`);
  let cards = 0;
  for (let r = 1; r <= 5; r++) {
    await page.locator('.status').filter({ hasText: new RegExp('뉴스 확인.*' + r + '/5') }).waitFor();
    const choices = page.locator('.predictions');
    const visible = await choices.isVisible();
    const box = visible ? await choices.boundingBox() : null;
    check(!!box && box.y > 60 && box.y + box.height <= 781, r + 'R 예측이 첫 화면 밖에 있음');
    if (!visible) await tab('시장');
    await shot('news-' + r);
    await choices.locator('button').nth(1).tap();
    await choices.locator('button[aria-pressed=true]').waitFor();
    if (r === 2) {
      await tab('뉴스');
      check(await choices.locator('button[aria-pressed=true]').isVisible(), '뉴스 탭에서 예측 불가');
      await tab('시장');
    }
    room.skipPhase(Date.now());
    await page.locator('.list-head .live-dot').waitFor();
    if (r === 1 || r === 3) await buy(r === 1 ? 134 : 73);
    if (r === 2) {
      await page.locator('.mine button.row').first().tap();
      await page.locator('[data-s=sell]').tap();
      await page.locator('#order-qty').fill('67');
      await page.locator('.go').tap();
      await page.getByText(/체결 · 매도 67주/).first().waitFor();
      await page.locator('.sheet-head button').first().tap();
      await tab('내 자산');
      const sell = room.humans[0].fills.at(-1)!;
      const won = (n: number) => n.toLocaleString('ko-KR') + '원';
      assert.ok(sell.tax);
      await page.getByText('수수료 ' + won(sell.fee - sell.tax) + ' · 거래세 ' + won(sell.tax)).waitFor();
      await tab('시장');
    }
    if (room.currentRound?.cardId) {
      cards++;
      await page.locator('.card-box .seg button').first().tap();
      const result = page.getByRole('dialog', { name: '판단 결과' });
      await result.getByText('알겠어요').tap();
      await result.waitFor({ state: 'hidden' });
      await tab('내 자산');
      await tab('시장');
      check(!await result.isVisible(), r + 'R 닫은 결과 창이 다시 나타남');
      if (await result.isVisible()) await result.getByText('알겠어요').tap();
      else {
        await page.locator('.card-box').getByRole('button', { name: /다시 보기/ }).tap();
        await result.getByText('알겠어요').tap();
      }
    }
    if (r === 1) await tab('뉴스');
    if (r === 2) await tab('내 자산');
    room.skipPhase(Date.now());
    await page.locator('.recap-top').waitFor();
    if (r === 1) {
      const stock = page.locator('main .board button.row').filter({ hasText: '세모륨 열전지' }).first();
      if (!await stock.isVisible()) await page.getByText(/종목별 결과 전체/).tap();
      await stock.tap();
      const sheet = page.getByRole('dialog');
      await sheet.getByRole('button', { name: '10초봉' }).tap();
      await sheet.locator('.candle-info').getByText('40~45초 · 완성').waitFor();
      await sheet.getByRole('button', { name: '이전 봉' }).tap();
      await sheet.locator('.candle-info').getByText('30~40초 · 완성').waitFor();
      assert.match(await sheet.locator('.live-chart .chart-note').innerText(), /다른 업종 속보/);
      await page.locator('.toast').waitFor({ state: 'hidden' });
      await sheet.locator('svg.probe-area').scrollIntoViewIfNeeded();
      await shot('candles');
      await sheet.getByRole('button', { name: '닫기' }).tap();
    }
    if (r === 4) {
      check((await page.locator('.recap-top').innerText()).includes('타르멜') &&
        (await page.locator('.recap-top').innerText()).includes('세모륨'), '두 종목 중 일부 손익 누락');
      await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    }
    await page.locator('.recap-done .cta').tap();
  }
  assert.equal(cards, 3);
  await page.locator('.final').waitFor();
  const total = room.value(room.humans[0]).toLocaleString('ko-KR') + '원';
  assert.ok((await page.locator('.final-head').innerText()).includes(total));
  const again = page.getByRole('button', { name: '한 판 더', exact: true });
  const rect = await again.boundingBox();
  check(!!rect && rect.y >= 0 && rect.y + rect.height < 844, '재대전 버튼이 첫 화면 밖에 있음');
  check(await page.locator('.final').getByText(/군집 행동.*친구 대전/).count() > 0, '연습 모드 군집 행동 안내 누락');
  await shot('finish');
  assert.deepEqual(errors, []);
  await page.getByText('내 예측 복기', { exact: false }).first().tap();
  assert.equal(await page.locator('.prediction-review li').count(), 5);
  await page.locator('.journal-item').first().getByRole('button', { name: /봉으로 복습/ }).tap();
  const quiz = page.getByRole('dialog');
  await quiz.locator('.candle-quiz button').first().tap();
  await quiz.locator('.candle-quiz [role=status]').waitFor();
  await shot('review');
  await quiz.getByRole('button', { name: '닫기' }).tap();
  await again.tap();
  await page.waitForURL(url => url.hash.startsWith('#/room/') && !url.hash.endsWith(room.s.code));
  await page.locator('.news').first().waitFor();
  assert.deepEqual(errors, []);
  console.log('  ✓ 390px 5라운드 · 뉴스 진입 · 판단 결과 · 종목 손익 · 복기 · 재대전');

  const pro = hub.createRoom('solo', { seed: 8, settings: { level: 'pro', stocks: 60, trade: 45 }, forcedArcs: ['semorium', 'dividend'] });
  await page.goto(base);
  await page.goto(`${base}/#/room/${pro.s.code}`);
  await page.locator('.predictions').waitFor();
  pro.skipPhase(Date.now());
  await page.locator('.live-dot').waitFor();
  await page.locator('.news button.ghost').first().tap();
  const qty = page.locator('#order-qty'), go = page.locator('.go');
  for (const invalid of ['1.5', '-3', '1e2']) {
    await qty.fill(invalid);
    assert.ok(await go.isDisabled(), invalid + '를 다른 수량으로 해석하면 안 됨');
  }
  await page.locator('.kind button').last().tap();
  await page.locator('#order-limit').fill('15,000');
  await qty.fill('230');
  assert.ok(await go.isEnabled());
  await page.locator('.order-total').filter({ hasText: '예약금' }).waitFor();
  await page.locator('.sheet-head button').first().tap();
  console.log('  ✓ 실전 주문 입력 검증 및 지정가 예약금');
} catch (err) {
  await shot('failed');
  throw err;
} finally {
  await browser.close();
  await hub.close();
}
