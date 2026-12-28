/* 판이 끝난 뒤 화면: 결과, 투자 행동 리포트, 매매일지, 이번 판에 나온 용어.
   Game.tsx에서 옮겼습니다(2026-11). 옮기기만 했고 동작은 그대로입니다. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ClientMsg, PredictionTrendRow, ReplayMoment, RoomView, Side, StockCode } from '../../../shared/types';
import { MIN_PREDICTIONS, roomLabel } from '../../../shared/rules';
import {seriesCaption} from '../../../shared/friends';
import { PLACEMENTS } from '../../../shared/ranking';
import { BetaFeedback } from '../BetaFeedback';
import { observe } from '../beta';
import {CareerResult} from '../Career';
import {ChallengeButton,FriendLabel,Inbox,inviteOnArrival,Reactions,useRoomFriends,useFriendInbox} from '../FriendsPanel';
import { navigate } from '../App';
import { play, revealTone } from '../fx';
import { buildJournal, journalKey, parseNotes, type JournalEntry } from '../journal';
import { comparePredictions, predictionText } from '../prediction';
import { termById, termsIn } from '../../../shared/glossary';
import { TermLink, useGlossary } from '../glossary/GlossaryContext';
import { rememberArcs, store } from '../net';
import { addRecord, exactReturn, recentPerformance, parseRecords, RECORDS_KEY } from '../recordStore';
import {ExtraRound} from '../ExtraRound';
import {CompareChoices} from '../CompareChoices';
import {Reflection} from '../Reflection';
import {SeasonNotebook,seasonReplay} from '../SeasonNotebook';
import {partialSale,profitParts,roundTrip,reconciledRound,tradeExplanation} from '../decision';
import { finishMoment } from '../finishMoment';
import { BreakdownPanel, Confetti, dir, Disclaimer, pct, pctBp, PriceChart, signedWon, StockAvatar, won } from '../ui';
import { lessonLink, SectorBoard, Sheet } from './parts';

export function BehaviorReport({ metrics, solo }: { metrics: NonNullable<RoomView['report']>['metrics']; solo: boolean }) {
  const relevant = metrics.filter(m => !solo || m.key !== 'herding');
  if(!relevant.length)return null;
  const shown = relevant.filter(m => m.available), missing = relevant.filter(m => !m.available);
  return (
    <section className="sec">
      <h2 className="h">내 투자 행동 리포트</h2>
      <p className="hint">이번 판에서 관찰한 행동만 설명합니다.</p>
      <div className="metrics">{shown.map(m => (
        <div className="metric" key={m.key}>
          <h3>{m.title}</h3>
          <p className="metric-val">{m.value}</p>
          <p>{m.text}</p>
          <details><summary>계산 방법</summary><p className="hint">{m.formula} · 필요한 관찰 수: {m.minObservations}</p></details>
        </div>
      ))}</div>
      {missing.length > 0 && <details className="more"><summary>기록이 더 필요한 지표 {missing.length}개</summary>
        {missing.map(m => <p key={m.key}>{m.title} · {m.minObservations}</p>)}
      </details>}
      {solo && <p className="hint">군집 행동은 다른 사람과 함께하는 친구 대전에서 확인할 수 있어요.</p>}
    </section>
  );
}

/** 라운드별 예측 정답률(참가자 전체 합계). 판을 하며 단서 읽기가 나아졌는지 보는 자료입니다. 예측이 하나도 없으면 감춥니다 */
export function PredictionTrend({ rows, big = false }: { rows?: PredictionTrendRow[]; big?: boolean }) {
  if (!rows || !rows.some(r => r.total > 0)) return null;
  const rate = (r: PredictionTrendRow) => r.total ? Math.round(r.correct / r.total * 100) : null;
  return (
    <section className={big ? 'd-trend' : 'sec trend'} aria-label="라운드별 예측 정답률">
      <h2 className="h">라운드별 예측 정답률</h2>
      <ol className="trend-bars">{rows.map(r => {
        const p = rate(r);
        return <li key={r.round}>
          <span className="num">{r.round}R</span>
          <span className="trend-bar" aria-hidden="true"><i style={{ width: `${p ?? 0}%` }} /></span>
          <span className="num">{p === null ? '예측 없음' : `${p}% (${r.correct}/${r.total})`}</span>
        </li>;
      })}</ol>
      <p className="hint">첫 뉴스의 결과를 맞힌 비율이에요. 세 명 이상이 답한 라운드만 보여 드려요.</p>
    </section>
  );
}

