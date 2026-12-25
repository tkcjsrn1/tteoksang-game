import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Hub} from '../server/src/hub';
import {MemoryStore} from '../server/src/store';
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

test('정산 저장을 기다리는 도중 종료해도 결과 화면을 저장하고 나서 DB를 닫는다',async()=>{
  const store=new MemoryStore();
  let ready!:()=>void,release!:()=>void;
  const saving=new Promise<void>(r=>{ready=r;}), wait=new Promise<void>(r=>{release=r;});
  store.saveSettlement=async()=>{ready();await wait;};
  const hub=new Hub({store});
  await hub.listen(0);
  const room=hub.createRoom('solo');
  room.join(null,Date.now());room.start(Date.now());
  room.tick(room.s.phaseEndsAt!);
  room.tick(room.s.phaseEndsAt!);
  assert.equal(room.s.phase,'settling');
  await saving;
  let closed=false;
  const close=hub.close().then(()=>{closed=true;});
  await delay(35);
  const premature=closed;
  release();
  await close;
  assert.equal(premature,false);
  assert.equal(store.rooms.get(room.s.code)?.phase,'recap');
});

test('HTML은 매번 확인하고, 해시가 붙은 빌드 파일만 장기 캐시하고, 사라진 파일은 404',async()=>{
  const dir=mkdtempSync(path.join(tmpdir(),'tteok-cache-'));
  const hub=new Hub({staticDir:dir});
  mkdirSync(path.join(dir,'assets'));
  for(const f of ['index.html','assets/index-Bz3u_98m.js','assets/example.css'])writeFileSync(path.join(dir,f),'test');
  const base='http://127.0.0.1:'+await hub.listen(0);
  try {
    assert.equal((await fetch(base+'/')).headers.get('cache-control'),'no-store');
    assert.match((await fetch(base+'/assets/index-Bz3u_98m.js')).headers.get('cache-control')!,/immutable/);
    assert.doesNotMatch((await fetch(base+'/assets/example.css')).headers.get('cache-control')!,/immutable/);
    assert.equal((await fetch(base+'/assets/lost.js')).status,404);
    assert.doesNotMatch(JSON.stringify(await (await fetch(base+'/api/health')).json()),/token|playerId|account|alias|session/i);
  } finally {await hub.close();rmSync(dir,{recursive:true,force:true});}
});
