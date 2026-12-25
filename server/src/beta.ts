import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Pool } from 'pg';
import { koreaDay } from '../../shared/daily';
import { metrics, KEEP_DAYS, feedbackItem } from '../../shared/beta';
import { sameSite } from './accounts';

export const BETA_SCHEMA = `
CREATE TABLE IF NOT EXISTS beta_counts (
  day INT NOT NULL, item TEXT NOT NULL, total BIGINT NOT NULL CHECK(total>0),
  PRIMARY KEY(day,item)
);`;
export interface Counter { day:number; item:string; total:number }

/** 날짜와 사전에 정한 항목별 합계만 남긴다. 별도 방문·계정·요청 원본 테이블은 없다. */
export class BetaTotals {
  private rows = new Map<string,Counter>();
  constructor(private pool?:Pool) {}

  async increment(day:number,item:string) {
    if (this.pool) {
      await this.pool.query(`INSERT INTO beta_counts(day,item,total) VALUES ($1,$2,1)
        ON CONFLICT(day,item) DO UPDATE SET total=beta_counts.total+1`,[day,item]);
      return;
    }
    const key = day+'/'+item;
    const row = this.rows.get(key) ?? {day,item,total:0};
    row.total++;
    this.rows.set(key,row);
  }

  async read(since:number):Promise<Counter[]> {
    if (this.pool) return (await this.pool.query(
      'SELECT day,item,total::float8 AS total FROM beta_counts WHERE day >= $1 ORDER BY day,item',[since])).rows;
    return [...this.rows.values()].filter(r=>r.day>=since);
  }

  async sweep(now:number) {
    const since = koreaDay(now)-KEEP_DAYS+1;
    if (this.pool) await this.pool.query('DELETE FROM beta_counts WHERE day < $1',[since]);
    else for (const [key,row] of this.rows) if (row.day<since) this.rows.delete(key);
  }
}

function allowedItem(path:string,data:unknown) {
  if (!data || typeof data!=='object' || Array.isArray(data)) return null;
  if (path==='feedback') return feedbackItem(data);
  if (path==='usage' && Object.keys(data).length===1 && 'metric' in data &&
      typeof data.metric==='string' && Object.hasOwn(metrics,data.metric)) return 'usage/'+data.metric;
  return null;
}

// 연결 주소는 서버 메모리에서만 요청 속도를 제한하는 데 쓴다. 집계 자료에는 넣지 않는다.
export class BetaApi {
  private limits = new Map<string, {until:number; count:number}>();
  constructor(private totals:BetaTotals, private now:()=>number, private trustProxy=false) {}

  private allow(req:IncomingMessage,route:string) {
    const now=Date.now();
    const forwarded=this.trustProxy && String(req.headers['x-forwarded-for']??'').split(',')[0].trim();
    const key=route+':'+(forwarded||req.socket.remoteAddress||'?');
    let limit=this.limits.get(key);
    if (!limit || limit.until<=now) {
      if (this.limits.size>=5000) return false;
      limit={until:now+60000,count:0};
      this.limits.set(key,limit);
      const entry=limit;
      setTimeout(()=>{if(this.limits.get(key)===entry)this.limits.delete(key);},60000).unref();
    }
    return ++limit.count <= (route==='usage'?120:10);
  }

  async handle(req:IncomingMessage,res:ServerResponse,route:string) {
    const reply=(status:number)=>{res.writeHead(status);res.end();};
    if(route!=='usage'&&route!=='feedback') return reply(404);
    if(req.method!=='POST') return reply(405);
    if(!sameSite(req)) return reply(403);
    if(req.headers['content-type']?.split(';')[0]!=='application/json') return reply(415);
    if(!this.allow(req,route)) return reply(429);
    let raw='';
    let item:string|null;
    try {
      for await (const chunk of req) {
        raw+=chunk;
        if(raw.length>256) return reply(413);
      }
      item=allowedItem(route,JSON.parse(raw));
    }catch{return reply(400);}
    if(!item) return reply(400);
    await this.totals.increment(koreaDay(this.now()),item);
    reply(204);
  }
}
