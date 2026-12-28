import {WEEKLY_ARTICLES} from '../../shared/ranking';
import { useEffect, useState } from 'react';
import { navigate } from './App';
import { createRoom, roomInfo, store } from './net';
import { TERMS } from '../../shared/glossary';
import { CAPACITY_NOTE, cleanSettings, LEVEL_LABEL, LEVEL_NOTE, LEVELS, MODES, ROOM_OPTIONS, STOCKS_PER_GAME } from '../../shared/rules';
import type { RoomSettings } from '../../shared/types';
import { useGlossary } from './glossary/GlossaryContext';
import { parseRecords, RECORDS_KEY } from './recordStore';
import { Chevron, Disclaimer, Logo } from './ui';
import { needsOnboarding, Onboarding, ONBOARDED_KEY } from './Onboarding';
import { BetaFeedback } from './BetaFeedback';
import { SettingsButton } from './Settings';
import { Sheet } from './game/parts';
import { persistedSettings } from './homeSettings';
import { lessonSummary } from './lessons/progress';
import type { Profile, ProfileResponse } from '../../shared/profile';
import { playerRequest } from './playerRequest';
import { tier } from '../../shared/ranking';
import './release.css';
import { RankEntry } from './RankPanel';
import { accountSupported } from './net';
import {SeasonNotebook} from './SeasonNotebook';
import {FriendInbox} from './FriendsPanel';
import {Portrait} from './Portrait';

type StartKind = 'solo' | 'friend';
const START: Record<StartKind, { title: string; lede: string; go: string }> = {
  solo: { title: '혼자 연습 설정', lede: '컴퓨터 참가자와 겨룹니다. 고른 설정은 다음에도 기억해요.', go: '이 설정으로 시작' },
  friend: { title: '친구 방 설정', lede: '방을 만든 사람의 설정으로 모두가 같이 합니다.', go: '이 설정으로 방 만들기' },
};

/** 날짜마다 바뀌는 오늘의 용어. 같은 날에는 누구에게나 같은 용어가 나옵니다. */
function todayTerm() {
  const d = new Date();
  const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
  return TERMS[day % TERMS.length];
}

