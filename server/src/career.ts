import {sectorWeights,weightText,type Task} from '../../shared/career';
import {stageById} from './content';
import type {GameRoom,Player} from './room';

const won=(n:number)=>n.toLocaleString('ko-KR')+'원';

/** 종료한 본인 방에서만 만듭니다. 해설은 확인 문제를 통과한 뒤에만 응답합니다. */
export function careerTask(room:GameRoom,p:Player):(Task & {explanation:string})|undefined{
  const stage=room.s.career;
  if(!stage||room.s.status!=='finished'||!p.accountId)return;
  if(stage===1){
    const first=p.fills.find(f=>f.side==='buy');
    return {stage,eligible:!!first,
      evidence:first?`첫 매수 ${first.qty}주 × ${won(first.price)} · 수수료 ${won(first.fee)}`:'매수 체결 없음',
      question:'첫 매수로 빠져나간 돈은 어떻게 계산하나요?',answers:['체결 대금 + 매수 수수료','체결 대금만'],
      explanation:first?`첫 매수로 현금이 ${won(first.gross+first.fee)} 줄었어요. 체결 대금에 수수료도 더해요.`:''};
  }
  const picks=Object.entries(p.predictions??{}).filter(([,r])=>r.correct!==null);
  const missed=picks.find(([,r])=>!r.correct);
  const round=stage===3?1:Number((missed??picks[0])?.[0]??1);
  const planned=room.s.plan.rounds[round-1].stages[0];
  const card=stageById.get(planned.stageId)!;
  const result=card.outcomes.find(o=>o.id===planned.outcomeId)!;
  const reason=result.impacts.find(i=>i.code===card.targets[0])!.reason;
  if(stage===2)return {stage,eligible:picks.length>=2,
    evidence:`예측 ${picks.length}회 · 정답 ${picks.filter(([,x])=>x.correct).length}회`,
    question:'긍정적인 소식에도 주가가 내릴 수 있는 이유는?',
    answers:['호재가 나오면 무조건 하락해서','시장 기대가 실제보다 높아서'],
    explanation:`${round}라운드도 기대와 비교해 보세요. ${card.expectation} 실제 발표는 ‘${result.actual}’였어요.`};
  if(stage===3)return {stage,eligible:!!p.predictions?.[1],
    evidence:p.predictions?.[1]?`${card.expectation} 실제 발표는 ‘${result.actual}’였어요.`:'실적 예측 없음',
    question:'경쟁사의 운임 인상만으로 도르넴의 영업이익을 알 수 있을까요?',
    answers:['도르넴의 매출과 비용을 함께 봐야 해요','경쟁사가 운임을 올리면 이익도 반드시 늘어요'],
    explanation:reason};

  const weights=sectorWeights(room.stocks.map(({code})=>({
    code,qty:p.holdings[code]?.qty??0,price:room.markPrice(code)
  })),p.cash);
  const top=weights[0];
  const evidence=`마감 보유 업종 ${weights.length}개`;
  if(stage===4){
    if(!top)return {stage,eligible:false,evidence,question:'',answers:[],explanation:''};
    const other=top.assetBp!==top.stockBp?top.assetBp:(top.stockBp>5000?2500:7500);
    return {stage,eligible:weights.length>=2,
      evidence:evidence+' · '+weights.map(w=>w.name+' '+won(w.value)).join(' · '),
      question:`현금을 제외한 보유 주식에서 ${top.name} 비중은 얼마였나요?`,
      answers:[weightText(other),weightText(top.stockBp)],
      explanation:`${top.name} 평가금액 ${won(top.value)}을 보유 주식 합계 ${won(weights.reduce((sum,w)=>sum+w.value,0))}로 나누면 ${weightText(top.stockBp)}예요. 현금까지 포함한 전체 자산에서는 ${weightText(top.assetBp)}예요.`};
  }
  return {stage,eligible:picks.length===3&&weights.length>=2,
    evidence:`예측 ${picks.length}/3회 · ${evidence} · ${round}라운드 ${card.headline}`,
    question:`${round}라운드에서 발표 뒤에야 알 수 있었던 결과는 무엇인가요?`,
    answers:[result.actual,card.clue],
    explanation:`${missed?'예측이 빗나간':'예측을 맞힌'} ${round}라운드의 단서와 결과를 비교해 보세요. ${card.clue} 실제 발표는 ‘${result.actual}’였어요. ${reason}`};
}
export const quizAnswers=[0,1,0,1,0];
export const scenario=(stage:number)=>stage===1?{settings:{tutorial:true as const}}:
  {settings:{rounds:3,trade:45,stocks:10},forcedArcs:stage===3?['earnings']:undefined};
