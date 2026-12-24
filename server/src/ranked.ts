import { randomUUID } from 'node:crypto';
import type { ServerMsg } from '../../shared/types';
import { initialStanding, RANK_RULES, rate, seasonAt } from '../../shared/ranking';
import type { Standing } from '../../shared/profile';
import type { Identity } from './accounts';
import type { Entry } from './records';
import { GameRoom } from './room';

interface Ticket {
  account: Identity;
  standing: Standing;
  season: number;
  joined: number;
  lastPing: number;
  count: number;
  send(message: ServerMsg): void;
}

/** 대기권은 연결 한 개에 묶입니다. 게임 시계와 별도로 실제 대기 시간을 사용합니다. */
export class RankQueue {
  private waiting = new Map<string, Ticket>();
  has(id: string) { return this.waiting.has(id); }
  join(account: Identity, standing: Standing, season: number, send: Ticket['send']) {
    if (this.has(account.id)) return false;
    const now = Date.now();
    this.waiting.set(account.id, { account, standing, season, joined: now, lastPing: now, count: 0, send });
    return true;
  }
  cancel(id: string) { this.waiting.delete(id); }
  ping(id: string) {
    const ticket = this.waiting.get(id);
    if (ticket) ticket.lastPing = Date.now();
  }
  tick(time: number, start: (group: Ticket[]) => string | null, now = Date.now()) {
    for (const [id, t] of this.waiting) {
      if (now - t.lastPing > 12_000 || now >= t.account.expires || t.season !== seasonAt(time)) {
        this.cancel(id);
        t.send({ t: 'error', reason: '대기가 만료됐어요. 다시 매칭해 주세요.' });
      }
    }
    // 가장 오래 기다린 사람부터. 매 10초마다 범위를 넓히고 45초 이후에는 누구와도 매칭합니다.
    const waiting = [...this.waiting.values()];
    for (const first of waiting) {
      if (waiting.length < RANK_RULES.maxPlayers) break;
      const diff = (t: Ticket) => Math.abs(t.standing.points - first.standing.points);
      const elapsed = now - first.joined;
      const limit = elapsed >= 45000 ? Infinity : 250 + Math.floor(elapsed / 10000) * 250;
      const group = waiting.filter(t => diff(t) <= limit)
        .sort((a,b) => diff(a) - diff(b)).slice(0, RANK_RULES.maxPlayers);
      if (group.length < RANK_RULES.maxPlayers) continue;
      const code = start(group);
      for (const t of group) {
        this.cancel(t.account.id);
        t.send(code ? { t: 'matched', code } : { t: 'error', reason: '방이 가득 찼어요. 잠시 후 다시 시도해 주세요.' });
      }
      break;
    }
    for (const ticket of this.waiting.values()) {
      const count = Math.min(this.waiting.size, RANK_RULES.maxPlayers);
      if (ticket.count !== count) { ticket.count = count; ticket.send({ t: 'waiting', count }); }
    }
  }
}

export function rankedRoom(code: string, group: Pick<Ticket, 'account'|'standing'>[], now: number) {
  if (group.length !== RANK_RULES.maxPlayers || new Set(group.map(t => t.account.id)).size !== group.length)
    throw new Error('랭크 대전은 서로 다른 네 계정이 필요합니다.');
  const room = GameRoom.create({ code, mode: 'friend', now, settings: { ...RANK_RULES } });
  room.s.rankedSeason = seasonAt(now);
  room.s.players = [];
  for (const { account, standing } of group) {
    const p = room.player(room.join(null, now).token)!;
    p.accountId = account.id;
    p.seedRating = standing;
    if (!room.humans.some(other => other !== p && other.label === account.alias)) p.label = account.alias;
  }
  room.start(now);
  room.resetConnections();
  return room;
}

/** 최종 순위는 서버 종가로만 계산합니다. 예측 점수와 매매 금액은 승점에 섞지 않습니다. */
export function finalRecords(room: GameRoom) {
  if (room.s.status !== 'finished') throw new Error('아직 진행 중인 방입니다.');
  const season = room.s.rankedSeason;
  const board = room.leaderboard();
  const players = room.humans.filter(p => !season || room.participated(p));
  const group = players.map(p => ({ ...(p.seedRating ?? initialStanding()), value: room.value(p) }));
  const entries: Entry[] = [];
  room.humans.forEach(p => {
    if (!p.accountId) return;
    const row = board.find(r => r.playerId === p.id);
    const excluded = !season ? undefined : !row ? 'idle' : group.length < 2 ? 'alone' : undefined;
    const picks = Object.values(p.predictions ?? {}).filter(x => x.correct !== null);
    if (season) p.rating = excluded ? undefined : rate(group[players.indexOf(p)], group, season);
    entries.push({ id: p.accountId, result: {
      mode: season ? 'ranked' : room.s.mode, at: room.s.updatedAt, rank: excluded ? 0 : row!.rank, players: board.length, excluded,
      tied: !!row && board.some(other => other !== row && other.value === row.value),
      returnBp: row ? Math.round(row.returnPct * 100) : 0, answers: picks.length, correct: picks.filter(x => x.correct).length,
      rating: p.rating
    } });
  });
  return { match: room.s.matchId ??= randomUUID(), entries };
}