function PredictionReview({ view, entries, onReview }: { view: RoomView; entries: JournalEntry[]; onReview: (e: JournalEntry) => void }) {
  const predictions = view.report?.predictions;
  if (!predictions?.length) return null;
  const hits = predictions.filter(p => p.correct).length;
  const selected = predictions.flatMap(p => p.confidence == null ? [] : [p.confidence]);
  const average = selected.length ? Math.round(selected.reduce((sum, c) => sum + c, 0) / selected.length) : null;
  return <details className="prediction-review">
    <summary>내 예측 복기 · 전체 예측 {predictions.length}개 중 {hits}개 적중</summary>
    {average !== null && <p>확신도를 표시한 예측 {selected.length}개의 평균 확신도는 {average}%예요.</p>}
    {view.totalRounds < MIN_PREDICTIONS && <p className="hint">짧은 판에서는 선택과 실제 결과를 라운드별로 비교해 보세요.</p>}
    {view.totalRounds >= MIN_PREDICTIONS && selected.length < MIN_PREDICTIONS && <p className="hint">이 판에서 확신도를 직접 고른 예측은 {selected.length}건이에요. 한 판에 {MIN_PREDICTIONS}건부터 정답률과 비교해요.</p>}
    <ol>{predictions.map(p => {
      const news = view.news.find(n => n.round === p.round)?.cards[0];
      if (!news?.result) return null;
      const code = news.card.targets[0];
      const stock = view.stocks.find(s => s.code === code);
      const day = stock?.history.find(h => h.round === p.round);
      const impact = news.result.impacts.find(i => i.code === code);
      const trades = entries.filter(e => e.round === p.round && e.code === code);
      const first = trades[0];
      return <li key={p.round}>
        <b>{p.round}R · {p.correct ? '정답' : '오답'} · {news.card.headline}</b>
        <p>내 선택 {predictionText[p.choice]} · {p.confidence == null ? '확신도 미선택' : `확신도 ${p.confidence}%`}</p>
        <p>결과 <strong>{predictionText[news.result.verdict]}</strong></p>
        <p className="hint">시장 기대 · {news.card.expectation}</p>
        <p className="hint">확인된 사실 · {news.card.facts}</p>
        <p className="hint">단서 · {news.card.clue}</p>
        <p className="hint">실제 · {news.result.actual}</p>
        {stock && day && <>
          <p className="review-impact"><b>{stock.name}</b> · 사건 영향 {pctBp(impact?.bp ?? 0)} · 전체 등락 {pctBp(day.changeBp)}</p>
          {impact && <p className="hint">{impact.reason}</p>}
          {first ? trades.map((trade,i)=><button key={i} type="button" className="link" onClick={() => onReview(trade)}>
            {trades.length > 1 ? `내 거래 ${trades.length}건 중 ${i+1}번째 ` : '내 '}{trade.side === 'buy' ? '매수' : '매도'} {trade.qty}주 · {won(trade.price)} · 봉으로 복습
          </button>) : <p className="hint">이 라운드에 이 종목 거래 없음</p>}
        </>}
        {!p.correct && <button className="link" onClick={() => navigate(lessonLink(view, code, p.round))}>기대와 주가 수업 다시 풀기</button>}
      </li>;
    })}</ol>
  </details>;
}

function CandleQuiz({ entry, open, close }: { entry: JournalEntry; open: number; close: number }) {
  const [answer, setAnswer] = useState<number | null>(null);
  const direction = Math.sign(close - open);
  const diff = close - entry.price;
  return <div className="candle-quiz">
    <b>{entry.round}R 봉의 종가는 시가보다 어땠나요?</b>
    <div className="seg">{['낮아요', '같아요', '높아요'].map((label, i) =>
      <button key={label} aria-pressed={answer === i - 1} onClick={() => setAnswer(i - 1)}>{label}</button>)}</div>
    {answer !== null && <div role="status">
      <b>{answer === direction ? '맞았어요' : '다시 살펴보세요'} · {direction > 0 ? '양봉' : direction < 0 ? '음봉' : '시가와 종가가 같아요'}</b>
      <p>시가 {won(open)} → 종가 {won(close)} ({signedWon(close - open)})</p>
      <p>내 {entry.side === 'buy' ? '매수' : '매도'} {entry.qty.toLocaleString('ko-KR')}주 × {won(entry.price)}</p>
      <p>내 {entry.side === 'buy' ? '매수가' : '매도가'}는 {diff === 0 ? '종가와 같아요.' : `종가보다 주당 ${won(Math.abs(diff))} ${diff > 0 ? '낮았어요.' : '높았어요.'}`}</p>
      <p className="hint">봉은 시가와 종가를 비교해요. 내 손익은 매수 원가와 거래 비용까지 반영해요.</p>
    </div>}
  </div>;
}

