import assert from 'node:assert/strict';
import path from 'node:path';
import {marketFill,quoteBook,feeOf} from '../shared/rules';
import { chromium, type Locator, type Page } from 'playwright';
import { Hub } from '../server/src/hub';
import {mockLogin} from './identity-e2e';
import { GameRoom } from '../server/src/room';

let now=Date.now;
const dir=process.argv.includes('--baseline')?'e2e-output/release-baseline-0ea605b/dist':'dist';
const hub=new Hub({allowTestHooks:true,now:()=>now(),staticDir:path.resolve(dir)});
const base='http://127.0.0.1:'+await hub.listen(0);
const browser=await chromium.launch();
const errors:string[]=[];
const shot=(page:Page,name:string)=>page.screenshot({path:'e2e-output/release/'+name+'.png'});
async function phone(width=390,height=844){
  const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  p.setDefaultTimeout(7000);
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript((large)=>{
    localStorage.setItem('tteoksang::tutorial','1');
    if(large){localStorage.setItem('tteoksang:text','large');localStorage.setItem('tteoksang:theme','dark');}
  },width!==390);
  return p;
}
async function fit(p:Page) {
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),'화면 가로 넘침');
}
async function firstOrder(){
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const version=dir==='dist'?'new':'before';
  p.setDefaultTimeout(10000);
  let taps=0,scrolls=0;
  const press=async(button:Locator)=>{
    await button.waitFor();
    if(!await button.evaluate(el=>{
      const box=el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2));
    })){
      scrolls++;
      await button.evaluate(el=>el.scrollIntoView({block:'center'}));
    }
    await button.tap();taps++;
  };
  await p.route('**/api/player',route=>route.abort());
  await p.route('**/api/rooms',route=>route.continue({postData:JSON.stringify({...route.request().postDataJSON(),seed:8})}));
  await p.goto(base);
  for(let i=0;i<4;i++)await press(p.getByRole('button',{name:'다음',exact:true}));
  await press(p.getByRole('button',{name:'시작하기',exact:true}));
  await shot(p,version+'-home');
  await press(p.getByRole('button',{name:/튜토리얼로 시작/}));
  await p.locator('.predictions').waitFor();
  await press(p.locator('.predictions button').first());
  await p.locator('.predictions [aria-pressed=true]').waitFor();
  const room=hub.rooms.get(new URL(p.url()).hash.split('/').at(-1)!)!;
  room.skipPhase(Date.now());
  await p.locator('.live-dot').waitFor();
  await shot(p,version+'-trade');
  await press(p.getByRole('button',{name:/종목 보기/}).first());
  await press(p.getByRole('button',{name:'25%',exact:true}));
  const qty=await p.locator('#order-qty').inputValue();
  const live=room.s.live!;
  const target=room.view(room.humans[0].token,'player',Date.now()).news[0].cards[0].card.targets[0];
  live.halts={[target]:{from:live.k,until:live.k+15,dir:1}};
  hub.broadcast(room);
  await p.locator('.vi-note').waitFor({state:'attached'});
  assert.ok(await p.locator('.go').isDisabled(),'VI 중 매수 금지');
  assert.match(await p.locator('.go').innerText(),/거래 정지.*초/);
  await shot(p,'vi-order');
  live.halts={};
  hub.broadcast(room);
  await p.locator('.go:enabled').waitFor();
  assert.equal(await p.locator('#order-qty').inputValue(),qty);
  assert.equal(room.humans[0].fills.length,0);
  const total=await p.locator('.order-total b').first().innerText();
  await press(p.locator('.go'));
  await p.locator('.toast').filter({hasText:'매수'}).waitFor();
  const paid=10000000-room.humans[0].cash;
  console.log(version,'390x844 튜토리얼 · 온보딩 포함 탭',taps,'스크롤',scrolls,'예상',total,'실결제',paid);
  assert.equal(room.humans[0].fills.length,1);
  await p.close();
}
async function market(width:number,height:number,stocks:10|60){
  const p=await phone(width,height);
  const room=GameRoom.create({mode:'solo',code:String(810000+width),seed:8,now:Date.now(),settings:{stocks,trade:120,rounds:5,level:'easy'}});
  hub.rooms.set(room.s.code,room);
  await p.goto(base);
  await p.getByText('건너뛰기',{exact:true}).tap();
  await p.locator('.home-dock').waitFor();
  await shot(p,'home-'+width);
  await fit(p);
  if(width===390){
    const r=await p.request.post(base+'/api/player/register',{headers:{origin:base},data:{}});
    assert.ok(r.ok());
    await p.reload();
    await p.locator('.returning .welcome').waitFor();
    await shot(p,'return');
  }
  await p.goto(base+'/#/room/'+room.s.code);
  await p.locator('.predictions').waitFor();
  room.skipPhase(Date.now());
  await p.locator('.cash-strip').waitFor();
  await shot(p,'trade-'+width);
  await fit(p);
  await p.getByRole('button',{name:'종목 찾기'}).tap();
  const rows=p.locator('.stock-search .row');
  await rows.first().waitFor();
  assert.equal(await rows.count(),stocks);
  await p.getByLabel('종목 정렬').selectOption('price');
  await p.locator('#stock-query').fill((await rows.first().locator('b').first().innerText()).trim());
  assert.equal(await rows.count(),1);
  await p.locator('#stock-query').fill('');
  await p.getByLabel('종목 정렬').selectOption('default');
  await p.locator('#stock-query').blur();
  await shot(p,'find-'+width);
  for(let i=0;i<(width===390?5:1);i++){
    await rows.nth(i).tap();
    await p.locator('.favorite-toggle').first().tap();
    await p.locator('#order-qty').fill(String(i+1));
    if(i===0){
      await shot(p,'order-'+width);
      const more=p.getByText('차트·기업 정보',{exact:true});
      if(await more.isVisible())await more.tap();
      await p.getByText('차트 크게 보기',{exact:true}).tap();
      await p.locator('.chart-zoom').waitFor();
      await shot(p,'zoom-'+width);
      await p.goBack();
      await p.locator('.chart-zoom').waitFor({state:'detached'});
      assert.equal(await p.locator('#order-qty').inputValue(),'1');
    }
    const me=room.s.players.find(a=>a.kind==='human')!;
    const before=me.cash;
    const preview=await p.locator('.order-total').first().evaluate(el=>({
      tick:Number(el.getAttribute('data-tick')),cost:Number(el.querySelector('b')!.textContent!.replace(/\D/g,''))
    }));
    // 320px는 가격이 갱신된 다음에 체결해, 견적과 실제 결제 시점이 다를 때도 따로 검산한다.
    if(width===320&&i===0)await p.locator(`.order-total[data-tick]:not([data-tick="${preview.tick}"])`).first().waitFor();
    await p.locator('.go').tap();
    await p.locator('.toast').filter({hasText:'매수 '+(i+1)+'주'}).waitFor();
    const f=me.fills.at(-1)!;
    assert.equal(before-me.cash,f.price*f.qty+f.fee);
    const quote=(k:number)=>{
      const price=room.s.live!.paths[f.code][k];
      const gross=marketFill(quoteBook(f.code,price,room.s.prices[f.code],f.round,k),'buy',f.qty)!.price*f.qty;
      return gross+feeOf(gross);
    };
    assert.equal(preview.cost,quote(preview.tick),'화면 시점의 예상액');
    assert.equal(before-me.cash,quote(f.k!),'서버 도착 시점의 체결액');
    console.log(width,i+1,'예상 / 체결',preview.cost,before-me.cash,'시세 시점',preview.tick,f.k);
    await p.locator('.sheet-head button').first().tap();
  }
  await p.locator('.tabs button').first().tap();
  await p.locator('.mine + [aria-label="관심종목"]').waitFor();
  await p.locator('.toast').waitFor({state:'hidden'});
  await shot(p,'holdings-'+width);
  assert.ok(await p.locator('.mine .row-main small').evaluateAll(items=>
    items.length>0 && items.every(el=>el.scrollWidth<=el.clientWidth+1)
  ),width+'px 보유 단가가 잘림');
  if(width===390){
    await p.getByText('순서 편집').tap();
    const next=await p.locator('.move-stock b').nth(1).innerText();
    await p.locator('.move-stock').first().getByRole('button',{name:/아래로/}).tap();
    await p.reload();
    await p.locator('[aria-label="관심종목"] .row').first().waitFor();
    assert.ok((await p.locator('[aria-label="관심종목"] .row').first().innerText()).includes(next));
    assert.equal(await p.locator('.mine .row').count(),5);
  }
  await fit(p);
  await p.close();
}
try {
  await firstOrder();
  if(dir==='dist'){
  for(const [width,height] of [[390,844],[320,568]]){
    const lesson=await phone(width,height);
    await lesson.goto(base+'/#/lessons/candle');
    const play=lesson.getByRole('button',{name:'체결 재생하기',exact:true});
    await play.waitFor();
    const top=await play.evaluate(el=>el.getBoundingClientRect().top+scrollY);
    await play.tap();
    const solve=lesson.getByRole('button',{name:'문제 풀기',exact:true});
    await solve.waitFor();
    const offset=await solve.evaluate(el=>el.getBoundingClientRect().top+scrollY);
    assert.ok(Math.abs(offset-top)<44,'체결 재생 뒤 문제 풀기가 같은 자리에 있어야 한다');
    assert.equal(await lesson.locator('.steps [aria-current=step]').count(),1);
    await fit(lesson);
    await shot(lesson,'lesson-'+width);
    await solve.tap();
    await lesson.locator('.quiz .q:focus').waitFor();
    const question=await lesson.locator('.quiz .q').boundingBox();
    const chart=await lesson.locator('.chart').boundingBox();
    assert.ok(question&&question.y>=0&&chart&&chart.y+chart.height<=height,'문제와 차트를 한 화면에서 봐야 한다');
    const answers=await lesson.locator('.candle-parts').boundingBox();
    assert.ok(question&&answers&&question.y+question.height<answers.y,'문제가 답보다 먼저 나와야 한다');
    await fit(lesson);
    await shot(lesson,'question-'+width);
    await lesson.locator('.candle-parts button').filter({hasText:'저가 9,800원'}).tap();
    const result=lesson.locator('.quiz .correct:focus');
    await result.waitFor();
    const visible=await result.evaluate(el=>el.getBoundingClientRect().top>=0 && el.getBoundingClientRect().bottom<=document.documentElement.clientHeight);
    await shot(lesson,'correct-'+width);
    await lesson.goto(base+'/#/lessons/compare');
    await solve.tap();
    await lesson.locator('[aria-label="10분 거래량 405주"]').tap();
    const volume=lesson.locator('.answer tbody tr').last().locator('td').last();
    await volume.waitFor();
    assert.match(await volume.innerText(),/405/);
    await fit(lesson);
    await lesson.locator('.answer .correct:focus').waitFor();
    const right=await volume.evaluate(el=>el.getBoundingClientRect().right);
    assert.ok(right<=width && visible,`폭 ${width}, 거래량 열 끝 ${right}, 채점 표시 ${visible}`);
    await lesson.locator('.answer table').scrollIntoViewIfNeeded();
    await shot(lesson,'volume-'+width);
    // 긴 해설과 0bp 막대를 같은 라운드에 고정해 무작위 시나리오에서도 빠뜨리지 않습니다.
    const room=GameRoom.create({mode:'solo',code:String(890000+width),now:Date.now(),seed:18,
      settings:{rounds:5,stocks:10},forcedArcs:['theme','nuvakan'],forced:{'th-1':'noplan','nu-1':'pass'}});
    hub.rooms.set(room.s.code,room);
    await lesson.goto(base+'/#/room/'+room.s.code);
    await lesson.locator('.predictions').first().waitFor();
    room.skipPhase(Date.now());
    await lesson.locator('.live-dot').first().waitFor();
    room.skipPhase(Date.now());
    await lesson.locator('.recap-done').waitFor();
    const details=lesson.locator('details.more').filter({has:lesson.locator('.bars')});
    assert.equal(await details.count(),2);
    for (const summary of await details.locator('summary').all()) await summary.tap();
    await fit(lesson);
    const zero=details.nth(1).locator('.bar-row').first();
    assert.match(await zero.innerText(),/사건 결과\s*0bp/);
    assert.equal(await zero.locator('.bar i').evaluate(el=>el.getBoundingClientRect().width),0);
    await details.first().locator('.impact').scrollIntoViewIfNeeded();
    await shot(lesson,'reason-'+width);
    await lesson.close();
  }
  const a=await phone();
  const api=(path:string,data:object)=>a.request.post(base+'/api/player/'+path,{headers:{origin:base},data});
  now=()=>Date.parse('2026-12-31T12:00:00Z');
  const account=await (await api('register',{})).json();
  assert.ok((await api('daily',{day:account.profile.progress.day,choice:'meet',percent:25})).ok());
  now=()=>Date.parse('2027-01-01T12:00:00Z');
  await a.goto(base+'/#/daily');
  await a.getByText('내 참여 달력과 지난 문제').tap();
  await a.getByText('이전 달').tap();
  await a.getByRole('button',{name:/12월 31일/}).tap();
  await a.getByText(/다시 풀기 ·/).waitFor();
  assert.equal(await a.locator('.calendar .daily-reason').count(),0);
  await a.locator('.calendar .seg button').first().tap();
  await a.getByText(/당시 선택/).waitFor();
  assert.match(await a.locator('.calendar .daily-reason').innerText(),/사건 영향 .*전체 등락/);
  await fit(a);
  await shot(a,'calendar');
  await a.goto(base+'/#/profile');
  await a.getByText('내 칭호와 아바타 선택').tap();
  await a.getByLabel('칭호',{exact:true}).selectOption('첫걸음');
  await a.getByLabel('아바타',{exact:true}).selectOption('🔎');
  await a.getByText('꾸미기 저장').tap();
  await a.locator('.rank-player').getByText('🔎').waitFor();
  await a.reload();
  await a.locator('.rank-player').getByText('🔎').waitFor();
  await shot(a,'style');
  now=Date.now;
  await a.goto(base+'/#/career');
  await a.getByText('1단계 시작').tap();
  await a.locator('.predictions').waitFor();
  const stage=[...hub.rooms.values()].find(r=>r.s.career===1)!;
  await a.reload();
  await a.locator('.predictions').waitFor();
  stage.skipPhase(Date.now());
  await a.locator('.live-dot').waitFor();
  await a.locator('.news button.ghost').first().tap();
  await a.locator('#order-qty').fill('1');
  await a.locator('.go').tap();
  await a.locator('.toast').filter({hasText:'매수 1주'}).waitFor();
  await a.locator('.sheet-head button').first().tap();
  stage.skipPhase(Date.now());
  await a.getByText(/에 미친 영향$/).first().waitFor();
  await a.locator('.toast').waitFor({state:'hidden'});
  await shot(a,'news-impact');
  await a.locator('.recap-done .cta').tap();
  await a.getByText('체결 대금 + 매수 수수료').tap();
  await a.getByText('다음 단계 시작').waitFor();
  await a.reload();
  await a.getByText('다음 단계 시작').waitFor();
  assert.equal(await a.getByText('체결 대금 + 매수 수수료').count(),0);
  await shot(a,'career');
  await a.getByText('커리어 목록').tap();
  await a.getByText('2단계 시작').waitFor();
  await a.getByText('최근 결과와 확인 문제').tap();
  await a.getByText('다음 단계 시작').waitFor();
  await a.close();
  await market(390,844,60);
  await market(320,568,10);
  await market(412,915,60);
  assert.deepEqual(errors,[]);
  await mockLogin(browser);
  }
} finally {await browser.close();await hub.close();}
