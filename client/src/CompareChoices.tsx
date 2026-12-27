import type {Friend} from '../../shared/friends';
import type {ClientMsg,FinalReport,RoomView} from '../../shared/types';
import {Portrait} from './Portrait';
import {FriendLabel} from './FriendsPanel';
import {predictionText} from './prediction';

function Answer({pick}:{pick?:FinalReport['predictions'][number]}){
  if(!pick)return <span>예측 없음</span>;
  return <span>{predictionText[pick.choice]}<br/>
    {pick.confidence!=null&&<>확신 {pick.confidence}% · </>}{pick.correct?'적중':'빗나감'}</span>;
}

export function CompareChoices({view,peer,send}:{view:RoomView;peer:Friend;send:(m:ClientMsg)=>void}){
  const {sharing,requested,other}=view.duel??{};
  const people=view.leaderboard.filter(r=>r.kind==='human');
  const me=people.find(p=>p.playerId===view.you.id), rival=people.find(p=>p.playerId===peer.playerId);
  const outcome=me&&rival&&me.value!==rival.value?(me.value>rival.value?'나':'친구')+' 승리':'무승부';
  return <section className="panel compare-choices">
    <h2 className="h">둘의 예측 비교</h2>
    <p className="hint">둘 다 동의하면 이번 판의 예측과 확신도를 서로 보여 줘요. 언제든 끌 수 있어요.</p>
    <button className="ghost" aria-pressed={!!sharing}
      onClick={()=>send({t:'duel',action:'share',enabled:!sharing})}>
      {sharing?'내 예측 공유 끄기':requested?'친구와 함께 공개하기':'이번 판 예측 공유하기'}</button>
    {sharing&&!other&&<p role="status">친구가 동의하면 동시에 공개돼요.</p>}
    {other&&<p>맞힌 예측 · 나 {view.report?.predictions.filter(p=>p.correct).length}개, 친구 {other.filter(p=>p.correct).length}개<br/>평가액으로 겨룬 결과 · {outcome}</p>}
    {other&&<div className="choices-grid">
      <div><b className="friend-label">{peer.ownCharacter&&<Portrait name={peer.ownCharacter}/>}나</b><FriendLabel friend={peer}/></div>
      {view.news.map(({round,cards})=>{
        const a=view.report?.predictions.find(p=>p.round===round),b=other.find(p=>p.round===round);
        return <div key={round} className="choices-row">
          <b>{round}R · {cards[0]?.card.headline}</b>
          <Answer pick={a}/><Answer pick={b}/>
          {a&&b&&a.choice!==b.choice&&a.confidence!=null&&a.confidence===b.confidence&&
            <small>둘 다 {a.confidence}% 확신했는데 선택은 달랐어요.</small>}
        </div>;
      })}
    </div>}
  </section>;
}
