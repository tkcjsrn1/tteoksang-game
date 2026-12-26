import {randomBytes,randomUUID} from 'node:crypto';
import type {Pool} from 'pg';
import type {Friend,FriendsView} from '../../shared/friends';
import type {MatchRecord} from '../../shared/profile';
import type {Accounts} from './accounts';

export const FRIEND_SCHEMA=`
CREATE TABLE IF NOT EXISTS game_friends(
  link UUID PRIMARY KEY, sender UUID NOT NULL REFERENCES game_accounts(id) ON DELETE CASCADE,
  receiver UUID NOT NULL REFERENCES game_accounts(id) ON DELETE CASCADE,
  accepted BOOLEAN NOT NULL DEFAULT false, sends BOOLEAN NOT NULL DEFAULT false,
  receives BOOLEAN NOT NULL DEFAULT false, CHECK(sender<>receiver));
CREATE UNIQUE INDEX IF NOT EXISTS friend_pair ON game_friends(least(sender,receiver),greatest(sender,receiver));
`;
interface Relation {link:string;sender:string;receiver:string;accepted:boolean;sends:boolean;receives:boolean}
type Online=(id:string,room?:string)=>boolean;
export interface FriendInput { action?:unknown; code?:unknown; link?:unknown; room?:unknown }
const TTL=600000;

