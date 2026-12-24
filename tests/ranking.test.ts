import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MemoryStore } from '../server/src/store';
import { RankQueue, finalRecords, rankedRoom } from '../server/src/ranked';
import { initialStanding, rate, seasonAt, seasonEnd, tier } from '../shared/ranking';
import { GameRoom } from '../server/src/room';
import type { ServerMsg } from '../shared/types';

test('5판 배치와 등급 경계, 마스터 중 상위 100명, 한국 시간 시즌 경계', () => {
  const at = (points: number, place: number | null = null, games = 5) => tier({points,games,wins:0},place).name;
  assert.equal(at(3000,1,4),'배치 중');
  assert.deepEqual([0,499,500,1000,1500,2000,2500].map(n => at(n)), ['브론즈','브론즈','실버','골드','플래티넘','다이아몬드','마스터']);
  assert.equal(at(2499,1),'다이아몬드');
  assert.equal(at(2500,100),'챌린저');
  assert.equal(at(2500,101),'마스터');
  assert.equal(seasonAt(seasonEnd(1)-1),1);
  assert.equal(seasonAt(seasonEnd(1)),2);
  assert.equal(seasonEnd(2)-seasonEnd(1),56 * 86400_000);
});

test('각 상대와 비교하고 동점·몰빵·배치 가중치·최저점·강한 상대를 처리한다', () => {
  const results = (values: number[], games = 5, points = [1000,1000,1000,1000]) => {
    const players = values.map((value,i) => ({ value, points:points[i], games, wins:0 }));
    return players.map(me => rate(me, players, 1));
  };
  const normal = results([4,3,2,1]);
  assert.deepEqual(normal.map(r=>r.delta), [48,16,-16,-48]);
  assert.deepEqual(normal,results([999999,3,2,1]));
  assert.equal(results([4,3,2,1],4)[0].delta,96);
  assert.equal(results([4,4,2,1])[0].wins,0);
  assert.equal(results([4,4,2,1])[0].delta,32);
  assert.equal(results([1,1,1,1])[0].delta,0);
  assert.ok(results([4,3,2,1],5,[500,1500,1500,1500])[0].delta>48);
  assert.equal(results([1,2,3,4],5,[0,0,0,0])[0].points,0);
});

test('대기열은 중복 계정·취소·끊긴 연결을 배제하고 45초 뒤 점수 범위를 연다', t => {
  const start = Date.now();
  t.mock.method(Date,'now',()=>start);
  const queue = new RankQueue(), messages: ServerMsg[] = [];
  const join = (id: string, points=1000) => queue.join({id,alias:id,expires:start+60000},{...initialStanding(), points},
    seasonAt(start), m=>messages.push(m));
  assert.ok(join('a')); assert.equal(join('a'),false);
  join('b'); join('c'); join('d',3000);
  queue.tick(start,()=>assert.fail('점수 차이가 큼'),start);
  queue.cancel('d');
  queue.tick(start,()=>assert.fail(),start+13000);
  assert.equal(messages.filter(m=>m.t==='error').length,3);
  for (const id of ['a','b','c','d']) join(id,id==='d'?3000:1000);
  t.mock.method(Date,'now',()=>start+45000);
  for (const id of ['a','b','c','d']) queue.ping(id);
  queue.tick(start,group=>{assert.equal(group.length,4);return '123456';},start+45000);
  assert.equal(messages.filter(m=>m.t==='matched').length,4);
});

test('랭크는 네 사람만, 종료 뒤 복구해도 한 번만 기록하고 이전 시즌 칭호를 남긴다', async () => {
  const store = new MemoryStore();
  const group = await Promise.all([1,2,3,4].map(async()=>({account:(await store.accounts.register()).account, standing:initialStanding()})));
  const now = seasonEnd(1)-1500000;
  for (let game=0; game<5; game++) {
    const room = rankedRoom('867510',group,now+game);
    assert.equal(room.s.players.length,4);
    assert.equal(room.s.hostId,null);
    assert.equal(room.config.level,'pro');
    assert.throws(()=>finalRecords(room));
    room.humans[0].cash += 500;
    for (const p of room.humans) assert.ok(room.predict(p.token,'up',70,now+game));
    while(room.s.status!=='finished') {
      const end = room.s.phaseEndsAt!;
      if (room.tick(end)==='settled') room.beginRecap(end);
    }
    const {match,entries}=finalRecords(room);
    await store.records.save(match,entries);
    const replay=finalRecords(new GameRoom(JSON.parse(JSON.stringify(room.s))));
    await store.records.save(replay.match,replay.entries);
    for (const user of group) user.standing = await store.records.standing(user.account.id,1);
  }
  const winner = group[0].account;
  const p = await store.records.profile(winner, now, null);
  assert.equal(p.history.length,5);
  assert.equal(p.standing.wins,5);
  assert.equal(p.standing.games,5);
  assert.equal(p.place,1);
  assert.equal(p.best.length,4);
  assert.ok(p.standing.points>1000);
  const next = await store.records.profile(winner,seasonEnd(1),null);
  assert.equal(next.previous?.place,1);
  assert.deepEqual(next.standing, initialStanding());
  assert.equal(next.place,null);
  assert.ok(!JSON.stringify(next).includes(winner.id));
});

test('혼자 연습과 친구 대전은 계정 전적만 남기고 점수는 유지한다', async () => {
  const store = new MemoryStore();
  const {account} = await store.accounts.register();
  for (const mode of ['solo','friend'] as const) {
    const room = GameRoom.create({mode, now:1, code:'123456',seed:18});
    const player=room.player(room.join(null,1).token)!;
    player.accountId=account.id;
    if(mode==='friend') room.join(null,2);
    room.start(3);
    while(room.s.status!=='finished') {
      const end=room.s.phaseEndsAt!;
      if(room.tick(end)==='settled') room.beginRecap(end);
    }
    const {match,entries} = finalRecords(room);
    assert.equal(entries.length,1);
    assert.equal(entries[0].result.rating,undefined);
    await store.records.save(match,entries);
  }
  const p=await store.records.profile(account,1,null);
  assert.deepEqual(p.standing,initialStanding());
  assert.equal(p.history.length,2);
});
