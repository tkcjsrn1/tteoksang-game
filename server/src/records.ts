import type { Pool } from 'pg';
import { Friends, FRIEND_SCHEMA } from './friends';
import { Daily, DAILY_SCHEMA } from './daily';
import { DAY_MS, koreaDay, weekStart, rewards, type Progress } from '../../shared/daily';
import { AVATARS, CHARACTERS, type Style, type BoardRow, type MatchRecord, type Profile, type Standing } from '../../shared/profile';
import { DUEL_LIMIT, initialStanding, PLACEMENTS, seasonAt } from '../../shared/ranking';
import type { Accounts, Identity } from './accounts';

export const RECORD_SCHEMA = FRIEND_SCHEMA + DAILY_SCHEMA + `
ALTER TABLE game_accounts ADD COLUMN IF NOT EXISTS career INT NOT NULL DEFAULT 0;
ALTER TABLE game_accounts ADD COLUMN IF NOT EXISTS appearance JSONB;
CREATE TABLE IF NOT EXISTS game_results (
  account_id UUID NOT NULL REFERENCES game_accounts(id) ON DELETE CASCADE,
  match_id UUID NOT NULL, played_at BIGINT NOT NULL, result JSONB NOT NULL,
  PRIMARY KEY(account_id,match_id));
CREATE INDEX IF NOT EXISTS results_match ON game_results(match_id);
CREATE INDEX IF NOT EXISTS results_recent ON game_results(account_id,played_at DESC);
CREATE TABLE IF NOT EXISTS game_standings (
  account_id UUID NOT NULL REFERENCES game_accounts(id) ON DELETE CASCADE,
  season INT NOT NULL, points INT NOT NULL, games INT NOT NULL, wins INT NOT NULL,
  PRIMARY KEY(account_id,season));
CREATE INDEX IF NOT EXISTS standings_top ON game_standings(season,points DESC,account_id);
`;
export interface Entry { id: string; result: MatchRecord }
const top = (a: BoardRow, b: BoardRow) => a.place - b.place;
const fields = (row: Standing) => ({ points: row.points, games: row.games, wins: row.wins });

export class Records {
  private careers=new Map<string,number>();
  private styles=new Map<string,Style>();
  private matches = new Map<string, Map<string, MatchRecord>>();
  private standings = new Map<string, Map<number, Standing>>();
  readonly daily: Daily;
  readonly friends:Friends;
  constructor(private accounts: Accounts, private pool?: Pool) { this.daily = new Daily(pool); this.friends=new Friends(accounts,this.matches,pool,this.styles); }

  forget(id: string) { this.friends.forget(id); this.careers.delete(id); this.styles.delete(id); this.daily.forget(id); this.matches.delete(id); this.standings.delete(id); }

