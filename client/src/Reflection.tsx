import type {ClientMsg,RoomView} from '../../shared/types';

export function Reflection({view,send}:{view:RoomView;send?:(m:ClientMsg)=>void}){
  const {round}=view;
  if(!view.portfolio||view.operated||view.ranked||!['season','quick'].includes(view.pace??''))return null;
  const q=view.reflections?.find(r=>r.round===round);
  if(!send){
    const answered=view.reflections?.filter(r=>r.pick!==undefined&&r.correctIndex!==undefined&&
      (r.round===round||view.status==='finished'));
    if(!answered?.length)return null;
    return <section className="panel reflection reviewed"><h2 className="h">발표 전엔 몰랐던 것</h2>
      {answered.map(r=><p key={r.round}><b>{r.round}라운드 · {r.pick===r.correctIndex?'잘 짚었어요':'다시 살펴봐요'}</b><br/>
        {r.pick!==r.correctIndex&&<>내 선택 ‘{r.options[r.pick!]}’은 기사에 있었어요. </>}
        ‘{r.options[r.correctIndex!]}’는 발표 전엔 알 수 없었어요.</p>)}</section>;
  }
  if(q?.skipped||view.phase!=='trade')return null;
  const traded=view.portfolio.fillLog.some(f=>f.round===round);
  const choose=(pick:'open'|'skip'|0|1)=>send({t:'reflect',round,pick});
  if(!q)return <button className="ghost reflect-open" onClick={()=>choose('open')}>
    {traded?'내 판단에 반대해 보기':'관망하며 한 문제 풀기'} · 선택</button>;
  return <section className="panel reflection">
    {q.pick===undefined?<><h3>아직 확인할 수 없는 정보는?</h3>
      <p>확인된 사실 · {view.news.at(-1)?.cards[0]?.card.facts}</p>
      <small>이번 뉴스 기준이에요. 잔고와 승패에는 영향이 없어요.</small>
      {q.options.map((label,i)=><button className="ghost" key={label} onClick={()=>choose(i===0?0:1)}>{label}</button>)}
      <button className="link" onClick={()=>choose('skip')}>건너뛰기</button></>
      :<p role="status">선택한 답 · {q.options[q.pick]}<br/>마감 후에 함께 확인해요.</p>}
  </section>;
}
