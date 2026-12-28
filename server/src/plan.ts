/* 시드로 게임 전체 시나리오를 미리 확정합니다. 같은 시드와 설정이면 같은 결말과 변동이 나옵니다. */
import { gameConfig, GROUPS, MARKET_MAX_BP, stockOf, STOCKS, STOCKS_PER_GAME } from '../../shared/rules';
import { quickStage } from './quickNews';
import { seasonPool } from './season-news';
import type { GameMode, RoomSettings, StockCode } from '../../shared/types';
import { ARCS, CARDS, SHOCK_STAGES, stageById, type Arc, type Outcome, type Stage } from './content';

export function mulberry(seed: number) {
  let a = seed | 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export interface PlannedStage { quickEdition?: 1; stageId: string; outcomeId: string; /** 판을 생성할 때 고정한 첫 회사의 사건 영향 */ targetBp?: number; breaking: boolean; /** 대형 속보(판마다 최대 1개) */ shock?: boolean }
/** 정산, 공개한 뉴스, 커리어 해설이 같은 값을 쓰도록 구버전 방의 영향도 복원합니다. */
export function outcomeOf(stage: PlannedStage): Outcome {
  const base = stageById.get(stage.stageId)!;
  const card = stage.quickEdition ? quickStage(base) : base;
  const outcome = card.outcomes.find(o => o.id === stage.outcomeId)!;
  const bp = stage.targetBp ?? outcome.previousBp;
  if (bp === undefined || outcome.impacts.find(i => i.code === card.targets[0])?.bp === bp) return outcome;
  const reason = stage.targetBp === undefined ? outcome.previousReason : undefined;
  return { ...outcome, impacts: outcome.impacts.map(i =>
    i.code === card.targets[0] ? { ...i, bp, reason: reason ?? i.reason } : i) };
}

export interface RoundPlan { round: number; stages: PlannedStage[]; marketBp: number; stockBp: Record<StockCode, number>; cardId: string | null }
export interface GamePlan { arcIds: string[]; rounds: RoundPlan[]; /** 이번 판에 나오는 종목. 예전 저장 데이터에는 없습니다 */ stockCodes?: StockCode[] }
/* 한 판에 나오는 종목 수 기본값은 shared/rules.ts STOCKS_PER_GAME */
export { STOCKS_PER_GAME };

// 공개 전 결말에 따라 후보가 달라지지 않도록 가능한 모든 분기를 포함합니다.
const requiredStocks = (arc: Arc) => arc.stages.flatMap(s =>
  [...s.targets, ...s.outcomes.flatMap(o => o.impacts.map(i => i.code))]);

/** 섞인 순서를 우선하되 첫 대상 회사가 다른 사건을 고릅니다.
    종목 한도가 작은 판에서 남은 자리가 부족하면 앞서 고른 사건을 바꿉니다. */
function chooseArcs(pool: Arc[], count: number, capacity: number): Arc[] {
  const chosen: Arc[] = [];
  function choose(from: number): boolean {
    if (chosen.length === count) return true;
    const leads = new Set(chosen.flatMap(a => a.stages.map(s => s.targets[0])));
    for (let i = from; i < pool.length; i++) {
      const arc = pool[i];
      if (arc.stages.some(s => leads.has(s.targets[0]))) continue;
      chosen.push(arc);
      if (new Set(chosen.flatMap(requiredStocks)).size <= capacity && choose(i + 1)) return true;
      chosen.pop();
    }
    return false;
  }
  if (!choose(0)) throw new Error('종목 수에 맞는 독립적인 사건 구성이 없습니다.');
  return chosen;
}

/** 이번 판 사건이 다루거나 결과로 움직이는 종목은 반드시 넣고, 그 업종의 같은 업종 종목을 한 개씩 먼저 고른 뒤
    나머지를 무작위로 채웁니다. 업종 동조화를 화면에서 바로 볼 수 있게 하려는 순서입니다.
    (모든 업종에 사건이 생긴 뒤로, 대장주 전부가 아니라 이번 판 사건의 종목만 넣습니다.) */
export function pickStocks(arcs: Arc[], rnd: () => number, count = STOCKS_PER_GAME): StockCode[] {
  const must = [...new Set(arcs.flatMap(requiredStocks))];
  const peerCount = Math.max(0, count - must.length);
  const peers = STOCKS.filter(s => !must.includes(s.code));
  /* 뉴스 카드에 크게 나오는 종목(targets[0])의 업종을 먼저, 함께 영향받는 종목의 업종을 다음으로 채웁니다. */
  const groupsOf = (codes: StockCode[]) => [...new Set(codes.map(c => stockOf(c).group))];
  const primary = groupsOf(arcs.flatMap(a => a.stages.map(st => st.targets[0])));
  const secondary = groupsOf(arcs.flatMap(a => a.stages.flatMap(st => st.targets))).filter(g => !primary.includes(g));
  const picked: StockCode[] = [];
  for (const g of [...shuffled(primary, rnd), ...shuffled(secondary, rnd)]) {
    const pool = shuffled(peers.filter(p => p.group === g && !picked.includes(p.code)), rnd);
    if (pool[0] && picked.length < peerCount) picked.push(pool[0].code);
  }
  /* 남은 자리는 전체 종목에서 무작위로 채웁니다. 뉴스가 없는 업종도 섞여 나옵니다(실제 시장처럼). */
  for (const p of shuffled(peers, rnd)) if (picked.length < peerCount && !picked.includes(p.code)) picked.push(p.code);
  const order = (c: StockCode) => Object.keys(GROUPS).indexOf(stockOf(c).group) * 100 + Number(c.slice(1));
  return [...must, ...picked].sort((a, b) => order(a) - order(b));
}
/** 테스트에서 특정 결말을 강제할 때 씁니다. { 'nu-3a': 'short' } 처럼 단계별로 지정합니다. */
export type ForcedOutcomes = Record<string, string>;

export function pickOutcome(stage: Stage, rnd: () => number, forced?: ForcedOutcomes): Outcome {
  const want = forced?.[stage.id];
  if (want) { const f = stage.outcomes.find(o => o.id === want); if (f) return f; }
  const total = stage.outcomes.reduce((a, o) => a + o.weight, 0);
  let x = rnd() * total;
  for (const o of stage.outcomes) { x -= o.weight; if (x < 0) return o; }
  return stage.outcomes[stage.outcomes.length - 1];
}
function resolveArc(arc: Arc, rnd: () => number, forced?: ForcedOutcomes) {
  const out: { stage: Stage; outcome: Outcome }[] = [];
  let prev: string | null = null;
  for (let step = 1; step <= 3; step++) {
    const candidates: Stage[] = arc.stages.filter(s => s.step === step && (!s.requires || (prev !== null && s.requires.includes(prev))));
    if (!candidates.length) continue;
    const stage: Stage = candidates[Math.floor(rnd() * candidates.length)];
    const outcome: Outcome = pickOutcome(stage, rnd, forced);
    out.push({ stage, outcome });
    prev = outcome.id;
  }
  return out;
}
function shuffled<T>(a: T[], rnd: () => number): T[] {
  const x = a.slice();
  for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; }
  return x;
}

