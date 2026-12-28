import { useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { DISCLAIMER, formatPct, GROUPS, STOCKS } from '../../shared/rules';
import type { Portfolio, PriceBreakdown, Side, StockView } from '../../shared/types';
import { Rich, TermLink } from './glossary/GlossaryContext';
import { replayAt, replayPath, replayTicks, useReplay } from './fx';
import { bucketCandles, CANDLE_SECONDS, candleInterval, probeIndex } from './live';
import { logoVariant } from './sectors';
import { GLYPH } from './glyphs';
import { carriedPosition } from './decision';
import { useTheme } from './theme';

export const won = (n: number) => `${Math.round(n).toLocaleString('ko-KR')}원`;
export const signedWon = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(Math.round(n)).toLocaleString('ko-KR')}원`;
export const pctBp = (bp: number) => formatPct(bp, 2);
export {displayReturn as pct} from './recordStore';
export function formatCountdown(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

export const dir = (x: number) => (x > 0 ? 'up' : x < 0 ? 'down' : 'flat');
export const arrow = (x: number) => (x > 0 ? '▲' : x < 0 ? '▼' : '·');

export function Disclaimer() { return <p className="disclaimer">{DISCLAIMER}</p>; }

/** 로고: 파란 상승 화살표 + 이름 */
export function Logo() {
  return (
    <p className="logo"><span className="logo-mark" aria-hidden="true">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M3 17l6-6 4 4 8-8" /><path d="M15 7h6v6" /></svg>
    </span>떡상개론</p>
  );
}
/** 밝은·어두운 화면 전환 버튼 */
export function ThemeToggle() {
  const [theme, setTheme] = useTheme();
  const dark = theme === 'dark';
  return (
    <button className="theme-btn" aria-label={dark ? '밝은 화면으로 바꾸기' : '어두운 화면으로 바꾸기'} aria-pressed={dark} onClick={() => setTheme(dark ? 'light' : 'dark')}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {dark ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></> : <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />}
      </svg>
    </button>
  );
}
export function Chevron() {
  return <svg className="chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>;
}
/** 종목 머리글자 동그라미. 같은 업종은 같은 색입니다. */
const avatarColor = (code: string) => { const s = STOCKS.find(x => x.code === code); return s ? GROUPS[s.group].color : '#8B95A1'; };
export function StockAvatar({ code, name }: { code: string; name: string }) {
  const s = STOCKS.find(x => x.code === code);
  if (!s) return <span className="avatar" style={{ background: avatarColor(code) }} aria-hidden="true">{name[0]}</span>;
  const v = logoVariant(code), stroke = s.group === 'cold' || s.group === 'bio' || s.group === 'stage' || s.group === 'chips' || s.group === 'games';
  return (
    <span className={`avatar logo-${v}`} style={{ background: avatarColor(code) }} aria-hidden="true">
      <svg width="36" height="36" viewBox="0 0 36 36">
        {v === 1 && <circle cx="18" cy="18" r="14.5" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.5" />}
        {v === 2 && <rect x="5" y="5" width="26" height="26" rx="7" fill="#fff" fillOpacity=".2" />}
        {v === 3 && <path d="M4 26h28" stroke="#fff" strokeOpacity=".7" strokeWidth="2" strokeLinecap="round" />}
        {v === 4 && <path d="M18 3.5 31 11v14L18 32.5 5 25V11z" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="1.5" strokeLinejoin="round" />}
        <g transform={v === 3 ? 'translate(7.5 5) scale(.88)' : 'translate(6 6)'}>
          <path d={GLYPH[s.group]} fill={stroke ? 'none' : '#fff'} stroke="#fff" strokeWidth={stroke ? 2 : 0.6} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </svg>
    </span>
  );
}

/** 폭죽: 색종이 조각이 위에서 떨어집니다. 움직임 줄이기 설정이면 그리지 않습니다(CSS). */
const CONFETTI_COLORS = ['var(--up)', 'var(--gold)', 'var(--led)', 'var(--good)', 'var(--down)'];
export function Confetti({ count = 36 }: { count?: number }) {
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => {
        /* 조각마다 자리·늦음·기울기를 번호로 정해 매번 같은 모양이 나오게 합니다 */
        const left = (i * 37) % 100, delay = (i * 53) % 600, dur = 1600 + (i * 71) % 900, rot = (i * 47) % 360;
        return <i key={i} style={{ left: `${left}%`, background: CONFETTI_COLORS[i % CONFETTI_COLORS.length], animationDelay: `${delay}ms`, animationDuration: `${dur}ms`, '--rot': `${rot}deg` } as CSSProperties} />;
      })}
    </div>
  );
}

export const bpText = (bp: number) => `${bp > 0 ? '+' : bp < 0 ? '−' : ''}${Math.abs(bp).toLocaleString('ko-KR')}bp`;

/** 그래프 점을 눌렀을 때 보여 주는 변동 근거 */
export function BreakdownPanel({ b }: { b: PriceBreakdown }) {
  return (
    <div className="breakdown">
      <p className="bd-title">R{String(b.round).padStart(2, '0')} · {b.summary}</p>
      <dl className="kv">
        <dt><TermLink id="open-price">시가</TermLink></dt><dd className="num">{won(b.basePrice)}</dd>
        {!!b.exDividend && <><dt><TermLink id="ex-dividend">배당락</TermLink></dt><dd className="num">주당 −{won(b.exDividend)} (시가에 반영)</dd></>}
        <dt><TermLink id="close-price">종가</TermLink></dt><dd className="num">{won(b.closePrice)}</dd>
        {b.high !== undefined && b.low !== undefined && <><dt><TermLink id="high-low">고가·저가</TermLink></dt><dd className="num">{won(b.high)} · {won(b.low)}</dd></>}
        {b.preClose !== undefined && <><dt>장 마감 직전 시세</dt><dd className="num">{won(b.preClose)}</dd>
          <dt>결과 공개로 움직인 몫</dt><dd className={`num ${dir(b.closePrice - b.preClose)}`}>{signedWon(b.closePrice - b.preClose)} ({pctBp(Math.round((b.closePrice - b.preClose) * 10000 / b.preClose))})</dd></>}
        {b.volume !== undefined && <><dt><TermLink id="volume">거래량</TermLink></dt><dd className="num">{b.volume.toLocaleString('ko-KR')}주{b.volume > 0 ? ` (매수 ${(b.buyQty ?? 0).toLocaleString('ko-KR')} · 매도 ${(b.sellQty ?? 0).toLocaleString('ko-KR')})` : ''}</dd></>}
        <dt>실제 <TermLink id="change-rate">등락률</TermLink></dt><dd className={`num ${dir(b.changeBp)}`}>{arrow(b.changeBp)} {pctBp(b.changeBp)}</dd>
      </dl>
      <h4>변동 근거</h4>
      <ul className="bd-list">
        {b.events.map((e, i) => <li key={i}><span><b>{e.label}</b><small><Rich text={e.reason} /></small></span><span className={`num ${dir(e.bp)}`}>{bpText(e.bp)}</span></li>)}
        {!b.events.length && <li><span>이 종목에 직접 영향을 준 사건은 없었습니다</span></li>}
        <li><span><TermLink id="systematic-risk">공통 시장 변동</TermLink></span><span className={`num ${dir(b.marketBp)}`}>{bpText(b.marketBp)}</span></li>
        <li><span><TermLink id="volatility">종목 변동</TermLink></span><span className={`num ${dir(b.stockBp)}`}>{bpText(b.stockBp)}</span></li>
        <li className="bd-sum"><span>합계</span><span className={`num ${dir(b.rawBp)}`}>{bpText(b.rawBp)}</span></li>
      </ul>
      {b.capped && <p className="note">합계 {bpText(b.rawBp)}에 ±2,000<TermLink id="bp">bp</TermLink> 제한을 적용해 {bpText(b.cappedBp)}로 조정했어요.</p>}
      {b.limit && <p className="note"><TermLink id="price-limit">{b.limit === 'upper' ? '상한가' : '하한가'}</TermLink> {won(b.limit === 'upper' ? b.upperLimit : b.lowerLimit)}이 적용됐어요.</p>}
      {b.roundingWon !== 0 && <p className="note">10원 단위 반올림으로 가격이 {signedWon(b.roundingWon)} 조정되어, 실제 등락률이 합계와 조금 다를 수 있습니다.</p>}
    </div>
  );
}

/** 라운드 봉 차트. 한 라운드가 봉 하나입니다.
    시가 = 라운드 시작 가격, 고가·저가 = 1초 시세와 종료가 중 최고·최저, 종가 = 결과 공개 뒤 종료가.
    주문 시간에는 지금까지의 시세로 만들어지는 중인 봉을 점선으로 그립니다.
    아래 막대는 라운드별 체결 수량(거래량)입니다. 매수가 많으면 빨강, 매도가 많으면 파랑.
    봉을 누르면 그 라운드의 변동 이유를 봅니다. */
export function PriceChart({ stock, totalRounds, selected, onSelect, live = false, fills = [] }: { fills?: Portfolio['fillLog']; stock: StockView; totalRounds: number; selected: number | null; onSelect: (round: number) => void; live?: boolean }) {
  const W = 340, H = 214, L = 8, R = 78, T = 14, B = 22;   /* R: 오른쪽 가격 라벨 자리. 좁으면 '시작 12,400'이 잘립니다 */
  const VOL = 30, GAP = 6;                                    /* 아래 거래량 막대 영역 */
  const PB = B + VOL + GAP;                                   /* 가격 영역의 아래 여백 */
  const candles = stock.history.map(h => ({ round: h.round, open: h.basePrice, close: h.closePrice, high: h.high ?? Math.max(h.basePrice, h.closePrice), low: h.low ?? Math.min(h.basePrice, h.closePrice), volume: h.volume ?? 0, buy: h.buyQty ?? 0, sell: h.sellQty ?? 0 }));
  /* 만들어지는 중인 봉: 주문 시간·집계 중에 장중 시세가 있고, 아직 이 라운드 기록이 없을 때 */
  const forming = live && stock.ticks && stock.ticks.length
    ? { round: stock.history.length + 1, open: stock.ticks[0], close: stock.ticks[stock.ticks.length - 1], high: Math.max(...stock.ticks), low: Math.min(...stock.ticks) } : null;
  const trades = fills.filter(f=>f.code===stock.code);
  const selectedTrades = trades.filter(f=>f.round===selected);
  const day=stock.history.find(h=>h.round===selected);
  const held=day&&carriedPosition(day,trades);
  const vals = [stock.startPrice, ...trades.map(f=>f.price), ...candles.flatMap(c => [c.high, c.low]), ...(forming ? [forming.high, forming.low] : [])];
  const lo0 = Math.min(...vals), hi0 = Math.max(...vals);
  const pad = Math.max((hi0 - lo0) * .1, stock.startPrice * .02);
  const lo = lo0 - pad, hi = hi0 + pad;
  const slot = (W - L - R) / (totalRounds + 0.5);
  const x = (r: number) => L + slot * (r - 0.25);
  const y = (v: number) => T + (hi - v) / (hi - lo) * (H - T - PB);
  const maxVol = Math.max(0, ...stock.history.map(h => h.volume ?? 0));
  const volH = (v: number) => maxVol > 0 ? Math.max(v > 0 ? 2 : 0, v / maxVol * VOL) : 0;
  const bw = Math.min(16, slot * 0.55);
  const focus = candles.find(c => c.round === selected) ?? candles.at(-1);
  const showStart = !focus || Math.abs(y(focus.close) - y(stock.startPrice)) > 14;
  const colorOf = (c: { open: number; close: number }) => c.close > c.open ? 'var(--up)' : c.close < c.open ? 'var(--down)' : 'var(--faint)';
  return (
    <figure className="chart-fig">
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`${stock.name} 라운드별 봉 차트`}>
        <line x1={L} x2={W - R} y1={y(stock.startPrice)} y2={y(stock.startPrice)} stroke="var(--chev)" strokeDasharray="3 3" strokeWidth=".8" />
        {showStart && <text x={W - R + 6} y={y(stock.startPrice) + 4} fontSize="11" fill="var(--muted)">시작 {stock.startPrice.toLocaleString('ko-KR')}</text>}
        {Array.from({ length: totalRounds }, (_, i) => i + 1).filter(r => totalRounds <= 5 || r % 2 === 1).map(r => <text key={r} x={x(r)} y={H - 6} fontSize="11" textAnchor="middle" fill="var(--muted)">R{r}</text>)}
        {candles.map(c => {
          const col = colorOf(c), top = Math.max(c.open, c.close), bottom = Math.min(c.open, c.close);
          const label = `${c.round}라운드: 시가 ${c.open.toLocaleString('ko-KR')}원, 종가 ${c.close.toLocaleString('ko-KR')}원, 고가 ${c.high.toLocaleString('ko-KR')}원, 저가 ${c.low.toLocaleString('ko-KR')}원, 거래량 ${c.volume.toLocaleString('ko-KR')}주. 변동 이유 보기`;
          return (
            <g key={c.round} onClick={() => onSelect(c.round)} role="button" aria-pressed={selected === c.round} aria-label={label} tabIndex={0} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(c.round); } }} style={{ cursor: 'pointer' }}>
              <rect x={x(c.round) - slot / 2} y={T - 6} width={slot} height={H - T - B + 10} rx="6" fill={selected === c.round ? 'var(--led-soft)' : 'transparent'} />
              {c.volume > 0 && <rect x={x(c.round) - bw / 2} y={H - B - volH(c.volume)} width={bw} height={volH(c.volume)} rx="1.5" fill={c.buy >= c.sell ? 'var(--up)' : 'var(--down)'} opacity=".35" />}
              <line x1={x(c.round)} x2={x(c.round)} y1={y(c.high)} y2={y(c.low)} stroke={col} strokeWidth="1.5" />
              <rect x={x(c.round) - bw / 2} y={y(top)} width={bw} height={Math.max(2, y(bottom) - y(top))} rx="2" fill={col} />
              {trades.filter(f=>f.round===c.round).map((f,i)=>{
                const buy=f.side==='buy';
                return <path key={i} className="fill-mark" aria-hidden="true"
                  transform={`translate(${x(c.round)+(buy?-1:1)*Math.min(11,slot*.32)} ${y(f.price)})`}
                  d={buy?'M0 -4 L4 3 H-4 Z':'M0 4 L4 -3 H-4 Z'} fill={buy?'var(--up)':'var(--down)'}
                  stroke="var(--panel)" strokeWidth="1"/>;
              })}
            </g>
          );
        })}
        {forming && (() => {
          const col = colorOf(forming), top = Math.max(forming.open, forming.close), bottom = Math.min(forming.open, forming.close);
          return <g aria-label={`${forming.round}라운드 진행 중: 시가 ${forming.open.toLocaleString('ko-KR')}원, 지금 ${forming.close.toLocaleString('ko-KR')}원`}>
            <line x1={x(forming.round)} x2={x(forming.round)} y1={y(forming.high)} y2={y(forming.low)} stroke={col} strokeWidth="1.5" strokeDasharray="2 2" />
            <rect x={x(forming.round) - bw / 2} y={y(top)} width={bw} height={Math.max(2, y(bottom) - y(top))} rx="2" fill="var(--panel)" stroke={col} strokeWidth="1.5" strokeDasharray="3 2" />
          </g>;
        })()}
        {focus && <text x={W - R + 4} y={y(focus.close) + 4} fontSize="11" fontWeight="700" fill={colorOf(focus)}>R{focus.round} {focus.close.toLocaleString('ko-KR')}</text>}
      </svg>
      <figcaption className="chart-note">
        {day&&trades.length>0&&<div className="candle-fills" aria-live="polite">
          <b>{selected}라운드 내 체결</b>
          {held?<span className={dir(held.change)}>없음 · {held.qty}주 계속 보유 · 주가 변동 {signedWon(held.change)}</span>
            :selectedTrades.length===0?'없음':selectedTrades.map((f,i)=><span key={i} className={f.side==='buy'?'up':'down'}>
            {f.side==='buy'?'▲ 매수':'▼ 매도'} {f.qty}주 × {won(f.price)}
          </span>)}
        </div>}
        <span className="legend up" aria-hidden="true" /> 오름 <span className="legend down" aria-hidden="true" /> 내림 ·{' '}
        <TermLink id="candle">봉</TermLink> 하나가 라운드 하나(하루)예요. 점선 봉은 지금 만들어지는 중이에요. 아래 막대는 <TermLink id="volume">거래량</TermLink>. 봉을 누르면 이유가 나와요.
      </figcaption>
    </figure>
  );
}

/** 결과 화면의 봉 재생. 이번 라운드 1초 시세를 빠르게 다시 보여 주고, 마지막에 결과 공개로 종료가까지 움직입니다.
    예전 기록처럼 시세가 없으면 시가→꼬리→종가 순서의 단순 경로(연출)를 씁니다(client/src/fx.ts replayAt). */
export function CandleReplay({ b, name, ticks }: { b: PriceBreakdown; name: string; ticks?: number[] }) {
  const high = b.high ?? Math.max(b.basePrice, b.closePrice), low = b.low ?? Math.min(b.basePrice, b.closePrice);
  const { t, replay } = useReplay(ticks && ticks.length > 1 ? 3200 : 2400);
  const real = ticks && ticks.length > 1 ? [...ticks, b.closePrice] : null;
  const now = real ? replayTicks(real, t) : replayAt(replayPath(b.basePrice, high, low, b.closePrice), t);
  const W = 300, H = 132, T = 12, Bm = 12, cx = 70, bw = 28;
  const pad = Math.max((high - low) * .12, b.basePrice * .004);
  const hi = high + pad, lo = low - pad;
  const y = (v: number) => T + (hi - v) / (hi - lo) * (H - T - Bm);
  const col = now.price > b.basePrice ? 'var(--up)' : now.price < b.basePrice ? 'var(--down)' : 'var(--faint)';
  const chg = Math.round((now.price - b.basePrice) * 10000 / b.basePrice);
  const revealed = real ? t >= 1 : true;
  return (
    <figure className="replay">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${name} 이번 라운드 봉: 시가 ${b.basePrice.toLocaleString('ko-KR')}원, 고가 ${high.toLocaleString('ko-KR')}원, 저가 ${low.toLocaleString('ko-KR')}원, 종가 ${b.closePrice.toLocaleString('ko-KR')}원`}>
        <line x1={cx - 40} x2={W - 8} y1={y(b.basePrice)} y2={y(b.basePrice)} stroke="var(--chev)" strokeDasharray="3 3" strokeWidth=".8" />
        <text x={W - 8} y={y(b.basePrice) - 4} fontSize="11" textAnchor="end" fill="var(--muted)">시가 {b.basePrice.toLocaleString('ko-KR')}</text>
        <line x1={cx} x2={cx} y1={y(now.high)} y2={y(now.low)} stroke={col} strokeWidth="2" />
        <rect x={cx - bw / 2} y={y(Math.max(b.basePrice, now.price))} width={bw} height={Math.max(2, Math.abs(y(now.price) - y(b.basePrice)))} rx="3" fill={col} />
        <line x1={cx + bw / 2 + 4} x2={cx + bw / 2 + 18} y1={y(now.price)} y2={y(now.price)} stroke={col} strokeWidth="1.5" />
        <text x={cx + bw / 2 + 22} y={y(now.price) + 5} fontSize="15" fontWeight="700" fill={col} className="num">{now.price.toLocaleString('ko-KR')}원 {chg > 0 ? '+' : chg < 0 ? '−' : ''}{(Math.abs(chg) / 100).toFixed(2)}%</text>
        {real && <text x={cx + bw / 2 + 22} y={y(now.price) + 22} fontSize="11" fill="var(--muted)">{revealed ? '결과 공개 뒤 종료가' : '장중 시세 재생'}</text>}
      </svg>
      <figcaption className="chart-note">
        <TermLink id="candle">봉</TermLink> 재생 · {real ? <>이번 라운드 1초 시세를 빠르게 다시 보여 주고, 마지막에 뉴스 결과 공개로 종료가까지 움직여요.</> : <>시가와 종가는 실제 계산값, 그 사이 움직임과 꼬리는 <b>연출</b>이에요.</>}{' '}
        {t >= 1 && <button type="button" className="link small" onClick={replay}>다시 보기</button>}
      </figcaption>
    </figure>
  );
}

