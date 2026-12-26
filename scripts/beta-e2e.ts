/* 로컬 합성 기기. 거래 판단은 화면에서만 하고, 뉴스와 장중 시계만 건너뛴다. */
import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium, type Locator, type Page } from 'playwright';
import { Hub } from '../server/src/hub';
const hub = new Hub({ staticDir:path.resolve('dist'), allowTestHooks:true });
const base = 'http://127.0.0.1:'+await hub.listen(0);
const browser = await chromium.launch();
const errors:string[] = [];
const shot = (p:Page,name:string) => p.screenshot({path:'e2e-output/beta/'+name+'.png',animations:'disabled'});
const button = (p:Page,name:string) => p.getByRole('button',{name,exact:true});
async function phone(width:number,height:number) {
  const p = await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  p.setDefaultTimeout(8000);
  if (width!==390) await p.addInitScript(()=>{
    localStorage.setItem('tteoksang:text','large');
    localStorage.setItem('tteoksang:theme','dark');
  });
  p.on('pageerror',e=>errors.push(e.message));
  return p;
}
async function fits(p:Page){
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),'가로 넘침');
}
async function onScreen(el:Locator){
  await el.waitFor();
  assert.ok(await el.evaluate(e=>{
    const r=e.getBoundingClientRect();
    return r.top>=0 && r.bottom<=innerHeight && e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  }),'버튼이 첫 화면에서 잘리거나 가려졌습니다.');
}
async function quickStart(){
  for (const [width,height] of [[320,568],[390,844],[412,915]]) {
    const p=await phone(width,height);
    await p.route('**/api/rooms',r=>r.continue({postData:JSON.stringify({...r.request().postDataJSON(),seed:8})}));
    await p.goto(base);
    const start=button(p,'바로 연습하기');
    await onScreen(start);
    await fits(p);
    await shot(p,'start-'+width);
    if(width!==390){
      await button(p,'건너뛰기').tap();
      await onScreen(button(p,'친구 방 만들기'));
      await shot(p,'home-'+width);
      await p.close();
      continue;
    }
    let taps=0;
    const press=async (el:Locator)=>{await onScreen(el);await el.tap();taps++;};
    await press(start);
    await press(p.locator('.predictions button').first());
    await p.locator('.predictions [aria-pressed=true]').waitFor();
    const room=hub.rooms.get(new URL(p.url()).hash.split('/').at(-1)!)!;
    assert.equal(room.config.rounds,1);
    room.skipPhase(Date.now());
    await p.locator('.live-dot').waitFor();
    await press(p.getByRole('button',{name:/종목 보기/}).first());
    await press(button(p,'25%'));
    await press(p.locator('button.go'));
    await p.locator('.toast').filter({hasText:'매수'}).waitFor();
    assert.equal(taps,5);
    assert.equal(room.humans[0].fills.length,1);
    console.log('  ✓ 첫 화면에서 예측과 예상액 확인 후 주문까지 5번 탭, 스크롤 0회');
    await p.close();
  }
}
async function closeSettings(p:Page){
  // dialog.close() 뒤 React가 설정 창을 정리하면서 history.back()을 비동기로 호출한다.
  // 이전 화면으로 복귀하기 전에 새로고침하면 Chromium이 탐색을 취소할 수 있다.
  await p.waitForFunction(()=>!!history.state?.sheet);
  await button(p,'닫기').tap();
  await p.getByRole('dialog',{name:'설정',exact:true}).waitFor({state:'hidden'});
  await p.waitForFunction(()=>!history.state?.sheet);
}
async function measure(){
  const p=await phone(390,844);
  const sent:string[]=[];
  await p.route('**/api/beta/usage',async r=>{
    const request = r.request(), headers=await request.allHeaders();
    if(headers.cookie||headers.authorization) errors.push('통계에 인증 정보 포함');
    const payload=request.postDataJSON();
    if(Object.keys(payload).join()!=='metric') errors.push('통계에 추가 값 포함');
    sent.push(payload.metric);
    await r.continue();
  });
  await p.goto(base);
  await button(p,'건너뛰기').tap();
  const signup=await p.request.post(base+'/api/player/register',{headers:{origin:base},data:{}});
  assert.ok(signup.ok());
  await button(p,'설정').tap();
  const consent=p.getByLabel('이용 통계 보내기',{exact:false});
  assert.equal(await consent.isChecked(),false);
  assert.deepEqual(sent,[]);
  const visit=p.waitForResponse(r=>r.url()===base+'/api/beta/usage');
  await consent.check();
  assert.equal((await visit).status(),204);
  await closeSettings(p);
  await p.getByRole('button',{name:/튜토리얼로 시작/}).tap();
  await p.locator('.predictions button').first().tap();
  await p.locator('.predictions [aria-pressed=true]').waitFor();
  await p.reload();
  await p.locator('.predictions [aria-pressed=true]').waitFor();
  const room=hub.rooms.get(new URL(p.url()).hash.split('/').at(-1)!)!;
  room.skipPhase(Date.now());
  await p.locator('.live-dot').waitFor();
  await p.getByRole('button',{name:/종목 보기/}).first().tap();
  await p.locator('#order-qty').fill('1');
  await p.locator('button.go').tap();
  await p.locator('.toast').filter({hasText:'매수'}).waitFor();
  await p.locator('.sheet-head button').first().tap();
  room.skipPhase(Date.now());
  await p.locator('.recap-done .cta').tap();
  await button(p,'한 판 더').tap();
  await p.waitForURL(url=>url.hash.startsWith('#/room/')&&!url.hash.endsWith(room.s.code));
  await p.locator('.predictions').waitFor();
  assert.deepEqual([...sent].sort(),['visit','play','predict','fill','finish','again'].sort());
  await p.goto(base);
  await button(p,'설정').tap();
  assert.ok(await consent.isChecked());
  await closeSettings(p);
  await p.clock.setFixedTime(new Date(Date.now()+86400000));
  await p.reload();
  await button(p,'설정').tap();
  assert.deepEqual(sent.slice(6).sort(),['back','visit']);
  await consent.uncheck();
  await p.reload();
  await p.locator('.home-dock').waitFor();
  assert.equal(sent.length,8);
  assert.equal(await p.evaluate(()=>localStorage.getItem('tteoksang:usage-today')),null);
  await p.close();
  console.log('  ✓ 선택 전·철회 후 통계 없음, 쿠키 제외, 첫 판의 6항목과 새로고침 중복 방지');
}

