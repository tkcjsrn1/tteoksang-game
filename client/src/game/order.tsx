/* 종목 창과 주문 패널: 호가창, 지정가, 손절·익절, 기업 정보.
   Game.tsx에서 옮겼습니다(2026-11). 옮기기만 했고 동작은 그대로입니다. */
import { useMemo, useState } from 'react';
import type { Order, OrderKind, RoomView, Side, StockCode, StockView } from '../../../shared/types';
import { BOOK_SHOW, GROUPS, dividendYieldBp, feeOf, formatEok, fundOf, limitAmounts, limitFill, lowerLimit, marketCapWon, marketFill, maxBuyQty, perOf, quoteBook, stockOf, taxOf, upperLimit, type QuoteBook } from '../../../shared/rules';
import { play } from '../fx';
import { Rich, TermLink } from '../glossary/GlossaryContext';
import type { CoachStep } from '../coach';
import { arrow, BreakdownPanel, dir, LiveChart, pctBp, PriceChart, signedWon, won } from '../ui';
import { Coach, Sheet, type PlayProps } from './parts';
import { breakingScope, intradayBp } from '../live';

export function StockSheet({ stock, view, online, left, coach, onClose, onWatch, favorite, onFavorite, place, cancel, setStop, toast }: { stock: StockView; view: RoomView; online: boolean; left: number; coach: CoachStep | null; onClose: () => void; onWatch: () => void; favorite: boolean; onFavorite: () => void; place: PlayProps['placeOrder']; cancel: PlayProps['cancelOrder']; setStop: PlayProps['setStop']; toast: (m: string) => void }) {
  const [point, setPoint] = useState<number | null>(stock.history.length ? stock.history[stock.history.length - 1].round : null);
  /* 그래프 종류: 1초 선 · 10초봉 · 일봉(라운드 하나가 하루). 고른 값은 이 기기에 저장합니다. */
  const hasTicks = !!stock.ticks && stock.ticks.length > 1;
  const [chart, setChart] = useState<'line' | 'candle' | 'day'>(() => {
    try { const v = localStorage.getItem('tteoksang:chart'); return v === 'candle' || v === 'day' ? v : 'line'; } catch { return 'line'; }
  });
  const pickChart = (m: 'line' | 'candle' | 'day') => { setChart(m); try { localStorage.setItem('tteoksang:chart', m); } catch { /* 저장 못 해도 됨 */ } };
  const news = view.news.find(r => r.round === view.round)?.cards ?? [];
  const related = news.filter(c => c.card.targets.includes(stock.code));
  const bulletin = news.find(c => c.card.breaking)?.card;
  const breaking = view.breakingAt !== undefined && bulletin
    ? { tick: view.breakingAt, headline: bulletin.headline, scope: breakingScope(stock.code, bulletin.targets) } : null;
  const fills = (view.portfolio?.fillLog ?? []).flatMap(f =>
    f.round === view.round && f.code === stock.code && f.tick !== undefined
      ? [{ tick: f.tick, side: f.side, qty: f.qty, price: f.price }] : []);
  const held = view.portfolio?.holdings.find(h => h.code === stock.code);
  const pointData = stock.history.find(h => h.round === point);
  const intro = coach?.target === stock.code && (view.phase === 'news' || view.phase === 'trade');
  const order = view.you.role === 'player' && <OrderPanel stock={stock} view={view} online={online} left={left} place={place} cancel={cancel} toast={toast} intro={intro} />;
  /* 장중에는 주문이 먼저: 가격 → 주문(매수·매도 버튼까지) → 차트·기업 정보 순서로 둡니다.
     장이 30~90초라 차트와 설명 아래까지 스크롤하느라 시간을 쓰지 않게 하려는 것입니다. 장 밖에서는 정보가 먼저입니다. */
  const tradeFirst = !!order && view.phase === 'trade' && left > 0;
  const priceLine = view.phase === 'trade' && stock.ticks
    ? <p className="bigpx num">{stock.price.toLocaleString('ko-KR')}원 <small className={dir(intradayBp(stock))}>{arrow(intradayBp(stock))} {pctBp(intradayBp(stock))} <span className="hint">오늘</span></small></p>
    : <p className="bigpx num">{stock.price.toLocaleString('ko-KR')}원 {stock.lastChangeBp !== null && <small className={dir(stock.lastChangeBp)}>{arrow(stock.lastChangeBp)} {pctBp(stock.lastChangeBp)}</small>}</p>;
  const [wide,setWide]=useState(false);
  const [zoom,setZoom]=useState(125);
  const chartOptions=
      <div className="seg mini" role="group" aria-label="그래프 종류">
        <button aria-pressed={chart === 'line'} disabled={!hasTicks} onClick={() => pickChart('line')}>1초</button>
        <button aria-pressed={chart === 'candle'} disabled={!hasTicks} onClick={() => pickChart('candle')}>10초봉</button>
        <button aria-pressed={chart === 'day'} onClick={() => pickChart('day')}>일봉</button>
      </div>;
  const chartView=<>
      {chart !== 'day' && hasTicks
        ? <LiveChart key={stock.code + view.round + chart} stock={stock} steps={view.phase === 'trade' ? view.phaseSeconds : stock.ticks!.length - 1} closing={view.phase === 'recap' ? stock.history[stock.history.length - 1] ?? null : null} breaking={breaking} fills={fills} mode={chart} />
        : <PriceChart stock={stock} totalRounds={view.totalRounds} selected={point} onSelect={setPoint} live={view.phase === 'trade' || view.phase === 'settling'} />}
  </>;
  const details = <>
      <p className="hint"><Rich text={`${GROUPS[stockOf(stock.code).group].label} 업종 · ${stock.sector}${stockOf(stock.code).linkBeta === 1 ? ' · 대장주' : ''}`} /></p>
      <p className="hint">{stock.desc}</p>
      <CompanyInfo stock={stock} />
      {!tradeFirst && priceLine}
      {chartOptions}{chartView}
      <button className="ghost" onClick={()=>setWide(true)}>차트 크게 보기</button>
      {wide && <Sheet title={stock.name+' 확대 차트'} onClose={()=>setWide(false)}>
        <div className="chart-zoom">
          <label>차트 확대 {zoom}% <input type="range" min="100" max="300" step="25" value={zoom} onChange={e=>setZoom(Number(e.target.value))}/></label>
          {chartOptions}
          <div className="zoom-view"><div style={{width:zoom+'%'}}>{chartView}</div></div>
          <p className="hint">좌우로 움직여 구간을 보고 차트를 눌러 가격을 확인하세요.</p>
        </div>
      </Sheet>}
      {pointData ? <BreakdownPanel b={pointData} /> : <p className="hint">주문 시간 동안 시세가 1초마다 움직이고, 장 마감 때 뉴스 결과가 공개되면 크게 움직여요. 첫 결과가 나오면 봉을 눌러 이유를 볼 수 있어요.</p>}
      {related.length > 0 && view.phase !== 'recap' && <p className="hint">관련 뉴스: {related.map(r => r.card.headline).join(', ')}</p>}
      {held && <p className="hint">보유 {held.qty.toLocaleString('ko-KR')}주 · <TermLink id="avg-cost">평균</TermLink> {won(held.avgCost)} · <TermLink id="unrealized-pnl">평가손익</TermLink> <span className={dir(held.pnl)}>{signedWon(held.pnl)}</span></p>}
      {held && view.level === 'pro' && view.you.role === 'player' && view.status === 'playing' && <StopEditor key={`${held.stop}-${held.take}`} held={held}
        locked={view.portfolio?.orders.find(o => o.code === held.code && o.side === 'sell')?.qty ?? 0}
        price={stock.price} setStop={setStop} toast={toast} />}
  </>;
  return (
    <Sheet title={stock.name} onClose={onClose}>
      <button type="button" className="ghost small favorite-toggle" aria-pressed={favorite} onClick={onFavorite}>
        <span aria-hidden="true">{favorite ? '★' : '☆'}</span> 관심종목
      </button>
      {coach?.no === 3 && <div className="order-guide">
        <Coach step={coach} />
        <button className="link" onClick={onWatch}>이번에는 지켜보기</button>
      </div>}
      {intro ? <>
        {tradeFirst && priceLine}
        {order}
        <details className="more"><summary>차트·기업 정보</summary>{details}</details>
      </> : tradeFirst ? <>
        {priceLine}
        {order}
        <h3 className="h small sheet-sub">차트·기업 정보</h3>
        {details}
      </> : <>{details}{order}</>}
    </Sheet>
  );
}

