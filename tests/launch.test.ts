import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildPlan } from '../server/src/plan';
import { ARCS, stageById } from '../server/src/content';
import { contentBalance } from '../server/src/balance';
import { GameRoom } from '../server/src/room';
import { Hub } from '../server/src/hub';
import { finishMoment } from '../client/src/finishMoment';
import { seasonEnd } from '../shared/ranking';
import { SEASON_NEWS, seasonPool } from '../server/src/season-news';
import { expectedBp } from '../server/src/balance';

test('시즌 특집은 한국 시간 경계에 교체하고 이전 방은 복원한 뒤에도 같은 두 기사를 낸다',()=>{
  const seen=new Set<string>();
  for (let s=1;s<=SEASON_NEWS.length;s++){
    const create=(now:number)=>GameRoom.create({mode:'solo',seed:17,now,code:'220033',settings:{pace:'season'}});
    const end=seasonEnd(s);
    let r=create(end-1);
    const ids=r.s.plan.arcIds;
    const library=SEASON_NEWS[s-1];
    assert.equal(library.length,12);
    assert.equal(ids.length,2);
    assert.ok(ids.every(id=>library.some(a=>a.id===id)));
    const weekly=new Set<string>();
    assert.equal(new Set(library.map(a=>a.stages[0].targets[0])).size,12);
    for(let w=0;w<8;w++){
      const now=end-(8-w)*7*86400000;
      const played:string[]=[];
      for(let game=0;game<4;game++){
        const pair=GameRoom.create({mode:'solo',seed:17,now,code:'220034',settings:{pace:'season'},excludedArcs:[...played]}).s.plan.arcIds;
        played.unshift(...pair);
        assert.equal(new Set(played).size,2*(game+1));
      }
      for(const id of played)weekly.add(id);
      assert.deepEqual(new Set(played),new Set(seasonPool(s,w).map(a=>a.id)));
    }
    assert.deepEqual(weekly,new Set(library.map(a=>a.id)));
    assert.ok(create(end).s.plan.arcIds.every(id=>!ids.includes(id)));
    for(const {id} of library){
      const st=stageById.get(id)!;
      assert.ok(st&&st.clueDir*expectedBp(st.outcomes,st.targets[0])>=120);
      assert.equal(st.outcomes.find(o=>o.verdict==='meet')!.impacts[0].bp,0);
      seen.add(id);
    }
    const {token}=r.join(null,end-1);
    r.start(end-1);
    r=new GameRoom(structuredClone(r.s));
    const v=r.view(token,'player',end);
    assert.equal(v.news[0].cards[0].result,null);
    assert.match(v.news[0].cards[0].card.arcTitle,/시즌 특집/);
    assert.equal(v.news.length,1);
    assert.doesNotMatch(JSON.stringify(v),/outcomeId|clueDir|targetBp/);
    assert.ok(!JSON.stringify(v).includes(ids[1]));
    while(r.s.status==='playing'){
      if(r.s.phase==='news')assert.ok(r.predict(token,'meet',70,r.s.updatedAt));
      const t=r.s.phaseEndsAt!;
      if(r.tick(t)==='settled')r.beginRecap(t);
    }
    const final=r.view(token,'player',r.s.updatedAt);
    assert.equal(final.report!.predictions.length,2);
    assert.deepEqual(final.news.map(n=>n.cards[0].card.stageId),ids);
    assert.equal(final.ranked,false);
  }
  assert.equal(seen.size,48);
});

test('역전과 수익은 따로 표시하고 모두 공동 1위인 판과 집계 제외는 우승으로 보이지 않는다',()=>{
  const r=GameRoom.create({code:'123456',mode:'solo',seed:8,now:0,settings:{pace:'quick'}});
  const me=r.join(null,0);
  r.start(0);
  while(r.s.status==='playing'){const t=r.s.phaseEndsAt!;if(r.tick(t)==='settled')r.beginRecap(t)}
  const v=r.view(me.token,'player',r.s.updatedAt);
  v.report!.rank=1;
  v.report!.value=v.startCash-1;
  v.leaderboard.forEach((row,i)=>row.rank=i+1);
  v.lastResult!.rankBefore=3;
  assert.deepEqual(finishMoment(v),{won:true,headline:'마지막 라운드 역전 우승',detail:'3위 → 1위 · 손실로 마감'});
  v.lastResult!.rankBefore=1;
  v.leaderboard.forEach(row=>row.rank=1);
  assert.equal(finishMoment(v),undefined);
  v.report!.value=v.startCash+v.startCash/20;
  assert.equal(finishMoment(v)?.detail,'누적 수익률 +5% 달성');
  assert.equal(finishMoment({...v,ranked:true,rating:undefined}),undefined);
});

