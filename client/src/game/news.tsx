/* 뉴스·사건 화면: 뉴스 카드, 속보 알림, 돌발 카드와 결과 창, VI·발표 일정·배당 안내, 라운드 결과.
   Game.tsx에서 옮겼습니다(2026-11). 옮기기만 했고 동작은 그대로입니다. */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { CardView, ClientMsg, NewsCard, NewsResult, RoomView, StockCode, StockView } from '../../../shared/types';
import {Reflection} from '../Reflection';
import {SeasonNotebook} from '../SeasonNotebook';
import { navigate } from '../App';
import { FriendLabel, useRoomFriends } from '../FriendsPanel';
import { buzz, play } from '../fx';
import { Rich, TermLink } from '../glossary/GlossaryContext';
import { arrow, bpText, CandleReplay, Confetti, dir, Disclaimer, pct, pctBp, signedWon, StockAvatar, won } from '../ui';
import { intradayBp } from '../live';
import { CONFIDENCES } from '../../../shared/rules';
import { lessonLink, Sheet } from './parts';
import { choices, crowdStats, predictionText } from '../prediction';

export function NewsBody({ card, result, compact = false, action, question }: { card: NewsCard; result: NewsResult | null; compact?: boolean; action?: React.ReactNode; question?: React.ReactNode }) {
  // 단서 해석의 전제인 수량·가격과 시즌 특집의 사실은 예측 전에 노출한다.
  const showFacts=card.arcTitle.startsWith('시즌 특집')||/\d/.test(card.facts);
  if (compact) return (
    <article className="news">
      <p className="news-meta">{card.breaking ? <span className="chip alert">{breakingTag(card)}</span> : <span className="chip">이번 뉴스</span>}<span className="chip soft">{card.arcTitle}</span></p>
      <h2 className="headline"><Rich text={card.headline} /></h2>
      <dl className="facts">
        <dt><TermLink id="expectation">시장 기대</TermLink></dt><dd className="expect"><Rich text={card.expectation} /></dd>
        {showFacts&&<><dt>사실</dt><dd><Rich text={card.facts}/></dd></>}
        <dt>단서</dt><dd><Rich text={card.clue} /></dd>
      </dl>
      {question}
      <details className="more"><summary>{showFacts?'자세히 · 남은 변수':'자세히: 확인된 사실 · 남은 변수'}</summary>
        <dl className="facts">{!showFacts&&<><dt>확인된 사실</dt><dd><Rich text={card.facts} /></dd></>}<dt>남은 변수</dt><dd><Rich text={card.remaining} /></dd></dl>
      </details>
      {action}
    </article>
  );
  return (
    <article className="news">
      <p className="news-meta">{card.breaking && <span className="chip alert">{breakingTag(card)}</span>}<span className="chip soft">{card.arcTitle}</span></p>
      <h2 className="headline"><Rich text={card.headline} /></h2>
      <dl className="facts">
        <dt>확인된 사실</dt><dd><Rich text={card.facts} /></dd>
        <dt><TermLink id="expectation">시장의 기대치</TermLink></dt><dd className="expect"><Rich text={card.expectation} /></dd>
        <dt>아직 남은 변수</dt><dd><Rich text={card.remaining} /></dd>
        <dt>주문 전 단서</dt><dd><Rich text={card.clue} /></dd>
      </dl>
      {result && <div className="result">
        <dl className="facts">
          <dt>실제 결과</dt><dd className="actual"><Rich text={result.actual} /></dd>
          <dt>기대와의 차이</dt><dd><Rich text={result.gap} /></dd>
          <dt>기업별 영향 이유</dt><dd><ul className="impact">{result.impacts.map((i, k) => <li key={k}><span className={dir(i.bp)}>{i.code} {arrow(i.bp)} {pctBp(i.bp)}</span> <Rich text={i.reason} /></li>)}</ul></dd>
          <dt>배운 점</dt><dd><Rich text={result.concept} /></dd>
        </dl>
      </div>}
    </article>
  );
}
export function CurrentNews({ view, onOpen, send }: { view: RoomView; onOpen?: (code: StockCode) => void; send?: (m: ClientMsg) => void }) {
  const now = view.news[view.news.length - 1];
  if (!now) return null;
  return <div className="panel">{now.cards.map(({ card }, i) => {
    const stock = onOpen ? view.stocks.find(s => s.code === card.targets[0]) : null;
    const question = i === 0 && send && view.prediction?.open && <Predict view={view} send={send} />;
    return <NewsBody key={card.stageId} card={card} result={null} compact
      question={view.phase === 'news' && question}
      action={<>
        {stock && onOpen && <button className="ghost blue" onClick={() => onOpen(stock.code)}>{stock.name} 종목 보기</button>}
        {view.phase === 'trade' && question}
      </>} />;
  })}
  </div>;
}
/** 주가 방향과 분리해 첫 뉴스의 첫 회사에 대한 기대 대비 결과를 묻습니다. */
export function Predict({ view, send }: { view: RoomView; send: (m: ClientMsg) => void }) {
  const p = view.prediction!;
  const pick = (choice: NonNullable<typeof p.choice>, confidence: number | null) => send({ t: 'predict', choice, confidence });
  const cards = view.news.at(-1)!.cards;
  const name = view.stocks.find(s => s.code === cards[0].card.targets[0])?.name;
  return (
    <div className="predict" role="group" aria-label="결과 예측">
      <p className="predict-q"><span className="chip">예측</span>{cards.length > 1 && '첫 번째 뉴스 · '}{name} 결과는?</p>
      <div className="seg predictions">
        {(p.options??choices).map(choice => <button key={choice} aria-label={predictionText[choice]} aria-description={p.scenarios?.[choice]} aria-pressed={p.choice === choice} onClick={() => pick(choice, p.choice === choice ? p.confidence : null)}>
          {p.scenarios?.[choice]?<><span>{p.scenarios[choice]}</span><small>{predictionText[choice]}</small></>:predictionText[choice].split(' ').map(word => <span key={word}>{word}</span>)}
        </button>)}
      </div>
      {p.choice && <div className="seg conf" aria-label="확신도">{CONFIDENCES.map(c =>
        <button key={c} aria-pressed={p.confidence === c} onClick={() => pick(p.choice!, p.confidence === c ? null : c)}>{c === 50 ? '반반' : c === 70 ? '꽤 확신' : '거의 확실'} {c}%</button>)}</div>}
      {view.ranked && !view.participated && <button className="link" onClick={() => send({ t: 'observe', round: view.round })}>이번 장은 관망할게요</button>}
      {view.ranked && <p className="hint" role="status">{view.participated ? '참여 확인 완료 · 이후 나가도 정산됩니다.' : '예측·주문·관망 중 하나를 선택해야 랭크에 반영돼요.'}</p>}
      <p className="hint" role="status">{p.saving ? '예측을 저장하고 있어요.' : p.choice ? '확신도는 선택 사항이에요. 장 마감 전에 바꿀 수 있고 점수에는 영향이 없어요.' : '뉴스 결과를 시장 기대와 비교해 보세요. 주가 등락은 따로 봐요.'}</p>
    </div>
  );
}
/** 결과 시간: 내 예측이 맞았는지와 참가자 전체가 어떻게 골랐는지 */
function PredictResult({ view }: { view: RoomView }) {
  const p = view.prediction, c = view.crowd;
  if (p?.choice && p.correct === null) return <p className="panel hint">이전 버전과 예측 기준이 달라서 이번 답은 정답률에서 제외했어요.</p>;
  const cards = view.news.at(-1)!.cards;
  const verdict = cards[0]?.result?.verdict;
  if (!verdict || (!c && !p?.choice)) return null;
  const stats = c && crowdStats(c);
  const name = view.stocks.find(s => s.code === cards[0].card.targets[0])?.name;
  return (
    <div className={`panel predict-result ${p?.correct ? 'hit' : p?.correct === false ? 'miss' : ''}`}>
      <p className="predict-verdict">{cards.length > 1 && '첫 번째 뉴스 · '}{name} 기준 <b>{predictionText[verdict]}</b></p>
      {p?.choice && p.correct !== null && <p><b>{p.correct ? '예측이 맞았어요' : '예측이 빗나갔어요'}</b><br/><span>내 선택 · {predictionText[p.choice]}{p.confidence != null && ` (${p.confidence}%)`}</span></p>}
      {c && stats && <p className="hint">{stats.total}명 중 {stats.right}명 정답 · 좋다 {c.up}명 · 기대 수준 {c.meet}명 · 나쁘다 {c.down}명</p>}
    </div>
  );
}
export function Card({ view, send }: { view: RoomView; send: (m: ClientMsg) => void }) {
  const c = view.card!;
  // 직접 응답했거나 다시 보기를 누른 경우에만 엽니다. 탭 복귀나 재접속은 열기 요청이 아닙니다.
  const [requested, setRequested] = useState('');
  const mine = c.answered ? c.options.find(o => o.key === c.answered) ?? null : null;
  const key = `${view.round}:${c.id}`;
  return (
    <div className="card-box">
      <h3>{c.title}</h3><p><Rich text={c.body} /></p>
      <div className="seg">{c.options.map(o => <button key={o.key} aria-pressed={c.answered === o.key} disabled={!!c.answered} onClick={() => { setRequested(key); send({ t: 'card', choice: o.key }); }}>{o.key}. {o.label}</button>)}</div>
      {mine && c.feedback
        ? <><p className="card-done">내 판단 <b>{mine.key}. {mine.label}</b></p>
            <button className="ghost" onClick={() => setRequested(key)}>판단 결과 다시 보기</button></>
        : <p className="hint">한 번 고르면 바꿀 수 없고, 고르면 바로 결과가 나옵니다. 응답은 판단 기록으로만 저장되며 주문은 주문 패널에서 따로 확정합니다.</p>}
      {mine && c.feedback && requested === key && <CardResult card={c} mine={mine} onClose={() => setRequested('')} />}
    </div>
  );
}
/** 돌발 카드를 고른 뒤 바로 뜨는 결과 창. 어떤 판단이었는지와 그 이유를 알려 줍니다. */
export function CardResult({ card, mine, onClose }: { card: CardView; mine: { key: 'A' | 'B'; label: string }; onClose: () => void }) {
  useEffect(() => { play('stamp'); buzz('trigger'); }, []);
  return (
    <Sheet title="판단 결과" onClose={onClose}>
      <p className="news-meta"><span className="chip soft">{card.title}</span><span className="chip">{card.concept}</span></p>
      <p className="card-pick">내 판단 <b>{mine.key}. {mine.label}</b></p>
      <p className="card-feedback"><Rich text={card.feedback ?? ''} /></p>
      <p className="hint">점수는 아니에요. 판단 기록은 판이 끝난 뒤 보고서에 모아 보여 드립니다.</p>
      <button className="primary" onClick={onClose}>알겠어요</button>
      <Disclaimer />
    </Sheet>
  );
}
/** 내 평가액 구역. 관전자에게는 상위 순위만 보여 줍니다. */

