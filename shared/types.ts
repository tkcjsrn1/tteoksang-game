/* 서버와 클라이언트가 함께 쓰는 공개 타입. 미래 결말과 시드는 여기에 없습니다. */
/** 종목 코드 G01~G30. 목록과 업종은 shared/rules.ts STOCKS */
export type StockCode = `G${number}`;
export type GameMode = 'friend' | 'solo';
/** 난이도. easy(쉬움)는 시장가만 쓰고 호가창·지정가·손절·익절·슬리피지 숫자를 감춥니다. pro(실전)는 전부 보여 줍니다. */
export type Level = 'easy' | 'pro';
/** quick과 season은 150초 일반전, demo는 기존 운영자 시연용 설정입니다. */
export type Pace = 'normal' | 'demo' | 'quick' | 'season';
/** 대형 속보: 'off'는 끄기(튜토리얼 판). 없으면 후보 뉴스가 속보로 나올 때만(학술제 방도 같음) */
export type BigBreaking = 'off';
export interface RoomSettings { tutorial?: true; stocks?: number; rounds?: number; trade?: number; maxPlayers?: number; level?: Level; pace?: Pace; bigBreaking?: BigBreaking }
export type Phase = 'news' | 'trade' | 'settling' | 'recap';
export type RoomStatus = 'lobby' | 'playing' | 'finished';
export type Side = 'buy' | 'sell';
/** operator: 학술제처럼 운영자가 진행하는 방의 진행자(시작·재대전 권한, 개인 자산 없음).
    display: 강당 스크린용 대형 화면(읽기 전용). 둘 다 참가자 자리를 차지하지 않습니다. */
export type Role = 'player' | 'spectator' | 'operator' | 'display';
export type NpcType = 'chaser' | 'waiter' | 'diversifier';

export interface EventImpact { stageId: string; label: string; bp: number; reason: string }

/** 그래프 점 하나를 눌렀을 때 보여 주는 가격 변동 근거 */
export interface PriceBreakdown {
  round: number;
  basePrice: number;
  closePrice: number;
  changeBp: number;          // 실제 등락률(만분율)
  summary: string;           // 예: −4.6% · 기대에 못 미친 계약 규모
  events: EventImpact[];
  eventBp: number;
  marketBp: number;
  stockBp: number;
  rawBp: number;
  cappedBp: number;
  capped: boolean;           // ±2,000bp 제한 적용 여부
  roundedPrice: number;      // 10원 단위 반올림 결과
  roundingWon: number;       // 반올림으로 달라진 금액
  limit: 'upper' | 'lower' | null;
  upperLimit: number;
  lowerLimit: number;
  /** 봉 차트용 고가·저가. 장중 시세(1초 단위)와 종료가 중 가장 높은·낮은 값입니다. 예전 저장 데이터에는 없습니다. */
  high?: number;
  low?: number;
  /** 이 라운드 시작 때 배당락으로 이전가를 낮춘 금액(주당 배당금). 없으면 없음 */
  exDividend?: number;
  /** 장중 시세가 끝난 가격(결과 공개 직전). 여기서 종료가까지가 사건 결과 공개로 움직인 몫입니다. */
  preClose?: number;
  /** 이번 라운드에 체결된 수량(참가자 + NPC). 예전 저장 데이터에는 없습니다. */
  volume?: number;
  buyQty?: number;
  sellQty?: number;
}

export type OrderKind = 'market' | 'limit';
/** 걸어 둔 지정가 주문(예약). 시장가 주문은 바로 체결되므로 여기에 남지 않습니다. */
export interface Order {
  code: StockCode; side: Side; qty: number; kind?: OrderKind;
  /** 지정가. 시세가 이 가격에 닿으면 이 가격에 체결됩니다 */
  price: number; refPrice?: number; slipBp?: number;
  gross: number; fee: number; reserve: number; requestId: string; placedAt: number;
}
/** 체결 한 건 */
export interface FillInfo { code: StockCode; side: Side; qty: number; price: number; /** 수수료 + 거래세 */ fee: number; tax?: number; kind: OrderKind; trigger?: 'stop' | 'take' }
/** 손절·익절 자동 주문. 시세가 stop 이하로 내려가거나 take 이상으로 오르면 가진 수량 전부를 시장가로 팝니다. */
export interface StopOrder { stop: number | null; take: number | null; setAt: number }
/** cost는 매수 수수료를 포함한 잔여 원가입니다. 예전 저장 방은 체결 내역으로 복원합니다. */
export interface Holding { qty: number; avgCost: number; cost?: number; sinceRound: number }

