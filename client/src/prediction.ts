import type { CrowdView, PredictionChoice } from '../../shared/types';

export const choices = ['up', 'meet', 'down'] as const;
export const predictionText: Record<PredictionChoice, string> = {
  up: '기대보다 좋다', meet: '기대 수준이다', down: '기대보다 나쁘다'
};

export function crowdStats(crowd: CrowdView) {
  const total = crowd.up + crowd.meet + crowd.down;
  const right = crowd[crowd.verdict];
  return { total, right, percent: total ? Math.round(right / total * 100) : 0 };
}
