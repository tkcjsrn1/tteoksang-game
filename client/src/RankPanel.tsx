import { useCallback, useEffect, useRef, useState } from 'react';
import {Portrait} from './Portrait';
import type { Profile } from '../../shared/profile';
import type { ServerMsg } from '../../shared/types';
import { DUEL_LIMIT, division, DUEL_WAIT_SECONDS, OPEN_MATCH_SECONDS, PLACEMENTS, RANK_RULES, seasonEnd, tier, TIERS } from '../../shared/ranking';
import { marketBuy, orderBook } from './lessons/data';
import { rewards } from '../../shared/daily';
import { choices, predictionText } from './prediction';
import { navigate } from './App';
import { TermLink } from './glossary/GlossaryContext';
import { createRankPractice, createRoom, wsUrl } from './net';
import { buzz, play } from './fx';
import { CandleLesson } from './lessons/Lessons';
import { Quiz } from './glossary/GlossaryPage';
import { training } from './rankPractice';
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
    <Emblem /><span>랭크 대전<small>4인 우선 · 2인 가능 · 5라운드</small></span><Chevron />
  </button>;
}

export function SeasonCard({profile: p}: {profile: Profile}) {
  const s = p.standing;
  const badge = rewards(p.progress).find(r=>r.earned&&r.title===p.style.title) ?? rewards(p.progress).filter(r=>r.earned).at(-1);
  const current = tier(s, p.place), placing = s.games < PLACEMENTS;
  const end = new Date(seasonEnd(p.season) - 1).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric' });
  const previous = p.previous && tier(p.previous, p.previous.place);
  return <>
    <div className="season-card">
      <div className="home-head"><span>시즌 {p.season}</span><span>{end}까지</span></div>
      <div className="rank-player">
        {p.style.character?<Portrait name={p.style.character}/>:<Emblem level={current.index} />}
        <div><span aria-hidden="true">{p.style.avatar} </span><b>{p.alias}</b>
          {badge && <div className="earned-title">칭호 · {badge.title}</div>}
          <p className="num">{current.name}{placing?'':' '+division(s.points).name} · {placing ? `${s.games}/${PLACEMENTS}판` : `${s.points.toLocaleString('ko-KR')}점`}</p>
        </div>
      </div>
      {!placing && division(s.points).left>0 && <p className="hint">다음 단계까지 {division(s.points).left}점</p>}
      {placing ? <>
        <div className="placements" aria-hidden="true">{Array.from({length: PLACEMENTS}, (_, i) => <i key={i} className={i < s.games ? 'placed' : ''} />)}</div>
        <p>앞으로 {PLACEMENTS - s.games}판을 마치면 첫 등급이 정해져요.</p>
      </> : <p>{current.title} · 시즌 {p.place}위 · {s.games}판 중 단독 1위 {s.wins}회</p>}
    </div>
    {previous && <div className="last-season"><Emblem level={previous.index} />지난 시즌 {previous.name} · {previous.title}</div>}
    {p.active && <button className="cta" onClick={() => navigate('/room/' + p.active)}>진행 중인 랭크 대전 복귀</button>}
  </>;
}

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
  const [tab,setTab] = useState('뉴스 퀴즈');
  const q = training[index];
  return <>
    <div className="seg practice-tabs" role="group" aria-label="대기 중 연습">
      {['뉴스 퀴즈','주문 연습','봉 읽기','용어 퀴즈'].map(label=>
        <button key={label} aria-pressed={tab===label} onClick={()=>setTab(label)}>{label}</button>)}
    </div>
    {tab==='주문 연습' ? <OrderPractice /> :
     tab==='봉 읽기' ? <div className="lesson"><CandleLesson embedded /></div> :
     tab==='용어 퀴즈' ? <Quiz pool={null} embedded /> : <div className="warmup">
    <small>기다리는 동안 뉴스 연습 {index+1}/{training.length} · 점수 무관</small>
    <strong>{q.headline}</strong><p>{q.expected}</p>
    <div className="seg practice-options">{choices.map(c=><button key={c} disabled={!!picked} aria-pressed={picked===c}
      onClick={()=>setPicked(c)}>{predictionText[c]}</button>)}</div>
    {picked && <><p role="status">{picked===q.answer?'정답이에요.':'정답은 ‘'+predictionText[q.answer]+'’예요.'} {q.why}</p>
      <button className="link" onClick={()=>{ setIndex((index+1)%training.length); setPicked(''); }}>
        {index===training.length-1?'다시 연습하기':'다음 문제'}</button></>}
    </div>}
  </>;
}

