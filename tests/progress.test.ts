import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialStanding } from '../shared/ranking';
import { rankedRoom, finalRecords } from '../server/src/ranked';
import { GameRoom } from '../server/src/room';
import { MemoryStore } from '../server/src/store';

test('튜토리얼은 쉬움 1라운드와 뉴스 하나로 끝나고 배당 약속·속보가 없다', () => {
  for (let seed=0;seed<30;seed++) {
    const room = GameRoom.create({code:'123456',mode:'solo',seed,now:0,settings:{tutorial:true}});
    const me = room.join(null,0);
    room.start(0);
    const v = room.view(me.token,'player',1);
    assert.deepEqual([v.totalRounds,v.level,v.stocks.length,v.tradeSeconds,v.dividend],[1,'easy',10,45,null]);
    assert.equal(room.s.plan.rounds[0].stages.length,1);
    assert.ok(!room.s.plan.arcIds.includes('dividend'));
    finish(room);
    assert.equal(room.s.round,1);
  }
});

const group = Array.from({length: 4}, (_,i) => ({
  account: {id: String(i), alias: '선수'+i, expires: Number.MAX_SAFE_INTEGER}, standing: initialStanding()
}));
function finish(room: GameRoom) {
  while (room.s.status !== 'finished') {
    const end = room.s.phaseEndsAt!;
    if (room.tick(end) === 'settled') room.beginRecap(end);
  }
  return finalRecords(room).entries.map(e => e.result);
}

test('전원 방치·혼자만 참여한 방은 승점과 배치에 포함되지 않는다', () => {
  for (const players of [0,1]) {
    const room = rankedRoom('123456', group, 0);
    if (players) room.predict(room.humans[0].token,'up',70,1);
    const results = finish(room);
    assert.ok(results.every(r => !r.rating));
    assert.equal(results[0].excluded, players ? 'alone' : 'idle');
  }
});

test('접속을 끊고 방치한 1위는 제외하고 실제 판단한 3명만 동점 처리한다', () => {
  const room = rankedRoom('123456', group, 0);
  for (const p of room.humans.slice(0,3)) {
    assert.ok(room.predict(p.token,'meet',70,1));
    p.cash -= 97;
  }
  const restored = new GameRoom(JSON.parse(JSON.stringify(room.s)));
  const records = finish(restored);
  assert.equal(records[3].rating, undefined);
  assert.equal(records[3].excluded, 'idle');
  assert.deepEqual(records.slice(0,3).map(r=>[r.rank,r.rating?.delta,r.rating?.games]),[[1,0,0],[1,0,0],[1,0,0]]);
  assert.equal(restored.leaderboard().length,3);
});

test('전원 관망만 누른 배치 다섯 판으로는 등급을 얻지 않는다', () => {
  const people = structuredClone(group);
  for(let game=0;game<5;game++){
    const room = rankedRoom('123456',people,0);
    for(const p of room.humans) assert.ok(room.observe(p.token,1));
    const rows = finish(room);
    rows.forEach((r,i) => {
      assert.equal(r.rating?.games,0);
      assert.equal(r.rating?.delta,0);
      people[i].standing = r.rating!;
    });
  }
});

test('주문 거절은 참여로 처리하지 않고, 접수 뒤 끊긴 사용자는 정산한다', () => {
  const room=rankedRoom('123456',group,0);
  const [a,b,c,d]=room.humans;
  assert.equal(room.observe('unknown',1),false);
  assert.ok(room.observe(a.token,1));
  const start=room.s.phaseEndsAt!;
  room.tick(start);
  const code=room.stocks[0].code;
  assert.equal(room.placeOrder(c.token,'bad',code,'buy',-1,start).ok,false);
  assert.ok(room.placeOrder(b.token,'order',code,'buy',1,start).ok);
  assert.ok(room.placeOrder(b.token,'sell',code,'sell',1,start).ok);
  assert.equal(room.observe(d.token,room.s.phaseEndsAt!),false);
  const rows=finish(new GameRoom(JSON.parse(JSON.stringify(room.s))));
  assert.deepEqual(rows.map(r=>r.rating?.delta),[32,-32,undefined,undefined]);
  assert.deepEqual(rows.map(r=>r.excluded),[undefined,undefined,'idle','idle']);
});

test('시즌 동점은 공동 순위, 상위 목록은 열 명까지', async () => {
  const store = new MemoryStore();
  const accounts = await Promise.all(Array.from({length:12},()=>store.accounts.register()));
  await store.records.save('match',accounts.map(({account},i)=>({id:account.id,result:{
    mode:'ranked',at:1,rank:1,players:4,returnBp:0,correct:1,answers:1,
    rating:{season:1,points:i<2?1200:1000,games:5,wins:0,delta:0}
  }})));
  const p = await store.records.profile(accounts[11].account,1,null);
  assert.equal(p.place,3);
  assert.deepEqual(p.best.map(r=>r.place),[1,1,3,3,3,3,3,3,3,3]);
});
