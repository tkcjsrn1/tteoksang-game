/** 독립 계정 두 개로 체험·챌린지·복구·복습·친구 결과를 확인합니다. */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Page } from 'playwright';
import { Hub } from '../server/src/hub';

const hub = new Hub({staticDir:path.resolve('dist')});
const base = 'http://127.0.0.1:' + await hub.listen(0);
const browser = await chromium.launch();
const errors:string[] = [];
const out = 'e2e-output/daily';
const button = (p:Page,name:string) => p.getByRole('button',{name,exact:true});
const open = async(width:number,height:number)=>{
  const p = await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
  p.setDefaultTimeout(12000);
  p.on('pageerror',e=>errors.push(e.name));
  await p.goto(base);
  await button(p,'건너뛰기').tap();
  return p;
};
const shot = async (p:Page,name:string)=>{
  await p.waitForTimeout(300);
  assert.equal(await p.locator('.login-key').count(),0);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),name+' 가로 넘침');
  if (process.env.RANK_SHOTS === '1') {
    mkdirSync(out,{recursive:true});
    await p.screenshot({path:out+'/'+name+'.png',animations:'disabled',fullPage:true});
  }
};
const keep = async (p:Page)=>{
  const recovery = await p.locator('.recovery-key').innerText();
  await p.getByLabel('두 코드를 따로 저장했어요').check();
  await button(p,'코드를 보관했어요').tap();
  return recovery;
};

