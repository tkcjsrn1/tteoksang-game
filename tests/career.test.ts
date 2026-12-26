import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Hub} from '../server/src/hub';
import {MemoryStore} from '../server/src/store';
import {careerDriver} from '../server/src/career';
import type {Contribution} from '../shared/types';
import {sectorWeights} from '../shared/career';
import {STOCKS} from '../shared/rules';

test('5단계는 순손익과 같은 방향의 최대 기여와 비용을 구분하고 동률·관망에 억지 원인을 붙이지 않는다',()=>{
  const [a,b]=STOCKS;
  const trade=(x:number,y:number,fees:number)=>{
    const contributions:Contribution[]=[{code:a.code,name:a.name,qty:1,won:x},{code:b.code,name:b.name,qty:1,won:y}];
    return careerDriver({delta:x+y-fees,fees,contributions});
  };
  const up=trade(6000,-2000,50)!;
  assert.equal(up.answers[up.correctIndex],a.name);
  assert.match(up.explanation,/6,000원/);
  const fee=trade(10,20,40)!;
  assert.equal(fee.answers[fee.correctIndex],'수수료·세금');
  const loss=trade(-800,-1200,40)!;
  assert.equal(loss.answers[loss.correctIndex],b.name);
  assert.equal(trade(-500,-500,20),undefined);
  assert.equal(trade(100,-80,20),undefined);
  assert.equal(careerDriver({delta:0,fees:0,contributions:[]}),undefined);
});

test('주식 안의 업종 비중과 현금 포함 자산 비중을 구분한다',()=>{
  const [a,b]=STOCKS;
  const other=STOCKS.find(s=>s.group!==a.group && s.group!==b.group)!;
  const same=STOCKS.find(s=>s.group===a.group && s.code!==a.code)!;
  const held=[{code:a.code,qty:2,price:4900},{code:same.code,qty:1,price:100},{code:other.code,qty:1,price:100}];
  const weights=sectorWeights(held,10000);
  assert.deepEqual(weights.map(x=>[x.value,x.stockBp,x.assetBp]),[[9900,9900,4950],[100,100,50]]);
  assert.deepEqual(sectorWeights([],0),[]);
});

test('마감 직후 재시작해도 2시간 동안 같은 커리어 확인 문제를 풀 수 있다',async()=>{
  const store=new MemoryStore();
  const first=new Hub({store});
  const base='http://127.0.0.1:'+await first.listen(0);
  const post=(origin:string,action:string,cookie='',body={})=>fetch(origin+'/api/player/'+action,{
    method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(body)});
  const cookie=(await post(base,'register')).headers.get('set-cookie')!.split(';')[0];
  const {code}=await (await post(base,'career',cookie,{stage:1})).json();
  const room=first.rooms.get(code)!;
  try{
    const me=room.humans[0];
    room.join(me.token,room.s.updatedAt);
    room.start(room.s.updatedAt);
    room.tick(room.s.phaseEndsAt!);
    assert.ok(room.placeOrder(me.token,'first',room.stocks[0].code,'buy',1,room.s.updatedAt).ok);
    assert.equal(room.tick(room.s.phaseEndsAt!),'settled');
    room.beginRecap(room.s.updatedAt);
    assert.equal(room.tick(room.s.phaseEndsAt!),'finished');
    await store.saveRoom(room.s);
  }finally{await first.close();}
  const second=new Hub({store,now:()=>room.s.updatedAt+60000});
  const next='http://127.0.0.1:'+await second.listen(0);
  try{
    assert.equal((await (await post(next,'career',cookie)).json()).latest,code);
    const result=await post(next,'career',cookie,{room:code,answer:0});
    assert.equal((await result.json()).completed,1);
    const restored=await (await post(next,'career',cookie,{room:code})).json();
    assert.equal(restored.passed,true,'통과한 방을 다시 열면 완료 상태를 복원한다');
    const profile=await (await fetch(next+'/api/player',{headers:{cookie}})).json();
    assert.equal(profile.profile.history.length,0);
    assert.equal(profile.profile.standing.games,0);
    const replay=await (await post(next,'career',cookie,{stage:1})).json();
    assert.notEqual(replay.code,code);
    assert.ok(second.rooms.get(replay.code)!.s.careerReviewPending);
  }finally{await second.close();}
  const later=new Hub({store,now:()=>room.s.updatedAt+7200001});
  await later.listen(0);
  try{assert.ok(!later.rooms.has(code));}finally{await later.close();}
});

