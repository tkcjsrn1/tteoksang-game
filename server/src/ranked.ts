import {scoreAfter} from './series';
import {START_CASH} from '../../shared/rules';
import { randomUUID } from 'node:crypto';
import type { ServerMsg } from '../../shared/types';
import {koreaDay} from '../../shared/daily';
import { contribution, PLACEMENTS, DUEL_WAIT_SECONDS, OPEN_MATCH_SECONDS, initialStanding, RANK_RULES, rate, seasonAt } from '../../shared/ranking';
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
  duel: boolean;
  restricted:Set<string>;
  day:number;
  lastStatus?: Extract<ServerMsg,{t:'waiting'}>;
  send(message: ServerMsg): void;
}

/** 대기권은 연결 한 개에 묶입니다. 게임 시계와 별도로 실제 대기 시간을 사용합니다. */
export class RankQueue {
  private waiting = new Map<string, Ticket>();
  has(id: string) { return this.waiting.has(id); }
  join(account: Identity, standing: Standing, season: number, send: Ticket['send'], restricted=new Set<string>(),day=koreaDay(Date.now())) {
    if (this.has(account.id)) return false;
    const now = Date.now();
    this.waiting.set(account.id, { account, standing, season, joined: now, lastPing: now, duel: false, send, restricted, day });
    return true;
  }
  cancel(id: string) { this.waiting.delete(id); }
  duel(id: string, enabled: boolean) {
    const ticket = this.waiting.get(id);
    if (!ticket || typeof enabled !== 'boolean' || Date.now()-ticket.joined < DUEL_WAIT_SECONDS*1000) return false;
    ticket.duel = enabled;
    return true;
  }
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
    // 4인전을 우선한다. 2인전 허용 여부는 현재 대기권에서만 유효하다.
    const waiting = [...this.waiting.values()];
    const eligible = (first: Ticket, pool: Ticket[]) => {
      const elapsed = now - first.joined;
      const limit = elapsed >= OPEN_MATCH_SECONDS*1000 ? Infinity : 250 + Math.floor(elapsed/10000)*250;
      return pool.filter(t=>Math.abs(t.standing.points-first.standing.points)<=limit);
    };
    let group: Ticket[] = [];
    if (waiting.length >= RANK_RULES.maxPlayers) {
      for (const first of waiting) {
        const candidates = eligible(first,waiting);
        if (candidates.length < RANK_RULES.maxPlayers) continue;
        const diff = (t: Ticket) => Math.abs(t.standing.points - first.standing.points);
        group = candidates.sort((a,b)=>diff(a)-diff(b)).slice(0,RANK_RULES.maxPlayers);
        break;
      }
    }
    const limited=(a:Ticket,b:Ticket)=>a.day===koreaDay(time)&&a.restricted.has(b.account.id);
    if (!group.length){
      const willing=waiting.filter(t=>t.duel);
      for(const a of willing){
        const b=willing.find(t=>t!==a&&!limited(a,t)&&!limited(t,a));
        if(b){group=[a,b];break;}
      }
    }
    if (group.length >= 2) {
      const code = start(group);
      for (const t of group) {
        this.cancel(t.account.id);
        t.send(code ? { t: 'matched', code } : { t: 'error', reason: '방이 가득 찼어요. 잠시 후 다시 시도해 주세요.' });
      }
    }
    const left = [...this.waiting.values()];
    for (const ticket of left) {
      const total = left.length, count = Math.min(eligible(ticket,left).length, RANK_RULES.maxPlayers);
      const canDuel = now-ticket.joined >= DUEL_WAIT_SECONDS*1000;
      const {duel,lastStatus:last} = ticket;
      const blocked=canDuel && left.some(t=>t!==ticket&&limited(ticket,t));
      if (last && !!last.limited===blocked && last.count===count && last.total===total && last.canDuel===canDuel && last.duel===duel) continue;
      ticket.lastStatus = {t:'waiting',count,total,canDuel,duel,limited:blocked||undefined};
      ticket.send(ticket.lastStatus);
    }
  }
}

export function rankedRoom(code: string, group: Pick<Ticket, 'account'|'standing'>[], now: number) {
  if (![2,RANK_RULES.maxPlayers].includes(group.length) || new Set(group.map(t => t.account.id)).size !== group.length)
    throw new Error('랭크 대전은 서로 다른 두 계정 또는 네 계정이 필요합니다.');
  const room = GameRoom.create({ code, mode: 'friend', now, settings: { ...RANK_RULES, maxPlayers: group.length } });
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
    if(season&&p.rating){
      const me=group[players.indexOf(p)];
      p.rating.comparisons=players.flatMap((opponent,i)=>opponent===p?[]:[{
        label:opponent.label,outcome:me.value===group[i].value?'동점':me.value>group[i].value?'승':'패',
        change:Number((contribution(me,group[i])*(me.games<PLACEMENTS?64:32)).toFixed(2))
      }]);
    }
    const marked=picks.filter(pick=>pick.confidence!=null);
    entries.push({ id: p.accountId, result: {
      mode: season ? 'ranked' : room.s.mode, at: room.s.updatedAt, rank: excluded ? 0 : row!.rank, players: board.length, excluded,
      tied: !!row && board.some(other => other !== row && other.value === row.value),
      returnBp: row ? Math.round(row.returnPct * 100) : 0, answers: picks.length, correct: picks.filter(x => x.correct).length,
      confidence:{count:marked.length,hits:marked.filter(p=>p.correct).length,sum:marked.reduce((n,p)=>n+p.confidence!,0)},
      series:scoreAfter(room,p.accountId),
      profitWon:row?row.value-START_CASH:undefined,
      twoFriends:!season&&room.s.mode==='friend'&&room.humans.length===2||undefined,
      duel:season && room.humans.length===2 ? true : undefined,
      trades:p.fills.length, fees:p.fills.reduce((n,f)=>n+f.fee-(f.tax??0),0),
      tax:p.fills.reduce((n,f)=>n+(f.tax??0),0),
      rating: p.rating
    } });
  });
  return { match: room.s.matchId ??= randomUUID(), entries };
}
