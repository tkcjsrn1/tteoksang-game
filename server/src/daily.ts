import type { Pool } from 'pg';
import { dailyProfit, type Attempt, type Budget, type DailyView, type Problem, type Solution } from '../../shared/daily';
import { checkOrder, maxBuyQty, START_CASH, stockOf } from '../../shared/rules';
import { GameRoom } from './room';

export const DAILY_SCHEMA = `
CREATE TABLE IF NOT EXISTS daily_questions(day INT PRIMARY KEY, data JSONB NOT NULL);
CREATE TABLE IF NOT EXISTS daily_attempts(
  account_id UUID NOT NULL REFERENCES game_accounts(id) ON DELETE CASCADE,
  day INT NOT NULL REFERENCES daily_questions(day), answer JSONB NOT NULL,
  PRIMARY KEY(account_id,day));
CREATE INDEX IF NOT EXISTS daily_board ON daily_attempts(day);
`;

interface Puzzle { problem: Problem; solution: Solution }

/** 한 라운드 엔진으로 개장 순간의 호가와 마감 결과를 한 번만 확정합니다.
 * 날짜별 스냅샷을 저장하므로 같은 날 배포하거나 재시작해도 문제가 바뀌지 않습니다. */
export function makePuzzle(day: number, seed?: number): Puzzle {
  const room = GameRoom.create({mode:'solo',settings:{tutorial:true},seed,now:0,code:'daily'});
  const {token} = room.join(null,0);
  room.start(0);
  room.tick(room.s.phaseEndsAt!);
  const card = room.view(token,'player',room.s.updatedAt).news[0].cards[0].card;
  const code = card.targets[0], open = room.markPrice(code), book = room.book(code);
  const budgets = [0,25,50,100].map((percent):Budget => {
    const wallet = { cash: START_CASH * percent / 100, orders:{}, holdings:{} };
    const qty = maxBuyQty(wallet,code,open,{book});
    if (!qty) return {percent,qty,price:0,fee:0,cost:0};
    const quote = checkOrder(wallet,code,'buy',qty,open,{book});
    if (!quote.ok) throw new Error('챌린지 매수 금액 오류');
    return {percent,qty,price:quote.price,fee:quote.fee,cost:quote.reserve};
  });
  const end = room.s.phaseEndsAt!;
  room.tick(end);
  room.beginRecap(end);
  const news = room.view(token,'player',end).news[0].cards[0].result!;
  const close = room.s.prices[code];
  return {problem:{day,name:stockOf(code).name,open,card,budgets},
    solution:{news,close,changeBp:room.s.history[code][0].changeBp}};
}

export class Daily {
  private cache = new Map<number,Puzzle>();
  private attempts = new Map<string, Map<number,Attempt>>();
  constructor(private pool?: Pool) {}
  forget(id:string) { this.attempts.delete(id); }

  private async puzzle(day:number): Promise<Puzzle> {
    const cached = this.cache.get(day);
    if (cached) return cached;
    let data: Puzzle;
    if (!this.pool) data = makePuzzle(day);
    else {
      const read = async () => (await this.pool!.query('SELECT data FROM daily_questions WHERE day=$1',[day])).rows[0]?.data;
      data = await read();
      if (!data) {
        await this.pool.query('INSERT INTO daily_questions(day,data) VALUES ($1,$2) ON CONFLICT DO NOTHING',[day,makePuzzle(day)]);
        data = await read();
      }
    }
    if (this.cache.size >= 2) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(day,data);
    return data;
  }

  async view(id:string | null, day:number, input?:{choice?:unknown;percent?:unknown}): Promise<DailyView | null> {
    const {problem,solution} = await this.puzzle(day);
    const view: DailyView = {...problem, loggedIn: !!id};
    if (!id) return input ? null : view;
    const mine = this.attempts.get(id) ?? new Map<number,Attempt>();
    if (input) {
      const {choice,percent} = input;
      const budget = problem.budgets.find(b=>b.percent === percent);
      if (!budget || (choice !== 'up' && choice !== 'meet' && choice !== 'down')) return null;
      const attempt: Attempt = { choice, percent:budget.percent, correct:choice === solution.news.verdict,
        pnl: dailyProfit(budget,solution.close) };
      if (this.pool) await this.pool.query(
        'INSERT INTO daily_attempts(account_id,day,answer) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',[id,day,attempt]);
      else if (!mine.has(day)) {
        mine.set(day,attempt);
        this.attempts.set(id,mine);
      }
    }
    const answer: Attempt | undefined = this.pool
      ? (await this.pool.query('SELECT answer FROM daily_attempts WHERE account_id=$1 AND day=$2',[id,day])).rows[0]?.answer
      : mine.get(day);
    if (!answer) return view;
    let scores: {place:number; total:number; tied:number; hits:number};
    if (this.pool) {
      scores = (await this.pool.query(`SELECT count(*)::int AS total,
        (1+count(*) FILTER (WHERE (answer->>'pnl')::int > $2))::int AS place,
        (count(*) FILTER (WHERE (answer->>'pnl')::int = $2))::int AS tied,
        (count(*) FILTER (WHERE (answer->>'correct')::boolean))::int AS hits
        FROM daily_attempts WHERE day=$1`, [day,answer.pnl])).rows[0];
    } else {
      const rows = [...this.attempts.values()].flatMap(a => a.get(day) ?? []);
      scores = {place:1+rows.filter(a=>a.pnl>answer.pnl).length,total:rows.length,
        tied:rows.filter(a=>a.pnl===answer.pnl).length,hits:rows.filter(a=>a.correct).length};
    }
    const {streak} = await this.stats(id, day, day);
    return {...view,result:{...solution,...answer,...scores,streak}};
  }

  async stats(id:string,day:number,monday:number) {
    // 오늘 참여 전까지는 어제 끝난 연속 기록이 유효하다. 날짜에 빈틈이 생긴 뒤에는 순번과 차이가 계속 벌어진다.
    if (this.pool) return (await this.pool.query(`SELECT count(*)::int AS attempts,
      (count(*) FILTER (WHERE latest >= $2-1 AND latest-day=position-1))::int AS streak,
      (count(*) FILTER (WHERE (answer->>'correct')::boolean))::int AS hits,
      (count(*) FILTER (WHERE day >= $3))::int AS "weekDays", count(*) FILTER (WHERE day=$2)>0 AS today
      FROM (SELECT day,answer,max(day) OVER () AS latest,row_number() OVER (ORDER BY day DESC) AS position
        FROM daily_attempts WHERE account_id=$1 AND day <= $2) AS played`,[id,day,monday])).rows[0];
    const rows = [...(this.attempts.get(id) ?? [])].filter(([date])=>date<=day);
    const dates = this.attempts.get(id);
    const last = dates?.has(day) ? day : day-1;
    let streak = 0;
    while (dates?.has(last-streak)) streak++;
    return {streak,attempts:rows.length,hits:rows.filter(([,a])=>a.correct).length,
      weekDays:rows.filter(([d])=>d>=monday).length,today:rows.some(([d])=>d===day)};
  }
}
