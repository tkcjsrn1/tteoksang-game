import assert from 'node:assert/strict';
import path from 'node:path';
import type {Browser} from 'playwright';
import {createLocalJWKSet,exportJWK,generateKeyPair,SignJWT} from 'jose';
import {Hub} from '../server/src/hub';
import {IdentityService} from '../server/src/identity';

// 실제 SDK, 실계정, 네트워크 키 조회 없이 팝업 결과부터 로그인 쿠키까지 확인한다.
export async function mockLogin(browser:Browser){
  const keys=await generateKeyPair('RS256');
  const local=createLocalJWKSet({keys:[await exportJWK(keys.publicKey)]});
  const identity=new IdentityService({google:'google',apple:'apple'},()=>local);
  const hub=new Hub({identity,staticDir:path.resolve('dist')});
  const base='http://127.0.0.1:'+await hub.listen(0);
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  page.setDefaultTimeout(8000);
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  let cancelApple=true;
  await page.exposeFunction('mockSign',async (provider:string,nonce:string)=>{
    if(provider==='apple'&&cancelApple)throw new Error('cancel');
    const issuer=provider==='apple'?'https://appleid.apple.com':'https://accounts.google.com';
    return new SignJWT({nonce}).setProtectedHeader({alg:'RS256'}).setIssuer(issuer).setAudience(provider)
      .setSubject('mock-user').setIssuedAt().setExpirationTime('2m').sign(keys.privateKey);
  });
  await page.route('**/*',async r=>{
    const url=new URL(r.request().url());
    if(url.origin===base)return r.continue();
    const contentType='text/javascript';
    if(url.hostname==='accounts.google.com')return r.fulfill({contentType,body:`
      window.google={accounts:{id:{
        initialize(opts){this.opts=opts},
        renderButton(el){
          const b=document.createElement('button');
          b.textContent='모의 Google 확인';
          b.onclick=async()=>this.opts.callback({credential:await window.mockSign('google',this.opts.nonce)});
          el.replaceChildren(b);
        }
      }}};
    `});
    if(url.hostname==='appleid.cdn-apple.com')return r.fulfill({contentType,body:`
      window.AppleID={auth:{
        init(opts){this.opts=opts},
        async signIn(){
          const id_token=await window.mockSign('apple',this.opts.nonce);
          return {authorization:{id_token,state:this.opts.state}};
        }
      }};
    `});
    return r.abort();
  });
  try{
    const response=await page.request.post(base+'/api/player/register',{headers:{origin:base},data:{}});
    assert.ok(response.ok());
    const {loginKey}=await response.json();
    await page.goto(base+'/#/profile');
    const panel=page.locator('details.growth');
    const key=panel.locator('input');
    for(const name of ['Google','Apple']){
      const confirm=button(name==='Google'?'모의 Google 확인':'Apple로 계속');
      if(!await key.isVisible())await page.getByText('간편 로그인 연결 관리',{exact:true}).tap();
      await key.fill(loginKey);
      await button(name+' 연결').tap();
      if(name==='Google')await button('인증 취소').tap();
      else{
        await confirm.tap();
        await panel.getByRole('alert').waitFor();
        cancelApple=false;
      }
      await button(name+' 연결').tap();
      await confirm.tap();
      await button(name+' 연결 해제').waitFor();
      await button('로그아웃').tap();
      await page.getByText('연결한 계정으로 로그인').tap();
      await button(name+' 로그인').tap();
      await confirm.tap();
      await page.getByText('간편 로그인 연결 관리',{exact:true}).tap();
      await key.fill(loginKey);
      await button(name+' 연결 해제').tap();
      await button(name+' 연결').waitFor();
      console.log('  ✓ 모의 '+name+' 취소·연결·로그인·해제');
    }
  }finally{await page.close();await hub.close();}
}
