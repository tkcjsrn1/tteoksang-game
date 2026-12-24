import {stockOf} from '../../shared/rules';
import type {Task} from '../../shared/career';
import type {GameRoom,Player} from './room';

export function careerTask(room:GameRoom,p:Player):Task|undefined{
  const stage=room.s.career;
  if(!stage||room.s.status!=='finished'||!p.accountId)return;
  const orders=p.fills.filter(f=>f.side==='buy');
  const picks=Object.values(p.predictions??{}).filter(r=>r.correct!==null);
  const groups=new Set(room.stocks.filter(s=>p.holdings[s.code]?.qty).map(s=>stockOf(s.code).group));
  const first=orders[0], fee=first?.fee??0;
  const facts=[
    {eligible:!!first,evidence:first?'첫 매수 '+first.qty+'주 × '+first.price.toLocaleString('ko-KR')+'원 · 수수료 '+fee.toLocaleString('ko-KR')+'원':'매수 체결 없음',
      question:'첫 매수로 빠져나간 돈은 어떻게 계산하나요?',answers:['체결 대금 + 매수 수수료','체결 대금만']},
    {eligible:picks.length>=2,evidence:'예측 '+picks.length+'회 · 정답 '+picks.filter(x=>x.correct).length+'회',
      question:'긍정적인 소식에도 주가가 내릴 수 있는 이유는?',answers:['호재가 나오면 무조건 하락해서','시장 기대가 실제보다 높아서']},
    {eligible:!!p.predictions?.[1],evidence:p.predictions?.[1]?'실적 예측 제출 · '+(p.predictions[1].correct?'정답':'오답'):'실적 예측 없음',
      question:'매출이 늘어도 영업이익이 줄어들 수 있나요?',answers:['비용이 더 많이 늘면 가능해요','매출이 늘면 영업이익도 늘어요']},
    {eligible:groups.size>=2,evidence:'마감 보유 업종 '+groups.size+'개',
      question:'두 업종에 99%와 1%씩 투자했다면?',answers:['위험이 똑같이 나뉘어요','한 업종의 영향이 여전히 커요']},
    {eligible:picks.length===3&&groups.size>=2,evidence:'예측 '+picks.length+'/3회 · 마감 보유 업종 '+groups.size+'개',
      question:'예측이 맞아도 손실이 날 수 있는 이유는?',answers:['매수 가격과 거래 비용도 영향을 줘요','정답이면 수익도 보장돼요']}
  ];
  return {stage,...facts[stage-1]};
}
export const quizAnswers=[0,1,0,1,0];
export const scenario=(stage:number)=>stage===1?{settings:{tutorial:true as const}}:
  {settings:{rounds:3,trade:45,stocks:10},forcedArcs:stage===3?['earnings']:undefined};
