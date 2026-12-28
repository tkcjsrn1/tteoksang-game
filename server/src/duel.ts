import {randomInt} from 'node:crypto';
import {ARCS,type Outcome,type Stage} from './content';
import {quickStage,questionOptions} from './quickNews';
import {gradingNote} from './reasoning';
import {pickOutcome} from './plan';
import type {ClientMsg,DuelView,Role,PredictionChoice} from '../../shared/types';
import type {GameRoom} from './room';

type Action=Extract<ClientMsg,{t:'duel'}>;
type Seat={room:GameRoom|null;role:Role;token:string|null;account?:{id:string}};
interface State {
  sharing:Set<string>;
  ready:Set<string>;
  question?:{stage:Stage;outcome:Outcome;endsAt:number;picks:Map<string,PredictionChoice>;done:boolean};
  pending:Map<string,symbol>;
}

// 둘의 동의는 이 서버의 이 판에서만 유효하다. 저장 데이터와 공개 방 정보에는 넣지 않는다.
function pair(c:Seat){
  const {room,account,role,token}=c;
  if(!room||!account||role!=='player'||!token||room.s.status!=='finished'||
    room.s.mode!=='friend'||room.operated||room.s.rankedSeason||room.humans.length!==2||
    room.player(token)?.accountId!==account.id)return;
  const peer=room.humans.find(p=>p.accountId!==account.id);
  if(!peer?.accountId)return;
  return {room,id:account.id,other:peer.accountId,peer};
}

export class Duels {
  private states=new WeakMap<GameRoom,State>();
  constructor(private accepted:(a:string,b:string)=>Promise<boolean>,private now:()=>number){}
  clear(room:GameRoom,id:string,other?:string){
    if(!this.states.has(room))return false;
    const ids=room.humans.map(p=>p.accountId);
    return ids.includes(id)&&(!other||ids.includes(other))&&this.states.delete(room);
  }
  async act(c:Seat,m:Action){
    const players=pair(c);
    if(!players)return false;
    const {room,id,other}=players;
    const existing=this.states.get(room);
    if(m.action==='answer'){
      const q=existing?.question;
      if(!q||q.done||this.now()>=q.endsAt||q.picks.has(id)||
        !questionOptions(q.stage).options.includes(m.choice))return false;
      q.picks.set(id,m.choice);
      return true;
    }
    if((m.action!=='share'&&m.action!=='extra')||typeof m.enabled!=='boolean')return false;
    if(m.action==='extra'&&(existing?.question||room.s.nextRoomCode||
      room.value(room.humans[0])!==room.value(room.humans[1])))return false;
    const s:State=existing??{sharing:new Set(),ready:new Set(),pending:new Map()};
    const consent=m.action==='share'?s.sharing:s.ready;
    this.states.set(room,s);
    const key=m.action+id;
    if(!m.enabled){
      s.pending.delete(key);
      return consent.delete(id);
    }
    if(consent.has(id)||s.pending.has(key))return false;
    // 관계 확인을 기다리는 동안 철회, 친구 해제, 방 이동이 일어날 수 있다.
    const check=Symbol();
    s.pending.set(key,check);
    const ok=await this.accepted(id,other).catch(()=>false);
    if(s.pending.get(key)!==check||this.states.get(room)!==s)return false;
    s.pending.delete(key);
    if(!ok||c.room!==room||pair(c)?.id!==id)return false;
    if(m.action==='extra'&&room.s.nextRoomCode)return false;
    consent.add(id);
    if(m.action==='extra'&&s.ready.size===2){
      const fresh=ARCS.filter(a=>a.id!=='dividend'&&!room.s.plan.arcIds.includes(a.id));
      const stage=quickStage(fresh[randomInt(fresh.length)].stages[0]);
      const outcome=pickOutcome(stage,()=>randomInt(1_000_000)/1_000_000);
      s.question={stage,outcome,endsAt:this.now()+15_000,picks:new Map(),done:false};
    }
    return true;
  }
  expire(room:GameRoom,now:number){
    const q=this.states.get(room)?.question;
    if(!q||q.done||now<q.endsAt)return false;
    q.done=true;
    return true;
  }
  running(room:GameRoom){
    const q=this.states.get(room)?.question;
    return !!q&&!q.done;
  }
  view(c:Seat):DuelView|undefined{
    if(!c.room||!this.states.has(c.room))return;
    const players=pair(c);
    if(!players)return;
    const {room,id,other,peer}=players;
    const s=this.states.get(room)!;
    const sharing=s.sharing.has(id),requested=s.sharing.has(other);
    const view:DuelView={sharing,requested};
    if(sharing&&requested){
      view.other=Object.entries(peer.predictions??{}).flatMap(([round,p])=>
        p.correct==null?[]:[{round:Number(round),choice:p.choice,confidence:p.confidence,correct:p.correct}]);
    }
    const q=s.question;
    if(q){
      const {headline,facts,expectation,clue}=q.stage;
      view.question={...questionOptions(q.stage),headline,facts,expectation,clue,endsAt:q.endsAt,choice:q.picks.get(id)};
      if(q.done)view.question.result={verdict:q.outcome.verdict,actual:q.outcome.actual,other:q.picks.get(other),gradingNote:gradingNote(q.stage)};
    }else if(!room.s.nextRoomCode){
      view.ready=s.ready.has(id);
      view.invited=s.ready.has(other);
    }
    return view;
  }
}
