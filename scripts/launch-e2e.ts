import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium,type Page} from 'playwright';
import {Hub} from '../server/src/hub';
import {MemoryStore} from '../server/src/store';
import {randomUUID} from 'node:crypto';

// 합성 계정과 로컬 서버만 사용합니다. 판정과 거래는 실제 게임 방에서 처리합니다.
const store=new MemoryStore();
const now=Date.parse('2026-12-26T04:00:00Z');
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
    localStorage.setItem('tteoksang::tutorial','1');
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
  const a=await phone(390,844), b=await phone(320,568);
  for(const [p,width] of [[a,390],[b,320]] as const){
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
      await p.locator('.go').tap();
      await p.locator('.toast').filter({hasText:'매수 2주'}).waitFor();
      await p.locator('.sheet-head button').first().tap();
      room.skipPhase(now);
      await p.locator('.recap-done .cta').waitFor();
      await p.locator('.recap-done .cta').tap();
      await p.locator('.recap-done .cta').waitFor({state:'detached'});
    }
    await p.locator('.final-head').waitFor();
    assert.equal(room.humans[0].fills.length,2);
    assert.equal(room.humans[0].results.length,2);
    await shot(p,'finish-'+width);
    await p.locator('.prediction-review summary').tap();
    assert.doesNotMatch(await p.locator('.prediction-review').innerText(),/한 판에 3건/);
    assert.equal(await p.locator('.prediction-review li').count(),2);
    console.log(width,'시즌 특집 2개 뉴스 · 주문 · 정산 통과');
  }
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
    await b.locator('.rank-moves').getByRole('img',{name:'노을 곰'}).waitFor();
    quick[0].skipPhase(now);
  }
  await a.locator('.final-head').waitFor();
  await b.locator('.final-head').waitFor();
  await b.locator('.duel.direct').getByRole('img',{name:'노을 곰'}).waitFor();
  await a.locator('.duel.direct').getByText('번개전 초대').waitFor();
  await shot(b,'direct-final');
  assert.deepEqual((await post(a,'friends',{action:'list'})).friends[0].games,{wins:0,draws:1,losses:1});
  // 복기에서 직접 초대하면 상대방은 홈에서 실시간으로 초대를 보고 거절할 수 있다.
  const before=hub.rooms.size;
  await a.locator('.duel.direct').getByText('번개전 초대').tap();
  await a.getByText(/친구가 10분 안에/).waitFor();
  await b.locator('.final .invite-inbox').getByText('초대받은 방 입장').waitFor();
  assert.equal(await b.locator('.duel .challenge').count(),0);
  assert.equal(hub.rooms.size,before+1);
  assert.equal(quick[0].s.nextRoomCode,await a.locator('.code-big').innerText());
  await b.goto(base);
  await b.locator('.returning .welcome').waitFor();
  await b.locator('.invite-inbox').getByText('초대받은 방 입장').waitFor();
  await b.locator('.invite-inbox').getByText('거절').tap();
  await b.locator('.invite-inbox').waitFor({state:'detached'});
  assert.equal((await post(b,'friends',{action:'list'})).friends[0].room,undefined);
  console.log('홈 초대와 거절 · 대기실 친구 표시와 외부 계정 분리 통과');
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