async function report(){
  const p=await phone(390,844);
  const path='**/api/beta/feedback';
  let sent=0;
  let release!:()=>void;
  const wait=new Promise<void>(r=>{release=r;});
  await p.route(path, async r=>{
    sent++;
    const headers=await r.request().allHeaders();
    if(headers.cookie||headers.authorization)errors.push('제보에 인증 정보 포함');
    const keys=Object.keys(r.request().postDataJSON()).sort().join();
    if(keys!=='area,frequency,kind,reason')errors.push('제보에 추가 값 포함');
    if(sent===1)return r.fulfill({status:503});
    await wait;
    return r.continue();
  });
  await p.goto(base);
  await button(p,'건너뛰기').tap();
  await p.locator('.home-dock').waitFor();
  await shot(p,'home-390');
  await button(p,'베타 의견·오류 제보').tap();
  const form=p.locator('.beta-form');
  await form.getByRole('combobox',{name:'화면',exact:true}).selectOption('order');
  const submit=button(p,'의견 보내기');
  assert.ok(await submit.isDisabled());
  await form.getByLabel('어떤 오류였나요?').selectOption('tap');
  await form.getByLabel('발생 횟수').selectOption('often');
  assert.equal(sent,0);
  await shot(p,'feedback-390');
  await submit.tap();
  await p.getByRole('alert').waitFor();
  assert.equal(await form.getByLabel('어떤 오류였나요?').inputValue(),'tap');
  try{
    await submit.tap();
    assert.ok(await button(p,'보내는 중…').isDisabled());
  }finally{release();}
  await p.getByText('접수했어요').waitFor();
  assert.equal(sent,2);
  await button(p,'확인').tap();
  await p.locator('.beta-dialog[open]').waitFor({state:'hidden'});
  await p.setViewportSize({width:320,height:568});
  await button(p,'설정').tap();
  await p.getByLabel('글자 크게',{exact:true}).check();
  await p.getByLabel('다크 모드',{exact:true}).check();
  await p.getByRole('dialog',{name:'설정',exact:true}).getByRole('button',{name:'베타 의견·오류 제보'}).tap();
  await button(p,'개선 제안').tap();
  await form.getByLabel('내용').selectOption('simpler');
  await fits(p);
  assert.ok(await form.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await onScreen(submit);
  assert.ok(await submit.evaluate(el=>el.getBoundingClientRect().bottom<=el.closest('dialog')!.getBoundingClientRect().bottom),'전송 버튼이 잘렸습니다.');
  await shot(p,'feedback-320');
  await p.goBack();
  await p.locator('.beta-dialog[open]').waitFor({state:'hidden'});
  assert.ok(await p.getByRole('dialog',{name:'설정',exact:true}).isVisible());
  assert.equal(sent,2);
  await p.close();
  console.log('  ✓ 비회원 제보·실패 후 재시도·중복 방지·320px 큰 글자와 설정 복귀');
}

try{
  await quickStart();
  await measure();
  await report();
  assert.deepEqual(errors,[]);
}finally{await browser.close();await hub.close();}
