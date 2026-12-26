import type { IncomingMessage, ServerResponse } from 'node:http';
import { koreaDay } from '../../shared/daily';
import { validAlias } from '../../shared/profile';
import {IdentityService,validProvider} from './identity';
import { secureRequest, sameSite, sessionOf, setSession, type Identity } from './accounts';
import type { Store } from './store';

interface Options {
  identity?:IdentityService;
  store: Store;
  now(): number;
  active(id: string): string | null;
  invalidate(id: string): void;
  career(id:string,body:{stage?:unknown;room?:unknown;answer?:unknown}):Promise<object|null>;
  friendScope(id:string,code:string):import('./friends').FriendScope|undefined;
  online(id:string,room?:string):boolean;
  trustProxy?: boolean;
}

export class ProfileApi {
  private streams=new Map<string,Set<ServerResponse>>();
  closeStreams(id:string){
    for(const res of this.streams.get(id)??[])res.end();
    this.streams.delete(id);
  }
  private requests = new Map<string, number[]>();
  private identity:IdentityService;
  constructor(private opts: Options) {this.identity=opts.identity??new IdentityService();}

  private allowed(req: IncomingMessage) {
    const now = Date.now();
    const ip = (this.opts.trustProxy && String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim()) || req.socket.remoteAddress || '?';
    const times = (this.requests.get(ip) ?? []).filter(time => time > now - 60_000);
    if (times.length >= 30) return false;
    times.push(now);
    this.requests.set(ip, times);
    if (this.requests.size > 5000) this.requests.delete(this.requests.keys().next().value!);
    return true;
  }

