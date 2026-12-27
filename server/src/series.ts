import {ended,type Series} from '../../shared/friends';
import type {GameRoom} from './room';

// 계정 식별자는 방의 내부 상태에만 남긴다. 공개 전적에는 점수만 기록한다.
export interface SeriesSeed { first:string; second:string; score:Series }
export function scoreAfter(room:GameRoom,id:string):Series|undefined{
  if(room.s.status!=='finished'||room.s.mode!=='friend'||room.s.rankedSeason||room.operated||room.humans.length!==2)return;
  const me=room.humans.find(p=>p.accountId===id);
  const other=room.humans.find(p=>p.accountId!==id);
  if(!me||!other?.accountId)return;
  const seed=room.s.seriesSeed;
  let score:Series={wins:0,losses:0,draws:0};
  if(seed&&!ended(seed.score)){
    const {first,second,score:s}=seed;
    if(first===id&&second===other.accountId)score={...s};
    if(second===id&&first===other.accountId)score={wins:s.losses,losses:s.wins,draws:s.draws};
  }
  const gap=room.value(me)-room.value(other);
  score[gap>0?'wins':gap<0?'losses':'draws']++;
  return score;
}
export function nextSeries(room:GameRoom):SeriesSeed|undefined{
  const [a,b]=room.humans;
  if(!a?.accountId||!b?.accountId)return;
  const score=scoreAfter(room,a.accountId);
  if(score&&!ended(score))return {first:a.accountId,second:b.accountId,score};
}