test('커리어 5단계 실제 판정, 건너뛰기·타 계정·중복·새로고침 분리',async t=>{
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  const hub=new Hub(), base='http://127.0.0.1:'+await hub.listen(0);
  const api=(cookie='',body={},action='career')=>fetch(base+'/api/player/'+action,{
    method:'POST',headers:{cookie,origin:base,'content-type':'application/json'},body:JSON.stringify(body)});
  const register=async()=> (await api('',{},'register')).headers.get('set-cookie')!.split(';')[0];
  try{
    const a=await register(),b=await register();
    for(let i=1;i<=5;i++){
      now+=300000; // 각 3라운드 판 사이의 시간을 반영한다. IP당 분당 30건 제한은 그대로 둔다.
      assert.equal((await api(a,{stage:i+1})).status,409);
      const [first,again]=await Promise.all([api(a,{stage:i}),api(a,{stage:i})]);
      const code=(await first.json()).code;
      assert.equal((await again.json()).code,code);
      const room=hub.rooms.get(code)!;
      const me=room.humans[0];
      room.join(me.token,room.s.updatedAt);room.start(room.s.updatedAt);
      if(i===3)assert.equal(room.s.plan.rounds[0].stages[0].stageId,'earn-1');
      assert.equal((await api(a,{room:code,answer:0})).status,409);
      while(room.s.status!=='finished'){
        if(room.s.phase==='news')assert.ok(room.predict(me.token,'meet',70,room.s.updatedAt));
        if(room.s.phase==='trade'&&room.s.round===1&&(i===1||i>=4)){
          const stocks=room.stocks;
          const both=[stocks[0],stocks.find(s=>s.group!==stocks[0].group)!];
          for(const s of both)assert.ok(room.placeOrder(me.token,s.code,s.code,'buy',1,room.s.updatedAt).ok);
        }
        const end=room.s.phaseEndsAt!;
        if(room.tick(end)==='settled')room.beginRecap(end);
      }
      assert.equal((await api(b,{room:code})).status,409);
      const before=await (await api(a,{room:code})).json();
      assert.equal(before.task.eligible,true);
      assert.equal(before.passed,false);
      assert.equal(before.task.explanation,undefined);
      assert.equal(before.explanation,undefined);
      assert.doesNotMatch(before.task.evidence, /’였어요|원로 /);
      if(i===3)assert.match(before.task.evidence,/120억 원.*(?:95|140)억 원/);
      if(i===4){
        const values=room.stocks.filter(s=>me.holdings[s.code]?.qty).map(s=>room.markPrice(s.code));
        const top=Math.max(...values);
        assert.equal(before.task.answers[1],(Math.round(10000*top/(values[0]+values[1]))/100).toFixed(2)+'%');
        assert.notEqual(before.task.answers[0],before.task.answers[1]);
      }
      let answer=[0,1,0,1,0][i-1];
      assert.equal(before.task.correctIndex,undefined);
      assert.equal(before.correctIndex,undefined);
      if(i===5){
        const missed=Object.entries(me.predictions!).find(([,p])=>p.correct===false);
        const round=Number(missed?.[0]??1);
        const news=room.view(me.token,'player',now).news[round-1].cards[0];
        assert.ok(before.task.evidence.includes(news.card.headline));
        const r=me.results[round-1];
        const items=[...r.contributions,{name:'수수료·세금',won:-r.fees}]
          .filter(x=>Math.sign(x.won)===Math.sign(r.delta)).sort((a,b)=>Math.abs(b.won)-Math.abs(a.won));
        if(r.delta && items[0].won!==items[1]?.won){
          assert.match(before.task.question,/가장 크게/);
          assert.ok(before.task.evidence.includes(news.result!.actual));
          answer=before.task.answers.indexOf(items[0].name);
          assert.ok(answer>=0);
        }else assert.ok(before.task.answers.includes(news.result!.actual));
      }
      const wrong=(answer+1)%before.task.answers.length;
      assert.equal((await (await api(a,{room:code,answer:wrong})).json()).correct,false);
      for(let k=0;k<2;k++){
        const response=await api(a,{room:code,answer});
        assert.equal(response.status,200);
        const pass=await response.json();
        assert.equal(pass.completed,i);
        assert.ok(pass.explanation.length>0);
        assert.doesNotMatch(pass.explanation, /’였어요|원로 /);
      }
      assert.equal((await (await api(a)).json()).completed,i);
      assert.equal((await (await api(a,{room:code})).json()).passed,true);
    }
  }finally{await hub.close();}
});
