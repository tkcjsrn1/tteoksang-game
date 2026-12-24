import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Pool } from 'pg';
import { ANIMALS, COLORS, type Provider } from '../../shared/profile';

export interface Identity { id: string; alias: string; expires: number }
interface Account extends Identity { loginHash: string; recoveryHash: string; sessionHash: string | null }
const SESSION_SECONDS = 30 * 24 * 60 * 60;
const hash = (key: string) => createHash('sha256').update(key).digest('hex');
const secret = () => randomBytes(24).toString('base64url');
const validKey = (key: unknown): key is string => typeof key === 'string' && /^[a-zA-Z0-9_-]{32}$/.test(key);
const pick = (values: string[]) => values[randomInt(values.length)];
const identity = ({ id, alias, expires }: Identity): Identity => ({ id, alias, expires: Number(expires) });

/** 같은 웹 출처에서만 계정 쿠키를 사용합니다. 쿠키 없는 기존 게스트 연결은 그대로 둡니다. */
export function sameSite(req: IncomingMessage) {
  const origin = req.headers.origin;
  const secure = secureRequest(req);
  return origin === (secure ? 'https://' : 'http://') + req.headers.host;
}
export function secureRequest(req: IncomingMessage) {
  return process.env.RENDER === 'true' || process.env.PUBLIC_URL?.startsWith('https://') ||
    req.headers['x-forwarded-proto'] === 'https' || ('encrypted' in req.socket && !!req.socket.encrypted);
}
export function sessionOf(req: IncomingMessage) {
  const cookie = req.headers.cookie?.split(/;\s*/).find(v => v.startsWith('tteoksang_session='));
  const value = cookie?.slice('tteoksang_session='.length);
  return validKey(value) ? hash(value) : null;
}
export function setSession(req: IncomingMessage, res: ServerResponse, value: string | null) {
  res.setHeader('Set-Cookie', `tteoksang_session=${value ?? ''}; Path=/; Max-Age=${value ? SESSION_SECONDS : 0}; HttpOnly; SameSite=Strict${secureRequest(req) ? '; Secure' : ''}`);
}

export const ACCOUNT_SCHEMA = `
CREATE TABLE IF NOT EXISTS game_accounts (
  id UUID PRIMARY KEY, alias TEXT NOT NULL, login_hash TEXT NOT NULL UNIQUE,
  session_hash TEXT UNIQUE, expires BIGINT NOT NULL);
ALTER TABLE game_accounts ADD COLUMN IF NOT EXISTS recovery_hash TEXT;
CREATE TABLE IF NOT EXISTS game_identities(
  provider TEXT NOT NULL, subject_hash TEXT NOT NULL,
  account_id UUID NOT NULL REFERENCES game_accounts(id) ON DELETE CASCADE,
  PRIMARY KEY(provider,subject_hash), UNIQUE(provider,account_id));
CREATE UNIQUE INDEX IF NOT EXISTS account_recovery ON game_accounts(recovery_hash);
`;

/** 무작위 로그인 코드와 30일 세션은 별개입니다. 저장소에는 두 값 모두 해시만 둡니다.
 * 한 계정에 한 세션만 허용합니다. 다른 기기에서 로그인하면 이전 세션을 폐기합니다. */
export class Accounts {
  private links=new Map<string,string>();
  private memory = new Map<string, Account>();
  constructor(private pool?: Pool) {}

  private clearLinks(id:string){
    for(const [key,owner] of this.links)if(id===owner)this.links.delete(key);
  }
  async linked(id:string):Promise<Provider[]>{
    if(this.pool)return (await this.pool.query('SELECT provider FROM game_identities WHERE account_id=$1',[id])).rows.map(r=>r.provider);
    return [...this.links].flatMap(([key,owner])=>id===owner?[key.split(':')[0] as Provider]:[]);
  }
  // 연결과 해제는 로그인 코드로 다시 확인한다. 로그인 코드는 항상 유지한다.
  async changeIdentity(id:string,session:string,key:unknown,provider:Provider,subject?:string){
    if(!validKey(key))return false;
    const login=hash(key);
    if(this.pool){
      if(!subject)return (await this.pool.query(`DELETE FROM game_identities i USING game_accounts a
        WHERE i.account_id=a.id AND a.id=$1 AND a.session_hash=$2 AND a.login_hash=$3 AND i.provider=$4`,
        [id,session,login,provider])).rowCount===1;
      return (await this.pool.query(`INSERT INTO game_identities(account_id,provider,subject_hash)
        SELECT id,$4,$5 FROM game_accounts WHERE id=$1 AND session_hash=$2 AND login_hash=$3
        ON CONFLICT DO NOTHING`,[id,session,login,provider,hash(subject)])).rowCount===1;
    }
    const row=this.memory.get(id);
    if(!row||row.loginHash!==login||session!==row.sessionHash)return false;
    const existing=[...this.links].find(([k,v])=>v===id&&k.startsWith(provider+':'));
    if(!subject)return !!existing&&this.links.delete(existing[0]);
    const k=provider+':'+hash(subject);
    if(existing||this.links.has(k))return false;
    this.links.set(k,id);return true;
  }

  async externalLogin(provider:Provider,subject:string){
    const session=secret(),sessionHash=hash(session),expires=Date.now()+SESSION_SECONDS*1000;
    const subjectHash=hash(subject);
    if(this.pool){
      const r=await this.pool.query(`UPDATE game_accounts a SET session_hash=$1,expires=$2
        FROM game_identities i WHERE a.id=i.account_id AND i.provider=$3 AND i.subject_hash=$4 RETURNING a.id,a.alias,a.expires`,
        [sessionHash,expires,provider,subjectHash]);
      return r.rows[0]?{account:identity(r.rows[0]),session}:null;
    }
    const row=this.memory.get(this.links.get(provider+':'+subjectHash)??'');
    if(!row)return null;
    Object.assign(row,{sessionHash,expires});
    return {account:identity(row),session};
  }

