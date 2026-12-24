import {useEffect,useRef,useState} from 'react';
import type {ProfileResponse,Provider} from '../../shared/profile';
import {playerRequest} from './playerRequest';

interface Flow {provider:Provider;nonce:string;state:string;clientId:string}
interface ProviderWindow extends Window {
  google?:{accounts:{id:{
    initialize(options:{client_id:string;nonce:string;callback:(data:{credential:string})=>void}):void;
    renderButton(target:HTMLElement,opts:{type:string;theme:string;size:string}):void;
  }}};
  AppleID?:{auth:{
    init(options:{clientId:string;redirectURI:string;state:string;nonce:string;usePopup:true}):void;
    signIn():Promise<{authorization:{id_token:string;state:string}}>;
  }};
}
const sdk=window as ProviderWindow;
const sources={google:'https://accounts.google.com/gsi/client',apple:'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/ko_KR/appleid.auth.js'};
const names={google:'Google',apple:'Apple'};
function load(provider:Provider){
  if(provider==='google'?sdk.google:sdk.AppleID)return Promise.resolve();
  return new Promise<void>((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=sources[provider];script.async=true;
    const fail=()=>{script.remove();reject(new Error('인증 창을 불러오지 못했어요. 로그인 코드로 계속할 수 있습니다.'));};
    const timer=setTimeout(fail,12000);
    script.onload=()=>{clearTimeout(timer);resolve();};
    script.onerror=()=>{clearTimeout(timer);fail();};
    document.head.append(script);
  });
}

export function ProviderLogin({data,done}:{data:ProfileResponse;done:(d:ProfileResponse)=>void}){
  const [key,setKey]=useState('');
  const [flow,setFlow]=useState<Flow>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const google=useRef<HTMLDivElement>(null);
  const current=useRef<Flow>();
  const live=useRef(true);
  useEffect(()=>{live.current=true;return ()=>{live.current=false;current.current=undefined;};},[]);
  async function run(op:()=>Promise<void>){
    setBusy(true);setError('');
    try{await op();}
    catch(e){setError((e as Error).message);current.current=undefined;setFlow(undefined);}
    finally{setBusy(false);}
  }
  function finish(challenge:Flow,credential:string){
    if(!live.current||current.current!==challenge)return;
    current.current=undefined;
    void run(async()=>{
      const result=await playerRequest<ProfileResponse>('identity/finish',{
        provider:challenge.provider,state:challenge.state,credential,key:key.trim()
      });
      setFlow(undefined);setKey('');if(live.current)done(result);
    });
  }
  const start=(provider:Provider)=>run(async()=>{
    if(data.linked?.includes(provider)){
      done(await playerRequest<ProfileResponse>('identity/unlink',{provider,key:key.trim()}));
      setKey('');return;
    }
    await load(provider);
    const c=await playerRequest<Flow>('identity/begin',{provider});
    if(!live.current)return;
    current.current=c;setFlow(c);
    if(provider==='google'){
      if(!google.current||!sdk.google)throw new Error('Google 연결을 다시 시도해 주세요.');
      const api=sdk.google.accounts.id;
      api.initialize({client_id:c.clientId,nonce:c.nonce,callback:({credential})=>finish(c,credential)});
      api.renderButton(google.current,{type:'standard',theme:'outline',size:'large'});
    }else{
      if(!sdk.AppleID)throw new Error('Apple 연결을 다시 시도해 주세요.');
      sdk.AppleID.auth.init({clientId:c.clientId,redirectURI:location.origin+'/',state:c.state,nonce:c.nonce,usePopup:true});
    }
  });
  function cancel(){
    current.current=undefined;setFlow(undefined);google.current?.replaceChildren();
  }
  async function apple(){
    const c=current.current;if(!c)return;
    try{
      const result=await sdk.AppleID!.auth.signIn();
      if(result.authorization.state!==c.state)throw new Error();
      finish(c,result.authorization.id_token);
    }catch{cancel();setError('Apple 인증을 취소했거나 완료하지 못했어요.');}
  }
  if(!data.providers?.length)return null;
  return <details className="growth">
    <summary>{data.profile?'간편 로그인 연결 관리':'연결한 계정으로 로그인'}</summary>
    <p className="hint">먼저 게임 계정을 만들고 프로필에서 연결하세요. 이메일과 실명은 저장하지 않습니다. 복구 코드를 쓰면 연결을 모두 해제합니다.</p>
    {data.profile&&<label>현재 로그인 코드<input type="password" autoComplete="off" value={key}
      disabled={!!flow||busy} onChange={e=>setKey(e.target.value)}/></label>}
    {!flow&&data.providers.map(p=><button className="ghost" key={p} disabled={busy||!!data.profile&&!key.trim()}
      onClick={()=>start(p)}>{names[p]} {data.linked?.includes(p)?'연결 해제':data.profile?'연결':'로그인'}</button>)}
    {flow?.provider==='apple'&&<button className="cta" disabled={busy} onClick={apple}>Apple로 계속</button>}
    <div ref={google} hidden={flow?.provider!=='google'} />
    {flow&&<button className="link" disabled={busy} onClick={cancel}>인증 취소</button>}
    {busy&&<p role="status">확인하고 있어요.</p>}
    {error&&<p role="alert" className="error">{error}</p>}
  </details>;
}
