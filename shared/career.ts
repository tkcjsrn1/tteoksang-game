export const stages=[
  {name:'신입 투자자',goal:'한 번 매수한 뒤 결제 비용을 확인하세요.',lesson:'orders'},
  {name:'개인 투자자',goal:'두 라운드 이상 결과를 예측하고 기대와 실제를 비교하세요.',lesson:'news'},
  {name:'애널리스트',goal:'첫 실적 뉴스의 결과를 예측하고 발표 내용을 확인하세요.',lesson:'earnings'},
  {name:'펀드매니저',goal:'마지막에 두 업종 이상을 보유하고 각각의 비중을 확인하세요.',lesson:'risk'},
  {name:'전설의 투자자',goal:'세 번 예측하고 두 업종 이상을 보유한 채 마감하세요.',lesson:'risk'}
] as const;
export interface CareerState {completed:number; active?:string; latest?:string}
export interface Task {stage:number; eligible:boolean; evidence:string; question:string; answers:string[]}