test('번개전은 중간에 복원해도 다른 회사 두 곳을 150초에 마치고 배당이나 미공개 속보가 없다', () => {
  for(const mode of ['friend','solo'] as const){
    let r=GameRoom.create({code:'111111',mode,seed:42,now:0,settings:{pace:'quick'}});
    const {token}=r.join(null,0);
    if(mode==='friend')r.join(null,0);
    r.start(0);
    assert.equal(r.stocks.length,10);
    const leads=new Set<string>();
    let end=0;
    while(r.s.status==='playing'){
      const v=r.view(token,'player',end);
      assert.equal(v.dividend,null);
      assert.equal(v.pace,'quick');
      assert.equal(v.totalRounds,2);
      assert.equal(r.currentRound.stages.length,1);
      if(v.phase==='trade'){
        const code=v.news.at(-1)!.cards[0].card.targets[0];
        leads.add(code);
        assert.ok(r.placeOrder(token,'buy'+v.round,code,'buy',1,end).ok);
      }
      end=r.s.phaseEndsAt!;
      if(r.tick(end)==='settled')r.beginRecap(end);
      if(r.s.round===2&&r.s.phase==='news')r=new GameRoom(structuredClone(r.s));
    }
    assert.equal(end,150000);
    assert.equal(leads.size,2);
    assert.equal(r.player(token)!.results.length,2);
  }
});

test('번개전에 일반 설정과 운영자 모드를 섞지 못한다', async()=>{
  const h=new Hub(),base='http://127.0.0.1:'+await h.listen(0);
  const create=async(settings:object,operated=false)=>(await fetch(base+'/api/rooms',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({mode:'friend',settings,operated})})).status;
  try {
    assert.equal(await create({pace:'quick'}),201);
    assert.equal(await create({pace:'quick',stocks:60}),400);
    assert.equal(await create({pace:'quick'},true),400);
  }finally{await h.close()}
});

test('제목이 부정적일 때도 단서를 읽어야 한다. 양쪽 제목 모두 첫 뉴스에서 반대 방향이 충분히 나온다', () => {
  for (const rounds of [1, 3, 5, 8, 10]) {
    const counts = [[0,0],[0,0]];
    for (let seed=1;seed<=500;seed++) {
      const plan=buildPlan(seed,'solo',[],undefined,undefined,rounds===1 ? {tutorial:true} : {rounds,stocks:20});
      for (const r of plan.rounds) {
        const s=stageById.get(r.stages[0].stageId)!;
        counts[s.signal[s.targets[0]]===1?1:0][s.clueDir===1?1:0]++;
      }
    }
    for (const [neg,pos] of counts) {
      assert.ok(Math.min(neg,pos) >= (neg+pos)*0.25 && neg+pos>0, rounds+'라운드 단서 분포 '+neg+'/'+pos);
    }
  }
  assert.ok(Math.abs(contentBalance().headlineDown)<=60);
});

test('저장된 기사 제목과 속보 방향을 보존하고 새 제목이 결말에는 영향을 주지 않는다', () => {
  const old=stageById.get('sp-1')!;
  const current=ARCS.find(a=>a.id==='orbit')!.stages[0];
  assert.notEqual(current.id,old.id);
  assert.equal(old.signal[old.targets[0]],1);
  assert.equal(current.signal[current.targets[0]],-1);
  assert.deepEqual(old.outcomes,current.outcomes);
});

test('번개전 31개 사건 모두 가능한 판정만 제시하고 분기별 정산·복구를 유지한다',async()=>{
  const {quickStage,questionOptions}=await import('../server/src/quickNews');
  const {outcomeOf}=await import('../server/src/plan');
  const arcs=ARCS.filter(a=>a.id!=='dividend');
  let triples=0;
  for(const a of arcs){
    const stage=quickStage(a.stages[0]),{options,scenarios}=questionOptions(stage);
    assert.ok(options.length>=2);
    if(options.length===2)assert.deepEqual(new Set(Object.keys(scenarios)),new Set(options));
    else triples++;
    for(const o of stage.outcomes){
      assert.ok(options.includes(o.verdict));
      const other=arcs.find(b=>b.stages[0].targets[0]!==stage.targets[0])!;
      const plan=buildPlan(7,'solo',[],{[stage.id]:o.id},[a.id,other.id],{pace:'quick'});
      const saved=JSON.parse(JSON.stringify(plan.rounds[0].stages[0]));
      assert.equal(outcomeOf(saved).actual,o.actual);
      if(o.id==='quick-meet')assert.equal(outcomeOf(saved).impacts[0].bp,0);
    }
  }
  assert.equal(triples,13);
});