/** 속보 꼬리표: 대형 속보는 번개 표시와 함께 따로 부릅니다 */
export const breakingTag = (card: NewsCard) => card.shock ? '⚡ 대형 속보' : '속보';
/** 속보 창이 저절로 닫히기까지의 초 */
export const BREAKING_SECONDS = 5;
export function BreakingPopup({ view, card, onClose, onOpen }: { view: RoomView; card: NewsCard; onClose: () => void; onOpen: (c: StockCode) => void }) {
  const targets = card.targets.map(c => view.stocks.find(s => s.code === c)).filter((s): s is StockView => !!s);
  /* 5 → 4 → 3 → 2 → 1로 줄어들다가 0이 되면 닫습니다. 새 속보가 오면 창을 새로 그려(key) 5부터 다시 셉니다. */
  const [left, setLeft] = useState(BREAKING_SECONDS);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const t = setInterval(() => setLeft(n => n - 1), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { if (left <= 0) closeRef.current(); }, [left]);
  return (
    <div className="breaking-wrap" role="status" aria-label={breakingTag(card).replace('⚡ ', '')}>
      <div className={`breaking${card.shock ? ' shock' : ''}`}>
        <p className="news-meta"><span className="chip alert">{breakingTag(card)}</span><span className="chip soft">{card.arcTitle}</span></p>
        <p className="headline"><Rich text={card.headline} /></p>
        <dl className="facts"><dt>시장 기대</dt><dd><Rich text={card.expectation} /></dd><dt>단서</dt><dd><Rich text={card.clue} /></dd></dl>
        {targets.length > 0 && <ul className="list breaking-stocks">{targets.map(s => {
          const bp = intradayBp(s);
          return <li key={s.code}><button className="plain" onClick={() => onOpen(s.code)}>
            <span>{s.name}<small>지금 {won(s.price)}</small></span>
            <b className={dir(bp)}>{arrow(bp)} {pctBp(bp)}</b>
          </button></li>;
        })}</ul>}
        <p className="hint">{card.shock
          ? <>큰 소식이라 가격이 한 번에 크게 움직였어요. 시가 대비 ±10%를 넘으면 <TermLink id="vi">VI</TermLink>로 그 종목만 15초 동안 거래가 멈춰요. 결과는 장 마감 때 공개되니, 따라 사기 전에 시장 기대와 단서를 다시 보세요.</>
          : '속보가 뜨는 순간 가격이 먼저 반응했어요. 결과는 장 마감 때 공개됩니다.'} 아무 곳이나 누르면 닫혀요.</p>
        {/* 남은 초는 화면 읽기 프로그램이 매초 다시 읽지 않게 숨기고, 버튼 이름은 '닫기'로 고정합니다 */}
        <button className="ghost" onClick={onClose} aria-label="닫기"><span>닫기 <span className="num" aria-hidden="true">({Math.max(left, 1)}초 뒤 자동)</span></span></button>
      </div>
    </div>
  );
}
/** VI(변동성 완화장치)로 멈춘 종목 안내 */
export function ViNotice({ view }: { view: RoomView }) {
  const halted = view.stocks.filter(s => s.haltLeft);
  if (view.phase !== 'trade' || halted.length === 0) return null;
  return (
    <section className="panel vi-note" role="status" aria-label="변동성 완화장치 안내">
      <p className="news-meta"><span className="chip alert">VI</span></p>
      <p><b>{halted.map(s => s.name).join(', ')}의 거래가 잠깐 멈췄어요.</b> 시가 대비 10% 넘게 움직여 <TermLink id="vi">변동성 완화장치</TermLink>가 걸렸습니다. 걸어 둔 예약은 취소됐어요.</p>
      <ul className="list">{halted.map(s => <li key={s.code}><span>{s.name}<small>시가 대비 {pctBp(Math.round((s.price - s.openPrice) * 10000 / s.openPrice))}</small></span><b className="num">{s.haltLeft}초 뒤 재개</b></li>)}</ul>
    </section>
  );
}
/** 결과 공개 뒤 다음 라운드 발표 예정 */
export function SchedulePanel({ view }: { view: RoomView }) {
  if (view.schedule.length === 0 || view.phase !== 'recap') return null;
  return (
    <section className="panel schedule" aria-label="다음 라운드 발표 예정">
      <div className="list-head"><span><TermLink id="earnings-calendar">발표 일정</TermLink> · {view.schedule[0].round}라운드 예정</span></div>
      <ul className="list">{view.schedule.map(x => <li key={x.code}><span>{x.name}<small>{x.arcTitle || '처음 나오는 소식'}</small></span></li>)}</ul>
      <p className="hint">다음 라운드에 소식이 나올 회사를 알려 드려요. 내용과 결과는 그 라운드에 공개됩니다.</p>
    </section>
  );
}
export function DividendNotice({ view }: { view: RoomView }) {
  const d = view.dividend;
  if (!d || d.status === 'before' || d.status === 'done') return null;
  const owned = new Map(view.portfolio?.holdings.map(h => [h.code,h.qty]));
  const held = d.items.filter(it => owned.has(it.code));
  const estimate = held.reduce((sum,it) => sum + it.dps * owned.get(it.code)!,0);
  const mine = (view.portfolio?.dividendLog ?? []).filter(x => x.round === view.round);
  const got = mine.reduce((a, x) => a + x.amount, 0);
  return (
    <section className="panel dividend-note" aria-label="배당 안내">
      <p className="news-meta"><span className="chip">배당</span></p>
      {d.status !== 'ex' && <>
        <p><b>{d.recordRound}라운드 장 마감이 <TermLink id="record-date">배당 기준일</TermLink>이에요.</b>
          {d.status === 'record' ? ' 오늘 마감 때 보유한 수량으로 확정돼요.' : ' 그때까지 보유 수량에 따라 달라져요.'}</p>
        {held.length>0 && <div className="my-dividends">
          <strong>예상 배당금 {won(estimate)}</strong>
          <p>{held[0].name} {owned.get(held[0].code)}주 · 주당 {won(held[0].dps)}
            {held.length>1&&<> 외 {held.length-1}종목</>}</p>
        </div>}
        <details>
          <summary>전체 배당주 보기 · {d.items.length}종목</summary>
          <p>{d.recordRound+1}라운드 시작 때 배당금이 들어오고 시가는 그만큼 낮아져요(<TermLink id="ex-dividend">배당락</TermLink>).</p>
          <ul>{d.items.map(it=>{
            const qty=owned.get(it.code)??0;
            return <li key={it.code}>{it.name} · 주당 {won(it.dps)}
              {qty>0&&<b>내 {qty}주 · 예상 {won(qty*it.dps)}</b>}</li>;
          })}</ul>
        </details>
      </>}
      {d.status === 'ex' && <p><b><TermLink id="ex-dividend">배당락</TermLink>: 배당주의 시가가 배당금만큼 낮아졌어요.</b> {got ? <>내 배당금 <span className="up">+{won(got)}</span> 입금. 받은 돈과 떨어진 가격이 같아 평가액은 그대로예요.</> : '기준일에 가진 주식이 없어 받은 배당금은 없어요.'}</p>}
    </section>
  );
}

