/* 장중 시세 메시지(tick)를 화면 상태에 반영하는 계산을 확인합니다. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyBoard, applyTick, breakingScope, bucketCandles, candleInterval, intradayBp, viLeft, walletChange } from '../client/src/live';
import { GameRoom } from '../server/src/room';
import { buildJournal } from '../client/src/journal';

const T0 = 1_000_000;
test('10초봉은 보이는 시세만 사용하고 45초 장의 마지막 5초 봉도 마감 때 완성된다', () => {
  const ticks = [100, 120, 90, 104, 115, 110, 99, 98, 99, 108, 111, 115, 112];
  const [first, next] = bucketCandles(ticks, 10);
  assert.deepEqual([first.open, first.high, first.low, first.close], [100, 120, 90, 111]);
  assert.deepEqual([next.open, next.high, next.low, next.close], [111, 115, 111, 112]);
  assert.deepEqual(candleInterval(0, 12, 45), { start: 0, end: 10, complete: true });
  assert.deepEqual(candleInterval(1, 12, 45), { start: 10, end: 12, complete: false });
  assert.deepEqual(candleInterval(4, 44, 45), { start: 40, end: 44, complete: false });
  assert.deepEqual(candleInterval(4, 45, 45), { start: 40, end: 45, complete: true });
});
test('45초 원시 시세와 10초봉·일봉·매매일지를 대조한다. 결과 공개와 배당락을 구분한다', () => {
  const room = GameRoom.create({ code: '121212', mode: 'solo', now: T0, seed: 8,
    settings: { rounds: 5, trade: 45, stocks: 60 }, forcedArcs: ['semorium', 'dividend'] });
  const token = room.join(null, T0).token;
  room.start(T0);
  for (let r = 1; r <= 5; r++) {
    const start = room.s.phaseEndsAt!;
    room.tick(start);
    if (r === 3) assert.ok(room.placeOrder(token, 'hold', 'G06', 'buy', 73, start).ok);
    const end = room.s.phaseEndsAt!;
    room.tick(end);
    room.beginRecap(end);
    const view = room.view(token, 'player', end);
    for (const s of view.stocks) {
      const raw = room.s.live!.paths[s.code];
      assert.equal(raw.length, 46);
      assert.deepEqual(s.ticks, raw);
      const bars = bucketCandles(s.ticks!, 10);
      assert.equal(bars.length, 5);
      for (const [i, b] of bars.entries()) {
        const segment = raw.slice(10 * i, 10 * i + 11);
        assert.deepEqual([b.open, b.high, b.low, b.close], [segment[0], Math.max(...segment), Math.min(...segment), segment.at(-1)]);
      }
      const day = s.history.at(-1)!;
      assert.equal(day.basePrice, raw[0]);
      assert.equal(day.preClose, raw[45]);
      assert.equal(day.closePrice, s.price);
      assert.equal(day.high, Math.max(...raw, s.price));
      assert.equal(day.low, Math.min(...raw, s.price));
      if (r === 4 && s.code === 'G06') assert.equal(raw[0], s.history.at(-2)!.closePrice - 350);
    }
    if (r === 3) assert.equal(buildJournal(view)[0].close, room.s.prices.G06);
    room.tick(room.s.phaseEndsAt!);
  }
  for (const ticks of [[10, 10, 10], [10, 11, 12], [12, 11, 10]]) {
    const [c] = bucketCandles(ticks, 10);
    assert.deepEqual([c.open, c.high, c.low, c.close], [ticks[0], Math.max(...ticks), Math.min(...ticks), ticks[2]]);
  }
});

test('양봉이어도 장중 고가에 산 주식은 손실일 수 있다', () => {
  const room = GameRoom.create({ code: '121212', mode: 'solo', now: T0, seed: 26,
    settings: { trade: 45, stocks: 60 }, forcedArcs: ['semorium', 'dividend'] });
  const token = room.join(null, T0).token;
  room.start(T0);
  const start = room.s.phaseEndsAt!;
  room.tick(start);
  room.tick(start + 31000);
  const f = room.placeOrder(token, 'high', 'G07', 'buy', 1, start + 31001).fill!;
  const end = room.s.phaseEndsAt!;
  room.tick(end);
  room.beginRecap(end);
  const view = room.view(token, 'player', end);
  const d = room.s.history.G07[0];
  assert.deepEqual([d.basePrice, f.price, d.closePrice, f.fee], [7200, 7270, 7250, 8]);
  assert.equal(view.portfolio!.holdings[0].pnl, -28);
  assert.equal(buildJournal(view)[0].verdict, 'bad');
});

test('속보가 가리킨 종목과 같은 업종, 다른 업종은 구분한다', () => {
  assert.equal(breakingScope('G06', ['G06']), '이 종목');
  assert.equal(breakingScope('G24', ['G06']), '같은 업종');
  assert.equal(breakingScope('G02', ['G06']), '다른 업종');
});
function trading() {
  const room = GameRoom.create({ code: '313131', mode: 'solo', now: T0, seed: 9, forcedArcs: ['nuvakan', 'semorium'] });
  const tok = room.join(null, T0).token;
  room.start(T0);
  room.tick(room.s.phaseEndsAt!);
  const t = room.s.live!.startedAt;
  room.placeOrder(tok, 'b', 'G01', 'buy', 100, t);
  return { room, tok, t };
}

test('매수 원가를 원 단위로 보존하고 부분 매도·재매수·복구 뒤에도 시세 손익이 맞는다', () => {
  const { room, tok, t } = trading();
  const me = room.player(tok)!;
  const buy = (id: string, qty: number) => {
    const before = me.cash;
    assert.ok(room.placeOrder(tok, id, 'G01', 'buy', qty, t).ok);
    return before - me.cash;
  };
  let cost = 10_000_000 - me.cash + buy('add', 37);
  const check = (r: GameRoom, qty: number) => {
    const v = r.view(tok, 'player', t);
    const h = v.portfolio!.holdings[0];
    assert.equal(h.qty, qty);
    assert.equal(h.avgCost, Math.round(cost / qty));
    assert.equal(h.pnl, qty * h.price - cost);
    const price = h.price + 30;
    const tick = applyTick(v, { t: 'tick', round: 1, k: 2, prices: { G01: price } })!;
    assert.equal(tick.portfolio!.holdings[0].pnl, qty * price - cost);
  };
  check(room, 137);
  assert.ok(room.placeOrder(tok, 'part', 'G01', 'sell', 36, t).ok);
  cost -= Math.round(cost * 36 / 137);
  check(room, 101);
  cost += buy('again', 12);
  check(room, 113);
  const old = JSON.parse(JSON.stringify(room.s));
  check(new GameRoom(structuredClone(old)), 113);
  for (const p of old.players) if (p.holdings.G01) delete p.holdings.G01.cost;
  check(new GameRoom(old), 113);
  assert.ok(room.placeOrder(tok, 'all', 'G01', 'sell', 113, t).ok);
  cost = buy('new', 7);
  check(room, 7);
});

test('시세 메시지가 오면 종목 가격·장중 시세·내 평가액이 서버 화면과 같아진다', () => {
  const { room, tok, t } = trading();
  let v = room.view(tok, 'player', t);
  for (let k = 1; k <= 30; k++) {
    room.tick(t + k * 1000);
    const prices = Object.fromEntries(room.stocks.map(s => [s.code, room.markPrice(s.code)]));
    v = applyTick(v, { t: 'tick', round: room.s.round, k, prices })!;
  }
  const server = room.view(tok, 'player', t + 30_000);
  assert.deepEqual(v.stocks.map(s => [s.code, s.price, s.ticks]), server.stocks.map(s => [s.code, s.price, s.ticks]));
  assert.equal(v.portfolio!.value, server.portfolio!.value);
  assert.deepEqual(v.portfolio!.holdings, server.portfolio!.holdings);
  const g = v.stocks.find(s => s.code === 'G01')!;
  assert.equal(intradayBp(g), Math.round((g.price - g.openPrice) * 10000 / g.openPrice));
});

test('놓친 칸은 직전 값으로 채우고, 다른 라운드·다른 단계의 메시지는 무시한다', () => {
  const { room, tok, t } = trading();
  const v = room.view(tok, 'player', t);
  const g = v.stocks[0];
  const jumped = applyTick(v, { t: 'tick', round: room.s.round, k: 3, prices: { [g.code]: g.price + 50 } })!;
  const tk = jumped.stocks[0].ticks!;
  assert.equal(tk.length, 4);
  assert.deepEqual(tk.slice(0, 3), [g.price, g.price, g.price]);
  assert.equal(tk[3], g.price + 50);
  assert.equal(applyTick(v, { t: 'tick', round: room.s.round + 1, k: 1, prices: { [g.code]: 1 } }), v);
  assert.equal(applyTick({ ...v, phase: 'recap' }, { t: 'tick', round: room.s.round, k: 1, prices: { [g.code]: 1 } })!.stocks[0].price, g.price);
  assert.equal(applyTick(null, { t: 'tick', round: 1, k: 1, prices: {} }), null);
});

test('내 평가액의 수익률은 원 금액과 같은 시점의 평가액으로 계산한다(직전 라운드 순위표 값이 아님)', () => {
  const { room, tok, t } = trading();
  let v = room.view(tok, 'player', t);
  for (let k = 1; k <= 30; k++) {
    room.tick(t + k * 1000);
    const prices = Object.fromEntries(room.stocks.map(s => [s.code, room.markPrice(s.code)]));
    v = applyTick(v, { t: 'tick', round: room.s.round, k, prices })!;
  }
  const me = v.leaderboard.find(l => l.playerId === v.you.id)!;
  const w = walletChange(v, me);
  /* 원 금액과 수익률이 같은 평가액에서 나와야 부호와 크기가 맞습니다 */
  assert.equal(w.value, v.portfolio!.value);
  assert.equal(w.diff, v.portfolio!.value - v.startCash);
  assert.ok(Math.abs(w.pct - (w.value / v.startCash - 1) * 100) < 1e-9);
  /* 장중에 가격이 움직이면 순위표의 수익률(직전 정산 기준)과 달라질 수 있습니다 */
  if (v.portfolio!.value !== me.value) assert.notEqual(w.pct, me.returnPct);
  /* 포트폴리오가 없으면(관전 등) 순위표 값을 씁니다 */
  const noPf = walletChange({ ...v, portfolio: null }, me);
  assert.equal(noPf.value, me.value);
  assert.equal(noPf.pct, me.returnPct);
});

