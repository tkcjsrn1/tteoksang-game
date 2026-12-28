import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium} from 'playwright';
import {Hub} from '../server/src/hub';
import {MemoryStore} from '../server/src/store';

const now=Date.now();
const hub=new Hub({store:new MemoryStore(),staticDir:path.resolve('dist'),now:()=>now});
const base='http://127.0.0.1:'+await hub.listen(0);
const browser=await chromium.launch();
try {
  const p=await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(9000);
  const room=hub.createRoom('solo',{settings:{pace:'quick'}});
  // 브라우저 출력 직전의 파형을 읽는다. 마이크와 시스템 음량은 건드리지 않는다.
  await p.addInitScript(()=>{
    localStorage.setItem('tteoksang::onboarded','1');
    localStorage.setItem('tteoksang::tutorial','1');
    localStorage.setItem('tteoksang:text','large');
    localStorage.setItem('tteoksang:theme','dark');
    const connect=AudioNode.prototype.connect;
    AudioNode.prototype.connect=new Proxy(connect,{
      apply(target,node,args){
        if(args[0]===node.context.destination){
          const meter=node.context.createAnalyser();
          meter.fftSize=1024;
          Reflect.apply(target,node,[meter]);
          Object.assign(window,{meter});
        }
        return Reflect.apply(target,node,args);
      }
    });
  });
  const settings=p.getByRole('dialog',{name:'설정'});
  const volume=settings.getByRole('slider',{name:'전체 음량'});
  const bgm=settings.getByRole('slider',{name:'배경음 음량'});
  const fx=settings.getByRole('slider',{name:'효과음 음량'});
  const music=settings.getByRole('checkbox',{name:/배경음/});
  const effects=settings.getByRole('checkbox',{name:/효과음/});
  const sample=(ms=500)=>p.evaluate(async duration=>{
    const a=(window as Window & {meter?:AnalyserNode}).meter;
    if(!a)throw Error('소리 출력이 연결되지 않음');
    let peak=0;
    const start=performance.now();
    const buf=new Float32Array(a.fftSize);
    do {
      a.getFloatTimeDomainData(buf);
      for(const v of buf)peak=Math.max(peak,Math.abs(v));
      await new Promise(resolve=>setTimeout(resolve,12));
    }while(performance.now()-start<duration);
    return Number(peak.toFixed(5));
  },ms);
  const open=async()=>p.getByRole('button',{name:'설정'}).tap();
  await p.goto(base+'/#/room/'+room.s.code);
  await p.locator('.predictions').waitFor();
  await open();
  await music.check();
  await settings.getByRole('button',{name:'닫기'}).tap();
  room.skipPhase(now);
  await p.locator('.trade-shortcut').waitFor();
  const bell=await sample(900);
  await p.waitForTimeout(800);
  await open();
  const playing=await sample(850);
  assert.equal(await bgm.inputValue(),'70');
  assert.equal(await fx.inputValue(),'100');
  await bgm.fill('0');
  await p.waitForTimeout(230);
  assert.equal(await sample(400),0);
  await effects.uncheck();
  await effects.check();
  assert.ok(await sample(300)>0,'배경음 0에서도 효과음이 들린다');
  await fx.fill('0');
  await effects.uncheck();
  await effects.check();
  await p.waitForTimeout(160);
  assert.equal(await sample(300),0);
  await bgm.fill('55');
  assert.ok(await sample(950)>0,'효과음 0에서도 배경음이 들린다');
  await fx.fill('65');
  await effects.uncheck();
  await p.screenshot({path:'e2e-output/launch/sound-320.png'});
  await p.waitForTimeout(2900);
  const musicOnly=await sample(800);
  await effects.check();
  await p.waitForTimeout(400);
  await music.uncheck();
  await p.waitForTimeout(110);
  const tail=await sample(400);
  await music.check();
  await volume.fill('35');
  await p.waitForTimeout(200);
  const quiet=await sample(1100);
  await volume.fill('0');
  await p.waitForTimeout(230);
  const zero=await sample(400);
  await volume.fill('35');
  await effects.uncheck();
  await p.reload();
  await p.locator('.trade-shortcut').waitFor();
  await open();
  const saved=[await music.isChecked(),await effects.isChecked(),await volume.inputValue()];
  assert.equal(await bgm.inputValue(),'55');
  assert.equal(await fx.inputValue(),'65');
  const restored=await sample(800);
  const state=()=>p.evaluate(()=>(window as Window & {meter?:AnalyserNode}).meter?.context.state);
  await p.evaluate(()=>document.dispatchEvent(new Event('pause')));
  await p.waitForTimeout(180);
  const paused=await state();
  await p.evaluate(()=>document.dispatchEvent(new Event('resume')));
  await p.waitForTimeout(180);
  const resumed=await state();
  const afterResume=await sample(800);
  await p.evaluate(()=>{
    Object.defineProperty(document,'hidden',{value:true,configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await p.waitForFunction(()=>(window as Window & {meter?:AnalyserNode}).meter?.context.state==='suspended');
  await p.evaluate(()=>{
    Reflect.deleteProperty(document,'hidden');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await p.waitForFunction(()=>(window as Window & {meter?:AnalyserNode}).meter?.context.state==='running');
  assert.ok(await sample(750)>0);
  console.log({bell,playing,musicOnly,tail,quiet,zero,saved,restored,paused,resumed,afterResume});
  assert.deepEqual(saved,[true,false,'35']);
  assert.ok(playing>0&&bell>playing&&bell<1,'시작 종과 음악이 동시에 출력됨');
  assert.ok(musicOnly>0,'효과음을 꺼도 음악은 계속 재생');
  assert.equal(tail,0,'음악을 끄면 예약한 음까지 멈춤');
  assert.ok(quiet>0&&quiet<playing&&zero===0);
  assert.equal(paused,'suspended');
  assert.equal(resumed,'running');
  assert.ok(restored>0&&afterResume>0);
  // 기존 버전에서 효과음을 끄고 배경음 체크는 남겨 두었어도, 새 버전에서 갑자기 소리가 나면 안 된다.
  await p.evaluate(()=>{
    localStorage.removeItem('tteoksang:music-v2');
    localStorage.setItem('tteoksang:music','on');
  });
  await p.reload();
  await p.locator('.trade-shortcut').waitFor();
  await open();
  assert.ok(!await effects.isChecked()&&!await music.isChecked());
  assert.equal(await sample(300),0);
}finally{
  await browser.close();
  await hub.close();
}
