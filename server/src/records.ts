import type { Pool } from 'pg';
import { Daily, DAILY_SCHEMA } from './daily';
import { DAY_MS, koreaDay, weekStart, type Progress } from '../../shared/daily';
import type { BoardRow, MatchRecord, Profile, Standing } from '../../shared/profile';
import { initialStanding, PLACEMENTS, seasonAt } from '../../shared/ranking';
import type { Accounts, Identity } from './accounts';

export const RECORD_SCHEMA = DAILY_SCHEMA + `
CREATE TABLE IF NOT EXISTS game_results (
  account_id UUID NOT NULL REFERENCES game_accounts(id) ON DELETE CASCADE,
  match_id UUID NOT NULL, played_at BIGINT NOT NULL, result JSONB NOT NULL,
  PRIMARY KEY(account_id,match_id));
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
  private matches = new Map<string, Map<string, MatchRecord>>();
  private standings = new Map<string, Map<number, Standing>>();
  readonly daily: Daily;
  constructor(private accounts: Accounts, private pool?: Pool) { this.daily = new Daily(pool); }

  forget(id: string) { this.daily.forget(id); this.matches.delete(id); this.standings.delete(id); }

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
      const result = await this.pool.query(`SELECT
        coalesce(sum((result->>'answers')::int) FILTER (WHERE played_at >= $2),0)::int AS "predictionsToday",
        coalesce(sum((result->>'answers')::int) FILTER (WHERE played_at >= $3),0)::int AS "predictionsWeek",
        coalesce(sum((result->>'correct')::int),0)::int AS correct,
        (count(*) FILTER (WHERE result->>'mode'='friend' AND (result->>'answers')::int>0))::int AS "friendGames"
        FROM game_results WHERE account_id=$1 AND played_at < $4 AND NOT (result ? 'excluded')`,
        [id,start(day),start(monday),start(day+1)]);
      return { day,...daily,...result.rows[0] };
    }
    const stats = {day,...daily,predictionsToday:0,predictionsWeek:0,correct:0,friendGames:0};
    for (const r of this.matches.get(id)?.values() ?? []) {
      if (r.excluded || r.at >= start(day+1)) continue;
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

  async profile(account: Identity, now: number, active: string | null): Promise<Profile> {
    const {id, alias} = account, season = seasonAt(now);
    const history: MatchRecord[] = this.pool
      ? (await this.pool.query('SELECT result FROM game_results WHERE account_id=$1 ORDER BY played_at DESC LIMIT 20', [id])).rows.map(r => r.result)
      : [...(this.matches.get(id)?.values() ?? [])].sort((a,b) => b.at - a.at).slice(0, 20);
    const [standing, current, previous, progress, seasons] = await Promise.all([
      this.standing(id, season), this.board(id, season), this.board(id, season - 1),
      this.progress(id,now), this.seasonHistory(id,season)
    ]);
    return { alias, season, standing, place: current.me?.place ?? null, previous: previous.me, best: current.best, history, active, progress, seasons };
  }
}
