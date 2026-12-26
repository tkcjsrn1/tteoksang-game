import {useEffect,useState} from 'react';
import {DAY_MS,weekStart,challengeSummary,type CalendarDay,type Replay,type Distribution,type Problem,type Solution} from '../../shared/daily';
import type {PredictionChoice} from '../../shared/types';
import {playerRequest} from './playerRequest';
import {choices,predictionText} from './prediction';
import {pctBp,signedWon} from './ui';

export function Participation({data,date}:{data:Distribution;date:string}){
  const [status,setStatus]=useState('');
  async function share(){
    const text='떡상개론 · '+date+' 투자 챌린지에 참여했어요. 같은 뉴스를 보고 어떤 결정을 내릴지 궁금해요!';
    const url=new URL('#/daily',location.origin+location.pathname).href;
    try{
      if(navigator.share) await navigator.share({text,url});
      else { await navigator.clipboard.writeText(text+' '+url); setStatus('도전 링크를 복사했어요.'); }
    }catch(e){if((e as Error).name!=='AbortError')setStatus('복사할 주소 '+url);}
  }
  return <>
    <details><summary>참가자 선택 분포</summary>
      {choices.map(c=><p key={c}>{predictionText[c]} · {data.choices[c]}명</p>)}
      <hr/>
      {Object.entries(data.budgets).map(([k,v])=><p key={k}>{k==='0'?'관망':k+'% 매수'} · {v}명</p>)}
    </details>
    <button className="link" onClick={share}>정답 없이 도전 공유</button>
    {status&&<p role="status">{status}</p>}
  </>;
}

/** 최초 출제 당시 저장된 단서와 결말만 사용합니다. */
export function DailyReason({card,solution}:{card:Problem['card'];solution:Solution}){
  const {news,changeBp}=solution;
  const impact=news.impacts.find(i=>i.code===card.targets[0]);
  return <div className="daily-reason">
    <p><b>실제 발표</b> · {news.actual}</p>
    <p>{predictionText[news.verdict]} · {news.gap}</p>
    {impact && <>
      <p><b>사건 영향 {pctBp(impact.bp)} · 전체 등락 {pctBp(changeBp)}</b></p>
      <p>{impact.reason}</p>
      {news.verdict==='meet' && impact.bp===0 && <p>이미 예상했던 결과라 이 뉴스로 가격을 더 조정하지 않았어요.</p>}
    </>}
    <p className="hint">예측은 발표 내용으로 채점해요. 전체 등락에는 시장과 종목 변동도 반영돼요.</p>
    <p><b>배운 점</b> · {news.concept}</p>
  </div>;
}

