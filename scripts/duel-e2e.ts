/* 이 검사는 대기 시간을 줄이지 않는다. 60초 경과 뒤 두 계정이 동의해야 랭크가 시작된다. */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Page } from 'playwright';
import { Hub } from '../server/src/hub';
import { DUEL_WAIT_SECONDS } from '../shared/ranking';

const hub = new Hub({staticDir:path.resolve('dist')});
const base = 'http://127.0.0.1:'+await hub.listen(0);
const browser = await chromium.launch();
const errors:string[]=[];
const button = (p:Page,name:string)=>p.getByRole('button',{name,exact:true});
const allow = '2인 랭크도 허용하기';
const onlyFour = '4인전만 기다리기';
const check = async (p:Page,name:string)=>{
  await p.waitForTimeout(300);
  assert.equal(await p.locator('.login-key').count(),0);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1), name);
  if (process.env.RANK_SHOTS==='1') {
    mkdirSync('e2e-output/duel',{recursive:true});
    await p.screenshot({path:'e2e-output/duel/'+name+'.png',animations:'disabled'});
  }
};
try {
  const pair=await Promise.all([[390,844],[320,568]].map(async ([width,height])=>{
    const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
    p.on('pageerror',e=>errors.push(e.name));
    p.setDefaultTimeout(12000);
    await p.goto(base);
    await button(p,'건너뛰기').tap();
    if(width===320){
      await button(p,'설정').tap();
      for(const name of ['다크 모드','글자 크게']) await p.getByLabel(name,{exact:true}).check();
      await button(p,'닫기').tap();
    }
    await p.locator('.rank-entry:not(.daily-entry)').tap();
    await button(p,'새 계정 만들기').tap();
    await p.getByLabel('두 코드를 따로 저장했어요').check();
    await button(p,'코드를 보관했어요').tap();
    await button(p,'상대 찾기').waitFor();
    return p;
  }));
  const [a,b]=pair;
  const start=Date.now();
  await Promise.all(pair.map(p=>button(p,'상대 찾기').tap()));
  await Promise.all(pair.map(async p=>{
    await p.getByText(/2\/4명 대기/).waitFor();
    assert.equal(await button(p,allow).count(),0);
    await button(p,'봉 읽기').tap();
    await button(p,'체결 재생하기').tap();
    await check(p,'lesson-'+p.viewportSize()!.width);
    await button(p,'용어 퀴즈').tap();
    await p.locator('.quiz-opts button').first().tap();
    await button(p,allow).waitFor({timeout:75000});
  }));
  assert.ok(Date.now()-start>=DUEL_WAIT_SECONDS*1000);
  await button(a,allow).tap();
  await button(a,onlyFour).waitFor();
  await a.getByText('2인 또는 4인 상대를 찾고 있어요.').waitFor();
  assert.equal(hub.rooms.size,0);
  await button(a,onlyFour).tap();
  await button(a,allow).waitFor();
  await button(b,allow).tap();
  await button(b,onlyFour).waitFor();
  assert.equal(hub.rooms.size,0);
  await check(a,'available');await check(b,'enabled-small');
  const heading=await b.locator('.queue-status').boundingBox();
  const toggle=await button(b,onlyFour).boundingBox();
  assert.ok(heading && toggle && toggle.y>=heading.y+heading.height && toggle.y+toggle.height<=568,
    '작은 화면에서 대기 표시가 2인전 선택을 가리지 않음');
  await button(a,allow).tap();
  const both=async (selector:string)=>Promise.all(pair.map(p=>p.locator(selector).first().waitFor()));
  await both('.predictions');
  const room=[...hub.rooms.values()][0];
  assert.equal(room.humans.length,2);
  assert.equal(room.s.players.length,2);
  assert.equal(hub.rooms.size,1);
  assert.equal(room.config.maxPlayers,2);
  await a.getByText(/실전 · 2인전/).waitFor();
  await a.locator('.predictions button').first().tap();
  await a.locator('.predictions button[aria-pressed=true]').waitFor();
  await button(b,'이번 장은 관망할게요').tap();
  await b.getByText(/참여 확인 완료/).waitFor();
  await a.reload();
  await a.locator('.predictions button[aria-pressed=true]').waitFor();
  console.log('  ✓ 실제 60초 대기와 선택·철회, 양측 동의, 2인전과 복귀');
  for(let i=0;i<5;i++){
    await both('.predictions');
    room.skipPhase(Date.now());
    await both('.list-head .live-dot');
    if(i===0){
      await a.locator('.news button.ghost').first().tap();
      await a.locator('#order-qty').fill('2');
      await a.locator('.go').tap();
      await a.locator('.toast').filter({hasText:/매수 2주/}).waitFor();
      await a.locator('.sheet-head button').first().tap();
    }
    room.skipPhase(Date.now());
    await both('.recap-done');
    room.skipPhase(Date.now());
  }
  await both('.rank-big');
  assert.equal(await a.getByText(/미참여 2명/).count(),0,'두 참가자가 모두 참여한 2인 방입니다.');
  const tied = new Set(room.humans.map(p=>room.value(p))).size===1;
  const deltas=room.humans.map(p=>p.rating?.delta).sort((a,b)=>a!-b!);
  assert.deepEqual(deltas,tied?[0,0]:[-32,32]);
  await Promise.all(pair.map(async p=>{
    await button(p,'내 프로필').tap();
    await p.getByText(tied?/배치 중 · 0\/5판/:/배치 중 · 1\/5판/).waitFor();
    assert.equal(await p.locator('.profile .list li').count(),1);
  }));
  await Promise.all(pair.map(async p=>{
    await button(p,'랭크 대전').tap();
    await button(p,'상대 찾기').tap();
    await button(p,'대기 취소 후 AI 모의전').waitFor({timeout:6000});
    assert.ok(await button(p,'대기 취소 후 친구 초대').isEnabled());
    assert.equal(await button(p,allow).count(),0,'모의전 전환이 가능해도 2인 랭크는 60초 이후에만 허용');
  }));
  await button(a,'대기 취소 후 AI 모의전').tap();
  await button(b,'대기 취소 후 친구 초대').tap();
  await b.getByText(/친구 대전 · 대기실/).first().waitFor();
  await a.getByText('랭크 모의전 · 배치와 점수에 반영되지 않아요.').waitFor();
  await a.locator('.predictions').first().waitFor();
  const solo = [...hub.rooms.values()].find(r=>r.s.mode==='solo')!;
  assert.equal(solo.s.rankedSeason,undefined);
  assert.equal(solo.s.rankPractice,true);
  await a.reload();
  await a.locator('.rank-notice').waitFor();
  for(let i=0;i<5;i++){
    await a.locator('.predictions').first().waitFor();
    solo.skipPhase(Date.now());
    await a.locator('.live-dot').first().waitFor();
    solo.skipPhase(Date.now());
    await a.locator('.recap-done .cta').tap();
  }
  await a.getByText(/랭크 모의전 · 배치 제외/).waitFor();
  await button(a,'상대 다시 찾기').tap();
  await button(a,'상대 찾기').waitFor();
  assert.equal(solo.config.level,'pro');
  assert.equal(solo.humans.length,1);
  assert.equal(solo.s.players.length,4);
  assert.equal(hub.health().errors,0);
  assert.deepEqual(errors,[]);
  console.log('  ✓ 두 사람의 5라운드 주문·정산·배치 전적, 모의전 분리');
}finally{await browser.close();await hub.close()}
