import { useCallback, useEffect, useRef, useState } from 'react';
import type { Profile } from '../../shared/profile';
import type { ServerMsg } from '../../shared/types';
import { PLACEMENTS, RANK_RULES, seasonEnd, tier, TIERS } from '../../shared/ranking';
import { marketBuy, orderBook } from './lessons/data';
import { rewards } from '../../shared/daily';
import { choices, predictionText } from './prediction';
import { navigate } from './App';
import { TermLink } from './glossary/GlossaryContext';
import { wsUrl } from './net';
import { Chevron, formatCountdown, won } from './ui';
import { useWakeLock } from './wakeLock';
import './rank.css';

function Emblem({level = -1}: {level?: number}) {
  const colors = ['#B56D42','#7889AA','#DF9708','#008F8A','#396BDB','#8056D1','#C04070'];
  return <svg aria-hidden="true" width="60" height="64" viewBox="0 0 60 64" style={{color: colors[level] ?? 'var(--led-2)'}}>
    <path d="M30 2 56 12v20c0 13-11 22-26 30C15 54 4 45 4 32V12Z" fill="currentColor"/>
    <path d="M30 7 51 15v16c0 10-7 18-21 25C16 49 9 41 9 31V15Z" fill="none" stroke="white" strokeOpacity=".55" strokeWidth="1.6"/>
    <path d="M30 58C16 50 8 42 8 32V16L30 7Z" fill="white" opacity=".14"/>
    <path d="m16 26 6 8-2-14 10 10 10-10-2 14 6-8-4 13H20Z" fill="white"/>
    <path d="M22 43h16" stroke="white" strokeWidth="3" strokeLinecap="round"/>
  </svg>;
}

export function RankEntry() {
  return <button className="rank-entry" onClick={() => navigate('/rank')}>
    <Emblem /><span>랭크 대전<small>4인 자동 매칭 · 5라운드</small></span><Chevron />
  </button>;
}

export function SeasonCard({profile: p}: {profile: Profile}) {
  const s = p.standing;
  const badge = rewards(p.progress).filter(r=>r.earned).at(-1);
  const current = tier(s, p.place), placing = s.games < PLACEMENTS;
  const end = new Date(seasonEnd(p.season) - 1).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric' });
  const previous = p.previous && tier(p.previous, p.previous.place);
  return <>
    <div className="season-card">
      <div className="home-head"><span>시즌 {p.season}</span><span>{end}까지</span></div>
      <div className="rank-player">
        <Emblem level={current.index} />
        <div><b>{p.alias}</b>
          {badge && <div className="earned-title">칭호 · {badge.title}</div>}
          <p className="num">{current.name} · {placing ? `${s.games}/${PLACEMENTS}판` : `${s.points.toLocaleString('ko-KR')}점`}</p>
        </div>
      </div>
      {placing ? <>
        <div className="placements" aria-hidden="true">{Array.from({length: PLACEMENTS}, (_, i) => <i key={i} className={i < s.games ? 'placed' : ''} />)}</div>
        <p>앞으로 {PLACEMENTS - s.games}판을 마치면 첫 등급이 정해져요.</p>
      </> : <p>{current.title} · 시즌 {p.place}위 · {s.games}판 중 단독 1위 {s.wins}회</p>}
    </div>
    {previous && <div className="last-season"><Emblem level={previous.index} />지난 시즌 {previous.name} · {previous.title}</div>}
    {p.active && <button className="cta" onClick={() => navigate('/room/' + p.active)}>진행 중인 랭크 대전 복귀</button>}
  </>;
}

const training = [
  {headline:'신제품 예약 8천 대 돌파', expected:'시장 기대는 1만 대였어요.', answer:'down', why:'예약은 늘었지만 기대보다 2천 대 적어요.'},
  {headline:'분기 적자 20억 원 발표', expected:'시장에서는 50억 원 적자를 예상했어요.', answer:'up', why:'예상보다 손실이 30억 원 줄었어요.'},
  {headline:'해외 계약 100억 원 체결', expected:'시장도 100억 원을 기대했어요.', answer:'meet', why:'계약 규모가 예상과 같아요. 주가 등락과는 구분하세요.'}
];

function OrderPractice() {
  const [qty,setQty] = useState(100);
  const example = marketBuy(orderBook.asks,qty);
  return <div className="warmup">
    <strong>{orderBook.company} · 시장가 연습</strong>
    <p>가장 싼 매도 호가에 150주가 있어요. 수량을 바꿔 평균 체결가를 비교해 보세요.</p>
    <div className="seg">{[100,200,400].map(n=><button key={n} aria-pressed={qty===n} onClick={()=>setQty(n)}>{n}주</button>)}</div>
    <div role="status"><strong>평균 {won(example.avg)}</strong>
      <p>{example.fills.map(f=>won(f.price)+' × '+f.qty+'주').join(' + ')}</p></div>
    <small>수수료를 뺀 연습용 계산이에요. 실제 주문은 보내지 않아요.</small>
  </div>;
}