test('장중 순위는 시세와 같은 시점의 평가액으로 매겨진다(서버 순위표와 같다)', () => {
  const { room, tok, t } = trading();
  let v = room.view(tok, 'player', t);
  for (let k = 1; k <= 30; k++) {
    room.tick(t + k * 1000);
    const prices = Object.fromEntries(room.stocks.map(s => [s.code, room.markPrice(s.code)]));
    v = applyTick(v, { t: 'tick', round: room.s.round, k, prices, board: room.tickBoard() })!;
  }
  /* prevRank(직전 라운드 끝 순위)는 결과 화면에서만 쓰고, 결과 화면은 전체 화면을 새로 받으므로 장중에는 비교하지 않습니다 */
  const pick = (rows: typeof v.leaderboard) => rows.map(r => [r.playerId, r.value, r.rank]);
  assert.deepEqual(pick(v.leaderboard), pick(room.leaderboard()));
  const me = v.leaderboard.find(l => l.playerId === v.you.id)!;
  assert.equal(me.value, v.portfolio!.value, '내 순위 줄의 평가액과 내 평가액 칸이 같은 시점');
});

test('순위 다시 매기기: 평가액 큰 순서, 같으면 같은 순위, 목록에 없는 사람은 원래 값', () => {
  const row = (playerId: string, label: string, value: number) => ({ playerId, label, kind: 'human' as const, npcType: null, npcRule: null, connected: true, value, returnPct: 0, rank: 1, prevRank: 2 });
  const rows = [row('a', '가', 100), row('b', '나', 200), row('c', '다', 300)];
  const out = applyBoard(rows, [['a', 500], ['b', 300]], 100);
  assert.deepEqual(out.map(r => [r.playerId, r.value, r.rank]), [['a', 500, 1], ['b', 300, 2], ['c', 300, 2]]);
  assert.equal(out[0].returnPct, 400);
  assert.ok(out.every(r => r.prevRank === 2), '직전 라운드 순위는 그대로');
});