  async handle(req: IncomingMessage, res: ServerResponse, path: string) {
    const { store, active, invalidate, now } = this.opts;
    const { accounts, records } = store;
    const reply = (status: number, data: object) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(data));
    };
    const profile = async (account: Identity | null, loginKey?: string, recoveryKey?: string) => {
      const player = account ? await records.profile(account, now(), active(account.id)) : null;
      const providers=this.identity.enabled();
      const linked=providers.length&&account?await accounts.linked(account.id):[];
      reply(200, { providers,linked,profile: player, temporary: store.name === 'memory', loginKey, recoveryKey });
    };
    const session = sessionOf(req);
    if(req.method==='GET'&&['/api/player/friends','/api/player/inbox','/api/player/friends/watch'].includes(path)){
      if(req.headers.origin&&!sameSite(req))return reply(403,{error:'게임 주소에서 열어 주세요.'});
      const user=await accounts.resolve(session);
      if(!user){
        if(path.endsWith('/watch')){res.writeHead(204);res.end();return;}
        return reply(200,{friends:[]});
      }
      if(path.endsWith('/watch')){
        if(res.destroyed)return;
        res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store, no-transform','X-Accel-Buffering':'no'});
        const clients=this.streams.get(user.id)??new Set<ServerResponse>();
        clients.add(res);
        this.streams.set(user.id,clients);
        const wake=()=>res.write('data: refresh\n\n');
        const off=records.friends.subscribe(user.id,wake);
        const heartbeat=setInterval(()=>{
          if(Date.now()>=user.expires)res.end();
          else res.write(': keepalive\n\n');
        },20000);
        res.once('close',()=>{
          clearInterval(heartbeat);off();
          clients.delete(res);
          if(!clients.size&&this.streams.get(user.id)===clients)this.streams.delete(user.id);
        });
        wake();
        return;
      }
      const code=new URL(req.url!,'http://local').searchParams.get('room');
      if(code!==null){
        const scope=this.opts.friendScope(user.id,code);
        if(!scope)return reply(200,{friends:[]});
        return reply(200,(await records.friends.run(user.id,{action:'list'},now(),this.opts.online,scope))!);
      }
      const action=path.endsWith('/inbox')?'inbox':'list';
      return reply(200,(await records.friends.run(user.id,{action},now(),this.opts.online))!);
    }
    if (req.method === 'GET' && (path === '/api/player' || path === '/api/player/daily')) {
      if (req.headers.origin && !sameSite(req)) return reply(403, { error: '게임 주소에서 열어 주세요.' });
      const account = await accounts.resolve(session);
      if (path.endsWith('/daily')) return reply(200,(await records.daily.view(account?.id ?? null,koreaDay(now())))!);
      return profile(account);
    }
    if (req.method !== 'POST' || !sameSite(req) || req.headers['content-type']?.split(';')[0] !== 'application/json')
      return reply(403, { error: '게임 주소에서 다시 시도해 주세요.' });
    if (!this.allowed(req)) return reply(429, { error: '요청이 많아요. 1분 뒤 다시 시도해 주세요.' });
    let body: import('./friends').FriendInput & { provider?:unknown;state?:unknown;credential?:unknown;stage?:unknown; answer?:unknown; title?:unknown; avatar?:unknown; character?:unknown; key?: unknown; alias?: unknown; day?: unknown; choice?: unknown; percent?: unknown };
    try {
      let raw = '';
      req.setEncoding('utf8');
      for await (const part of req) {
        raw += part;
        if (raw.length > (path==='/api/player/identity/finish'?12000:1024)) return reply(413, { error: '입력 내용이 너무 깁니다.' });
      }
      body = JSON.parse(raw);
      if (!body || Array.isArray(body) || typeof body !== 'object') throw new Error();
    } catch { return reply(400, { error: '잘못된 입력입니다.' }); }
    const user = await accounts.resolve(session);
    if(path.startsWith('/api/player/identity/')){
      const {provider}=body;
      if(!validProvider(provider)||!this.identity.enabled().includes(provider))return reply(404,{error:'사용할 수 없는 로그인입니다.'});
      // 쿠키가 같아도 다른 기기에서 세션을 종료하면 연결과 로그인의 의미가 달라진다.
      const binding=session && (user?'link:':'login:')+session;
      const cookie='tteoksang_flow';
      if(path.endsWith('/begin')){
        const challenge=this.identity.begin(provider,binding,Date.now())!;
        res.setHeader('Set-Cookie',cookie+'='+challenge.browser+'; Path=/api/player/identity; HttpOnly; SameSite=Strict; Max-Age=300'+(secureRequest(req)?'; Secure':''));
        return reply(200,challenge.public);
      }
      if(path.endsWith('/unlink')&&user&&session){
        if(!await accounts.changeIdentity(user.id,session,body.key,provider))return reply(403,{error:'현재 로그인 코드를 확인해 주세요.'});
        return profile(user);
      }
      if(!path.endsWith('/finish'))return reply(404,{error:'없는 요청입니다.'});
      const browser=req.headers.cookie?.split(/;\s*/).find(v=>v.startsWith(cookie+'='))?.slice(cookie.length+1)??'';
      const verified=await this.identity.consume(browser,binding,body,Date.now());
      if(!verified)return reply(401,{error:'인증을 확인할 수 없어요. 다시 시작해 주세요.'});
      if(user&&session){
        if(!await accounts.changeIdentity(user.id,session,body.key,provider,verified.subject))
          return reply(409,{error:'현재 로그인 코드를 확인하거나 이미 연결된 계정인지 확인해 주세요.'});
        return profile(user);
      }
      const auth=await accounts.externalLogin(provider,verified.subject);
      if(!auth)return reply(401,{error:'먼저 로그인 코드로 접속한 후 프로필에서 연결해 주세요.'});
      invalidate(auth.account.id);setSession(req,res,auth.session);
      return profile(auth.account);
    }
    if (path === '/api/player/recover') {
      const auth = await accounts.recover(body.key, user?.id);
      if (!auth) return reply(401, { error: '이 계정의 사용하지 않은 복구 코드를 확인해 주세요.' });
      invalidate(auth.account.id);
      setSession(req,res,auth.session);
      return profile(auth.account,auth.loginKey,auth.recoveryKey);
    }
    if (path === '/api/player/register' || path === '/api/player/login') {
      if (user) return reply(409, { error: '이미 로그인되어 있어요. 새로고침해 주세요.' });
      const created = path.endsWith('/register') ? await accounts.register() : null;
      const auth = created ?? await accounts.login(body.key);
      if (!auth) return reply(401, { error: '로그인 코드를 다시 확인해 주세요.' });
      invalidate(auth.account.id);
      setSession(req, res, auth.session);
      return profile(auth.account, created?.loginKey, created?.recoveryKey);
    }
    if (path === '/api/player/logout') {
      if (user && session) { await accounts.logout(user.id, session); invalidate(user.id); }
      setSession(req, res, null);
      return profile(null);
    }
    if (!user || !session) return reply(401, { error: '로그인이 필요합니다. 새로고침해 주세요.' });
    if(path==='/api/player/calendar'){
      const today=koreaDay(now());
      if(body.day===undefined) return reply(200,await records.daily.calendar(user.id,today));
      const past=typeof body.day==='number' && await records.daily.replay(user.id,body.day,today);
      return past?reply(200,past):reply(404,{error:'복습할 수 있는 지난 기록이 없습니다.'});
    }
    if (path === '/api/player/daily') {
      const day = koreaDay(now());
      if (body.day !== day) return reply(409,{error:'날짜가 바뀌었어요. 오늘의 문제를 다시 열어 주세요.'});
      const view = await records.daily.view(user.id,day,body);
      return view ? reply(200,view) : reply(400,{error:'예측과 매수 비율을 다시 선택해 주세요.'});
    }
    if (path === '/api/player/backup') {
      const backup = await accounts.newBackup(user.id,session,body.key);
      if (!backup) return reply(401,{error:'현재 로그인 코드를 확인해 주세요.'});
      return profile(user,undefined,backup);
    }
    if(path==='/api/player/career'){
      const result=await this.opts.career(user.id,body);
      return result?reply(200,result):reply(409,{error:'계정과 진행 단계를 확인해 주세요. 커리어 목록에서 다시 시작할 수 있습니다.'});
    }
    if(path==='/api/player/friends'){
      const list=await records.friends.run(user.id,body,now(),this.opts.online);
      return list?reply(200,list):reply(400,{error:'만료됐거나 사용할 수 없어요. 목록과 초대 코드를 다시 확인해 주세요.'});
    }
    if(path==='/api/player/style'){
      if(!await records.customize(user.id,session,now(),body.title,body.avatar,body.character))return reply(400,{error:'목록의 캐릭터와 획득한 칭호·아바타를 선택해 주세요.'});
      return profile(user);
    }
    if (path === '/api/player/alias') {
      if (!validAlias(body.alias)) return reply(400, { error: '목록에서 별명을 골라 주세요.' });
      if (!await accounts.rename(user.id, session, body.alias)) return reply(401, { error: '다시 로그인해 주세요.' });
      return profile({ ...user, alias: body.alias });
    }
    if (path === '/api/player/delete') {
      if (active(user.id)) return reply(409, { error: '랭크 대전이 끝난 뒤 탈퇴할 수 있어요.' });
      if (!await accounts.remove(user.id, session, body.key)) return reply(401, { error: '로그인 코드를 확인해 주세요.' });
      records.forget(user.id);
      invalidate(user.id);
      setSession(req, res, null);
      return profile(null);
    }
    reply(404, { error: '없는 요청입니다.' });
  }
}