/** 이미 정산한 종목 한 개의 손익과 같은 라운드에 내린 판단을 함께 복기한다. */
type OpenMoment=(code:StockCode,round:number)=>void;
function TurningPoint({view,onOpen}:{view:RoomView;onOpen:OpenMoment}){
  const {swing,moment}=view.report??{};
  const answer=view.report?.predictions.find(p=>p.round===moment?.round);
  const contrast=moment&&answer&&(answer.correct?moment.won<moment.fees:moment.won>moment.fees);
  const same=swing&&swing.code===moment?.code&&swing.round===moment.round;
  if(!swing&&!moment)return null;
  const primary=swing??moment!;
  return <section className="sec turning-point" aria-label="이번 판의 결정적인 순간">
    <h2 className="h">이번 판의 결정적인 순간</h2>
    {swing&&<p>평가액 변화가 가장 큰 {swing.round}라운드 · <b>{signedWon(swing.delta)}</b></p>}
    <MomentDetail view={view} m={primary} onOpen={onOpen}/>
    {swing&&moment&&contrast&&!same&&<div className="contrast-moment">
      <h3 className="h small">예측과 손익이 엇갈린 순간</h3>
      <MomentDetail view={view} m={moment} onOpen={onOpen}/>
    </div>}
  </section>;
}

function MomentDetail({view,m,onOpen}:{view:RoomView;m:ReplayMoment;onOpen:OpenMoment}){
  const answer=view.report?.predictions.find(p=>p.round===m.round);
  const news=view.news.find(n=>n.round===m.round)?.cards[0];
  const stock=view.stocks.find(s=>s.code===m.code);
  const day=stock?.history.find(h=>h.round===m.round);
  if(!stock||!day)return null;
  const linked=news?.result&&news.card.targets[0]===m.code;
  const trades=view.portfolio?.fillLog.filter(f=>f.code===m.code&&f.round===m.round)??[];
  const bought=trades.reduce((n,f)=>n+(f.side==='buy'?f.qty:0),0);
  const sold=trades.reduce((n,f)=>n+(f.side==='sell'?f.qty:0),0);
  const start=m.qty-bought+sold;
  const parts=partialSale(m,day,trades);
  const net=m.won-m.fees;
  const why=net<0&&m.won>=0
    ? (m.won===0?'주식 손익은 0원이고 거래 비용만 나갔어요.':'주식으로 번 금액보다 거래 비용이 컸어요.')
    : !trades.length?'보유한 주식은 가격이 움직인 만큼 평가액이 달라져요.'
    : m.qty===0?'마감 전에 모두 팔아 이후 가격 변화는 손익에 포함되지 않아요.'
    : !sold&&!start&&trades.length===1
      ? `매수가 ${won(trades[0].price)} → 종가 ${won(day.closePrice)}`
      : '매매 대금과 마감 때 남은 주식의 평가액을 함께 계산해요.';
  return <>
    <div className="moment-title"><b>{m.round}라운드 · {stock.name}</b>
      {linked&&answer&&<span className="chip">예측 {answer.correct?'적중':'오답'}</span>}</div>
    {linked&&answer&&<p>내 선택 · {predictionText[answer.choice]}</p>}
    {linked&&<p>시장 기대 · {news.card.expectation}<br/>실제 · {news.result!.actual}</p>}
    <div className="moment-money">
      <p>{trades.length
        ? <>시작 {start}주{bought>0&&<> · 매수 {bought}주</>}{sold>0&&<> · 매도 {sold}주</>} · 마감 {m.qty}주</>
        : <>이전부터 보유한 {m.qty}주 · 이번 라운드 거래 없음</>}</p>
      <p>주식 손익 {signedWon(m.won)} · 비용 {won(m.fees)}</p>
      <b>이 종목 순손익 <span className={dir(net)}>{signedWon(net)}</span></b>
    </div>
    {parts?<p className="sale-parts">판 {parts.soldQty}주 {signedWon(parts.sold)} · 마감에 남은 {m.qty}주 {signedWon(parts.held)}<br/>
      <small>비용을 빼기 전이에요. {parts.start>0&&'이전 보유분은 이번 라운드 시작 가격을 기준으로 해요.'}</small></p>
      :<p>{why}</p>}
    <button className="ghost blue" onClick={()=>onOpen(m.code,m.round)}>{linked?'당시 뉴스와 차트 보기':'체결과 차트 보기'}</button>
  </>;
}

function DecisionReplay({view}:{view:RoomView}){
  const result=profitParts(view);
  if(!result)return null;
  if(!result.traded)return <p className="decision-replay">체결 없이 마쳐 내 잔고는 그대로예요.</p>;
  const pair=roundTrip(view);
  const split=reconciledRound(view.lastResult);
  const contrast=pair&&tradeExplanation(pair);
  const summary=<>{contrast&&<><b>{contrast}</b><br/></>}내 주식 손익 {signedWon(result.price)}
    {result.dividends!==0&&<> · 배당 {won(result.dividends)}</>} · 비용 {won(result.costs)} → <b>{signedWon(result.total)}</b></>;
  if(!pair&&!split)return <p className="decision-replay">{summary}</p>;
  return <details className="decision-replay">
    <summary>{summary}</summary>
    {pair?<p>{pair.buy.round}라운드 · {pair.name} {pair.buy.qty}주를 {won(pair.buy.price)}에 사서 발표 전에 {won(pair.sell.price)}에 모두 팔았어요. 이후 가격은 손익에 반영되지 않았어요.</p>
      :split&&<p>마지막 라운드 · {split.best.name} {signedWon(split.best.won)} · {split.worst.name} {signedWon(split.worst.won)} · 비용 포함 전체 {signedWon(view.lastResult!.delta)}</p>}
    <p className="hint">비용은 이번 판 수수료와 거래세의 합이에요.</p>
  </details>;
}