function Warmup() {
  const [index,setIndex] = useState(0);
  const [picked,setPicked] = useState('');
  const [order,setOrder] = useState(false);
  const q = training[index];
  return <>
    <div className="seg">
      <button aria-pressed={!order} onClick={()=>setOrder(false)}>뉴스 퀴즈</button>
      <button aria-pressed={order} onClick={()=>setOrder(true)}>주문 연습</button>
    </div>
    {order ? <OrderPractice /> : <div className="warmup">
    <small>기다리는 동안 뉴스 연습 {index+1}/{training.length} · 점수 무관</small>
    <strong>{q.headline}</strong><p>{q.expected}</p>
    <div className="seg practice-options">{choices.map(c=><button key={c} disabled={!!picked} aria-pressed={picked===c}
      onClick={()=>setPicked(c)}>{predictionText[c]}</button>)}</div>
    {picked && <><p role="status">{picked===q.answer?'정답이에요.':'정답을 확인하세요.'} {q.why}</p>
      <button className="link" onClick={()=>{ setIndex((index+1)%training.length); setPicked(''); }}>
        {index===training.length-1?'다시 연습하기':'다음 문제'}</button></>}
    </div>}
  </>;
}

function Search({stop}: {stop: (reason?: string) => void}) {
  const [count, setCount] = useState(0), [seconds, setSeconds] = useState(0);
  const live = useRef<WebSocket | null>(null);
  useWakeLock(true);
  useEffect(() => {
    const socket = live.current = new WebSocket(wsUrl());
    const start = Date.now();
    let last = start, ended = false;
    const finish = (message?: string, code?: string) => {
      if (ended) return;
      ended = true;
      if (code) navigate('/room/' + code);
      else stop(message);
    };
    socket.onopen = () => socket.send(JSON.stringify({ t: 'rankJoin' }));
    socket.onmessage = event => {
      const msg = JSON.parse(event.data) as ServerMsg;
      last = Date.now();
      if (msg.t === 'matched') finish(undefined, msg.code);
      else if (msg.t === 'waiting') setCount(msg.count);
      else if (msg.t === 'error') finish(msg.reason);
    };
    socket.onclose = () => finish('매칭 연결이 끊겼어요. 다시 누르면 진행 중인 경기에 복귀할 수 있어요.');
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - start) / 1000);
      setSeconds(elapsed);
      if (Date.now() - last > 15000) finish('응답이 늦어 대기를 멈췄어요. 다시 시도해 주세요.');
      else if (elapsed % 4 === 0 && socket.readyState === WebSocket.OPEN) socket.send('{"t":"ping"}');
    }, 1000);
    return () => {
      ended = true; clearInterval(timer);
      socket.onmessage = socket.onclose = socket.onopen = null;
      socket.close();
    };
  }, [stop]);
  return <div className="queue-panel">
    <div role="status">{count ? `상대를 찾고 있어요 · ${count}/4명 대기` : '매칭 서버에 연결하고 있어요'}</div>
    <div className="queue-slots" aria-hidden="true">{[1,2,3,4].map(i => <i key={i} className={i <= count ? 'placed' : ''} />)}</div>
    <b className="num" role="timer">{formatCountdown(seconds)}</b>
    <p className="hint">{seconds >= 45 ? '모든 등급에서 찾고 있어요.' : '비슷한 점수부터 찾아요.'} 이 화면을 벗어나면 대기가 취소됩니다.</p>
    <button className="ghost" onClick={() => {
      if (live.current?.readyState === WebSocket.OPEN) live.current.send('{"t":"rankCancel"}');
      stop();
    }}>매칭 취소</button>
    <Warmup />
  </div>;
}

export function RankPanel({profile: p}: {profile: Profile}) {
  const [searching, setSearching] = useState(false), [error, setError] = useState('');
  const stop = useCallback((message?: string) => { setSearching(false); setError(message ?? ''); }, []);
  return <>
    <section className="sec">
      <h2 className="h">4인전 · 실전 난이도</h2>
      <p className="hint">{RANK_RULES.stocks}종목 · {RANK_RULES.rounds}라운드 · 장 {RANK_RULES.trade}초 · 약 9분</p>
      {error && <p className="error" role="alert">{error}</p>}
      {!p.active && (searching ? <Search stop={stop} /> :
        <button className="cta" onClick={() => { setSearching(true); setError(''); }}>상대 찾기</button>)}
      <p className="hint">네 명이 모이면 자동으로 시작해요. 예측·주문·관망 중 하나를 선택하면 참여로 인정해요. 참여자가 둘 이상이면 중간에 나가도 마지막 평가액으로 정산합니다.</p>
      <details><summary>점수와 등급은 어떻게 정하나요?</summary>
        <p className="hint">시즌마다 1,000점에서 시작해요. 참여한 상대와 각각 최종 평가액을 비교해요. 강한 상대를 이길수록 더 많이 받고, 동점인 상대와는 점수 변화가 없습니다. 전원 동점이면 배치와 시즌 판수도 그대로예요. 처음 5판은 점수 변화가 두 배예요.</p>
        <p className="hint"><TermLink id="rank-tier" />는 8주마다 새로 정합니다. 지난 시즌 등급에 맞는 칭호와 배지가 다음 시즌 프로필에 남아요.</p>
        <ul className="list">{TIERS.map(([name,title],i) => <li key={name}><span>{name}<small>{title}</small></span>
          <span>{i === 6 ? '마스터 중 100위 이내' : `${i * 500}점부터`}</span></li>)}</ul>
      </details>
    </section>
    <section className="sec">
      <h2 className="h">시즌 상위 10명</h2>
      {p.best.length ? <ol className="list">{p.best.map((r,i) => <li key={i}>
        <span>{r.place}위 · {r.alias}<small>{tier(r,r.place).name}</small></span>
        <b className="num">{r.points}점</b></li>)}</ol> : <p className="hint">배치 5판을 마친 참가자부터 표시해요.</p>}
    </section>
  </>;
}
