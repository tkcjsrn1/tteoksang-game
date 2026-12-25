import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MemoryStore } from '../server/src/store';
import { RankQueue, finalRecords, rankedRoom } from '../server/src/ranked';
import { division, initialStanding, rate, seasonAt, seasonEnd, tier } from '../shared/ranking';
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

test('세부 단계 경계와 다음 단계까지의 점수',()=>{
  assert.equal(division(1000).name,'III');
  assert.equal(division(1166).left,1);
  assert.equal(division(1167).name,'II');
  assert.equal(division(1334).name,'I');
  assert.equal(division(2499).left,1);
  assert.equal(division(2500).left,0);
});

test('동일 두 계정의 세 번째 2인전 이후 자정까지 둘만 분리한다',async t=>{
  let now=Date.parse('2026-12-28T14:55:00Z');
  t.mock.method(Date,'now',()=>now);
  const store=new MemoryStore(), q=new RankQueue();
  const users=await Promise.all([1,2].map(async()=> (await store.accounts.register()).account));
  for(let i=0;i<3;i++) {
    const group=users.map(account=>({account,standing:initialStanding()}));
    const r=rankedRoom('125486',group,now-1000000);
    r.humans.forEach(p=>assert.ok(r.predict(p.token,'up',70,r.s.updatedAt)));
    r.humans[0].cash+=100;
    while(r.s.status!=='finished') if(r.tick(r.s.phaseEndsAt!)==='settled') r.beginRecap(r.s.updatedAt);
    const {match,entries}=finalRecords(r);
    assert.equal(entries[0].result.rating?.comparisons?.length,1);
    await store.records.save(match,entries);
    assert.equal((await store.records.duelLimits(users[0].id,now)).size,i===2?1:0);
  }
  let limited=false;
  for(const a of users) q.join(a,initialStanding(),seasonAt(now),m=>{if(m.t==='waiting'&&m.limited)limited=true;},await store.records.duelLimits(a.id,now));
  now+=60000;
  for(const a of users){q.ping(a.id); q.duel(a.id,true);}
  q.tick(now,()=>assert.fail('반복 대전'),now);
  assert.ok(limited);
  now+=240000;
  for(const a of users)q.ping(a.id);
  let count=0;
  q.tick(now,g=>{count=g.length;return '123456';},now);
  assert.equal(count,2);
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

test('전체 4명이 있어도 점수 조건에 맞는 대기 인원만 표시한다', t => {
  const now = Date.now();
  t.mock.method(Date,'now',()=>now);
  const q = new RankQueue(), counts:number[] = [];
  [500,1000,1500,2000].forEach((points,i)=>q.join({id:String(i),alias:'test',expires:now+120000},
    {...initialStanding(),points},seasonAt(now),m=>{if(m.t==='waiting') counts[i]=m.count;}));
  q.tick(now,()=>assert.fail(),now);
  assert.deepEqual(counts,[1,1,1,1]);
  q.tick(now,()=>assert.fail(),now+10000);
  assert.deepEqual(counts,[2,3,3,2]);
});

test('2인전은 서버 기준 60초 이후 두 명이 동의해야 하며 취소·재접속 시 동의가 남지 않는다', t => {
  const start = Date.now();
  let now = start;
  t.mock.method(Date,'now',()=>now);
  const queue = new RankQueue(), messages:ServerMsg[]=[];
  const join=(id:string)=>queue.join({id,alias:id,expires:start+200000},initialStanding(),seasonAt(start),m=>messages.push(m));
  join('a');join('b');
  const tick=()=>{queue.ping('a');queue.ping('b');queue.tick(now,()=>assert.fail('조기 매칭'),now);};
  for(now=start;now<start+60000;now+=10000) tick();
  now=start+59999;
  assert.equal(queue.duel('a',true),false);
  tick();
  now++;tick();
  assert.ok(messages.some(m=>m.t==='waiting' && m.canDuel));
  assert.ok(queue.duel('a',true));tick();
  assert.ok(queue.duel('a',false));assert.ok(queue.duel('b',true));tick();
  queue.cancel('b');join('b');
  assert.equal(queue.duel('b',true),false);
  assert.ok(queue.duel('a',true));
  for(let i=0;i<6;i++){now+=10000;tick();}
  assert.ok(queue.duel('b',true));
  queue.tick(now,group=>{
    const room=rankedRoom('123456',group,now);
    assert.equal(room.humans.length,2);
    assert.equal(room.config.maxPlayers,2);
    assert.equal(room.s.players.length,2);
    assert.ok(room.observe(room.humans[0].token,now));
    assert.ok(room.observe(room.humans[1].token,now));
    room.humans[0].cash-=100;
    room.s.status='finished';
    assert.deepEqual(finalRecords(room).entries.map(e=>e.result.rating?.delta),[-32,32]);
    return '123456';
  },now);
  assert.equal(messages.filter(m=>m.t==='matched').length,2);
});

test('4인 매칭이 성립하면 2인 허용자가 있어도 네 명이 함께 경기한다', t=>{
  const start = Date.now();
  let now=start;
  t.mock.method(Date,'now',()=>now);
  const q=new RankQueue();
  for(const id of ['a','b','c','d']) q.join({id,alias:id,expires:start+120000},initialStanding(),seasonAt(now),()=>{});
  now+=60000;
  for(const id of ['a','b','c','d']) q.ping(id);
  assert.ok(q.duel('a',true));
  assert.ok(q.duel('b',true));
  const sizes:number[]=[];
  q.tick(now,group=>{sizes.push(group.length);return '123456';});
  assert.deepEqual(sizes,[4]);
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
  assert.equal(p.history[0].trades,0);
  assert.equal(p.history[0].fees,0);
  assert.equal(p.history[0].tax,0);
  assert.equal(p.peaks[0].points,p.standing.points);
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