/** 이번 라운드 장중 시세 그래프. 선(1초)과 10초봉을 고를 수 있습니다.
    결과 시간에는 마지막에 결과 공개로 움직인 몫을 점선으로 이어 줍니다.
    이동평균선은 초보자에게 읽을 것만 늘렸고 1초 시세에서는 뜻이 약해 뺐습니다(2026-11 결정). 일봉과 차트 연습실에만 둡니다. */
export function LiveChart({ stock, steps, closing, breaking, fills, mode }: {
  stock: StockView; steps: number; closing: PriceBreakdown | null;
  breaking: { tick: number; headline: string; scope: string } | null;
  fills: { tick: number; side: Side; qty: number; price: number }[];
  mode: 'line' | 'candle';
}) {
  const ticks = stock.ticks ?? [];
  const shownBreaking = breaking && breaking.tick < ticks.length ? breaking : null;
  const marker = shownBreaking?.scope === '다른 업종' ? 'var(--muted)' : 'var(--gold)';
  const shownFills = fills.filter(f => f.tick < ticks.length).map(f => ({
    ...f, label: `${f.side === 'buy' ? '매수' : '매도'} ${f.qty.toLocaleString('ko-KR')}주 · ${won(f.price)}`
  }));
  const events = [
    ...shownFills,
    ...(shownBreaking ? [{ tick: shownBreaking.tick, label: `${shownBreaking.scope} 속보 · ${shownBreaking.headline}` }] : [])
  ].sort((a, b) => a.tick - b.tick);
  const W = 340, H = 130, L = 8, R = 70, T = 12, B = 18;
  const n = Math.max(steps, ticks.length - 1, 1);
  const end = closing && closing.basePrice === ticks[0] ? closing.closePrice : null;
  const vals = [...ticks, ...shownFills.map(f => f.price), ...(end !== null ? [end] : [])];
  const lo0 = Math.min(...vals), hi0 = Math.max(...vals);
  const pad = Math.max((hi0 - lo0) * .12, ticks[0] * .003);
  const lo = lo0 - pad, hi = hi0 + pad;
  const x = (k: number) => L + (W - L - R) * k / (n + (end !== null ? 4 : 0));
  const y = (v: number) => T + (hi - v) / (hi - lo) * (H - T - B);
  const last = ticks[ticks.length - 1];
  const col = last > ticks[0] ? 'var(--up)' : last < ticks[0] ? 'var(--down)' : 'var(--faint)';
  const path = (pts: [number, number][]) => pts.map(([k, v], i) => `${i ? 'L' : 'M'}${x(k).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const candles = mode === 'candle' ? bucketCandles(ticks, CANDLE_SECONDS) : [];
  const [selected, setSelected] = useState<number | null>(null);
  const candle = candles[Math.min(selected ?? candles.length - 1, candles.length - 1)];
  const interval = candle && candleInterval(candle.i, ticks.length - 1, n);
  /* 십자선: 그래프를 누르거나 끌면 그 시각의 가격을 보여 줍니다 */
  const [probe, setProbe] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const onProbe = (e: PointerEvent<SVGSVGElement>) => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box || box.width === 0) return;
    const px = (e.clientX - box.left) / box.width * W;
    if (mode === 'candle') {
      const i = Math.floor((px - L) / (x(CANDLE_SECONDS) - L));
      setSelected(Math.max(0, Math.min(i, candles.length - 1)));
    } else setProbe(probeIndex(px, L, x(1) - x(0), ticks.length));
  };
  const pk = probe !== null ? Math.min(probe, ticks.length - 1) : null;
  return (
    <figure className="chart-fig live-chart">
      {candle && interval ? <div className="candle-info">
        <div className="candle-nav">
          <button aria-label="이전 봉" disabled={candle.i === 0} onClick={() => setSelected(candle.i - 1)}>‹</button>
          <strong>{interval.start}~{interval.end}초 · {interval.complete ? '완성' : '진행 중'}</strong>
          <button aria-label="다음 봉" disabled={candle.i === candles.length - 1} onClick={() => setSelected(candle.i + 1)}>›</button>
        </div>
        <div className="candle-prices num">
          <span>시가 <b>{won(candle.open)}</b></span><span>고가 <b>{won(candle.high)}</b></span>
          <span>저가 <b>{won(candle.low)}</b></span><span>{interval.complete ? '종가' : '임시 종가'} <b className={dir(candle.close - candle.open)}>{won(candle.close)}</b></span>
        </div>
        <p className="hint">봉을 눌러 비교해 보세요. {selected !== null && <button className="link" onClick={() => setSelected(null)}>최신 봉으로</button>}</p>
      </div> : <p className="probe num" aria-live="off">{pk !== null
        ? <>{pk}초 · <b>{ticks[pk].toLocaleString('ko-KR')}원</b> <span className={ticks[pk] > ticks[0] ? 'up' : ticks[pk] < ticks[0] ? 'down' : 'flat'}>{formatPct(Math.round((ticks[pk] - ticks[0]) * 10000 / ticks[0]), 2)}</span></>
        : <span className="hint">그래프를 누르거나 끌면 그 시각의 가격이 나와요</span>}</p>}
      <svg ref={svgRef} className="probe-area" onPointerDown={onProbe} onPointerMove={e => { if (e.buttons || e.pointerType === 'touch') onProbe(e); }} onPointerLeave={() => setProbe(null)} onPointerUp={e => { if (e.pointerType !== 'mouse') setTimeout(() => setProbe(null), 1500); }}
        viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${stock.name} 이번 라운드 시세: 시가 ${ticks[0].toLocaleString('ko-KR')}원, 지금 ${last.toLocaleString('ko-KR')}원${end !== null ? `, 결과 공개 뒤 ${end.toLocaleString('ko-KR')}원` : ''}`}>
        <line x1={L} x2={W - R} y1={y(ticks[0])} y2={y(ticks[0])} stroke="var(--chev)" strokeDasharray="3 3" strokeWidth=".8" />
        <text x={W - R + 6} y={y(ticks[0]) + 4} fontSize="11" fill="var(--muted)">시가 {ticks[0].toLocaleString('ko-KR')}</text>
        {mode === 'line' && <path d={path(ticks.map((v, k) => [k, v]))} fill="none" stroke={col} strokeWidth="1.8" strokeLinejoin="round" />}
        {mode === 'candle' && candles.map(c => {
          const { start, complete } = candleInterval(c.i, ticks.length - 1, n);
          const width = x(Math.min(n, start + CANDLE_SECONDS)) - x(start);
          const cx = x(start) + width / 2, cw = width * .6;
          const cc = c.close > c.open ? 'var(--up)' : c.close < c.open ? 'var(--down)' : 'var(--faint)';
          return <g key={c.i}>
            {candle.i === c.i && <rect x={x(start)} y={T - 4} width={width} height={H - T - B + 8} rx="4" fill="var(--led-soft)" />}
            <line x1={cx} x2={cx} y1={y(c.high)} y2={y(c.low)} stroke={cc} strokeWidth="1.2" />
            <rect x={cx - cw / 2} y={y(Math.max(c.open, c.close))} width={cw} height={Math.max(1.5, Math.abs(y(c.open) - y(c.close)))}
              stroke={cc} strokeDasharray={complete ? undefined : '3 2'} fill={complete ? cc : 'var(--panel)'} rx="1" /></g>;
        })}
        {mode === 'line' && <circle cx={x(ticks.length - 1)} cy={y(last)} r="3" fill={col} />}
        {shownBreaking && <g className="chart-breaking">
          <title>{shownBreaking.scope} 속보 · {shownBreaking.headline}</title>
          <line x1={x(shownBreaking.tick)} x2={x(shownBreaking.tick)} y1={T} y2={H - B} stroke={marker} strokeWidth="1.5" strokeDasharray="3 3" />
          <circle cx={x(shownBreaking.tick)} cy={T} r="3" fill={marker} />
        </g>}
        {shownFills.map((f, i) => {
          const px = x(f.tick), py = y(f.price), buy = f.side === 'buy', sign = buy ? -1 : 1;
          return <g className="chart-fill" key={i}>
            <title>{f.label}</title>
            <polygon points={`${px},${py + sign * 5} ${px - 4},${py - sign * 3} ${px + 4},${py - sign * 3}`}
              fill={buy ? 'var(--up)' : 'var(--down)'} stroke="var(--panel)" strokeWidth="1" />
          </g>;
        })}
        {end !== null && <>
          <line x1={x(ticks.length - 1)} x2={x(n + 4)} y1={y(last)} y2={y(end)} stroke={end >= last ? 'var(--up)' : 'var(--down)'} strokeWidth="1.8" strokeDasharray="4 3" />
          <circle cx={x(n + 4)} cy={y(end)} r="3.5" fill={end >= last ? 'var(--up)' : 'var(--down)'} />
          <text x={W - R + 6} y={y(end) + 4} fontSize="12" fontWeight="700" fill={end >= last ? 'var(--up)' : 'var(--down)'}>{end.toLocaleString('ko-KR')}</text>
        </>}
        {end === null && Math.abs(y(last) - y(ticks[0])) > 13 && <text x={W - R + 6} y={y(last) + 4} fontSize="12" fontWeight="700" fill={col}>{last.toLocaleString('ko-KR')}</text>}
        {pk !== null && <g pointerEvents="none">
          <line x1={x(pk)} x2={x(pk)} y1={T - 4} y2={H - B} stroke="var(--fg-3)" strokeWidth=".8" strokeDasharray="2 2" />
          <line x1={L} x2={W - R} y1={y(ticks[pk])} y2={y(ticks[pk])} stroke="var(--fg-3)" strokeWidth=".8" strokeDasharray="2 2" />
          <circle cx={x(pk)} cy={y(ticks[pk])} r="3.5" fill="var(--panel)" stroke="var(--fg)" strokeWidth="1.5" />
        </g>}
        <text x={L} y={H - 4} fontSize="10" fill="var(--muted)">장 시작</text>
        <text x={x(n)} y={H - 4} fontSize="10" textAnchor="end" fill="var(--muted)">장 마감</text>
      </svg>
      <figcaption className="chart-note">이번 라운드 시세{end !== null ? ' · 장 마감 오른쪽 점선은 결과 공개 뒤 움직인 몫' : ''}
        {shownBreaking && ` · 세로선은 ${shownBreaking.scope} 속보`}{shownBreaking?.scope === '다른 업종' && ' (발표 시점만 표시)'}{shownFills.length > 0 && ' · ▲ 내 매수, ▼ 내 매도'}
        {events.length > 0 && <details className="chart-events">
          <summary>속보와 내 체결 {events.length}건</summary>
          <ul>{events.map(({ tick, label }, i) => <li key={i}>{formatCountdown(tick)} · {label}</li>)}</ul>
        </details>}
      </figcaption>
    </figure>
  );
}

export function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  const show = (m: string) => { setMsg(m); setTimeout(() => setMsg(c => (c === m ? null : c)), 2200); };
  return { dismiss:()=>setMsg(null), node: msg ? <div className="toast" role="status">{msg}</div> : null, show };
}