  async register() {
    const loginKey = secret(), recoveryKey = secret(), session = secret();
    const row: Account = {
      id: randomUUID(), alias: `${pick(COLORS)} ${pick(ANIMALS)} ${randomInt(10, 100)}`,
      loginHash: hash(loginKey), recoveryHash: hash(recoveryKey), sessionHash: hash(session), expires: Date.now() + SESSION_SECONDS * 1000
    };
    if (this.pool) await this.pool.query(
      'INSERT INTO game_accounts (id,alias,login_hash,session_hash,expires,recovery_hash) VALUES ($1,$2,$3,$4,$5,$6)',
      [row.id, row.alias, row.loginHash, row.sessionHash, row.expires, row.recoveryHash]);
    else this.memory.set(row.id, row);
    return { account: identity(row), session, loginKey, recoveryKey };
  }

  /** 복구 코드는 한 번만 사용합니다. 동시에 요청해도 한 번만 세 값을 모두 교체합니다. */
  async recover(key: unknown, currentId?: string) {
    if (!validKey(key)) return null;
    const loginKey = secret(), recoveryKey = secret(), session = secret();
    const next = { loginHash: hash(loginKey), recoveryHash: hash(recoveryKey),
      sessionHash: hash(session), expires: Date.now() + SESSION_SECONDS * 1000 };
    const previous = hash(key);
    let account: Identity | undefined;
    if (this.pool) {
      account = (await this.pool.query(`WITH recovered AS (UPDATE game_accounts SET login_hash=$1, recovery_hash=$2, session_hash=$3, expires=$4
        WHERE recovery_hash=$5 AND ($6::uuid IS NULL OR id=$6) RETURNING id,alias,expires),
        revoked AS (DELETE FROM game_identities WHERE account_id IN (SELECT id FROM recovered)) SELECT * FROM recovered`,
        [next.loginHash,next.recoveryHash,next.sessionHash,next.expires,previous,currentId ?? null])).rows[0];
    } else {
      const row = [...this.memory.values()].find(a => a.recoveryHash === previous && (!currentId || a.id === currentId));
      if (row) { this.clearLinks(row.id); account = Object.assign(row,next); }
    }
    return account ? {account:identity(account),session,loginKey,recoveryKey} : null;
  }

  async newBackup(id: string, session: string, key: unknown) {
    if (!validKey(key)) return null;
    const backup = secret(), login = hash(key);
    if (this.pool) {
      const result = await this.pool.query('UPDATE game_accounts SET recovery_hash=$1 WHERE id=$2 AND session_hash=$3 AND login_hash=$4',
        [hash(backup),id,session,login]);
      return result.rowCount === 1 ? backup : null;
    }
    const row = this.memory.get(id);
    if (!row || row.sessionHash !== session || row.loginHash !== login) return null;
    row.recoveryHash = hash(backup);
    return backup;
  }

  async login(key: unknown) {
    if (!validKey(key)) return null;
    const session = secret(), sessionHash = hash(session), expires = Date.now() + SESSION_SECONDS * 1000;
    const loginHash = hash(key);
    let account: Identity | undefined;
    if (this.pool) {
      const result = await this.pool.query('UPDATE game_accounts SET session_hash=$1, expires=$2 WHERE login_hash=$3 RETURNING id, alias, expires',
        [sessionHash, expires, loginHash]);
      account = result.rows[0];
    } else {
      const row = [...this.memory.values()].find(a => a.loginHash === loginHash);
      if (row) account = Object.assign(row, { sessionHash, expires });
    }
    return account ? { account: identity(account), session } : null;
  }

  async resolve(sessionHash: string | null) {
    if (!sessionHash) return null;
    const row = this.pool ? (await this.pool.query('SELECT id, alias, expires FROM game_accounts WHERE session_hash=$1', [sessionHash])).rows[0]
      : [...this.memory.values()].find(a => a.sessionHash === sessionHash);
    return row && Number(row.expires) > Date.now() ? identity(row) : null;
  }

  async logout(id: string, sessionHash: string) {
    if (this.pool) await this.pool.query('UPDATE game_accounts SET session_hash=NULL WHERE id=$1 AND session_hash=$2', [id, sessionHash]);
    else {
      const row = this.memory.get(id);
      if (row?.sessionHash === sessionHash) row.sessionHash = null;
    }
  }

  async rename(id: string, sessionHash: string, alias: string) {
    if (this.pool) return (await this.pool.query('UPDATE game_accounts SET alias=$1 WHERE id=$2 AND session_hash=$3', [alias, id, sessionHash])).rowCount === 1;
    const row = this.memory.get(id);
    if (!row || row.sessionHash !== sessionHash) return false;
    row.alias = alias;
    return true;
  }

  async remove(id: string, sessionHash: string, key: unknown) {
    if (!validKey(key)) return false;
    const loginHash = hash(key);
    if (this.pool) return (await this.pool.query('DELETE FROM game_accounts WHERE id=$1 AND session_hash=$2 AND login_hash=$3', [id, sessionHash, loginHash])).rowCount === 1;
    const row = this.memory.get(id);
    if(row?.sessionHash!==sessionHash||row.loginHash!==loginHash)return false;
    this.clearLinks(id);return this.memory.delete(id);
  }
  alias(id: string) { return this.memory.get(id)?.alias; }
}
