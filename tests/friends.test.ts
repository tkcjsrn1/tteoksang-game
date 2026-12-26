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
