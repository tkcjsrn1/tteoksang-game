import type {Arc, Outcome, Stage} from './content';
import type {StockCode} from '../../shared/types';

// 판을 복원할 때 저장한 기사 ID를 그대로 쓰도록 발행한 호의 ID와 내용은 유지합니다.
type Issue = {
  id:string; code:StockCode; signal:1|-1; clueDir:1|-1;
  headline:string; facts:string; remaining:string; clue:string; concept:string;
  unit:string; values:[number,number,number]; reason:[string,string,string];
};
function edition(title:string, stories:[Issue,Issue]):Arc[]{
  return stories.map(({id,code,signal,clueDir,headline,facts,remaining,clue,concept,unit,values,reason})=>{
    const outcomes=values.map((n,i):Outcome=>{
      const verdict=(['down','meet','up'] as const)[i];
      const gap=['기대 미달','기대 수준','기대 초과'][i];
      return {id:verdict,verdict,weight:i===1?25:i-1===clueDir?55:20,
        actual:remaining+' '+n+unit,gap:gap+' · '+values[1]+unit+' 예상, 실제 '+n+unit,label:remaining+' '+gap,
        impacts:[{code,bp:(i-1)*600,reason:reason[i]}]};
    });
    const stage:Stage={id,step:1,targets:[code],signal:{[code]:signal},headline,facts,clue,clueDir,remaining,
      expectation:remaining+' '+values[1]+unit,concept,outcomes};
    return {id,title:'시즌 특집 · '+title,stages:[stage]};
  });
}
export const SEASON_NEWS=[
  edition('겨울 도시',[
    {id:'winter-lights',code:'G05',signal:1,clueDir:-1,
      headline:'피노벡 빛 축제, 예약 첫날 전석 마감',facts:'좌석 100석 중 협찬사 초대석은 무료입니다.',
      remaining:'유료 관객 수',clue:'협찬사가 35석을 요청했고 반환 기한은 내일이에요.',
      concept:'매진이어도 유료 좌석이 적으면 매출이 기대에 못 미칠 수 있어요.',
      unit:'명',values:[65,80,90],reason:['초대석을 모두 사용해 유료 매출이 줄었어요.','초대석 20석을 제외한 유료 판매량이 예상과 같아요.','초대석이 10석만 남고 나머지는 유료로 팔렸어요.']},
    {id:'winter-grid',code:'G01',signal:-1,clueDir:1,
      headline:'누바칸 발전 모듈, 한파에 설치 일정 비상',facts:'이번 달 설치 대상은 건물 12곳입니다.',
      remaining:'완료 건물 수',clue:'실내에서 조립한 모듈 10세트가 이미 출고 대기 중이에요.',
      concept:'납품 지연 소식이 가격에 반영된 뒤에는 실제 지연 규모가 중요해요.',
      unit:'곳',values:[5,7,10],reason:['진입로가 얼어 설치가 예상보다 더 늦었어요.','한파로 지연된 건물이 예상과 같은 5곳이에요.','미리 조립해 둔 덕분에 현장 작업이 빨라졌어요.']}
  ]),
  edition('새 공장의 첫 달',[
    {id:'factory-heat',code:'G02',signal:1,clueDir:1,
      headline:'세모륨, 새 열전지 라인에 검사 장비 도입',facts:'생산한 열전지 100개 중 검사를 통과한 수량만 납품합니다.',
      remaining:'출하 수량',clue:'예비 검사에서 20개 중 19개가 기준을 넘었어요.',
      concept:'설비 규모와 실제로 팔 수 있는 제품 수는 다를 수 있어요.',
      unit:'개',values:[70,85,95],reason:['본검사에서 균열이 발견됐어요.','예상한 수량만큼 출하했어요.','검사 장비로 불량을 일찍 잡아 출하량이 늘었어요.']},
    {id:'factory-water',code:'G06',signal:-1,clueDir:-1,
      headline:'타르멜 공장 용수 계약, 발주 축소 우려',facts:'산업단지 30개 공장의 재계약 시점이 다가옵니다.',
      remaining:'재계약 공장 수',clue:'공장 12곳이 자체 처리 설비를 공동으로 빌릴 계획이에요.',
      concept:'기존 고객이 떠나면 반복해서 들어오던 매출도 줄어들어요.',
      unit:'곳',values:[18,24,27],reason:['공동 설비 이용이 확정돼 계약이 크게 줄었어요.','예상한 여섯 곳만 계약을 끝냈어요.','공동 설비 부족으로 세 곳만 이탈했어요.']}
  ]),
  edition('폭염과 배송',[
    {id:'summer-cold',code:'G03',signal:1,clueDir:-1,
      headline:'도르넴 냉동 배송 주문 두 배로 급증',facts:'전기료를 뺀 뒤의 영업이익을 곧 발표합니다.',
      remaining:'영업이익',clue:'냉동기 가동 시간이 늘어 전기료 청구액이 작년의 세 배에 가까워요.',
      concept:'주문 증가와 비용 증가를 함께 봐야 영업이익을 판단할 수 있어요.',
      unit:'억 원',values:[7,10,13],reason:['추가 전기료 부담이 주문 증가 효과를 깎았어요.','추가 매출과 비용 차이가 예상과 같아요.','긴급 배송 할증료로 비용을 충당하고도 이익이 늘었어요.']},
    {id:'summer-warehouse',code:'G13',signal:1,clueDir:1,
      headline:'하일로 냉동창고에 임대 문의 쇄도',facts:'총 50칸 중 실제 계약한 수량을 집계합니다.',
      remaining:'임대 칸 수',clue:'계약금 납부를 위한 서류를 45칸 분량 요청했어요.',
      concept:'단순 문의보다 계약금을 내기 위한 준비가 계약 가능성을 더 잘 보여 줄 수 있어요.',
      unit:'칸',values:[30,38,45],reason:['고객들이 다른 창고에도 중복 문의했어요.','서류 중 일부만 계약으로 이어져 예상에 맞았어요.','서류를 요청한 물량이 모두 계약됐어요.']}
  ]),
  edition('도시 재정비',[
    {id:'city-turbine',code:'G07',signal:-1,clueDir:1,
      headline:'라벤토 옥상 터빈, 소음 민원으로 허가 지연',facts:'설치 후보 건물은 20곳입니다.',
      remaining:'허가 건물 수',clue:'방음 덮개를 씌운 현장 15곳이 예비 측정을 통과했어요.',
      concept:'악재가 남아 있어도 시장이 걱정한 것보다 피해가 작을 수 있어요.',
      unit:'곳',values:[6,10,15],reason:['본심사에서 야간 소음이 기준을 넘었어요.','절반만 허가돼 예상과 같아요.','덮개 효과를 인정받아 예상보다 많은 허가를 받았어요.']},
    {id:'city-grid',code:'G08',signal:-1,clueDir:-1,
      headline:'키오닉 전력망, 무료 이용 기간 연장 검토',facts:'관리사무소 100곳에서 전력 거래 프로그램을 시범 사용합니다.',
      remaining:'유료 전환 수',clue:'관리사무소 60곳이 예산 결정을 다음 분기로 미뤘어요.',
      concept:'가입자가 늘어도 유료 전환이 늦어지면 당장의 매출은 줄어들 수 있어요.',
      unit:'곳',values:[40,55,65],reason:['예산을 정한 곳만 유료로 바꿨어요.','유료 전환이 예상한 수준이에요.','할인 계약으로 예산 결정이 앞당겨졌어요.']}
  ])
];