function Practice({past}:{past:Replay}){
  const [pick,setPick]=useState<PredictionChoice>();
  const {problem:{name,card},solution:{news},answer}=past;
  return <div className="season-card">
    <b>다시 풀기 · {name}</b>
    <p>{card.headline}</p><p>시장 기대 · {card.expectation}</p><p>단서 · {card.clue}</p>
    <div className="seg">{choices.map(c=><button key={c} aria-pressed={pick===c} onClick={()=>setPick(c)}>{predictionText[c]}</button>)}</div>
    {pick&&<div role="status">
      <p>{pick===news.verdict?'정답이에요':'다시 살펴보세요'}</p>
      <DailyReason card={card} solution={past.solution}/>
      <p>당시 선택 · {predictionText[answer.choice]} · {answer.percent}% · {signedWon(answer.pnl)}</p>
    </div>}
    <small>복습은 순위와 원래 기록에 영향을 주지 않아요.</small>
  </div>;
}
const monthStart=(day:number,offset=0)=>{
  const d=new Date(day*DAY_MS);
  return Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+offset,1)/DAY_MS;
};
export function Calendar({today}:{today:number}){
  const [rows,setRows]=useState<CalendarDay[]>();
  const [month,setMonth]=useState(monthStart(today));
  const [past,setPast]=useState<Replay>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>{
    let current=true;
    playerRequest<CalendarDay[]>('calendar',{}).then(v=>{if(current)setRows(v);})
      .catch(e=>{if(current)setError(e.message);});
    return ()=>{current=false;};
  },[]);
  async function replay(day:number){
    setError('');setBusy(true);setPast(undefined);
    try{setPast(await playerRequest<Replay>('calendar',{day}));}
    catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  const {recent,week,all}=challengeSummary(rows??[],today);
  const missed=rows?.find(r=>!r.correct&&r.day<today);
  const label=(d:number)=>new Date(d*DAY_MS).toLocaleDateString('ko-KR',{timeZone:'UTC',month:'long',day:'numeric'});
  const shift=(delta:number)=>{setMonth(monthStart(month,delta));setPast(undefined);};
  return <>
    {rows&&<section aria-label="최근 챌린지 기록">
      <b>최근 7일 · {recent.count}일 참여</b>
      <ol className="daily-week">
        {Array.from({length:7},(_,i)=>{
          const day=today-6+i, row=rows.find(r=>r.day===day);
          return <li key={day} aria-current={day===today?'date':undefined}>
            <small>{day===today?'오늘':new Date(day*DAY_MS).getUTCDate()+'일'}</small>
            <span aria-label={label(day)+(row?(row.correct?' 정답':' 오답'):' 미참여')}>{row?(row.correct?'○':'×'):'–'}</span>
          </li>;
        })}
      </ol>
      <small>○ 정답 {recent.hits}일 · × 오답 {recent.count-recent.hits}일 · – 미참여</small>
    </section>}
    <details className="calendar"><summary>내 참여 달력과 지난 문제</summary>
    {error&&<p className="error" role="alert">{error}</p>}
    {rows&&<>
      <p>이번 주 {week.count}일 참여 · {week.count?'정답 '+week.hits+'/'+week.count+' ('+Math.round(100*week.hits/week.count)+'%)':'아직 예측이 없어요'}</p>
      {all.returnBp!==null&&<>
        {week.count>0&&<p>이번 주 손익 {signedWon(week.pnl)}</p>}
        {rows.filter(r=>r.day>=weekStart(today)).map(r=><p className="hint" key={r.day}>{label(r.day)} · {signedWon(r.pnl)}</p>)}
        <p>누적 손익 {signedWon(all.pnl)} · 누적 수익률 {pctBp(all.returnBp)}</p>
        <small>누적 손익을 매일 새로 받은 가상 자금 합계(1,000만 원 × {all.count}일)로 나눴어요. 관망한 날도 포함해요.</small>
      </>}
      {missed&&<button className="link full" disabled={busy} onClick={()=>{setMonth(monthStart(missed.day));void replay(missed.day);}}>최근 오답 다시 풀기</button>}
      <div className="home-head">
        <button className="link" disabled={busy||month<=(rows.at(-1)?.day??today)} onClick={()=>shift(-1)}>이전 달</button>
        <b>{new Date(month*DAY_MS).toLocaleDateString('ko-KR',{timeZone:'UTC',year:'numeric',month:'long'})}</b>
        <button className="link" disabled={busy||month>=monthStart(today)} onClick={()=>shift(1)}>다음 달</button>
      </div>
      <div className="month">
        {[...'월화수목금토일'].map(k=><small key={k}>{k}</small>)}
        {Array.from({length:monthStart(month,1)-month},(_,i)=>{
          const day=month+i, row=rows.find(r=>r.day===day);
          return <button key={day} style={{gridColumnStart:i===0?month-weekStart(month)+1:undefined}}
            aria-label={label(day)+(row?(row.correct?' 정답':' 오답'):' 미참여')}
            disabled={!row||busy||day>=today} aria-pressed={day===past?.problem.day} onClick={()=>replay(day)}>
            {i+1}<small>{row?(row.correct?'○':'×'):''}</small></button>;
        })}
      </div>
      <p className="hint">○ 정답 · × 오답 · 참여한 지난 날짜를 눌러 복습하세요.</p>
      {past&&<><h3>{label(past.problem.day)}</h3><Practice key={past.problem.day} past={past}/></>}
    </>}
  </details>
  </>;
}
