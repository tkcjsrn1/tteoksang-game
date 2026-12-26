/* 실제 모바일 브라우저 네 개로 가입부터 매칭과 전적까지. 시간만 로컬에서 앞당깁니다. */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Page } from 'playwright';
import { Hub } from '../server/src/hub';

const hub = new Hub({staticDir:path.resolve('dist')});
const base = 'http://127.0.0.1:' + await hub.listen(0);
const browser = await chromium.launch();
const errors: string[] = [];
const out = 'e2e-output/ranked';
mkdirSync(out,{recursive:true});
const button = (p: Page, name: string) => p.getByRole('button',{name,exact:true});
const shot = async (p: Page, name: string) => {
  await p.waitForTimeout(240);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), name + ' 가로 넘침');
  // 로그인 코드와 실제 방 주소는 캡처하지 않습니다.
  if (process.env.RANK_SHOTS === '1') await p.screenshot({path:out+'/'+name+'.png',animations:'disabled'});
};
try {
  const pages = await Promise.all([[390,844],[320,568],[412,915],[390,844]].map(async ([width,height], index) => {
    const p = await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true});
    p.setDefaultTimeout(10000);
    p.on('pageerror',e=>errors.push(e.name));
    // 실제 비밀번호 관리자에는 아무것도 쓰지 않는다. 가짜 저장소는 이 탭을 닫을 때 사라진다.
    if(index===2) await p.addInitScript(()=>{
      let saved: Credential | undefined;
      Object.defineProperty(navigator,'credentials',{value:{
        async store(c:Credential){ saved=c; },
        async get({mediation}:CredentialRequestOptions){ return mediation==='required'?saved:null; }
      }});
    });
    await p.goto(base);
    if(index===2) assert.ok(await p.evaluate(()=>Object.hasOwn(navigator,'credentials')),'모의 저장소 설치 필수');
    await button(p, '건너뛰기').tap();
    if(width===320){
      await button(p,'설정').tap();
      await p.getByLabel('다크 모드', {exact:true}).check();
      await p.getByLabel('글자 크게', {exact:true}).check();
      await button(p,'닫기').tap();
    }
    await shot(p,'home-'+width+'-'+index);
    await button(p,'내 프로필').tap();
    await button(p,'새 계정 만들기').waitFor();
    if(index===2) {
      await button(p,'저장한 계정으로 로그인').tap();
      await p.getByText(/선택한 코드가 없어요/).waitFor();
    }
    await shot(p,'guest-'+width+'-'+index);
    await button(p,'새 계정 만들기').tap();
    const key = await p.locator('.login-key:not(.recovery-key)').innerText();
    assert.equal((await p.locator('.recovery-key').innerText()).length,32);
    assert.ok(await button(p,'코드를 보관했어요').isDisabled());
    if(index===2) {
      await button(p,'비밀번호 관리자에 로그인 코드 저장').tap();
      await p.getByText(/비밀번호 관리자에서 저장 여부/).waitFor();
    }
    await p.getByLabel('두 코드를 따로 저장했어요').check();
    assert.ok(key.length===32);
    await button(p,'코드를 보관했어요').tap();
    await p.locator('.season-card').waitFor();
    if(index===2){
      const alias=await p.locator('.rank-player b').innerText();
      await button(p,'로그아웃').tap();
      await button(p,'저장한 계정으로 로그인').tap();
      await p.locator('.rank-player b').filter({hasText:alias}).waitFor();
    }
    await shot(p,'profile-'+width+'-'+index);
    return {p,key};
  }));
  const a = pages[0].p;
  const alias = '은빛 수달 17';
  await a.getByLabel('색상').selectOption('은빛');
  await a.getByLabel('동물').selectOption('수달');
  await a.getByLabel('번호').selectOption('17');
  if(await button(a,'별명 저장').isEnabled()) await button(a,'별명 저장').tap();
  await a.locator('.rank-player b').filter({hasText:alias}).waitFor();
  await button(a,'로그아웃').tap();
  const login=a.getByLabel('이미 계정이 있다면 로그인 코드');
  await login.fill('short');
  assert.ok(await button(a,'로그인').isDisabled());
  await button(a,'보기').tap();
  assert.equal(await login.getAttribute('type'),'text');
  await button(a,'숨기기').tap();
  const key=pages[0].key;
  await login.fill(key.slice(0,16)+' '+key.slice(16));
  assert.equal(await login.getAttribute('type'),'password');
  assert.equal((await login.inputValue()).length,32);
  await button(a,'로그인').tap();
  await a.locator('.rank-player b').filter({hasText:alias}).waitFor();
  assert.ok(await a.evaluate(()=>!Object.keys(localStorage).some(k=>k.includes('session')||k.includes('login'))));
  console.log('  ✓ 모바일 가입·별명 변경·로그아웃·로그인, 320px 큰 글자와 다크 모드');
  await Promise.all(pages.map(async ({p},i)=>{
    await button(p,'랭크 대전').tap();
    await button(p,'상대 찾기').waitFor();
    await shot(p,'rank-'+i);
  }));
  await button(a,'상대 찾기').tap();
  await a.getByText(/1\/4명 대기/).waitFor();
  await a.locator('.warmup').getByText(/1\/30/).waitFor();
  await a.locator('.warmup .seg button').last().tap();
  await a.locator('.warmup').getByText(/정답이에요/).waitFor();
  await button(a,'다음 문제').tap();
  await a.locator('.warmup').getByText(/분기 적자/).waitFor();
  await shot(a,'waiting');
  await button(a,'주문 연습').tap();
  await button(a,'400주').tap();
  await a.getByText('평균 10,040원').waitFor();
  await a.getByText(/1\/4명 대기/).waitFor();
  assert.equal(hub.rooms.size,0);
  await shot(a,'practice');
  await button(a,'용어 퀴즈').tap();
  await a.locator('.quiz-opts button').first().tap();
  await a.locator('.term-detail').first().waitFor();
  await button(a,'봉 읽기').tap();
  await button(a,'체결 재생하기').tap();
  await shot(a,'candle');
  await button(a,'뉴스 퀴즈').tap();
  await a.locator('.warmup').getByText(/분기 적자/).waitFor();
  await a.getByText(/1\/4명 대기/).waitFor();
  await button(a,'매칭 취소').tap();
  await button(a,'상대 찾기').waitFor();
  await Promise.all(pages.map(({p})=>button(p,'상대 찾기').tap()));
  const all = async (selector:string) => Promise.all(pages.map(({p})=>p.locator(selector).first().waitFor()));
  await all('.predictions');
  assert.equal(hub.rooms.size,1);
  const room = [...hub.rooms.values()][0];
  assert.ok(room.s.rankedSeason);
  assert.equal(room.humans.length,4);
  assert.equal(room.s.players.length,4);
  assert.equal(room.stocks.length,20);
  assert.equal(room.config.trade,60);
  assert.equal(new Set(pages.map(({p})=>p.url())).size,1);
  const pid=room.humans.find(h=>h.label===alias)!.id;
  await Promise.all(pages.slice(1).map(({p}) => button(p,'이번 장은 관망할게요').tap()));
  await Promise.all(pages.slice(1).map(({p}) => p.getByText(/참여 확인 완료/).waitFor()));
  await a.locator('.predictions button').first().tap();
  await a.locator('.predictions button[aria-pressed=true]').waitFor();
  await a.reload();
  await a.locator('.predictions button[aria-pressed=true]').waitFor();
  assert.equal(room.humans.find(h=>h.label===alias)?.id,pid);
  await shot(a,'news');
  console.log('  ✓ 매칭 대기·취소·4인 자동 시작·새로고침 후 예측 및 자리 유지');
  for(let round=1;round<=5;round++){
    await all('.predictions');
    assert.equal(room.s.round,round);
    room.skipPhase(Date.now());
    await all('.list-head .live-dot');
    if(round===1){
      await a.locator('.news button.ghost').first().tap();
      await a.locator('#order-qty').fill('2');
      await a.locator('.go').tap();
      await a.locator('.toast').filter({hasText:/매수 2주/}).waitFor();
      await a.locator('.sheet-head button').first().tap();
      assert.equal(room.humans.find(h=>h.id===pid)?.fills.length,1);
      await button(a,'설정').tap();
      await button(a,'메인 화면으로 나가기').tap();
      await a.getByText(/내 프로필에서 다시 들어올 수 있어요/).waitFor();
      await button(a,'예, 나갈래요').tap();
      await button(a,'내 프로필').tap();
      await button(a,'진행 중인 랭크 대전 복귀').tap();
      await a.locator('.list-head .live-dot').waitFor();
      assert.equal(room.humans.find(h=>h.id===pid)?.fills.length,1);
    }
    room.skipPhase(Date.now());
    await all('.recap-done');
    room.skipPhase(Date.now());
  }
  await all('.rank-big');
  assert.equal(await button(a,'같은 멤버로 한 판 더').count(),0);
  await shot(a,'final');
  await Promise.all(pages.map(async ({p})=>{
    await button(p,'내 프로필').tap();
    await p.getByText(/배치 중 · 1\/5판/).waitFor();
    assert.equal(await p.locator('.profile .list li').count(),1);
  }));
  await a.getByText(/예측 \d\/1/).waitFor();
  await shot(a,'history');
  assert.deepEqual(errors,[]);
  assert.equal(hub.health().errors,0);
  console.log('  ✓ 실전 주문·프로필에서 경기 복귀·5라운드·개인 전적과 배치 점수 1회 반영');
  for (let game = 2; game <= 5; game++) {
    await Promise.all(pages.map(async ({p})=>{
      await button(p,'랭크 대전').tap();
      await button(p,'상대 찾기').tap();
    }));
    await all('.predictions');
    const playing = [...hub.rooms.values()].filter(r => r.s.status === 'playing');
    assert.equal(playing.length,1);
    const match = playing[0];
    for(let round=1; round<=5; round++){
      await all('.predictions');
      assert.equal(match.s.round,round);
      if(round === 1) {
        await Promise.all(pages.map(({p})=>p.locator('.predictions button').first().tap()));
        await all('.predictions button[aria-pressed=true]');
      }
      match.skipPhase(Date.now());
      await all('.list-head .live-dot');
      if (round===1) {
        // 같은 시세에 1주를 사고팔면 거래 비용만큼 차이가 생겨 나머지 세 사람이 공동 1위입니다.
        // B·C·D가 돌아가며 거래합니다. 한 계정이 매번 지면 점수 차가 250점을 넘어
        // 실제로 10초를 기다려야 합니다. 범위 확장 시각은 ranking.test.ts에서 검증합니다.
        const trader = pages[1 + (game - 2) % 3].p;
        const frozen = Date.now();
        hub.now = () => frozen;
        try {
          await trader.locator('.news button.ghost').first().tap();
          await trader.locator('#order-qty').fill('1');
          await trader.locator('.go').tap();
          await trader.locator('.toast').filter({hasText:/매수 1주/}).waitFor();
          await trader.locator('[data-s=sell]').tap();
          await trader.locator('#order-qty').fill('1');
          await trader.locator('.go').tap();
          await trader.locator('.toast').filter({hasText:/매도 1주/}).waitFor();
          await trader.locator('.sheet-head button').first().tap();
        } finally { hub.now = Date.now; }
      }
      match.skipPhase(Date.now());
      await all('.recap-done');
      match.skipPhase(Date.now());
    }
    await all('.rank-big');
    await a.locator('.rank-big').filter({hasText:'공동 1위'}).waitFor();
    assert.equal(match.humans.filter(p=>p.rating?.games===game).length,4);
    assert.deepEqual(match.leaderboard().map(p=>p.rank),[1,1,1,4]);
    await Promise.all(pages.map(async ({p})=>{
      await button(p,'내 프로필').tap();
      await p.locator('.season-card').waitFor();
      assert.equal(await p.locator('.profile .list li').count(),game);
    }));
  }
  await a.getByText(/시즌 \d위 · 5판/).waitFor();
  assert.ok(await a.locator('.profile .list li').filter({hasText:'공동 1위'}).count() >= 4);
  await shot(a,'placed');
  await button(a,'랭크 대전').tap();
  await a.getByText('시즌 상위 10명').waitFor();
  assert.equal(await a.locator('ol.list li').count(),4);
  await shot(a,'leaders');
  // 여섯 번째 판은 순위를 겨루지 않고 전원 관망합니다. 배치 이후에도 판수가 그대로여야 합니다.
  await Promise.all(pages.map(async ({p})=>{
    if(p!==a) await button(p,'랭크 대전').tap();
    await button(p,'상대 찾기').tap();
  }));
  await all('.predictions');
  const draw = [...hub.rooms.values()].find(r=>r.s.status==='playing')!;
  await Promise.all(pages.map(({p})=>button(p,'이번 장은 관망할게요').tap()));
  await Promise.all(pages.map(({p})=>p.getByText(/참여 확인 완료/).waitFor()));
  for(let i=0;i<5;i++){
    await all('.predictions');
    draw.skipPhase(Date.now());
    await all('.list-head .live-dot');
    draw.skipPhase(Date.now());
    await all('.recap-done');
    draw.skipPhase(Date.now());
  }
  await a.getByText(/전원이 동점이라/).waitFor();
  await button(a,'내 프로필').tap();
  await a.getByText(/시즌 \d위 · 5판/).waitFor();
  assert.equal(await a.locator('.profile .list li').count(),6);
  await shot(a,'draw-history');
  assert.deepEqual(errors,[]);
  console.log('  ✓ 계정 4개가 배치 5판을 끝내고 첫 티어·순위·시즌 상위 명단에 반영');
} finally { await browser.close(); await hub.close(); }
