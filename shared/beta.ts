/** 공개 베타 통계에는 이 목록의 값만 전송한다. */
export const metrics = {
  visit: '방문', back: '전날에도 방문', play: '첫 판 입장', predict: '예측 제출', fill: '첫 체결',
  finish: '최종 결과 열람', again: '재대전 이동', challenge: '챌린지 제출'
} as const;
export type Metric = keyof typeof metrics;
export const KEEP_DAYS = 30;

export const areas = {
  home:'홈·게임 방법', news:'뉴스·예측', order:'주문·잔고', chart:'차트·봉 수업',
  result:'결과·복기', daily:'오늘의 챌린지', career:'커리어', friend:'친구 대전',
  rank:'랭크 대전', login:'계정·로그인', connection:'입장·재연결'
} as const;
export const kinds = { bug:'오류 제보', idea:'개선 제안', good:'좋았어요' } as const;
export const reasons = {
  bug:{ stuck:'진행이 멈춰요', tap:'버튼이 안 눌려요', clipped:'화면이 잘려요', disconnect:'연결이 끊겨요',
    amount:'금액이 맞지 않아요', score:'정답이나 순위가 달라요', lost:'기록이 사라졌어요', slow:'반응이 느려요' },
  idea:{ simpler:'설명을 쉽게 해 주세요', steps:'누르는 단계를 줄여 주세요', bigger:'글자나 버튼을 키워 주세요',
    shorter:'플레이 시간을 줄여 주세요', longer:'읽을 시간을 늘려 주세요', variety:'다양한 사례를 보고 싶어요' },
  good:{ learn:'가격이 움직인 이유를 이해했어요', clear:'사용하기 쉬웠어요', fun:'친구와 또 하고 싶어요' }
} as const;
export const frequency = {once:'한 번', often:'여러 번', always:'매번'} as const;
export type Area = keyof typeof areas;
export type Kind = keyof typeof kinds;

export function feedbackItem(data:object):string|null {
  if(Object.keys(data).length!==4)return null;
  const d=data as Record<string,unknown>;
  if(typeof d.area!=='string'||!Object.hasOwn(areas,d.area)||
     typeof d.kind!=='string'||!Object.hasOwn(kinds,d.kind)||
     typeof d.reason!=='string'||!Object.hasOwn(reasons[d.kind as Kind],d.reason)||
     typeof d.frequency!=='string'||(d.kind==='bug'?!Object.hasOwn(frequency,d.frequency):d.frequency!=='na'))
    return null;
  return ['feedback',d.area,d.kind,d.reason,d.frequency].join('/');
}