export function Home() {
  const [me,setMe] = useState<Profile | null>(null);
  useEffect(()=>{
    let active=true;
    if(accountSupported) void playerRequest<ProfileResponse>('').then(r=>{if(active) setMe(r.profile);}).catch(()=>{});
    return ()=>{active=false;};
  },[]);
  const [joining, setJoining] = useState(false);
  const [howTo, setHowTo] = useState(needsOnboarding);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /* 시작 버튼을 누르면 바로 시작하지 않고, 설정을 한 번 보여 주는 창을 엽니다 */
  const [starting, setStarting] = useState<StartKind | null>(null);
  /* 게임 설정은 고른 값을 이 기기에 기억합니다. 처음에는 기본값(10종목·5라운드·90초) */
  const [settings, setSettings] = useState<RoomSettings>(() => persistedSettings(cleanSettings(store.get('settings'))));
  const { open, seen } = useGlossary();
  const games = parseRecords(store.get(RECORDS_KEY)).length;
  const run = async (f: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setError(null);
    try { await f(); } catch (e) { setError(e instanceof Error ? e.message : '인터넷 연결을 확인하고 다시 시도해 주세요.'); } finally { setBusy(false); }
  };
  const status = busy ? <p className="hint strong" role="status">서버에 연결하고 있어요. 첫 접속은 30초 이상 걸릴 수 있어요.</p>
    : error && <p className="error" role="alert">{error}</p>;
  /* 정원은 친구 대전에만 있는 설정이라 혼자 연습에는 빼고 보냅니다(서버도 거절합니다) */
  const forMode = (mode: 'friend' | 'solo'): RoomSettings => mode === 'friend' ? settings
    : Object.fromEntries(Object.entries(settings).filter(([k]) => k !== 'maxPlayers')) as RoomSettings;
  const make = (mode: StartKind, pace?:'quick'|'season') => run(async () => {
    const r = await createRoom(mode, pace ? { pace } : forMode(mode));
    navigate('/room/' + r.code);
  });
  const stocks = settings.stocks ?? STOCKS_PER_GAME;
  const rounds = settings.rounds ?? MODES.solo.rounds, trade = settings.trade ?? MODES.solo.trade;
  const level = settings.level ?? MODES.solo.level, caps = settings.maxPlayers ?? MODES.friend.maxPlayers;
  const { news, recap } = MODES.solo;
  const minutes = Math.max(1, Math.round(rounds * (news + trade + recap) / 60));
  const pick = (o: RoomSettings) => { const next = { ...settings, ...o }; setSettings(next); store.set('settings', JSON.stringify(persistedSettings(next))); };
  const join = () => run(async () => { await roomInfo(code); navigate(`/room/${code}`); });
  const startTutorial = () => run(async () => {
    const r = await createRoom('solo', { tutorial: true });
    store.del('tutorial');
    store.set(ONBOARDED_KEY, '1');
    navigate('/room/' + r.code);
  });
  if (howTo) return <Onboarding onDone={() => { setHowTo(false); setError(null); }}
    onPractice={startTutorial} busy={busy} error={error} />;
  const t = todayTerm();
  const lessons = lessonSummary();
  const links = [
    { to: '/glossary', mark: '가', cls: 'blue', title: '용어 사전', sub: `${TERMS.length}개 · 퀴즈로 복습`, badge: `${seen.size}/${TERMS.length}` },
    { to: '/lessons', mark: '봉', cls: 'red', title: '차트 연습실', sub: '봉, 거래량, 뉴스와 주가', badge: lessons.review.length ? '복습 '+lessons.review.length : lessons.passed+'/'+lessons.total },
    { to: '/records', mark: '기', cls: 'green', title: '내 기록', sub: '판별 수익률과 순위', badge: games ? `${games}판` : '' }
  ];
  return (
    <main className={'home launch'+(me || games ? ' returning':'')}>
      <section className="sec" style={{ paddingTop: 28 }}>
        <div className="home-head">
          <Logo />
          {accountSupported && <button className="profile-link" onClick={() => navigate('/profile')}>내 프로필</button>}
          <SettingsButton />
        </div>
        {me ? <div className="welcome">
          <small>시즌 {me.season} · {me.standing.games<5?'배치 '+me.standing.games+'/5판':tier(me.standing,me.place).name+' · '+me.standing.points+'점'}</small>
          <h1 className="character-name">{me.style.character&&<Portrait name={me.style.character}/>}{me.alias}</h1>
          <span>오늘 미션 {Number(me.progress.today)+Number(me.progress.predictionsToday>0)}/2 · 챌린지 {me.progress.streak}일 연속</span>
          {me.active && <button className="cta" onClick={()=>navigate('/room/'+me.active)}>진행 중인 랭크 대전 복귀</button>}
        </div> : <div className="welcome">
          <small>가상 투자 · 시작 자금 1,000만 원</small>
          <h1>같은 뉴스, 다른 판단.</h1>
          <p>시장의 기대를 읽고 친구와 겨뤄 보세요.</p>
        </div>}
        {me&&<FriendInbox/>}
        <div className="home-actions">
          <button className={games || me?'cta':'ghost'} disabled={busy} onClick={() => setStarting('solo')}>혼자 연습 시작</button>
          <button className={'trial '+(games || me?'ghost':'cta')} disabled={busy} onClick={startTutorial}>튜토리얼로 시작 · 쉬움 1라운드</button>
          <div className="btn-row">
            <button className="ghost" disabled={busy} onClick={() => setStarting('friend')}>친구 방 만들기</button>
            <button className="ghost" disabled={busy} aria-expanded={joining} onClick={() => setJoining(!joining)}>코드로 참가</button>
          </div>
          {accountSupported && !joining && <>
            <button className="rank-entry daily-entry" onClick={() => navigate('/daily')}>
              <svg width="32" height="36" viewBox="0 0 32 36" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="6" width="26" height="26" rx="6" /><path d="M10 3v6m12-6v6M4 14h24M10 23l4 4 8-8" />
              </svg>
              <span>오늘의 투자 챌린지<small>{me?.progress.today?'오늘 참여 완료 · 결과 다시 보기':'뉴스 하나로 겨루는 하루 한 번의 선택'}</small></span><Chevron />
            </button>
            <RankEntry />
            <button className="ghost" onClick={()=>navigate('/career')}>투자자 커리어 · 5단계</button>
          </>}
          {joining && <form className="sub-actions" onSubmit={e => { e.preventDefault(); if (code.length === 6) join(); }}>
            <label htmlFor="code" className="hint">친구에게 받은 6자리 방 코드</label>
            <input id="code" disabled={busy} inputMode="numeric" autoComplete="off" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} placeholder="123456" />
            <button className="cta" disabled={busy || code.length !== 6}>입장하기</button>
          </form>}
        </div>
        {!starting && status}
      </section>

      {accountSupported && <aside className="beta-note">
        <small>v1.0 공개 베타</small>
        <BetaFeedback area="home"/>
      </aside>}
      <section className="sec today-term" aria-label="오늘의 용어">
        <p className="hint">오늘의 용어</p>
        <button className="plain" onClick={() => open(t.id)}>
          <span style={{ display: 'grid', gap: 2 }}><span className="t-name">{t.term}</span><span className="t-short">{t.short}</span></span>
          <Chevron />
        </button>
      </section>

      <section className="sec tight">
        <div className="nav-list">
          {links.map(l => (
            <button key={l.to} className="nav-row" onClick={() => navigate(l.to)}>
              <span className={`nav-icon ${l.cls}`} aria-hidden="true">{l.mark}</span>
              <span className="t"><b>{l.title}</b><small>{l.sub}</small></span>
              {l.badge && <span className="badge">{l.badge}</span>}
              <Chevron />
            </button>
          ))}
        </div>
      </section>

      <button className="link" style={{ alignSelf: 'center' }} onClick={() => setHowTo(true)}>게임 방법 다시 보기</button>
      <Disclaimer />
      {starting && <Sheet title={START[starting].title} onClose={() => setStarting(null)}>
        <div className="start-sheet">
          <button className="quick-play" disabled={busy} onClick={()=>make(starting,'quick')}>
            <span><b>번개전 · 2분 30초</b><small>쉬움 · 10종목 · {starting==='friend'?'최대 8명':'2라운드'}</small></span>
            {starting==='friend'?'방 만들기':'바로 시작'} <Chevron/>
          </button>
          <button className="quick-play season-play" disabled={busy} onClick={()=>make(starting,'season')}>
            <span><b>시즌 특집 · 2분 30초</b><small>이번 주 {WEEKLY_ARTICLES}편 중 2편 · 매주 일부 교체 · 쉬움</small></span>
            {starting==='friend'?'방 만들기':'바로 시작'} <Chevron/>
          </button>
          <SeasonNotebook/>
          <p className="hint">직접 설정 · {START[starting].lede}</p>
          <div className="room-settings" role="group" aria-label="게임 설정">
            <label>난이도
              <select value={level} onChange={e => pick({ level: e.target.value as typeof level })}>
                {LEVELS.map(l => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}
              </select>
            </label>
            <label>종목 수
              <select value={stocks} onChange={e => pick({ stocks: Number(e.target.value) })}>
                {ROOM_OPTIONS.stocks.map(n => <option key={n} value={n}>{n}개</option>)}
              </select>
            </label>
            <label>라운드 수
              <select value={rounds} onChange={e => pick({ rounds: Number(e.target.value) })}>
                {ROOM_OPTIONS.rounds.map(n => <option key={n} value={n}>{n}회</option>)}
              </select>
            </label>
            <label>장 시간
              <select value={trade} onChange={e => pick({ trade: Number(e.target.value) })}>
                {ROOM_OPTIONS.trade.map(n => <option key={n} value={n}>{n}초</option>)}
              </select>
            </label>
          </div>
          <p className="hint">{LEVEL_LABEL[level]}: {LEVEL_NOTE[level]}. 뉴스·속보·돌발 사건은 두 난이도에서 똑같이 나와요.</p>
          {games === 0 && <p className="hint">처음이라면 쉬움·10종목·5라운드를 권합니다.</p>}
          {starting === 'friend' && <div className="room-extra" role="group" aria-label="친구 방 정원">
            <label>정원
              <select value={caps} onChange={e => pick({ maxPlayers: Number(e.target.value) })}>
                {ROOM_OPTIONS.maxPlayers.map(n => <option key={n} value={n}>{n}명</option>)}
              </select>
            </label>
            <p className="hint">{CAPACITY_NOTE}</p>
          </div>}
          <p className="start-sum">{LEVEL_LABEL[level]} · {stocks}종목 · {rounds}라운드 · 장 {trade}초 · 한 판 약 {minutes}분</p>
          {status}
          <button className="cta" disabled={busy} onClick={() => make(starting)}>{START[starting].go}</button>
        </div>
      </Sheet>}
      {!joining && !starting && <nav aria-label="홈 바로가기" className="home-dock">
        <button aria-current="page" onClick={()=>window.scrollTo(0,0)}>홈</button>
        <button onClick={()=>navigate('/lessons')}>학습</button>
        <button onClick={()=>navigate('/records')}>기록</button>
        {accountSupported && <button onClick={()=>navigate('/profile')}>MY</button>}
      </nav>}
    </main>
  );
}
