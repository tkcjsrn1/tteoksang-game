import {useEffect,useRef} from 'react';
import type {RoomView,ClientMsg,ExtraQuestion} from '../../shared/types';
import {useSecondsLeft} from './net';
import {choices,predictionText} from './prediction';

type Send=(m:ClientMsg)=>void;

function Question({q,send,offset}:{q:ExtraQuestion;send:Send;offset:number}){
  const left=useSecondsLeft(q.endsAt,offset);
  const header=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{if(!q.result)header.current?.scrollIntoView({block:'start'});},[q.endsAt]);
  const {result,choice}=q;
  const won=result&&choice===result.verdict;
  const lost=result&&result.other===result.verdict;
  return <>
    <h2 className="h" ref={header}>한 문제 더 · {result?'결과':Math.ceil(left)+'초'}</h2>
    <b>{q.headline}</b>
    {result?<div role="status">
      <strong>{won===lost?'이번 문제도 무승부':won?'이번 문제는 내가 승리':'이번 문제는 친구가 승리'}</strong>
      <p>나 · {choice?predictionText[choice]:'미응답'}</p>
      <p>친구 · {result.other?predictionText[result.other]:'미응답'}</p>
      <p>실제 · {result.actual} ({predictionText[result.verdict]})</p>
      <small>본 경기 무승부와 전적은 그대로예요.</small>
    </div>:choice?<p role="status">내 답 · {predictionText[choice]}<br/>시간이 끝나면 함께 공개돼요.</p>:
      <div className="extra-picks">{choices.map(c=><button className="ghost" key={c} disabled={left<=0}
        onClick={()=>send({t:'duel',action:'answer',choice:c})}>{predictionText[c]}</button>)}</div>}
    <p>기대 · {q.expectation}</p>
    <p>사실 · {q.facts}</p>
    <p>단서 · {q.clue}</p>
  </>;
}

export function ExtraRound({view,send,offset}:{view:RoomView;send:Send;offset:number}){
  const {question,ready,invited}=view.duel??{};
  const [a,b]=view.leaderboard.filter(p=>p.kind==='human');
  if(!a||!b||a.value!==b.value||(view.nextRoomCode&&!question))return null;
  return <section className="panel extra-round">
    {question?<Question q={question} send={send} offset={offset}/>:<>
      <h2 className="h">무승부 · 한 문제 더</h2>
      <p className="hint">둘 다 동의하면 바로 시작해요. 15초 뒤 이 문제의 두 답만 공개해요. 답은 한 번만 고르고, 전적과 랭크는 그대로예요.</p>
      <button className="ghost" aria-pressed={!!ready} onClick={()=>send({t:'duel',action:'extra',enabled:!ready})}>
        {ready?'친구 기다리는 중 · 취소':invited?'동의하고 15초 시작':'동의하고 친구에게 제안'}</button>
    </>}
  </section>;
}