export function NewsLog({ view, excludeCurrent }: { view: RoomView; excludeCurrent: boolean }) {
  const rounds = view.news.filter(r => !excludeCurrent || r.round !== view.round).reverse();
  if (!rounds.length) return null;
  return <div className="panel"><h2 className="h">{excludeCurrent ? '이전 뉴스' : '뉴스'}</h2>{rounds.map(r => <div key={r.round}><p className="round-tag">라운드 {r.round}</p>{r.cards.map(c => <NewsBody key={c.card.stageId} card={c.card} result={c.result} />)}</div>)}</div>;
}

function RoundCosts({ result }: { result: NonNullable<RoomView['lastResult']> }) {
  const { contributions, fees, slippage } = result;
  const visible = contributions.slice(0, 2);
  const rest = contributions.slice(2);
  return <>
    <p className="hint round-costs">{visible.length?visible.map((c,i)=><span key={c.code}>{i>0?' · ':''}{c.name} <span className="money">{signedWon(c.won)}</span></span>):'보유 종목 없음'}
      {rest.length > 0 && <> · 나머지 {rest.length}종목 <span className="money">{signedWon(rest.reduce((a,c)=>a+c.won,0))}</span></>}
      {fees > 0 && <> · 수수료·세금 <span className="money">−{won(fees)}</span></>}
      {!!slippage && <> · 슬리피지 <span className="money">{won(slippage)}</span>(체결가에 포함)</>}</p>
    {rest.length > 0 && <details className="more"><summary>나머지 종목별 손익</summary>
      <ul className="list">{rest.map(c => <li key={c.code}>{c.name}<span className={dir(c.won)}>{signedWon(c.won)}</span></li>)}</ul>
    </details>}
  </>;
}

