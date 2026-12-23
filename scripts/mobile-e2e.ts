/* Chromium의 터치·모바일 뷰포트 검사입니다. Android 앱·Safari 실기기 검사와 구분합니다. */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Page, type WebSocketRoute } from 'playwright';
import { MODES } from '../shared/rules';
import { GameRoom } from '../server/src/room';
import { Hub } from '../server/src/hub';

MODES.solo.news = 1;
const hub = new Hub({ staticDir: path.resolve('dist') });
const port = await hub.listen(0), base = `http://127.0.0.1:${port}`;
const browser = await chromium.launch();
const out = path.resolve('e2e-output');
mkdirSync(out, { recursive: true });
let failures = 0, seq = 930000;
const errors: string[] = [];
async function step(name: string, page: Page, run: () => Promise<void>) {
  const before = errors.length;
  try {
    await run();
    assert.deepEqual(errors.slice(before), [], '브라우저 실행 오류');
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failures++;
    console.error(`  ✗ ${name}: ${e instanceof Error ? e.message : String(e)}`);
    await page.screenshot({ path: path.join(out, `mobile-${name.replace(/[^가-힣\w]+/g, '_')}.png`), fullPage: true }).catch(() => {});
  }
}
const watch = (page: Page) => page.on('pageerror', e => errors.push(e.message));
async function openRoom(page: Page) {
  const room = GameRoom.create({ code: String(seq++), mode: 'solo', now: Date.now(), seed: 9, forcedArcs: ['nuvakan', 'semorium'], settings: { level: 'pro', trade: 120 } });
  hub.rooms.set(room.s.code, room);
  await page.goto(`${base}/#/room/${room.s.code}`);
  await page.locator('.list-head .live-dot').waitFor({ timeout: 10_000 });
  return room;
}
async function fits(page: Page, width: number) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= width + 1, '가로 스크롤');
}

