/* 실제 PostgreSQL 연동 검증. 프로젝트 폴더의 임시 DB를 띄우거나, TEST_DATABASE_URL이 있으면 그것을 씁니다. */
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { Hub } from '../server/src/hub';
import { GameRoom } from '../server/src/room';
import { PostgresStore } from '../server/src/store';
import { createHash, randomUUID } from 'node:crypto';
import { seasonAt } from '../shared/ranking';

let url = process.env.TEST_DATABASE_URL ?? '';
let embedded: { stop(): Promise<void> } | null = null;
const dir = path.resolve('.pgdata');
before(async () => {
  if (url) return;
  const { default: EmbeddedPostgres } = await import('embedded-postgres');
  rmSync(dir, { recursive: true, force: true });
  const db = new EmbeddedPostgres({ databaseDir: dir, user: 'game', password: 'localtest', port: 54329, persistent: false, onLog: () => {} });
  await db.initialise(); await db.start(); await db.createDatabase('game');
  embedded = db;
  url = 'postgres://game:localtest@localhost:54329/game';
}, { timeout: 120000 });
after(async () => { if (embedded) { await embedded.stop(); rmSync(dir, { recursive: true, force: true }); } });

test('챌린지와 복구 코드는 DB 재시작 뒤에도 유지되며 한 번만 적용된다', async () => {
  const db = new PostgresStore(url);
  await db.init();
  const {account, recoveryKey, loginKey} = await db.accounts.register();
  const day = 20790;
  const test = {choice:'up',percent:50};
  try {
    const [a,b] = await Promise.all([db.records.daily.view(account.id,day,test),
      db.records.daily.view(account.id,day,{choice:'meet',percent:0})]);
    assert.ok(a?.result);
    assert.deepEqual(a,b);
    const second = new PostgresStore(url);
    try {
      await second.init();
      assert.deepEqual(await second.records.daily.view(account.id,day),a);
      const pair = await Promise.all([db.accounts.recover(recoveryKey),second.accounts.recover(recoveryKey)]);
      assert.equal(pair.filter(Boolean).length,1);
      assert.equal(await second.accounts.login(loginKey),null);
      const auth=pair.find(Boolean)!;
      const profile = await second.records.profile(auth.account,day*86400_000,null);
      assert.equal(profile.progress.weekDays,1);
      assert.equal(profile.progress.today,true);
      assert.equal(profile.progress.streak,1);
      for (const d of [day+1,day+2]) await second.records.daily.view(account.id,d,test);
      assert.equal((await second.records.daily.view(account.id,day+2))?.result?.streak,3);
      assert.equal((await second.records.daily.stats(account.id,day+4,day)).streak,0);
      assert.equal(await second.accounts.remove(account.id,createHash('sha256').update(auth.session).digest('hex'),auth.loginKey),true);
      assert.equal((await db.pool.query('SELECT * FROM daily_attempts WHERE account_id=$1',[account.id])).rowCount,0);
    } finally { await second.close(); }
  } finally { await db.close(); }
});

test('계정과 시즌 전적은 DB 재연결, 경기 중복 저장 뒤에도 유지된다', async () => {
  const first = new PostgresStore(url);
  await first.init();
  const {account, session, loginKey} = await first.accounts.register();
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const season = seasonAt(Date.now());
  const match = randomUUID();
  const row = {id:account.id, result:{mode:'ranked' as const, at:Date.now(), rank:1,players:4,returnBp:501,answers:5,correct:3,
    rating:{points:1490,games:5,wins:3,season,delta:40}}};
  try {
    assert.ok(await first.accounts.rename(account.id,hash(session),'은빛 수달 17'));
    await Promise.all([first.records.save(match,[row]), first.records.save(match,[row])]);
  } finally { await first.close(); }
  const second = new PostgresStore(url);
  try {
    await second.init();
    const login = await second.accounts.login(loginKey);
    assert.ok(login);
    assert.equal(await second.accounts.resolve(hash(session)),null);
    assert.equal(login.account.alias,'은빛 수달 17');
    const profile = await second.records.profile(login.account,Date.now(),null);
    assert.equal(profile.history.length,1);
    assert.equal(profile.progress.correct,3);
    assert.equal(profile.standing.points,1490);
    assert.ok(profile.place);
    assert.ok(profile.best.length);
    assert.equal(await second.accounts.remove(account.id,hash(login.session),loginKey),true);
    assert.equal((await second.pool.query('SELECT * FROM game_results WHERE account_id=$1',[account.id])).rowCount,0);
    assert.equal((await second.pool.query('SELECT * FROM game_standings WHERE account_id=$1',[account.id])).rowCount,0);
  } finally { await second.close(); }
});

