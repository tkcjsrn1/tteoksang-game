import type { IncomingMessage, ServerResponse } from 'node:http';
import { koreaDay } from '../../shared/daily';
import { validAlias } from '../../shared/profile';
import { sameSite, sessionOf, setSession, type Identity } from './accounts';
import type { Store } from './store';

interface Options {
  store: Store;
  now(): number;
  active(id: string): string | null;
  invalidate(id: string): void;
  trustProxy?: boolean;
}

export class ProfileApi {
  private requests = new Map<string, number[]>();
  constructor(private opts: Options) {}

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
      reply(200, { profile: player, temporary: store.name === 'memory', loginKey, recoveryKey });
    };
    const session = sessionOf(req);
    if (req.method === 'GET' && (path === '/api/player' || path === '/api/player/daily')) {
      if (req.headers.origin && !sameSite(req)) return reply(403, { error: '게임 주소에서 열어 주세요.' });
      const account = await accounts.resolve(session);
      if (path.endsWith('/daily')) return reply(200,(await records.daily.view(account?.id ?? null,koreaDay(now())))!);
      return profile(account);
    }
    if (req.method !== 'POST' || !sameSite(req) || req.headers['content-type']?.split(';')[0] !== 'application/json')
      return reply(403, { error: '게임 주소에서 다시 시도해 주세요.' });
    if (!this.allowed(req)) return reply(429, { error: '요청이 많아요. 1분 뒤 다시 시도해 주세요.' });
    let body: { key?: unknown; alias?: unknown; day?: unknown; choice?: unknown; percent?: unknown };
    try {
      let raw = '';
      req.setEncoding('utf8');
      for await (const part of req) {
        raw += part;
        if (raw.length > 1024) return reply(413, { error: '입력 내용이 너무 깁니다.' });
      }
      body = JSON.parse(raw);
      if (!body || Array.isArray(body) || typeof body !== 'object') throw new Error();
    } catch { return reply(400, { error: '잘못된 입력입니다.' }); }
    const user = await accounts.resolve(session);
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
