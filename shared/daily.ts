import { START_CASH } from './rules';
import type { NewsCard, NewsResult, PredictionChoice } from './types';

export const DAY_MS = 86_400_000;
export const koreaDay = (time: number) => Math.floor((time + 9 * 3600_000) / DAY_MS);
export const weekStart = (day: number) => day - ((day + 3) % 7); // 월요일
export interface Budget { percent: number; qty: number; price: number; fee: number; cost: number }
/** 고정된 개장 호가 체결 비용(수수료 포함)을 빼고 종가로 평가한다. */
export function dailyProfit(budget: Budget, close: number) {
  return budget.qty * close - budget.cost;
}
export interface Problem { day: number; name: string; open: number; card: NewsCard; budgets: Budget[] }
export interface Solution { news: NewsResult; close: number; changeBp: number }
export interface Attempt { choice: PredictionChoice; percent: number; pnl: number; correct: boolean }
export interface CalendarDay { day:number; correct:boolean; pnl:number }
/** 매일 독립된 가상 자금으로 시작한다. 관망은 0원 손익으로 포함하고 미참여는 제외한다. */
export function challengeSummary(rows:CalendarDay[],today:number) {
  const history=rows.filter(r=>r.day<=today);
  function sum(days:CalendarDay[]) {
    const count=days.length;
    const hits=days.filter(r=>r.correct).length;
    const pnl=days.reduce((total,r)=>total+r.pnl,0);
    return {count,hits,pnl,returnBp:count?Math.round(pnl*10000/(START_CASH*count)):null};
  }
  return {
    recent:sum(history.filter(r=>r.day>=today-6)),
    week:sum(history.filter(r=>r.day>=weekStart(today))),
    all:sum(history)
  };
}
export interface Replay { problem:Problem; solution:Solution; answer:Attempt }
export interface Distribution { choices:Record<PredictionChoice,number>; budgets:Record<number,number> }
export interface DailyView extends Problem {
  loggedIn: boolean;
  result?: Solution & Attempt & { distribution:Distribution; place: number; total: number; tied: number; hits: number; streak: number };
}
export interface Progress {
  day: number; today: boolean; streak: number; weekDays: number; attempts: number; hits: number;
  bestProfit?:number|null; winRun?:number; longestRun?:number;
  confidenceCount?:number; confidenceHits?:number; confidenceSum?:number;
  predictionsToday: number; predictionsWeek: number; correct: number; friendGames: number;
}
export function rewards(p: Progress) {
  return [
    { title: '첫걸음', goal: '오늘의 투자 챌린지 1회 완료', earned: p.attempts >= 1 },
    { title: '단서 탐정', goal: '일반·랭크 예측 10회 적중', earned: p.correct >= 10 },
    { title: '같이 하는 투자자', goal: '친구 대전에서 3판 예측 참여', earned: p.friendGames >= 3 },
    { title: '꾸준한 분석가', goal: '챌린지 누적 7일 참여', earned: p.attempts >= 7 },
    { title: '기대 읽기의 달인', goal: '챌린지에서 10회 적중', earned: p.hits >= 10 },
    { title: '라이벌 수집가', goal: '친구 대전에서 10판 예측 참여', earned: p.friendGames >= 10 },
    { title: '뉴스 해독가', goal: '일반·랭크 예측 30회 적중', earned: p.correct >= 30 },
    { title: '연승 메이커', goal: '전체 순위 단독 1위 2판 연속 달성', earned: (p.longestRun??0)>=2 }
  ];
}