// 만료되는 초대와 접속 신호는 서버 재시작 시 폐기합니다. 관계만 DB에 남깁니다.
export class Friends {
  private codes=new Map<string,{id:string;until:number}>();
  private links=new Map<string,Relation>();
  private seen=new Map<string,number>();
  private rooms=new Map<string,{from:string;code:string;until:number}>();
  constructor(private accounts:Accounts,private results:Map<string,Map<string,MatchRecord>>,private pool?:Pool){}
  private revoke(id:string){
    for(const [key,c] of this.codes)if(c.id===id)this.codes.delete(key);
  }
  forget(id:string){
    this.revoke(id);this.seen.delete(id);
    for(const [k,r] of this.links)if([r.sender,r.receiver].includes(id))this.links.delete(k);
    for(const [k,r] of this.rooms)if(r.from===id)this.rooms.delete(k);
  }
  private async request(id:string,code:unknown){
    if(typeof code!=='string')return false;
    const target=this.codes.get(code)?.id;
    if(!target||target===id)return false;
    this.codes.delete(code);
    const link=randomUUID();
    if(this.pool)return (await this.pool.query(`INSERT INTO game_friends(link,sender,receiver)
      SELECT $1,$2,id FROM game_accounts WHERE id=$3 ON CONFLICT DO NOTHING`,[link,id,target])).rowCount===1;
    if(!this.accounts.alias(target))return false;
    for(const r of this.links.values())if([r.sender,r.receiver].includes(target)&&[r.sender,r.receiver].includes(id))return false;
    this.links.set(link,{link,sender:id,receiver:target,accepted:false,sends:false,receives:false});
    return true;
  }
  private async change(id:string,body:FriendInput,now:number,online:Online){
    const {link,action,room}=body;
    if(typeof link!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(link))return false;
    const r:Relation|undefined=this.pool?(await this.pool.query(
      'SELECT * FROM game_friends WHERE link=$1 AND (sender=$2 OR receiver=$2)',[link,id])).rows[0]:this.links.get(link);
    if(!r||![r.sender,r.receiver].includes(id))return false;
    if(action==='remove'){
      this.rooms.delete(link);
      if(this.pool)return (await this.pool.query('DELETE FROM game_friends WHERE link=$1',[link])).rowCount===1;
      return this.links.delete(link);
    }
    if(action==='accept'&&!r.accepted&&r.receiver===id){
      if(this.pool)return (await this.pool.query('UPDATE game_friends SET accepted=true WHERE link=$1 AND NOT accepted',[link])).rowCount===1;
      r.accepted=true;return true;
    }
    if(!r.accepted)return false;
    if(action==='invite'&&typeof room==='string'&&/^\d{6}$/.test(room)&&online(id,room)){
      this.rooms.set(link,{from:id,code:room,until:now+TTL});return true;
    }
    if(action!=='show'&&action!=='hide')return false;
    const key=r.sender===id?'sends':'receives';
    if(this.pool)return (await this.pool.query('UPDATE game_friends SET '+key+'=$2 WHERE link=$1',[link,action==='show'])).rowCount===1;
    r[key]=action==='show';return true;
  }
  /** 친구 수만큼 DB에 왕복하지 않고, 수락한 상대들만 한 번에 비교한다. */
  private async history(id:string,others:string[]){
    const totals=new Map(others.map(other=>[other,{games:{wins:0,draws:0,losses:0},
      lastGame:undefined as Friend['lastGame']}]));
    if(!others.length)return totals;
    if(this.pool){
      const rows=await this.pool.query(`WITH pair AS (
        SELECT b.account_id, a.played_at, a.match_id, (a.result->>'rank')::int AS mine, (b.result->>'rank')::int AS other
        FROM game_results a JOIN game_results b USING(match_id)
        WHERE a.account_id=$1 AND b.account_id=ANY($2::uuid[]) AND a.result->>'mode'='friend' AND b.result->>'mode'='friend')
        SELECT DISTINCT ON (account_id) account_id,mine,other,
          (count(*) FILTER(WHERE mine<other) OVER w)::int AS wins,
          (count(*) FILTER(WHERE mine=other) OVER w)::int AS draws,
          (count(*) FILTER(WHERE mine>other) OVER w)::int AS losses
        FROM pair WINDOW w AS (PARTITION BY account_id)
        ORDER BY account_id,played_at DESC,match_id DESC`,[id,others]);
      for(const {account_id,wins,draws,losses,mine,other} of rows.rows)
        totals.set(account_id,{games:{wins,draws,losses},lastGame:{mine,other}});
    }else{
      const latest=new Map<string,{at:number;match:string}>();
      for(const [match,m] of this.results.get(id)??[]){
        if(m.mode!=='friend')continue;
        for(const [other,h] of totals){
          const peer=this.results.get(other)?.get(match);
          if(peer?.mode!=='friend')continue;
          h.games[m.rank<peer.rank?'wins':m.rank>peer.rank?'losses':'draws']++;
          const prev=latest.get(other);
          if(!prev||m.at>prev.at||(m.at===prev.at&&match>prev.match)){
            latest.set(other,{at:m.at,match});
            h.lastGame={mine:m.rank,other:peer.rank};
          }
        }
      }
    }
    return totals;
  }
  async run(id:string,body:FriendInput,now:number,online:Online):Promise<FriendsView|null>{
    for(const [k,v] of this.codes)if(v.until<=now)this.codes.delete(k);
    for(const [k,v] of this.rooms)if(v.until<=now)this.rooms.delete(k);
    for(const [k,t] of this.seen)if(t<=now)this.seen.delete(k);
    this.seen.set(id,now+90000);
    switch(body.action){
      case 'issue':this.revoke(id); this.codes.set(randomBytes(8).toString('hex'),{id,until:now+TTL}); break;
      case 'revoke':this.revoke(id);break;
      case 'request':if(!await this.request(id,body.code))return null;break;
      case 'list':break;
      default:if(!await this.change(id,body,now,online))return null;
    }
    const rows:(Relation&{alias?:string})[]=this.pool?
      (await this.pool.query(`SELECT f.*,a.alias FROM game_friends f JOIN game_accounts a
        ON a.id=CASE WHEN f.sender=$1 THEN f.receiver ELSE f.sender END
        WHERE f.sender=$1 OR f.receiver=$1 ORDER BY f.link`,[id])).rows:
      [...this.links.values()].filter(r=>r.sender===id||r.receiver===id);
    const totals=await this.history(id,rows.filter(r=>r.accepted).map(r=>r.sender===id?r.receiver:r.sender));
    const friends=rows.map(r=>{
      const sent=r.sender===id,other=sent?r.receiver:r.sender;
      const item:Friend={link:r.link,alias:r.alias??this.accounts.alias(other)!,state:r.accepted?'friends':sent?'sent':'received'};
      if(r.accepted){
        item.sharing=sent?r.sends:r.receives;
        if(r.sends&&r.receives)item.online=this.seen.has(other)||online(other);
        const invite=this.rooms.get(r.link);
        if(invite?.from===other&&online(other,invite.code))item.room=invite.code;
        Object.assign(item,totals.get(other));
      }
      return item;
    });
    return {friends,code:[...this.codes].find(([,c])=>c.id===id)?.[0]};
  }
}
