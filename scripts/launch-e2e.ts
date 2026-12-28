import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium,type Page} from 'playwright';
import {GameRoom} from '../server/src/room';
import {Hub} from '../server/src/hub';
import {MemoryStore} from '../server/src/store';
import {randomUUID} from 'node:crypto';

// 합성 계정과 로컬 서버만 사용합니다. 판정과 거래는 실제 게임 방에서 처리합니다.
const store=new MemoryStore();
let now=Date.parse('2026-12-26T04:00:00Z');
const hub=new Hub({store,staticDir:path.resolve('dist'),now:()=>now});
const base='http://127.0.0.1:'+await hub.listen(0);
const browser=await chromium.launch();
const errors:string[]=[];
async function phone(width:number,height:number){
  const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(12000);
  await p.addInitScript(large=>{
    localStorage.setItem('tteoksang::onboarded','1');
    if(!large)localStorage.setItem('tteoksang::tutorial','1');
    if(large){localStorage.setItem('tteoksang:text','large');localStorage.setItem('tteoksang:theme','dark');}
  },width===320);
  return p;
}
async function shot(p:Page,label:string){
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),label+' 가로 넘침');
  await p.screenshot({path:'e2e-output/launch/'+label+'.png'});
}
async function post(p:Page,action:string,data:object={}){
  const response=await p.request.post(base+'/api/player/'+action,{headers:{origin:base},data});
  assert.equal(response.status(),200,action);
  return response.json();
}
try {
  // 재접속 후 남은 스크롤로 질문이 고정 주문 바에 가려질 수 있다.
  const back=await phone(390,844);
  await back.addInitScript(()=>localStorage.removeItem('tteoksang::tutorial'));
  const resumed=GameRoom.create({code:'997774',mode:'solo',seed:2,now,settings:{pace:'quick'}});
  hub.rooms.set(resumed.s.code,resumed);
  await back.goto(base+'/#/room/'+resumed.s.code);
  await back.locator('.predictions button').first().tap();
  await back.locator('.conf button').nth(1).tap();
  await back.reload();
  await back.locator('.predictions').waitFor();
  resumed.skipPhase(now);
  await back.locator('.trade-shortcut').waitFor();
  await back.evaluate(()=>window.scrollTo(0,88));
  await back.locator('.trade-shortcut').tap();
  await back.locator('#order-qty').fill('3');
  await back.locator('.go').tap();
  await back.locator('.toast').filter({hasText:'매수 3주'}).waitFor();
  await back.locator('.sheet-head button').first().tap();
  await back.locator('.sheet-head').waitFor({state:'hidden'});
  await back.locator('.trade-shortcut').tap();
  await back.locator('[data-s=sell]').tap();
  await back.locator('#order-qty').fill('1');
  await back.locator('.go').tap();
  const soldToast=back.locator('.toast').filter({hasText:'매도 1주'});
  await soldToast.waitFor();
  const sale=resumed.humans[0].fills.at(-1)!;
  assert.ok((await soldToast.innerText()).includes('입금 '+(sale.gross-sale.fee).toLocaleString('ko-KR')+'원'));
  assert.ok(sale.tax);
  assert.ok((await soldToast.innerText()).includes('수수료 '+(sale.fee-sale.tax).toLocaleString('ko-KR')+'원 · 거래세 '+sale.tax.toLocaleString('ko-KR')+'원'));
  await shot(back,'sale-receipt-390');
  await back.locator('.sheet-head button').first().tap();
  await back.waitForFunction(()=>{
    const el=document.querySelector('.reflect-open');
    const r=el?.getBoundingClientRect();
    return r && el?.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  },undefined,{timeout:2400});
  await shot(back,'restored-order-390');
  await back.locator('.reflect-open').tap();
  await back.locator('.reflection .ghost').first().waitFor();
  // tap()은 가려진 보기를 자동 스크롤한다. 누르기 전에 제목과 두 보기의 실제 터치 위치를 잰다.
  for(const delay of [600,4400]){
    await back.waitForTimeout(delay);
    await shot(back,'reflection-open-390');
    const visible=await back.locator('.reflection h3,.reflection .ghost').evaluateAll(els=>els.map(el=>{
      const r=el.getBoundingClientRect();
      return r.top>=document.querySelector('.topbar')!.getBoundingClientRect().bottom &&
        r.bottom<=document.querySelector('.tabs')!.getBoundingClientRect().top &&
        el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }));
    assert.deepEqual(visible,[true,true,true],'판단 문제와 두 보기가 상단 바 아래에 노출');
  }
  resumed.skipPhase(now);
  await back.locator('.recap-done .cta').tap();
  await back.locator('.predictions').waitFor();
  resumed.skipPhase(now);
  await back.locator('.trade-shortcut').waitFor();
  resumed.skipPhase(now);
  await back.locator('.recap-done .cta').tap();
  await back.locator('.review-details>summary').tap();
  await back.locator('.sale-parts').filter({hasText:/판 1주 .*마감에 남은 2주/}).waitFor();
  await back.locator('.turning-point').scrollIntoViewIfNeeded();
  await shot(back,'partial-replay-390');
  await back.close();
  hub.rooms.delete(resumed.s.code);
  // 예측 변경 응답을 보류한 사이 확신도를 눌러도 이전 답을 다시 전송하면 안 된다.
  const rapid=await phone(390,844);
  const race=GameRoom.create({code:'997776',mode:'solo',seed:2,now,
    settings:{pace:'quick'},forcedArcs:['proxy','nuvakan'],forced:{'px-1':'race'}});
  hub.rooms.set(race.s.code,race);
  const held:(()=>void)[]=[];
  let holding=false;
  await rapid.routeWebSocket('**/ws',ws=>{
    const server=ws.connectToServer();
    server.onMessage(message=>{
      if(holding)held.push(()=>ws.send(message));
      else ws.send(message);
    });
  });
  await rapid.goto(base+'/#/room/'+race.s.code);
  await rapid.locator('.predictions').waitFor();
  assert.equal(await rapid.locator('.predictions button').count(),2);
  assert.equal(await rapid.locator('.predictions button').first().getAttribute('aria-description'),'지분 매입 경쟁');
  await rapid.locator('.predictions button').last().tap();
  await rapid.locator('.conf button').last().tap();
  await rapid.locator('.conf button[aria-pressed=true]').last().waitFor();
  race.skipPhase(now);
  await rapid.locator('.live-dot').waitFor();
  holding=true;
  await rapid.locator('.predictions button').first().tap();
  await rapid.locator('.conf button').nth(1).tap();
  const answer=()=>race.humans[0].predictions?.[1];
  for(let i=0;i<100&&answer()?.confidence!==70;i++)await rapid.waitForTimeout(20);
  assert.equal(answer()?.choice,'meet','확신도가 직전 답을 되살리면 안 된다');
  assert.equal(answer()?.confidence,70);
  assert.equal(await rapid.locator('.predictions button').first().getAttribute('aria-pressed'),'true');
  await rapid.getByText('예측을 저장하고 있어요.').waitFor();
  for(let i=0;i<100&&held.length<2;i++)await rapid.waitForTimeout(20);
  assert.ok(held.length>=2);
  held.shift()!(); // 이전 응답만 도착해도 새 확신도를 지우지 않는다.
  await rapid.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  assert.equal(await rapid.locator('.conf button').nth(1).getAttribute('aria-pressed'),'true');
  assert.ok(await rapid.getByText('예측을 저장하고 있어요.').isVisible());
  await shot(rapid,'saving-390');
  holding=false;
  held.forEach(send=>send());
  await rapid.getByText('예측을 저장하고 있어요.').waitFor({state:'detached'});
  await rapid.reload();
  await rapid.locator('.conf button[aria-pressed=true]').waitFor();
  assert.equal(await rapid.locator('.predictions button').first().getAttribute('aria-pressed'),'true');
  assert.equal(await rapid.locator('.conf button').nth(1).getAttribute('aria-pressed'),'true');
  race.skipPhase(now);
  await rapid.locator('.predict-result').getByText('예측이 맞았어요').waitFor();
  assert.match(await rapid.locator('.predict-result').innerText(),/기대 수준이다 \(70%\)/);
  await rapid.close();
  hub.rooms.delete(race.s.code);
  console.log('예측 응답 지연 중 연속 입력 · 새로고침 · 채점 통과');
  const a=await phone(390,844), b=await phone(320,568);
  // 두 화면에서 각각 1라운드와 2라운드의 직접 거래가 최대 손익인 판을 재현한다.
  const create=hub.createRoom.bind(hub);
  let seasonSeed=1;
  hub.createRoom=(mode,opts)=>create(mode,opts?.settings?.pace==='season'?{...opts,seed:seasonSeed}:opts);
  for(const [p,width] of [[a,390],[b,320]] as const){
    seasonSeed=width===390?1:5;
    await p.goto(base);
    await p.getByText('혼자 연습 시작',{exact:true}).tap();
    await p.locator('.season-play').waitFor();
    await shot(p,'modes-'+width);
    await p.locator('.season-play').tap();
    await p.locator('.predictions').waitFor();
    const room=[...hub.rooms.values()].find(r=>r.s.settings?.pace==='season'&&r.s.status==='playing')!;
    assert.equal(room.s.plan.rounds.length,2);
    for(let i=1;i<=2;i++){
      await p.locator('.predictions').waitFor();
      await p.locator('.news').getByText(/시즌 특집 · 겨울 도시/).first().waitFor();
      const article=room.view(room.humans[0].token,'player',now).news.at(-1)!.cards[0].card;
      const facts=p.locator('.news .facts').first();
      assert.ok((await facts.innerText()).includes(article.facts));
      await p.locator('.predictions button').nth(1).tap();
      if(i===1)await shot(p,'issue-'+width);
      await p.locator('.conf button').nth(1).tap();
      await p.locator('.conf button[aria-pressed=true]').waitFor();
      room.skipPhase(now);
      await p.locator('.live-dot').waitFor();
      const shortcut=p.locator('.trade-shortcut');
      await shortcut.waitFor();
      assert.ok(await shortcut.evaluate(el=>el.getBoundingClientRect().bottom<innerHeight&&el.getBoundingClientRect().top>=0));
      if(i===2){
        await p.locator('.toggle-mine').tap();
        assert.equal(await p.locator('.mine .board').count(),0);
        await shot(p,'shortcut-'+width);
      }
      await shortcut.tap();
      await p.locator('#order-qty').fill('2');
      await shot(p,'first-order-'+width+'-'+i);
      assert.ok(await p.locator('.go').evaluate(el=>{
        const r=el.getBoundingClientRect();
        return r.bottom<=innerHeight && el.contains(document.elementFromPoint(r.x+r.width/2,r.bottom-3));
      }),'첫 주문 스크롤 없이 매수 가능');
      assert.ok(await p.locator('.order-total').first().evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
      await p.locator('.go').tap();
      await p.locator('.toast').filter({hasText:'매수 2주'}).waitFor();
      await p.locator('.sheet-head button').first().tap();
      await p.locator('.reflect-open').waitFor();
      assert.ok(await p.locator('.reflect-open').evaluate(el=>{
        const r=el.getBoundingClientRect();
        return r.top>=0&&r.bottom<=innerHeight&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }),'주문 후 질문을 바로 누를 수 있음');
      await p.locator('.reflect-open').tap();
      await p.locator('.reflection .ghost').first().waitFor();
      assert.equal(await p.locator('.toast').count(),0,'문제를 읽을 때 체결 알림이 보기를 덮지 않는다');
      if(i===1)await shot(p,'reason-'+width);
      await p.locator('.reflection .ghost').first().tap();
      await p.locator('.reflection').getByText(/선택한 답/).waitFor();
      assert.equal(await p.locator('.reviewed').count(),0);
      room.skipPhase(now);
      await p.locator('.reflection.reviewed').waitFor();
      await p.locator('.notebook summary').filter({hasText:i+'/8'}).waitFor();
      await p.locator('.recap-done .cta').waitFor();
      await p.locator('.toast').waitFor({state:'hidden'});
      await shot(p,'verdict-'+width+'-'+i);
      assert.ok(await p.locator('.notebook summary').evaluate(el=>{
        const r=el.getBoundingClientRect();
        return r.bottom<=document.querySelector('.recap-done')!.getBoundingClientRect().top&&
          el.contains(document.elementFromPoint(r.x+r.width/2,r.bottom-3));
      }),'수첩 제목이 다음 라운드 버튼에 가려지지 않음');
      assert.ok(await p.locator('.predict-result').evaluate(el=>el.getBoundingClientRect().bottom<=document.querySelector('.recap-done')!.getBoundingClientRect().top),'내 선택과 확신도까지 다음 버튼 위에 표시');
      assert.match(await p.locator('.predict-result').innerText(),/70%/);
      await p.locator('.recap-done .cta').tap();
      await p.locator('.recap-done .cta').waitFor({state:'detached'});
    }
    await p.locator('.final-head').waitFor();
    assert.ok(await p.locator('.final-head .decision-replay').evaluate(el=>el.getBoundingClientRect().bottom<innerHeight));
    assert.equal(room.humans[0].fills.length,2);
    assert.equal(room.humans[0].results.length,2);
    assert.ok(await p.locator('.swing-summary').evaluate(el=>el.getBoundingClientRect().bottom<=document.querySelector('.final-actions')!.getBoundingClientRect().top));
    await shot(p,'finish-'+width);
    assert.ok(await p.locator('.final-actions>.cta').evaluate(el=>{
      const r=el.getBoundingClientRect();
      return r.top>=0&&r.bottom<=innerHeight&&el.contains(document.elementFromPoint(r.x+r.width/2,r.bottom-3));
    }),'최종 화면에서 새 기사 버튼이 가려지지 않음');
    const turning=p.locator('.turning-point');
    assert.ok(!await turning.isVisible());
    await p.locator('.review-details>summary').tap();
    await turning.waitFor();
    const report=room.view(room.humans[0].token,'player',now).report!;
    const focus=report.swing??report.moment!;
    assert.equal(focus.round,width===390?1:2);
    const source=room.view(room.humans[0].token,'player',now).news[focus.round-1].cards[0];
    assert.ok((await turning.innerText()).includes(source.result!.actual));
    await turning.scrollIntoViewIfNeeded();
    await shot(p,'moment-'+width);
    await turning.getByRole('button',{name:'당시 뉴스와 차트 보기'}).first().tap();
    await p.locator('.sheet .moment-news').getByText(source.card.headline,{exact:true}).waitFor();
    assert.ok((await p.locator('.moment-news').innerText()).includes(source.card.clue));
    await shot(p,'moment-news-'+width);
    const chart=p.locator('.sheet .chart');
    const chartTop=async()=>chart.evaluate(el=>el.getBoundingClientRect().top);
    const y=await chartTop();
    const candles=chart.getByRole('button');
    await candles.nth(2-focus.round).tap();
    if(focus.round===1){
      await p.locator('.candle-fills').getByText(/2주 계속 보유 · 주가 변동/).waitFor();
      await shot(p,'held-'+width);
    }else assert.doesNotMatch(await p.locator('.candle-fills').innerText(),/계속 보유/);
    assert.ok(Math.abs(await chartTop()-y)<2,'기사가 사라져도 봉의 위치는 그대로');
    await candles.nth(focus.round-1).tap();
    assert.ok(Math.abs(await chartTop()-y)<2);
    const fill=room.humans[0].fills.find(f=>f.round===focus.round)!;
    await p.locator('.candle-fills').getByText(new RegExp(fill.price.toLocaleString('ko-KR')+'원')).waitFor();
    assert.equal(await chart.locator('.fill-mark').count(),1);
    await p.locator('.moment-news').waitFor();
    await p.locator('.sheet-head button').first().tap();
    await p.locator('.sheet').waitFor({state:'hidden'});
    await p.waitForFunction(()=>!history.state?.sheet);
    await p.evaluate(()=>window.scrollTo(0,0));
    await p.locator('.notebook summary').filter({hasText:'2/8'}).waitFor();
    await p.getByText('새 기사 두 편 읽기').waitFor();
    assert.ok(await p.getByText('새 기사 두 편 읽기').evaluate(el=>{
      const range=document.createRange();
      range.selectNodeContents(el);
      return range.getClientRects().length===1;
    }),'새 기사 버튼 한 줄');
    await p.locator('.prediction-review summary').tap();
    assert.doesNotMatch(await p.locator('.prediction-review').innerText(),/한 판에 3건/);
    assert.equal(await p.locator('.prediction-review li').count(),2);
    {
      const games=[room];
      for(let game=1;game<4;game++){
        now+=1000;
        await p.getByText('새 기사 두 편 읽기').tap();
        await p.locator('.predictions').waitFor();
        const again=hub.rooms.get(games.at(-1)!.s.nextRoomCode!)!;
        games.push(again);
        assert.equal(new Set(games.flatMap(r=>r.s.plan.arcIds)).size,2*games.length);
        for(let round=1;round<=2;round++){
          await p.locator('.predictions').waitFor();
          again.skipPhase(now);
          await p.locator('.live-dot').waitFor();
          await p.locator('.reflect-open').tap();
          await p.locator('.reflection').getByText('건너뛰기').tap();
          await p.locator('.reflection').waitFor({state:'detached'});
          again.skipPhase(now);
          await p.locator('.notebook summary').filter({hasText:(round+game*2)+'/8'}).waitFor();
          await p.locator('.recap-done .cta').tap();
          await p.locator('.recap-done .cta').waitFor({state:'detached'});
        }
        await p.locator('.final .notebook summary').filter({hasText:(game+1)*2+'/8'}).waitFor();
      }
      await p.locator('.final .notebook summary').filter({hasText:'8/8 완성'}).waitFor();
      const ready=p.locator('.final-actions .quiz-ready summary');
      await ready.filter({hasText:'복습 퀴즈 풀기 · 0/3'}).waitFor();
      await shot(p,'quiz-ready-'+width);
      await ready.tap();
      const quiz=p.locator('.weekly-quiz');
      await quiz.scrollIntoViewIfNeeded();
      await shot(p,'season-8-'+width);
      for(let n=0;n<3;n++){
        await quiz.getByText('첫 결과 복습 · '+n+'/3').waitFor();
        await quiz.locator('button').nth(n).tap();
      }
      await quiz.getByText(/복습 완료/).waitFor();
      await p.reload();
      await p.locator('.final .notebook summary').tap();
      await quiz.getByText(/복습 완료/).waitFor();
      now+=1000;
      await p.getByText('시즌 한 판 더').tap();
      await p.locator('.predictions').waitFor();
      const repeat=hub.rooms.get(games.at(-1)!.s.nextRoomCode!)!;
      for(let round=1;round<=2;round++){
        await p.locator('.predictions').waitFor();
        assert.equal(await p.locator('.season-compare').count(),0);
        await p.locator('.predictions button').first().tap();
        await p.locator('.conf button').last().tap();
        await p.locator('.conf button[aria-pressed=true]').waitFor();
        repeat.skipPhase(now);
        await p.locator('.live-dot').waitFor();
        const target=repeat.view(repeat.humans[0].token,'player',now).news.at(-1)!.cards[0].card.targets[0];
        assert.ok(repeat.placeOrder(repeat.humans[0].token,'held-'+round,target,'buy',2,now).ok);
        assert.equal(await p.locator('.season-compare').count(),0);
        repeat.skipPhase(now);
        await p.locator('.recap-done .cta').waitFor();
        await p.locator('.season-compare').waitFor();
        const current=repeat.view(repeat.humans[0].token,'player',now).news.at(-1)!.cards[0];
        const previous=games.flatMap(r=>r.view(r.humans[0].token,'player',now).news)
          .find(n=>n.cards[0].card.stageId===current.card.stageId)!.cards[0];
        await p.locator('.repeat-reason').filter({hasText:/실제 결과는 판마다/}).waitFor();
        const compare=p.locator('.season-compare');
        const text=await compare.innerText();
        assert.ok(text.includes(previous.result!.actual)&&text.includes(current.result!.actual)&&text.includes(current.card.expectation));
        assert.ok(await compare.evaluate(el=>el.getBoundingClientRect().bottom<=document.querySelector('.recap-done')!.getBoundingClientRect().top));
        assert.ok(await compare.evaluate(el=>{
          const r=el.getBoundingClientRect();
          return r.top>=0&&el.contains(document.elementFromPoint(r.left+r.width/2,r.bottom-4));
        }),'비교 숫자가 첫 화면의 고정 버튼 뒤에 가리지 않음');
        assert.match(await p.locator('.predict-result').innerText(),/90%/);
        if(round===1)await shot(p,'repeat-'+width);
        await p.locator('.recap-done .cta').tap();
        await p.locator('.recap-done .cta').waitFor({state:'detached'});
      }
      await p.locator('.final-head').waitFor();
    }
    if(width===320){
      await p.locator('.notebook summary').tap();
      await p.getByText('이 기기의 수첩 비우기').tap();
      await p.reload();
      await p.locator('.final-head').waitFor();
      assert.equal(await p.locator('.notebook').count(),0);
    }
    console.log(width,'시즌 특집 4판 8편 · 복습 퀴즈 저장 · 반복 기사 비교 · 주문 · 정산 통과');
  }
  // 긴 기사와 320px 첫 주문은 기존 캡처에서 잘린 지점을 같은 조건으로 재현한다.
  const small=await phone(320,568);
  const long=GameRoom.create({code:'997777',mode:'solo',seed:2,now,
    settings:{pace:'quick'},forcedArcs:['proxy','nuvakan'],forced:{'px-1':'race'}});
  hub.rooms.set(long.s.code,long);
  await small.goto(base+'/#/room/'+long.s.code);
  await small.locator('.predictions').waitFor();
  await shot(small,'long-news-320');
  assert.ok(await small.locator('.predictions').evaluate(el=>
    el.getBoundingClientRect().bottom<=document.querySelector('nav.tabs')!.getBoundingClientRect().top),
    '긴 뉴스에서도 예측 버튼이 하단 메뉴 위에 있어야 한다');
  await small.locator('.predictions button').first().tap();
  await small.locator('.predictions button[aria-pressed=true]').waitFor();
  long.skipPhase(now);
  await small.locator('.trade-shortcut').tap();
  await small.getByText('25%',{exact:true}).first().tap();
  await shot(small,'quick-order-320');
  assert.ok(await small.locator('.go').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
  await small.getByText('이번에는 지켜보기',{exact:true}).tap();
  await small.locator('.reflect-open').waitFor();
  assert.ok(await small.locator('.reflect-open').evaluate(el=>el.getBoundingClientRect().bottom<innerHeight));
  await small.locator('.reflect-open').tap();
  await small.locator('.reflection .ghost').first().waitFor();
  await small.locator('.predictions button').last().tap();
  await small.locator('.reflection').getByText(/열 때.*수준.*현재.*미달/).waitFor();
  await small.reload();
  await small.locator('.reflection').getByText(/열 때.*수준.*현재.*미달/).waitFor();
  await small.locator('.reflection').scrollIntoViewIfNeeded();
  await shot(small,'changed-basis-320');
  await small.locator('.reflection .ghost').first().tap();
  await small.locator('.reflection').getByText(/선택한 답/).waitFor();
  await small.locator('.predictions button').first().tap();
  await small.locator('.reflection').getByText(/열 때.*수준.*현재.*미달/).waitFor({state:'detached'});
  const token=long.humans[0].token;
  assert.ok(long.placeOrder(token,'buy-once','G05','buy',1,now).ok);
  assert.ok(long.placeOrder(token,'sell-once','G05','sell',1,now).ok);
  long.skipPhase(now);
  await small.locator('.predict-result').getByText('예측이 맞았어요').waitFor();
  await small.getByText(/판정 기준/).first().waitFor();
  await small.locator('.reflection.reviewed').getByText(/반론 연습 (정답|오답)/).waitFor();
  long.skipPhase(now);
  await small.locator('.predictions').waitFor();
  long.skipPhase(now);
  await small.locator('.trade-shortcut').waitFor();
  long.skipPhase(now);
  await small.locator('.recap-done .cta').waitFor();
  long.skipPhase(now);
  const why=small.locator('.final-head .decision-replay summary');
  await why.waitFor();
  assert.match(await why.innerText(),/예측은 맞았지만 매도가가 매수가보다 낮았어요/);
  assert.match(await why.innerText(),/−10원 · 비용 26원 → −36원/);
  assert.doesNotMatch(await why.innerText(),/발표 전에 팔아/);
  assert.ok(await why.evaluate(el=>el.getBoundingClientRect().bottom<innerHeight));
  await shot(small,'net-loss-320');
  await small.close();
  hub.rooms.delete(long.s.code);
  // 60개 전체 목록은 펼칠 때만, 내 예상액은 부분 매도까지 반영한다.
  const dividendPage=await phone(390,844);
  const div=GameRoom.create({code:'997775',mode:'solo',seed:8,now,settings:{stocks:60,rounds:3,trade:45}});
  hub.rooms.set(div.s.code,div);
  await dividendPage.goto(base+'/#/room/'+div.s.code);
  const note=dividendPage.locator('.dividend-note');
  const summary=note.locator('summary');
  for(let i=1;i<=3;i++){
    await dividendPage.locator('.predictions').waitFor();
    div.skipPhase(now);
    await dividendPage.locator('.trade-shortcut').waitFor();
    const t=div.humans[0].token;
    const items=div.view(t,'player',now).dividend!.items;
    const stock=items[0];
    const won=(n:number)=>n.toLocaleString('ko-KR')+'원';
    if(i===1){
      assert.equal(div.stocks.length,60);
      assert.ok(items.length>5);
      await summary.waitFor();
      assert.equal(await note.locator('details[open]').count(),0);
      assert.equal(await note.getByText(items.at(-1)!.name,{exact:false}).isVisible(),false);
      await summary.tap();
      assert.equal(await note.locator('li').count(),items.length);
      await summary.tap();
      assert.ok(div.placeOrder(t,'div-buy',stock.code,'buy',3,now).ok);
    }else if(i===2){
      await note.getByText('예상 배당금 '+won(stock.dps*3)).waitFor();
      assert.ok(div.placeOrder(t,'div-sell',stock.code,'sell',1,now).ok);
    }
    if(i<3){
      hub.broadcast(div);
      await note.getByText('예상 배당금 '+won(stock.dps*(i===1?3:2))).waitFor();
      assert.ok((await note.innerText()).includes(stock.name));
      assert.ok((await note.innerText()).includes('주당 '+won(stock.dps)));
      assert.ok(await note.evaluate(el=>el.getBoundingClientRect().height<290));
      await note.scrollIntoViewIfNeeded();
      await shot(dividendPage,'dividend-'+i);
    }else{
      await dividendPage.reload();
      await note.getByText('+'+won(stock.dps*2)).waitFor();
      assert.doesNotMatch(await note.innerText(),/예상 배당금/);
      assert.equal(div.humans[0].dividends?.length,1);
    }
    div.skipPhase(now);
    await dividendPage.locator('.recap-done .cta').tap();
    await dividendPage.locator('.recap-done .cta').waitFor({state:'detached'});
  }
  await dividendPage.locator('.final-head').waitFor();
  await dividendPage.close();
  hub.rooms.delete(div.s.code);
  console.log('60종목 · 배당 내역 접기와 부분 매도 후 예상액, 재접속 뒤 입금 통과');
  // 실제 API로 두 계정을 생성합니다. 이전 맞대결 1건만 합성합니다.
  const players=[];
  for(const p of [a,b]){
    await post(p,'register');
    const {code}=await post(p,'career',{stage:1});
    players.push(hub.rooms.get(code)!.humans[0].accountId!);
    hub.rooms.delete(code);
  }
  const record={mode:'friend' as const,twoFriends:true,at:now-60000,rank:1,players:2,returnBp:10,answers:1,correct:1};
  await store.records.save(randomUUID(),players.map((id,i)=>({id,result:{...record,rank:2-i}})));
  await b.goto(base+'/#/profile');
  await b.getByText('내 칭호와 아바타 선택').tap();
  const checkStyle=async()=>{
    const box=await b.locator('.save-style').evaluate(el=>{
      const r=el.getBoundingClientRect();
      return {bottom:r.bottom,height:innerHeight,top:document.querySelector('.character-grid button[aria-pressed=true]')!.getBoundingClientRect().top,
        clickable:el.contains(document.elementFromPoint(r.x+r.width/2,r.bottom-4))};
    });
    assert.ok(box.bottom<=box.height&&box.top>=0&&box.clickable,'선택한 캐릭터와 꾸미기 저장이 함께 보여야 한다 '+JSON.stringify(box));
  };
  await b.locator('.character-grid button').last().tap();
  await shot(b,'characters-320');
  await checkStyle();
  // 운영체제 글꼴에 따라 도움말·미리보기가 몇 줄 더 차지하는 경우도 확인한다.
  const tall=await b.addStyleTag({content:'.customize .hint {line-height:2.5;max-width:205px}'});
  await b.locator('.character-grid button').nth(1).tap();
  await checkStyle();
  await tall.evaluate(el=>{el.parentNode?.removeChild(el)});
  await b.locator('.character-grid button').last().tap();
  await checkStyle();
  await b.locator('.save-style').tap();
  await b.locator('.rank-player').getByRole('img',{name:'밤하늘 부엉이'}).waitFor();
  await b.getByText('친구와 상대 전적').tap();
  await b.getByText('친구 초대 코드 만들기').waitFor();
  await a.goto(base+'/#/profile');
  await a.getByText('친구와 상대 전적').tap();
  await a.getByText('친구 초대 코드 만들기').tap();
  await a.getByText('친구 코드 복사').waitFor();
  const issued={code:await a.locator('.friends b.num').innerText()};
  const pending=await post(b,'friends',{action:'request',code:issued.code});
  assert.equal(pending.friends[0].state,'sent');
  await a.getByRole('button',{name:'수락',exact:true}).tap();
  await b.getByText(/나 1위 .*친구 2위/).waitFor();
  await a.getByText(/나 2위 .*친구 1위/).waitFor();
  await a.goto(base+'/#/profile');
  await a.getByText('내 칭호와 아바타 선택').tap();
  await a.locator('.character-grid button').nth(1).tap();
  await shot(a,'characters');
  await a.getByText('꾸미기 저장').tap();
  await a.locator('.rank-player').getByRole('img',{name:'노을 곰'}).waitFor();
  await a.reload();
  await a.locator('.rank-player').getByRole('img',{name:'노을 곰'}).waitFor();
  await a.getByText('친구와 상대 전적').tap();
  await a.getByText(/나 2위 .*친구 1위/).waitFor();
  await a.getByText(/복수전 방 만들고 초대/).tap();
  await a.getByText(/친구가 10분 안에/).waitFor();
  // 상대방은 처음 열어 둔 목록을 새로고침하지 않는다.
  await b.getByText(/나 1위 .*친구 2위/).waitFor();
  await b.locator('.invite-inbox').getByText(/복수전 초대/).waitFor();
  await b.getByText('초대받은 방 입장').tap();
  await b.locator('.code-big').waitFor();
  assert.equal(await a.locator('.code-big').innerText(),await b.locator('.code-big').innerText());
  await b.locator('.people').getByRole('img',{name:'노을 곰'}).waitFor();
  const outsider=await phone(390,844);
  await post(outsider,'register');
  const publicList=await outsider.request.get(base+'/api/player/friends?room='+await a.locator('.code-big').innerText());
  assert.deepEqual(await publicList.json(),{friends:[]});
  await outsider.close();
  await a.getByText('게임 시작',{exact:true}).tap();
  for(const p of [a,b]){
    await p.locator('.predictions').waitFor();
    await shot(p,'friends-'+p.viewportSize()!.width);
  }
  const quick=[...hub.rooms.values()].filter(r=>r.s.settings?.pace==='quick');
  assert.equal(quick.length,1);
  for(let i=1;i<=2;i++){
    await a.locator('.predictions').waitFor();
    await b.locator('.predictions').waitFor();
    await a.locator('.predictions button').first().tap();
    await b.locator('.predictions button').last().tap();
    quick[0].skipPhase(now);
    await a.locator('.live-dot').waitFor();
    quick[0].skipPhase(now);
    await a.locator('.recap-done .cta').waitFor();
    await b.locator('.recap-done .cta').waitFor();
    for(const p of [a,b]){
      assert.match(await p.locator('.predict-result').innerText(),/내 선택/);
      assert.doesNotMatch(await p.locator('.predict-result').innerText(),/명 중/);
    }
    await b.locator('.rank-moves').getByRole('img',{name:'노을 곰'}).waitFor();
    quick[0].skipPhase(now);
  }
  await a.locator('.final-head').waitFor();
  await b.locator('.final-head').waitFor();
  await b.locator('.duel.direct').getByRole('img',{name:'노을 곰'}).waitFor();
  await a.locator('.final-actions').getByText('번개전 초대').waitFor();
  assert.ok(await b.locator('.extra-round button').evaluate(el=>{
    const rect=el.getBoundingClientRect();
    return rect.top>=0&&rect.bottom<=innerHeight&&rect.bottom<=document.querySelector('.final-actions .challenge')!.getBoundingClientRect().top;
  }),'무승부 첫 화면에서 재대전보다 연장전 먼저');
  await shot(b,'direct-final');
  await a.getByRole('button',{name:'예측 비교로 이동'}).tap();
  assert.ok(await a.locator('.compare-choices').evaluate(el=>el===document.activeElement));
  await a.locator('.compare-choices button').tap();
  await b.getByText('친구와 함께 공개하기').waitFor();
  assert.equal(await b.locator('.choices-grid').count(),0);
  for(const p of [a,b])assert.equal(await p.locator('.duel-summary [role=status]').count(),0);
  await b.locator('.compare-choices button').tap();
  for(const p of [a,b]){
    await p.locator('.choices-row').nth(1).waitFor();
    const preview=p.locator('.duel-summary [role=status]');
    assert.match(await preview.innerText(),/공통 2문제.*평가액 무승부/);
    assert.ok(await preview.evaluate(el=>el.getBoundingClientRect().bottom<document.querySelector('.final-actions')!.getBoundingClientRect().top));
    const score=p.locator('.duel-score');
    assert.match(await score.innerText(),/둘 다 답한 2문제/);
    assert.match(await score.innerText(),/판단이 갈린/);
    await score.scrollIntoViewIfNeeded();
    await shot(p,'shared-score-'+p.viewportSize()!.width);
    const row=p.locator('.choices-row').first();
    await row.scrollIntoViewIfNeeded();
    const picks=await row.locator(':scope>span').allInnerTexts();
    assert.equal(picks.length,2);
    assert.notEqual(picks[0].split('\n')[0],picks[1].split('\n')[0]);
    assert.ok(picks.every(pick=>/기대보다 좋다|기대 수준이다|기대보다 나쁘다/.test(pick)));
  }
  await b.locator('.choices-grid').getByRole('img',{name:'밤하늘 부엉이'}).waitFor();
  await b.locator('.choices-grid').getByRole('img',{name:'노을 곰'}).waitFor();
  await shot(b,'compare-320');
  await b.locator('.compare-choices button').tap();
  for(const p of [a,b]){
    await p.locator('.choices-grid').waitFor({state:'detached'});
    assert.equal(await p.locator('.duel-score,.duel-summary [role=status]').count(),0);
  }
  await b.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
  const extra=a.locator('.extra-round button');
  const accept=b.getByText('동의하고 15초 시작');
  const friends=store.records.friends;
  const accepted=friends.accepted.bind(friends);
  let release!:()=>void;
  const delay=new Promise<void>(resolve=>{release=resolve});
  friends.accepted=async(x,y)=>{await delay;return accepted(x,y)};
  try{
    await extra.tap();
    assert.ok(await extra.isDisabled(),'관계 확인 중 중복 제안 차단');
  }finally{release();friends.accepted=accepted}
  await accept.waitFor();
  const jump=b.getByRole('button',{name:'연장전 제안 보기'});
  await jump.waitFor();
  assert.ok(await b.evaluate(()=>window.scrollY>500),'제안만으로 복기 위치를 바꾸지 않음');
  await shot(b,'extra-notice-320');
  await extra.filter({hasText:'취소'}).tap();
  await accept.waitFor({state:'detached'});
  await jump.waitFor({state:'detached'});
  await extra.filter({hasText:'친구에게 제안'}).tap();
  await jump.tap();
  await jump.waitFor({state:'detached'});
  assert.ok(await accept.evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
  assert.equal(await b.locator('.extra-picks').count(),0,'제안 보기와 동의는 별개');
  await accept.tap();
  for(const p of [a,b])await p.locator('.extra-picks').waitFor();
  for(const p of [a,b]){
    assert.ok(await p.locator('.extra-picks').evaluate(el=>
      el.previousElementSibling?.textContent?.includes('단서')&&el.getBoundingClientRect().bottom<=innerHeight));
  }
  await shot(b,'extra-320');
  await a.locator('.extra-picks button').first().tap();
  await b.locator('.extra-picks button').last().tap();
  for(const p of [a,b])await p.locator('.extra-round').getByText(/내 답/).waitFor();
  await b.reload();
  await b.locator('.extra-round').getByText(/내 답/).waitFor();
  assert.equal(await b.locator('.extra-round strong').count(),0);
  now+=15000;
  for(const p of [a,b])await p.locator('.extra-round strong').waitFor();
  assert.deepEqual((await post(a,'friends',{action:'list'})).friends[0].games,{wins:0,draws:1,losses:1});
  // 복기에서 직접 초대하면 상대방은 홈에서 실시간으로 초대를 보고 거절할 수 있다.
  await b.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
  const before=hub.rooms.size;
  await a.locator('.final-actions').getByText('번개전 초대').tap();
  await a.getByText(/친구가 10분 안에/).waitFor();
  await b.locator('.invite-jump').getByText(/번개전 초대/).waitFor();
  await b.getByRole('button',{name:'번개전 초대 보기'}).tap();
  await b.locator('.final .invite-inbox').getByText('초대받은 방 입장').waitFor();
  assert.ok(await b.locator('.invite-inbox').evaluate(el=>el.getBoundingClientRect().top>=0));
  assert.equal(await b.locator('.final-actions .challenge').count(),0);
  assert.equal(hub.rooms.size,before+1);
  assert.equal(quick[0].s.nextRoomCode,await a.locator('.code-big').innerText());
  await b.goto(base);
  await b.locator('.returning .welcome').waitFor();
  await b.locator('.invite-inbox').getByText('초대받은 방 입장').waitFor();
  await b.locator('.invite-inbox').getByText('거절').tap();
  await b.locator('.invite-inbox').waitFor({state:'detached'});
  await b.locator('.invite-note').filter({hasText:'초대를 거절했어요.'}).waitFor();
  await a.getByText(/초대가 종료됐어요/).first().waitFor();
  assert.equal(await a.getByText(/친구가 10분 안에/).count(),0);
  assert.equal((await post(b,'friends',{action:'list'})).friends[0].room,undefined);
  await b.goto(base+'/#/room/'+quick[0].s.code);
  await b.locator('.duel.direct').waitFor();
  await b.getByRole('button',{name:'친구가 만든 방 입장'}).waitFor();
  await b.locator('.join-note').filter({hasText:/거절해도.*따로 입장/}).waitFor();
  assert.equal(await b.getByRole('button',{name:'다음 판으로'}).count(),0);
  assert.equal(hub.rooms.size,before+1);
  console.log('홈 초대와 거절 · 대기실 친구 표시와 외부 계정 분리 통과');
  // 실제 재대전에서는 한 명만 두 번째 예측에 참여하고 첫 라운드에 전량 매도한다.
  await b.getByRole('button',{name:'친구가 만든 방 입장'}).tap();
  await b.locator('.code-big').waitFor();
  await a.getByText('게임 시작',{exact:true}).tap();
  const nextRoom=hub.rooms.get(quick[0].s.nextRoomCode!)!;
  for(let i=1;i<=2;i++){
    await a.locator('.predictions button').first().tap();
    await a.locator('.predictions [aria-pressed=true]').first().waitFor();
    if(i===1){
      await b.locator('.predictions button').last().tap();
      await b.locator('.predictions [aria-pressed=true]').first().waitFor();
    }
    nextRoom.skipPhase(now);
    await a.locator('.trade-shortcut').waitFor();
    if(i===1){
      await a.locator('.trade-shortcut').tap();
      for(const side of ['buy','sell']){
        await a.locator('[data-s='+side+']').tap();
        await a.locator('#order-qty').fill('1');
        await a.locator('.go').tap();
        await a.locator('.toast').filter({hasText:side==='buy'?'출금':'입금'}).waitFor();
      }
      await a.locator('.sheet-head button').first().tap();
    }
    nextRoom.skipPhase(now);
    for(const p of [a,b])await p.locator('.recap-done .cta').waitFor();
    nextRoom.skipPhase(now);
  }
  await a.locator('.duel-summary').filter({hasText:/발표 전 전량 매도.*비용/}).waitFor();
  await a.locator('.compare-choices button').tap();
  await b.getByText('친구와 함께 공개하기').tap();
  await a.locator('.duel-summary').filter({hasText:/공통 1문제.*평가액 친구 승리/}).waitFor();
  await b.locator('.duel-summary').filter({hasText:/공통 1문제.*평가액 나 승리/}).waitFor();
  assert.doesNotMatch(await b.locator('.duel-summary').innerText(),/전량 매도|비용/);
  await a.evaluate(()=>window.scrollTo(0,0));
  await shot(a,'duel-replay-390');
  // 로컬 메모리에 이번 검사용으로 만든 계정에만 실행합니다. 코드 입력 이후에는 화면을 저장하지 않습니다.
  const temp=await phone(320,568);
  const {loginKey}=await post(temp,'register');
  await post(temp,'logout');
  await temp.goto(base+'/#/delete-account');
  await temp.locator('form input').fill(loginKey);
  await temp.getByRole('button',{name:'로그인',exact:true}).tap();
  const remove=temp.getByRole('button',{name:'계정과 전적 영구 삭제'});
  await remove.waitFor();
  assert.ok(await remove.isDisabled());
  assert.ok((await (await temp.request.get(base+'/api/player')).json()).profile);
  await temp.locator('form input').fill(loginKey);
  await remove.tap();
  await temp.getByText('계정 삭제가 완료됐어요.').waitFor();
  assert.equal((await (await temp.request.get(base+'/api/player')).json()).profile,null);
  assert.equal((await temp.request.post(base+'/api/player/login',{headers:{origin:base},data:{key:loginKey}})).status(),401);
  console.log('웹 삭제 안내 → 로그인 → 별도 확인 → 삭제 후 세션 종료 통과');
  assert.deepEqual(errors,[]);
  console.log('캐릭터 저장 · 전적 비교 · 두 기기 복수전과 종료 후 전적 갱신 통과');
} finally {
  await browser.close();
  await hub.close();
}
