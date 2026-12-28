import type { Rating, Standing } from './profile';

export const PLACEMENTS = 5;
export const DUEL_LIMIT=3;
export function division(points:number){
  const rest=points%500;
  if(points>=2500)return {name:'',left:0};
  const i=rest<167?0:rest<334?1:2;
  return {name:['III','II','I'][i],left:[167,334,500][i]-rest};
}

export const DUEL_WAIT_SECONDS = 60;
export const OPEN_MATCH_SECONDS = 45;
export const RANK_RULES = { maxPlayers: 4, rounds: 5, trade: 60, stocks: 20, level: 'pro' } as const;
const WEEK = 7 * 86400_000;
const START = Date.parse('2026-12-21T00:00:00+09:00');
export const seasonAt = (time: number) => Math.max(1, Math.floor((time - START) / (8 * WEEK)) + 1);
export const seasonWeek = (time:number) => Math.floor(Math.max(0,time-START)/WEEK)%8;
export const seasonEnd = (season: number) => START + season * 8 * WEEK;
export const initialStanding = (): Standing => ({ points: 1000, games: 0, wins: 0 });

export const TIERS = [
  ['브론즈', '주린이'], ['실버', '개미 투자자'], ['골드', '전업 투자자'], ['플래티넘', '펀드매니저'],
  ['다이아몬드', '헤지펀드 매니저'], ['마스터', '투자 거장'], ['챌린저', '시장의 지배자']
] as const;
export function tier(s: Standing, place: number | null = null) {
  if (s.games < PLACEMENTS) return { name: '배치 중', title: '새내기', index: -1 };
  const index = s.points >= 2500 && place !== null && place <= 100 ? 6 : Math.min(5, Math.floor(s.points / 500));
  return { name: TIERS[index][0], title: TIERS[index][1], index };
}

export interface Contestant extends Standing { value: number }
export function contribution(me:Contestant,other:Contestant){
  if(me.value===other.value)return 0;
  const expected=1/(1+10**((other.points-me.points)/400));
  return (me.value>other.value?1:0)-expected;
}
/** 각 상대와의 승패를 한 번씩 비교합니다. 평가액이 같으면 서로 변동 없이 처리합니다.
 * 수익률의 크기는 가산점으로 쓰지 않습니다. */
export function rate(me: Contestant, group: Contestant[], season: number): Rating {
  // 비교 가능한 승패가 없는 판은 배치와 시즌 경기 수를 늘리지 않습니다.
  if (group.every(other => other.value === me.value)) {
    return { points:me.points, games:me.games, wins:me.wins, season, delta:0, draw:true };
  }
  const soloWin = group.every(other => other === me || me.value > other.value);
  const sum=group.reduce((n,o)=>n+contribution(me,o),0);
  const change = Math.round(sum * (me.games < PLACEMENTS ? 64 : 32));
  const points = Math.max(0, me.points + change);
  return { points, games: me.games + 1, wins: me.wins + Number(soloWin), season, delta: points - me.points };
}

/** 한 주에 고를 수 있는 시즌 특집 기사 수 (판당 두 편). */
export const WEEKLY_ARTICLES=8;