export interface NewsCard {
  stageId: string; arcTitle: string; headline: string; facts: string; expectation: string;
  remaining: string; clue: string; targets: StockCode[]; breaking: boolean;
  /** 대형 속보: 대상 종목이 한 번에 크게 움직여 VI가 걸릴 수 있는 속보. 속보가 공개될 때 함께 보입니다 */
  shock?: boolean;
}
export interface NewsResult {
  gradingNote?:string;
  actual: string; gap: string; label: string; concept: string; verdict: PredictionChoice;
  impacts: { code: StockCode; bp: number; reason: string }[];
}
export interface RoundNews { round: number; cards: { card: NewsCard; result: NewsResult | null }[] }

export interface StockView {
  code: StockCode; name: string; sector: string; desc: string;
  /** 지금 가격. 주문 시간에는 장중 시세 */
  price: number; lastChangeBp: number | null; history: PriceBreakdown[]; startPrice: number;
  /** 이번 라운드 시가(직전 종료가) */
  openPrice: number;
  /** 이번 라운드 장중 시세(1초 간격). 주문 시간에는 지금까지, 결과 시간에는 라운드 전체. 그 밖에는 없음 */
  ticks?: number[];
  /** 변동성 완화장치(VI)로 멈춘 동안 남은 초. 멈추지 않았으면 없음 */
  haltLeft?: number;
}
export type PredictionChoice = 'up' | 'meet' | 'down';
/** 첫 뉴스의 첫 대상 회사에 대한 기대 대비 결과. 주가 등락과 별개입니다.
    correct는 결과 공개(recap) 전에는 늘 null입니다. 결말 자체는 담지 않습니다. */