test('방 상태 저장·복구, 정산과 주문 기록의 중복 방지', async () => {
  const store = new PostgresStore(url);
  await store.init();
  const room = GameRoom.create({ code: '777777', mode: 'friend', now: 1000, seed: 5, forcedArcs: ['nuvakan', 'semorium'] });
  const a = room.join(null, 1000).token; room.join(null, 1001);
  room.start(1002);
  room.tick(room.s.phaseEndsAt!);
  const t = room.s.phaseEndsAt! - 1;
  assert.equal(room.placeOrder(a, 'req-1', 'G01', 'buy', 10, t).ok, true);
  const pid = room.player(a)!.id;
  await store.recordOrder('777777', pid, 'x', {}).catch(() => {});
  await store.saveRoom(room.s);
  await store.recordOrder('777777', pid, 'req-1', { qty: 10 });
  await store.recordOrder('777777', pid, 'req-1', { qty: 10 });
  const loaded = await store.loadActive();
  const restored = new GameRoom(loaded.find(s => s.code === '777777')!);
  assert.equal(restored.player(a)!.holdings.G01?.qty, 10, '저장 후에도 시장가 체결을 유지');
  assert.equal(restored.player(a)!.fills.length, 1);
  const closeAt = restored.s.phaseEndsAt!;
  assert.equal(restored.tick(closeAt), 'settled');
  await store.saveSettlement('777777', 1, restored.s);

  const restarted = new Hub({ store, now: () => closeAt });
  await restarted.listen(0);
  try {
    const resumed = restarted.rooms.get('777777')!;
    const deadline = Date.now() + 3000;
    while (resumed.s.phase === 'settling' && Date.now() < deadline) await new Promise(r => setTimeout(r, 10));
    assert.equal(resumed.s.phase, 'recap', '저장된 정산 상태에서 결과 공개로 넘어감');
    assert.deepEqual(resumed.s.settled, [1]);
    assert.equal(resumed.player(a)!.holdings.G01?.qty, 10);
    assert.equal(resumed.player(a)!.fills.length, 1);
    assert.equal((await store.pool.query(`SELECT count(*)::int n FROM settlements WHERE room_code='777777'`)).rows[0].n, 1);
    assert.equal((await store.pool.query(`SELECT count(*)::int n FROM order_events WHERE room_code='777777' AND request_id='req-1'`)).rows[0].n, 1);
  } finally {
    await restarted.close();
  }
});

test('오래된 방 기록은 불러오지 않고 지운다', async () => {
  const store = new PostgresStore(url);
  await store.init();
  const room = GameRoom.create({ code: '888888', mode: 'solo', now: 1000, seed: 9 });
  room.join(null, 1000);
  room.start(1000);
  await store.saveRoom(room.s);
  /* 저장 시각을 이틀 전으로 돌려 둡니다 */
  await store.pool.query(`UPDATE rooms SET updated_at = now() - interval '2 days' WHERE code='888888'`);
  const day = 24 * 60 * 60 * 1000;
  const since = Date.now() - day;
  assert.equal((await store.loadActive(since)).some(s => s.code === '888888'), false, '오래된 방을 불러오면 안 됩니다');
  assert.equal((await store.loadActive()).some(s => s.code === '888888'), true, '기준을 안 주면 전부 불러옵니다');
  assert.ok(await store.sweep(since) >= 1);
  assert.equal((await store.pool.query(`SELECT count(*)::int n FROM rooms WHERE code='888888'`)).rows[0].n, 0, '지워져야 합니다');
  await store.close();
});