function SwingSummary({view}:{view:RoomView}){
  const swing=view.report?.swing;
  if(!swing)return null;
  return <p className="swing-summary">결정적인 순간 · {swing.round}라운드 전체 <b className={dir(swing.delta)}>{signedWon(swing.delta)}</b></p>;
}

function DuelSummary({view,gap}:{view:RoomView;gap:number}){
  const shared=view.duel?.other;
  const score=shared&&comparePredictions(view.report?.predictions??[],shared);
  const parts=profitParts(view);
  const pair=roundTrip(view);
  return <div className="duel-summary">
    {parts?.traded&&<p>{pair&&<>발표 전 전량 매도 · </>}주식 {signedWon(parts.price)}
      {parts.dividends!==0&&<> · 배당 {won(parts.dividends)}</>} · 비용 {won(parts.costs)}</p>}
    {score&&<p role="status">{score.total
      ? <>예측 {score.winner} ({score.a} 대 {score.b} · 공통 {score.total}문제)</>
      : '함께 답한 문제가 없어요.'} · 평가액 {gap>0?'나 승리':gap<0?'친구 승리':'무승부'}</p>}
    <button className="link" onClick={()=>{
      const target=document.querySelector<HTMLElement>('.compare-choices');
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:'start'});
    }}>{score?'예측 비교 자세히 보기':view.duel?.requested?'친구가 예측 비교를 요청했어요':'예측 비교로 이동'}</button>
  </div>;
}

function Duel({view,peers,children,extra}: {view: RoomView;extra?:React.ReactNode;peers:ReturnType<typeof useRoomFriends>;children?:React.ReactNode}) {
  const people = view.leaderboard.filter(r => r.kind === 'human');
  const me = people.find(r => r.playerId === view.you.id);
  if (!me || people.length < 2 || view.operated || view.mode !== 'friend') return null;
  const ahead = people.filter(r => r.value > me.value);
  const tied = people.filter(r => r.value === me.value).length > 1;
  const rival = ahead.at(-1) ?? people.find(r => r !== me)!;
  const gap = me.value - rival.value;
  if (view.ranked) return <p className="hint">상대 {people.length-1}명 중 {people.filter(r=>r.value < me.value).length}명을 이겼어요. {ahead.length ? `바로 위와 ${won(-gap)} 차이예요.` : '평가액 순위로 점수를 정해요.'}</p>;
  const peer=people.length===2?peers.find(f=>f.playerId===rival.playerId):undefined;
  if(peer?.games){
    const {wins,draws,losses}=peer.games;
    const verdict=peer.revenge?'복수 성공':gap>0?'맞대결 승리':gap<0?'맞대결 패배':'무승부';
    return <div className="duel direct">
      <strong>{verdict}</strong>
      {children}
      <p><FriendLabel friend={peer}/> 님과 {gap?won(Math.abs(gap))+' 차이':'동점'}</p>
      {tied&&extra}
      {view.report&&<DuelSummary view={view} gap={gap}/>}
      <SwingSummary view={view}/>
      <small>친구 2명 중 {tied?'공동 ':''}{ahead.length+1}위</small>
      {peer.lastGame?.series&&<p className="series-score">{seriesCaption(peer.lastGame.series)}</p>}
      <p>상대 전적 · {wins}승 {draws}무 {losses}패</p>
    </div>;
  }
  return <div className="duel"><strong>친구 {people.length}명 중 {tied && '공동 '}{ahead.length+1}위</strong>
    <p>{rival.label} 님과 {gap ? <span className="duel-gap">{won(Math.abs(gap))} 차이로 {gap > 0 ? '앞섰어요.' : '뒤졌어요.'}</span> : '동점이에요.'}</p>{tied&&extra}</div>;
}