try {
  const a = await open(390,844);
  await shot(a,'home');
  await button(a,'혼자 연습 시작').tap();
  const settings = a.locator('.room-settings select');
  await settings.nth(0).selectOption('pro');
  await settings.nth(1).selectOption('60');
  await settings.nth(2).selectOption('10');
  await a.keyboard.press('Escape');
  await a.getByRole('button',{name:/튜토리얼로 시작/}).tap();
  await a.locator('.coach').first().waitFor();
  const tutorial = [...hub.rooms.values()][0];
  assert.equal(tutorial.config.rounds,1);
  assert.equal(tutorial.config.level,'easy');
  assert.equal(tutorial.stocks.length,10);
  await shot(a,'tutorial');
  tutorial.skipPhase(Date.now());
  await a.locator('.live-dot').first().waitFor();
  tutorial.skipPhase(Date.now());
  await a.locator('.recap-done').waitFor();
  tutorial.skipPhase(Date.now());
  await a.locator('.rank-big').waitFor();
  await button(a,'처음으로').tap();
  await button(a,'혼자 연습 시작').tap();
  assert.equal(await settings.nth(0).inputValue(),'pro');
  assert.equal(await settings.nth(1).inputValue(),'60');
  assert.equal(await settings.nth(2).inputValue(),'10');
  await a.keyboard.press('Escape');
  console.log('  ✓ 실전 설정 보존과 1라운드 체험');

  const b = await open(320,568);
  await button(b,'설정').tap();
  await b.getByLabel('다크 모드',{exact:true}).check();
  await b.getByLabel('글자 크게',{exact:true}).check();
  await button(b,'닫기').tap();
  const daily = async (p:Page,n:number) => {
    await p.locator('.daily-entry').tap();
    await p.locator('.daily-news').waitFor();
    assert.equal(await p.locator('.daily-result').count(),0);
    await p.locator('.daily-game .predictions button').nth(n).tap();
    await p.locator('.budgets button').nth(n===0?2:0).tap();
    assert.equal(await button(p,'선택 확정하고 결과 보기').count(),0);
    const draftQuote = await p.locator('.daily-quote').innerText();
    await button(p,'새 계정 만들기').tap();
    const recovery = await keep(p);
    await p.locator('.daily-quote').waitFor();
    assert.equal(await p.locator('.daily-quote').innerText(),draftQuote);
    assert.equal(await p.locator('.predictions button').nth(n).getAttribute('aria-pressed'),'true');
    assert.equal(await p.locator('.daily-result').count(),0);
    await p.locator('.daily-quote').waitFor();
    await shot(p,'decision-'+n);
    const headline = await p.locator('.daily-news h2').innerText();
    await p.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
    await button(p,'선택 확정하고 결과 보기').tap();
    await p.locator('.daily-result').waitFor();
    await shot(p,'result-'+n);
    const pnl = await p.locator('.daily-result h2').boundingBox();
    assert.ok(pnl && pnl.y>=0 && pnl.y+pnl.height<=p.viewportSize()!.height,'확정 직후 손익이 화면 안에 보여야 함');
    if(n===0) {
      await p.getByText(/오늘 첫 참가자/).waitFor();
      assert.doesNotMatch(await p.locator('.daily-result').innerText(),/1명 중 1위|명이 맞혔어요/);
    }
    await p.getByText('1일 연속 참여',{exact:true}).waitFor();
    await p.getByText(/최근 7일 · 1일 참여/).waitFor();
    await p.getByText(/오늘의 복기/).waitFor();
    const reasoning = await p.locator('.daily-result .daily-reason').innerText();
    assert.match(reasoning, /실제 발표/);
    assert.match(reasoning, /사건 영향 .*전체 등락/);
    assert.match(reasoning, /배운 점/);
    assert.equal(await p.locator('.daily-week li').count(),7);
    await p.locator('.calendar summary').first().tap();
    await p.getByText(/누적 수익률/).waitFor();
    await shot(p,'week-'+n);
    await p.locator('.calendar summary').first().tap();
    await p.getByText('다른 비율로 샀다면?',{exact:true}).tap();
    const rows=p.locator('.budget-row');
    assert.equal(await rows.count(),4);
    assert.equal(await rows.filter({hasText:'내 선택'}).locator('strong').innerText(),await p.locator('.daily-result h2').innerText());
    await shot(p,'compare-'+n);
    return {recovery,headline};
  };
  const first = await daily(a,0);
  const second = await daily(b,1);
  assert.equal(first.headline,second.headline);
  await a.reload();
  await a.locator('.daily-result').getByText(/현재 2명 중/).waitFor();
  assert.equal(await a.locator('.budgets button').count(),0);
  await button(a,'미션과 업적 보기').tap();
  await a.locator('.goals').getByText(/첫걸음/).first().waitFor();
  assert.equal(await a.locator('.goal strong').first().innerText(),'완료');
  await shot(a,'goals');
  await button(a,'로그아웃').tap();
  await a.getByText('로그인 코드를 잃어버렸어요',{exact:true}).tap();
  await a.getByLabel('일회용 복구 코드').fill(first.recovery);
  await button(a,'새 코드로 복구').tap();
  const replacement = await keep(a);
  assert.ok(replacement !== first.recovery);
  await button(a,'오늘의 챌린지 결과').tap();
  await a.locator('.daily-result').getByText(/현재 2명 중/).waitFor();
  console.log('  ✓ 두 계정의 같은 뉴스·제출·순위·미션·복구·재조회');

  await a.goto(base+'/#/lessons/news');
  await a.locator('.options button').filter({hasText:'계약이 취소되었다'}).tap();
  await a.locator('.options button').filter({hasText:'시장은 이미'}).tap();
  await a.locator('.answer').waitFor();
  await button(a,'← 수업 목록').tap();
  await a.reload();
  await shot(a,'review');
  await a.getByRole('button',{name:/오답 복습 · 1개 수업/}).tap();
  await a.locator('.options button').filter({hasText:'시장은 이미'}).tap();
  await button(a,'← 수업 목록').tap();
  await a.locator('.lesson-row').nth(2).getByText('다시 풀기').waitFor();
  assert.equal(await a.getByText(/오답 복습/).count(),0);
  console.log('  ✓ 새로고침 뒤 오답 복습과 재풀이');

  const room=hub.createRoom('friend',{settings:{rounds:3}});
  const both=async(sel:string)=>Promise.all([a,b].map(p=>p.locator(sel).first().waitFor()));
  await a.goto(base+'/#/room/'+room.s.code);
  await a.locator('.code-big').waitFor();
  const friend=async(p:Page,action:string,data={})=>{
    const res=await p.request.post(base+'/api/player/friends',{headers:{origin:base},data:{action,...data}});
    assert.ok(res.ok());
    return res.json();
  };
  const invite=await friend(a,'issue');
  const request=await friend(b,'request',{code:invite.code});
  await friend(a,'accept',{link:request.friends[0].link});
  await a.getByText('등록한 친구 초대').tap();
  await button(a,'방 초대').tap();
  await a.getByText(/친구가 10분/).waitFor();
  await b.goto(base+'/#/profile');
  await b.getByText('친구와 상대 전적').tap();
  await button(b,'초대받은 방 입장').tap();
  await a.getByText(/입장 2\/8/).waitFor();
  await button(a,'나이스').tap();
  await b.locator('.reaction-pop').filter({hasText:'👏'}).waitFor();
  assert.equal(await button(a,'나이스').isDisabled(),true);
  await button(a,'게임 시작').tap();
  for (let i=1;i<=3;i++) {
    await both('.predictions');
    await a.locator('.predictions button').first().tap();
    await a.locator('.predictions button[aria-pressed=true]').waitFor();
    room.skipPhase(Date.now());
    await both('.live-dot');
    if (i===1) {
      await a.locator('.news button.ghost').first().tap();
      await a.locator('#order-qty').fill('10');
      await a.locator('.go').tap();
      await a.locator('.toast').filter({hasText:/매수 10주/}).waitFor();
      await a.locator('.sheet-head button').first().tap();
    }
    room.skipPhase(Date.now());
    await both('.recap-done');
    room.skipPhase(Date.now());
  }
  await both('.duel');
  const diff=Math.abs(room.value(room.humans[0])-room.value(room.humans[1]));
  for(const p of [a,b]){
    const text = await p.locator('.duel').innerText();
    assert.match(text,/친구 2명 중/);
    assert.ok(text.includes(diff?diff.toLocaleString('ko-KR')+'원':'동점'));
    assert.match(await p.locator('.rank-big').innerText(),/전체 5명/);
  }
  console.log('  ✓ 친구 두 명의 직접 순위와 차액, 모의 투자자 포함 전체 순위');
  const h=(await friend(b,'list')).friends[0].games;
  assert.equal(h.wins+h.draws+h.losses,1);
  const before=hub.rooms.size;
  await button(a,'같은 멤버로 한 판 더').tap();
  await a.locator('.code-big').waitFor();
  await b.locator('.final .duel').waitFor();
  await button(b,'다음 판으로').tap();
  await b.locator('.code-big').waitFor();
  assert.equal(await a.locator('.code-big').innerText(),await b.locator('.code-big').innerText());
  assert.equal(hub.rooms.size,before+1);
  console.log('  ✓ 친구 요청·방 초대·리액션·상대 전적·상대 복기 유지와 다음 방 한 개');
  assert.deepEqual(errors,[]);
  assert.equal(hub.health().errors,0);
} finally { await browser.close(); await hub.close(); }
