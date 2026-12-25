import { test } from 'node:test';
import assert from 'node:assert/strict';
import { report } from '../server/src/beta-report';
import { Hub } from '../server/src/hub';
import { DAY_MS, koreaDay } from '../shared/daily';
import { KEEP_DAYS } from '../shared/beta';

test('공개 베타 보고서의 일별 분모, 재방문과 제보 합산',()=>{
  const line=(day:number,item:string,total:number)=>({day,item,total});
  const item='feedback/order/bug/amount/often';
  const data=report([
    line(1,'usage/visit',4),line(1,item,12),line(2,'usage/back',3),
    line(2,'usage/play',10),line(2,'usage/fill',8),line(2,'usage/finish',6),line(2,'usage/again',2),
    line(2,item,3),line(3,item,1),line(3,'usage/fill',1)
  ],3,2);
  const [today,before]=data.activity;
  assert.equal(before.체결,'8/10 (80.0%)');
  assert.equal(before.완주,'6/10 (60.0%)');
  assert.equal(before.재대전이동,'2/6 (33.3%)');
  assert.equal(before.전날방문후재방문,'3/4 (75.0%)');
  assert.equal(today.체결,'집계 확인');
  assert.equal(today.완주,'—');
  assert.deepEqual(data.feedback,[{화면:'주문·잔고',분류:'오류 제보',항목:'금액이 맞지 않아요',반복:'여러 번',건수:4}]);
});

test('제보는 정해진 항목만 받아 내용별로 합치고 통계와 별도로 횟수를 제한한다',async()=>{
  const hub=new Hub();
  const base='http://127.0.0.1:'+await hub.listen(0);
  const url=base+'/api/beta/feedback';
  const post=(body:object)=>fetch(url,{method:'POST',headers:{origin:base,'content-type':'application/json'},
    body:JSON.stringify(body)});
  const bug={area:'order',kind:'bug',reason:'amount',frequency:'often'};
  try {
    assert.equal((await fetch(url)).status,405);
    for(const bad of [{...bug,text:'private'},{...bug,area:'unknown'},{...bug,kind:'idea'},{...bug,frequency:''}])
      assert.equal((await post(bad)).status,400);
    const ok=[bug,bug,{area:'news',kind:'idea',reason:'simpler',frequency:'na'},
      {area:'chart',kind:'good',reason:'learn',frequency:'na'}];
    for(const b of ok)assert.equal((await post(b)).status,204);
    const rows=await hub.store.beta.read(0);
    assert.equal(rows.length,3);
    assert.equal(rows.find(r=>r.item==='feedback/order/bug/amount/often')?.total,2);
    assert.equal((await post(bug)).status,204);
    assert.equal((await post(bug)).status,204);
    assert.equal((await post(bug)).status,429);
    assert.equal((await fetch(base+'/api/beta/usage',{method:'POST',headers:{origin:base,'content-type':'application/json'},
      body:JSON.stringify({metric:'visit'})})).status,204);
    assert.equal((await fetch(base+'/api/beta/report')).status,404);
  }finally{await hub.close();}
});

test('집계는 고정된 값만 받고 자정별로 분리하며 조회 주소나 계정 연결을 제공하지 않는다',async()=>{
  let now = Date.parse('2026-12-31T14:59:59Z');
  const first = koreaDay(now);
  const hub=new Hub({now:()=>now});
  const base='http://127.0.0.1:'+await hub.listen(0);
  const url=base+'/api/beta/usage';
  const send=(input:unknown,origin=base)=>fetch(url,{method:'POST',
    headers:{origin,'content-type':'application/json'},body:JSON.stringify(input)});
  try {
    assert.equal((await fetch(url)).status,405);
    assert.equal((await send({metric:'visit'},'https://example.org')).status,403);
    for(const body of [{metric:'other'},{metric:'visit',code:'private'},{metric:'constructor'},[],{},null])
      assert.equal((await send(body)).status,400);
    assert.equal((await send({metric:'x'.repeat(320)})).status,413);
    const r=await send({metric:'visit'});
    assert.equal(r.status,204);
    assert.equal(r.headers.get('set-cookie'),null);
    assert.equal(r.headers.get('cache-control'),'no-store');
    await send({metric:'visit'});
    now+=1000;
    await send({metric:'back'});
    assert.deepEqual(await hub.store.beta.read(first),[
      {day:first,item:'usage/visit',total:2},{day:first+1,item:'usage/back',total:1}
    ]);
    await hub.store.beta.sweep(now+(KEEP_DAYS-1)*DAY_MS);
    assert.deepEqual(await hub.store.beta.read(first),[{day:first+1,item:'usage/back',total:1}]);
  }finally{await hub.close();}
});
