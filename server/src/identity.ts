import {randomBytes} from 'node:crypto';
import {createRemoteJWKSet,jwtVerify,type JWTVerifyGetKey} from 'jose';
import type {Provider} from '../../shared/profile';

const config={
  google:{issuer:['https://accounts.google.com','accounts.google.com'],keys:'https://www.googleapis.com/oauth2/v3/certs'},
  apple:{issuer:['https://appleid.apple.com'],keys:'https://appleid.apple.com/auth/keys'}
};
type Providers=Partial<Record<Provider,string>>;
interface Challenge {provider:Provider;session:string|null;expires:number;nonce:string;state:string}
const random=()=>randomBytes(24).toString('base64url');
export const validProvider=(v:unknown):v is Provider=>v==='google'||v==='apple';

/** 요청은 이 브라우저와 현재 세션에만 유효합니다. 팝업 취소·재시작 뒤에는 다시 발급합니다. */
export class IdentityService {
  private challenges=new Map<string,Challenge>();
  private readers=new Map<Provider,JWTVerifyGetKey>();
  constructor(private ids:Providers={},private keySource?:(provider:Provider)=>JWTVerifyGetKey){}
  enabled(){return (['google','apple'] as const).filter(p=>!!this.ids[p]);}
  begin(provider:Provider,session:string|null,now:number){
    const clientId=this.ids[provider];
    if(!clientId)return null;
    for(const [k,v] of this.challenges)if(v.expires<=now)this.challenges.delete(k);
    if(this.challenges.size>=5000)this.challenges.delete(this.challenges.keys().next().value!);
    const browser=random(),state=random(),nonce=random();
    this.challenges.set(browser,{provider,session,nonce,state,expires:now+300000});
    return {browser,public:{provider,clientId,nonce,state}};
  }
  async consume(browser:string,session:string|null,body:{provider?:unknown;state?:unknown;credential?:unknown},now:number){
    const c=this.challenges.get(browser);
    if(!c)return null;
    this.challenges.delete(browser);
    if(c.expires<=now||c.session!==session||body.provider!==c.provider||body.state!==c.state||
        typeof body.credential!=='string'||!body.credential||!this.ids[c.provider])return null;
    const spec=config[c.provider];
    try{
      let keys=this.readers.get(c.provider);
      if(!keys){
        keys=this.keySource?.(c.provider)??createRemoteJWKSet(new URL(spec.keys),{timeoutDuration:5000});
        this.readers.set(c.provider,keys);
      }
      const {payload}=await jwtVerify(body.credential,keys,{issuer:spec.issuer,audience:this.ids[c.provider],
        algorithms:['RS256'],requiredClaims:['exp','iat','sub','nonce'],maxTokenAge:'5m',currentDate:new Date(now)});
      if(payload.nonce!==c.nonce||!payload.sub||typeof payload.sub!=='string'||payload.sub.length>255||
         payload.aud!==this.ids[c.provider]||(payload.azp!==undefined&&payload.azp!==this.ids[c.provider]))return null;
      return {provider:c.provider,subject:payload.sub};
    }catch{return null;}
  }
}