  /** 모든 참가자의 기록과 점수를 한 번에 반영합니다. 저장 응답이 사라져도 경기별로 한 번만 반영합니다. */
  async save(match: string, entries: Entry[]) {
    if (!this.pool) {
      for (const { id, result } of entries) {
        if (!this.accounts.alias(id)) continue;
        const list = this.matches.get(id) ?? new Map();
        if (list.has(match)) continue;
        list.set(match, result);
        this.matches.set(id, list);
        if (result.rating && !result.rating.draw) {
          const stats = this.standings.get(id) ?? new Map();
          stats.set(result.rating.season, fields(result.rating));
          this.standings.set(id, stats);
        }
      }
      return;
    }
    const c = await this.pool.connect();
    try {
      await c.query('BEGIN');
      for (const { id, result } of entries) {
        const inserted = await c.query(`INSERT INTO game_results (account_id,match_id,played_at,result)
          SELECT id,$2,$3,$4 FROM game_accounts WHERE id=$1 ON CONFLICT DO NOTHING`, [id, match, result.at, result]);
        const r = result.rating;
        if (inserted.rowCount && r && !r.draw) {
          await c.query(`INSERT INTO game_standings(account_id,season,points,games,wins) VALUES ($1,$2,$3,$4,$5)
            ON CONFLICT (account_id,season) DO UPDATE SET points=EXCLUDED.points,games=EXCLUDED.games,wins=EXCLUDED.wins
            WHERE game_standings.games < EXCLUDED.games`, [id, r.season, r.points, r.games, r.wins]);
        }
      }
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }

  async duelLimits(id:string,now:number):Promise<Set<string>>{
    const start=koreaDay(now)*DAY_MS-9*3600000;
    if(this.pool){
      const rows=await this.pool.query(`SELECT b.account_id FROM game_results a JOIN game_results b USING(match_id)
        WHERE a.account_id=$1 AND b.account_id<>$1 AND a.played_at >= $2 AND a.played_at < $3
        AND a.result->>'duel'='true' GROUP BY b.account_id HAVING count(*) >= $4`,[id,start,start+DAY_MS,DUEL_LIMIT]);
      return new Set(rows.rows.map(r=>r.account_id));
    }
    const mine=[...(this.matches.get(id)??[])].filter(([,m])=>m.duel&&m.at>=start&&m.at<start+DAY_MS);
    return new Set([...this.matches].flatMap(([other,list])=>other!==id&&mine.filter(([key])=>list.has(key)).length>=DUEL_LIMIT?[other]:[]));
  }

  async standing(id: string, season: number): Promise<Standing> {
    if (!this.pool) return this.standings.get(id)?.get(season) ?? initialStanding();
    const result = await this.pool.query('SELECT points,games,wins FROM game_standings WHERE account_id=$1 AND season=$2', [id, season]);
    return result.rows[0] ?? initialStanding();
  }

  /** 상위 10명과 나만 조회합니다. 동점은 공동 순위이며 목록의 표시 순서만 ID로 고정합니다. */
  private async board(id: string, season: number) {
    let rows: (BoardRow & { me: boolean })[];
    if (this.pool) {
      rows = (await this.pool.query(`SELECT * FROM (
        SELECT a.alias, s.points, s.games, s.wins, a.id=$1 AS me,
          (rank() OVER (ORDER BY s.points DESC))::int AS place,
          row_number() OVER (ORDER BY s.points DESC, a.id) AS pos
        FROM game_standings s JOIN game_accounts a ON s.account_id=a.id
        WHERE s.season=$2 AND s.games >= $3
      ) b WHERE b.me OR b.pos<=10 ORDER BY b.pos`, [id, season, PLACEMENTS])).rows;
    } else {
      const players = [...this.standings].flatMap(([key, seasons]) => {
        const stat = seasons.get(season);
        return stat && stat.games >= PLACEMENTS ? [{ key, ...stat }] : [];
      }).sort((a, b) => b.points - a.points || a.key.localeCompare(b.key));
      let place = 0;
      rows = players.map(({key, ...stat}, i) => {
        if (i === 0 || players[i - 1].points !== stat.points) place = i + 1;
        return { ...stat, alias: this.accounts.alias(key)!, place, me: key === id };
      });
    }
    const me = rows.find(r => r.me);
    return {
      me: me ? { ...fields(me), alias: me.alias, place: me.place } : null,
      best: rows.slice(0,10).sort(top).map(r => ({ ...fields(r), alias: r.alias, place: r.place }))
    };
  }

  /** 미션과 업적은 최근 20판 표시 제한과 무관하게 서버에 저장된 결과로 계산합니다. */
  private async progress(id:string, now:number): Promise<Progress> {
    const day = koreaDay(now), monday = weekStart(day);
    const daily = await this.daily.stats(id,day,monday);
    const start = (d:number) => d * DAY_MS - 9 * 3600_000;
    if (this.pool) {
      // 최신순으로 단독 1위가 아닌 판을 만날 때마다 묶음을 나눈다. 0번 묶음이 현재 연승이다.
      const result = await this.pool.query(`WITH played AS (
        SELECT played_at,match_id,result,coalesce(result->>'rank'='1' AND result->>'tied'='false',false) AS won
        FROM game_results WHERE account_id=$1 AND played_at < $4 AND NOT (result ? 'excluded')
      ), grouped AS (
        SELECT *, count(*) FILTER (WHERE NOT won) OVER(ORDER BY played_at DESC,match_id DESC) AS grp FROM played
      ), runs AS (
        SELECT *, count(*) FILTER (WHERE won) OVER(PARTITION BY grp) AS length FROM grouped
      ) SELECT
        max((result->>'profitWon')::int) AS "bestProfit",
        coalesce(max(length) FILTER(WHERE grp=0),0)::int AS "winRun",
        coalesce(max(length),0)::int AS "longestRun",
        coalesce(sum((result->'confidence'->>'count')::int),0)::int AS "confidenceCount",
        coalesce(sum((result->'confidence'->>'sum')::int),0)::int AS "confidenceSum",
        coalesce(sum((result->'confidence'->>'hits')::int),0)::int AS "confidenceHits",
        coalesce(sum((result->>'answers')::int) FILTER (WHERE played_at >= $2),0)::int AS "predictionsToday",
        coalesce(sum((result->>'answers')::int) FILTER (WHERE played_at >= $3),0)::int AS "predictionsWeek",
        coalesce(sum((result->>'correct')::int),0)::int AS correct,
        (count(*) FILTER (WHERE result->>'mode'='friend' AND (result->>'answers')::int>0))::int AS "friendGames"
        FROM runs`,
        [id,start(day),start(monday),start(day+1)]);
      return { day,...daily,...result.rows[0] };
    }
    const stats = {day,...daily,predictionsToday:0,predictionsWeek:0,correct:0,friendGames:0,
      bestProfit:null as number|null, winRun:0, longestRun:0,confidenceCount:0,confidenceSum:0,confidenceHits:0};
    const ordered=[...(this.matches.get(id)??[])].sort(([ka,a],[kb,b])=>a.at-b.at||ka.localeCompare(kb));
    for (const [,r] of ordered) {
      if (r.excluded || r.at >= start(day+1)) continue;
      if(r.profitWon!=null)stats.bestProfit=Math.max(stats.bestProfit??r.profitWon,r.profitWon);
      stats.winRun=r.rank===1&&r.tied===false?stats.winRun+1:0;
      stats.longestRun=Math.max(stats.longestRun,stats.winRun);
      if(r.confidence){
        stats.confidenceCount+=r.confidence.count;
        stats.confidenceHits+=r.confidence.hits;
        stats.confidenceSum+=r.confidence.sum;
      }
      if (r.at >= start(day)) stats.predictionsToday += r.answers;
      if (r.at >= start(monday)) stats.predictionsWeek += r.answers;
      stats.correct += r.correct;
      if (r.mode === 'friend' && r.answers > 0) stats.friendGames++;
    }
    return stats;
  }

  private async seasonHistory(id:string, current:number) {
    if (this.pool) return (await this.pool.query(
      'SELECT season,points,games,wins FROM game_standings WHERE account_id=$1 AND season<$2 ORDER BY season DESC LIMIT 12',
      [id,current])).rows;
    return [...(this.standings.get(id) ?? [])].filter(([season])=>season<current)
      .map(([season,s])=>({season,...s})).sort((a,b)=>b.season-a.season).slice(0,12);
  }

  async career(id:string){
    if(this.pool)return Number((await this.pool.query('SELECT career FROM game_accounts WHERE id=$1',[id])).rows[0]?.career??0);
    return this.careers.get(id)??0;
  }
  async advance(id:string,stage:number){
    if(this.pool){
      await this.pool.query('UPDATE game_accounts SET career=$2 WHERE id=$1 AND career=$2::int-1',[id,stage]);
      return this.career(id);
    }
    if(this.accounts.alias(id)&&(this.careers.get(id)??0)===stage-1)this.careers.set(id,stage);
    return this.career(id);
  }

  async customize(id:string,session:string,now:number,title:unknown,avatar:unknown,character?:unknown){
    const earned=rewards(await this.progress(id,now)).filter(r=>r.earned);
    if(typeof avatar!=='string'||!AVATARS.slice(0,earned.length+1).includes(avatar)||
        typeof title!=='string'||(title!==''&&!earned.some(r=>r.title===title)))return false;
    const selected=CHARACTERS.find(c=>c===character);
    if(character!==undefined&&!selected)return false;
    const style:Style={title,avatar,...(selected?{character:selected}:{})};
    if(this.pool)return (await this.pool.query('UPDATE game_accounts SET appearance=$3 WHERE id=$1 AND session_hash=$2',[id,session,style])).rowCount===1;
    if((await this.accounts.resolve(session))?.id!==id)return false;
    this.styles.set(id,style);
    return true;
  }

  private async style(id:string):Promise<Style>{
    const saved=this.pool?(await this.pool.query('SELECT appearance FROM game_accounts WHERE id=$1',[id])).rows[0]?.appearance:this.styles.get(id);
    return saved??{title:'',avatar:AVATARS[0]};
  }

  private async peaks(id:string):Promise<Profile['peaks']>{
    if(this.pool)return (await this.pool.query(`SELECT (result->'rating'->>'season')::int AS season,
      max((result->'rating'->>'points')::int) AS points FROM game_results WHERE account_id=$1
      AND result->'rating'->>'season' IS NOT NULL GROUP BY 1 ORDER BY 1 DESC LIMIT 13`,[id])).rows;
    const best=new Map<number,number>();
    for(const {rating:r} of this.matches.get(id)?.values()??[]) if(r)best.set(r.season,Math.max(best.get(r.season)??0,r.points));
    return [...best].map(([season,points])=>({season,points})).sort((a,b)=>b.season-a.season).slice(0,13);
  }

  async profile(account: Identity, now: number, active: string | null): Promise<Profile> {
    const {id, alias} = account, season = seasonAt(now);
    const history: MatchRecord[] = this.pool
      ? (await this.pool.query('SELECT result FROM game_results WHERE account_id=$1 ORDER BY played_at DESC LIMIT 20', [id])).rows.map(r => r.result)
      : [...(this.matches.get(id)?.values() ?? [])].sort((a,b) => b.at - a.at).slice(0, 20);
    const [standing, current, previous, progress, seasons, style, peaks] = await Promise.all([
      this.standing(id, season), this.board(id, season), this.board(id, season - 1),
      this.progress(id,now), this.seasonHistory(id,season), this.style(id), this.peaks(id)
    ]);
    return { alias, season, standing, place: current.me?.place ?? null, previous: previous.me, best: current.best, history, active, progress, seasons, style, peaks };
  }
}
