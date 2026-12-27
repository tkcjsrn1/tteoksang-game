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
      assert.equal(await page.getByRole('button', { name: /학술제 운영자/ }).count(), 0, '정식 홈에 발표용 메뉴가 남아 있음');
      assert.equal(await page.getByRole('button', { name: '코드로 참가' }).count(), 1);
      await page.getByRole('button', { name: '설정', exact: true }).tap();
      const settings = page.getByRole('dialog', { name: '설정', exact: true });
      await settings.getByLabel('다크 모드', { exact: true }).check();
      await settings.getByLabel('글자 크게', { exact: true }).check();
      await settings.getByRole('button', { name: '닫기', exact: true }).tap();
      await fits(page, viewport.width);
      await page.getByRole('button', { name: '친구 방 만들기', exact: true }).tap();
      const friend = page.getByRole('dialog', { name: '친구 방 설정' });
      await friend.locator('.room-extra select').waitFor();
      assert.deepEqual(await friend.locator('.room-extra option').allTextContents(), ['8명', '20명', '40명', '80명']);
      assert.doesNotMatch(await friend.innerText(), /발표용 빠른 판|발표·시연/);
      await friend.getByRole('button', { name: '닫기', exact: true }).tap();
      await page.getByRole('button', { name: '혼자 연습 시작', exact: true }).tap();
      const solo = page.getByRole('dialog', { name: '혼자 연습 설정' });
      assert.doesNotMatch(await solo.innerText(), /발표용 빠른 판|발표·시연/);
      assert.ok(await solo.getByLabel('장 시간').isEnabled());
      assert.ok(await solo.getByLabel('라운드 수').isEnabled());
      await fits(page, viewport.width);
      await page.getByRole('dialog', { name: '혼자 연습 설정' }).getByRole('button', { name: '닫기', exact: true }).tap();
      await openRoom(page);
      await fits(page, viewport.width);
      const choices = page.locator('.predictions button');
      assert.equal(await choices.count(), 3);
      assert.ok(await choices.evaluateAll(buttons => buttons.every(b => b.scrollWidth <= b.clientWidth + 1 && b.clientHeight >= 44)), '예측 버튼 잘림 또는 터치 영역 부족');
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
    assert.ok(await page.locator('button.go').isDisabled(), '접속이 끊겼는데 주문 버튼이 활성 상태임');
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

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const phone = await mobile.newPage(); watch(phone);
  phone.setDefaultTimeout(5000);
  let silence: 'none' | 'after-welcome' | 'all' = 'none', joins = 0, orders = 0;
  let link: WebSocketRoute | undefined;
  await mobile.routeWebSocket('**/ws', ws => {
    link = ws;
    const server = ws.connectToServer();
    ws.onMessage(raw => {
      const type = JSON.parse(raw.toString()).t;
      if (type === 'order') orders++;
      server.send(raw);
    });
    server.onMessage(raw => {
      const type = JSON.parse(raw.toString()).t;
      if (type === 'welcome') joins++;
      if (silence === 'none' || (silence === 'after-welcome' && type === 'welcome')) ws.send(raw);
    });
  });
  const retry = phone.getByRole('button', { name: '지금 다시 연결' });
  await step('방 만들기 대기와 일시적 서버 오류를 알리고 다시 시도할 수 있다', phone, async () => {
    await phone.goto(base);
    await phone.getByRole('button', { name: '건너뛰기', exact: true }).tap();
    await phone.getByRole('button', { name: '혼자 연습 시작', exact: true }).tap();
    const start = phone.getByRole('button', { name: '이 설정으로 시작' });
    let release!: () => void;
    const wait = new Promise<void>(resolve => { release = resolve; });
    await phone.route('**/api/rooms', async route => { await wait; await route.fulfill({ status: 503 }); }, { times: 1 });
    try {
      await start.tap();
      await phone.getByRole('dialog').getByRole('status').waitFor();
      assert.ok(await start.isDisabled());
    } finally { release(); }
    await phone.getByRole('dialog').getByRole('alert').filter({ hasText: /다시 시도/ }).waitFor();
    await phone.route('**/api/rooms',route=>route.fulfill({status:429,headers:{'Retry-After':'12'}}),{times:1});
    await start.tap();
    await phone.getByRole('dialog').getByRole('alert').filter({hasText:'12초 뒤'}).waitFor();
    await start.tap();
    await phone.waitForURL(/#\/room\/\d{6}/);
  });
  await step('첫 입장 응답이 늦으면 안내하고 같은 자리로 다시 들어간다', phone, async () => {
    const room = GameRoom.create({ code: String(seq++), mode: 'friend', now: Date.now() });
    hub.rooms.set(room.s.code, room);
    silence = 'after-welcome';
    try {
      const entered = Date.now();
      await phone.goto(`${base}/#/room/${room.s.code}`);
      await retry.waitFor({ timeout: 7000 });
      console.log('    응답 지연 안내까지', Date.now() - entered, 'ms');
      await phone.screenshot({ path: path.join(out, 'mobile-first-connect.png') });
      silence = 'none';
      const retried = Date.now();
      await retry.tap();
      await phone.locator('.lobby').waitFor();
      console.log('    재시도부터 대기실 복귀까지', Date.now() - retried, 'ms');
      assert.equal(room.humans.length, 1, '재연결 때 참가자 추가됨');
    } finally { silence = 'none'; }
  });
  await step('잘못된 방 코드는 접속 지연과 구분한다', phone, async () => {
    await phone.goto(`${base}/#/room/000000`);
    await phone.getByText(/방을 찾을 수 없습니다/).waitFor();
    assert.equal(await retry.count(), 0);
    await phone.getByRole('button', { name: '처음으로', exact: true }).tap();
  });
  await step('재접속 후 방 화면을 받기 전에는 주문을 보내지 않는다', phone, async () => {
    const room = await openRoom(phone);
    await phone.getByRole('button', { name: /종목 보기/ }).first().tap();
    await phone.locator('#order-qty').fill('2');
    const before = joins;
    silence = 'after-welcome';
    try {
      const lost = Date.now();
      await link!.close();
      for (let i = 0; i < 100 && joins === before; i++) await phone.waitForTimeout(30);
      assert.ok(joins > before, '재접속이 시작되지 않음');
      console.log('    연결 종료부터 자동 재입장 요청까지', Date.now() - lost, 'ms');
      const submit = phone.locator('button.go');
      if (await submit.isEnabled()) await submit.tap();
      await phone.waitForTimeout(150);
      assert.equal(orders, 0, '복구 전의 오래된 화면에서 주문이 전송됨');
      await retry.waitFor();
      await phone.screenshot({ path: path.join(out, 'mobile-restoring.png') });
      silence = 'none';
      await retry.tap();
      await phone.getByText(/다시 연결됐어요/).waitFor();
      assert.equal(room.humans[0].fills.length, 0);
      await submit.tap();
      await phone.getByText(/체결 · 매수/).first().waitFor();
      assert.equal(room.humans[0].fills.length, 1);
    } finally { silence = 'none'; }
  });
  await step('연결이 열려 있어도 서버 응답이 멈추면 자동으로 복구한다', phone, async () => {
    const room = await openRoom(phone);
    const before = joins;
    silence = 'all';
    try {
      await retry.waitFor({ timeout: 16_000 });
      silence = 'none';
      await phone.getByText(/다시 연결됐어요/).waitFor({ timeout: 16_000 });
      assert.ok(joins > before);
      assert.equal(room.humans.length, 1);
    } finally { silence = 'none'; }
  });
  await step('기대 수준을 선택하면 휴대폰과 대형 화면의 채점·집계가 같다', phone, async () => {
    const now = Date.now();
    const room = GameRoom.create({ code: String(seq++), mode: 'friend', now, settings: { rounds: 3 },
      forcedArcs: ['nuvakan'], forced: { 'nu-1': 'pass' } });
    const me = room.join(null, now);
    const other = room.join(null, now);
    const third = room.join(null, now);
    room.start(now);
    room.predict(third.token, 'down', 70, now);
    room.predict(other.token, 'up', 90, now);
    hub.rooms.set(room.s.code, room);
    await phone.evaluate(({ code, token }) => localStorage.setItem(`tteoksang::room:${code}`, token), { code: room.s.code, token: me.token });
    await phone.goto(`${base}/#/room/${room.s.code}`);
    const match = phone.getByRole('button', { name: '기대 수준이다' });
    await match.tap();
    await match.and(phone.locator('[aria-pressed="true"]')).waitFor();
    await phone.screenshot({ path: path.join(out, 'mobile-prediction.png') });
    const big = await browser.newPage({ viewport: { width: 1920, height: 1080 } }); watch(big);
    try {
      await big.goto(`${base}/#/display/${room.s.code}`);
      await big.locator('.d-news h2').first().waitFor();
      assert.equal(await big.locator('.d-crowd').count(), 0);
      room.skipPhase(Date.now());
      await phone.locator('.list-head .live-dot').waitFor();
      room.skipPhase(Date.now());
      await phone.locator('.predict-result').waitFor();
      const verdict = await phone.locator('.predict-result').innerText();
      assert.match(verdict, /예측이 맞았어요/);
      assert.match(verdict, /3명 중 1명 정답/);
      assert.match(verdict, /기대 수준 1명/);
      assert.match(await big.locator('.d-crowd-note').innerText(), /기대 수준이다 · 1명 정답 \(33%\)/);
      assert.equal(await big.locator('.d-crowd-bar span').count(), 3);
      await phone.screenshot({ path: path.join(out, 'mobile-result.png') });
      await big.screenshot({ path: path.join(out, 'mobile-crowd.png') });
    } finally { await big.close(); }
  });
  await mobile.close();
} finally {
  await browser.close();
  await hub.close();
}
console.log(failures ? `모바일 검사 실패 ${failures}건` : '모바일 검사 통과');
process.exitCode = failures ? 1 : 0;
