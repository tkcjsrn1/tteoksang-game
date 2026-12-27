import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAY_MS, koreaDay, weekStart, rewards, challengeSummary, type DailyView } from '../shared/daily';
import { Hub } from '../server/src/hub';
import { GameRoom } from '../server/src/room';
import { makePuzzle } from '../server/src/daily';
import { MemoryStore } from '../server/src/store';

test('최근 7일과 월요일부터의 기록을 구분하고 미참여일은 분모에서 뺀다',()=>{
  const today=koreaDay(Date.parse('2026-12-28T00:00:00+09:00'));
  const past=[{day:today-7,pnl:-200000,correct:false},{day:today-6,pnl:500000,correct:true},
    {day:today,pnl:0,correct:false},{day:today+1,pnl:1,correct:true}];
  const summary=challengeSummary(past,today);
  assert.deepEqual(summary.recent,{count:2,hits:1,pnl:500000,returnBp:250});
  assert.deepEqual(summary.week,{count:1,hits:0,pnl:0,returnBp:0});
  assert.deepEqual(summary.all,{count:3,hits:1,pnl:300000,returnBp:100});
  assert.equal(challengeSummary([],today).all.returnBp,null);
  assert.equal(challengeSummary([{day:today,pnl:-25000,correct:true}],today).recent.returnBp,-25);
});

test('챌린지 예산별 손익을 실제 같은 장의 체결과 마감으로 확인한다', () => {
  for (let seed=1;seed<=15;seed++) {
    const {problem,solution} = makePuzzle(10,seed);
    const code = problem.card.targets[0];
    for (const b of problem.budgets) {
      const room = GameRoom.create({mode:'solo',settings:{tutorial:true},seed,now:0,code:'111111'});
      const {token} = room.join(null,0);
      room.start(0);
      const start = room.s.phaseEndsAt!;
      room.tick(start);
      if (b.percent) {
        const order = room.placeOrder(token,'buy',code,'buy',b.qty,start);
        assert.ok(order.ok && order.fill);
        assert.equal(order.fill.price,b.price);
        assert.equal(order.fill.fee,b.fee);
      }
      assert.ok(b.cost <= b.percent*100000);
      room.tick(room.s.phaseEndsAt!);
      assert.equal(room.value(room.humans[0])-10_000_000,b.qty*solution.close-b.cost);
    }
  }
});

