import {invitationTitle} from '../shared/friends';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Hub} from '../server/src/hub';
import type {FriendsView} from '../shared/friends';
import {MemoryStore} from '../server/src/store';

test('수락한 친구끼리 끝낸 대전만 비교하고 저장 순서가 뒤집혀도 최근 순위는 유지한다',async()=>{
  const store=new MemoryStore(), friends=store.records.friends;
  const a=(await store.accounts.register()).account.id,b=(await store.accounts.register()).account.id;
  const run=(id:string,action='list',data={})=>friends.run(id,{action,...data},100,()=>false);
  const game={mode:'friend' as const,at:20,rank:1,players:4,returnBp:30,answers:1,correct:1};
  await store.records.save('2',[{id:a,result:game},{id:b,result:{...game,rank:3}}]);
  await store.records.save('1',[{id:a,result:{...game,at:10}},{id:b,result:{...game,at:10}}]);
  await store.records.save('3',[{id:a,result:{...game,at:30,mode:'ranked'}},{id:b,result:{...game,at:30,mode:'ranked'}}]);
  const code=(await run(a,'issue'))!.code;
  const sent=(await run(b,'request',{code}))!.friends[0];
  assert.equal(sent.lastGame,undefined);
  const pair=(await run(a,'accept',{link:sent.link}))!.friends[0];
  assert.deepEqual(pair.games,{wins:1,draws:1,losses:0});
  assert.deepEqual(pair.lastGame,{mine:1,other:3});
  assert.deepEqual((await run(b))!.friends[0].lastGame,{mine:3,other:1});
});

test('친구 초대 만료·취소, 동시 요청, 양쪽 동의, 제삼자와 삭제 후 접근',async()=>{
  let now=Date.now();
  const hub=new Hub({now:()=>now});
  const base='http://127.0.0.1:'+await hub.listen(0);
  const post=(name:string,cookie='',body={})=>fetch(base+'/api/player/'+name,{method:'POST',
    headers:{origin:base,cookie,'content-type':'application/json'},body:JSON.stringify(body)});
  const register=async()=> (await post('register')).headers.get('set-cookie')!.split(';')[0];
  const friends=async(c:string,action='list',data={}):Promise<FriendsView>=>{
    const r=await post('friends',c,{action,...data});
    assert.equal(r.status,200);
    return r.json();
  };
  const fake=(c:string,action:string,link:string)=>post('friends',c,{action,link,code:link});
  try{
    const [a,b,c]=await Promise.all([register(),register(),register()]);
    const old=(await friends(a,'issue')).code!;
    await friends(a,'revoke');
    assert.equal((await fake(b,'request',old)).status,400);
    const expired=(await friends(a,'issue')).code!;
    now+=601000;
    assert.equal((await fake(b,'request',expired)).status,400);
    const code=(await friends(a,'issue')).code!;
    const pair=await Promise.all([fake(b,'request',code),fake(b,'request',code)]);
    assert.deepEqual(pair.map(r=>r.status).sort(),[200,400]);
    const {link,state}= (await friends(a)).friends[0];
    assert.equal(state,'received');
    assert.equal((await fake(c,'accept',link)).status,400);
    assert.equal((await fake(b,'accept',link)).status,400);
    await friends(a,'accept',{link});
    assert.equal((await friends(a,'show',{link})).friends[0].online,undefined);
    assert.equal((await friends(b,'show',{link})).friends[0].online,true);
    assert.equal((await friends(a,'hide',{link})).friends[0].online,undefined);
    assert.equal((await fake(c,'remove',link)).status,400);
    await friends(a,'remove',{link});
    assert.deepEqual((await friends(b)).friends,[]);
    assert.equal((await fake(b,'show',link)).status,400);
  }finally{await hub.close();}
});

test('열어 둔 친구 목록은 변경 신호를 받고, 초대 거절은 해당 방에만 적용된다',async()=>{
  const store=new MemoryStore(), f=store.records.friends;
  const ids=await Promise.all([1,2,3].map(async()=> (await store.accounts.register()).account.id));
  const [a,b,c]=ids, changes=[0,0,0];
  const stop=ids.map((id,i)=>f.subscribe(id,()=>changes[i]++));
  const run=(id:string,action:string,data={})=>f.run(id,{action,...data},10,()=>true);
  const code=(await run(a,'issue'))!.code;
  const {link}=(await run(b,'request',{code}))!.friends[0];
  assert.equal(changes[0],1);
  await run(a,'accept',{link});
  assert.equal(changes[1],1);
  await run(a,'invite',{link,room:'123456'});
  assert.equal(changes[1],2);
  await run(a,'invite',{link,room:'123456'});
  assert.equal(changes[1],2,'같은 방으로 중복 알림을 보내지 않는다');
  assert.equal(await run(c,'decline',{link,room:'123456'}),null);
  assert.equal(await run(b,'decline',{link,room:'654321'}),null);
  assert.equal((await run(b,'list'))!.friends[0].room,'123456');
  assert.equal((await run(b,'decline',{link,room:'123456'}))!.friends[0].room,undefined);
  assert.equal(changes[2],0);
  assert.equal(changes[0],2,'거절 후 보낸 쪽도 대기 상태를 갱신한다');
  assert.equal(await run(a,'invite',{link,room:'123456'}),null,'거절 직후 같은 친구 재초대 제한');
  stop.forEach(off=>off());
  assert.ok(await f.run(a,{action:'invite',link,room:'654321'},10011,()=>true));
  assert.equal(changes[1],2);
});

