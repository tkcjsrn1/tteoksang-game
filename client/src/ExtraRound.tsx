import {useEffect,useRef,useState} from 'react';
import type {RoomView,ClientMsg,ExtraQuestion} from '../../shared/types';
import {InviteJump} from './InviteJump';
import {useSecondsLeft} from './net';
import {choices,predictionText} from './prediction';

type Send=(m:ClientMsg)=>void;
type Action=Extract<ClientMsg,{t:'duel'}>;

function Question({q,submit,busy,offset}:{q:ExtraQuestion;submit:(action:Action)=>void;busy:boolean;offset:number}){
  const left=useSecondsLeft(q.endsAt,offset);
  const header=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{if(!q.result)header.current?.scrollIntoView({block:'start'});},[q.endsAt]);
  const {result,choice}=q;
  const won=result&&choice===result.verdict;
  const lost=result&&result.other===result.verdict;
  return <>
    <h2 className="h" ref={header}>한 문제 더 · {result?'결과':Math.ceil(left)+'초'}</h2>
    <b>{q.headline}</b>
    <p>기대 · {q.expectation}</p>
    <p>단서 · {q.clue}</p>
    {result?<div role="status">
      <strong>{won===lost?'이번 문제도 무승부':won?'이번 문제는 내가 승리':'이번 문제는 친구가 승리'}</strong>
      <p>나 · {choice?q.scenarios?.[choice]??predictionText[choice]:'미응답'}</p>
      <p>친구 · {result.other?q.scenarios?.[result.other]??predictionText[result.other]:'미응답'}</p>
      <p>실제 · {result.actual} ({predictionText[result.verdict]})</p>
      {result.gradingNote&&<p className="hint">판정 기준 · {result.gradingNote}</p>}
      <small>본 경기 무승부와 전적은 그대로예요.</small>
    </div>:choice?<p role="status">내 답 · {q.scenarios?.[choice]??predictionText[choice]}<br/>시간이 끝나면 함께 공개돼요.</p>:
      <div className="extra-picks">{(q.options??choices).map(c=><button className="ghost" key={c} disabled={busy||left<=0}
        onClick={()=>submit({t:'duel',action:'answer',choice:c})}>{q.scenarios?.[c]??predictionText[c]}</button>)}</div>}
    <details><summary>기사 속 사실</summary><p>{q.facts}</p></details>
  </>;
}

export function ExtraRound({view,send,offset}:{view:RoomView;send:Send;offset:number}){
  const {question,ready,invited,reply}=view.duel??{};
  const proposal=useRef<HTMLButtonElement>(null);
  const [waiting,setWaiting]=useState<string>();
  const [error,setError]=useState('');
  useEffect(()=>{
    if(!waiting)return;
    if(reply?.id===waiting){
      setWaiting(undefined);
      setError(reply.ok?'':'처리하지 못했어요. 현재 상태를 확인해 주세요.');
      return;
    }
    const timer=setTimeout(()=>{
      setWaiting(undefined);
      setError('응답이 늦어요. 연결을 확인하고 다시 눌러 주세요.');
    },5000);
    return ()=>clearTimeout(timer);
  },[waiting,reply?.id,reply?.ok]);
  function submit(action:Action){
    if(waiting)return;
    const id=crypto.randomUUID?.()??String(Date.now());
    setWaiting(id);
    setError('');
    send({...action,receipt:id});
  }
  const [a,b]=view.leaderboard.filter(p=>p.kind==='human');
  if(!a||!b||a.value!==b.value||(view.nextRoomCode&&!question))return null;
  return <section className="panel extra-round">
    {question?<Question q={question} submit={submit} busy={!!waiting} offset={offset}/>:<>
      <h2 className="h">{invited?'친구가 연장전을 제안했어요':'한 문제 더 · 15초'}</h2>
      <p className="hint">둘 다 동의하면 시작해요. 답은 한 번만 고르고 15초 뒤 함께 공개해요. 전적과 랭크는 그대로예요.</p>
      <button ref={proposal} className={ready?'ghost':'cta'} aria-pressed={!!ready} disabled={!!waiting} onClick={()=>submit({t:'duel',action:'extra',enabled:!ready})}>
        {waiting?'처리 중…':ready?'친구 기다리는 중 · 취소':invited?'동의하고 15초 시작':'동의하고 친구에게 제안'}</button>
      {invited&&!ready&&<InviteJump target={proposal} label="연장전 제안"/>}
    </>}
    {error&&!question?.result&&!question?.choice&&<p role="status">{error}</p>}
  </section>;
}