/** 붙여넣은 1.5주나 -3주를 15주나 3주로 바꾸지 않습니다. 천 단위 쉼표만 허용합니다. */
function positiveInteger(text: string) {
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(text)) return 0;
  const n = Number(text.replaceAll(',', ''));
  return Number.isSafeInteger(n) ? n : 0;
}

export function OrderPanel({ stock, view, online, left, place, cancel, toast, intro }: { stock: StockView; view: RoomView; online: boolean; left: number; place: PlayProps['placeOrder']; cancel: PlayProps['cancelOrder']; toast: (m: string) => void; intro: boolean }) {
  const pf = view.portfolio!;
  const existing = pf.orders.find(o => o.code === stock.code) ?? null;
  const [side, setSide] = useState<Side>('buy');
  /* 쉬움 난이도에서는 지정가·호가창·슬리피지 숫자를 감추고 시장가만 씁니다 */
  const easy = view.level === 'easy';
  const [kindPick, setKind] = useState<OrderKind>('market');
  const kind: OrderKind = easy ? 'market' : kindPick;
  const [qty, setQty] = useState('');
  const [limitText, setLimitText] = useState('');
  const [busy, setBusy] = useState(false);
  const open = view.phase === 'trade' && left > 0;
  const halt = open ? stock.haltLeft ?? 0 : 0;
  const heldQty = pf.holdings.find(h => h.code === stock.code)?.qty ?? 0;
  const ctx = useMemo(() => ({ cash: pf.cash, holdings: {}, orders: Object.fromEntries(pf.orders.map(o => [o.code, o])) as Partial<Record<StockCode, Order>> }), [pf.cash, pf.orders]);
  const lo = lowerLimit(stock.openPrice), hi = upperLimit(stock.openPrice);
  const book = useMemo(() => quoteBook(stock.code, stock.price, stock.openPrice, view.round, Math.max(0, (stock.ticks?.length ?? 1) - 1)), [stock.code, stock.price, stock.openPrice, view.round, stock.ticks?.length]);
  const lim = positiveInteger(limitText);
  const limitOk = lim >= lo && lim <= hi && lim % 10 === 0;
  const isLimit = kind === 'limit';
  const lockedSell = !isLimit && existing?.side === 'sell' ? existing.qty : 0;
  const max = side === 'buy'
    ? (isLimit ? (limitOk ? maxBuyQty(ctx, stock.code, stock.price, { limit: lim, book }) : 0) : maxBuyQty(ctx, stock.code, stock.price, { replace: false, book }))
    : Math.max(0, heldQty - lockedSell);
  const n = positiveInteger(qty);
  const invalidQty = qty !== '' && n === 0;
  const mf = isLimit ? null : marketFill(book, side, n);
  const fp = isLimit ? { price: lim, slipBp: 0, best: lim } : mf ?? { price: 0, slipBp: 0, best: 0 };
  const now = isLimit && limitOk && n > 0 && n <= max ? limitFill(book, side, n, lim) : null;
  const split = now && limitAmounts(side, n, lim, now);
  const gross = split?.gross ?? (n <= max && (!isLimit || limitOk) ? n * fp.price : 0);
  const commission = split?.commission ?? feeOf(gross), tax = split?.tax ?? (side === 'sell' ? taxOf(gross) : 0);
  const fee = commission + tax;
  const slipWon = isLimit ? 0 : Math.abs(fp.price - fp.best) * n;
  const bestBid = book.bids[0]?.price ?? null;
  const marketable = isLimit && limitOk && (side === 'buy' ? stock.price <= lim : bestBid !== null && bestBid >= lim);
  /* 지정가로 지금 바로 체결될 수량. 지정가에 닿은 호가 수량까지만 체결되고 남은 수량은 예약으로 남습니다(서버와 같은 limitFill) */
  const nowQty = now?.qty ?? 0;
  const pickLevel = (price: number) => { setKind('limit'); setLimitText(String(price)); };
  const chooseKind = (k: OrderKind) => { setKind(k); if (k === 'limit' && !limitText) setLimitText(String(stock.price)); };
  const nudge = (d: number) => setLimitText(String(Math.min(hi, Math.max(lo, (limitOk ? lim : stock.price) + d))));
  const submit = async () => {
    if (halt) return;
    setBusy(true);
    const res = await place(stock.code, side, n, kind, isLimit ? lim : undefined);
    setBusy(false);
    if (!res.ok) { toast(res.reason ?? '주문하지 못했습니다'); return; }
    if (!res.fill && kind === 'limit') play('book');
    setQty('');
    if (res.fill) toast(`${res.fill.qty < n ? '일부 체결' : '체결'} · ${res.fill.side === 'buy' ? '매수' : '매도'} ${res.fill.qty.toLocaleString('ko-KR')}주 × ${won(res.fill.price)}${res.fill.qty < n ? ` · 남은 ${(n - res.fill.qty).toLocaleString('ko-KR')}주는 예약` : ''}`);
    else toast(kind === 'limit' ? '지정가 예약 완료 · 시세가 닿으면 체결돼요' : '주문 처리 완료 · 내 자산에서 체결 내역을 확인해 주세요');
  };
  const doCancel = async () => {
    setBusy(true);
    const res = await cancel(stock.code);
    setBusy(false);
    toast(res.ok ? '예약을 취소했습니다' : res.reason ?? '취소하지 못했습니다');
  };
  if (!open && view.phase !== 'news') return <p className="hint strong">이번 라운드 장 마감</p>;
  const sideLabel = side === 'buy' ? '매수' : '매도';
  /* 장중에는 주문 버튼을 위로 올리고 호가창·비용 자세히는 버튼 아래에 둡니다 */
  const upFront = open;
  const totalLabel = side === 'buy'
    ? (isLimit && !now ? '묶어 둘 돈(예약금)' : split?.restQty ? '결제와 예약 합계' : isLimit ? '빠져나갈 돈' : '예상 결제액')
    : isLimit ? '전량 체결 시 예상' : '예상 수령액';
  const totalWon = side === 'buy' ? gross + fee : Math.max(0, gross - fee);
  const costList = (
    <dl className="kv">
      <dt>지금 시세</dt><dd>{won(stock.price)}</dd>
      {!isLimit && !easy && <><dt>{side === 'buy' ? '최우선 매도 호가' : '최우선 매수 호가'}</dt><dd>{mf ? won(mf.best) : '없음'}</dd></>}
      {isLimit
        ? <><dt>지정가</dt><dd>{limitOk ? won(lim) : '—'}</dd>
          {now && <><dt>즉시 체결 예상가</dt><dd>{won(now.price)}</dd></>}</>
        : <><dt>예상 체결가</dt><dd>{won(fp.price)}</dd>
          {!easy && <><dt><TermLink id="slippage">슬리피지</TermLink>{fp.slipBp ? ` ${fp.slipBp}bp` : ''}</dt><dd>{slipWon ? `${side === 'buy' ? '+' : '−'}${won(slipWon)}` : '없음'}</dd></>}</>}
      <dt>주문 금액</dt><dd>{won(gross)}</dd>
      <dt><TermLink id="fee">수수료</TermLink> 0.10%</dt><dd>{won(commission)}</dd>
      {side === 'sell' && <><dt><TermLink id="transaction-tax">증권거래세</TermLink> 0.20%</dt><dd>{won(tax)}</dd></>}
      <dt className="total">{totalLabel}</dt><dd className="total">{won(totalWon)}</dd>
    </dl>
  );
  const overMax = invalidQty ? <p className="error" role="alert">수량은 1주 이상 정수로 입력해 주세요.</p>
    : n > max && <p className="error">가능한 수량을 넘었어요</p>;
  const howItFills = (
    <p className="hint">{easy
      ? (side === 'buy' ? '주문이 도착한 시세와 매수 수량에 따라 결제액이 달라질 수 있어요.' : '주문이 도착한 시세보다 한 칸(10원) 낮은 값부터 팔려요.')
      : isLimit
        ? (marketable ? (split?.restQty ? '남은 예약은 다음 호가부터 다시 확인해요. 체결이 나뉘면 수수료와 세금이 조금 달라질 수 있어요.' : '지금 호가에 닿는 수량은 바로 체결돼요.') : '시세가 지정가에 닿으면 그 가격에 체결돼요. 장 마감까지 안 닿으면 자동 취소돼요.') + (existing ? ' 이 종목의 기존 예약은 새 주문으로 바뀌어요.' : '')
        : side === 'buy' ? '가장 싼 매도 호가부터 차례로 사요. 수량이 많으면 더 비싼 호가까지 사게 돼요(슬리피지).' : `가장 비싼 매수 호가부터 차례로 팔아요. 시세보다 한 칸(10원) 낮은 값부터 시작해요(스프레드).`}</p>
  );
  const noQuote = !isLimit && !mf && <p className="error">{side === 'sell' ? '사려는 주문이 없어 지금은 시장가로 팔 수 없어요(하한가).' : '팔려는 주문이 없어 지금은 시장가로 살 수 없어요.'}</p>;
  const submitButton = (
    <button className={`go ${side}`} disabled={!online || !open || halt > 0 || busy || n < 1 || n > max || (isLimit && !limitOk) || (!isLimit && !mf)} onClick={submit}>{!online ? '다시 연결 중' : view.phase === 'news' ? `${Math.ceil(left)}초 후 장 시작` : halt ? `거래 정지 · ${halt}초 남음` : busy ? '요청 중' : `${isLimit && limitOk ? `${won(lim)}에 ` : ''}${n > 0 ? `${n.toLocaleString('ko-KR')}주 ` : ''}${sideLabel}${isLimit && !marketable ? ' 예약' : ''}`}</button>
  );
  const bookPanel = !easy && view.phase === 'trade' && <OrderBook book={book} price={stock.price} open={stock.openPrice} onPick={pickLevel} />;
  const kindPanel = !easy && <div className="seg kind" role="group" aria-label="주문 방식">
    <button aria-pressed={kind === 'market'} onClick={() => chooseKind('market')}>시장가 · 바로 체결</button>
    <button aria-pressed={kind === 'limit'} onClick={() => chooseKind('limit')}>지정가 · 예약</button>
  </div>;
  return (
    <div className="order">
      {existing && <div className="booked">
        <p><b>{existing.side === 'buy' ? '매수' : '매도'} {existing.qty.toLocaleString('ko-KR')}주 · 지정가 {won(existing.price)}</b> 예약 중 · 시세가 닿으면 체결, 안 닿으면 마감 때 자동 취소</p>
        <button className="ghost small" disabled={!online || !open || busy} onClick={doCancel}>예약 취소</button>
      </div>}
      {!intro && !upFront && bookPanel}
      <div className="seg side"><button data-s="buy" aria-pressed={side === 'buy'} onClick={() => { setSide('buy'); setQty(''); }}>매수</button><button data-s="sell" aria-pressed={side === 'sell'} onClick={() => { setSide('sell'); setQty(''); }}>매도</button></div>
      {easy ? null : intro ? <details className="more"><summary>주문 방식·호가창</summary>{kindPanel}{bookPanel}</details> : kindPanel}
      {isLimit && <>
        <label htmlFor="order-limit" className="hint"><TermLink id="limit-order">지정가</TermLink> · 오늘 가능 범위 {won(lo)}~{won(hi)}</label>
        <div className="stepper">
          <button aria-label="지정가 10원 내리기" onClick={() => nudge(-10)}>−</button>
          <input id="order-limit" inputMode="numeric" aria-invalid={!!limitText && !limitOk} value={limitText} onChange={e => setLimitText(e.target.value)} />
          <button aria-label="지정가 10원 올리기" onClick={() => nudge(10)}>+</button>
        </div>
        {!limitOk && limitText && <p className="error">10원 단위로, 가능 범위 안에서 정해 주세요</p>}
      </>}
      <label htmlFor="order-qty" className="hint">수량 · {side === 'buy' ? '최대' : '팔 수 있는 수량'} {max.toLocaleString('ko-KR')}주</label>
      <div className="stepper">
        <button aria-label="1주 빼기" onClick={() => setQty(String(Math.max(0, n - 1)))}>−</button>
        <input id="order-qty" inputMode="numeric" aria-invalid={invalidQty || n > max} value={qty} placeholder="0" onChange={e => setQty(e.target.value)} />
        <button aria-label="1주 더하기" onClick={() => setQty(String(n + 1))}>+</button>
      </div>
      <div className="pcts">{([[0.1, '10%'], [0.25, '25%'], [0.5, '50%'], [1, '최대']] as const).map(([r, label]) => <button key={label} onClick={() => setQty(String(Math.floor(max * r)))}>{label}</button>)}</div>
      {upFront ? <>
        {split && split.restQty > 0 ? <>
          <p className="order-total"><span>즉시 {nowQty}주 예상</span><b className="num">{side === 'buy' ? '−' : '+'}{won(split.immediate)}</b></p>
          <p className="order-total"><span>남은 {split.restQty}주</span><b className="num">{side === 'buy' ? `예약금 ${won(split.reserve)}` : '매도 예약'}</b></p>
        </> : <p className="order-total" data-tick={Math.max(0,(stock.ticks?.length??1)-1)}><span>{totalLabel}</span><b className="num">{won(totalWon)}</b></p>}
        {overMax}{noQuote}
        {submitButton}
        {costList}
        {howItFills}
        {bookPanel}
      </> : <>
        {costList}
        {overMax}
        {howItFills}
        {noQuote}
        {submitButton}
      </>}
    </div>
  );
}
/** 호가창: 위(파랑)는 팔려는 주문, 아래(빨강)는 사려는 주문. 가격을 누르면 그 가격으로 지정가를 채웁니다. */
/** 손절·익절 자동 주문 설정. 가격을 직접 넣거나 평균 단가 대비 ±5%·±10%를 고릅니다. */