/** 결과 화면에 바로 보여 줄 '많이 움직인 종목' 수. 나머지는 펼쳐서 봅니다 */
const MOVERS_TOP = 3;
export function Recap({ view, onOpen, send }: { view: RoomView; onOpen: (c: StockCode) => void; send?: (m: ClientMsg) => void }) {
  const r = view.lastResult;
  const now = view.news[view.news.length - 1];
  const movers = view.stocks.slice().sort((a, b) => Math.abs(b.lastChangeBp ?? 0) - Math.abs(a.lastChangeBp ?? 0));
  const cumulative = r ? r.valueAfter - view.startCash : 0;
  const moverRow = (s: StockView) => <button key={s.code} className="row" onClick={() => onOpen(s.code)}>
    <StockAvatar code={s.code} name={s.name} />
    <span className="row-main"><b>{s.name}{s.history[s.history.length - 1]?.limit && <span className={`stamp ${s.history[s.history.length - 1]!.limit === 'upper' ? 'up' : 'down'}`}>{s.history[s.history.length - 1]!.limit === 'upper' ? '상한가' : '하한가'}</span>}</b><small>{s.history[s.history.length - 1]?.summary}</small></span>
    <span className="row-price"><b className="num">{s.price.toLocaleString('ko-KR')}원</b><small className={dir(s.lastChangeBp ?? 0)}>{s.lastChangeBp === null ? '—' : `${arrow(s.lastChangeBp)} ${pctBp(s.lastChangeBp)}`}</small></span>
  </button>;
  /* 폭죽: 내가 가진 종목이 상한가를 쳤거나, 이번 라운드에 1위로 올라섰을 때 */
  const held = new Set(view.portfolio?.holdings.map(h => h.code) ?? []);
  const fire = view.stocks.some(s => held.has(s.code) && s.history[s.history.length - 1]?.round === view.round && s.history[s.history.length - 1]?.limit === 'upper')
    || (!!r && r.rankAfter === 1 && r.rankBefore > 1);
  const wallet = r && <div className="panel recap-top">
      <p className="wallet-label">시작 자금 대비 누적 손익 {r.rankBefore !== r.rankAfter && <span className={`pill pop ${r.rankAfter < r.rankBefore ? 'up' : 'down'}`}>{r.rankBefore}위 → {r.rankAfter}위</span>}{r.rankBefore === r.rankAfter && <span className="pill">{r.rankAfter}위 유지</span>}</p>
      <p className={`delta-big ${dir(cumulative)}`} aria-label={signedWon(cumulative)}>{signedWon(cumulative)}</p>
      <p className="hint">시작 {won(view.startCash)} → 현재 {won(r.valueAfter)} <span className={dir(cumulative)}>({pct(view.startCash > 0 ? cumulative / view.startCash * 100 : 0)})</span></p>
      <p>이번 라운드 손익 <b className={dir(r.delta)}>{signedWon(r.delta)}</b></p>
      <RoundCosts result={r} />
    </div>;
  return (<>
    <PredictResult view={view} />
    {view.seasonBookWeek!=null
      ? <SeasonNotebook key={view.round} view={view}>{wallet}</SeasonNotebook>
      : wallet}
    {fire && <Confetti key={view.round} />}
    {now?.cards.map(c => { if (!c.result) return null; const st = view.stocks.find(s => s.code === c.card.targets[0])!;
      return <RecapNews key={c.card.stageId} card={c.card} result={c.result} stock={st} shock={shockInfo(view, c.card, st)} />; })}
    {view.card?.feedback && <div className="card-box"><h3>{view.card.title}</h3><p><Rich text={view.card.feedback} /></p><p className="hint">학습 개념: <Rich text={view.card.concept} /></p></div>}
    <Reflection view={view}/>
    {view.leaderboard.length > 1 && <RankMoves view={view} />}
    <div className="panel flush" aria-label="종목별 결과">
      <div className="list-head"><span>많이 움직인 종목 · 눌러서 이유 보기</span></div>
      <div className="board">{movers.slice(0, MOVERS_TOP).map(moverRow)}</div>
      {movers.length > MOVERS_TOP && <details className="more pad"><summary>종목별 결과 전체 {movers.length}개 보기</summary>
        <div className="board">{movers.slice(MOVERS_TOP).map(moverRow)}</div>
      </details>}
    </div>
    <SchedulePanel view={view} />
    <div className="panel"><button className="ghost" onClick={() => navigate(lessonLink(view))}>이 변동을 읽는 법 (차트 연습실)</button></div>
    {send && <RecapDone view={view} send={send} />}
  </>);
}
/** 결과 화면 '다 봤어요'. 화면 아래(탭 위)에 붙어 있어 어디까지 읽었든 바로 누를 수 있습니다.
    혼자 연습은 바로 다음으로, 친구 대전은 접속 중인 사람 모두가 누르면 넘어갑니다. 운영자 방에는 없습니다(운영자가 진행). */
