import type {PredictionChoice} from '../../shared/types';
import type {Stage} from './content';

// 단일 발표로 끝나는 번개전과 추가 문제 전용. 일반전의 후속 기사 분기는 유지한다.
const matches:Record<string,string>={
  'heat-1':'폭염이 일주일 더 지속',
  'semo-1-v2':'수율 70%',
  'avo-1':'가벼운 주의로 검사 종료',
  'pino-1':'전체 예약률 70%',
  'tar-1':'올해 두 곳에서 발주',
  'rate-1':'금리 0.25%p 인상',
  'earn-1':'영업이익 120억 원',
  'pat-1':'법원 결정 연기',
  'rc-1':'차량 100대 리콜',
  'ta-1':'영업이익 20억 원으로 흑자 전환',
  'chip-1-v2':'다음 달 생산량 10만 개',
  'game-1':'출시 일주일 뒤 이용자 50만 명',
  'game2-1-v2':'첫 달 매출 200억 원',
};

// 이진 사건은 기사에서 추론할 수 있는 서로 다른 가정을 함께 제시한다.
// 결말 문장이나 선택된 분기, 추첨 순서에서 보기를 만들지 않는다.
const scenarios:Record<string,Partial<Record<PredictionChoice,string>>>={
  'nu-1':{meet:'모두 통과',down:'일부 미달'},
  'rumor-1':{up:'인수 논의',down:'인수설 부인'},
  'raw-1':{up:'원가 방어',meet:'원가 급등'},
  'fx-1':{up:'환율 방어',meet:'비용 급등'},
  'oh-1':{up:'매물 감소',meet:'예상만큼 매도'},
  'px-1':{meet:'지분 매입 경쟁',down:'매입 없이 표 대결'},
  'cr-1':{up:'등급 유지',meet:'한 단계 하락'},
  'co-1':{meet:'전액 확정',down:'금액 축소'},
  'th-1':{up:'사업 진전',down:'사업 부인'},
  'sp-1-v2':{meet:'기한 내 발사',down:'일정 지연'},
  'fa-1':{meet:'연간 계약',down:'기간 단축'},
  'ca-1-v2':{meet:'예산 편성',down:'편성 지연'},
  're-1-v2':{meet:'설비 가동',down:'수익성 부진'},
  'sp2-1-v2':{meet:'독점 공급',down:'공동 공급'},
  'fa2-1':{meet:'동시 입점',down:'단계 입점'},
  'ca2-1-v2':{meet:'반년 내 인증',down:'인증 지연'},
  're2-1-v2':{meet:'이익 두 배',down:'목표 미달'},
  'chip2-1':{meet:'단독 공급',down:'공급 분담'},
};

export function quickStage(stage:Stage):Stage{
  const actual=matches[stage.id];
  if(!actual||stage.outcomes.some(o=>o.verdict==='meet'))return stage;
  // 기존 두 갈래의 상대 비율을 유지하고 10%를 기대 부합에 배정한다.
  const total=stage.outcomes.reduce((n,o)=>n+o.weight,0);
  return {...stage,outcomes:[...stage.outcomes.map(o=>({...o,weight:9*o.weight})),{
    id:'quick-meet',verdict:'meet',weight:total,actual,label:'시장 기대와 일치',
    gap:'예상한 대로 발표됐어요.',impacts:[{code:stage.targets[0],bp:0,reason:'이미 예상한 결과라 사건 영향은 0이에요.'}]
  }]};
}

export function questionOptions(stage:Stage){
  const options=(['up','meet','down'] as const).filter(c=>stage.outcomes.some(o=>o.weight>0&&o.verdict===c));
  return {options,scenarios:scenarios[stage.id]};
}