export function StopEditor({ held, locked, price, setStop, toast }: { held: NonNullable<RoomView['portfolio']>['holdings'][number]; locked: number; price: number; setStop: PlayProps['setStop']; toast: (m: string) => void }) {
  const [stop, setStopText] = useState(held.stop ? String(held.stop) : '');
  const [take, setTakeText] = useState(held.take ? String(held.take) : '');
  const [busy, setBusy] = useState(false);
  const round10 = (v: number) => Math.round(v / 10) * 10;
  const ns = stop ? positiveInteger(stop) : null, nt = take ? positiveInteger(take) : null;
  const err = ns !== null && (!ns || ns >= price || ns % 10) ? '손절가는 지금 시세보다 낮게, 10원 단위로' : nt !== null && (nt <= price || nt % 10) ? '익절가는 지금 시세보다 높게, 10원 단위로' : '';
  const save = async (s: number | null, t: number | null) => {
    setBusy(true);
    const r = await setStop(held.code, s, t);
    setBusy(false);
    toast(r.ok ? (s === null && t === null ? '손절·익절을 해제했어요' : '손절·익절을 걸었어요') : r.reason ?? '설정하지 못했습니다');
  };
  const on = held.stop || held.take;
  return (
    <details className="company stops" open={!!on}>
      <summary>손절·익절 자동 주문{on ? ` · ${held.stop ? `손절 ${won(held.stop)}` : ''}${held.stop && held.take ? ' · ' : ''}${held.take ? `익절 ${won(held.take)}` : ''}` : ''}</summary>
      <p className="hint">시세가 정한 값에 닿으면 매도 예약에 묶이지 않은 주식만 <TermLink id="market-order">시장가</TermLink>로 팔아요. 결과 공개로 값이 건너뛰면 정한 값보다 불리하게 팔릴 수 있어요.</p>
      {locked > 0 && <p className="hint strong" role="status">매도 예약 {locked}주 · 지금 자동 매도 가능 {held.qty - locked}주. 예약 중에도 설정은 유지돼요.</p>}
      <div className="stop-grid">
        <label><span><TermLink id="stop-loss">손절가</TermLink></span><input inputMode="numeric" value={stop} placeholder="없음" onChange={e => setStopText(e.target.value)} /></label>
        <div className="pcts">{[5, 10].map(pc => <button key={pc} onClick={() => setStopText(String(round10(held.avgCost * (100 - pc) / 100)))}>평균 −{pc}%</button>)}</div>
        <label><span><TermLink id="take-profit">익절가</TermLink></span><input inputMode="numeric" value={take} placeholder="없음" onChange={e => setTakeText(e.target.value)} /></label>
        <div className="pcts">{[5, 10].map(pc => <button key={pc} onClick={() => setTakeText(String(round10(held.avgCost * (100 + pc) / 100)))}>평균 +{pc}%</button>)}</div>
      </div>
      {err && <p className="error">{err}</p>}
      <div className="btn-row">
        <button className="ghost" disabled={busy || !!err || (ns === null && nt === null)} onClick={() => save(ns, nt)}>걸기</button>
        {on && <button className="ghost" disabled={busy} onClick={() => { setStopText(''); setTakeText(''); save(null, null); }}>해제</button>}
      </div>
    </details>
  );
}
export function OrderBook({ book, price, open, onPick }: { book: QuoteBook; price: number; open: number; onPick: (p: number) => void }) {
  const asks = book.asks.slice(0, BOOK_SHOW).reverse(), bids = book.bids.slice(0, BOOK_SHOW);
  const maxQ = Math.max(1, ...asks.map(a => a.qty), ...bids.map(b => b.qty));
  const pctOf = (p: number) => { const bp = Math.round((p - open) * 10000 / open); return `${bp > 0 ? '+' : bp < 0 ? '−' : ''}${(Math.abs(bp) / 100).toFixed(2)}%`; };
  const row = (l: { price: number; qty: number }, kind: 'ask' | 'bid') => (
    <tr key={`${kind}${l.price}`} className={`${kind}${l.price === price ? ' now' : ''}`}>
      <td>{kind === 'ask' && <><i style={{ width: `${Math.round(l.qty / maxQ * 100)}%` }} />{l.qty.toLocaleString('ko-KR')}</>}</td>
      <td><button type="button" className="lvl" onClick={() => onPick(l.price)} aria-label={`${l.price.toLocaleString('ko-KR')}원으로 지정가 채우기`}><b className="num">{l.price.toLocaleString('ko-KR')}</b><small>{pctOf(l.price)}</small></button></td>
      <td>{kind === 'bid' && <><i style={{ width: `${Math.round(l.qty / maxQ * 100)}%` }} />{l.qty.toLocaleString('ko-KR')}</>}</td>
    </tr>
  );
  return (
    <figure className="qbook">
      <table aria-label="호가창">
        <thead><tr><th>팔려는 수량</th><th>가격</th><th>사려는 수량</th></tr></thead>
        <tbody>{asks.map(a => row(a, 'ask'))}{bids.map(b => row(b, 'bid'))}</tbody>
      </table>
      <figcaption className="chart-note"><TermLink id="order-book">호가창</TermLink> · 가격을 누르면 그 값으로 <TermLink id="limit-order">지정가</TermLink>를 채워요. 상대방은 가상 시장이고, 수량은 1초마다 바뀌어요.</figcaption>
    </figure>
  );
}
/** 떡상 지수: 이번 판 10종목의 시가총액 가중 지수(시작 1,000). 라운드 종료 값과 지금 값을 작은 그래프로 */
/** 배당 일정 안내: 기준일 전·당일·배당락 라운드에 보여 줍니다. */
/** 장중 속보가 뜨면 화면 위에서 큼직하게 내려옵니다. 주문을 막지 않도록 아래쪽은 그대로 쓸 수 있고, 5초 뒤 저절로 닫힙니다. */

