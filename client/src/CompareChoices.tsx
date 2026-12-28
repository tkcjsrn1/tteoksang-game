import type {Friend} from '../../shared/friends';
import type {ClientMsg,FinalReport,RoomView} from '../../shared/types';
import {Portrait} from './Portrait';
import {FriendLabel} from './FriendsPanel';
import {comparePredictions,predictionText} from './prediction';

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
  const score=other&&comparePredictions(view.report?.predictions??[],other);
  const split=score?.split;
  const article=split&&view.news.find(n=>n.round===split.a.round)?.cards[0];
  return <section className="panel compare-choices" tabIndex={-1} aria-label="둘의 예측 비교">
    <h2 className="h">둘의 예측 비교</h2>
    <p className="hint">둘 다 동의하면 이번 판의 예측과 확신도를 서로 보여 줘요. 언제든 끌 수 있어요.</p>
    <button className="ghost" aria-pressed={!!sharing}
      onClick={()=>send({t:'duel',action:'share',enabled:!sharing})}>
      {sharing?'내 예측 공유 끄기':requested?'친구와 함께 공개하기':'이번 판 예측 공유하기'}</button>
    {sharing&&!other&&<p role="status">친구가 동의하면 동시에 공개돼요.</p>}
    {score&&<div className="duel-score" role="status">
      {score.total?<><b>예측 승부 · {score.winner}</b>
        <p>둘 다 답한 {score.total}문제</p>
        <div className="duel-pair"><span>나 {score.a}개 ({Math.round(score.a*100/score.total)}%)</span>
          <span>친구 {score.b}개 ({Math.round(score.b*100/score.total)}%)</span></div></>
        :<b>함께 예측한 라운드가 없어요.</b>}
      <p>평가액 승부 · {outcome}</p>
      {split&&article?.result&&<div className="split-answer">
        <b>판단이 갈린 {split.a.round}라운드</b>
        <p>{article.card.headline}</p>
        <div className="duel-pair"><span>나<br/>{predictionText[split.a.choice]}</span>
          <span>친구<br/>{predictionText[split.b.choice]}</span></div>
        <p>실제 · {article.result.actual}<br/>{predictionText[article.result.verdict]}</p>
      </div>}
      <small>예측 승부는 이번 판에서만 비교해요. 전적은 그대로예요.</small>
    </div>}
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