test('정산 중 순위는 내 평가액과 같은 공개 전 가격으로 매긴다', () => {
  const { room, tok } = trading();
  room.tick(room.s.phaseEndsAt!);
  assert.equal(room.s.phase, 'settling');
  const v = room.view(tok, 'player', room.s.phaseEndsAt!);
  const me = v.leaderboard.find(l => l.playerId === v.you.id)!;
  assert.equal(me.value, v.portfolio!.value);
  assert.deepEqual(v.leaderboard.map(r => r.rank), [...v.leaderboard].map(r => 1 + v.leaderboard.filter(x => x.value > r.value).length));
});

test('VI 남은 시간은 시세가 올 때마다 줄고, 다 지나면 안내가 사라진다', () => {
  const { room, tok, t } = trading();
  const v0 = room.view(tok, 'player', t);
  const code = v0.stocks[0].code;
  /* 서버가 k=0에 '5초 뒤 재개'로 보낸 화면이라고 둡니다 */
  let v = { ...v0, stocks: v0.stocks.map((s, i) => i === 0 ? { ...s, haltLeft: 5 } : s) };
  const tick = (k: number) => { v = applyTick(v, { t: 'tick', round: room.s.round, k, prices: Object.fromEntries(v.stocks.map(s => [s.code, s.price])) })!; };
  tick(2);
  assert.equal(v.stocks.find(s => s.code === code)!.haltLeft, 3);
  tick(2);
  assert.equal(v.stocks.find(s => s.code === code)!.haltLeft, 3, '같은 칸이 다시 와도 두 번 줄이지 않음');
  tick(5);
  assert.equal(v.stocks.find(s => s.code === code)!.haltLeft, undefined, '다 지나면 VI 안내에서 빠짐');
  assert.ok(v.stocks.slice(1).every(s => !s.haltLeft), '다른 종목은 그대로');
  assert.equal(viLeft(4, 3, 9), 0);
  assert.equal(viLeft(4, 3, 3), 4);
});