export function CompanyInfo({ stock }: { stock: StockView }) {
  const f = fundOf(stock.code), per = perOf(stock.code, stock.price), dy = dividendYieldBp(stock.code, stock.price);
  return (
    <details className="company">
      {/* 요약 줄에 시가총액·PER을 적어 두면 처음 하는 사람에게 읽을 숫자만 늘어서 안으로 넣었습니다(2026-11 결정) */}
      <summary>기업 정보 · 지난해 실적과 PER</summary>
      <dl className="kv">
        <dt>발행 주식 수</dt><dd className="num">{(f.shares / 10000).toLocaleString('ko-KR')}만 주</dd>
        <dt><TermLink id="market-cap">시가총액</TermLink></dt><dd className="num">{formatEok(marketCapWon(stock.code, stock.price))}</dd>
        <dt>지난해 <TermLink id="net-income">순이익</TermLink></dt><dd className={`num ${f.netIncome < 0 ? 'down' : ''}`}>{f.netIncome < 0 ? `−${Math.abs(f.netIncome).toLocaleString('ko-KR')}억 원(적자)` : `${f.netIncome.toLocaleString('ko-KR')}억 원`}</dd>
        <dt><TermLink id="per">PER</TermLink></dt><dd className="num">{per === null ? '적자라 계산하지 않음' : `${per}배`}</dd>
        <dt>주당 <TermLink id="dividend">배당금</TermLink></dt><dd className="num">{f.dps ? `${f.dps.toLocaleString('ko-KR')}원 · ` : '없음'}{f.dps ? <><TermLink id="dividend-yield">배당수익률</TermLink> {pctBp(dy)}</> : null}</dd>
      </dl>
      <p className="hint">가상 기업의 지어낸 숫자입니다. PER은 지금 주가로 계산해서 주가가 오르면 함께 올라갑니다.</p>
    </details>
  );
}
