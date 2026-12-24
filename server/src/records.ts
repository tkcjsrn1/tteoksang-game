import type { Pool } from 'pg';
import type { BoardRow, MatchRecord, Profile, Standing } from '../../shared/profile';
import { initialStanding, PLACEMENTS, seasonAt } from '../../shared/ranking';
import type { Accounts, Identity } from './accounts';

export const RECORD_SCHEMA = `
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
  constructor(private accounts: Accounts, private pool?: Pool) {}

  forget(id: string) { this.matches.delete(id); this.standings.delete(id); }

  /** 4명의 기록과 점수를 한 번에 반영합니다. 저장 응답이 사라져도 경기별로 한 번만 반영합니다. */
  async save(match: string, entries: Entry[]) {
    if (!this.pool) {
      for (const { id, result } of entries) {
        if (!this.accounts.alias(id)) continue;
        const list = this.matches.get(id) ?? new Map();
        if (list.has(match)) continue;
        list.set(match, result);
        this.matches.set(id, list);
        if (result.rating) {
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
        if (inserted.rowCount && r) {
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

  /** 상위 10명과 나만 조회합니다. 동점은 먼저 가입한 사람이 아닌 고정된 임의 ID 순으로 정렬합니다. */
  private async board(id: string, season: number) {
    let rows: (BoardRow & { me: boolean })[];
    if (this.pool) {
      rows = (await this.pool.query(`SELECT * FROM (
        SELECT a.alias, s.points, s.games, s.wins, a.id=$1 AS me,
          (row_number() OVER (ORDER BY s.points DESC, a.id))::int AS place
        FROM game_standings s JOIN game_accounts a ON s.account_id=a.id
        WHERE s.season=$2 AND s.games >= $3
      ) b WHERE b.me OR b.place<=10`, [id, season, PLACEMENTS])).rows;
    } else {
      const players = [...this.standings].flatMap(([key, seasons]) => {
        const stat = seasons.get(season);
        return stat && stat.games >= PLACEMENTS ? [{ key, ...stat }] : [];
      }).sort((a, b) => b.points - a.points || a.key.localeCompare(b.key));
      rows = players.map(({key, ...stat}, i) => ({ ...stat, alias: this.accounts.alias(key)!, place: i + 1, me: key === id }));
    }
    const me = rows.find(r => r.me);
    return {
      me: me ? { ...fields(me), alias: me.alias, place: me.place } : null,
      best: rows.filter(r => r.place <= 10).sort(top).map(r => ({ ...fields(r), alias: r.alias, place: r.place }))
    };
  }

  async profile(account: Identity, now: number, active: string | null): Promise<Profile> {
    const {id, alias} = account, season = seasonAt(now);
    const history: MatchRecord[] = this.pool
      ? (await this.pool.query('SELECT result FROM game_results WHERE account_id=$1 ORDER BY played_at DESC LIMIT 20', [id])).rows.map(r => r.result)
      : [...(this.matches.get(id)?.values() ?? [])].sort((a,b) => b.at - a.at).slice(0, 20);
    const [standing, current, previous] = await Promise.all([
      this.standing(id, season), this.board(id, season), this.board(id, season - 1)
    ]);
    return { alias, season, standing, place: current.me?.place ?? null, previous: previous.me, best: current.best, history, active };
  }
}