type Alternative = 'solo' | 'friend';
function Search({stop}: {stop: (reason?: string, next?: Alternative) => void}) {
  const requested = useRef<Alternative | 'stop'>();
  const [leaving,setLeaving] = useState(false);
  const [waiting,setWaiting] = useState<Extract<ServerMsg,{t:'waiting'}>>();
  const [seconds, setSeconds] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const live = useRef<WebSocket | null>(null);
  const cancel = (after: Alternative | 'stop') => {
    if (requested.current) return;
    if (live.current?.readyState !== WebSocket.OPEN) { stop(); return; }
    requested.current = after;
    setLeaving(true);
    live.current.send('{"t":"rankCancel"}');
  };
  useWakeLock(true);
  useEffect(() => {
    panel.current?.scrollIntoView({block:'start'});
    const socket = live.current = new WebSocket(wsUrl());
    const start = Date.now();
    let last = start, ended = false;
    const finish = (message?: string, code?: string, next?: Alternative) => {
      if (ended) return;
      ended = true;
      if (code) { play('news'); buzz('bell'); navigate('/room/' + code); }
      else stop(message,next);
    };
    socket.onopen = () => socket.send(JSON.stringify({ t: 'rankJoin' }));
    socket.onmessage = event => {
      const msg = JSON.parse(event.data) as ServerMsg;
      last = Date.now();
      if (msg.t === 'matched') finish(undefined, msg.code);
      else if (msg.t === 'rankCancelled') finish(undefined,undefined,requested.current === 'stop' ? undefined : requested.current);
      else if (msg.t === 'waiting') setWaiting(msg);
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
  return <div className="queue-panel" ref={panel}>
    <div className="queue-status">
      <div role="status">{waiting ? '매칭 가능 '+waiting.count+'/4명 대기' : '매칭 연결 중'}</div>
      {waiting?.canDuel && <button className="link" aria-label="2인전 설정으로 이동"
        onClick={()=>panel.current?.scrollIntoView({block:'start'})}>2인 설정 ↑</button>}
      <b className="num" role="timer">{formatCountdown(seconds)}</b>
    </div>
    <div className="queue-slots" aria-hidden="true">{[1,2,3,4].map(i => <i key={i} className={i <= (waiting?.count ?? 0) ? 'placed' : ''} />)}</div>
    <p className="hint">{waiting && waiting.total>waiting.count && <>전체 {waiting.total}명 대기 · </>}
      {seconds>=OPEN_MATCH_SECONDS?'모든 등급에서 찾고 있어요.':'비슷한 점수부터 찾아요.'}
      {!waiting?.canDuel && ' 대기 '+DUEL_WAIT_SECONDS+'초부터 2인전도 선택할 수 있어요.'}</p>
    {waiting?.canDuel && <>
      <p role="status">{waiting.duel?'2인 또는 4인 상대를 찾고 있어요.':'4인 상대를 찾고 있어요.'}</p>
      <button className="cta" disabled={leaving} onClick={()=>{
        panel.current?.scrollIntoView({block:'start',behavior:'instant'});
        if(live.current?.readyState===WebSocket.OPEN) live.current.send(JSON.stringify({t:'rankDuel',enabled:!waiting.duel}));
      }}>{waiting.duel?'4인전만 기다리기':'2인 랭크도 허용하기'}</button>
      <p className="hint">서로 동의하면 배치와 점수에 반영되는 2인전이 열려요. 같은 상대와는 하루 {DUEL_LIMIT}판까지예요.</p>
      {waiting.limited && <p role="status">오늘 2인전 한도에 도달한 상대가 있어요. 한국 시간 자정에 다시 열려요. 다른 상대나 4인전은 계속 찾습니다.</p>}
    </>}
    {waiting && <>
      <div className="seg">
        <button disabled={leaving} onClick={()=>cancel('solo')}>대기 취소 후 AI 모의전</button>
        <button disabled={leaving} onClick={()=>cancel('friend')}>대기 취소 후 친구 초대</button>
      </div>
      <p className="hint">두 판 모두 랭크 점수에 영향이 없어요. 친구에게 보낼 링크는 대기실에서 직접 공유해요.</p>
    </>}
    <button className="ghost" disabled={leaving} onClick={()=>cancel('stop')}>{leaving?'대기 취소 중…':'매칭 취소'}</button>
    <p className="hint">그대로 기다리거나 아래 연습을 해도 매칭돼요. 이 화면을 벗어나면 대기가 취소됩니다.</p>
    <Warmup />
  </div>;
}

export function RankPanel({profile: p}: {profile: Profile}) {
  const [searching, setSearching] = useState(false), [error, setError] = useState('');
  const [starting,setStarting] = useState(false);
  const startAlternative = useCallback(async (mode:Alternative) => {
    setStarting(true); setError('');
    try {
      const {stocks,rounds,level,trade} = RANK_RULES;
      const room = await (mode==='solo' ? createRankPractice() : createRoom('friend',{stocks,rounds,level,trade}));
      navigate('/room/'+room.code);
    } catch(e) {
      setError(e instanceof Error ? e.message : '방을 열지 못했어요.');
      setStarting(false);
    }
  },[]);
  const stop = useCallback((message?: string,next?:Alternative) => {
    setSearching(false); setError(message ?? '');
    if(next) void startAlternative(next);
  },[startAlternative]);
  return <>
    <section className="sec">
      <h2 className="h">4인 우선 · 실전 난이도</h2>
      <p className="hint">{RANK_RULES.stocks}종목 · {RANK_RULES.rounds}라운드 · 장 {RANK_RULES.trade}초 · 약 9분</p>
      {error && <p className="error" role="alert">{error}</p>}
      {!p.active && (searching ? <Search stop={stop} /> :
        <>
          <button className="cta" disabled={starting} onClick={() => { setSearching(true); setError(''); }}>상대 찾기</button>
          <p className="hint">1분 뒤에는 두 명이 동의하면 2인 랭크도 가능해요.</p>
          <button className="ghost" disabled={starting} onClick={()=>void startAlternative('solo')}>AI 3명과 모의전 · 랭크 점수 무관</button>
        </>)}
      <p className="hint">조건이 맞는 네 명이 모이면 자동으로 시작해요. 예측·주문·관망 중 하나를 선택하면 참여로 인정해요. 참여자가 둘 이상이면 중간에 나가도 마지막 평가액으로 정산합니다.</p>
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
