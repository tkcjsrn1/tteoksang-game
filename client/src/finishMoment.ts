import type {RoomView} from '../../shared/types';

/** 순위와 수익은 별개입니다. 전원 동률과 랭크 제외에는 승리 연출을 붙이지 않습니다. */
export function finishMoment(v:Pick<RoomView,'report'|'leaderboard'|'ranked'|'rating'|'startCash'|'lastResult'>){
  const r=v.report;
  if(!r || (v.ranked&&(!v.rating||v.rating.draw)))return;
  const first=v.leaderboard.filter(row=>row.rank===1).length;
  const won=r.rank===1 && first===1 && v.leaderboard.length>1;
  const prev=v.lastResult && v.lastResult.round>1 ? v.lastResult.rankBefore : r.rank;
  if(first===v.leaderboard.length&&v.leaderboard.length>1&&r.value<=v.startCash)return;
  const rise=prev>r.rank;
  const profit=r.value-v.startCash;
  const milestone=[10,5,1].find(n=>profit*100>=v.startCash*n);
  const headline=won ? (rise?'마지막 라운드 역전 우승':'단독 1위')
    : r.rank===1&&first<v.leaderboard.length ? '공동 1위'
    : rise ? '마지막 라운드 순위 상승' : '';
  const facts=[rise ? prev+'위 → '+r.rank+'위' : '',
    milestone ? '누적 수익률 +'+milestone+'% 달성' : profit>0?'수익으로 마감':profit<0?'손실로 마감':''].filter(Boolean);
  if(!headline&&profit<=0)return;
  return {won,headline,detail:facts.join(' · ')};
}
