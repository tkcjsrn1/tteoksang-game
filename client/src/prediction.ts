import type { FinalReport, CrowdView, PredictionChoice } from '../../shared/types';

export const choices = ['up', 'meet', 'down'] as const;
export const predictionText: Record<PredictionChoice, string> = {
  up: '기대보다 좋다', meet: '기대 수준이다', down: '기대보다 나쁘다'
};

export function crowdStats(crowd: CrowdView) {
  const total = crowd.up + crowd.meet + crowd.down;
  const right = crowd[crowd.verdict];
  return { total, right, percent: total ? Math.round(right / total * 100) : 0 };
}

/** 서로 공개한 판에서 같은 문제에 둘 다 답한 경우만 비교한다. */
export function comparePredictions(mine:FinalReport['predictions'],other:FinalReport['predictions']){
  const shared=mine.flatMap(a=>{
    const b=other.find(p=>p.round===a.round);
    return b?[{a,b}]:[];
  });
  const a=shared.filter(pair=>pair.a.correct).length;
  const b=shared.filter(pair=>pair.b.correct).length;
  const split=shared.find(pair=>pair.a.correct!==pair.b.correct)??shared.find(pair=>pair.a.choice!==pair.b.choice);
  const total=shared.length;
  return {total,a,b,split,winner:!total?null:a===b?'무승부':a>b?'나 승리':'친구 승리'};
}