try {
  for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 412, height: 915 }]) {
    const ctx = await browser.newContext({ viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage(); watch(page);
    await step(`${viewport.width}px 터치·설정·큰 글자·가로 회전`, page, async () => {
      await page.goto(base);
      await page.getByRole('button', { name: '건너뛰기', exact: true }).tap();
      await page.getByRole('button', { name: '설정', exact: true }).tap();
      const settings = page.getByRole('dialog', { name: '설정', exact: true });
      await settings.getByLabel('다크 모드', { exact: true }).check();
      await settings.getByLabel('글자 크게', { exact: true }).check();
      await settings.getByRole('button', { name: '닫기', exact: true }).tap();
      await fits(page, viewport.width);
      await page.getByRole('button', { name: '혼자 연습 시작', exact: true }).tap();
      await fits(page, viewport.width);
      await page.getByRole('dialog', { name: '혼자 연습 설정' }).getByRole('button', { name: '닫기', exact: true }).tap();
      await openRoom(page);
      await fits(page, viewport.width);
      await page.getByRole('button', { name: /종목 보기/ }).first().tap();
      const sheet = page.getByRole('dialog');
      await sheet.getByRole('button', { name: '25%', exact: true }).tap();
      await sheet.locator('#order-qty').fill('2');
      await sheet.locator('button.go').tap();
      await page.getByText(/체결 · 매수/).first().waitFor();
      await page.screenshot({ path: path.join(out, `mobile-${viewport.width}-order.png`) });
      await page.goBack();
      await sheet.waitFor({ state: 'hidden' });
      await page.setViewportSize({ width: viewport.height, height: viewport.width });
      await fits(page, viewport.height);
      await page.getByRole('button', { name: '설정', exact: true }).tap();
      await settings.waitFor();
      assert.ok(await settings.evaluate(el => el.clientHeight >= el.scrollHeight - 1 || getComputedStyle(el).overflowY === 'auto'), '가로 화면에서 설정을 스크롤할 수 없음');
    });
    await ctx.close();
  }

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); watch(page);
  let blocked = false, active: WebSocketRoute | undefined, dropAck = false;
  const requests: string[] = [];
  await ctx.routeWebSocket('**/ws', ws => {
    if (blocked) { void ws.close(); return; }
    active = ws;
    const server = ws.connectToServer();
    ws.onMessage(raw => { const m = JSON.parse(raw.toString()); if (m.t === 'order') requests.push(m.requestId); server.send(raw); });
    server.onMessage(raw => { if (dropAck && JSON.parse(raw.toString()).t === 'ack') return; ws.send(raw); });
  });
  await step('설정에서 뒤로가면 게임을 나가지 않고 설정만 닫힌다', page, async () => {
    await page.goto(base);
    await page.getByRole('button', { name: '건너뛰기', exact: true }).tap();
    await openRoom(page);
    const here = page.url();
    await page.getByRole('button', { name: '설정', exact: true }).tap();
    await page.getByRole('dialog', { name: '설정', exact: true }).waitFor();
    await page.goBack();
    assert.equal(page.url(), here, '설정에서 뒤로가기를 누르니 홈으로 나감');
    await page.getByRole('dialog', { name: '설정', exact: true }).waitFor({ state: 'hidden' });
  });
  await step('연결 단절 중 누른 주문을 재접속 뒤 실행하지 않는다', page, async () => {
    const room = await openRoom(page);
    await page.getByRole('button', { name: /종목 보기/ }).first().tap();
    await page.locator('#order-qty').fill('2');
    blocked = true; await active!.close();
    await page.locator('.offline').waitFor();
    await page.locator('button.go').tap();
    blocked = false;
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await page.locator('.offline').waitFor({ state: 'hidden', timeout: 5000 });
    await page.waitForTimeout(300);
    assert.equal(room.humans[0].fills.length, 0, '연결이 없을 때 누른 주문이 재접속 뒤 체결됨');
    assert.equal(requests.length, 0, '새 오프라인 주문을 자동 재전송함');
  });
  await step('기기의 연결 표시가 틀려도 실제 서버 연결이 살아 있으면 주문할 수 있다', page, async () => {
    const room = await openRoom(page);
    await page.getByRole('button', { name: /종목 보기/ }).first().tap();
    await page.locator('#order-qty').fill('2');
    await page.evaluate(() => Object.defineProperty(navigator, 'onLine', { configurable: true, value: false }));
    try {
      await page.locator('button.go').tap();
      await page.locator('.toast').waitFor({ timeout: 5000 });
      assert.equal(room.humans[0].fills.length, 1, '연결 추정값만 보고 정상 서버 연결의 주문을 차단함');
    } finally {
      await page.evaluate(() => Reflect.deleteProperty(navigator, 'onLine'));
    }
  });
  await step('체결 응답 유실 뒤 같은 요청을 재전송해도 매수는 한 번이다', page, async () => {
    blocked = false; dropAck = false; requests.length = 0;
    const room = await openRoom(page);
    await page.getByRole('button', { name: /종목 보기/ }).first().tap();
    await page.locator('#order-qty').fill('2');
    dropAck = true;
    await page.locator('button.go').tap();
    for (let i = 0; i < 50 && !room.humans[0].fills.length; i++) await page.waitForTimeout(20);
    assert.equal(room.humans[0].fills.length, 1, '첫 주문이 서버에 도착하지 않음');
    await active!.close(); dropAck = false;
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await page.locator('.offline').waitFor({ state: 'hidden', timeout: 5000 });
    await page.locator('.toast').waitFor({ timeout: 5000 });
    assert.equal(requests.length, 2, '보낸 주문의 응답 유실은 재시도해야 함');
    assert.equal(requests[0], requests[1], '요청 ID가 달라짐');
    assert.equal(room.humans[0].fills.length, 1, '중복 체결');
    assert.doesNotMatch(await page.locator('.toast').innerText(), /지정가 예약/, '시장가 재확인을 지정가 예약이라고 안내함');
  });
  await ctx.close();
} finally {
  await browser.close();
  await hub.close();
}
console.log(failures ? `모바일 검사 실패 ${failures}건` : '모바일 검사 통과');
process.exitCode = failures ? 1 : 0;