export interface PredictionOptions {
  options?: PredictionChoice[];
  scenarios?: Partial<Record<PredictionChoice,string>>;
}
export interface PredictionView extends PredictionOptions {
  /** 클라이언트가 이 연결의 최신 선택을 확인할 때까지 표시하는 상태. */
  saving?: boolean;
  stageId: string; headline: string;
  choice: PredictionChoice | null; confidence: number | null;
  /** 지금 고르거나 바꿀 수 있는지(뉴스 시간과 주문 시간) */
  open: boolean;
  correct: boolean | null;
}
/** 결과 공개 뒤에만 채우는 예측 집계(대형 화면·결과 화면용). 누가 무엇을 골랐는지는 담지 않습니다. */
export interface CrowdView { up: number; meet: number; down: number; verdict: PredictionChoice }
export interface CardView {
  id: string; title: string; body: string; concept: string;
  options: { key: 'A' | 'B'; label: string }[];
  answered: 'A' | 'B' | null; feedback: string | null;
}
export interface LeaderRow {
  playerId: string; label: string; kind: 'human' | 'npc'; npcType: string | null; connected: boolean;
  /** NPC의 주문 규칙 설명. 사람은 null */
  npcRule: string | null;
  value: number; returnPct: number; rank: number;
  /** 직전 라운드가 끝났을 때의 순위(결과 화면의 순위 변화 표시용). 첫 라운드 전에는 rank와 같습니다 */
  prevRank: number;
}
export interface Contribution { code: StockCode; name: string; qty: number; won: number }
export interface RoundResult {
  round: number; rankBefore: number; rankAfter: number; valueBefore: number; valueAfter: number;
  delta: number; fees: number;
  /** 슬리피지로 손해 본 금액(기준가와 체결가 차이 × 수량). 예전 기록에는 없습니다 */
  slippage?: number;
  contributions: Contribution[]; best: Contribution | null;
  fills: { code: StockCode; side: Side; qty: number; price: number; fee: number }[];
}
export interface Metric {
  key: string; title: string; available: boolean; value: string; text: string; formula: string; minObservations: string;
}
export type ReplayMoment=Pick<Contribution,'code'|'qty'|'won'> & {round:number; fees:number};
export interface FinalReport {
  /** 평가액이 가장 크게 바뀐 라운드와 그 안에서 변동에 가장 많이 기여한 종목. */
  swing?:ReplayMoment & {delta:number};
  /** 본인만 받는 한 라운드 첫 뉴스 종목의 정산 내역. won에는 비용을 아직 빼지 않았다. */
  moment?: ReplayMoment;
  rank: number; value: number; returnPct: number; fees: number;
  /** 판이 끝난 뒤 본인의 채점된 답만 내려보냅니다. */
  predictions: { round: number; choice: PredictionChoice; confidence: number | null; correct: boolean }[];
  majorTrades: { round: number; code: StockCode; name: string; side: Side; qty: number; price: number }[];
  metrics: Metric[];
  judgments: { title: string; choice: string; concept: string }[];
}
export interface Portfolio {
  cash: number; reserved: number; available: number; value: number; returnPct: number; fees: number;
  holdings: { code: StockCode; name: string; qty: number; avgCost: number; cost?: number; price: number; pnl: number; stop?: number | null; take?: number | null }[];
  orders: Order[];
  fillLog: { round: number; code: StockCode; side: Side; qty: number; price: number; fee: number; tax?: number; tick?: number; kind?: OrderKind; trigger?: 'stop' | 'take' }[];
  /** 받은 배당금 */
  dividendLog?: DividendPaid[];
}
export interface DividendPaid { round: number; code: StockCode; qty: number; dps: number; amount: number }
/** 이번 판 배당 일정. upcoming: 다음 라운드가 기준일, record: 이번 라운드가 기준일, ex: 이번 라운드 시작 때 배당락·입금, done: 끝 */
export interface DividendView { recordRound: number; status: 'before' | 'upcoming' | 'record' | 'ex' | 'done'; items: { code: StockCode; name: string; dps: number }[] }
/** 다음 라운드에 발표가 예정된 종목. 결과는 담지 않습니다 */
export interface ScheduleItem { round: number; code: StockCode; name: string; arcTitle: string }
export interface PredictionTrendRow { round: number; total: number; correct: number }
export interface Reflection {
  /** 본인이 문제를 열었을 때의 예측. 이전 버전의 문제에는 없다. */
  basis?:PredictionChoice|'none';
  prompt?:string; reason?:string;
  round:number; options:string[]; pick?:0|1; correctIndex?:0|1; skipped?:boolean;
}
export interface ExtraQuestion extends PredictionOptions {
  headline:string; facts:string; expectation:string; clue:string; endsAt:number;
  choice?:PredictionChoice;
  result?:{verdict:PredictionChoice;actual:string;other?:PredictionChoice;gradingNote?:string};
}
export interface DuelView {
  /** 이 연결에서 보낸 마지막 연장전 요청의 처리 결과. */
  reply?:{id:string;ok:boolean};
  ready?:boolean;
  invited?:boolean;
  question?:ExtraQuestion;
  sharing:boolean;
  requested:boolean;
  other?:FinalReport['predictions'];
}
export interface RoomView {
  duel?:DuelView;
  reflections?:Reflection[];
  career?:number;
  rankPractice?: true;
  ranked?: boolean;
  /** 랭크 참여 여부는 본인에게만 표시합니다. */
  participated?: boolean;
  rating?: import('./profile').Rating;
  code: string; mode: GameMode; status: RoomStatus; phase: Phase | null;
  round: number; totalRounds: number;
  phaseEndsAt: number | null; phaseSeconds: number; serverNow: number; tradeSeconds?: number;
  /** 난이도. 쉬움(easy)에서는 호가창·지정가·손절·익절·슬리피지 숫자를 감춥니다. */
  level: Level;
  you: { id: string | null; label: string | null; role: Role; isHost: boolean };
  /** 대기실에서는 지금 접속 중인 참가자 수, 시작한 뒤에는 참가자 전체 수 */
  humanCount: number; maxPlayers: number; minToStart: number; startCash: number;
  /** 운영자가 진행하는 방이면 true. 참가자 중 방장이 없고, 시작·재대전은 운영자만 합니다 */
  operated: boolean;
  leaderboard: LeaderRow[];
  stocks: StockView[];
  news: RoundNews[];
  /** 이번 라운드에 공개된 속보가 나온 시점. 개장부터 지난 초 */
  breakingAt?: number;
  /** 결과 공개 뒤 다음 라운드 발표 예정. 결과 시간 외와 마지막 라운드에는 빈 배열 */
  schedule: ScheduleItem[];
  card: CardView | null;
  /** 결과 예측. 참가자에게만, 판이 진행 중일 때만 */
  prediction?: PredictionView | null;
  /** 결과 공개(recap) 때만: 이번 라운드 예측 집계 */
  crowd?: CrowdView | null;
  /** 판이 끝난 뒤에만: 라운드별 참가자 예측 정답 수(사람만, 이름 없이 합계). 판을 하며 단서 읽기가 늘었는지 봅니다 */
  predictionTrend?: PredictionTrendRow[];
  /** 결과 공개(recap) 때만, 운영자 방이 아닐 때: '다 봤어요'를 누른 사람 수(접속 중인 사람 기준)와 내가 눌렀는지 */
  recapDone?: { done: number; total: number; me: boolean } | null;
  /** 발표·시연용 빠른 판이면 'demo' */
  pace?: Pace;
  portfolio: Portfolio | null;
  lastResult: RoundResult | null;
  dividend?: DividendView | null;
  report: FinalReport | null;
  /** 이번 판에 나온 사건 id. 판이 끝난 뒤에만 채웁니다(그 전에는 결말 힌트가 되므로).
      다음 판에서 같은 사건이 또 나오지 않게 기기에 저장해 두었다가 방 만들 때 보냅니다. */
  arcIds?: string[];
  /** 공개된 시즌 기사 수첩용. 주차는 방을 만들 때 고정한다. */
  seasonBookWeek?: number;
  seasonBookAt?:number;
  nextRoomCode: string | null;
}

