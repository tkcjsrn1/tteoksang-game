import {useLayoutEffect,useRef} from 'react';
import type {ClientMsg,RoomView} from '../../shared/types';

const labels={up:'초과',meet:'수준',down:'미달',none:'선택 전'};

export function Reflection({view,send,onAsk}:{view:RoomView;send?:(m:ClientMsg)=>void;onAsk?:()=>void}){
  const {round}=view;
  const q=view.reflections?.find(r=>r.round===round);
  const panel=useRef<HTMLElement>(null);
  const open=!!send&&view.phase==='trade'&&!!q&&!q.skipped&&q.pick===undefined;
  useLayoutEffect(()=>{
    if(!open||!panel.current)return;
    // 펼칠 때만 정렬한다. 이후 시세 갱신이나 사용자의 스크롤에는 개입하지 않는다.
    const bar=panel.current.closest('.game')?.querySelector('.topbar');
    if(!bar)return;
    const gap=panel.current.getBoundingClientRect().top-bar.getBoundingClientRect().bottom;
    if(gap<0)window.scrollBy({top:Math.floor(gap)-6,behavior:'instant'});
  },[open,round]);
  if(!view.portfolio||view.operated||view.ranked||!['season','quick'].includes(view.pace??''))return null;
  if(!send){
    const answered=view.reflections?.filter(r=>r.pick!==undefined&&r.correctIndex!==undefined&&
      (r.round===round||view.status==='finished'));
    if(!answered?.length)return null;
    return <section className="panel reflection reviewed"><h2 className="h">내 판단 다시 보기</h2>
      {answered.map(r=><p key={r.round}><b>{r.round}라운드 · {r.prompt?'반론 연습':'정보 구분 연습'} {r.pick===r.correctIndex?'정답':'오답'}</b><br/>
        {r.prompt&&<>문제를 열었을 때 · {r.prompt}<br/></>}
        내 선택 · {r.options[r.pick!]}<br/>
        {r.pick!==r.correctIndex&&<>{r.prompt?'다시 볼 가정':'발표 전 미확인 정보'} · {r.options[r.correctIndex!]}<br/></>}
        {r.reason??'발표 전에 알 수 있었던 정보와 발표된 내용을 구분해 보세요.'}</p>)}</section>;
  }
  if(q?.skipped||view.phase!=='trade')return null;
  const traded=view.portfolio.fillLog.some(f=>f.round===round);
  const choose=(pick:'open'|'skip'|0|1)=>send({t:'reflect',round,pick});
  if(!q)return <button className="ghost reflect-open" onClick={()=>{onAsk?.();choose('open')}}>
    {traded?'내 판단에 반대해 보기':'관망하며 한 문제 풀기'} · 선택</button>;
  const current=view.prediction?.choice??'none';
  return <section ref={panel} className="panel reflection">
    {q.basis&&q.basis!==current&&<p className="basis-change" role="status">
      문제를 열 때 · {labels[q.basis]}　현재 · {labels[current]}
    </p>}
    {q.pick===undefined?<><h3>{q.prompt??'아직 확인할 수 없는 정보는?'}</h3>
      <p>{q.prompt?'시장 기대 · '+view.news.at(-1)?.cards[0]?.card.expectation:'확인된 사실 · '+view.news.at(-1)?.cards[0]?.card.facts}</p>
      <small>{q.prompt?'두 보기 모두 가정이에요. ':''}잔고와 승패에는 영향이 없어요.</small>
      {q.options.map((label,i)=><button className="ghost" key={label} onClick={()=>choose(i===0?0:1)}>{label}</button>)}
      <button className="link" onClick={()=>choose('skip')}>건너뛰기</button></>
      :<p role="status">선택한 답 · {q.options[q.pick]}<br/>마감 후에 함께 확인해요.</p>}
  </section>;
}
