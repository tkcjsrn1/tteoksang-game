import {sectorWeights,weightText,type Task} from '../../shared/career';
import type {RoundResult} from '../../shared/types';
import {stageById} from './content';
import {outcomeOf} from './plan';
import type {GameRoom,Player} from './room';

const won=(n:number)=>n.toLocaleString('ko-KR')+'원';

const signed=(amount:number)=>(amount>0?'+':'')+won(amount);

/** 정산 내역을 그대로 사용합니다. 체결가에 포함된 슬리피지를 다시 차감하지 않습니다. */
export function careerDriver({contributions,fees,delta}:Pick<RoundResult,'contributions'|'fees'|'delta'>){
  if(!delta)return;
  const items=[...contributions.map(({name,won})=>({name,won})),{name:'수수료·세금',won:-fees}];
  const direction=Math.sign(delta);
  const [first,second]=items.sort((a,b)=>direction*(b.won-a.won));
  if(!second||first.won===second.won||Math.sign(first.won)!==direction)return;
  const answers=items.map(i=>i.name).sort();
  const rest=delta-first.won;
  return {
    question:`이 라운드 내 평가액을 가장 크게 ${delta>0?'늘린':'줄인'} 항목은 무엇인가요?`,
    answers,correctIndex:answers.indexOf(first.name),
    explanation:`${first.name} ${signed(first.won)}, 나머지 항목 합계 ${signed(rest)}입니다. 이번 라운드 손익은 ${signed(delta)}입니다. 예측은 발표 내용으로 채점하고, 손익은 실제 보유와 거래 비용으로 계산해요.`
  };
}

/** 종료한 본인 방에서만 만듭니다. 해설은 확인 문제를 통과한 뒤에만 응답합니다. */
export function careerTask(room:GameRoom,p:Player):(Task & {explanation:string;correctIndex:number})|undefined{
  const stage=room.s.career;
  if(!stage||room.s.status!=='finished'||!p.accountId)return;
  if(stage===1){
    const first=p.fills.find(f=>f.side==='buy');
    return {stage,eligible:!!first,correctIndex:0,
      evidence:first?`첫 매수 ${first.qty}주 × ${won(first.price)} · 수수료 ${won(first.fee)}`:'매수 체결 없음',
      question:'첫 매수로 빠져나간 돈은 어떻게 계산하나요?',answers:['체결 대금 + 매수 수수료','체결 대금만'],
      explanation:first?`첫 매수로 현금이 ${won(first.gross+first.fee)} 줄었어요. 체결 대금에 수수료도 더해요.`:''};
  }
  const picks=Object.entries(p.predictions??{}).filter(([,r])=>r.correct!==null);
  const missed=picks.find(([,r])=>!r.correct);
  const round=stage===3?1:Number((missed??picks[0])?.[0]??1);
  const planned=room.s.plan.rounds[round-1].stages[0];
  const card=stageById.get(planned.stageId)!;
  const result=outcomeOf(planned);
  const reason=result.impacts.find(i=>i.code===card.targets[0])!.reason;
  if(stage===2)return {stage,eligible:picks.length>=2,correctIndex:1,
    evidence:`예측 ${picks.length}회 · 정답 ${picks.filter(([,x])=>x.correct).length}회`,
    question:'긍정적인 소식에도 주가가 내릴 수 있는 이유는?',
    answers:['호재가 나오면 무조건 하락해서','시장 기대가 실제보다 높아서'],
    explanation:`${round}라운드도 기대와 비교해 보세요. ${card.expectation} 실제 발표 내용은 ‘${result.actual}’입니다.`};
  if(stage===3)return {stage,eligible:!!p.predictions?.[1],correctIndex:0,
    evidence:p.predictions?.[1]?`${card.expectation} 실제 발표 내용은 ‘${result.actual}’입니다.`:'실적 예측 없음',
    question:'경쟁사의 운임 인상만으로 도르넴의 영업이익을 알 수 있을까요?',
    answers:['도르넴의 매출과 비용을 함께 봐야 해요','경쟁사가 운임을 올리면 이익도 반드시 늘어요'],
    explanation:reason};

  const weights=sectorWeights(room.stocks.map(({code})=>({
    code,qty:p.holdings[code]?.qty??0,price:room.markPrice(code)
  })),p.cash);
  const top=weights[0];
  const evidence=`마감 보유 업종 ${weights.length}개`;
  if(stage===4){
    if(!top)return {stage,eligible:false,correctIndex:1,evidence,question:'',answers:[],explanation:''};
    const other=top.assetBp!==top.stockBp?top.assetBp:(top.stockBp>5000?2500:7500);
    return {stage,eligible:weights.length>=2,correctIndex:1,
      evidence:evidence+' · '+weights.map(w=>w.name+' '+won(w.value)).join(' · '),
      question:`현금을 제외한 보유 주식에서 ${top.name} 비중은 얼마였나요?`,
      answers:[weightText(other),weightText(top.stockBp)],
      explanation:`${top.name} 평가금액 ${won(top.value)}을 보유 주식 합계 ${won(weights.reduce((sum,w)=>sum+w.value,0))}으로 나누면 ${weightText(top.stockBp)}예요. 현금까지 포함한 전체 자산에서는 ${weightText(top.assetBp)}예요.`};
  }
  const eligible=picks.length===3&&weights.length>=2;
  const record=p.results.find(r=>r.round===round);
  const driver=record&&careerDriver(record);
  const summary=`예측 ${picks.length}/3회 · ${evidence} · ${round}라운드 ${card.headline}`;
  if(eligible&&record&&driver)return {stage,eligible,...driver,
    evidence:`${summary} · 예측 ${missed?'오답':'적중'} · 실제 발표 ‘${result.actual}’ · 이번 라운드 손익 ${signed(record.delta)}`,
    explanation:`${driver.explanation} 당시 단서 · ${card.clue} ${reason}`};
  // 관망했거나 최대 기여가 동률이면 발표 사실을 구분하는 문제를 냅니다.
  return {stage,eligible,correctIndex:0,evidence:summary,
    question:`${round}라운드에서 발표 뒤에야 알 수 있었던 결과는 무엇인가요?`,
    answers:[result.actual,card.clue],
    explanation:`${missed?'예측이 빗나간':'예측을 맞힌'} ${round}라운드의 단서와 결과를 비교해 보세요. ${card.clue} 실제 발표 내용은 ‘${result.actual}’입니다. ${reason}`};
}
export const scenario=(stage:number)=>stage===1?{settings:{tutorial:true as const}}:
  {settings:{rounds:3,trade:45,stocks:10},forcedArcs:stage===3?['earnings']:undefined};