test('맞대결은 이번 방과 직전 2인 대전만 연결하고 동점·원화 차이를 구분한다', async()=>{
  const store=new MemoryStore(),f=store.records.friends;
  const [a,b]=await Promise.all([1,2].map(async()=> (await store.accounts.register()).account.id));
  const run=(id:string,action:string,data={})=>f.run(id,{action,...data},100,()=>false);
  const code=(await run(a,'issue'))!.code;
  const {link}=(await run(b,'request',{code}))!.friends[0];
  await run(a,'accept',{link});
  const scope={seats:new Map([[a,'p1'],[b,'p2']]),match:'second'};
  const read=async()=> (await f.run(a,{action:'list'},100,()=>false,scope))!.friends[0];
  const play=(match:string,at:number,x:number,y:number)=>{
    const result={mode:'friend' as const,at,players:5,answers:1,correct:1,returnBp:0,twoFriends:true};
    return store.records.save(match,[{id:a,result:{...result,rank:x>y?1:3,profitWon:x}},
      {id:b,result:{...result,rank:y>x?1:3,profitWon:y,tied:true}}]);
  };
  await play('second',20,37,0);
  await play('first',10,0,14);
  const pair=await read();
  assert.equal(pair.playerId,'p2');
  assert.deepEqual(pair.games,{wins:1,draws:0,losses:1});
  assert.equal(pair.lastGame?.gap,37);
  assert.equal(pair.lastGame?.otherTied,true);
  assert.equal(pair.revenge,true);
  await play('third',30,0,0);
  assert.equal((await read()).revenge,undefined);
  assert.equal((await read()).lastGame?.gap,0);
  assert.equal((await run(a,'list'))!.friends[0].playerId,undefined);
});

test('캐릭터와 방 속 친구 표시는 수락한 상대에게만 내보낸다',async()=>{
  const {records,accounts}=new MemoryStore();
  const a=await accounts.register(),b=await accounts.register();
  const {createHash}=await import('node:crypto');
  await records.customize(a.account.id,createHash('sha256').update(a.session).digest('hex'),Date.now(),'','🌱','노을 곰');
  const run=(id:string,action:string,data={})=>records.friends.run(id,{action,...data},100,()=>false);
  const code=(await run(a.account.id,'issue'))!.code;
  const pending=(await run(b.account.id,'request',{code}))!.friends[0];
  assert.equal(pending.character,undefined);
  await run(a.account.id,'accept',{link:pending.link});
  const friend=(await run(b.account.id,'list'))!.friends[0];
  assert.equal(friend.character,'노을 곰');
  assert.equal(friend.playerId,undefined);
  await run(b.account.id,'remove',{link:pending.link});
  assert.deepEqual((await run(a.account.id,'list'))!.friends,[]);
});

test('초대를 보낸 친구의 전적을 기준으로 복수전과 결정전을 구분하고 일반 방은 구별한다',async()=>{
  const store=new MemoryStore(),f=store.records.friends;
  const [a,b]=await Promise.all([1,2].map(async()=> (await store.accounts.register()).account.id));
  const run=(id:string,action:string,data={})=>f.run(id,{action,...data},100,()=>true);
  const code=(await run(a,'issue'))!.code;
  const {link}=(await run(b,'request',{code}))!.friends[0];
  await run(a,'accept',{link});
  f.quickRoom=room=>room!=='111111';
  const invite=async(room:string)=>{
    await run(a,'invite',{link,room});
    return (await run(b,'inbox'))!.friends[0].invitation;
  };
  const result={mode:'friend' as const,at:1,players:2,answers:1,correct:1,returnBp:0,twoFriends:true};
  await store.records.save('loss',[{id:a,result:{...result,rank:2}},{id:b,result:{...result,rank:1}}]);
  assert.equal(await invite('123456'),'복수전');
  const draw={...result,at:2,series:{wins:1,losses:1,draws:0}};
  await store.records.save('win',[{id:a,result:{...draw,rank:1}},{id:b,result:{...draw,rank:2}}]);
  assert.equal(await invite('234567'),'승부 결정전');
  const tied={...result,rank:1,at:3,series:{wins:1,losses:1,draws:1}};
  await store.records.save('tied',[{id:a,result:tied},{id:b,result:tied}]);
  assert.equal(await invite('345678'),'승부 결정전');
  const decision=(await run(b,'inbox'))!.friends[0];
  assert.equal(invitationTitle(decision),'1승 1무 1패 · 승부 결정전 초대');
  assert.equal(decision.invitationDraws,1,'결정전 초대를 보낼 당시의 무승부도 표시');
  assert.equal(await invite('111111'),'대전');
  assert.equal((await run(b,'inbox'))!.friends[0].invitationDraws,undefined);
});
