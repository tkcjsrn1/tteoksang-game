import type {SeriesSeed} from './series';
import {randomBytes,randomUUID} from 'node:crypto';
import type {Pool} from 'pg';
import {challengeName,type Friend,type FriendsView} from '../../shared/friends';
import type {Character,MatchRecord,Style} from '../../shared/profile';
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
export interface FriendScope { seats:Map<string,string>; match?:string }
type Online=(id:string,room?:string)=>boolean;
export interface FriendInput { action?:unknown; code?:unknown; link?:unknown; room?:unknown }
const TTL=600000;

// 만료되는 초대와 접속 신호는 서버 재시작 시 폐기합니다. 관계만 DB에 남깁니다.
export class Friends {
  private codes=new Map<string,{id:string;until:number}>();
  private links=new Map<string,Relation>();
  private seen=new Map<string,number>();
  private cooldown=new Map<string,{from:string;until:number}>();
  quickRoom?:(code:string)=>boolean;
  private rooms=new Map<string,{from:string;to:string;code:string;until:number;seed?:SeriesSeed;label?:Friend['invitation']}>();
  invitedSeries(code:string,ids:(string|undefined)[],now:number){
    if(ids.length!==2)return;
    for(const inv of this.rooms.values()){
      if(inv.code===code&&inv.until>now&&ids.includes(inv.from)&&ids.includes(inv.to))return inv.seed;
    }
  }
  closeInvites(room:string,from?:string){
    for(const [link,invite] of this.rooms){
      if(invite.code!==room||(from&&invite.from!==from))continue;
      this.rooms.delete(link);
      this.changed(invite.to);
    }
  }
  constructor(private accounts:Accounts,private results:Map<string,Map<string,MatchRecord>>,private pool?:Pool,private styles?:Map<string,Style>){}
  // 변경 사실만 해당 계정에 알린다. 실제 정보는 다시 인증한 뒤 조회한다.
  private listeners=new Map<string,Set<()=>void>>();
  subscribe(id:string,signal:()=>void){
    const set=this.listeners.get(id)??new Set<()=>void>();
    set.add(signal);
    this.listeners.set(id,set);
    return ()=>{set.delete(signal);if(!set.size)this.listeners.delete(id)};
  }
  private changed(id:string){
    for(const signal of this.listeners.get(id)??[])signal();
  }
  private revoke(id:string){
    for(const [key,c] of this.codes)if(c.id===id)this.codes.delete(key);
  }
  onUnlink?:(id:string,other?:string)=>void;
  async accepted(id:string,other:string){
    if(id===other)return false;
    if(this.pool)return (await this.pool.query(
      'SELECT 1 FROM game_friends WHERE accepted AND ((sender=$1 AND receiver=$2) OR (sender=$2 AND receiver=$1))',
      [id,other])).rowCount===1;
    return [...this.links.values()].some(r=>r.accepted&&
      ((r.sender===id&&r.receiver===other)||(r.receiver===id&&r.sender===other)));
  }
  forget(id:string){
    this.onUnlink?.(id);
    this.revoke(id);this.seen.delete(id);
    for(const [k,c] of this.cooldown)if(c.from===id)this.cooldown.delete(k);
    for(const [k,r] of this.links)if([r.sender,r.receiver].includes(id))this.links.delete(k);
    for(const [k,r] of this.rooms)if(r.from===id||r.to===id){this.rooms.delete(k);this.changed(r.to);}
  }
  private async request(id:string,code:unknown){
    if(typeof code!=='string')return false;
    const target=this.codes.get(code)?.id;
    if(!target||target===id)return false;
    this.codes.delete(code);
    const link=randomUUID();
    if(this.pool){
      const inserted=await this.pool.query(`INSERT INTO game_friends(link,sender,receiver)
      SELECT $1,$2,id FROM game_accounts WHERE id=$3 ON CONFLICT DO NOTHING`,[link,id,target]);
      if(!inserted.rowCount)return false;
      this.changed(target);
      return true;
    }
    if(!this.accounts.alias(target))return false;
    for(const r of this.links.values())if([r.sender,r.receiver].includes(target)&&[r.sender,r.receiver].includes(id))return false;
    this.links.set(link,{link,sender:id,receiver:target,accepted:false,sends:false,receives:false});
    this.changed(target);
    return true;
  }
  private async change(id:string,body:FriendInput,now:number,online:Online){
    const {link,action,room}=body;
    if(typeof link!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(link))return false;
    const r:Relation|undefined=this.pool?(await this.pool.query(
      'SELECT * FROM game_friends WHERE link=$1 AND (sender=$2 OR receiver=$2)',[link,id])).rows[0]:this.links.get(link);
    if(!r||![r.sender,r.receiver].includes(id))return false;
    const other=r.sender===id?r.receiver:r.sender;
    if(action==='decline'){
      const invite=this.rooms.get(link);
      if(!invite||invite.from!==other||invite.code!==room)return false;
      this.rooms.delete(link);
      this.cooldown.set(link,{from:other,until:now+10_000});
      this.changed(other);
      return true;
    }
    if(action==='remove'){
      this.cooldown.delete(link);
      this.rooms.delete(link);
      const removed=this.pool?(await this.pool.query('DELETE FROM game_friends WHERE link=$1',[link])).rowCount===1:this.links.delete(link);
      if(removed){this.onUnlink?.(id,other);this.changed(other);}
      return removed;
    }
    if(action==='accept'&&!r.accepted&&r.receiver===id){
      if(this.pool&&!(await this.pool.query('UPDATE game_friends SET accepted=true WHERE link=$1 AND NOT accepted',[link])).rowCount)return false;
      r.accepted=true;this.changed(other);return true;
    }
    if(!r.accepted)return false;
    if(action==='invite'&&typeof room==='string'&&/^\d{6}$/.test(room)&&online(id,room)){
      if(this.cooldown.get(link)?.from===id)return false;
      const current=this.rooms.get(link);
      if(current?.from===id&&current.code===room)return true;
      this.rooms.set(link,{from:id,to:other,code:room,until:now+TTL});return true;
    }
    if(action!=='show'&&action!=='hide')return false;
    const key=r.sender===id?'sends':'receives';
    if(this.pool)return (await this.pool.query('UPDATE game_friends SET '+key+'=$2 WHERE link=$1',[link,action==='show'])).rowCount===1;
    r[key]=action==='show';return true;
  }
  /** 친구 수만큼 DB에 왕복하지 않고, 수락한 상대들만 한 번에 비교한다. */
  private async history(id:string,others:string[],current?:string){
    type Summary={games:NonNullable<Friend['games']>;lastGame?:Friend['lastGame'];revenge?:boolean};
    const totals=new Map<string,Summary>(others.map(other=>[other,{games:{wins:0,draws:0,losses:0}}]));
    if(!others.length)return totals;
    const latest=(h:Summary,match:string,a:MatchRecord,b:MatchRecord,priorLoss:boolean)=>{
      h.lastGame={mine:a.rank,other:b.rank};
      if(a.series)h.lastGame.series=a.series;
      if(a.tied)h.lastGame.mineTied=true;
      if(b.tied)h.lastGame.otherTied=true;
      if(a.profitWon!==undefined&&b.profitWon!==undefined)h.lastGame.gap=a.profitWon-b.profitWon;
      if(current===match&&a.twoFriends&&a.rank<b.rank&&priorLoss)h.revenge=true;
    };
    if(this.pool){
      const rows=await this.pool.query(`WITH pair AS (
        SELECT b.account_id, a.played_at, a.match_id, a.result AS mine,b.result AS other,
          (a.result->>'rank')::int AS x,(b.result->>'rank')::int AS y
        FROM game_results a JOIN game_results b USING(match_id)
        WHERE a.account_id=$1 AND b.account_id=ANY($2::uuid[]) AND a.result->>'mode'='friend' AND b.result->>'mode'='friend')
        SELECT DISTINCT ON (account_id) account_id,match_id,mine,other,
          lead(x>y AND mine->>'twoFriends'='true') OVER (PARTITION BY account_id ORDER BY played_at DESC,match_id DESC) AS prior_loss,
          (count(*) FILTER(WHERE x<y) OVER w)::int AS wins,
          (count(*) FILTER(WHERE x=y) OVER w)::int AS draws,
          (count(*) FILTER(WHERE x>y) OVER w)::int AS losses
        FROM pair WINDOW w AS (PARTITION BY account_id)
        ORDER BY account_id,played_at DESC,match_id DESC`,[id,others]);
      for(const r of rows.rows){
        const h=totals.get(r.account_id)!;
        h.games={wins:r.wins,draws:r.draws,losses:r.losses};
        latest(h,r.match_id,r.mine,r.other,r.prior_loss);
      }
    }else{
      const list=[...(this.results.get(id)??[])].filter(([,m])=>m.mode==='friend')
        .sort(([ka,a],[kb,b])=>a.at-b.at||ka.localeCompare(kb));
      for(const [other,h] of totals){
        let priorLoss=false;
        for(const [match,m] of list){
          const peer=this.results.get(other)?.get(match);
          if(peer?.mode!=='friend')continue;
          h.games[m.rank<peer.rank?'wins':m.rank>peer.rank?'losses':'draws']++;
          delete h.revenge;
          latest(h,match,m,peer,priorLoss);
          priorLoss=!!m.twoFriends&&m.rank>peer.rank;
        }
      }
    }
    return totals;
  }
  async run(id:string,body:FriendInput,now:number,online:Online,scope?:FriendScope):Promise<FriendsView|null>{
    for(const [k,v] of this.cooldown)if(v.until<=now)this.cooldown.delete(k);
    for(const [k,v] of this.codes)if(v.until<=now)this.codes.delete(k);
    for(const [k,v] of this.rooms)if(v.until<=now)this.rooms.delete(k);
    for(const [k,t] of this.seen)if(t<=now)this.seen.delete(k);
    if(body.action!=='inbox'&&!scope)this.seen.set(id,now+90000);
    switch(body.action){
      case 'issue':this.revoke(id); this.codes.set(randomBytes(8).toString('hex'),{id,until:now+TTL}); break;
      case 'revoke':this.revoke(id);break;
      case 'request':if(!await this.request(id,body.code))return null;break;
      case 'inbox':case 'list':break;
      default:if(!await this.change(id,body,now,online))return null;
    }
    const rows:(Relation&{alias?:string;character?:Character;mine?:Character})[]=this.pool?
      (await this.pool.query(`SELECT f.*,a.alias,a.appearance->>'character' AS character,
        (SELECT appearance->>'character' FROM game_accounts WHERE id=$1) AS mine FROM game_friends f JOIN game_accounts a
        ON a.id=CASE WHEN f.sender=$1 THEN f.receiver ELSE f.sender END
        WHERE f.sender=$1 OR f.receiver=$1 ORDER BY f.link`,[id])).rows:
      [...this.links.values()].filter(r=>r.sender===id||r.receiver===id);
    const peers=rows.filter(r=>r.accepted).map(r=>r.sender===id?r.receiver:r.sender);
    const totals=await this.history(id,body.action==='inbox'?[]:scope?peers.filter(k=>scope.seats.has(k)):peers,scope?.match);
    const friends=rows.map(r=>{
      const sent=r.sender===id,other=sent?r.receiver:r.sender;
      const item:Friend={link:r.link,alias:r.alias??this.accounts.alias(other)!,state:r.accepted?'friends':sent?'sent':'received'};
      if(r.accepted){
        const character=r.character??this.styles?.get(other)?.character;
        if(character)item.character=character;
        if(scope?.seats.has(other)){
          item.playerId=scope.seats.get(other);
          const mine=r.mine??this.styles?.get(id)?.character;
          if(mine)item.ownCharacter=mine;
        }
        item.sharing=sent?r.sends:r.receives;
        if(r.sends&&r.receives)item.online=this.seen.has(other)||online(other);
        const invite=this.rooms.get(r.link);
        if(invite?.from===id&&body.action==='invite'&&body.link===r.link&&invite.code===body.room&&!invite.label){
          const last=totals.get(other)?.lastGame;
          if(last?.series)invite.seed={first:id,second:other,score:last.series};
          // 1승 1패와 복수전은 보낸 사람 기준이다. 전적 조회가 끝난 뒤 한 번만 알린다.
          invite.label=this.quickRoom?.(invite.code)?challengeName(last):'대전';
          this.changed(other);
        }
        if(invite?.from===other&&invite.label&&online(other,invite.code)){
          item.room=invite.code;
          item.invitation=invite.label;
          if(invite.label==='승부 결정전')item.invitationDraws=invite.seed?.score.draws;
        }
        if(invite?.from===id&&online(id,invite.code))item.inviting=invite.code;
        const cooldown=this.cooldown.get(r.link);
        if(cooldown?.from===id)item.retryIn=cooldown.until-now;
        Object.assign(item,totals.get(other));
      }
      return item;
    });
    if(scope)return {friends:friends.filter(f=>f.playerId)};
    if(body.action==='inbox')return {friends:friends.filter(f=>f.state==='received'||f.room)};
    return {friends,code:[...this.codes].find(([,c])=>c.id===id)?.[0]};
  }
}