function RecapDone({ view, send }: { view: RoomView; send: (m: ClientMsg) => void }) {
  const d = view.recapDone;
  if (!d || view.you.role !== 'player') return null;
  const last = view.round >= view.totalRounds;
  const where = last ? '최종 결과' : '다음 라운드';
  const alone = d.total <= 1;
  return (
    <div className="recap-done" role="group" aria-label="결과 다 봤어요">
      {d.me
        ? <p className="hint" role="status">다른 참가자를 기다리는 중이에요 ({d.done}/{d.total}명). 모두 누르거나 시간이 다 되면 {where}로 넘어가요.</p>
        : <>
            <button className="cta" onClick={() => send({ t: 'done' })}>{alone ? `${where}로 ▶` : '다 봤어요 ▶'}</button>
            {!alone && <p className="hint">{d.done}/{d.total}명이 다 봤어요. 모두 누르면 바로 {where}로 넘어가요.</p>}
          </>}
    </div>
  );
}
/** 순위 변화. 사람이 많은 방에서는 상위 5명과 나만 먼저 보여 주고 나머지는 펼쳐 봅니다.
    결과 시간이 30초라 '기대 vs 실제' 설명이 긴 순위표에 밀리지 않게 설명 뒤에 둡니다. */
const RANK_TOP = 5;
function RankMoves({ view }: { view: RoomView }) {
  const peers=useRoomFriends(view);
  const all = view.leaderboard;
  const row = (l: RoomView['leaderboard'][number]) => {
    const move = l.prevRank - l.rank;
    const friend=peers.find(f=>f.playerId===l.playerId);
    return (
    <li key={l.playerId} className={l.playerId === view.you.id ? 'me' : ''} style={{ '--from': `${move * 100}%` } as CSSProperties}>
      <span className="r">{l.rank}</span>
      <b>{l.playerId === view.you.id ? `나 · ${l.label}` : friend ? <FriendLabel friend={friend}/> : l.label}</b>
      <span className={`mv ${move > 0 ? 'up' : move < 0 ? 'down' : 'flat'}`} aria-label={move > 0 ? `${move}계단 올라감` : move < 0 ? `${-move}계단 내려감` : '순위 그대로'}>{move > 0 ? `▲${move}` : move < 0 ? `▼${-move}` : '–'}</span>
      <span className={`ret ${dir(l.returnPct)}`}>{pct(l.returnPct)}</span>
    </li>); };
  const short = all.length > RANK_TOP + 1;
  const top = short ? all.slice(0, RANK_TOP) : all;
  const me = short ? all.find((l, i) => i >= RANK_TOP && l.playerId === view.you.id) : undefined;
  return (
    <div className="panel">
      <p className="wallet-label">순위 변화</p>
      <ol className="rank-moves">{top.map(row)}{me && row(me)}</ol>
      {short && <details className="more"><summary>전체 순위 {all.length}명 보기</summary><ol className="rank-moves">{all.map(row)}</ol></details>}
    </div>
  );
}
/** 대형 속보 복기: 속보 직후 가격 → 종가, 내가 속보 뒤에 산 값 → 종가. 장중 1초 시세(ticks)와 내 체결 기록만으로 계산합니다 */
export interface ShockInfo { before: number; after: number; close: number; myQty: number; myAvg: number | null }
export function shockInfo(view: RoomView, card: NewsCard, stock: StockView): ShockInfo | null {
  const at = view.breakingAt, t = stock.ticks, b = stock.history[stock.history.length - 1];
  if (!card.shock || at === undefined || !t || at < 1 || at >= t.length || !b || b.round !== view.round) return null;
  const fills = (view.portfolio?.fillLog ?? []).filter(f => f.round === view.round && f.code === stock.code && f.side === 'buy' && (f.tick ?? -1) >= at);
  const myQty = fills.reduce((a, f) => a + f.qty, 0), cost = fills.reduce((a, f) => a + f.qty * f.price, 0);
  return { before: t[at - 1], after: t[at], close: b.closePrice, myQty, myAvg: myQty ? Math.round(cost / myQty) : null };
}
const bpOf = (from: number, to: number) => from > 0 ? Math.round((to - from) * 10000 / from) : 0;
/** 사건 하나의 결과: 기대와 실제를 나란히, 주인공 종목의 등락을 막대로 나눠 보여 줍니다. */
export function RecapNews({ card, result, stock, shock }: { card: NewsCard; result: NewsResult; stock: StockView; shock?: ShockInfo | null }) {
  const b = stock.history[stock.history.length - 1];
  const impact = result.impacts.find(i => i.code === stock.code);
  const mainBp = impact?.bp ?? 0;
  const parts = b ? [
    { label: b.events.length > 1 ? '사건 합계' : '사건 결과', bp: b.eventBp },
    { label: '시장 전체', bp: b.marketBp },
    { label: '종목 변동', bp: b.stockBp }
  ] : [];
  const scale = Math.max(100, ...parts.map(p => Math.abs(p.bp)));
  const bars = b && <div className="bars" aria-label={`${stock.name} 등락 ${pctBp(b.changeBp)}의 구성`}>
    <p className="hint">{stock.name} {pctBp(b.changeBp)}는 이렇게 만들어졌어요</p>
    {parts.map(p => {
      const w = Math.abs(p.bp) / scale * 48;
      return <div key={p.label} className="bar-row"><span>{p.label}</span>
        <span className="bar"><i style={{ left: `${p.bp >= 0 ? 50 : 50 - w}%`, width: `${p.bp === 0 ? 0 : Math.max(w, 1)}%`, background: p.bp >= 0 ? 'var(--up)' : 'var(--down)', transformOrigin: p.bp >= 0 ? 'left' : 'right' }} /></span>
        <span className={dir(p.bp)}>{bpText(p.bp)}</span></div>;
    })}
  </div>;
  return (
    <div className="panel">
      <p className="news-meta"><span className="chip soft">{card.arcTitle}</span></p>
      <p className="headline"><Rich text={result.gap} /></p>
      <div className="vs">
        <div><small>시장 기대</small><b><Rich text={card.expectation.replace(/^시장(은| 기대치는| 기대)\s*/, '')} /></b></div>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--chev)" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
        <div className={result.verdict === 'up' ? 'hit' : result.verdict === 'down' ? 'miss' : ''}><small>실제 결과</small><b><Rich text={result.actual} /></b></div>
      </div>
      {impact && <p className="hint"><b>{stock.name}에 미친 영향</b> · <Rich text={impact.reason} /></p>}
      {result.gradingNote&&<p className="hint">판정 기준 · {result.gradingNote}</p>}
      {result.verdict === 'meet' && <p className="hint">{mainBp === 0 ? '예상한 결과라 이 뉴스로 가격을 더 조정하지 않았어요.' : '기대 수준이어도 주가는 움직일 수 있어요.'} 예측은 발표 내용으로 채점해요.</p>}
      <p className="hint">이 뉴스의 사건 영향 <b className={dir(mainBp)}>{pctBp(mainBp)}</b>{b && <> · 종목 전체 등락 <b className={dir(b.changeBp)}>{pctBp(b.changeBp)}</b><br />사건 영향은 게임에서 정한 값이에요. 전체 등락에는 다른 뉴스·시장·업종·종목 변동과 가격 제한·반올림도 반영돼요.</>}</p>
      {shock && <p className="shock-line">
        <b>⚡ 대형 속보 복기</b> 속보 직후 {won(shock.after)} → 종가 {won(shock.close)} <b className={dir(bpOf(shock.after, shock.close))}>{pctBp(bpOf(shock.after, shock.close))}</b>
        {shock.myAvg !== null
          ? <> · 내가 속보 뒤 산 {shock.myQty.toLocaleString('ko-KR')}주(평균 {won(shock.myAvg)})는 종가 기준 <b className={dir(bpOf(shock.myAvg, shock.close))}>{pctBp(bpOf(shock.myAvg, shock.close))}</b></>
          : ' · 속보 뒤에 따라 사지 않았어요'}
      </p>}
      <p className="lesson-box"><b>배운 점</b> <Rich text={result.concept} /></p>
      {/* 결과 시간은 15~30초라 핵심(기대 vs 실제, 배운 점)만 펼치고, 왜 이만큼 움직였는지는 눌러서 봅니다 */}
      <details className="more"><summary>{b ? `${stock.name} ${pctBp(b.changeBp)}는 왜? · 막대·봉 재생·기업별 영향` : '기업별 영향 자세히'}</summary>
        {bars}
        {b && <CandleReplay b={b} name={stock.name} ticks={stock.ticks} />}
        <ul className="impact">{result.impacts.map((i, k) => <li key={k}><span className={dir(i.bp)}>{i.code} {arrow(i.bp)} {pctBp(i.bp)}</span> <Rich text={i.reason} /></li>)}</ul>
      </details>
    </div>
  );
}