export function Finished({ view, send, offset=0 }: { view: RoomView; offset?:number; send: (m: ClientMsg) => void }) {
  const peers=useRoomFriends(view);
  const extraPlaying=view.duel?.question&&!view.duel.question.result;
  const direct=peers.length===1&&view.leaderboard.filter(r=>r.kind==='human').length===2;
  const inbox=useFriendInbox(peers.length>0);
  const friendRoom=direct&&view.pace==='quick';
  const incoming=direct&&inbox.data?.friends.some(f=>f.link===peers[0].link&&f.room);
  const extra=direct&&<ExtraRound view={view} send={send} offset={offset}/>;
  const rep = view.report;
  const directReport=direct&&!!peers[0].games;
  const money=rep&&<>
    <p className="num result-money"><span>{won(rep.value)}</span> <b className={dir(rep.returnPct)}>{pct(rep.returnPct)}</b> <span>{signedWon(rep.value - view.startCash)}</span></p>
    {Math.abs(rep.returnPct)>0&&Math.abs(rep.returnPct)<.01&&<details className="hint"><summary>수익률 자세히 보기</summary>{exactReturn(rep.returnPct)} · 시작 {won(view.startCash)}</details>}
  </>;
  const excluded = view.ranked && !view.rating;
  const moment = finishMoment(view);
  const wonMatch = !!moment?.won;
  const [record,setRecord]=useState<ReturnType<typeof recentPerformance>>();
  const right=rep?.predictions?.find(p=>p.correct);
  const rightNews=right&&view.news.find(n=>n.round===right.round)?.cards[0];
  const [open, setOpen] = useState<StockCode | null>(null);
  const [point, setPoint] = useState<number | null>(null);
  const [review, setReview] = useState<JournalEntry | null>(null);
  const entries = useMemo(() => buildJournal(view), [view]);
  const reviewTrade = (e: JournalEntry) => { setReview(e); setOpen(e.code); setPoint(e.round); };
  const requested = useRef(false);
  const inviteLink=useRef<string>();
  // 번개전에서 두 명이 동시에 다시 누르더라도 서버가 만든 같은 다음 방으로 간다.
  const rematch=(link?:string)=>{
    if(requested.current)return;
    requested.current=true;
    inviteLink.current=link;
    send({t:'rematch'});
  };
  useLayoutEffect(() => { window.scrollTo({ top: 0 }); }, [view.code]);
  // 재대전을 요청한 참가자만 이동합니다. 다른 참가자는 복기를 계속할 수 있습니다.
  useEffect(() => {
    if (requested.current && view.nextRoomCode) {
      if(inviteLink.current)inviteOnArrival(view.nextRoomCode,inviteLink.current);
      observe('again',view.code);
      navigate('/room/' + view.nextRoomCode);
    }
  }, [view.nextRoomCode]);
  const stock = open ? view.stocks.find(s => s.code === open)! : null;
  const pointData = stock?.history.find(h => h.round === point);
  const story = review ? undefined : view.news.find(n=>n.round===point)?.cards.find(c=>c.card.targets[0]===open);
  useEffect(() => { if (rep) play(wonMatch ? 'win' : revealTone(rep.returnPct)); }, [!!rep]); // eslint-disable-line react-hooks/exhaustive-deps
  /* 끝난 판을 이 기기의 개인 기록에 한 번만 남깁니다. */
  useEffect(() => {
    if (!rep || view.you.role !== 'player' || view.ranked || view.career) return;
    const humans = view.leaderboard.filter(l => l.kind === 'human');
    const rec = { code: view.code, mode: view.mode, at: Date.now(), rank: rep.rank, players: view.leaderboard.length, returnPct: rep.returnPct, fees: rep.fees,
      soloFirst:wonMatch, bestHuman: view.mode === 'friend' && humans.length > 1 && !humans.some(h => h.value > rep.value) };
    const list=addRecord(parseRecords(store.get(RECORDS_KEY)),rec);
    store.set(RECORDS_KEY, JSON.stringify(list));
    const stats=recentPerformance(list);
    setRecord({...stats,raised:stats.raised&&list[0]?.code===view.code});
  }, [rep, view.code, view.mode, view.ranked, view.you.id, view.you.role, view.leaderboard]);
  /* 이번 판 사건을 적어 두어 다음 판에 같은 이야기가 또 나오지 않게 합니다. */
  useEffect(() => { if (view.arcIds && !view.career) rememberArcs(view.arcIds); }, [view.arcIds]);
  /* 내 평가액. 순위표에 "나와 얼마 차이"를 붙이는 데 씁니다 */
  const myValue = view.leaderboard.find(l => l.playerId === view.you.id)?.value ?? null;
  return (
    <main className="final">
      <section className="sec final-head">
        <div className="home-head final-nav">
          <p className="course">{view.pace==='quick'?'번개전':view.pace==='season'?'시즌 특집':view.rankPractice?'랭크 모의전 · 배치 제외':view.career?'커리어 '+view.career+'단계':view.ranked ? '랭크 대전' : roomLabel(view.mode, view.operated)} · {view.totalRounds}라운드 끝</p>
          <button className="link" onClick={() => navigate('/')}>처음으로</button>
        </div>
        {wonMatch && <Confetti />}
        {rep && excluded ? <>
          <h1 className="rank-big">랭크 집계 제외</h1>
          <p>{view.participated ? '참여한 상대가 없어요.' : '예측·주문·관망 기록이 없어요.'} 점수와 배치 판수는 그대로예요.</p>
        </> : rep ? <>
          <div className={`trophy${wonMatch ? ' shine' : ''}`} aria-hidden="true"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke={wonMatch ? 'var(--gold)' : 'var(--faint)'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" /></svg></div>
          {!view.ranked && <Duel view={view} peers={peers} extra={!view.duel?.question&&extra}>{money}</Duel>}
          <h1 className={direct?"rank-big secondary-rank":"rank-big pop"}>{!view.ranked && view.mode === 'friend' && !view.operated ? '전체 ' : ''}{view.leaderboard.length}명 중 {view.leaderboard.filter(r => r.rank === rep.rank).length > 1 && '공동 '}{rep.rank}위</h1>
          {!directReport&&<>{money}<SwingSummary view={view}/><DecisionReplay view={view}/></>}
          {moment && <div className={'match-moment'+(wonMatch?' gold':'')} role="status">
            {moment.headline && <strong>{moment.headline}</strong>}
            {moment.detail && <span>{moment.detail}</span>}
          </div>}
          {view.rating && <p className="hint strong">시즌 {view.rating.season} · {view.rating.games < PLACEMENTS ? `배치 ${view.rating.games}/${PLACEMENTS} · ` : ''}
            {view.rating.points}점 ({view.rating.delta > 0 ? '+' : ''}{view.rating.delta}점)</p>}
          {view.rating?.comparisons && <details><summary>상대별 점수 근거</summary>
            {view.rating.comparisons.map((c,i)=><p key={i}>{c.label} · {c.outcome} · {c.change>0?'+':''}{c.change}점</p>)}
            <small>상대와의 기존 점수 차이로 가중치를 정하고 배치 중에는 두 배를 적용합니다. 전체 합계에서 반올림하고 최저점은 0점입니다.</small>
          </details>}
          {view.rating?.draw
            ? <p className="hint">참여자 전원이 동점이라 배치·시즌 판수와 점수는 그대로예요.</p>
            : view.ranked && <Duel view={view} peers={peers} />}
        </> : <h1 className="rank-big">결과 발표</h1>}
        {view.ranked && view.leaderboard.length < view.humanCount && <p className="hint">미참여 {view.humanCount-view.leaderboard.length}명은 순위에서 제외했어요.</p>}
      </section>
      {view.career&&<CareerResult code={view.code}/>}
      {peers.length>0&&<Inbox feed={inbox}/>}
      {rep&&view.duel?.question&&extra}
      <div className="final-actions">
        {directReport&&!incoming&&!extraPlaying&&!view.nextRoomCode&&
          <ChallengeButton friend={peers[0]} short rematch={friendRoom?()=>rematch(peers[0].link):undefined}/>}
        {view.rankPractice ? <button className="ghost" onClick={()=>navigate('/rank')}>상대 다시 찾기</button> : view.career?null:view.ranked ? <><button className="ghost" onClick={() => navigate('/profile')}>내 프로필</button>
          <button className="cta" onClick={() => navigate('/rank')}>새 상대 찾기</button></> :
          <button className="ghost" onClick={() => navigate('/records')}>내 기록</button>}
        {view.ranked || view.career || incoming || extraPlaying ? null : view.nextRoomCode
          ? <button className={friendRoom?'ghost':'cta'} onClick={() => { observe('again',view.code); navigate(`/room/${view.nextRoomCode}`); }}>
              {friendRoom?'친구가 만든 방 입장':'다음 판으로'}
            </button>
          : view.operated
            ? <p className="hint full" style={{ textAlign: 'center' }}>운영자가 다음 판을 열면 여기에 입장 버튼이 나타납니다.</p>
            : rep && !(direct&&view.pace==='quick') && <button className="cta" onClick={() => rematch()}>{view.mode === 'solo' ? seasonReplay(view) : '같은 멤버로 한 판 더'}</button>}
        {friendRoom&&view.nextRoomCode&&!extraPlaying&&!incoming&&<p className="hint full join-note">초대를 거절해도 친구 방이 열려 있으면 따로 입장할 수 있어요.</p>}
        {view.seasonBookWeek!=null&&<SeasonNotebook view={view}/>}
        <PredictionReview view={view} entries={entries} onReview={reviewTrade} />
      </div>
      {!excluded&&(rep?.swing||rep?.moment)&&<details className="review-details">
        <summary>결정적인 순간 자세히 보기</summary>
        {directReport&&<DecisionReplay view={view}/>}
        <TurningPoint view={view} onOpen={(code,round)=>{setReview(null);setOpen(code);setPoint(round);}}/>
      </details>}
      {direct&&rep&&<CompareChoices view={view} peer={peers[0]} send={send}/>}
      <Reactions view={view} send={send}/>
      <Reflection view={view}/>
      {record&&<section className="sec finish-progress">
        <h2 className="h">이 기기 최근 50판 · 일반전</h2>
        <p>{record.raised?'최고 수익률 경신':'최고 수익률'} {pct(record.best)}{record.winRun>0&&' · 단독 1위 '+record.winRun+'연승'}</p>
        {right&&rightNews?.result&&<p className="hint">{right.round}라운드에 맞힌 판단 · 시장 기대 {rightNews.card.expectation} → {rightNews.result.actual}</p>}
      </section>}
      {!view.operated && <BetaFeedback area="result" />}
      {rep && <BehaviorReport metrics={view.totalRounds<MIN_PREDICTIONS?rep.metrics.filter(m=>m.available):rep.metrics} solo={view.mode === 'solo'} />}
      <section className="sec tight">
        <ol className="rank-list">{view.leaderboard.map(l => {
          const me = l.playerId === view.you.id;
          const friend=peers.find(f=>f.playerId===l.playerId);
          /* 내 평가액과의 차이. "3위"보다 "2위와 38만 원 차이"가 와닿습니다 */
          const gap = myValue === null || me ? null : l.value - myValue;
          return <li key={l.playerId} className={me ? 'me' : ''}>
            <span className={`r${l.rank === 1 ? ' first' : ''}`}>{l.rank}</span>
            <span className="who"><b>{me ? `나 · ${l.label}` : friend?<FriendLabel friend={friend}/>:l.label}</b>{l.npcRule
              ? <small>{l.npcRule}</small>
              : gap !== null && <small className="gap">나와 {signedWon(gap)}</small>}</span>
            <span className={`ret ${dir(l.returnPct)}`}>{pct(l.returnPct)}</span>
          </li>;
        })}</ol>
      </section>
      {rep && <TradeJournal view={view} entries={entries} fees={rep.fees} fallback={rep.majorTrades} onReview={reviewTrade} />}
      {rep && rep.judgments.length > 0 && <section className="sec"><h2 className="h">내 판단 기록</h2><ul className="list">{rep.judgments.map((j, i) => <li key={i}><span>{j.title}<small>{j.choice} · {j.concept}</small></span></li>)}</ul></section>}
      <PredictionTrend rows={view.predictionTrend} />
      <GameTerms view={view} />
      <section className="sec tight">
        <div className="list-head"><span>종목 그래프 다시 보기</span><span>처음 대비</span></div>
        <SectorBoard stocks={view.stocks} defaultOpen={new Set()} pinned={[]} summary={b => { const r = b.stocks.reduce((a, s) => a + (s.price / s.startPrice - 1) * 100, 0) / b.stocks.length; return <small className={dir(r)}>평균 {pct(r)}</small>; }}
          renderRow={s => <button key={s.code} className="row" onClick={() => { setOpen(s.code); setPoint(s.history[s.history.length - 1]?.round ?? null); }}><StockAvatar code={s.code} name={s.name} /><span className="row-main"><b>{s.name}</b><small>{s.sector}</small></span><span className="row-price"><b className="num">{s.price.toLocaleString('ko-KR')}원</b><small className={dir(s.price - s.startPrice)}>{pct((s.price / s.startPrice - 1) * 100)}</small></span></button>} />
      </section>
      {stock && <Sheet title={stock.name} onClose={() => { setOpen(null); setReview(null); }}>
        <PriceChart stock={stock} totalRounds={view.totalRounds} selected={point} onSelect={setPoint} fills={view.portfolio?.fillLog}/>
        {story?.result&&<section className="moment-news">
          <b>{story.card.headline}</b>
          <p>{point}라운드 시장 기대 · {story.card.expectation}</p>
          <p>당시 단서 · {story.card.clue}</p>
          <p>실제 · {story.result.actual}</p>
        </section>}
        {review && pointData && review.round === point && <CandleQuiz entry={review} open={pointData.basePrice} close={pointData.closePrice} />}
        {pointData && <BreakdownPanel b={pointData} />}
        <Disclaimer />
      </Sheet>}
      {!stock && <Disclaimer />}
    </main>
  );
}

/** 매매일지: 내 체결마다 그 라운드 뉴스, 종가 기준 결과, 내 메모를 나란히 보여 줍니다. 메모는 이 기기에만 저장합니다. */
export function TradeJournal({ view, entries, fees, fallback, onReview }: { onReview: (entry: JournalEntry) => void; view: RoomView; entries: JournalEntry[]; fees: number; fallback: { round: number; name: string; side: Side; qty: number; price: number }[] }) {
  const [notes, setNotes] = useState(() => parseNotes(store.get(journalKey(view.code))));
  const [editing, setEditing] = useState<string | null>(null);
  const save = (key: string, text: string) => {
    const next = { ...notes, [key]: text.slice(0, 200) };
    if (!text.trim()) delete next[key];
    setNotes(next); store.set(journalKey(view.code), JSON.stringify(next));
  };
  const good = entries.filter(e => e.verdict === 'good').length, bad = entries.filter(e => e.verdict === 'bad').length;
  const label = (k: string, t: 'stop' | 'take' | null) => t === 'stop' ? '손절' : t === 'take' ? '익절' : k === 'limit' ? '지정가' : '시장가';
  if (!view.portfolio) return (
    <section className="sec">
      <h2 className="h">주요 거래 <small className="hint">· 수수료·세금 {won(fees)}</small></h2>
      {fallback.length ? <ul className="list">{fallback.map((t, i) => <li key={i}><span>{t.round}라운드 {t.name}<small>{t.side === 'buy' ? '매수' : '매도'} {t.qty.toLocaleString('ko-KR')}주 · {won(t.price)}</small></span></li>)}</ul> : <p className="hint">이번 판에는 거래가 없었습니다.</p>}
    </section>
  );
  return (
    <section className="sec journal">
      <h2 className="h"><TermLink id="trading-journal">매매일지</TermLink> <small className="hint">· 거래 {entries.length}건 · 수수료·세금 {won(fees)}</small></h2>
      {entries.length === 0 ? <p className="hint">이번 판에는 거래가 없었습니다.</p> : <>
        <p className="hint">체결가를 그 라운드 종가와 비교했어요. 유리 {good}건 · 불리 {bad}건. 다음 판을 위해 이유를 한 줄 남겨 보세요.</p>
        <ol className="journal-list">{entries.map(e => (
          <li key={e.key} className="journal-item">
            <div className="journal-top">
              <span className={`side-tag ${e.side}`}>{e.side === 'buy' ? '매수' : '매도'}</span>
              <b>{e.round}R · {e.name}</b>
              <small className="hint">{label(e.kind, e.trigger)} · {e.qty.toLocaleString('ko-KR')}주 · {won(e.price)}</small>
            </div>
            {e.headline && <p className="journal-news">라운드 관련 뉴스 · {e.headline}</p>}
            {e.close !== null && e.afterBp !== null && <p className="journal-after">
              그 라운드 종가 {won(e.close)} → <b className={e.verdict === 'good' ? 'up' : e.verdict === 'bad' ? 'down' : 'flat'}>{e.verdict === 'good' ? '유리' : e.verdict === 'bad' ? '불리' : '비슷'} {pctBp(e.afterBp)}</b>
            </p>}
            {e.close !== null && <button className="link" onClick={() => onReview(e)}>{e.round}R 봉으로 복습</button>}
            {editing === e.key
              ? <textarea className="journal-note" aria-label={`${e.round}라운드 ${e.name} 메모`} maxLength={200} rows={2} autoFocus defaultValue={notes[e.key] ?? ''}
                  placeholder="왜 샀는지·팔았는지, 다음엔 어떻게 할지" onBlur={ev => { save(e.key, ev.target.value); setEditing(null); }} />
              : <button className="link journal-memo" onClick={() => setEditing(e.key)}>{notes[e.key] ? `메모: ${notes[e.key]}` : '+ 메모 남기기'}</button>}
          </li>
        ))}</ol>
        <p className="hint">종가 비교는 그 라운드 하나만 본 결과입니다. 길게 보면 달라질 수 있어요.</p>
      </>}
    </section>
  );
}

/** 이번 판 뉴스·돌발 카드에 나온 용어를 모아 복습하게 합니다. 열어 본 용어는 ✓로 표시합니다. */
export function GameTerms({ view }: { view: RoomView }) {
  const { open, seen } = useGlossary();
  /* 모든 뉴스 카드에 '시장의 기대치' 칸이 있으므로 항상 맨 앞에 넣습니다. */
  const ids = useMemo(() => termsIn([
    '시장의 기대치',
    ...view.news.flatMap(r => r.cards.flatMap(c => [c.card.headline, c.card.facts, c.card.expectation, c.card.remaining, c.card.clue,
      ...(c.result ? [c.result.actual, c.result.gap, c.result.concept, ...c.result.impacts.map(i => i.reason)] : [])])),
    ...(view.report?.judgments.map(j => j.concept) ?? [])
  ]), [view.news, view.report]);
  if (!ids.length) return null;
  const learned = ids.filter(id => seen.has(id)).length;
  return (
    <section className="sec game-terms">
      <h2 className="h">이번 판에 나온 용어</h2>
      <p className="hint">{ids.length}개 중 {learned}개를 열어 봤어요. 눌러서 뜻을 확인하세요.</p>
      <div className="term-chips">{ids.map(id => <button key={id} className={`term-chip${seen.has(id) ? ' seen' : ''}`} onClick={() => open(id)}>{termById.get(id)!.term}</button>)}</div>
      <button className="ghost blue" onClick={() => navigate(`/glossary?quiz=1&pool=${ids.join(',')}`)}>이 용어들로 퀴즈 5문제</button>
    </section>
  );
}
