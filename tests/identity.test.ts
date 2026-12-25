import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPair,createLocalJWKSet,exportJWK,SignJWT} from 'jose';
import {IdentityService} from '../server/src/identity';
import {Hub} from '../server/src/hub';
import type {Provider} from '../shared/profile';

const now=Date.now();
const google='https://accounts.google.com',apple='https://appleid.apple.com';
const keys=await generateKeyPair('RS256');
const source=createLocalJWKSet({keys:[await exportJWK(keys.publicKey)]});
function sign(nonce:string,provider:Provider,overrides:Record<string,unknown>={},key=keys.privateKey){
  return new SignJWT({sub:'only-for-local-tests',iss:provider==='apple'?apple:google,aud:provider,
    nonce,exp:Math.floor(now/1000)+600,iat:Math.floor(now/1000),...overrides}).setProtectedHeader({alg:'RS256'}).sign(key);
}
const service=()=>new IdentityService({google:'google',apple:'apple'},()=>source);
test('잘못된 대상, 발급자, 서명, 만료, nonce, 세션 및 재사용을 거절한다',async()=>{
  const api=service();
  assert.equal(new IdentityService().begin('apple',null,now),null);
  const bad=await generateKeyPair('RS256');
  for(const overrides of [{aud:'other'},{iss:apple},{exp:1},{iat:0},{nonce:'bad'},{sub:''},{azp:'bad'},{}]){
    const c=api.begin('google','a',now)!;
    const credential=await sign(c.public.nonce,'google',overrides,Object.keys(overrides).length?keys.privateKey:bad.privateKey);
    assert.equal(await api.consume(c.browser,'a',{...c.public,credential},now),null);
  }
  for(const failure of ['state','session','expiry','provider','cancel']){
    const c=api.begin('apple','a',now)!;
    const body={...c.public,credential:await sign(c.public.nonce,'apple')};
    if(failure==='state')body.state='stale';
    if(failure==='provider')body.provider='google';
    if(failure==='cancel')body.credential='';
    assert.equal(await api.consume(c.browser,failure==='session'?'b':'a',body,failure==='expiry'?now+300001:now),null);
    assert.equal(await api.consume(c.browser,'a',body,now),null);
  }
});

for(const provider of ['google','apple'] as const){
  async function fixture(){

    const hub=new Hub({identity:service()}),base='http://127.0.0.1:'+await hub.listen(0);
    const call=(action:string,cookie='',data={})=>fetch(base+'/api/player/'+action,{method:'POST',
      headers:{origin:base,cookie,'content-type':'application/json'},body:JSON.stringify(data)});
    const cookie=(r:Response)=>r.headers.get('set-cookie')!.split(';')[0];
    async function attempt(session='',key=''){
      const r=await call('identity/begin',session,{provider});
      const {nonce,state}=await r.json(),credential=await sign(nonce,provider);
      const finish=()=>call('identity/finish',[session,cookie(r)].filter(Boolean).join('; '),{provider,credential,state,key});
      const result=await finish();
      assert.equal((await finish()).status,401);
      return result;
    }
    return {hub,call,cookie,attempt};
  }

  test(provider+' 연결 요청 중에 기존 세션이 종료되면 로그인으로 전환하지 않는다',async()=>{
    const {hub,call,cookie,attempt}=await fixture();
    try{
      const first=await call('register'),other=await call('register');
      assert.equal((await attempt(cookie(first),(await first.json()).loginKey)).status,200);
      // 연결 요청 중 다른 기기에서 로그아웃한 경우, 옛 쿠키로 시작한 연결을 로그인으로 취급하지 않는다.
      const linking=await call('identity/begin',cookie(other),{provider});
      const challenge=await linking.json();
      const pending=await sign(challenge.nonce,provider);
      await call('logout',cookie(other));
      const stale=await call('identity/finish',cookie(other)+'; '+cookie(linking),{
        provider,state:challenge.state,credential:pending
      });
      assert.equal(stale.status,401);
    }finally{await hub.close();}
  });

  test(provider+' 연결·로그인·해제, 기존 계정 중복 연결과 탈퇴 뒤 로그인 차단',async()=>{
    const {hub,call,cookie,attempt}=await fixture();
    try{
      const first=await call('register'),other=await call('register');
      const {loginKey}=await first.json();
      assert.equal((await attempt()).status,401);
      assert.equal((await attempt(cookie(first),'incorrect')).status,409);
      assert.equal((await attempt(cookie(first),loginKey)).status,200);
      assert.equal((await attempt(cookie(other),(await other.json()).loginKey)).status,409);
      const signed=await attempt();
      assert.equal(signed.status,200);
      assert.deepEqual((await signed.json()).linked,[provider]);
      assert.equal((await call('identity/unlink',cookie(signed),{provider,key:loginKey})).status,200);
      assert.equal((await attempt()).status,401);
      assert.equal((await attempt(cookie(signed),loginKey)).status,200);
      assert.equal((await call('delete',cookie(signed),{key:loginKey})).status,200);
      assert.equal((await attempt()).status,401);
    }finally{await hub.close();}
  });
}