export function buildPlan(seed: number, mode: GameMode, excludedArcs: string[] = [], forced?: ForcedOutcomes, forcedArcs?: string[], settings?: RoomSettings, season = 1, week = 0): GamePlan {
  const rnd = mulberry(seed), cfg = gameConfig(mode, settings);
  const arcCount = cfg.rounds === 5 ? 3 : Math.max(cfg.arcs, Math.ceil(cfg.rounds / 3));
  // 두 라운드 이하는 지급일까지 이어지는 배당 사건과 장중 두 번째 뉴스를 뺍니다.
  const pool = cfg.rounds <= 2 ? ARCS.filter(a => a.id !== 'dividend') : ARCS;
  const fresh = shuffled(pool.filter(a => !excludedArcs.includes(a.id)), rnd);
  const old = shuffled(pool.filter(a => excludedArcs.includes(a.id)), rnd);
  // 같은 주에 다시 하면 방금 본 기사를 뒤로 미룬다. 새 기사끼리의 순서는 시드로 정한다.
  const priority=(arc:Arc)=>{
    const recent=excludedArcs.indexOf(arc.id);
    return recent<0?excludedArcs.length:recent;
  };
  const chosen = settings?.pace === 'season' ? shuffled(seasonPool(season,week),rnd)
    .sort((a,b)=>priority(b)-priority(a)).slice(0,2)
    : forcedArcs ? forcedArcs.map(id => ARCS.find(a => a.id === id)!) : chooseArcs([...fresh, ...old], arcCount, settings?.stocks ?? STOCKS_PER_GAME);
  const quick=settings?.pace==='quick';
  const resolved = chosen.map(a => resolveArc(quick?{...a,stages:[quickStage(a.stages[0])]}:a,rnd,forced));
  const stockCodes = pickStocks(chosen, rnd, settings?.stocks);
  /* 사건들을 번갈아 배치합니다. 뉴스가 라운드보다 많으면 앞 라운드에 두 건씩 넣습니다. */
  const [a, b, c] = resolved;
  // 5라운드는 두 사건을 끝까지 이어 가고 다른 회사의 단독 뉴스 한 건을 비교합니다.
  // 첫 뉴스 / 속보 순서로 A1·B1, C1·A2, B2, A3, B3입니다. 고정 시나리오는 순서를 유지합니다.
  const queue = cfg.rounds === 2 ? [a[0], b[0]] : !forcedArcs && cfg.rounds === 5
    ? [a[0], b[0], c[0], a[1], b[1], a[2], b[2]]
    : !forcedArcs && cfg.rounds === 3
      ? [a[0], b[0], b[1], a[1], a[2], b[2]]
      : [0, 1, 2].flatMap(i => resolved.map(r => r[i]).filter(Boolean));
  const extra = Math.max(0, queue.length - cfg.rounds);
  const cardRounds = shuffled(Array.from({ length: cfg.rounds - 1 }, (_, i) => i + 2), rnd).slice(0, cfg.cards);
  const cards = shuffled(CARDS, rnd);
  const rounds: RoundPlan[] = [];
  let qi = 0;
  for (let r = 1; r <= cfg.rounds; r++) {
    const take = cfg.rounds > 1 && r <= extra ? 2 : 1;
    const stages: PlannedStage[] = [];
    for (let k = 0; k < take && qi < queue.length; k++, qi++) {
      const { stage, outcome } = queue[qi];
      const targetBp = outcome.impacts.find(i => i.code === stage.targets[0])!.bp;
      stages.push({ ...(quick?{quickEdition:1 as const}:{}), stageId: stage.id, outcomeId: outcome.id, targetBp, breaking: k === 1 });
    }
    const marketBp = Math.floor(rnd() * (MARKET_MAX_BP * 2 + 1)) - MARKET_MAX_BP;
    const stockBp = {} as Record<StockCode, number>;
    stockCodes.forEach(c => { const s = stockOf(c); stockBp[c] = Math.floor(rnd() * (s.maxMoveBp * 2 + 1)) - s.maxMoveBp; });
    const ci = cardRounds.indexOf(r);
    rounds.push({ round: r, stages, marketBp, stockBp, cardId: ci >= 0 ? cards[ci % cards.length].id : null });
  }
  markShock(rounds, settings);
  return { arcIds: chosen.map(a => a.id), rounds, stockCodes };
}
/** 속보 자리에 온 첫 대형 속보 후보 하나를 대형 속보로 표시합니다. 'off'면 표시하지 않습니다. */
export function markShock(rounds: RoundPlan[], settings?: RoomSettings) {
  if (settings?.bigBreaking === 'off') return;
  const st = rounds.flatMap(r => r.stages).find(x => x.breaking && SHOCK_STAGES.has(x.stageId));
  if (st) st.shock = true;
}
export const hasShock = (plan: GamePlan) => plan.rounds.some(r => r.stages.some(s => s.shock));