export type ClientMsg =
  | { t:'duel'; action:'share'|'extra'; enabled:boolean; receipt?:string }
  | { t:'duel'; action:'answer'; choice:PredictionChoice; receipt?:string }
  | { t:'reflect'; round:number; pick:'open'|'skip'|0|1 }
  | { t:'react'; index:number; round:number }
  | { t: 'rankJoin' }
  | { t: 'rankCancel' }
  | { t: 'rankDuel'; enabled: boolean }
  | { t: 'hello'; code: string; token?: string | null; operatorToken?: string | null; display?: boolean }
  | { t: 'start' }
  /** 입력한 화면의 라운드. 구버전 클라이언트는 보내지 않습니다. */
  | { t: 'order'; round?: number; requestId: string; code: StockCode; side: Side; qty: number; kind?: OrderKind; limit?: number }
  | { t: 'cancel'; round?: number; requestId: string; code: StockCode }
  | { t: 'stop'; round?: number; requestId: string; code: StockCode; stop: number | null; take: number | null }
  | { t: 'card'; round?: number; choice: 'A' | 'B' }
  | { t: 'observe'; round: number }
  | { t: 'predict'; round?: number; receipt?: string; choice: PredictionChoice; confidence: number | null }
  | { t: 'rename'; label: string }
  | { t: 'rematch' }
  /** 운영자만: 지금 단계(뉴스·장·결과)를 바로 끝내고 다음으로 넘깁니다. 시간이 다 된 것과 같은 경로로 진행합니다 */
  | { t: 'skip' }
  /** 결과 화면 '다 봤어요'. 혼자 연습은 바로, 친구 대전은 접속 중인 사람 모두가 누르면 다음으로 넘어갑니다 */
  | { t: 'done'; round?: number }
  | { t: 'leave' }
  | { t: 'ping' };

export type ServerMsg =
  | { t:'reaction'; index:number; label:string }
  | { t: 'waiting'; limited?:boolean; count: number; total: number; canDuel: boolean; duel: boolean }
  | { t: 'matched'; code: string }
  | { t: 'rankCancelled' }
  | { t: 'welcome'; token: string | null; role: Role; label: string | null; code: string }
  | { t: 'view'; view: RoomView; predictionReceipt?: string }
  | { t: 'ack'; requestId: string; ok: boolean; reason?: string; fill?: FillInfo | null }
  /** 장중 시세 한 칸(1초). k는 주문 시간 시작부터 지난 초 */
  | { t: 'tick'; round: number; k: number; prices: Partial<Record<StockCode, number>>;
      /** 장중 순위용 [참가자 id, 지금 평가액]. 사람이 많은 방에서는 몇 초에 한 번만 실립니다 */
      board?: [string, number][] }
  | { t: 'error'; reason: string }
  | { t: 'pong' };
