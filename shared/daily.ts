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
export interface Replay { problem:Problem; solution:Solution; answer:Attempt }
export interface Distribution { choices:Record<PredictionChoice,number>; budgets:Record<number,number> }
export interface DailyView extends Problem {
  loggedIn: boolean;
  result?: Solution & Attempt & { distribution:Distribution; place: number; total: number; tied: number; hits: number; streak: number };
}
export interface Progress {
  day: number; today: boolean; streak: number; weekDays: number; attempts: number; hits: number;
  predictionsToday: number; predictionsWeek: number; correct: number; friendGames: number;
}
export function rewards(p: Progress) {
  return [
    { title: '첫걸음', goal: '오늘의 투자 챌린지 1회 완료', earned: p.attempts >= 1 },
    { title: '단서 탐정', goal: '일반·랭크 예측 10회 적중', earned: p.correct >= 10 },
    { title: '같이 하는 투자자', goal: '친구 대전에서 3판 예측 참여', earned: p.friendGames >= 3 },
    { title: '꾸준한 분석가', goal: '챌린지 누적 7일 참여', earned: p.attempts >= 7 },
    { title: '기대 읽기의 달인', goal: '챌린지에서 10회 적중', earned: p.hits >= 10 }
  ];
}
