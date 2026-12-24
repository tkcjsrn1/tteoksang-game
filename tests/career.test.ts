import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Hub} from '../server/src/hub';
import {MemoryStore} from '../server/src/store';
import {quizAnswers} from '../server/src/career';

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
    const profile=await (await fetch(next+'/api/player',{headers:{cookie}})).json();
    assert.equal(profile.profile.history.length,0);
    assert.equal(profile.profile.standing.games,0);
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
      assert.equal((await (await api(a,{room:code})).json()).task.eligible,true);
      const answer=quizAnswers[i-1];
      assert.equal((await (await api(a,{room:code,answer:1-answer})).json()).correct,false);
      for(let k=0;k<2;k++){
        const response=await api(a,{room:code,answer});
        assert.equal(response.status,200);
        assert.equal((await response.json()).completed,i);
      }
      assert.equal((await (await api(a)).json()).completed,i);
    }
  }finally{await hub.close();}
});
