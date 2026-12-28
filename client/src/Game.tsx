import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { observe } from './beta';
import { useWakeLock } from './wakeLock';
import QRCode from 'qrcode';
import { gameConfig, holdingCost, holdingValue, LABEL_MAX, LEVEL_LABEL, LEVEL_NOTE, roomLabel, STOCKS } from '../../shared/rules';
import type { ClientMsg, NewsCard, RoomView, StockCode } from '../../shared/types';
import { navigate } from './App';
import { coachStep } from './coach';
import { buzz, fillTone, play, revealTone, setMusicScene } from './fx';
import { SettingsButton } from './Settings';
import { TermLink } from './glossary/GlossaryContext';
import { store, useRoom, useSecondsLeft, joinNote, useJoinUrl } from './net';
import {sectorWeights,stages,weightText} from '../../shared/career';
import {FriendLabel,FriendsPanel, Reactions,useRoomFriends} from './FriendsPanel';
import {reactions} from '../../shared/friends';
import { defaultOpenGroups } from './sectors';
import { cashMovement } from './decision';
import { walletChange } from './live';
import { dir, Disclaimer, formatCountdown, pct, pctBp, signedWon, StockAvatar, useToast, won } from './ui';
import {Reflection} from './Reflection';
import { Coach, SectorBoard, StockRow, StockSearch, Sheet, TAB_ICON, type PlayProps, type Tab } from './game/parts';
import { BreakingPopup, Card, CurrentNews, DividendNotice, NewsLog, Recap, ViNotice } from './game/news';
import { StockSheet } from './game/order';
import { Finished } from './game/final';
import { ConnectionNotice, RoomEntry } from './Connection';


export function Game({ code }: { code: string }) {
  const r = useRoom(code);
  const { view, error, online } = r;
  /* 대기실·게임 중에는 화면이 꺼지지 않게 합니다. 최종 결과에서는 풀어 줍니다. */
  useWakeLock(!!view && view.status !== 'finished');
  useEffect(() => {
    if (view?.mode === 'solo' && view.totalRounds === 1 && view.status === 'finished') store.set('tutorial', '1');
  }, [view?.mode, view?.totalRounds, view?.status]);
  useEffect(() => {
    if (!view || view.you.role!=='player' || view.operated) return;
    if (view.status==='playing' && view.round===1 && (view.phase==='news'||view.phase==='trade'))
      observe('play',code);
    if (view.prediction?.choice) observe('predict',code);
    if (view.portfolio?.fillLog.length) observe('fill',code);
    if (view.status==='finished') observe('finish',code);
  },[code,view?.you.role,view?.operated,view?.status,view?.round,view?.phase,
    view?.prediction?.choice,view?.portfolio?.fillLog.length]);
  if (!view) return <RoomEntry room={r} />;
  return <>
    <ConnectionNotice room={r} />
    {r.reaction&&(view.status!=='playing'||view.phase==='recap')&&<div role="status" className="reaction-pop">{r.reaction.label} {reactions[r.reaction.index]}</div>}
    {view.status === 'lobby' ? <Lobby view={view} send={r.send} error={error} />
      : view.status === 'finished' ? <Finished view={view} send={r.send} offset={r.offset} />
      : <Playing view={view} offset={r.offset} online={online} send={r.send} placeOrder={r.placeOrder} cancelOrder={r.cancelOrder} setStop={r.setStop} />}
  </>;
}

