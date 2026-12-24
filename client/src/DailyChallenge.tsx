import { useEffect, useState } from 'react';
import { DAY_MS, rewards, type DailyView } from '../../shared/daily';
import type { Profile } from '../../shared/profile';
import type { PredictionChoice } from '../../shared/types';
import { navigate } from './App';
import { TermLink } from './glossary/GlossaryContext';
import { playerRequest } from './playerRequest';
import { choices, predictionText } from './prediction';
import { dir, pctBp, signedWon, won } from './ui';

export function DailyChallenge() {
  const [question,setQuestion] = useState<DailyView>();
  const [choice,setChoice] = useState<PredictionChoice>();
  const [percent,setPercent] = useState<number>();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  async function load(input?:object) {
    setBusy(true);
    setError('');
    try {
      const data = await playerRequest<DailyView>('daily',input);
      setQuestion(data);
      setChoice(data.result?.choice);
      setPercent(data.result?.percent);
    } catch(e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  useEffect(()=>{ void load(); },[]);
  if (error) return <><p className="error" role="alert">{error}</p>
    <button className="ghost" onClick={()=>void load()}>오늘의 기록 다시 확인</button></>;
  if (!question) return <p role="status">오늘의 뉴스를 가져오고 있어요.</p>;
  const {name,day,open,card,budgets,result:r} = question;
  const selected = budgets.find(b=>b.percent===percent);
  const date = new Date(day*DAY_MS).toLocaleDateString('ko-KR',{timeZone:'UTC',month:'long',day:'numeric'});
  const event = r?.news.impacts.find(i=>i.code === card.targets[0]);
  return <div className="daily-game">
    <p className="hint">{date} · 한국 시간 자정에 변경 · 랭크 점수와 별개예요.</p>
    {r && selected && <div className="season-card daily-result" role="status">
      <div className="home-head"><b>현재 {r.total}명 중 {r.tied>1 && '공동 '}{r.place}위</b><small>평가손익 기준</small></div>
      <h2 className={dir(r.pnl)}>{signedWon(r.pnl)}</h2>
      <p>{r.percent ? `매수 ${selected.qty}주 · 총비용 ${won(selected.cost)}` : '관망 · 전액 현금 보유'}</p>
      <p>시가 {won(open)} → 종가 {won(r.close)} ({pctBp(r.changeBp)})</p>
      <b>예측 {r.correct?'적중':'오답'} · {r.hits}명이 맞혔어요</b>
      <p>내 선택 {predictionText[r.choice]}<br/>실제 {predictionText[r.news.verdict]} · {r.news.actual}</p>
      <p>{r.news.gap}</p>
      {event && <p>사건 영향 {pctBp(event.bp)} · {event.reason}</p>}
      <p>전체 등락에는 시장과 종목 변동도 들어갑니다. 매수 비용에는 수수료가 포함돼요.</p>
      <button className="link" disabled={busy} onClick={()=>void load()}>오늘 순위 새로고침</button>
    </div>}
    <div className="daily-news">
      <p className="hint">{name} · 시가 {won(open)}</p>
      <h2 className="h">{card.headline}</h2>
      <p><b>기대</b> {card.expectation}</p>
      <p><b>단서</b> {card.clue}</p>
      <details><summary>확인된 사실과 변수</summary><p>{card.facts}</p><p>{card.remaining}</p></details>
    </div>
    {!question.loggedIn ? <p className="hint strong">아래에서 로그인하면 예측과 매수 비율을 고를 수 있어요. 하루 한 번 같은 뉴스로 겨룹니다.</p>
      : r ? <><p className="hint">오늘의 첫 선택을 기록했어요. 내일 새 뉴스로 만나요.</p>
        <button className="cta" onClick={()=>navigate('/profile')}>미션과 업적 보기</button></> : <>
      <b>1. {name}의 결과를 예상해 보세요.</b>
      <div className="seg predictions">{choices.map(c=>
        <button key={c} disabled={busy} aria-pressed={choice===c} onClick={()=>setChoice(c)}>{predictionText[c]}</button>)}</div>
      <b>2. 가상 자금 1,000만 원 중 얼마를 쓸까요?</b>
      <div className="seg budgets">{budgets.map(b=>
        <button key={b.percent} disabled={busy} aria-pressed={percent===b.percent} onClick={()=>setPercent(b.percent)}>{b.percent? b.percent+'%':'관망'}</button>)}</div>
      <p className="hint">선택한 예산 안에서 개장 직후 <TermLink id="market-order" />으로 사고 종가로 평가해요.</p>
      {selected && <div className="daily-quote" role="status">
        {selected.qty ? <p>{selected.qty}주 × {won(selected.price)} + <TermLink id="fee" /> {won(selected.fee)}</p> : '오늘은 매수하지 않아요.'}
        <p><b>빠져나갈 돈 {won(selected.cost)}</b></p>
      </div>}
      <p className="hint">하루 한 번만 제출할 수 있어요. 예측과 별개로 손익이 높은 순서로 순위를 매겨요.</p>
      <button className="cta" disabled={!choice || !selected || busy} onClick={()=>void load({day,choice,percent})}>{busy?'확인 중…':'선택 확정하고 결과 보기'}</button>
    </>}
  </div>;
}

export function Goals({user}: {user:Profile}) {
  const p = user.progress;
  const badges = rewards(p);
  const earned = badges.filter(b=>b.earned);
  const tasks = [
    ['오늘 · 챌린지 참여',Number(p.today),1],
    ['오늘 · 게임에서 예측하기',p.predictionsToday,1],
    ['이번 주 · 서로 다른 날 챌린지 참여',p.weekDays,3],
    ['이번 주 · 게임에서 예측하기',p.predictionsWeek,10]
  ] as const;
  return <section className="sec goals">
    <h2 className="h">일일·주간 미션</h2>
    <p className="hint">한국 시간 매일 0시 · 매주 월요일에 새로 시작해요. 게임 예측은 판을 마치면 반영돼요. 집계 제외 경기는 빠집니다.</p>
    {tasks.map(([label,value,target])=><div className="goal" key={label}>
      <div className="home-head"><span>{label}</span><strong>{value>=target ? '완료' : `${value}/${target}`}</strong></div>
      <progress aria-label={label} max={target} value={Math.min(target,value)} />
    </div>)}
    <button className="ghost" onClick={()=>navigate('/daily')}>{p.today?'오늘의 챌린지 결과':'오늘의 투자 챌린지'}</button>
    <details>
      <summary>업적과 칭호 {earned.length}/{badges.length}{earned.length>0 && ' · '+earned.at(-1)!.title}</summary>
      <p className="hint">챌린지 {p.attempts}일 참여 · {p.hits}회 적중 · 게임 예측 {p.correct}회 적중</p>
      {badges.map(b=><p key={b.title}><b>{b.earned?'획득':'도전 중'} · {b.title}</b><br/><small>{b.goal}</small></p>)}
    </details>
    <details><summary>지난 시즌 기록</summary>
      {!user.seasons.length && <p className="hint">지난 시즌에 참여한 랭크 대전이 없어요.</p>}
      {user.seasons.map(s=><p key={s.season}>시즌 {s.season} · {s.points}점 · {s.games}판 중 단독 1위 {s.wins}회</p>)}
    </details>
  </section>;
}