test('하루 한 번·동시 제출·공개 전 차단·공동 순위·탈퇴·한국 자정', async () => {
  let now = Date.parse('2026-12-27T14:59:59Z');
  const hub = new Hub({now:()=>now}), base = 'http://127.0.0.1:'+await hub.listen(0);
  const api = (path:string, cookie='', data?:object) =>
    fetch(base+'/api/player'+path,{method:data?'POST':'GET',headers:{Origin:base,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(data)});
  const daily = async (cookie='',data?:object) => (await (await api('/daily',cookie,data)).json()) as DailyView;
  try {
    const register = async () => {
      const response = await api('/register','',{});
      return {cookie:response.headers.get('set-cookie')!.split(';')[0],key:(await response.json()).loginKey};
    };
    const a = await register(), b = await register();
    const before = await daily(a.cookie), {day} = before;
    assert.deepEqual(before,await daily(b.cookie));
    assert.doesNotMatch(JSON.stringify(before),/verdict|actual|close|seed|pnl|result|solution/);
    const pick = {day,choice:'meet',percent:0,pnl:99999,correct:true};
    assert.equal((await api('/daily','',pick)).status,401);
    assert.equal((await api('/daily',a.cookie,{...pick,percent:-1})).status,400);
    assert.equal((await api('/daily',a.cookie,{...pick,choice:'invalid'})).status,400);
    const [x,y] = await Promise.all([daily(a.cookie,pick),daily(a.cookie,{...pick,choice:'up'})]);
    assert.deepEqual(x.result,y.result);
    assert.equal(x.result?.pnl,0);
    assert.equal((await api('/style',a.cookie,{title:'첫걸음',avatar:'🌱'})).status,200);
    assert.equal((await api('/style',a.cookie,{title:'뉴스 해독가',avatar:'🌱',character:'노을 곰'})).status,400);
    assert.equal((await api('/style',a.cookie,{title:'첫걸음',avatar:'🌱',character:'자유 입력'})).status,400);
    assert.equal((await api('/style',a.cookie,{title:'첫걸음',avatar:'🌱',character:'새벽 토끼'})).status,200);
    assert.equal((await (await api('',a.cookie)).json()).profile.style.character,'새벽 토끼');
    assert.equal((await (await api('',b.cookie)).json()).profile.style.character,undefined);
    assert.equal((await (await api('',a.cookie)).json()).profile.style.title,'첫걸음');
    assert.equal((await (await api('',b.cookie)).json()).profile.style.title,'');
    assert.equal(x.result?.total,1);
    assert.equal(x.result?.correct,x.result!.choice === x.result!.news.verdict);
    assert.deepEqual(await daily(b.cookie),before);
    assert.equal((await daily()).result,undefined);
    const second = await daily(b.cookie,pick);
    assert.equal(second.result?.tied,2);
    assert.equal(second.result?.place,1);
    assert.equal(second.result?.distribution.budgets[0],2);
    assert.equal(Object.values(second.result!.distribution.choices).reduce((a,b)=>a+b),2);
    assert.equal((await api('/calendar',a.cookie,{day})).status,404);
    assert.equal((await api('/delete',b.cookie,{key:b.key})).status,200);
    assert.equal((await daily(a.cookie)).result?.total,1);
    const profile = async () => (await (await api('',a.cookie)).json()).profile;
    assert.equal((await profile()).progress.weekDays,1);
    now += 1000;
    assert.equal((await api('/daily',a.cookie,pick)).status,409);
    assert.equal((await daily(a.cookie)).day,day+1);
    assert.equal((await daily(a.cookie)).result,undefined);
    const c = await register();
    assert.equal((await api('/calendar',c.cookie,{day})).status,404);
    assert.equal((await api('/calendar',b.cookie,{})).status,401);
    assert.equal((await api('/calendar',a.cookie,{day:day+2})).status,404);
    const past=await (await api('/calendar',a.cookie,{day})).json();
    assert.equal(past.solution.news.verdict,x.result!.news.verdict);
    assert.equal(past.answer.choice,x.result!.choice);
    assert.deepEqual(await (await api('/calendar',a.cookie,{})).json(),[{day,correct:x.result!.correct,pnl:0}]);
    const p = await profile();
    assert.equal(p.progress.weekDays,0);
    assert.equal(p.progress.attempts,1);
    assert.equal(p.standing.games,0);
    assert.equal(p.progress.today,false);
    assert.equal(p.history.length,0);
  } finally { await hub.close(); }
});

test('연속 참여는 한국 날짜 기준이고 오늘 미참여 시 어제까지의 연속 기간을 유지한다',async()=>{
  const daily=new MemoryStore().records.daily;
  const stats=(day:number)=>daily.stats('a',day,weekStart(day));
  const answer={choice:'up',percent:25};
  assert.equal((await stats(1)).streak,0);
  for(const d of [1,3,4,5,5]) await daily.view('a',d,answer);
  assert.equal((await stats(3)).streak,1);
  assert.equal((await stats(5)).streak,3);
  assert.equal((await stats(6)).streak,3);
  assert.equal((await stats(7)).streak,0);
  assert.equal((await daily.view('a',5))?.result?.streak,3);
});

test('업적과 일일·주간 미션은 최근 20판에 잘리지 않으며 집계 제외 경기는 세지 않는다', async () => {
  const store = new MemoryStore();
  const {account} = await store.accounts.register();
  const now = Date.parse('2026-12-28T08:00Z');
  assert.equal(weekStart(koreaDay(now)),koreaDay(now));
  for (let i=0;i<24;i++) await store.records.save(String(i),[{id:account.id,result:{
    mode:'friend',rank:1,players:2,at:i===0?now-DAY_MS:now,answers:1,correct:1,returnBp:0,
    ...(i===1?{excluded:'alone' as const}:{})
  }}]);
  const p = await store.records.profile(account,now,null);
  assert.equal(p.history.length,20);
  assert.equal(p.progress.predictionsToday,22);
  assert.equal(p.progress.predictionsWeek,22);
  assert.equal(p.progress.correct,23);
  assert.deepEqual(rewards(p.progress).filter(r=>r.earned).map(r=>r.title),['단서 탐정','같이 하는 투자자','라이벌 수집가']);
});

test('연승은 단독 1위만 세고 공동 1위에서 끊겨도 달성한 칭호는 남는다',async()=>{
  const store=new MemoryStore();
  const {account}=await store.accounts.register();
  const save=(at:number,tied:boolean,profitWon:number,excluded?:'idle')=>store.records.save(String(at),[{
    id:account.id,result:{at,tied,profitWon,rank:1,mode:'solo',players:4,returnBp:1,correct:1,answers:1,
      confidence:{count:1,hits:1,sum:70},excluded}
  }]);
  const read=async()=> (await store.records.profile(account,100,null)).progress;
  await save(2,false,350);await save(1,false,310);await save(2,false,90000);
  assert.equal((await read()).winRun,2);
  await save(3,false,2000,'idle');
  assert.equal((await read()).bestProfit,350);
  await save(4,true,0);
  const p=await read();
  assert.equal(p.winRun,0);
  assert.equal(p.longestRun,2);
  assert.equal(p.confidenceCount,3);assert.equal(p.confidenceHits,3);assert.equal(p.confidenceSum,210);
  assert.ok(rewards(p).some(r=>r.title==='연승 메이커'&&r.earned));
});