function Lobby({ view, send, error }: { view: RoomView; send: (m: ClientMsg) => void; error: string | null }) {
  const peers=useRoomFriends(view);
  const [qr, setQr] = useState('');
  const { url, note } = useJoinUrl(view.code);
  useEffect(() => { QRCode.toDataURL(url, { margin: 1, width: 220 }).then(setQr).catch(() => setQr('')); }, [url]);
  const humans = view.leaderboard.filter(p => p.kind === 'human');
  const copy = () => navigator.clipboard?.writeText(url);
  const cfg = gameConfig(view.mode,{pace:view.pace});
  const canStart = view.you.isHost && view.humanCount >= view.minToStart;
  return (
    <main className="lobby">
      <div className="lobby-head">
        <p className="course">{roomLabel(view.mode, view.operated)} · 대기실</p>
        <button className="back-btn" aria-label="방 나가기" title="방 나가기"
          onClick={() => { send({ t: 'leave' }); store.del(`room:${view.code}`); store.del(`favorites:${view.code}`); navigate('/'); }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6" /></svg>
          나가기
        </button>
      </div>
      <h1 className="code-big num">{view.code}</h1>
      <p className="lede">친구에게 코드나 링크를 보내 주세요. 이름은 바꿀 수 있고, 비워 두면 자동으로 드린 이름을 씁니다.</p>
      {qr && <img className="qr" src={qr} alt="입장 QR 코드" width="180" height="180" />}
      {note !== 'ok' && <p className="hint">{joinNote(note)}</p>}
      <button className="ghost" onClick={copy}>초대 링크 복사</button>
      {!view.operated && view.you.role==='player' && <FriendsPanel room={view.code}/>}
      <Reactions view={view} send={send}/>
      <dl className="kv rows">
        <dt>내 이름</dt><dd>{view.you.role === 'player' ? <NameEditor view={view} send={send} /> : '관전 중'}</dd>
        <dt>시작 자금</dt><dd className="num">{won(view.startCash)}</dd>
        <dt>진행</dt><dd>{view.pace === 'demo' ? '발표용 빠른 판 · ' : view.pace === 'quick' ? '번개전 · ' : view.pace === 'season' ? '시즌 특집 · ' : ''}{view.stocks.length}종목 · {view.totalRounds}라운드 · 뉴스 {cfg.news}초, 장 {view.tradeSeconds ?? cfg.trade}초, 결과 {cfg.recap}초</dd>
        <dt>난이도</dt><dd>{LEVEL_LABEL[view.level]} <small className="hint">· {LEVEL_NOTE[view.level]}</small></dd>
      </dl>
      <h2 className="h">입장 {view.humanCount}/{view.maxPlayers}명 + NPC 3명</h2>
      <ul className="people">{humans.map(p=>{
        const friend=peers.find(f=>f.playerId===p.playerId);
        return <li key={p.playerId} className={p.connected?'':'off'}>
          {friend?<><FriendLabel friend={friend}/><small>방 이름 · {p.label}</small></>:p.label}
          {p.playerId===view.you.id?' (나)':''}{!p.connected?' · 접속 끊김':''}
        </li>;
      })}</ul>
      {view.you.isHost
        ? <button className="cta lobby-start" disabled={!canStart} onClick={() => send({ t: 'start' })}>{canStart ? '게임 시작' : `${view.minToStart}명이 모이면 시작할 수 있어요`}</button>
        : <p className="hint">{view.operated ? '운영자가 대형 화면에서 시작하면 자동으로 넘어갑니다.' : '방장이 시작하면 자동으로 넘어갑니다.'}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <ul className="rules">
        <li>시장가 주문은 현재 호가로 바로 체결됩니다. 지정가 주문은 가격 조건을 충족하면 체결됩니다.</li>
        <li>뉴스는 단서일 뿐입니다. 시장 기대와 실제 결과의 차이가 주가를 움직입니다.</li>
        <li>판을 끝내면 같은 멤버로 바로 다시 할 수 있습니다.</li>
      </ul>
      <Disclaimer />
    </main>
  );
}

/** 대기실에서 내 이름 바꾸기. 게임이 시작되면 바꿀 수 없습니다. */
function NameEditor({ view, send }: { view: RoomView; send: (m: ClientMsg) => void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(view.you.label ?? '');
  useEffect(() => { if (!editing) setText(view.you.label ?? ''); }, [view.you.label, editing]);
  if (!editing) return (
    <span className="name-row">
      <b>{view.you.label}</b>
      <button className="ghost small" onClick={() => setEditing(true)}>이름 바꾸기</button>
    </span>
  );
  const save = () => { const t = text.trim(); if (t && t !== view.you.label) send({ t: 'rename', label: t }); setEditing(false); };
  return (
    <form className="name-row" onSubmit={e => { e.preventDefault(); save(); }}>
      <input aria-label="내 이름" value={text} maxLength={LABEL_MAX} autoFocus
        onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setEditing(false); }} />
      <button className="ghost small" type="submit">저장</button>
    </form>
  );
}
const PHASE_LABEL: Record<string, string> = { news: '뉴스 확인', trade: '장중 거래', settling: '결과 집계 중', recap: '라운드 결과' };
const CLOCK_LABEL: Record<string, string> = { news: '장 시작까지', trade: '장 마감', settling: '', recap: '다음 라운드' };
/* 마지막 라운드의 결과 시간에는 다음 라운드가 없습니다 */
const clockLabel = (phase: string | null, round: number, total: number) =>
  phase === 'recap' && round >= total ? '최종 결과까지' : CLOCK_LABEL[phase ?? 'news'];

function Playing({ view, offset, online, send, placeOrder, cancelOrder, setStop }: PlayProps) {
  const [tab, setTab] = useState<Tab>('market');
  // 새 뉴스에 진입할 때만 위치를 초기화합니다. 같은 단계의 시세나 예측 응답에는 반응하지 않습니다.
  useLayoutEffect(() => {
    if (view.phase !== 'news') return;
    setTab('market');
    setDetail(null);
    window.scrollTo({ top: 0 });
  }, [view.code, view.round, view.phase]);
  const [detail, setDetail] = useState<StockCode | null>(null);
  const shortcutOpen = useRef(false);
  useLayoutEffect(() => {
    if (detail || !shortcutOpen.current) return;
    shortcutOpen.current = false;
    if (tab !== 'market' || view.phase !== 'trade') return;
    // 시트가 닫히고 브라우저가 방문 기록의 스크롤 위치를 복원한 뒤 확인한다.
    const reveal = () => {
      const button = document.querySelector('.game .reflect-open');
      const bar = document.querySelector('.game .topbar');
      if (!button || !bar) return;
      const gap = button.getBoundingClientRect().top - bar.getBoundingClientRect().bottom;
      if (gap < 0) window.scrollBy({top: Math.floor(gap) - 6, behavior: 'instant'});
    };
    // 닫기 버튼으로 나갈 땐 React가 먼저 창을 없애고 그 뒤 history.back()이 스크롤을 복원한다.
    let frame = 0;
    const afterBack = () => { frame = requestAnimationFrame(reveal); };
    if (history.state?.sheet) window.addEventListener('popstate', afterBack, {once:true});
    else afterBack();
    return () => {
      window.removeEventListener('popstate', afterBack);
      cancelAnimationFrame(frame);
    };
  }, [detail, tab, view.phase]);
  const [newsPick,setNewsPick]=useState<{round:number;code:StockCode}>();
  const currentTargets=view.news.at(-1)?.cards.map(c=>c.card.targets[0])??[];
  const activeCode=newsPick?.round===view.round&&currentTargets.includes(newsPick.code)?newsPick.code:currentTargets[0];
  const newsStock=view.stocks.find(s=>s.code===activeCode);
  const [help, setHelp] = useState(false);
  /* 관심종목은 판마다 다릅니다. 한 판에 나오는 종목이 매번 달라지므로 방 코드별로 따로 기억합니다.
     예전에는 전역 키 하나를 써서 새 판을 시작해도 지난 판의 관심종목이 남아 있었습니다. */
  const favKey = `favorites:${view.code}`;
  const [favorites, setFavorites] = useState<StockCode[]>(() => {
    try {
      const saved: unknown = JSON.parse(store.get(favKey) ?? '[]');
      return Array.isArray(saved) ? saved.filter((code): code is StockCode => STOCKS.some(s => s.code === code)) : [];
    } catch { return []; }
  });
  const toggleFavorite = (code: StockCode) => {
    const next = favorites.includes(code) ? favorites.filter(c => c !== code) : [...favorites, code];
    setFavorites(next);
    store.set(favKey, JSON.stringify(next));
  };
  const [editing,setEditing]=useState(false);
  const favoriteStocks = favorites.flatMap(code=>view.stocks.filter(s=>s.code===code));
  const move = (i:number,step:number) => {
    const list=favoriteStocks.map(s=>s.code);
    [list[i],list[i+step]]=[list[i+step],list[i]];
    setFavorites(list);
    store.set(favKey,JSON.stringify(list));
  };
  const toast = useToast();
  const left = useSecondsLeft(view.phaseEndsAt, offset);
  const isPlayer = view.you.role === 'player';
  const soon = view.phase === 'trade' && left <= 10;
  const seconds = Math.ceil(left);
  const [tutorialOff, setTutorialOff] = useState(() => store.get('tutorial') === '1');
  const [watching, setWatching] = useState(false);
  const coach = tutorialOff ? null : coachStep(view, detail, watching);
  const skipTutorial = () => { store.set('tutorial', '1'); setTutorialOff(true); };
  useEffect(() => { if (view.mode === 'solo' && view.round >= 2) store.set('tutorial', '1'); }, [view.mode, view.round]);
  useEffect(() => {
    if (view.phase !== 'recap') return;
    setDetail(null);
    setTab(t => t === 'search' ? 'market' : t);
  }, [view.phase]);
  /* 효과음: 주문 마감 5초 전부터 째깍, 결과 공개 때 오름·내림, 상·하한가가 나오면 도장 소리 */
  useEffect(() => { if (view.phase === 'trade' && seconds > 0 && seconds <= 5) play('tick'); }, [view.phase, seconds]);
  /* 장 시작·마감 종. 처음 들어왔을 때(새로 고침)는 울리지 않습니다 */
  const prevPhase = useRef(view.phase);
  useEffect(() => {
    const before = prevPhase.current; prevPhase.current = view.phase;
    if (before === view.phase) return;
    if (view.phase === 'trade') { play('open'); buzz('bell'); }
    else if (before === 'trade') { play('close'); buzz('bell'); }
  }, [view.phase]);
  /* 배경음: 장중에만. 마감 10초 전부터 빨라집니다 */
  useEffect(() => { setMusicScene(view.phase === 'trade', soon); }, [view.phase, soon]);
  useEffect(() => () => setMusicScene(false), []);
  /* 하단 탭 배지: 내 자산은 걸어 둔 예약 주문 수, 뉴스는 안 본 새 뉴스가 있으면 점 */
  const pending = view.portfolio?.orders.length ?? 0;
  const newsCount = view.news.reduce((n, r) => n + r.cards.length, 0);
  const [newsSeen, setNewsSeen] = useState(newsCount);
  useEffect(() => { if (tab === 'news') setNewsSeen(newsCount); }, [tab, newsCount]);
  const newsNew = tab !== 'news' && newsCount > newsSeen;
  /* 장중 속보가 뜨면 알림음 */
  const breakingCount = view.phase === 'trade' ? (view.news[view.news.length - 1]?.cards.filter(c => c.card.breaking).length ?? 0) : 0;
  const prevBreaking = useRef(breakingCount);
  const [breakingPop, setBreakingPop] = useState<NewsCard | null>(null);
  useEffect(() => {
    if (breakingCount > prevBreaking.current) {
      play('news'); buzz('news');
      const card = view.news[view.news.length - 1]?.cards.filter(c => c.card.breaking).at(-1)?.card ?? null;
      setBreakingPop(card);
    }
    prevBreaking.current = breakingCount;
  }, [breakingCount]); // eslint-disable-line react-hooks/exhaustive-deps
  /* 속보 창은 5초 뒤 저절로 닫힙니다(남은 초는 창이 직접 셉니다). 주문 시간을 너무 잡아먹지 않게 */
  useEffect(() => {
    if (!breakingPop) return;
    /* 화면 아무 곳이나 건드리면 바로 닫습니다. 주문하려는데 알림이 가리고 있으면 안 되니까요. */
    const close = () => setBreakingPop(null);
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [breakingPop]);
  useEffect(() => { if (view.phase !== 'trade') setBreakingPop(null); }, [view.phase]);
  /* 체결 소리와 진동: 바로 체결, 지정가 체결, 손절·익절 자동 매도 모두 체결 기록이 늘어날 때 울립니다 */
  const fillCount = view.portfolio?.fillLog.length ?? 0;
  const prevFills = useRef(fillCount);
  useEffect(() => {
    const f = view.portfolio?.fillLog[fillCount - 1];
    if (f && fillCount > prevFills.current) {
      play(fillTone(f.side, f.trigger));
      buzz(f.trigger ? 'trigger' : 'fill');
      const {amount,commission,tax}=cashMovement(f);
      const buy=f.side==='buy';
      const rest=f.kind==='limit'?view.portfolio?.orders.find(o=>o.code===f.code&&o.side===f.side)?.qty:0;
      const name=view.stocks.find(s=>s.code===f.code)?.name??'';
      const label=f.trigger?(f.trigger==='stop'?'손절':'익절')+' 자동 매도 · '+name:
        (rest?'일부 체결':'체결')+' · '+(buy?'매수':'매도');
      const more=fillCount-prevFills.current-1;
      toast.show(`${label} ${f.qty.toLocaleString('ko-KR')}주 × ${won(f.price)}`+
        (rest?` · 남은 ${rest.toLocaleString('ko-KR')}주는 예약`:'')+
        `\n${buy?'출금':'입금'} ${won(amount)} · 수수료 ${won(commission)}`+(tax?` · 거래세 ${won(tax)}`:'')+
        (more?`\n외 ${more}건 · 내 자산에서 확인해 주세요`:''));
    }
    prevFills.current = fillCount;
  }, [fillCount]); // eslint-disable-line react-hooks/exhaustive-deps
  const revealKey = view.phase === 'recap' ? `${view.round}` : '';
  useEffect(() => {
    if (!revealKey) return;
    window.scrollTo({ top: 0 });
    play(revealTone(view.lastResult?.delta ?? 0));
    const hit = view.stocks.some(s => s.history[s.history.length - 1]?.round === view.round && s.history[s.history.length - 1]?.limit);
    if (hit) { const t = setTimeout(() => play('stamp'), 700); return () => clearTimeout(t); }
  }, [revealKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const stock = detail ? view.stocks.find(s => s.code === detail)! : null;
  const news = view.phase === 'news' || view.phase === 'trade'
    ? <CurrentNews view={view} onOpen={code=>{setNewsPick({round:view.round,code});setDetail(code)}} send={send} />
    : null;
  const newsFirst = view.phase === 'news';
  const tabs: Tab[] = ['market', 'assets', 'news'];
  if (newsFirst || view.phase === 'trade') tabs.push('search');
  return (
    <div className="game">
      <header className="topbar">
        {/* 화면에는 안 보이지만 읽어 주는 제목. 페이지마다 h1이 하나 있어야 합니다. */}
        <h1 className="sr-only">{view.rankPractice ? '랭크 모의전' : view.ranked ? '랭크 대전' : roomLabel(view.mode, view.operated)} {view.round}라운드 · {PHASE_LABEL[view.phase ?? 'news']}</h1>
        <div className="status">
          <b>{PHASE_LABEL[view.phase ?? 'news']}</b>
          <span className="num" aria-label={`${view.round}라운드, 전체 ${view.totalRounds}라운드`}>{view.round}/{view.totalRounds}</span>
        </div>
        {view.phase !== 'settling' && <span className={`clock${soon ? ' soon' : ''}`} role="timer" aria-label={`${clockLabel(view.phase, view.round, view.totalRounds)} ${seconds}초`}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2 2M9 2h6" /></svg>
          {clockLabel(view.phase, view.round, view.totalRounds)} {formatCountdown(seconds)}
        </span>}
        <SettingsButton ranked={view.ranked} onLeave={() => { send({ t: 'leave' }); store.del(`room:${view.code}`); if (!view.ranked) store.del(favKey); navigate('/'); }} />
        <button className="help-btn" aria-label="도움말" onClick={() => setHelp(true)}>?</button>
        {view.phase==='trade' && view.portfolio && <div className="cash-strip">
          <span><TermLink id="cash">주문 가능</TermLink> <b>{won(view.portfolio.available)}</b></span>
          <span>{view.leaderboard.find(r=>r.playerId===view.you.id)?.rank}위 · {pct(view.portfolio.returnPct)}</span>
        </div>}
        {isPlayer&&view.phase==='trade'&&tab==='market'&&newsStock&&
          <button type="button" className="trade-shortcut" onClick={()=>{shortcutOpen.current=true;setDetail(newsStock.code)}}>
            <span>이번 뉴스</span><b>{newsStock.name}</b><span>주문 열기 ›</span>
          </button>}
        <div className="timer"><i style={{ width: `${view.phaseSeconds ? Math.min(100, left / view.phaseSeconds * 100) : 0}%` }} /></div>
      </header>
      {!isPlayer && <p className="offline">관전 중입니다. 시작 후 처음 들어오면 관전자로 입장합니다.</p>}
      <main className="game-body">
        {view.rankPractice && <div className="rank-notice">랭크 모의전 · 배치와 점수에 반영되지 않아요.</div>}
        {view.ranked && <div className="rank-notice">랭크 대전 · 실전 · {view.humanCount}인전</div>}
        {newsFirst && tab === 'market' && news}
        {tab==='market'&&view.phase==='trade'&&<Reflection view={view} send={send} onAsk={toast.dismiss}/>}
        {coach && <Coach step={coach} onSkip={skipTutorial} />}
        {view.phase === 'recap' && <Recap view={view} send={send} onOpen={c => { setDetail(c); setTab('market'); }} />}
        {view.phase === 'settling' && <div className="panel"><p className="headline">시장 결과 집계 중</p><p className="hint">체결을 확인하고 있습니다. 잠시만 기다려 주세요.</p></div>}
        {view.phase==='recap'&&<Reactions view={view} send={send}/>}
        {tab === 'market' && view.phase !== 'recap' && <>
          {view.career&&<p className="panel hint">커리어 {view.career}단계 · {stages[view.career-1].goal}</p>}
          <Standing view={view} />
          <MyHoldings view={view} onOpen={setDetail} />
          {favoriteStocks.length > 0 && <section className="panel flush" aria-label="관심종목">
            <div className="list-head"><span>★ 관심종목</span>{favoriteStocks.length>1 && <button className="link" onClick={()=>setEditing(!editing)}>{editing?'완료':'순서 편집'}</button>}</div>
            <div className="board">{favoriteStocks.map((s,i) => editing && favoriteStocks.length>1
              ? <div className="move-stock" key={s.code}><b>{s.name}</b>
                  <button disabled={!i} aria-label={s.name+' 위로'} onClick={()=>move(i,-1)}>↑</button>
                  <button disabled={i===favoriteStocks.length-1} aria-label={s.name+' 아래로'} onClick={()=>move(i,1)}>↓</button>
                </div>
              : <StockRow key={s.code} s={s} view={view} onOpen={() => setDetail(s.code)} />)}</div>
          </section>}
          <ViNotice view={view} />
          <DividendNotice view={view} />
          {!newsFirst && news}
          {isPlayer && view.card && view.phase === 'trade' && <Card view={view} send={send} />}
          <div className="panel flush">
            <div className="list-head"><span><TermLink id="sector">업종</TermLink>별 종목 {view.stocks.length}개</span>{view.phase === 'trade' ? <span className="live-dot">실시간 시세 · 오늘 등락</span> : <span><TermLink id="reference-price">기준가</TermLink> · 직전 등락</span>}</div>
            <SectorBoard stocks={view.stocks} live={view.phase === 'trade'} defaultOpen={defaultOpenGroups(view)} pinned={coach?.no === 2 && coach.target ? [coach.target] : []}
              renderRow={s => <StockRow key={s.code} s={s} view={view} hint={coach?.no === 2 && coach.target === s.code} onOpen={() => setDetail(s.code)} />} />
          </div>
        </>}
        {tab === 'assets' && <Assets view={view} cancel={cancelOrder} toast={toast.show} />}
        {tab === 'search' && tabs.includes('search') && <StockSearch view={view} onOpen={setDetail} />}
        {tab === 'news' && <>{news}<NewsLog view={view} excludeCurrent={!!news} /></>}
      </main>
      <nav className="tabs">
        {tabs.map(t => <button key={t} aria-pressed={tab === t} onClick={() => { setTab(t); window.scrollTo({ top: 0 }); }}>
          <span className="tab-icon">{TAB_ICON[t]}
            {t === 'assets' && pending > 0 && <span className="tab-badge num" aria-hidden="true">{pending}</span>}
            {t === 'news' && newsNew && <span className="tab-dot" aria-hidden="true" />}
          </span>
          {t === 'market' ? '시장' : t === 'assets' ? '내 자산' : t === 'search' ? '종목 찾기' : '뉴스'}
          {t === 'assets' && pending > 0 && <span className="sr-only">, 예약 주문 {pending}건</span>}
          {t === 'news' && newsNew && <span className="sr-only">, 새 뉴스 있음</span>}
        </button>)}
      </nav>
      <footer className="foot"><Disclaimer /></footer>
      {stock && <StockSheet stock={stock} view={view} online={online} left={left} coach={coach} onClose={() => setDetail(null)}
        favorite={favorites.includes(stock.code)} onFavorite={() => toggleFavorite(stock.code)}
        onWatch={() => { setWatching(true); setDetail(null); }}
        place={placeOrder} cancel={cancelOrder} setStop={setStop} toast={toast.show} />}
      {help && <HelpSheet phase={view.phase} level={view.level} onClose={() => setHelp(false)} onReplayTutorial={view.mode === 'solo' ? () => { store.del('tutorial'); setTutorialOff(false); setWatching(false); setHelp(false); } : null} />}
      {breakingPop && <BreakingPopup key={breakingPop.stageId + breakingPop.headline} view={view} card={breakingPop} onClose={() => setBreakingPop(null)}
        onOpen={c => { setBreakingPop(null); setTab('market'); setDetail(c); }} />}
      {toast.node}
    </div>
  );
}

function HelpSheet({ phase, level, onClose, onReplayTutorial }: { phase: RoomView['phase']; level: RoomView['level']; onClose: () => void; onReplayTutorial: (() => void) | null }) {
  return (
    <Sheet title="짧은 도움말" onClose={onClose}>
      <p className="hint">타이머는 멈추지 않고 계속 진행됩니다.</p>
      <p className="hint">소리·진동·다크 모드는 위쪽 톱니바퀴(설정)에서 바꿀 수 있어요.</p>
      <ul className="rules">
        {phase === 'news' && <li>지금은 뉴스 시간입니다. 곧 장이 열리고 시세가 움직이기 시작합니다.</li>}
        {phase === 'trade' && <li>장중입니다. 시세가 1초마다 움직이고, 중간에 속보가 뜰 수 있습니다. 종목을 눌러 사고팔 수 있습니다.</li>}
        {phase === 'recap' && <li>그래프의 봉을 누르면 가격이 움직인 이유가 나옵니다.</li>}
        {level === 'easy'
          ? <li><TermLink id="market-order">시장가</TermLink>로 지금 시세에 바로 <TermLink id="execution">체결</TermLink>됩니다. 한 번에 많이 사면 체결가가 조금 올라갈 수 있습니다.</li>
          : <li><TermLink id="market-order">시장가</TermLink>는 누르는 순간의 시세로 바로 <TermLink id="execution">체결</TermLink>됩니다. <TermLink id="order-book">호가창</TermLink>의 가장 좋은 가격부터 차례로 채우므로, 수량이 많으면 평균 체결가가 불리해집니다(<TermLink id="slippage">슬리피지</TermLink>).</li>}
        {level === 'pro' && <li><TermLink id="limit-order">지정가</TermLink>는 원하는 가격을 걸어 두는 예약입니다. 시세가 닿으면 그 가격에 체결되고, 라운드가 끝날 때까지 안 닿으면 자동 취소됩니다.</li>}
        <li>뉴스의 실제 결과는 장 마감 때 공개되고, 그때 주가가 크게 움직입니다.</li>
        <li>같은 <TermLink id="sector">업종</TermLink> 종목은 <TermLink id="leader-stock">대장주</TermLink> 뉴스에 함께 움직입니다.</li>
        <li><TermLink id="fee">수수료</TermLink>는 매수와 매도 모두 <TermLink id="turnover">거래대금</TermLink>의 0.10%이고, 팔 때는 <TermLink id="transaction-tax">증권거래세</TermLink> 0.20%가 더 붙습니다.</li>
        <li><TermLink id="sell">매도</TermLink> 대금은 바로 다시 쓸 수 있습니다(<TermLink id="settlement">결제일</TermLink>을 단순화).</li>
        <li>1<TermLink id="bp">bp</TermLink>는 0.01%입니다. 100bp가 1%입니다.</li>
        <li>밑줄 친 낱말을 누르면 뜻이 나옵니다.</li>
      </ul>
      <button className="ghost" onClick={() => { onClose(); navigate('/glossary'); }}>주식 용어 사전 열기</button>
      {onReplayTutorial && <button className="link" onClick={onReplayTutorial}>따라 하기 안내 다시 켜기(다음 혼자 연습 첫 라운드부터)</button>}
    </Sheet>
  );
}
/** 뉴스 카드. compact면 시장 기대와 단서만 보이고 나머지는 '자세히'에 접어 둡니다. */
function Standing({ view }: { view: RoomView }) {
  const me = view.leaderboard.find(l => l.playerId === view.you.id);
  if (!me) return <div className="panel"><ol className="mini-rank">{view.leaderboard.slice(0, 5).map(l => <li key={l.playerId}>{l.rank}위 {l.label} <span className={dir(l.returnPct)}>{pct(l.returnPct)}</span></li>)}</ol></div>;
  const { value, diff, pct: ret } = walletChange(view, me);
  const other = view.leaderboard.find(l => l.playerId !== me.playerId && (me.rank === 1 ? l.rank >= 1 : l.rank === 1));
  const gap = other ? value - other.value : 0;
  return (
    <div className="panel standing">
      <p className="wallet-label"><TermLink id="portfolio-value">내 평가액</TermLink> · {view.leaderboard.length}명 중 {me.rank}위</p>
      <p className="wallet-value">{won(value)}</p>
      <p className={`wallet-change ${dir(diff)}`}>{signedWon(diff)} ({pct(ret)})</p>
      {view.phase==='trade'?other&&<p className="hint">{gap===0?'공동 '+me.rank+'위':
        (me.rank===1?'2위와 차이 ':'1위와 차이 ')+signedWon(gap)}</p>:
      <div className="stat-pair">
        <div className="stat"><small><TermLink id="cash">주문 가능</TermLink></small><b>{won(view.portfolio?.available ?? 0)}</b></div>
        <div className="stat"><small>{me.rank === 1 ? '2위보다' : '1위와 차이'}</small><b className={dir(gap)}>{signedWon(gap)}</b></div>
      </div>}
    </div>
  );
}
/** 업종별로 묶은 종목 목록. 머리줄을 누르면 접고 펼칩니다. 접힌 업종은 종목 수와 평균 등락만 보여 줍니다.
    pinned 종목이 있는 업종(따라 하기 안내 대상)은 항상 펼칩니다. 머리줄은 버튼이라 안에 용어 링크를 넣지 않습니다. */
function MyHoldings({ view, onOpen }: { view: RoomView; onOpen: (c: StockCode) => void }) {
  const [folded,setFolded]=useState(false);
  const p = view.portfolio;
  if (!p || p.holdings.length === 0) return null;
  const pnl = p.holdings.reduce((a, h) => a + h.pnl, 0);
  const cost = p.holdings.reduce((a, h) => a + holdingCost(h), 0);
  return (
    <section className="panel flush mine" aria-label="내 보유 종목">
      <div className="list-head">
        <button type="button" className="toggle-mine" aria-expanded={!folded} onClick={()=>setFolded(!folded)}>
          내 보유 종목 {p.holdings.length}개 {folded?'펼치기':'접기'}
        </button>
        <span className={dir(pnl)}><TermLink id="unrealized-pnl">평가손익</TermLink> {signedWon(pnl)}{cost ? ` (${pctBp(Math.round(pnl * 10000 / cost))})` : ''}</span>
      </div>
      {!folded&&<><div className="board">{p.holdings.map(h => {
        const s = view.stocks.find(x => x.code === h.code);
        const stops = h.stop !== null || h.take !== null;
        return (
          <button key={h.code} className="row" onClick={() => onOpen(h.code)}>
            <StockAvatar code={h.code} name={h.name} />
            <span className="row-main">
              <b>{h.name}</b>
              <small>
                <span>{h.qty.toLocaleString('ko-KR')}주</span>
                <span>평균 {won(h.avgCost)}</span>
                <span>지금 {won(h.price)}</span>
                {stops && <span>손절·익절 걸림</span>}
                {!!s?.haltLeft && <span>VI {s.haltLeft}초</span>}
              </small>
            </span>
            <span className="row-price">
              <b className="num">{won(holdingValue(h))}</b>
              <small className={`num ${dir(h.pnl)}`}>{signedWon(h.pnl)}{holdingCost(h) ? ` (${pctBp(Math.round(h.pnl * 10000 / holdingCost(h)))})` : ''}</small>
            </span>
          </button>
        );
      })}</div>
      <p className="hint">오른쪽은 <TermLink id="holding-value">평가금액</TermLink>과 평가손익이에요. <TermLink id="avg-cost">평균 단가</TermLink>는 1원 단위로 반올림해요. 종목을 누르면 사고팔 수 있어요.</p></>}
    </section>
  );
}
function Assets({ view, cancel, toast }: { view: RoomView; cancel: PlayProps['cancelOrder']; toast: (m: string) => void }) {
  const p = view.portfolio;
  if (!p) return <div className="panel"><p className="hint">관전자는 개인 자산이 없습니다.</p></div>;
  return (
    <div className="panel">
      <h2 className="h">내 자산</h2>
      <dl className="kv">
        <dt><TermLink id="portfolio-value">평가액</TermLink></dt><dd className="num">{won(p.value)}</dd>
        <dt><TermLink id="return-rate">수익률</TermLink></dt><dd className={`num ${dir(p.returnPct)}`}>{pct(p.returnPct)}</dd>
        <dt><TermLink id="cash">보유 현금</TermLink></dt><dd className="num">{won(p.cash)}</dd>
        <dt><TermLink id="deposit-reserved">매수 예약금</TermLink></dt><dd className="num">{won(p.reserved)}</dd>
        <dt>낸 <TermLink id="fee">수수료</TermLink>·<TermLink id="transaction-tax">세금</TermLink></dt><dd className="num">{won(p.fees)}</dd>
      </dl>
      {view.career && view.career >= 4 && p.holdings.length > 0 && <>
        <h3 className="h small">보유 주식의 업종별 비중</h3>
        <ul className="list">{sectorWeights(p.holdings,p.cash).map(w=>
          <li key={w.name}><span>{w.name}<small>현금 포함 전체 자산의 {weightText(w.assetBp)}</small></span>
            <b className="num">{weightText(w.stockBp)}</b></li>)}</ul>
      </>}
      <h3 className="h small">보유 종목 <small className="hint">· 오른쪽은 <TermLink id="holding-value">평가금액</TermLink>과 <TermLink id="unrealized-pnl">평가손익</TermLink></small></h3>
      {p.holdings.length ? <ul className="list">{p.holdings.map(h => <li key={h.code}><span>{h.name}<small>{h.qty.toLocaleString('ko-KR')}주 · 평균 {won(h.avgCost)} · 지금 {won(h.price)}</small></span><span className="hold-value"><b className="num">{won(holdingValue(h))}</b><small className={`num ${dir(h.pnl)}`}>{signedWon(h.pnl)}</small></span></li>)}</ul> : <p className="hint">아직 보유 종목이 없습니다.</p>}
      {(view.level === 'pro' || p.orders.length > 0) && <h3 className="h small">걸어 둔 <TermLink id="limit-order">지정가</TermLink> 예약</h3>}
      {p.orders.length ? <ul className="list">{p.orders.map(o => <li key={o.code}><span>{view.stocks.find(s => s.code === o.code)!.name}<small>{o.side === 'buy' ? '매수' : '매도'} {o.qty.toLocaleString('ko-KR')}주 · 지정가 {won(o.price)}</small></span><button className="ghost small" disabled={view.phase !== 'trade'} onClick={async () => { const r = await cancel(o.code); toast(r.ok ? '예약을 취소했습니다' : r.reason ?? '취소하지 못했습니다'); }}>취소</button></li>)}</ul> : view.level === 'pro' ? <p className="hint">예약한 주문이 없습니다.</p> : null}
      {!!p.dividendLog?.length && <>
        <h3 className="h small">받은 <TermLink id="dividend">배당금</TermLink></h3>
        <ul className="list">{p.dividendLog.map((d, i) => <li key={i}><span>R{d.round} {view.stocks.find(s => s.code === d.code)!.name}<small>{d.qty.toLocaleString('ko-KR')}주 × {won(d.dps)}</small></span><span className="up">+{won(d.amount)}</span></li>)}</ul>
      </>}
      <h3 className="h small">체결 내역</h3>
      {p.fillLog.length ? <ul className="list">{p.fillLog.slice().reverse().map((f, i) => <li key={i}><span>R{f.round} {view.stocks.find(s => s.code === f.code)!.name}
        <small>{f.side === 'buy' ? '매수' : '매도'} {f.qty.toLocaleString('ko-KR')}주 · {won(f.price)} · {f.side==='buy'?'출금':'입금'} {won(cashMovement(f).amount)} · 수수료 {won(f.fee - (f.tax ?? 0))}{f.tax ? ` · 거래세 ${won(f.tax)}` : ''}</small>
      </span></li>)}</ul> : <p className="hint">아직 체결된 주문이 없습니다.</p>}
    </div>
  );
}
