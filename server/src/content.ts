/* 시나리오 데이터. 서버 전용입니다. 클라이언트 번들에 들어가면 결말이 새므로 client에서 import하지 마세요.
   step = 공개 시점(사건 안에서 몇 번째 뉴스인지), requires = 직전 단계 결말이 이것일 때만 발생,
   signal = 헤드라인이 주는 인상(NPC 속보 추격형이 읽음), clueDir = 단서가 가리키는 방향(밸런스 검증용),
   weight = 결말 확률 가중치. verdict = 첫 대상 회사 기준 기대 대비 결과. 주가 영향과 별개입니다. */
import { SEASON_NEWS } from './season-news';
import type { PredictionChoice, StockCode } from '../../shared/types';

export interface Outcome {
  /** 이전 버전에서 시작해 저장된 방의 첫 대상 회사 영향값 */
  previousBp?: number;
  previousReason?: string;
  id: string; weight: number; verdict: PredictionChoice; actual: string; gap: string; label: string;
  impacts: { code: StockCode; bp: number; reason: string }[];
}
export interface Stage {
  id: string; step: number; requires?: string[]; headline: string; facts: string; expectation: string;
  remaining: string; clue: string; targets: StockCode[]; signal: Partial<Record<StockCode, 1 | -1>>;
  clueDir: 1 | -1; concept: string; outcomes: Outcome[];
}
export interface Arc { id: string; title: string; stages: Stage[] }
export interface ChoiceCard { id: string; title: string; body: string; concept: string; condition: string; options: { key: 'A' | 'B'; label: string; feedback: string }[] }

const originalArcs: Arc[] = [
  { id: 'nuvakan', title: '누바칸 납품 사건', stages: [
    { id: 'nu-1', step: 1, targets: ['G01'], signal: { G01: 1 }, clueDir: 1, concept: '실증 결과는 납품 기대를 먼저 움직입니다.',
      headline: '누바칸, 소형 발전 모듈 실증 마지막 구간 진입', facts: '시험장 3곳 중 2곳에서 목표 출력을 달성했습니다.', expectation: '시장은 3곳 모두 통과를 기대합니다.', remaining: '혹한 구간인 마지막 시험장의 결과', clue: '마지막 시험장의 예비 측정값이 목표의 96%까지 올라왔습니다.',
      outcomes: [
        { id: 'pass', weight: 65, verdict: 'meet', actual: '3곳 모두 목표 출력 달성', gap: '기대 충족, 납품 일정이 앞당겨질 가능성', label: '실증 전 구간 통과', previousReason: '납품 불확실성이 줄었지만, 통과 기대가 이미 주가에 반영돼 오름 폭은 제한', previousBp: 500, impacts: [{ code: 'G01', bp: 0, reason: '세 곳 모두 통과할 거라는 기대가 이미 주가에 반영돼 있었어요.' }] },
        { id: 'fail', weight: 35, verdict: 'down', actual: '마지막 시험장 출력 미달', gap: '기대한 3곳 통과에 1곳 부족', label: '마지막 시험장 미달', previousBp: -850, impacts: [{ code: 'G01', bp: -590, reason: '재시험으로 납품이 늦어질 우려' }] }
      ] },
    { id: 'nu-2a', step: 2, requires: ['pass'], targets: ['G01'], signal: { G01: 1 }, clueDir: -1, concept: '조사 일정이 길어지면 좋은 결과도 늦게 반영됩니다.',
      headline: '공공기관, 누바칸 납품 사전 조사 착수', facts: '실증 통과 후 품질 조사에 들어갔습니다.', expectation: '시장은 이번 분기 안에 승인될 것으로 봅니다.', remaining: '조사 기간과 추가 자료 요구 여부', clue: '조사 담당 부서가 “서류 보완 요청이 나갔다”고 확인했습니다.',
      outcomes: [
        { id: 'approved', weight: 35, verdict: 'meet', actual: '이번 분기 납품 승인', gap: '기대대로 일정 확정', label: '납품 승인 확정', previousBp: 600, impacts: [{ code: 'G01', bp: 0, reason: '매출 시점이 확정됨' }] },
        { id: 'delayed', weight: 65, verdict: 'down', actual: '서류 보완으로 승인 다음 분기로 연기', gap: '기대보다 한 분기 늦음', label: '승인 일정 지연', previousBp: -450, impacts: [{ code: 'G01', bp: -310, reason: '매출 인식이 한 분기 밀림' }] }
      ] },
    { id: 'nu-2b', step: 2, requires: ['fail'], targets: ['G01'], signal: { G01: -1 }, clueDir: 1, concept: '악재의 크기를 확인하면 공포가 줄어들 수 있습니다.',
      headline: '누바칸, 마지막 시험장 재시험 일정 공시', facts: '방열 부품을 교체하고 재시험합니다.', expectation: '시장은 재시험 결과가 통과선에 겨우 걸칠 것으로 봅니다.', remaining: '교체한 부품의 성능', clue: '부품 협력사가 교체 모듈의 사내 시험 합격 보고서를 냈습니다.',
      outcomes: [
        { id: 'retest-ok', weight: 65, verdict: 'up', actual: '재시험에서 목표 출력 초과', gap: '간신히 통과할 거라는 예상보다 여유 있게 통과', label: '재시험 통과', impacts: [{ code: 'G01', bp: 800, reason: '걱정이 걷히며 낙폭을 되돌림' }] },
        { id: 'retest-fail', weight: 35, verdict: 'down', actual: '재시험 일부 항목 미달', gap: '기대와 달리 재시험에서도 목표 출력 미달', label: '재시험 일부 미달', impacts: [{ code: 'G01', bp: -650, reason: '부품 교체 비용까지 부담' }] }
      ] },
    { id: 'nu-3a', step: 3, requires: ['approved', 'retest-ok'], targets: ['G01', 'G03'], signal: { G01: 1 }, clueDir: -1, concept: '좋은 뉴스도 기대보다 작으면 주가는 내릴 수 있습니다. 이를 기대 대비 실망이라고 합니다.',
      headline: '누바칸, 공공 납품 계약 공시 예정', facts: '계약 체결 자체는 확정되었습니다. 규모만 남았습니다.', expectation: '시장 기대치는 1만 대입니다.', remaining: '실제 계약 수량', clue: '부품 협력사의 출하 계획은 6천~7천 대 수준으로 알려졌습니다.',
      outcomes: [
        { id: 'big', weight: 20, verdict: 'up', actual: '계약 1만 2천 대', gap: '기대보다 2천 대 많음', label: '기대를 넘은 계약 규모', impacts: [{ code: 'G01', bp: 1100, reason: '협력사의 출하 계획은 계약 전체 물량을 뜻하지 않아요. 실제 계약은 예상보다 20% 컸어요.' }, { code: 'G03', bp: 100, reason: '모듈 운송 물량 증가' }] },
        { id: 'meet', weight: 25, verdict: 'meet', actual: '계약 1만 대', gap: '기대와 같음', label: '기대에 부합한 계약', impacts: [{ code: 'G01', bp: 150, reason: '출하 계획과 확정 계약은 달라요. 1만 대가 확정되며 물량에 대한 불확실성이 줄었어요.' }] },
        { id: 'short', weight: 55, verdict: 'down', actual: '계약 6천 대', gap: '기대 1만 대보다 4천 대 적음', label: '기대에 못 미친 계약 규모', impacts: [{ code: 'G01', bp: -500, reason: '협력사 출하 계획이 암시한 대로 계약 물량은 시장 기대의 60%에 그쳤어요.' }] }
      ] },
    { id: 'nu-3b', step: 3, requires: ['delayed', 'retest-fail'], targets: ['G01'], signal: { G01: -1 }, clueDir: 1, concept: '기대가 낮아진 뒤에는 작은 계약도 호재가 될 수 있습니다.',
      headline: '누바칸, 축소 납품안 협의 중', facts: '납품이 늦어져 물량을 나눠 계약하는 안이 논의됩니다.', expectation: '시장 기대치는 3천 대까지 낮아졌습니다.', remaining: '1차 계약 수량', clue: '공공기관 예산안에 약 4천 대 몫이 잡혔다는 자료가 공개됐습니다.',
      outcomes: [
        { id: 'small-beat', weight: 65, verdict: 'up', actual: '1차 계약 4천 대', gap: '낮아진 기대보다 1천 대 많음', label: '낮아진 기대를 넘은 계약', impacts: [{ code: 'G01', bp: 700, reason: '기대치가 낮아서 작은 계약에도 안도' }] },
        { id: 'small-miss', weight: 35, verdict: 'down', actual: '1차 계약 2천 대', gap: '기대보다 1천 대 적음', label: '낮아진 기대마저 하회', impacts: [{ code: 'G01', bp: -800, reason: '수요 자체를 의심하기 시작' }] }
      ] }
  ] },
  { id: 'heatwave', title: '폭염과 전기요금 사건', stages: [
    { id: 'heat-1', step: 1, targets: ['G03', 'G01'], signal: { G03: 1 }, clueDir: 1, concept: '같은 날씨도 업종마다 다르게 작용합니다.',
      headline: '폭염 경보 9일째, 냉장 운송 주문 급증', facts: '도르넴의 이번 주 운송 주문이 12% 늘었습니다.', expectation: '시장은 폭염이 일주일 더 이어질 것으로 봅니다.', remaining: '폭염이 이어지는 기간', clue: '기상청 중기 예보에 고기압이 2주 더 머문다는 전망이 실렸습니다.',
      outcomes: [
        { id: 'long', weight: 70, verdict: 'up', actual: '폭염 2주 더 지속', gap: '기대보다 1주 이상 길어짐', label: '폭염 장기화', impacts: [{ code: 'G03', bp: 350, reason: '냉장 운송 수요 증가. 주문 급증 소식에 이미 일부 반영됨' }, { code: 'G01', bp: 250, reason: '정전 대비 소형 발전 수요 증가' }, { code: 'G05', bp: -200, reason: '야외 대기 행사 관객 감소' }] },
        { id: 'short', weight: 30, verdict: 'down', actual: '주말에 폭염 해제', gap: '기대보다도 빨리 끝남', label: '폭염 조기 해제', impacts: [{ code: 'G03', bp: -750, reason: '늘려 둔 운송 차량이 놀게 됨' }, { code: 'G01', bp: -150, reason: '비상 전력 수요 감소' }] }
      ] },
    { id: 'heat-2', step: 2, targets: ['G03', 'G01', 'G06'], signal: { G03: -1, G01: 1 }, clueDir: 1, concept: '같은 전기요금 인상이 어떤 기업에는 비용이고 어떤 기업에는 기회입니다.',
      headline: '정부, 여름철 전기요금 조정안 심의', facts: '전력 수요 최고치를 경신해 요금 조정이 안건에 올랐습니다.', expectation: '시장 기대치는 5% 인상입니다.', remaining: '실제 인상 폭', clue: '담당 장관이 “서민 부담을 가장 먼저 고려한다”고 말했습니다.',
      outcomes: [
        { id: 'hike8', weight: 30, verdict: 'down', actual: '전기요금 8% 인상', gap: '도르넴의 전기요금 인상 폭이 기대보다 3%p 커서 비용 부담 증가', label: '기대보다 큰 전기요금 인상', impacts: [{ code: 'G03', bp: -750, reason: '부담을 고려하겠다는 말과 달리 인상 폭이 5%를 넘어서 냉동 창고 비용이 더 늘었어요.' }, { code: 'G01', bp: 900, reason: '자가 발전 모듈 수요 증가' }, { code: 'G06', bp: -150, reason: '정수 설비 운영비 증가' }] },
        { id: 'hike3', weight: 70, verdict: 'up', actual: '전기요금 3% 인상', gap: '도르넴의 전기요금 인상 폭이 기대보다 2%p 작아 비용 부담 완화', label: '기대보다 작은 전기요금 인상', impacts: [{ code: 'G03', bp: 400, reason: '요금은 올랐지만 예상한 5%보다 적게 올라 도르넴의 비용 부담이 줄었어요.' }, { code: 'G01', bp: -350, reason: '자가 발전 수요 기대 축소' }, { code: 'G06', bp: 100, reason: '운영비 부담 완화' }] }
      ] },
    { id: 'heat-3a', step: 3, requires: ['hike8'], targets: ['G03'], signal: { G03: -1 }, clueDir: 1, concept: '원가 상승을 가격에 넘길 수 있는 힘을 가격 결정력이라고 합니다.',
      headline: '도르넴, 대형 유통사와 운임 재협상', facts: '전기요금 인상분을 운임에 반영하자고 제안했습니다.', expectation: '시장은 협상이 실패해 마진이 줄 것으로 봅니다.', remaining: '운임 인상 수용 여부', clue: '경쟁 운송사 2곳이 이미 할증료를 받기 시작했습니다.',
      outcomes: [
        { id: 'passed', weight: 65, verdict: 'up', actual: '운임 6% 인상 합의', gap: '기대보다 좋음', label: '전력비 운임 전가 성공', previousBp: 800, impacts: [{ code: 'G03', bp: 560, reason: '비용을 고객에게 전가함' }] },
        { id: 'blocked', weight: 35, verdict: 'meet', actual: '운임 동결', gap: '우려한 대로 마진 감소', label: '운임 인상 실패', previousBp: -500, impacts: [{ code: 'G03', bp: 0, reason: '경쟁사가 할증료를 받아도 도르넴의 협상은 별개예요. 운임이 동결돼 전력비를 떠안았어요.' }] }
      ] },
    { id: 'heat-3b', step: 3, requires: ['hike3'], targets: ['G01', 'G03'], signal: { G01: -1, G03: 1 }, clueDir: 1, concept: '주문 잔고는 뉴스보다 늦게 실적으로 나타납니다.',
      headline: '누바칸, 여름철 모듈 주문 잔고 공개 예정', facts: '인상 폭이 작아 수요 둔화 우려가 나옵니다.', expectation: '시장은 주문이 전년과 비슷하다고 봅니다.', remaining: '실제 주문 잔고', clue: '설치 업체 커뮤니티에 “모듈 납기가 6주까지 밀렸다”는 글이 이어집니다.',
      outcomes: [
        { id: 'backlog', weight: 65, verdict: 'up', actual: '주문 잔고 전년 대비 30% 증가', gap: '기대보다 많음', label: '주문 잔고 예상 상회', previousBp: 700, impacts: [{ code: 'G01', bp: 490, reason: '정전 대비 수요가 요금과 무관하게 강함' }, { code: 'G03', bp: 100, reason: '모듈 운송 수요 소폭 증가' }] },
        { id: 'flat', weight: 35, verdict: 'meet', actual: '주문 잔고 전년 수준', gap: '기대와 같음', label: '주문 잔고 정체', previousBp: -450, impacts: [{ code: 'G01', bp: 0, reason: '성장 기대가 약해짐' }] }
      ] }
  ] },
  { id: 'semorium', title: '세모륨 양산 사건', stages: [
    { id: 'semo-1', step: 1, targets: ['G02'], signal: { G02: 1 }, clueDir: -1, concept: '시험실 성능과 양산 수율은 다릅니다.',
      headline: '세모륨, 신형 열전지 시험 생산 시작', facts: '시험 라인 가동에 들어갔습니다.', expectation: '시장 기대 수율은 70%입니다.', remaining: '첫 생산분의 실제 수율', clue: '현장 관계자가 “첫 주에 코팅 불량이 잦았다”고 전했습니다.',
      outcomes: [
        { id: 'y78', weight: 30, verdict: 'up', actual: '수율 78%', gap: '기대보다 8%p 높음', label: '기대를 넘은 수율', impacts: [{ code: 'G02', bp: 1200, reason: '단위 원가가 예상보다 낮아짐' }] },
        { id: 'y58', weight: 70, verdict: 'down', actual: '수율 58%', gap: '기대보다 12%p 낮음', label: '기대에 못 미친 수율', impacts: [{ code: 'G02', bp: -700, reason: '양산 시점이 늦어질 수 있음' }] }
      ] },
    { id: 'semo-2a', step: 2, requires: ['y78'], targets: ['G02', 'G01'], signal: { G02: 1 }, clueDir: 1, concept: '고객 샘플 평가는 실제 수요를 확인하는 단계입니다.',
      headline: '세모륨, 대형 고객사 샘플 평가 돌입', facts: '좋은 수율 덕분에 샘플을 앞당겨 보냈습니다.', expectation: '시장은 평가 통과를 절반 정도로 봅니다.', remaining: '내열 평가 결과', clue: '고객사가 평가 인력을 늘리고 추가 샘플을 요청했습니다.',
      outcomes: [
        { id: 'sample-ok', weight: 70, verdict: 'up', actual: '샘플 평가 통과', gap: '기대보다 좋음', label: '고객사 평가 통과', impacts: [{ code: 'G02', bp: 600, reason: '첫 대형 매출 가능성. 좋은 수율 뒤라 기대가 이미 높았음' }, { code: 'G01', bp: -150, reason: '저장 장치 경쟁 부담' }] },
        { id: 'sample-no', weight: 30, verdict: 'down', actual: '내열 항목 재평가', gap: '기대보다 늦어짐', label: '고객사 재평가', impacts: [{ code: 'G02', bp: -800, reason: '높아진 기대만큼 실망도 큼' }] }
      ] },
    { id: 'semo-2b', step: 2, requires: ['y58'], targets: ['G02'], signal: { G02: -1 }, clueDir: 1, concept: '문제의 원인이 확인되면 불확실성이 줄어듭니다.',
      headline: '세모륨, 불량 원인 조사 결과 발표', facts: '코팅 공정을 조사했습니다.', expectation: '시장은 일부 부품만 교체하면 된다고 봅니다.', remaining: '불량의 원인', clue: '경쟁사 출신 엔지니어가 “건조 온도 문제로 보인다”고 분석했습니다.',
      outcomes: [
        { id: 'fixable', weight: 70, verdict: 'up', actual: '건조 온도 조정으로 해결 가능', gap: '걱정보다 작은 문제', label: '불량 원인 해결 가능', impacts: [{ code: 'G02', bp: 800, reason: '설계 결함 우려 해소' }] },
        { id: 'design', weight: 30, verdict: 'down', actual: '전극 설계 변경 필요', gap: '부품 교체를 넘어 설계 변경까지 필요', label: '설계 변경 필요', impacts: [{ code: 'G02', bp: -1000, reason: '양산이 1년 늦어질 수 있음' }] }
      ] },
    { id: 'semo-3', step: 3, targets: ['G02'], signal: { G02: 1 }, clueDir: -1, concept: '투자 규모가 크면 자금 조달 방식까지 봐야 합니다.',
      headline: '세모륨, 양산 공장 투자 계획 발표', facts: '이사회가 양산 공장 안건을 올렸습니다.', expectation: '시장은 새 주식을 발행하지 않고 투자할 것으로 봅니다.', remaining: '자금 조달 방식', clue: '주관사 선정 공고가 나와 신주 발행 가능성이 거론됩니다.',
      outcomes: [
        { id: 'cash', weight: 30, verdict: 'meet', actual: '보유 현금과 장기 대출로 투자', gap: '기대대로 주식 수 유지', label: '자체 자금 투자', previousBp: 700, impacts: [{ code: 'G02', bp: 0, reason: '기존 주주 지분이 유지됨' }] },
        { id: 'dilution', weight: 70, verdict: 'down', actual: '대규모 신주 발행', gap: '기대와 달리 주식 수 20% 증가', label: '신주 발행으로 지분 희석', previousBp: -600, impacts: [{ code: 'G02', bp: -420, reason: '주당 가치가 희석됨' }] }
      ] }
  ] },
  { id: 'avotune', title: '아보튠 품질 사건', stages: [
    { id: 'avo-1', step: 1, targets: ['G04'], signal: { G04: -1 }, clueDir: 1, concept: '조사 착수와 위반 확정은 다릅니다.',
      headline: '아보튠 배양 원료, 품질 검사 대상 선정', facts: '정기 검사 대상 12곳에 포함됐습니다.', expectation: '시장은 가벼운 주의에 그칠 것으로 봅니다.', remaining: '검사 결과', clue: '아보튠은 최근 3년 검사에서 지적을 받은 적이 없습니다.',
      outcomes: [
        { id: 'clean', weight: 75, verdict: 'up', actual: '전 항목 적합', gap: '걱정보다 좋음', label: '품질 검사 전 항목 적합', impacts: [{ code: 'G04', bp: 500, reason: '납품 차질 우려 해소' }] },
        { id: 'flag', weight: 25, verdict: 'down', actual: '보관 온도 1건 시정 명령', gap: '단순 주의보다 무거운 시정 명령', label: '보관 온도 시정 명령', impacts: [{ code: 'G04', bp: -900, reason: '일부 출하가 일시 중단됨' }] }
      ] },
    { id: 'avo-2', step: 2, targets: ['G04'], signal: { G04: 1 }, clueDir: -1, concept: '규격 변경은 먼저 맞춘 기업에 유리합니다.',
      headline: '업계 신규 납품 규격 발표 예정', facts: '배양 원료 순도 기준이 강화됩니다.', expectation: '시장은 1년 뒤부터 아보튠이 혜택을 받을 것으로 봅니다.', remaining: '적용 시기와 유예 기간', clue: '중소 업체 단체가 2년 유예를 요청했고 정부가 “충분히 듣겠다”고 답했습니다.',
      outcomes: [
        { id: 'fast', weight: 30, verdict: 'up', actual: '6개월 뒤 바로 적용', gap: '기대보다 빠름', label: '신규 규격 조기 적용', impacts: [{ code: 'G04', bp: 900, reason: '기준을 맞춘 소수 업체로 주문 집중' }] },
        { id: 'slow', weight: 70, verdict: 'down', actual: '2년 유예', gap: '기대보다 늦음', label: '신규 규격 2년 유예', impacts: [{ code: 'G04', bp: -450, reason: '수혜 시점이 뒤로 밀림' }] }
      ] },
    { id: 'avo-3a', step: 3, requires: ['fast'], targets: ['G04'], signal: { G04: 1 }, clueDir: 1, concept: '공장 가동률은 매출로 이어지는 마지막 관문입니다.',
      headline: '아보튠 신공장, 재가동 시험 진행', facts: '규격 대응 설비를 갖췄습니다.', expectation: '시장은 다음 달 가동을 예상합니다.', remaining: '시험 가동 결과', clue: '공장 인근 물류 업체가 이번 달 원료 입고 계약을 맺었습니다.',
      outcomes: [
        { id: 'run', weight: 70, verdict: 'up', actual: '이번 달 정상 가동', gap: '기대보다 빠름', label: '신공장 조기 가동', impacts: [{ code: 'G04', bp: 550, reason: '신규 물량 조기 납품. 정상 가동은 시장이 이미 예상한 일' }, { code: 'G03', bp: 150, reason: '저온 운송 계약 증가' }] },
        { id: 'stop', weight: 30, verdict: 'down', actual: '오염 경보로 다음 달 예정일보다 2주 늦게 가동', gap: '기대보다 늦음', label: '신공장 가동 연기', impacts: [{ code: 'G04', bp: -900, reason: '납품 약속에 차질' }] }
      ] },
    { id: 'avo-3b', step: 3, requires: ['slow'], targets: ['G04'], signal: { G04: -1 }, clueDir: 1, concept: '단기 악재 뒤에도 장기 계약이 주가를 받칠 수 있습니다.',
      headline: '아보튠, 해외 고객 장기 공급 협상', facts: '국내 규격 유예로 해외 시장을 찾고 있습니다.', expectation: '시장은 1년짜리 공급 계약을 예상합니다.', remaining: '협상 타결 여부', clue: '해외 고객사 대표단이 공장을 두 번째로 방문했습니다.',
      outcomes: [
        { id: 'deal', weight: 70, verdict: 'up', actual: '3년 공급 계약 체결', gap: '낮아진 기대를 넘음', label: '해외 장기 계약 체결', impacts: [{ code: 'G04', bp: 800, reason: '국내 지연을 해외 매출로 메움' }] },
        { id: 'nodeal', weight: 30, verdict: 'down', actual: '협상 결렬', gap: '남은 기대마저 사라짐', label: '해외 협상 결렬', impacts: [{ code: 'G04', bp: -600, reason: '하반기 매출 공백' }] }
      ] }
  ] },
  { id: 'pinovec', title: '피노벡 공연 사건', stages: [
    { id: 'pino-1', step: 1, targets: ['G05'], signal: { G05: 1 }, clueDir: 1, concept: '선행 지표인 예약률은 실적을 미리 보여 줍니다.',
      headline: '피노벡 소리극장, 대형 음향 페스티벌 예매 시작', facts: '30분 만에 1회차 좌석이 매진됐습니다.', expectation: '시장 기대 전체 예약률은 70%입니다.', remaining: '전체 회차의 예약률', clue: '주말 인기 회차의 대기 인원이 정원의 두 배를 넘었습니다. 평일 예약률은 미공개입니다.',
      outcomes: [
        { id: 'r92', weight: 70, verdict: 'up', actual: '전체 예약률 92%', gap: '기대보다 22%p 높음', label: '기대를 넘은 예약률', impacts: [{ code: 'G05', bp: 550, reason: '티켓 매출 전망 상향. 1회차 매진으로 기대가 먼저 올라 있었음' }] },
        { id: 'r60', weight: 30, verdict: 'down', actual: '전체 예약률 60%', gap: '기대보다 10%p 낮음', label: '기대에 못 미친 예약률', impacts: [{ code: 'G05', bp: -900, reason: '1회차만 인기 있었음' }] }
      ] },
    { id: 'pino-2', step: 2, targets: ['G05'], signal: { G05: -1 }, clueDir: -1, concept: '보험과 환불 규정은 악재의 크기를 결정합니다.',
      headline: '페스티벌 기간 태풍 북상 소식', facts: '주말 공연 일정에 태풍 경로가 겹칩니다.', expectation: '시장은 하루 취소를 예상합니다.', remaining: '실제 취소 일수', clue: '기상청이 태풍 속도가 느려졌다고 예보했고, 지역 축제들도 줄줄이 취소를 검토합니다.',
      outcomes: [
        { id: 'one', weight: 30, verdict: 'up', actual: '공연 하루만 연기', gap: '취소 대신 연기해 예상보다 손실이 작음', label: '공연 하루 연기', impacts: [{ code: 'G05', bp: 400, reason: '티켓 환불이 거의 없음' }] },
        { id: 'three', weight: 70, verdict: 'down', actual: '공연 3일 취소', gap: '기대보다 이틀 더 취소', label: '기대보다 긴 공연 취소', impacts: [{ code: 'G05', bp: -950, reason: '환불과 대관료가 함께 발생' }] }
      ] },
    { id: 'pino-3', step: 3, targets: ['G05'], signal: { G05: 1 }, clueDir: 1, concept: '이벤트 매출과 반복 매출은 가치 평가가 다릅니다.',
      headline: '피노벡, 상설 체험관 확대 발표', facts: '전국 5곳에 상설 음향 체험관을 낼 계획입니다.', expectation: '시장은 재방문율이 30% 정도일 것으로 봅니다.', remaining: '시범 지점의 재방문율', clue: '시범 지점 회원권 재구매 비율이 공개 자료에서 40%를 넘었습니다.',
      outcomes: [
        { id: 'repeat', weight: 70, verdict: 'up', actual: '재방문율 45%', gap: '기대를 넘는 반복 수요', label: '높은 재방문율', impacts: [{ code: 'G05', bp: 500, reason: '일회성 매출이 반복 매출로 바뀜' }] },
        { id: 'oneoff', weight: 30, verdict: 'down', actual: '재방문율 15%', gap: '기대에 크게 못 미침', label: '낮은 재방문율', impacts: [{ code: 'G05', bp: -850, reason: '확장 비용을 회수하기 어려움' }] }
      ] }
  ] },
  { id: 'tarmel', title: '타르멜 가뭄 사건', stages: [
    { id: 'tar-1', step: 1, targets: ['G06', 'G04'], signal: { G06: 1 }, clueDir: 1, concept: '방어주는 평소 조용하다가 특정 수요에 반응합니다.',
      headline: '남부 지방 가뭄 경보, 물 재이용 설비 문의 증가', facts: '지자체 3곳이 설비 도입을 검토합니다.', expectation: '시장은 올해 발주를 2곳으로 봅니다.', remaining: '실제 발주 규모', clue: '지자체 추가 경정 예산안에 재이용 설비 항목이 신설됐습니다.',
      outcomes: [
        { id: 'order', weight: 70, verdict: 'up', actual: '5곳 발주 확정', gap: '기대보다 3곳 많음', label: '기대 넘는 가뭄 발주', impacts: [{ code: 'G06', bp: 450, reason: '설비 수주 증가. 문의 급증 소식에 기대가 먼저 반영됨' }, { code: 'G04', bp: -150, reason: '배양 공정 용수비 상승' }] },
        { id: 'rain', weight: 30, verdict: 'down', actual: '비 소식에 발주 보류', gap: '기대보다 적음', label: '가뭄 해소로 발주 보류', impacts: [{ code: 'G06', bp: -650, reason: '기대했던 발주가 통째로 밀림' }, { code: 'G04', bp: 100, reason: '용수 비용 부담 완화' }] }
      ] },
    { id: 'tar-2', step: 2, targets: ['G06'], signal: { G06: 1 }, clueDir: -1, concept: '입찰 경쟁이 치열하면 매출이 늘어도 이익은 줄 수 있습니다.',
      headline: '타르멜, 대형 공단 물 재이용 입찰 참여', facts: '국내 3개사가 경쟁합니다.', expectation: '시장은 타르멜이 높은 마진으로 수주한다고 봅니다.', remaining: '수주 여부와 낙찰가', clue: '경쟁사가 최근 다른 입찰에서 예정가의 70%를 써냈습니다.',
      outcomes: [
        { id: 'win', weight: 30, verdict: 'meet', actual: '예정가의 92%로 수주', gap: '기대대로 좋은 마진', label: '좋은 가격에 입찰 성공', previousBp: 700, impacts: [{ code: 'G06', bp: 0, reason: '수익성이 좋은 장기 계약' }] },
        { id: 'lowball', weight: 70, verdict: 'down', actual: '예정가의 72%로 수주', gap: '수주는 했지만 마진이 기대의 절반', label: '저가 수주로 마진 감소', previousBp: -350, impacts: [{ code: 'G06', bp: -240, reason: '이겼지만 남는 것이 적음' }] }
      ] },
    { id: 'tar-3', step: 3, targets: ['G06', 'G02'], signal: { G06: -1 }, clueDir: 1, concept: '장기 계약은 경기가 나빠도 이익을 지켜 줍니다.',
      headline: '타르멜, 설비 관리 장기 계약 재협상', facts: '최대 고객 계약이 올해 끝납니다.', expectation: '시장은 계약이 1년만 연장될 것으로 봅니다.', remaining: '재계약 조건', clue: '고객사 공시에 “기존 설비 연장 사용” 계획이 담겼습니다.',
      outcomes: [
        { id: 'renew', weight: 70, verdict: 'up', actual: '10년 재계약', gap: '걱정보다 좋음', label: '10년 관리 계약 갱신', impacts: [{ code: 'G06', bp: 600, reason: '안정 매출이 확정됨' }] },
        { id: 'end', weight: 30, verdict: 'down', actual: '계약 종료 통보', gap: '기대한 1년 연장도 무산', label: '최대 고객 계약 종료', impacts: [{ code: 'G06', bp: -800, reason: '매출의 15%가 사라짐' }, { code: 'G02', bp: 100, reason: '고객사가 열 저장 설비로 전환 검토' }] }
      ] }
  ] },
  { id: 'rate', title: '금리 결정 사건', stages: [
    { id: 'rate-1', step: 1, targets: ['G02', 'G01', 'G06'], signal: { G02: -1 }, clueDir: -1, concept: '금리가 오르면 미래 이익에 기대는 성장주가 먼저 흔들립니다.',
      headline: '중앙은행 금리 결정 회의 시작', facts: '물가 상승률이 3개월째 목표를 넘었습니다.', expectation: '시장 기대치는 0.25%p 인상입니다.', remaining: '실제 인상 폭', clue: '총재가 전날 “필요하면 더 과감히 움직인다”고 말했습니다.',
      outcomes: [
        { id: 'r50', weight: 65, verdict: 'down', actual: '0.5%p 인상', gap: '기대보다 0.25%p 큼', label: '기대보다 큰 금리 인상', impacts: [{ code: 'G02', bp: -700, reason: '먼 미래 이익의 현재 가치 감소' }, { code: 'G01', bp: -300, reason: '설비 할부 수요 감소' }, { code: 'G06', bp: 150, reason: '안정 현금 흐름 선호' }] },
        { id: 'r0', weight: 35, verdict: 'up', actual: '동결', gap: '기대보다 완화적', label: '깜짝 금리 동결', impacts: [{ code: 'G02', bp: 900, reason: '성장주 자금 조달 부담 완화' }, { code: 'G01', bp: 400, reason: '설비 투자 심리 개선' }, { code: 'G06', bp: -100, reason: '방어주 선호 약화' }] }
      ] },
    { id: 'rate-2', step: 2, targets: ['G05', 'G03'], signal: { G05: -1 }, clueDir: 1, concept: '소비 지표는 금리 인상의 영향을 늦게 보여 줍니다.',
      headline: '월간 소비 지표 발표 임박', facts: '카드 사용액 속보치가 공개됩니다.', expectation: '시장은 여가 소비가 전년보다 1% 줄 것으로 봅니다.', remaining: '여가 소비 지표', clue: '주요 공연장과 놀이시설의 예약 데이터가 전년보다 8% 높습니다.',
      outcomes: [
        { id: 'strong', weight: 70, verdict: 'up', actual: '여가 소비 6% 증가', gap: '기대보다 좋음', label: '여가 소비 예상 상회', impacts: [{ code: 'G05', bp: 700, reason: '체험 소비가 견조함' }, { code: 'G03', bp: 200, reason: '신선 식품 물동량 증가' }] },
        { id: 'weak', weight: 30, verdict: 'down', actual: '여가 소비 3% 감소', gap: '기대보다도 나쁨', label: '여가 소비 위축', impacts: [{ code: 'G05', bp: -650, reason: '티켓 수요 감소' }, { code: 'G03', bp: -150, reason: '운송 물동량 감소' }] }
      ] },
    { id: 'rate-3', step: 3, targets: ['G04', 'G02'], signal: { G04: 1, G02: 1 }, clueDir: -1, concept: '정책 지원 소식은 실제 예산이 붙어야 효과가 있습니다.',
      headline: '정부, 신산업 지원 예산 발표', facts: '소재와 에너지 분야 지원안이 공개됩니다.', expectation: '시장은 1조 원 규모를 기대합니다.', remaining: '실제 예산 규모', clue: '재정 당국이 “내년 지출을 강하게 조정한다”고 밝혔습니다.',
      outcomes: [
        { id: 'large', weight: 30, verdict: 'up', actual: '1조 5천억 원 편성', gap: '기대보다 5천억 원 많음', label: '기대를 넘은 지원 예산', impacts: [{ code: 'G04', bp: 800, reason: '배양 소재 연구비 증가' }, { code: 'G02', bp: 800, reason: '실증 비용 지원' }] },
        { id: 'small', weight: 70, verdict: 'down', actual: '4천억 원 편성', gap: '기대의 40%', label: '기대에 못 미친 지원 예산', impacts: [{ code: 'G04', bp: -400, reason: '수혜 기대 축소' }, { code: 'G02', bp: -400, reason: '실증 자금 계획 차질' }] }
      ] }
  ] },
  { id: 'rumor', title: '누바칸 인수설 사건', stages: [
    { id: 'rumor-1', step: 1, targets: ['G01'], signal: { G01: 1 }, clueDir: -1, concept: '공시로 확인되기 전까지 소문은 소문입니다. 풍문이 돌면 거래소가 조회공시로 회사에 사실 여부를 묻습니다.',
      headline: '“누바칸, 대기업에 팔린다더라” 커뮤니티 글 확산', facts: '출처 없는 글이 투자 커뮤니티에 퍼졌고, 거래소가 누바칸에 조회공시를 요구했습니다.', expectation: '시장은 인수 제안이 들어왔을 가능성을 반반으로 봅니다.', remaining: '회사의 공식 답변', clue: '누바칸 대표가 지난주 인터뷰에서 “매각보다 독자 성장에 집중한다”고 말했습니다.',
      outcomes: [
        { id: 'deny', weight: 65, verdict: 'down', actual: '회사 “사실무근” 답변 공시', gap: '기대한 인수설이 공식 부인됨', label: '인수설 공식 부인', impacts: [{ code: 'G01', bp: -700, reason: '소문으로 기대한 몫이 빠짐' }] },
        { id: 'review', weight: 35, verdict: 'up', actual: '“매각을 검토 중이나 확정된 바 없다” 답변 공시', gap: '소문 일부가 사실로 확인됨', label: '매각 검토 사실 확인', impacts: [{ code: 'G01', bp: 600, reason: '인수 프리미엄 기대' }] }
      ] },
    { id: 'rumor-2a', step: 2, requires: ['deny'], targets: ['G01'], signal: { G01: -1 }, clueDir: 1, concept: '소문으로 출렁인 주가는 결국 실적으로 돌아옵니다.',
      headline: '누바칸, 허위 글 게시자 금융당국에 신고', facts: '회사가 근거 없는 인수설을 퍼뜨린 계정을 신고했습니다.', expectation: '시장은 본업의 분기 매출이 5% 늘 것으로 봅니다.', remaining: '분기 실적에서 본업이 탄탄한지', clue: '부품 협력사가 이번 분기 누바칸 납품 물량을 20% 늘렸다고 밝혔습니다.',
      outcomes: [
        { id: 'solid', weight: 65, verdict: 'up', actual: '분기 매출 15% 증가', gap: '걱정보다 좋은 본업', label: '본업 실적 호조', impacts: [{ code: 'G01', bp: 600, reason: '소문이 걷히고 본업이 주목받음' }] },
        { id: 'weak', weight: 35, verdict: 'down', actual: '분기 매출 정체', gap: '기댈 재료가 사라짐', label: '본업 실적 정체', impacts: [{ code: 'G01', bp: -450, reason: '소문도 실적도 없는 상황' }] }
      ] },
    { id: 'rumor-2b', step: 2, requires: ['review'], targets: ['G01'], signal: { G01: 1 }, clueDir: -1, concept: '인수·합병(M&A) 기대는 가격이 정해지기 전까지 기대일 뿐입니다.',
      headline: '누바칸 인수 후보로 대형 에너지 기업 거론', facts: '회사가 매각을 검토 중이라고 밝힌 뒤 인수 후보가 거론됩니다.', expectation: '시장은 주당 1만 6천 원 수준의 인수가를 기대합니다.', remaining: '실제 인수 제안 가격', clue: '유력 후보 회사가 “가격이 맞지 않으면 빠지겠다”고 말했습니다.',
      outcomes: [
        { id: 'premium', weight: 30, verdict: 'up', actual: '주당 1만 7천 원 인수 제안', gap: '기대보다 1천 원 높은 인수가', label: '기대 넘는 인수 제안', impacts: [{ code: 'G01', bp: 900, reason: '인수 프리미엄 확정에 가까워짐' }] },
        { id: 'walkaway', weight: 70, verdict: 'down', actual: '인수 후보가 협상 중단', gap: '기대한 인수가가 사라짐', label: '인수 협상 중단', impacts: [{ code: 'G01', bp: -800, reason: '인수 프리미엄 기대가 사라짐' }] }
      ] },
    { id: 'rumor-3', step: 3, targets: ['G01'], signal: { G01: 1 }, clueDir: 1, concept: '기대가 낮아진 뒤 나온 새 재료는 작아도 주가를 움직입니다.',
      headline: '누바칸, 소동 이후 첫 기업설명회(IR) 개최', facts: '경영진이 사업 계획을 직접 설명합니다.', expectation: '시장은 새로운 내용이 없을 것으로 봅니다.', remaining: '새 계약 발표 여부', clue: '설명회 자료 목차에 “해외 공급 계약” 항목이 새로 들어갔습니다.',
      outcomes: [
        { id: 'newdeal', weight: 65, verdict: 'up', actual: '해외 공급 계약 첫 공개', gap: '기대가 낮던 상황에서 새 재료', label: 'IR에서 해외 계약 공개', previousBp: 500, impacts: [{ code: 'G01', bp: 350, reason: '낮아진 기대를 넘는 새 계약' }] },
        { id: 'nothing', weight: 35, verdict: 'meet', actual: '기존 계획만 반복', gap: '기대대로 새 내용 없음', label: 'IR에서 기존 계획 재확인', previousReason: '설명회 기대감만 빠짐', previousBp: -300, impacts: [{ code: 'G01', bp: 0, reason: '새 계획이 없을 것이라는 예상과 같았어요.' }] }
      ] }
  ] },
  { id: 'dividend', title: '타르멜 배당 사건', stages: [
    { id: 'div-1', step: 1, targets: ['G06'], signal: { G06: 1 }, clueDir: 1, concept: '배당과 자사주 매입처럼 주주에게 돌려주는 돈이 늘면 방어주가 주목받습니다.',
      headline: '타르멜 이사회, 내년 배당 계획 논의', facts: '회사 현금이 3년째 쌓이고 있습니다.', expectation: '시장은 내년 배당을 주당 300원으로 봅니다.', remaining: '내년 배당 계획과 자사주 매입 여부', clue: '최대주주가 “주주 환원을 늘려 달라”는 서한을 이사회에 보냈습니다.',
      outcomes: [
        { id: 'raise', weight: 65, verdict: 'up', actual: '내년 주당 450원 배당 계획과 자사주 매입 발표', gap: '기대보다 큰 주주 환원', label: '배당 확대·자사주 매입', previousBp: 450, impacts: [{ code: 'G06', bp: 320, reason: '주주 환원이 기대보다 큼' }] },
        { id: 'same', weight: 35, verdict: 'meet', actual: '내년 주당 300원 배당 계획 발표', gap: '기대와 같은 주당 300원', label: '예상과 같은 배당 계획', previousReason: '쌓인 현금을 돌려주지 않음', previousBp: -300, impacts: [{ code: 'G06', bp: 0, reason: '현금이 쌓였지만 내년 배당 계획은 예상한 주당 300원 그대로예요.' }] }
      ] },
    { id: 'div-2', step: 2, targets: ['G06'], signal: { G06: 1 }, clueDir: -1, concept: '배당을 보고 사는 방어주는 배당 정책이 바뀌면 크게 흔들립니다.',
      headline: '타르멜, 해외 공장 투자에도 내년 배당 지킬까', facts: '해외 공장 건설안이 이사회에 올라왔습니다.', expectation: '시장은 내년 배당 계획을 유지하면서 투자할 수 있다고 봅니다.', remaining: '투자 재원 마련 방법', clue: '회사가 “올해 회사채를 발행할 계획이 없다”고 공시했습니다.',
      outcomes: [
        { id: 'cut', weight: 60, verdict: 'down', actual: '내년 배당 계획을 줄여 투자 재원 마련', gap: '기대와 달리 배당 축소', label: '투자 위해 배당 축소', previousBp: -550, impacts: [{ code: 'G06', bp: -380, reason: '배당을 보고 산 투자자가 실망' }] },
        { id: 'both', weight: 40, verdict: 'meet', actual: '내년 배당 계획 유지, 장기 대출로 투자', gap: '기대대로 성장과 배당을 함께 잡음', label: '배당 유지하며 투자', previousBp: 350, impacts: [{ code: 'G06', bp: 0, reason: '성장 재료가 더해짐' }] }
      ] },
    { id: 'div-3', step: 3, targets: ['G06'], signal: { G06: 1 }, clueDir: -1, concept: '발표한 배당 계획을 지키려면 투자 비용을 내고도 현금이 남아야 합니다.',
      headline: '타르멜, 내년 배당 재원 확보에 자신감', facts: '회사가 내년 배당에 쓸 현금 전망을 공개합니다.', expectation: '시장은 배당에 필요한 돈이 조금 모자랄 것으로 봅니다.', remaining: '공장 대금을 내고 남는 현금', clue: '공장 대금 납부가 앞당겨지고 수출 대금 입금은 두 달 밀렸습니다.',
      outcomes: [
        { id: 'exdiv', weight: 75, verdict: 'down', actual: '내년 배당 재원이 예상보다 크게 부족', gap: '예상보다 큰 자금 부족', label: '배당 재원 부족', impacts: [{ code: 'G06', bp: -350, reason: '현금이 모자라 배당 계획을 지키기 어려움' }] },
        { id: 'hold', weight: 25, verdict: 'up', actual: '새 계약의 선금으로 내년 배당 재원 확보', gap: '예상과 달리 자금 확보', label: '배당 재원 확보', impacts: [{ code: 'G06', bp: 200, reason: '계약 선금으로 자금 부족 우려 해소' }] }
      ] }
  ] },
  { id: 'earnings', title: '도르넴 실적 시즌 사건', stages: [
    { id: 'earn-1', step: 1, targets: ['G03'], signal: { G03: 1 }, clueDir: 1, concept: '매출보다 영업이익이, 그리고 시장 기대와의 차이가 주가를 움직입니다.',
      headline: '도르넴, 분기 실적 발표 하루 앞', facts: '업계 통계로는 냉장 물동량이 전년보다 10% 늘었습니다.', expectation: '시장은 영업이익 120억 원을 기대합니다.', remaining: '실제 영업이익', clue: '경쟁 운송사 2곳이 이번 분기 운임을 올렸다고 발표했습니다.',
      outcomes: [
        { id: 'beat', weight: 70, verdict: 'up', actual: '영업이익 140억 원', gap: '기대보다 20억 원 많음', label: '영업이익 기대 상회', impacts: [{ code: 'G03', bp: 450, reason: '경쟁사 운임은 간접 단서예요. 도르넴의 실제 영업이익이 예상보다 20억 원 많았어요.' }] },
        { id: 'miss', weight: 30, verdict: 'down', actual: '영업이익 95억 원', gap: '매출은 늘었지만 이익은 기대보다 25억 원 적음', label: '영업이익 기대 하회', impacts: [{ code: 'G03', bp: -650, reason: '경쟁사는 운임을 올렸지만 도르넴은 매출보다 인건비가 더 늘어 영업이익이 기대에 못 미쳤어요.' }] }
      ] },
    { id: 'earn-2', step: 2, targets: ['G03'], signal: { G03: 1 }, clueDir: -1, concept: '주가는 지난 실적보다 회사가 내놓는 앞으로의 전망(가이던스)에 더 민감합니다.',
      headline: '도르넴, 다음 분기 실적 전망(가이던스) 발표', facts: '회사가 다음 분기 예상 매출을 공개합니다.', expectation: '시장은 이번 분기와 비슷한 수준을 기대합니다.', remaining: '가이던스 숫자', clue: '최대 고객사가 물류센터 2곳을 직접 운영하겠다고 밝혔습니다.',
      outcomes: [
        { id: 'up', weight: 30, verdict: 'up', actual: '다음 분기 매출 10% 증가 전망', gap: '기대보다 좋음', label: '가이던스 상향', impacts: [{ code: 'G03', bp: 500, reason: '고객사 한 곳이 직접 운영해도 전체 매출 전망은 달라질 수 있어요. 예상과 달리 10% 늘 전망이에요.' }] },
        { id: 'down', weight: 70, verdict: 'down', actual: '다음 분기 매출 8% 감소 전망', gap: '기대보다 나쁨', label: '가이던스 하향', impacts: [{ code: 'G03', bp: -600, reason: '고객사의 직접 운영으로 일감이 줄 수 있다는 우려와 함께 매출 전망이 8% 낮아졌어요.' }] }
      ] },
    { id: 'earn-3', step: 3, targets: ['G03'], signal: { G03: -1 }, clueDir: 1, concept: '창고·공장처럼 고정비가 큰 사업은 가동률이 이익을 좌우합니다.',
      headline: '도르넴 신규 냉동 창고, 가동률 공개 예정', facts: '새 창고가 문을 연 지 석 달 됐습니다.', expectation: '시장은 가동률이 50%에 그칠까 걱정합니다.', remaining: '트럭 대기 줄이 실제 창고 사용량과 이어지는지', clue: '창고 근처 도로에 냉동 화물차 대기 줄이 생겼다는 지역 기사가 나왔습니다.',
      outcomes: [
        { id: 'high', weight: 65, verdict: 'up', actual: '가동률 80%', gap: '걱정보다 30%p 높음', label: '신규 창고 가동률 호조', impacts: [{ code: 'G03', bp: 550, reason: '화물차 대기 줄에 이어 실제 가동률도 예상보다 높게 나와 고정비를 빨리 회수할 수 있어요.' }] },
        { id: 'low', weight: 35, verdict: 'down', actual: '가동률 45%', gap: '걱정보다도 낮음', label: '신규 창고 가동률 부진', impacts: [{ code: 'G03', bp: -450, reason: '화물차 대기 줄만으로 창고가 얼마나 찼는지는 알 수 없어요. 가동률이 45%에 그쳐 고정비 부담이 커졌어요.' }] }
      ] }
  ] },
  { id: 'patent', title: '세모륨 특허 분쟁 사건', stages: [
    { id: 'pat-1', step: 1, targets: ['G02'], signal: { G02: -1 }, clueDir: 1, concept: '불확실성이 걷히는 것만으로도 주가가 오를 수 있습니다.',
      headline: '해외 경쟁사, 세모륨에 특허 침해 소송', facts: '열전지 코팅 기술 특허를 침해했다며 판매 금지 가처분도 신청했습니다.', expectation: '시장은 법원 결정이 미뤄질 것으로 봅니다.', remaining: '법원의 가처분 판단', clue: '같은 특허가 다른 나라 특허청에서 무효 판정을 받은 적이 있습니다.',
      outcomes: [
        { id: 'reject', weight: 70, verdict: 'up', actual: '판매 금지 가처분 기각', gap: '걱정한 최악은 피함', label: '판매 금지 가처분 기각', impacts: [{ code: 'G02', bp: 700, reason: '최악의 시나리오가 사라짐' }] },
        { id: 'grant', weight: 30, verdict: 'down', actual: '일부 제품 판매 금지', gap: '결정 유예를 기대했지만 일부 판매가 바로 막힘', label: '일부 제품 판매 금지', impacts: [{ code: 'G02', bp: -1000, reason: '매출 일부가 막힘' }] }
      ] },
    { id: 'pat-2a', step: 2, requires: ['reject'], targets: ['G02'], signal: { G02: 1 }, clueDir: -1, concept: '한 번 내는 비용과 계속 내는 비용은 주가에 다르게 반영됩니다.',
      headline: '세모륨, 경쟁사와 특허 합의 협상', facts: '본안 소송을 끝내려는 협상이 시작됐습니다.', expectation: '시장은 일회성 합의금 30억 원을 예상합니다.', remaining: '합의 조건', clue: '경쟁사가 최근 다른 회사에서 매출의 5%를 로열티로 받아 냈습니다.',
      outcomes: [
        { id: 'lump', weight: 30, verdict: 'meet', actual: '일회성 합의금 30억 원', gap: '기대대로 작게 끝남', label: '일회성 합의로 종결', previousBp: 400, impacts: [{ code: 'G02', bp: 0, reason: '소송 비용 부담이 사라짐' }] },
        { id: 'royalty', weight: 70, verdict: 'down', actual: '매출의 4%를 로열티로 계속 지급', gap: '기대와 달리 비용이 계속 나감', label: '매출 4% 로열티 합의', previousBp: -500, impacts: [{ code: 'G02', bp: -350, reason: '앞으로 이익률이 계속 깎임' }] }
      ] },
    { id: 'pat-2b', step: 2, requires: ['grant'], targets: ['G02'], signal: { G02: 1 }, clueDir: -1, concept: '기술로 문제를 풀어도 고객 인증 같은 절차가 매출 시점을 정합니다.',
      headline: '세모륨, 특허 피한 새 설계 제품 출시 계획', facts: '특허를 피한 새 코팅 방식을 개발했습니다.', expectation: '시장은 석 달 안에 판매가 재개된다고 봅니다.', remaining: '고객사 인증 기간', clue: '업계 자료에 따르면 새 설계 제품의 고객 인증에는 보통 1년이 걸립니다.',
      outcomes: [
        { id: 'fast', weight: 40, verdict: 'meet', actual: '석 달 만에 인증 통과', gap: '기대대로 빠른 재개', label: '새 설계 빠른 인증', previousBp: 800, impacts: [{ code: 'G02', bp: 0, reason: '판매 공백이 짧게 끝남' }] },
        { id: 'slow', weight: 60, verdict: 'down', actual: '인증에 1년 소요', gap: '기대보다 9개월 늦음', label: '새 설계 인증 지연', previousBp: -550, impacts: [{ code: 'G02', bp: -380, reason: '판매 공백이 길어짐' }] }
      ] },
    { id: 'pat-3', step: 3, targets: ['G02'], signal: { G02: -1 }, clueDir: 1, concept: '일회성 비용이 끝나면 다음 해 이익 전망이 좋아질 수 있습니다.',
      headline: '세모륨, 소송 비용 반영한 연간 실적 전망 발표', facts: '분기마다 소송 비용이 들어갔습니다.', expectation: '시장은 올해 영업적자를 예상합니다.', remaining: '연간 영업이익 전망', clue: '회사가 “소송 관련 비용은 이번 분기로 끝났다”고 설명했습니다.',
      outcomes: [
        { id: 'profit', weight: 65, verdict: 'up', actual: '연간 소폭 흑자 전망', gap: '적자 걱정보다 좋음', label: '연간 흑자 전망', previousBp: 600, impacts: [{ code: 'G02', bp: 420, reason: '적자 걱정이 걷힘' }] },
        { id: 'loss', weight: 35, verdict: 'meet', actual: '연간 적자 전망', gap: '걱정대로', label: '연간 적자 전망', previousBp: -450, impacts: [{ code: 'G02', bp: 0, reason: '추가 비용 우려' }] }
      ] }
  ] },
  { id: 'rawcost', title: '배양 원료값 급등 사건', stages: [
    { id: 'raw-1', step: 1, targets: ['G04', 'G03'], signal: { G04: -1 }, clueDir: 1, concept: '원가가 올라도 미리 맺은 고정가 계약이 있으면 충격이 늦게 옵니다. 이런 내용은 사업보고서에서 확인할 수 있습니다.',
      headline: '배양 원료 국제 가격, 한 달 새 25% 급등', facts: '주요 산지의 작황이 나빠졌습니다.', expectation: '시장은 아보튠의 이익률이 크게 줄 것으로 봅니다.', remaining: '고정 가격으로 확보한 원료 물량', clue: '아보튠이 주요 원료의 가격을 6개월간 고정하는 계약을 맺었습니다. 적용 물량은 공개되지 않았습니다.',
      outcomes: [
        { id: 'hedged', weight: 70, verdict: 'up', actual: '6개월분 원료를 예전 가격에 확보', gap: '걱정보다 영향이 작음', label: '고정가 계약으로 원가 방어', previousBp: 500, impacts: [{ code: 'G04', bp: 350, reason: '원가 상승 영향이 반년 늦게 옴' }, { code: 'G03', bp: 100, reason: '원료 수입 운송 증가' }] },
        { id: 'exposed', weight: 30, verdict: 'meet', actual: '고정가 계약 물량이 적어 원가 급등', gap: '계약 기간은 6개월이지만 적용 물량이 적어 예상대로 이익률이 크게 하락', label: '원가 급등 직격', previousBp: -800, impacts: [{ code: 'G04', bp: 0, reason: '마진이 크게 줄어듦' }] }
      ] },
    { id: 'raw-2', step: 2, targets: ['G04'], signal: { G04: 1 }, clueDir: -1, concept: '경쟁자가 가격을 올리지 않으면 혼자 올리기 어렵습니다. 가격 결정력은 경쟁 구도에서 나옵니다.',
      headline: '아보튠, 제품 가격 인상 발표 예정', facts: '원료값 상승분을 납품가에 반영하려 합니다.', expectation: '시장은 10% 인상이 받아들여진다고 봅니다.', remaining: '고객사의 수용 여부', clue: '경쟁사 2곳이 가격을 동결하겠다고 밝혔습니다.',
      outcomes: [
        { id: 'accepted', weight: 30, verdict: 'meet', actual: '10% 인상 합의', gap: '기대대로 가격 전가 성공', label: '가격 인상 합의', previousBp: 600, impacts: [{ code: 'G04', bp: 0, reason: '가격 결정력 확인' }] },
        { id: 'rejected', weight: 70, verdict: 'down', actual: '인상 철회, 일부 고객 이탈', gap: '기대와 달리 가격도 고객도 잃음', label: '가격 인상 실패', previousBp: -650, impacts: [{ code: 'G04', bp: -450, reason: '가격을 지킨 경쟁사로 고객이 옮겨 감' }] }
      ] },
    { id: 'raw-3', step: 3, targets: ['G04', 'G03'], signal: { G04: 1 }, clueDir: 1, concept: '원가 걱정은 원료값이 내려가기 시작하면 빠르게 되돌아갑니다.',
      headline: '배양 원료 산지 수확 시작', facts: '주요 산지에서 올해 수확이 시작됐습니다.', expectation: '시장은 원료값이 연말까지 높게 유지된다고 봅니다.', remaining: '다음 달 원료 가격', clue: '산지 수출 물량이 전월보다 40% 늘었다는 통계가 나왔습니다.',
      outcomes: [
        { id: 'fall', weight: 70, verdict: 'up', actual: '원료값 15% 하락', gap: '기대보다 빨리 내림', label: '원료값 하락', previousBp: 450, impacts: [{ code: 'G04', bp: 320, reason: '원가 부담 완화' }, { code: 'G03', bp: -100, reason: '긴급 수입 운송 감소' }] },
        { id: 'stay', weight: 30, verdict: 'meet', actual: '원료값 고공 행진', gap: '기대대로 높음', label: '원료값 고공 행진', previousBp: -400, impacts: [{ code: 'G04', bp: 0, reason: '원가 부담 지속' }] }
      ] }
  ] },
  { id: 'fx', title: '환율 급변 사건', stages: [
    { id: 'fx-1', step: 1, targets: ['G04', 'G03'], signal: { G04: -1 }, clueDir: 1, concept: '환율이 오르면(원화 가치 하락) 원료를 수입하는 회사는 원가가 오르고, 수출하는 회사는 유리해집니다.',
      headline: '원화 가치 급락, 환율 한 주 새 6% 상승', facts: '아보튠은 배양 원료 대부분을 수입합니다.', expectation: '시장은 아보튠의 원가가 크게 오른다고 봅니다.', remaining: '수입 대금 중 고정 환율이 적용되는 비율', clue: '아보튠이 환율을 1년간 고정하는 계약을 맺었습니다. 수입 대금 중 얼마가 적용되는지는 미공개입니다.',
      outcomes: [
        { id: 'hedged', weight: 65, verdict: 'up', actual: '1년분 수입 대금을 예전 환율로 고정', gap: '걱정보다 원가 영향이 작음', label: '환율 고정 계약으로 방어', previousBp: 550, impacts: [{ code: 'G04', bp: 390, reason: '환율이 올라도 올해 원가는 그대로' }, { code: 'G03', bp: -100, reason: '비싸진 수입품 운송 감소 우려' }] },
        { id: 'exposed', weight: 35, verdict: 'meet', actual: '고정 계약 물량이 적어 원가 급등', gap: '계약 기간은 1년이지만 대부분을 오른 환율로 결제해 예상대로 원가가 크게 상승', label: '환율 상승 직격', previousBp: -800, impacts: [{ code: 'G04', bp: 0, reason: '수입 원가가 6% 가까이 오름' }, { code: 'G03', bp: -100, reason: '비싸진 수입품 운송 감소 우려' }] }
      ] },
    { id: 'fx-2', step: 2, targets: ['G03'], signal: { G03: 1 }, clueDir: -1, concept: '환율은 수입품 가격을 바꿔 운송처럼 연결된 업종에도 영향을 줍니다.',
      headline: '도르넴, 수입 냉동식품 운송 계약 확대 협상', facts: '수입 냉동식품 운송이 도르넴 매출의 30%입니다.', expectation: '시장은 계약 물량이 20% 늘 것으로 봅니다.', remaining: '수입 업체들의 다음 분기 주문량', clue: '환율이 오르자 수입 업체 두 곳이 다음 분기 주문을 줄이겠다고 밝혔습니다.',
      outcomes: [
        { id: 'expand', weight: 30, verdict: 'meet', actual: '운송 물량 20% 확대 계약', gap: '기대대로 확대', label: '수입 운송 계약 확대', previousBp: 500, impacts: [{ code: 'G03', bp: 0, reason: '환율 부담에도 물량을 지킴' }] },
        { id: 'shrink', weight: 70, verdict: 'down', actual: '운송 물량 10% 축소', gap: '기대한 확대 대신 축소', label: '수입 운송 물량 축소', previousBp: -450, impacts: [{ code: 'G03', bp: -310, reason: '비싸진 수입품 주문이 줄어듦' }] }
      ] },
    { id: 'fx-3', step: 3, targets: ['G04', 'G05'], signal: { G04: 1 }, clueDir: 1, concept: '환율이 제자리로 돌아오면 환율 때문에 내렸던 주가도 되돌아가는 경우가 많습니다.',
      headline: '외환 당국, 환율 안정 조치 예고', facts: '급격한 환율 변동을 막겠다고 밝혔습니다.', expectation: '시장은 효과가 작을 것으로 봅니다.', remaining: '환율이 실제로 내려갈지', clue: '분기 말을 앞두고 수출 대금을 원화로 바꾸려는 수요가 크게 늘었다는 집계가 나왔습니다.',
      outcomes: [
        { id: 'calm', weight: 65, verdict: 'up', actual: '환율 3% 하락', gap: '기대보다 효과가 큼', label: '환율 안정', previousBp: 400, impacts: [{ code: 'G04', bp: 280, reason: '수입 원가 부담 완화' }, { code: 'G05', bp: 150, reason: '해외 장비 대여료 부담 감소' }] },
        { id: 'still', weight: 35, verdict: 'meet', actual: '환율 높은 수준 유지', gap: '기대대로 효과 미미', label: '환율 고공 지속', previousBp: -350, impacts: [{ code: 'G04', bp: 0, reason: '원가 부담 계속' }] }
      ] }
  ] },
  { id: 'recall', title: '도르넴 냉장 차량 리콜 사건', stages: [
    { id: 'rc-1', step: 1, targets: ['G03'], signal: { G03: -1 }, clueDir: 1, concept: '리콜은 범위가 비용을 정합니다. 원인이 좁을수록 걱정이 빨리 걷힙니다.',
      headline: '도르넴 냉장 차량, 운행 중 냉각 장치 고장 잇따라', facts: '운행 중 짐칸 온도가 올라간 사례가 7건 보고됐습니다.', expectation: '시장은 차량 100대 정도를 리콜할 것으로 봅니다.', remaining: '고장 원인과 리콜 범위', clue: '고장 7건 모두 같은 달에 생산된 냉각 부품을 쓴 차량이었습니다.',
      outcomes: [
        { id: 'narrow', weight: 65, verdict: 'up', actual: '특정 달 생산 부품을 쓴 차량 40대만 리콜', gap: '걱정보다 범위가 좁음', label: '리콜 범위 일부로 한정', impacts: [{ code: 'G03', bp: 500, reason: '비용 걱정이 크게 줄어듦' }] },
        { id: 'wide', weight: 35, verdict: 'down', actual: '전 차량 점검과 리콜', gap: '예상한 100대를 넘어 전 차량으로 확대', label: '전 차량 리콜', impacts: [{ code: 'G03', bp: -800, reason: '수리 비용과 운행 중단 손실' }] }
      ] },
    { id: 'rc-2', step: 2, targets: ['G03'], signal: { G03: 1 }, clueDir: -1, concept: '“비용은 상대가 낸다”는 발표도 상대가 동의해야 확정됩니다.',
      headline: '도르넴 “리콜 비용은 부품사가 부담”', facts: '부품 공급 계약에 결함 보상 조항이 있습니다.', expectation: '시장은 비용 전액을 부품사가 낸다고 봅니다.', remaining: '부품사의 실제 지급 여부', clue: '부품사가 “고장 책임은 차량 관리에도 있다”며 이의를 제기했습니다.',
      outcomes: [
        { id: 'paid', weight: 30, verdict: 'meet', actual: '부품사가 비용 전액 지급 합의', gap: '기대대로', label: '리콜 비용 전액 보상', previousBp: 450, impacts: [{ code: 'G03', bp: 0, reason: '리콜 비용 부담이 사라짐' }] },
        { id: 'dispute', weight: 70, verdict: 'down', actual: '비용을 절반씩 나누기로 합의', gap: '기대보다 도르넴 부담이 큼', label: '리콜 비용 절반 부담', previousBp: -400, impacts: [{ code: 'G03', bp: -280, reason: '예상하지 못한 비용을 떠안음' }] }
      ] },
    { id: 'rc-3', step: 3, targets: ['G03'], signal: { G03: -1 }, clueDir: 1, concept: '고객이 떠날지 걱정될 때는 고객에게 다른 선택지가 있는지 보세요.',
      headline: '대형 유통사, 도르넴과의 운송 계약 재검토', facts: '리콜 기간에 배송 지연이 있었습니다.', expectation: '시장은 계약 기간을 1년 연장하고 물량은 유지할 것으로 봅니다.', remaining: '계약 갱신 여부', clue: '업계 자료에 따르면 다른 운송사들은 냉장 차량 여유가 거의 없습니다.',
      outcomes: [
        { id: 'renew', weight: 65, verdict: 'up', actual: '계약 2년 갱신', gap: '기대보다 1년 긴 계약', label: '대형 고객 계약 갱신', impacts: [{ code: 'G03', bp: 600, reason: '최대 고객 이탈 걱정 해소' }] },
        { id: 'lost', weight: 35, verdict: 'down', actual: '계약 물량 절반을 다른 운송사로', gap: '기대한 계약 물량의 절반만 유지', label: '대형 고객 물량 이탈', impacts: [{ code: 'G03', bp: -700, reason: '매출의 큰 부분이 줄어듦' }] }
      ] }
  ] },
  { id: 'overhang', title: '세모륨 물량 부담 사건', stages: [
    { id: 'oh-1', step: 1, targets: ['G02'], signal: { G02: -1 }, clueDir: 1, concept: '팔 수 있게 된 대량 주식은 실제로 팔리지 않아도 주가를 누릅니다. 이를 오버행(물량 부담)이라고 합니다.',
      headline: '세모륨 초기 투자자 지분 15%, 다음 주 매도 제한 풀려', facts: '상장 때 일정 기간 팔지 않기로 약속한 지분의 의무보유 기간이 끝납니다.', expectation: '시장은 풀린 물량의 절반이 매물로 나올 것으로 봅니다.', remaining: '초기 투자자가 실제로 팔지', clue: '가장 큰 초기 투자자가 “보유 기간을 스스로 1년 더 늘린다”고 공시했습니다.',
      outcomes: [
        { id: 'hold', weight: 65, verdict: 'up', actual: '풀린 물량 대부분이 팔리지 않음', gap: '걱정보다 매도가 적음', label: '물량 부담 해소', previousBp: 500, impacts: [{ code: 'G02', bp: 350, reason: '걱정한 매도 물량이 나오지 않음' }] },
        { id: 'dump', weight: 35, verdict: 'meet', actual: '풀린 물량의 절반이 시장에 나옴', gap: '걱정이 현실이 됨', label: '초기 투자자 대량 매도', previousBp: -750, impacts: [{ code: 'G02', bp: 0, reason: '사려는 사람보다 팔려는 물량이 많아짐' }] }
      ] },
    { id: 'oh-2', step: 2, targets: ['G02'], signal: { G02: 1 }, clueDir: -1, concept: '블록딜은 보통 현재가보다 싸게 넘기기 때문에, 그 거래 가격이 주가의 새 기준이 되기 쉽습니다.',
      headline: '세모륨 지분, 대형 연기금에 블록딜 추진', facts: '초기 투자자 지분 일부를 장이 끝난 뒤 한꺼번에 넘기는 거래입니다.', expectation: '시장은 현재가보다 2% 낮은 가격으로 거래될 것으로 봅니다.', remaining: '거래 가격', clue: '거래를 맡은 증권사가 “현재가보다 8~10% 낮은 가격을 제시했다”고 전해졌습니다.',
      outcomes: [
        { id: 'small-disc', weight: 30, verdict: 'meet', actual: '현재가보다 2% 낮은 가격에 거래', gap: '기대대로 좋은 조건', label: '낮은 할인율 블록딜', previousBp: 400, impacts: [{ code: 'G02', bp: 0, reason: '장기 투자자를 큰 할인 없이 맞이함' }] },
        { id: 'big-disc', weight: 70, verdict: 'down', actual: '현재가보다 9% 낮은 가격에 거래', gap: '기대와 달리 큰 할인', label: '큰 할인 블록딜', previousBp: -350, impacts: [{ code: 'G02', bp: -240, reason: '할인된 거래 가격 쪽으로 주가가 끌려감' }] }
      ] },
    { id: 'oh-3', step: 3, targets: ['G02'], signal: { G02: 1 }, clueDir: 1, concept: '물량 부담이 걷힌 뒤에는 다시 실적이 주가를 정합니다.',
      headline: '세모륨, 물량 부담 해소 후 첫 분기 실적 발표', facts: '아직 영업손실을 내고 있습니다.', expectation: '시장은 영업손실이 조금 줄어든다고 봅니다.', remaining: '손실이 줄어든 폭', clue: '양산 라인 가동률이 지난 분기보다 20%p 올랐다는 공장 자료가 나왔습니다.',
      outcomes: [
        { id: 'better', weight: 65, verdict: 'up', actual: '영업손실 절반으로 축소', gap: '기대보다 크게 개선', label: '적자 폭 크게 축소', impacts: [{ code: 'G02', bp: 450, reason: '흑자 전환 시점이 당겨짐' }] },
        { id: 'worse', weight: 35, verdict: 'down', actual: '영업손실 오히려 증가', gap: '기대와 반대', label: '적자 폭 확대', impacts: [{ code: 'G02', bp: -700, reason: '양산 비용이 예상보다 큼' }] }
      ] }
  ] },
  { id: 'proxy', title: '피노벡 경영권 분쟁 사건', stages: [
    { id: 'px-1', step: 1, targets: ['G05'], signal: { G05: 1 }, clueDir: -1, concept: '경영권 분쟁 중에는 양쪽이 지분을 사들일 거라는 기대로 주가가 오르기도 합니다. 그 기대가 꺾이면 빠르게 되돌아갑니다.',
      headline: '피노벡 2대 주주, 지분 늘리며 경영권 도전 선언', facts: '2대 주주가 지분을 18%까지 늘렸습니다. 최대주주 지분은 22%입니다.', expectation: '시장은 지분 사들이기 경쟁이 붙는다고 봅니다.', remaining: '최대주주가 맞서 지분을 살지', clue: '최대주주가 추가 매입 대신 주주총회 표 대결을 검토 중이라고 밝혔습니다.',
      outcomes: [
        { id: 'race', weight: 30, verdict: 'meet', actual: '양쪽 모두 지분 추가 매입', gap: '기대대로 지분 경쟁', label: '지분 매입 경쟁', previousBp: 700, impacts: [{ code: 'G05', bp: 0, reason: '사려는 쪽이 둘이 되며 수요가 늘어남' }] },
        { id: 'vote', weight: 70, verdict: 'down', actual: '추가 매입 없이 표 대결 예고', gap: '기대한 지분 경쟁이 없음', label: '지분 경쟁 기대 무산', previousBp: -350, impacts: [{ code: 'G05', bp: -240, reason: '지분 경쟁 기대로 오른 몫이 빠짐' }] }
      ] },
    { id: 'px-2', step: 2, targets: ['G05'], signal: { G05: -1 }, clueDir: 1, concept: '불확실성이 걷히는 것만으로도 주가가 오를 수 있습니다.',
      headline: '피노벡 주주총회, 이사 선임 표 대결 임박', facts: '2대 주주가 이사 3명을 새로 뽑자는 안건을 냈습니다.', expectation: '시장은 소송으로 분쟁이 길어질 것으로 봅니다.', remaining: '표 대결 결과와 승복 여부', clue: '주주에게 투표 방향을 조언하는 의결권 자문사 2곳이 모두 같은 쪽 손을 들어 줬습니다.',
      outcomes: [
        { id: 'settled', weight: 65, verdict: 'up', actual: '큰 표 차이로 결론, 양측 승복', gap: '걱정보다 빨리 정리', label: '경영권 분쟁 조기 정리', previousBp: 450, impacts: [{ code: 'G05', bp: 320, reason: '불확실성이 사라짐' }] },
        { id: 'lawsuit', weight: 35, verdict: 'meet', actual: '근소한 차이로 결론, 소송 제기', gap: '걱정대로 분쟁 장기화', label: '분쟁이 소송으로 번짐', previousBp: -600, impacts: [{ code: 'G05', bp: 0, reason: '경영 공백 우려' }] }
      ] },
    { id: 'px-3', step: 3, targets: ['G05'], signal: { G05: 1 }, clueDir: -1, concept: '확장 계획은 좋은 소식이지만, 돈을 주주에게서 마련하면 지분 희석이 따라옵니다.',
      headline: '피노벡 새 경영진, 공연장 2곳 확장 계획 발표', facts: '분쟁이 끝난 뒤 첫 사업 계획입니다.', expectation: '시장은 주식 수를 늘리지 않고 확장 자금을 마련할 것으로 봅니다.', remaining: '확장 자금을 어떻게 마련할지', clue: '새 경영진이 “필요하면 주주들에게 자금을 요청하겠다”고 말했습니다.',
      outcomes: [
        { id: 'loan', weight: 30, verdict: 'meet', actual: '장기 대출로 자금 마련', gap: '기대대로 지분 희석 없음', label: '대출로 확장 자금 마련', previousBp: 500, impacts: [{ code: 'G05', bp: 0, reason: '희석 없이 성장 계획 확정' }] },
        { id: 'rights', weight: 70, verdict: 'down', actual: '유상증자로 자금 마련', gap: '기대와 달리 새 주식 발행', label: '확장 위해 유상증자', previousBp: -500, impacts: [{ code: 'G05', bp: -350, reason: '주식 수가 늘어 1주의 몫이 줄어듦' }] }
      ] }
  ] },
  { id: 'credit', title: '타르멜 신용등급 사건', stages: [
    { id: 'cr-1', step: 1, targets: ['G06'], signal: { G06: -1 }, clueDir: 1, concept: '신용등급이 내려가면 회사가 돈을 빌릴 때 이자를 더 내야 합니다.',
      headline: '신용평가사, 타르멜 신용등급 하향 검토', facts: '해외 설비 투자로 빚이 크게 늘었습니다.', expectation: '시장은 신용등급이 한 단계 내려갈 것으로 봅니다.', remaining: '등급 결정', clue: '타르멜이 지난달 해외 설비 지분 일부를 팔아 빚의 30%를 갚았다고 공시했습니다.',
      outcomes: [
        { id: 'keep', weight: 65, verdict: 'up', actual: '신용등급 유지', gap: '걱정보다 좋은 결과', label: '신용등급 유지', previousBp: 400, impacts: [{ code: 'G06', bp: 280, reason: '이자 부담 걱정이 사라짐' }] },
        { id: 'down', weight: 35, verdict: 'meet', actual: '신용등급 한 단계 하락', gap: '걱정이 현실이 됨', label: '신용등급 하락', previousBp: -550, impacts: [{ code: 'G06', bp: 0, reason: '빚의 30%를 갚았어도 남은 빚이 있어요. 등급 하락이 확정돼 앞으로 이자 부담이 커질 수 있어요.' }] }
      ] },
    { id: 'cr-2', step: 2, targets: ['G06'], signal: { G06: 1 }, clueDir: -1, concept: '회사채 금리는 회사가 빚을 낼 때 치르는 값입니다. 시장 분위기에 따라 같은 회사도 금리가 달라집니다.',
      headline: '타르멜, 설비 교체 자금 위해 회사채 발행 추진', facts: '오래된 정수 설비를 교체할 자금입니다.', expectation: '시장은 연 3%대 낮은 금리로 발행된다고 봅니다.', remaining: '실제 발행 금리', clue: '같은 등급 회사들이 이번 달 사려는 사람이 부족해 금리를 올려 발행했습니다.',
      outcomes: [
        { id: 'cheap', weight: 30, verdict: 'meet', actual: '연 3.2%로 발행', gap: '기대대로 낮은 금리', label: '낮은 금리로 회사채 발행', previousBp: 350, impacts: [{ code: 'G06', bp: 0, reason: '이자 비용이 적어 배당 여력 유지' }] },
        { id: 'costly', weight: 70, verdict: 'down', actual: '연 4.6%로 발행', gap: '기대보다 1%p 넘게 높은 금리', label: '높은 금리로 회사채 발행', previousBp: -300, impacts: [{ code: 'G06', bp: -210, reason: '이자 비용이 늘어 배당 여력 감소' }] }
      ] },
    { id: 'cr-3', step: 3, targets: ['G06'], signal: { G06: 1 }, clueDir: 1, concept: '장기 관리 계약은 매출이 오래 이어져 방어주의 힘이 됩니다.',
      headline: '지자체, 물 재이용 설비 장기 관리 입찰 결과 발표', facts: '3개 지역의 10년 관리 계약입니다.', expectation: '시장은 타르멜이 3곳 중 1곳을 딸 것으로 봅니다.', remaining: '낙찰받은 지역 수', clue: '경쟁사 한 곳이 입찰 서류 미비로 탈락했다는 지자체 공고가 나왔습니다.',
      outcomes: [
        { id: 'two', weight: 65, verdict: 'up', actual: '3곳 중 2곳 낙찰', gap: '기대보다 1곳 많음', label: '장기 관리 계약 2곳 수주', impacts: [{ code: 'G06', bp: 500, reason: '10년 매출이 늘어남' }] },
        { id: 'none', weight: 35, verdict: 'down', actual: '한 곳도 낙찰받지 못함', gap: '기대보다 1곳 적음', label: '장기 관리 입찰 전패', impacts: [{ code: 'G06', bp: -600, reason: '기대한 장기 매출이 사라짐' }] }
      ] }
  ] },
  { id: 'correction', title: '누바칸 정정 공시 사건', stages: [
    { id: 'co-1', step: 1, targets: ['G01'], signal: { G01: 1 }, clueDir: -1, concept: '공시는 본문뿐 아니라 첨부된 조건까지 읽어야 합니다. 내용이 바뀌면 정정 공시가 나옵니다.',
      headline: '누바칸, 해외 공급 계약 공시 “계약 금액 500억 원”', facts: '회사 연 매출의 40%에 해당하는 규모입니다.', expectation: '시장은 500억 원이 확정된 금액이라고 봅니다.', remaining: '계약서의 세부 조건', clue: '공시 첨부 서류에 “최종 금액은 시험 납품 뒤 확정”이라는 문구가 있습니다.',
      outcomes: [
        { id: 'firm', weight: 30, verdict: 'meet', actual: '500억 원 전액 확정 계약', gap: '기대대로', label: '공급 계약 전액 확정', previousBp: 600, impacts: [{ code: 'G01', bp: 0, reason: '큰 매출이 확정됨' }] },
        { id: 'revise', weight: 70, verdict: 'down', actual: '정정 공시: 확정 200억 원, 나머지 300억 원은 고객 선택(옵션)', gap: '확정 금액이 기대의 40%', label: '정정 공시로 계약 금액 축소', previousBp: -400, impacts: [{ code: 'G01', bp: -280, reason: '확정 매출이 생각보다 작음' }] }
      ] },
    { id: 'co-2', step: 2, targets: ['G01'], signal: { G01: -1 }, clueDir: 1, concept: '실망 뒤에는 계약이 실제로 이행되는지가 다음 재료가 됩니다.',
      headline: '누바칸, 해외 시험 납품 일정 공개', facts: '해외 고객사에 첫 물량을 보냅니다.', expectation: '시장은 시험 납품 후 일부 보완을 거쳐야 승인될 것으로 봅니다.', remaining: '시험 납품 통과 여부', clue: '고객사 현지 공장이 누바칸 모듈 설치 공사를 이미 시작했습니다.',
      outcomes: [
        { id: 'pass', weight: 65, verdict: 'up', actual: '시험 납품 통과', gap: '의심보다 좋은 결과', label: '해외 시험 납품 통과', impacts: [{ code: 'G01', bp: 550, reason: '계약 이행에 대한 의심이 걷힘' }] },
        { id: 'fail', weight: 35, verdict: 'down', actual: '현지 기준 미달로 재시험', gap: '의심이 커짐', label: '해외 시험 납품 재시험', impacts: [{ code: 'G01', bp: -650, reason: '확정 금액마저 늦어질 우려' }] }
      ] },
    { id: 'co-3', step: 3, targets: ['G01'], signal: { G01: 1 }, clueDir: 1, concept: '선택(옵션) 물량은 고객 사정에 달려 있습니다. 고객의 계획을 보면 힌트가 있습니다.',
      headline: '누바칸 해외 고객사, 옵션 물량 행사 여부 발표 예정', facts: '남은 300억 원어치는 고객사가 선택합니다.', expectation: '시장은 절반인 150억 원만 행사된다고 봅니다.', remaining: '옵션 행사 규모', clue: '고객사가 내년 설치 지역을 두 배로 늘린다고 발표했습니다.',
      outcomes: [
        { id: 'full', weight: 65, verdict: 'up', actual: '옵션 300억 원 전부 행사', gap: '기대의 두 배', label: '옵션 물량 전부 행사', impacts: [{ code: 'G01', bp: 600, reason: '처음 공시한 500억 원이 결국 채워짐' }] },
        { id: 'none', weight: 35, verdict: 'down', actual: '옵션 행사 보류', gap: '기대한 150억 원도 없음', label: '옵션 행사 보류', impacts: [{ code: 'G01', bp: -700, reason: '추가 매출 기대가 사라짐' }] }
      ] }
  ] },
  { id: 'theme', title: '가상 공연 테마주 사건', stages: [
    { id: 'th-1', step: 1, targets: ['G05'], signal: { G05: 1 }, clueDir: -1, concept: '테마주는 실적보다 이야기로 움직입니다. 회사의 실제 사업과 맞는지 확인해야 합니다.',
      headline: '“가상 공연이 뜬다” 피노벡, 가상 공연 테마주로 묶여 급등', facts: '사흘 동안 주가가 크게 올랐습니다. 회사는 가상 공연 사업을 발표한 적이 없습니다.', expectation: '시장은 가상 공연 사업을 검토하는 단계로 봅니다.', remaining: '회사의 공식 입장', clue: '피노벡 사업보고서에 따르면 매출의 95%가 오프라인 공연장 대관과 티켓입니다.',
      outcomes: [
        { id: 'noplan', weight: 65, verdict: 'down', actual: '회사 “가상 공연 사업 계획 없음”', gap: '테마 기대에 실체가 없음', label: '테마 기대 공식 부인', impacts: [{ code: 'G05', bp: -700, reason: '매출 대부분이 오프라인에서 나오는 상황에서 회사가 새 사업 계획도 부인해 기대가 꺾였어요.' }] },
        { id: 'pilot', weight: 35, verdict: 'up', actual: '가상 공연 시범 사업 발표', gap: '기대 일부가 사실로', label: '가상 공연 시범 사업 발표', impacts: [{ code: 'G05', bp: 600, reason: '기존 매출은 대부분 오프라인이지만 새 사업은 시범 운영까지 발표해 검토 단계를 넘어섰어요.' }] }
      ] },
    { id: 'th-2', step: 2, targets: ['G05'], signal: { G05: -1 }, clueDir: 1, concept: '테마가 식은 뒤에는 본업 실적이 주가를 받쳐 주는지가 중요합니다.',
      headline: '테마 열기 식으며 피노벡 거래량 급감', facts: '거래량이 최고치의 5분의 1로 줄었습니다.', expectation: '시장은 매출 전망이 5% 오를 것으로 봅니다.', remaining: '본업 실적이 받쳐 줄지', clue: '다음 달 공연 예매율이 지난해보다 15% 높습니다.',
      outcomes: [
        { id: 'support', weight: 65, verdict: 'up', actual: '공연 예매 호조로 매출 전망 10% 상향', gap: '걱정보다 탄탄한 본업', label: '본업이 주가를 받침', impacts: [{ code: 'G05', bp: 450, reason: '예매 호조가 매출 전망을 끌어올렸어요. 상향 폭은 기대한 5%의 두 배였어요.' }] },
        { id: 'slide', weight: 35, verdict: 'down', actual: '예매 취소가 늘어 매출 전망 유지', gap: '받쳐 줄 재료가 없음', label: '테마 이후 계속 하락', impacts: [{ code: 'G05', bp: -500, reason: '예매율이 높아도 취소가 늘면 매출로 이어지지 않아요. 기대한 5% 상향은 없었어요.' }] }
      ] },
    { id: 'th-3', step: 3, targets: ['G05'], signal: { G05: 1 }, clueDir: -1, concept: '새 테마가 생겨도 회사와 실제로 연결되는지 다시 확인해야 합니다.',
      headline: '새 테마 “공연 관광” 등장, 피노벡 다시 거론', facts: '외국인 관광객이 늘며 공연 관광 관련주가 주목받습니다.', expectation: '시장은 외국인 관객 비중을 5%로 보고, 관련 투자는 어렵다고 봅니다.', remaining: '외국인 관객 비중과 외국어 서비스 투자 여부', clue: '피노벡 공연장은 한국어 공연만 하고 외국어 자막 설비가 없습니다.',
      outcomes: [
        { id: 'fade', weight: 70, verdict: 'down', actual: '외국인 관객 비중 2%', gap: '테마와 실제가 다름', label: '공연 관광 테마 무관', impacts: [{ code: 'G05', bp: -400, reason: '외국어 자막이 없는 상황에서 실제 외국인 관객 비중은 기대한 5%보다 낮았어요.' }] },
        { id: 'real', weight: 30, verdict: 'up', actual: '외국어 자막 설비 도입 발표', gap: '테마에 맞춘 준비 시작', label: '공연 관광 준비 발표', impacts: [{ code: 'G05', bp: 450, reason: '지금은 자막 설비가 없지만 새로 도입하겠다고 발표해 외국인 관객을 늘릴 길이 열렸어요.' }] }
      ] }
  ] },
  { id: 'turnaround', title: '도르넴 흑자 전환 사건', stages: [
    { id: 'ta-1', step: 1, targets: ['G03'], signal: { G03: 1 }, clueDir: 1, concept: '적자를 내던 회사가 이익을 내기 시작하는 것을 흑자 전환이라고 합니다. 기대가 이미 크면 오름 폭은 작습니다.',
      headline: '도르넴, 3분기 연속 적자 끝내고 흑자 전환 기대', facts: '운임 인상과 적자 노선 정리를 마쳤습니다.', expectation: '시장은 영업이익 20억 원으로 흑자 전환을 기대합니다.', remaining: '실제 영업이익', clue: '경쟁사 2곳의 같은 분기 운임 수입이 15% 늘었습니다.',
      outcomes: [
        { id: 'beat', weight: 65, verdict: 'up', actual: '영업이익 30억 원으로 흑자 전환', gap: '기대보다 10억 원 많음', label: '기대 넘는 흑자 전환', impacts: [{ code: 'G03', bp: 450, reason: '흑자 전환 확인. 기대가 이미 반영돼 오름 폭은 제한' }] },
        { id: 'miss', weight: 35, verdict: 'down', actual: '영업손실 5억 원으로 적자 지속', gap: '기대한 흑자 전환 실패', label: '흑자 전환 실패', impacts: [{ code: 'G03', bp: -800, reason: '흑자 전환 기대가 무너짐' }] }
      ] },
    { id: 'ta-2', step: 2, targets: ['G03'], signal: { G03: 1 }, clueDir: -1, concept: '회사가 내놓는 실적 전망(가이던스)이 기대보다 낮으면, 좋은 실적 뒤에도 주가가 내릴 수 있습니다.',
      headline: '도르넴, 내년 실적 전망 발표 예정', facts: '흑자 전환 뒤 처음 내는 전망입니다.', expectation: '시장은 내년 영업이익이 두 배로 는다고 봅니다.', remaining: '회사가 내놓을 전망치', clue: '도르넴 재무 담당 임원이 “내년은 차량 교체 비용이 크다”고 말했습니다.',
      outcomes: [
        { id: 'high', weight: 35, verdict: 'meet', actual: '내년 영업이익 두 배 전망', gap: '기대대로', label: '자신감 있는 실적 전망', previousBp: 600, impacts: [{ code: 'G03', bp: 0, reason: '성장이 이어진다는 확인' }] },
        { id: 'low', weight: 65, verdict: 'down', actual: '내년 영업이익 20% 증가 전망', gap: '기대한 두 배에 크게 못 미침', label: '보수적인 실적 전망', previousBp: -550, impacts: [{ code: 'G03', bp: -380, reason: '기대한 성장 속도가 꺾임' }] }
      ] },
    { id: 'ta-3', step: 3, targets: ['G03'], signal: { G03: -1 }, clueDir: 1, concept: '같은 비용도 한꺼번에 내는지 나눠 내는지에 따라 이익에 주는 충격이 다릅니다.',
      headline: '도르넴, 냉장 차량 교체 계획 확정 공시 예정', facts: '낡은 냉장 차량 200대를 바꿔야 합니다.', expectation: '시장은 교체 비용이 내년 이익을 대부분 잡아먹는다고 걱정합니다.', remaining: '교체 방식', clue: '도르넴이 차량을 사지 않고 빌려 쓰는(리스) 계약을 협의 중이라는 보도가 나왔습니다.',
      outcomes: [
        { id: 'lease', weight: 65, verdict: 'up', actual: '차량을 빌려 쓰는 리스 계약 체결', gap: '걱정보다 한 번에 드는 비용이 작음', label: '리스로 교체 비용 분산', previousBp: 500, impacts: [{ code: 'G03', bp: 350, reason: '비용을 여러 해로 나눠 냄' }] },
        { id: 'buy', weight: 35, verdict: 'meet', actual: '차량 200대 일시 구매', gap: '걱정대로 큰 비용', label: '차량 일시 구매', previousBp: -500, impacts: [{ code: 'G03', bp: 0, reason: '내년 이익이 크게 줄어듦' }] }
      ] }
  ] },
  { id: 'orbit', title: '위성 발사 사건', stages: [
    { id: 'sp-1', step: 1, targets: ['G31'], signal: { G31: 1 }, clueDir: -1, concept: '일정이 잡혔다는 소식과 일정대로 됐다는 소식은 다릅니다.',
      headline: '레오링크, 통신 위성 6기 추가 발사 일정 공개', facts: '발사체 업체와 계약을 마치고 발사장을 예약했습니다.', expectation: '시장은 6기 모두 이번 분기에 올라간다고 봅니다.', remaining: '발사장 날씨와 발사체 점검 결과', clue: '발사장 지역에 2주 연속 강풍 예보가 나왔습니다.',
      outcomes: [
        { id: 'on-time', weight: 35, verdict: 'meet', actual: '6기 모두 예정대로 발사', gap: '기대대로 일정 유지', label: '발사 일정 준수', previousBp: 520, impacts: [{ code: 'G31', bp: 0, reason: '서비스 지역이 넓어지는 시점이 확정됨' }, { code: 'G35', bp: 180, reason: '발사 지상 설비 가동 증가' }] },
        { id: 'postponed', weight: 65, verdict: 'down', actual: '강풍으로 발사가 다음 분기로 2주 연기', gap: '기대한 분기 안에 발사하지 못함', label: '발사 연기', previousBp: -600, impacts: [{ code: 'G31', bp: -420, reason: '서비스 시작이 밀려 매출 인식도 늦어짐' }, { code: 'G35', bp: -200, reason: '발사장 일정이 비게 됨' }] }
      ] },
    { id: 'sp-2', step: 2, targets: ['G31', 'G32'], signal: { G31: -1 }, clueDir: 1, concept: '나쁜 소식도 크기를 확인하면 공포가 줄어들 수 있습니다.',
      headline: '레오링크 위성 2기, 궤도 안착 신호 지연', facts: '올라간 위성 2기의 교신 확인이 늦어지고 있습니다.', expectation: '시장은 한 기는 정상이고 다른 한 기는 교신 복구에 한 달 걸린다고 봅니다.', remaining: '지상국이 신호를 잡는지 여부', clue: '지상국 운영사가 “예비 안테나로 신호를 잡았다”고 밝혔습니다.',
      outcomes: [
        { id: 'sp-recovered', weight: 70, verdict: 'up', actual: '2기 모두 교신 정상 확인', gap: '걱정보다 좋은 결과', label: '교신 정상', impacts: [{ code: 'G31', bp: 600, reason: '위성 손실 걱정이 걷힘' }, { code: 'G32', bp: 160, reason: '예비 안테나 수요가 확인됨' }] },
        { id: 'sp-lost', weight: 30, verdict: 'down', actual: '위성 1기 통신 두절', gap: '복구를 기대했지만 위성 한 기를 잃음', label: '위성 1기 상실', impacts: [{ code: 'G31', bp: -700, reason: '예비 안테나로 신호를 잡았어도 교신이 계속된다는 보장은 없어요. 위성 한 기를 다시 올려야 해요.' }, { code: 'G32', bp: -120, reason: '지상국 운용 물량 감소' }] }
      ] },
    { id: 'sp-3', step: 3, targets: ['G31'], signal: { G31: 1 }, clueDir: 1, concept: '계약이 확정돼도 규모가 기대와 다르면 주가는 다르게 움직입니다.',
      headline: '레오링크, 선박용 통신 요금제 공급 계약 공시 예정', facts: '계약 체결은 확정됐고 적용 선박 수만 남았습니다.', expectation: '시장 기대치는 4천 척입니다.', remaining: '실제 계약 척수', clue: '항만 공사 자료에 올해 장비를 다는 선박이 5천 척으로 적혀 있습니다.',
      outcomes: [
        { id: 'sp-big', weight: 55, verdict: 'up', actual: '계약 5천 척', gap: '기대보다 1천 척 많음', label: '기대를 넘은 계약', impacts: [{ code: 'G31', bp: 620, reason: '기대 4천 척을 25% 넘김' }, { code: 'G33', bp: 220, reason: '선박용 안테나 수요 증가' }] },
        { id: 'sp-meet', weight: 20, verdict: 'meet', actual: '계약 4천 척', gap: '기대와 같음', label: '기대에 부합', previousBp: 120, impacts: [{ code: 'G31', bp: 0, reason: '이미 주가에 반영된 규모' }] },
        { id: 'sp-short', weight: 25, verdict: 'down', actual: '계약 2천5백 척', gap: '기대 4천 척보다 1천5백 척 적음', label: '기대에 못 미친 계약', impacts: [{ code: 'G31', bp: -520, reason: '계약은 땄지만 기대의 60%대에 그침' }, { code: 'G33', bp: -150, reason: '안테나 주문도 함께 줄어듦' }] }
      ] }
  ] },
  { id: 'vertifarm', title: '수직농장 전기요금 사건', stages: [
    { id: 'fa-1', step: 1, targets: ['G36'], signal: { G36: 1 }, clueDir: -1, concept: '계약을 맺었다는 사실보다 기간과 단가가 중요할 때가 있습니다.',
      headline: '그로벤 수직농장, 대형 급식업체와 공급 협의', facts: '시범 납품을 마치고 본계약을 협의하고 있습니다.', expectation: '시장은 1년짜리 계약이 바로 맺어진다고 봅니다.', remaining: '계약 기간과 단가', clue: '급식업체가 올해부터 분기 단위 계약을 우선하는 방안을 검토하고 있습니다.',
      outcomes: [
        { id: 'fa-yearly', weight: 35, verdict: 'meet', actual: '1년 공급 계약 체결', gap: '기대대로 장기 계약', label: '1년 계약 체결', previousBp: 560, impacts: [{ code: 'G36', bp: 0, reason: '분기 계약을 검토했지만 실제로는 1년치 매출을 확보해 불확실성이 줄었어요.' }] },
        { id: 'fa-quarterly', weight: 65, verdict: 'down', actual: '분기 단위 계약으로 체결', gap: '기대한 1년이 아니라 3개월', label: '분기 계약에 그침', previousBp: -600, impacts: [{ code: 'G36', bp: -420, reason: '분기마다 다시 협상해야 해 매출이 불안정해짐' }, { code: 'G40', bp: -150, reason: '수확 자동화 투자도 미뤄짐' }] }
      ] },
    { id: 'fa-2', step: 2, targets: ['G36', 'G38'], signal: { G36: -1 }, clueDir: 1, concept: '같은 비용 뉴스도 미리 대비한 회사에는 덜 아픕니다.',
      headline: '전기요금 인상에 실내 농장 비용 부담 우려', facts: '수직농장은 조명과 공조에 쓰는 전기가 원가의 큰 몫입니다.', expectation: '시장은 마진이 크게 줄 것으로 봅니다.', remaining: '전력을 아낀 만큼 요금 인상 부담도 줄어들지 여부', clue: '회사가 지난 분기 보고서에서 조명을 바꿔 전력 사용을 18% 줄였다고 밝혔습니다.',
      outcomes: [
        { id: 'fa-offset', weight: 70, verdict: 'up', actual: '전력 절감으로 마진 방어', gap: '걱정보다 작은 타격', label: '비용 부담 방어', previousBp: 600, impacts: [{ code: 'G36', bp: 420, reason: '전력 사용량을 18% 줄인 덕분에 요금 인상분을 흡수해 예상보다 마진을 잘 지켰어요.' }, { code: 'G38', bp: 280, reason: '절전 조명 교체 수요가 확인됨' }] },
        { id: 'fa-hit', weight: 30, verdict: 'meet', actual: '마진 큰 폭 감소', gap: '걱정이 현실이 됨', label: '마진 감소', previousBp: -700, impacts: [{ code: 'G36', bp: 0, reason: '전력 사용량을 18% 줄여도 요금 인상분을 다 상쇄하지 못했어요. 예상대로 마진이 크게 줄었어요.' }, { code: 'G38', bp: -150, reason: '농장들이 설비 투자를 미룸' }] }
      ] },
    { id: 'fa-3', step: 3, targets: ['G36'], signal: { G36: 1 }, clueDir: 1, concept: '가동률은 공장을 가진 회사의 이익을 크게 좌우합니다.',
      headline: '그로벤, 새 농장 2곳 가동률 공개 예정', facts: '두 곳 모두 이번 달에 문을 열었습니다.', expectation: '시장 기대치는 가동률 70%입니다.', remaining: '실제 가동률', clue: '구인 공고에 3교대 인력을 모두 채웠다는 내용이 올라왔습니다.',
      outcomes: [
        { id: 'fa-high', weight: 55, verdict: 'up', actual: '가동률 85%', gap: '기대보다 15%p 높음', label: '기대를 넘은 가동률', impacts: [{ code: 'G36', bp: 600, reason: '3교대 인력에 이어 실제 가동률도 85%로 확인돼 고정비를 내고 남는 몫이 늘었어요.' }, { code: 'G37', bp: 180, reason: '양액 제어 장비 추가 발주' }] },
        { id: 'fa-meet', weight: 20, verdict: 'meet', actual: '가동률 70%', gap: '기대와 같음', label: '기대에 부합', previousBp: 100, impacts: [{ code: 'G36', bp: 0, reason: '인력은 다 채웠지만 가동률은 예상한 70%였어요. 생산 규모는 이미 기대에 반영돼 있었어요.' }] },
        { id: 'fa-low', weight: 25, verdict: 'down', actual: '가동률 45%', gap: '기대 70%보다 25%p 낮음', label: '기대에 못 미친 가동률', impacts: [{ code: 'G36', bp: -520, reason: '3교대 인력을 채운 것과 실제 가동 시간은 달라요. 가동률은 45%에 그쳐 고정비 부담이 커졌어요.' }] }
      ] }
  ] },
  { id: 'carebot', title: '돌봄 로봇 시범사업 사건', stages: [
    { id: 'ca-1', step: 1, targets: ['G41'], signal: { G41: 1 }, clueDir: -1, concept: '시범사업과 본사업은 돈이 들어오는 시점이 다릅니다.',
      headline: '케어민 보행보조, 요양시설 시범사업 대상 선정', facts: '전국 시설 20곳에 장비를 넣기로 했습니다.', expectation: '시장은 내년에 본사업 예산이 잡힐 것으로 봅니다.', remaining: '본사업 예산이 잡히는 시점', clue: '예산안 설명자료에 본사업은 내후년부터로 적혀 있습니다.',
      outcomes: [
        { id: 'ca-soon', weight: 35, verdict: 'meet', actual: '내년 본사업 예산 편성', gap: '기대대로 내년 본사업 추진', label: '본사업 조기 편성', previousBp: 540, impacts: [{ code: 'G41', bp: 0, reason: '매출이 잡히는 시점이 앞당겨짐' }, { code: 'G45', bp: 160, reason: '돌봄 연계 수요도 함께 늘어남' }] },
        { id: 'ca-later', weight: 65, verdict: 'down', actual: '본사업은 내후년으로', gap: '기대보다 1년 늦음', label: '본사업 지연', previousBp: -580, impacts: [{ code: 'G41', bp: -410, reason: '시범사업 물량만으로는 적자를 메우기 어려움' }] }
      ] },
    { id: 'ca-2', step: 2, targets: ['G41', 'G43'], signal: { G41: -1 }, clueDir: 1, concept: '같은 점검 지적도 범위를 확인해야 크기를 알 수 있습니다.',
      headline: '케어민 로봇 안전 점검 지적, 납품 일시 중단', facts: '점검에서 잠금장치 부품 한 가지가 지적됐습니다.', expectation: '시장은 납품분 중 일부만 회수할 것으로 봅니다.', remaining: '지적 사항의 범위', clue: '예비 점검에서는 해당 부품만 바꾸면 될 것으로 봤습니다. 다른 제품도 조사 중입니다.',
      outcomes: [
        { id: 'ca-minor', weight: 70, verdict: 'up', actual: '부품 교체로 납품 재개', gap: '걱정보다 가벼운 조치', label: '부품 교체로 마무리', impacts: [{ code: 'G41', bp: 620, reason: '전량 회수 걱정이 걷힘' }, { code: 'G43', bp: 140, reason: '안전 점검용 측정 장비 수요 증가' }] },
        { id: 'ca-recall', weight: 30, verdict: 'down', actual: '나간 물량 전량 회수', gap: '일부 회수 예상과 달리 전량 회수', label: '전량 회수', impacts: [{ code: 'G41', bp: -720, reason: '회수 비용과 신뢰 손상' }, { code: 'G43', bp: -200, reason: '같은 시설 납품 일정이 함께 밀림' }] }
      ] },
    { id: 'ca-3', step: 3, targets: ['G41'], signal: { G41: 1 }, clueDir: 1, concept: '협력사가 준비한 물량은 계약 규모를 먼저 알려 주는 선행 지표입니다.',
      headline: '케어민, 재활병원 공급 계약 규모 공시 예정', facts: '계약 체결은 확정됐고 공급 대수만 남았습니다.', expectation: '시장 기대치는 300대입니다.', remaining: '실제 공급 대수', clue: '부품 협력사의 출하 계획이 400대 분량으로 잡혔습니다.',
      outcomes: [
        { id: 'ca-over', weight: 55, verdict: 'up', actual: '공급 400대', gap: '기대보다 100대 많음', label: '기대를 넘은 공급', impacts: [{ code: 'G41', bp: 580, reason: '기대 300대를 33% 넘김' }, { code: 'G44', bp: 200, reason: '재활 기기도 함께 들어감' }] },
        { id: 'ca-meet', weight: 20, verdict: 'meet', actual: '공급 300대', gap: '기대와 같음', label: '기대에 부합', previousBp: 110, impacts: [{ code: 'G41', bp: 0, reason: '이미 주가에 반영된 규모' }] },
        { id: 'ca-under', weight: 25, verdict: 'down', actual: '공급 150대', gap: '기대 300대의 절반', label: '기대에 못 미친 공급', impacts: [{ code: 'G41', bp: -500, reason: '병원 예산 사정으로 물량이 줄어듦' }] }
      ] }
  ] },
  { id: 'remetal', title: '폐금속 가격 사건', stages: [
    { id: 're-1', step: 1, targets: ['G46', 'G50'], signal: { G46: 1 }, clueDir: -1, concept: '설비를 늘려도 파는 값이 내리면 이익은 늘지 않습니다.',
      headline: '리메탈 정련, 폐배터리 처리 설비 증설 발표', facts: '내년까지 처리량을 두 배로 늘린다고 밝혔습니다.', expectation: '시장은 금속 가격이 반등하고 늘린 설비가 바로 꽉 찬다고 봅니다.', remaining: '회수한 금속을 파는 가격', clue: '금속 시황표에 회수 금속 가격이 석 달째 내리막으로 나옵니다.',
      outcomes: [
        { id: 're-firm', weight: 35, verdict: 'meet', actual: '금속 가격 반등, 증설분 조기 가동', gap: '기대대로 물량과 값이 함께 늘어남', label: '증설 효과 조기 반영', previousBp: 520, impacts: [{ code: 'G46', bp: 0, reason: '석 달간 내리던 금속 가격이 반등했고 늘린 설비도 일찍 가동해 판매 단가와 처리량이 함께 늘었어요.' }, { code: 'G50', bp: 280, reason: '폐배터리 회수 물량 증가' }] },
        { id: 're-weak', weight: 65, verdict: 'down', actual: '금속 가격 약세 지속', gap: '물량은 늘어도 값이 받쳐 주지 않음', label: '금속 가격 약세', previousBp: -600, impacts: [{ code: 'G46', bp: -420, reason: '석 달째 이어진 가격 약세가 계속돼 설비를 늘려도 판매 단가가 기대에 못 미쳤어요.' }, { code: 'G50', bp: -300, reason: '회수 단가도 함께 내림' }] }
      ] },
    { id: 're-2', step: 2, targets: ['G46'], signal: { G46: -1 }, clueDir: 1, concept: '멈춘 기간이 얼마나 되는지가 손실의 크기를 정합니다.',
      headline: '리메탈 공장 가동 중단, 정련로 설비 사고', facts: '정련로 한 기가 멈춰 섰습니다.', expectation: '시장은 이번 분기 내내 멈춘다고 봅니다.', remaining: '수리에 걸리는 기간', clue: '설비 제작사가 교체 부품 재고를 가지고 있다고 알렸습니다.',
      outcomes: [
        { id: 're-quick', weight: 70, verdict: 'up', actual: '2주 만에 가동 재개', gap: '걱정보다 훨씬 짧음', label: '빠른 수리', previousBp: 580, impacts: [{ code: 'G46', bp: 410, reason: '분기 생산 차질이 작게 끝남' }, { code: 'G47', bp: 150, reason: '교체 설비 발주 증가' }] },
        { id: 're-long', weight: 30, verdict: 'meet', actual: '분기 내내 가동 중단', gap: '걱정이 현실이 됨', label: '장기 가동 중단', previousBp: -700, impacts: [{ code: 'G46', bp: 0, reason: '고정비는 그대로 나가는데 생산이 멈춤' }] }
      ] },
    { id: 're-3', step: 3, targets: ['G46', 'G49'], signal: { G46: 1 }, clueDir: 1, concept: '장기 계약은 매출을 오래 고정해 주어 가치가 다릅니다.',
      headline: '리메탈, 회수 금속 장기 공급 계약 공시 예정', facts: '계약 체결은 확정됐고 기간과 물량만 남았습니다.', expectation: '시장 기대치는 2년 계약입니다.', remaining: '계약 기간', clue: '상대 회사 사업보고서에 5년치 원료 확보 계획이 적혀 있습니다.',
      outcomes: [
        { id: 're-long5', weight: 55, verdict: 'up', actual: '5년 장기 공급 계약', gap: '기대보다 3년 긺', label: '기대를 넘은 장기 계약', impacts: [{ code: 'G46', bp: 600, reason: '매출이 5년치로 묶임' }, { code: 'G49', bp: 200, reason: '희귀 합금 회수 물량도 함께 늘어남' }] },
        { id: 're-meet2', weight: 20, verdict: 'meet', actual: '2년 공급 계약', gap: '기대와 같음', label: '기대에 부합', previousBp: 120, impacts: [{ code: 'G46', bp: 0, reason: '이미 주가에 반영된 기간' }] },
        { id: 're-short1', weight: 25, verdict: 'down', actual: '1년 공급 계약', gap: '기대 2년의 절반', label: '기대에 못 미친 계약', impacts: [{ code: 'G46', bp: -520, reason: '내년에 다시 협상해야 함' }] }
      ] }
  ] },
  { id: 'chipline', title: '산업용 제어 칩 양산 사건', stages: [
    { id: 'chip-1', step: 1, targets: ['G51'], signal: { G51: 1 }, clueDir: -1, concept: '시제품이 통과한 검사와 대량 생산 성과는 별개입니다.',
      headline: '레브칸 새 제어 칩, 시제품 성능 검사 통과', facts: '연구실에서 만든 칩이 공장 기계 제어 시험을 통과했습니다.', expectation: '시장은 다음 달부터 10만 개씩 생산할 것으로 봅니다.', remaining: '실제 양산 가능 수량', clue: '시험 생산에서 나온 칩 세 개 중 하나는 추가 검사를 통과하지 못했습니다.',
      outcomes: [
        { id: 'chip-ready', weight: 35, verdict: 'up', actual: '생산 공정을 보완해 첫 달 12만 개 생산', gap: '기대보다 2만 개 많음', label: '초기 생산 목표 초과', impacts: [{ code: 'G51', bp: 480, reason: '계획보다 많은 칩을 납품할 수 있음' }] },
        { id: 'chip-low', weight: 65, verdict: 'down', actual: '첫 달 6만 개 생산', gap: '기대에 4만 개 못 미침', label: '양산 목표 미달', impacts: [{ code: 'G51', bp: -570, reason: '납품 수입이 줄고 불량을 고치는 비용이 듦' }] }
      ] },
    { id: 'chip-2', step: 2, targets: ['G51', 'G52'], signal: { G51: -1 }, clueDir: 1, concept: '비용이 드는 조치도 납품 차질을 줄이면 기대를 높일 수 있습니다.',
      headline: '레브칸, 출고 보류하고 검사 장비 교체', facts: '제어 칩 출고를 잠시 멈추고 포르델의 검사 장비를 들입니다.', expectation: '시장은 납품이 한 달 늦어진다고 봅니다.', remaining: '새 장비가 가동되기까지 걸리는 시간', clue: '포르델이 시험용 라인에서 설치를 마쳤습니다. 실제 생산 라인 연동은 남아 있습니다.',
      outcomes: [
        { id: 'chip-quick', weight: 70, verdict: 'up', actual: '열흘 만에 검사와 출고 재개', gap: '예상보다 약 20일 빠름', label: '출고 차질 축소', impacts: [{ code: 'G51', bp: 560, reason: '대기 중인 주문을 예정된 분기에 납품' }, { code: 'G52', bp: 160, reason: '후속 검사 장비 계약이 늘어남' }] },
        { id: 'chip-slow', weight: 30, verdict: 'down', actual: '설치 중 오류로 여섯 주 동안 출고 보류', gap: '예상보다 약 2주 느림', label: '출고 지연', impacts: [{ code: 'G51', bp: -620, reason: '납품 대금이 다음 분기로 밀림' }] }
      ] },
    { id: 'chip-3', step: 3, targets: ['G51'], signal: { G51: 1 }, clueDir: 1, concept: '계약 기간과 최소 발주량을 보면 매출을 더 구체적으로 예상할 수 있습니다.',
      headline: '레브칸 제어 칩, 자동화 설비에 채택', facts: '자동화 설비 제조사가 새 칩을 쓰기로 했습니다.', expectation: '시장은 1년간 30만 개 납품을 기대합니다.', remaining: '최소 발주량과 계약 기간', clue: '설비사가 새 칩을 넣은 생산 계획을 3년치로 잡았습니다.',
      outcomes: [
        { id: 'chip-long', weight: 65, verdict: 'up', actual: '3년간 해마다 35만 개 납품', gap: '기간과 연간 물량 모두 기대 초과', label: '장기 납품 확보', impacts: [{ code: 'G51', bp: 440, reason: '앞으로 3년치 납품량이 보장됨' }] },
        { id: 'chip-trial', weight: 35, verdict: 'down', actual: '1년간 20만 개만 납품', gap: '첫해 물량부터 기대에 못 미침', label: '계약 규모 실망', impacts: [{ code: 'G51', bp: -450, reason: '새 계약으로 늘어나는 매출이 예상보다 작음' }] }
      ] }
  ] },
  { id: 'cooplaunch', title: '협동 게임 출시 사건', stages: [
    { id: 'game-1', step: 1, targets: ['G56'], signal: { G56: 1 }, clueDir: -1, concept: '사전 등록 수가 높아도 출시 후 이용이 이어져야 매출을 기대할 수 있습니다.',
      headline: '루베칸 신작, 사전 등록 100만 명 돌파', facts: '협동 게임 신작에 100만 명이 사전 등록했습니다.', expectation: '시장은 출시 일주일 뒤에도 50만 명이 게임을 할 것으로 봅니다.', remaining: '출시 일주일 뒤 실제 이용자 수', clue: '마지막 공개 시험에서는 첫날 이용자 열 명 중 일곱 명이 일주일 안에 떠났습니다.',
      outcomes: [
        { id: 'game-stay', weight: 35, verdict: 'up', actual: '출시 일주일 뒤에도 60만 명 이용', gap: '기대보다 10만 명 많음', label: '출시 초반 이용자 유지', impacts: [{ code: 'G56', bp: 490, reason: '유료 추가 콘텐츠를 살 잠재 이용자가 늘어남' }] },
        { id: 'game-leave', weight: 65, verdict: 'down', actual: '출시 일주일 뒤 이용자 28만 명', gap: '기대보다 22만 명 적음', label: '이용자 이탈', impacts: [{ code: 'G56', bp: -580, reason: '사전 등록 열기가 실제 이용과 매출로 이어지지 않음' }] }
      ] },
    { id: 'game-2', step: 2, targets: ['G56', 'G57'], signal: { G56: -1 }, clueDir: 1, concept: '서비스 장애가 나도 해결 속도에 따라 이용자 이탈과 손실이 달라집니다.',
      headline: '루베칸 신작, 주말 접속 장애로 긴급 점검', facts: '접속 오류가 이어져 텔루반의 예비 서버를 투입합니다.', expectation: '시장은 주말 내내 접속이 어렵다고 봅니다.', remaining: '예비 서버가 오류를 해결할 수 있는지', clue: '별도로 운영하는 시험 서버에서는 같은 오류가 재현되지 않았습니다.',
      outcomes: [
        { id: 'game-fix', weight: 70, verdict: 'up', actual: '당일 예비 서버 투입 후 정상화', gap: '예상보다 하루 이상 빠름', label: '접속 장애 조기 해소', impacts: [{ code: 'G56', bp: 550, reason: '주말 이용자 이탈을 줄임' }, { code: 'G57', bp: 170, reason: '예비 서버 운영 계약을 연장함' }] },
        { id: 'game-down', weight: 30, verdict: 'down', actual: '월요일까지 접속 불안 지속', gap: '예상보다 복구가 늦음', label: '장애 장기화', impacts: [{ code: 'G56', bp: -650, reason: '환불과 이용자 이탈이 늘어남' }] }
      ] },
    { id: 'game-3', step: 3, targets: ['G56'], signal: { G56: 1 }, clueDir: 1, concept: '출시 지역이 늘어도 판매 조건에 따라 남는 몫이 다릅니다.',
      headline: '루베칸, 협동 게임 해외 출시 계약 발표 예정', facts: '해외 유통사가 현지 판매를 맡는 데 합의했습니다.', expectation: '시장은 두 지역 출시와 판매액에 따른 정산을 예상합니다.', remaining: '출시 지역 수와 최소 보장금', clue: '유통사가 네 지역의 번역과 판매 준비를 동시에 시작했습니다.',
      outcomes: [
        { id: 'game-wide', weight: 65, verdict: 'up', actual: '네 지역 출시와 최소 보장금 확정', gap: '두 지역이 더 열리고 최소 수입을 확보', label: '해외 출시 확대', impacts: [{ code: 'G56', bp: 430, reason: '판매 지역과 계약으로 보장된 수입이 늘어남' }] },
        { id: 'game-narrow', weight: 35, verdict: 'down', actual: '한 지역에서 먼저 출시하고 판매량으로만 정산', gap: '출시 지역이 기대보다 적음', label: '해외 출시 축소', impacts: [{ code: 'G56', bp: -430, reason: '초기 매출을 낼 시장이 작아짐' }] }
      ] }
  ] },
  /* ---- 2026-11 추가: 사건이 하나뿐이던 업종 6곳에 두 번째 사건 ---- */
  { id: 'satpartner', title: '위성 인터넷 제휴 사건', stages: [
    { id: 'sp2-1', step: 1, targets: ['G31'], signal: { G31: 1 }, clueDir: -1, concept: '제휴 소식은 우리 회사 혼자인지, 여럿 중 하나인지에 따라 값이 크게 다릅니다.',
      headline: '레오링크, 해외 통신사와 위성 인터넷 제휴 협상', facts: '해외 통신사와 서비스 제휴 협상이 막바지에 들어섰습니다.', expectation: '시장은 레오링크 혼자 3년 동안 독점으로 공급한다고 봅니다.', remaining: '독점 공급인지 여부', clue: '해외 통신사가 다른 위성 업체 2곳과도 시험 접속을 하고 있다고 밝혔습니다.',
      outcomes: [
        { id: 'sp2-only', weight: 35, verdict: 'meet', actual: '3년 독점 공급 계약', gap: '기대대로 혼자 공급', label: '독점 제휴', previousBp: 540, impacts: [{ code: 'G31', bp: 0, reason: '해외 가입자를 혼자 받게 됨' }, { code: 'G33', bp: 150, reason: '해외용 안테나 주문이 늘어남' }] },
        { id: 'sp2-shared', weight: 65, verdict: 'down', actual: '3개 업체가 나눠 공급', gap: '기대한 독점이 아니라 셋 중 하나', label: '공동 공급에 그침', previousBp: -580, impacts: [{ code: 'G31', bp: -410, reason: '공급 단가를 놓고 다른 업체와 경쟁해야 함' }] }
      ] },
    { id: 'sp2-2', step: 2, targets: ['G31', 'G34'], signal: { G31: -1 }, clueDir: 1, concept: '갑작스러운 사고 뉴스는 피해 범위가 확인되면 과잉 반응이 되돌려지기도 합니다.',
      headline: '레오링크 위성 일부, 태양 폭풍으로 통신 끊김', facts: '강한 태양 활동으로 위성 몇 기의 신호가 한동안 끊겼습니다.', expectation: '시장은 위성 한 기를 수리한 뒤 다시 쓸 수 있다고 봅니다.', remaining: '위성이 손상됐는지 여부', clue: '회사가 “위성이 스스로 보호 모드로 들어갔다가 돌아오는 중”이라고 공지했습니다.',
      outcomes: [
        { id: 'sp2-safe', weight: 70, verdict: 'up', actual: '모든 위성 정상 복구', gap: '걱정보다 좋은 결과', label: '정상 복구', impacts: [{ code: 'G31', bp: 600, reason: '고장 걱정이 걷힘' }, { code: 'G34', bp: 150, reason: '보호 모드를 지켜본 궤도 추적 소프트웨어가 주목받음' }] },
        { id: 'sp2-broken', weight: 30, verdict: 'down', actual: '위성 1기 부품 손상으로 수리 불가', gap: '수리를 예상했지만 위성 교체 필요', label: '위성 1기 손상', impacts: [{ code: 'G31', bp: -700, reason: '손상된 위성을 대신할 위성을 다시 올려야 함' }, { code: 'G34', bp: -120, reason: '관리할 위성 수가 줄어듦' }] }
      ] },
    { id: 'sp2-3', step: 3, targets: ['G31'], signal: { G31: 1 }, clueDir: 1, concept: '협력사의 출하 공시는 본업 실적을 먼저 보여 주는 선행 지표가 될 수 있습니다.',
      headline: '레오링크, 분기 가입자 수 발표 예정', facts: '이번 분기에 새 요금제를 내놓았습니다.', expectation: '시장 기대치는 새 가입자 20만 명입니다.', remaining: '실제 가입자 수', clue: '지상국 장비 업체 아스트라가 가입자 연결 장비 출하를 30% 늘렸다고 공시했습니다.',
      outcomes: [
        { id: 'sp2-big', weight: 55, verdict: 'up', actual: '새 가입자 26만 명', gap: '기대보다 6만 명 많음', label: '기대를 넘은 가입자', impacts: [{ code: 'G31', bp: 600, reason: '기대 20만 명을 30% 넘김' }, { code: 'G32', bp: 200, reason: '연결 장비 추가 주문' }] },
        { id: 'sp2-meet', weight: 20, verdict: 'meet', actual: '새 가입자 20만 명', gap: '기대와 같음', label: '기대에 부합', previousBp: 120, impacts: [{ code: 'G31', bp: 0, reason: '이미 주가에 반영된 숫자' }] },
        { id: 'sp2-few', weight: 25, verdict: 'down', actual: '새 가입자 13만 명', gap: '기대 20만 명보다 7만 명 적음', label: '기대에 못 미친 가입자', impacts: [{ code: 'G31', bp: -520, reason: '새 요금제 효과가 기대보다 작음' }, { code: 'G32', bp: -150, reason: '연결 장비 주문도 줄어듦' }] }
      ] }
  ] },
  { id: 'farmstore', title: '수직농장 마트 입점 사건', stages: [
    { id: 'fa2-1', step: 1, targets: ['G36'], signal: { G36: 1 }, clueDir: -1, concept: '입점 소식도 규모와 속도가 기대보다 작으면 실망 매물이 나옵니다.',
      headline: '그로벤, 전국 대형마트 입점 협상 막바지', facts: '수도권 20개 매장에서 시범 판매를 마쳤습니다.', expectation: '시장은 전국 300개 매장에 한꺼번에 들어간다고 봅니다.', remaining: '처음 들어가는 매장 수', clue: '대형마트는 보통 지역별로 새 상품을 들입니다. 이번 상품의 입점 방식은 미정입니다.',
      outcomes: [
        { id: 'fa2-all', weight: 35, verdict: 'meet', actual: '전국 300개 매장 동시 입점', gap: '기대대로 한꺼번에 입점', label: '전국 동시 입점', previousBp: 560, impacts: [{ code: 'G36', bp: 0, reason: '판매처가 한 번에 15배로 늘어남' }, { code: 'G37', bp: 150, reason: '생산을 늘리려 양액 제어 장비를 더 들임' }] },
        { id: 'fa2-step', weight: 65, verdict: 'down', actual: '수도권 60개 매장부터 차례로 입점', gap: '기대한 300개의 5분의 1', label: '단계 입점에 그침', previousBp: -600, impacts: [{ code: 'G36', bp: -420, reason: '매출이 늘어나는 속도가 기대보다 느림' }] }
      ] },
    { id: 'fa2-2', step: 2, targets: ['G36', 'G37'], signal: { G36: -1 }, clueDir: 1, concept: '불만 뉴스는 원인이 한 곳으로 좁혀지면 걱정이 빠르게 줄어듭니다.',
      headline: '그로벤 잎채소, 일부 매장서 품질 불만 접수', facts: '시든 상품이 섞였다는 불만이 3개 매장에서 나왔습니다.', expectation: '시장은 문제가 나온 매장 세 곳에서만 리콜할 것으로 봅니다.', remaining: '원인과 범위', clue: '냉장 트럭 한 대에서 온도 기록이 끊겼습니다. 회사는 다른 차량과 매장도 조사 중입니다.',
      outcomes: [
        { id: 'fa2-truck', weight: 70, verdict: 'up', actual: '트럭 한 대 문제로 확인, 해당 물량만 교환', gap: '걱정보다 가벼운 조치', label: '일부 교환으로 마무리', impacts: [{ code: 'G36', bp: 600, reason: '농장 품질 문제가 아니었음이 확인됨' }, { code: 'G37', bp: 120, reason: '양액 설비 문제가 아님이 확인됨' }] },
        { id: 'fa2-recall', weight: 30, verdict: 'down', actual: '전 매장 상품 리콜', gap: '세 곳에서 전 매장으로 리콜 확대', label: '전 매장 리콜', impacts: [{ code: 'G36', bp: -700, reason: '회수 비용과 브랜드 신뢰 손상' }, { code: 'G37', bp: -150, reason: '농장 점검으로 설비 주문이 미뤄짐' }] }
      ] },
    { id: 'fa2-3', step: 3, targets: ['G36'], signal: { G36: 1 }, clueDir: 1, concept: '매출이 늘어도 영업이익이 기대에 못 미치면 주가는 내릴 수 있습니다.',
      headline: '그로벤, 분기 영업이익 발표 앞둬', facts: '매출은 지난 분기보다 40% 늘었다고 미리 밝혔습니다.', expectation: '시장 기대치는 영업이익 15억 원입니다.', remaining: '실제 영업이익', clue: '새 농장 2곳에 전기요금 할인 계약이 이번 분기부터 적용됐다는 공시가 있었습니다.',
      outcomes: [
        { id: 'fa2-beat', weight: 55, verdict: 'up', actual: '영업이익 21억 원', gap: '기대보다 6억 원 많음', label: '기대를 넘은 영업이익', impacts: [{ code: 'G36', bp: 600, reason: '전기요금이 줄어 마진이 커짐' }, { code: 'G38', bp: 180, reason: '절전 조명 추가 주문' }] },
        { id: 'fa2-meet', weight: 20, verdict: 'meet', actual: '영업이익 15억 원', gap: '기대와 같음', label: '기대에 부합', previousBp: 110, impacts: [{ code: 'G36', bp: 0, reason: '이미 주가에 반영된 숫자' }] },
        { id: 'fa2-miss', weight: 25, verdict: 'down', actual: '영업이익 8억 원', gap: '기대 15억 원의 절반 수준', label: '기대에 못 미친 영업이익', impacts: [{ code: 'G36', bp: -520, reason: '입점 수수료와 물류비가 늘어 이익이 줄어듦' }] }
      ] }
  ] },
  { id: 'carecert', title: '보행보조 로봇 해외 인증 사건', stages: [
    { id: 'ca2-1', step: 1, targets: ['G41'], signal: { G41: 1 }, clueDir: -1, concept: '인증 신청과 인증 통과 사이에는 시간이 걸리고, 그 시간도 가격에 들어갑니다.',
      headline: '케어민, 해외 의료기기 인증 심사 신청', facts: '해외 3개국 판매를 목표로 심사 서류를 냈습니다.', expectation: '시장은 반년 안에 인증을 받는다고 봅니다.', remaining: '실제 심사 기간', clue: '같은 종류 기기의 지난해 평균 심사 기간이 14개월이었다는 업계 자료가 나왔습니다.',
      outcomes: [
        { id: 'ca2-fast', weight: 35, verdict: 'meet', actual: '5개월 만에 인증 통과', gap: '기대대로 반년 안에 통과', label: '빠른 인증', previousBp: 540, impacts: [{ code: 'G41', bp: 0, reason: '해외 매출이 잡히는 시점이 앞당겨짐' }, { code: 'G42', bp: 140, reason: '함께 쓰는 이송 로봇도 해외 문의가 늘어남' }] },
        { id: 'ca2-slow', weight: 65, verdict: 'down', actual: '추가 자료 요청으로 심사 1년 넘게 이어짐', gap: '기대보다 반년 이상 늦음', label: '인증 지연', previousBp: -580, impacts: [{ code: 'G41', bp: -410, reason: '해외 매출이 내후년으로 밀림' }] }
      ] },
    { id: 'ca2-2', step: 2, targets: ['G41', 'G44'], signal: { G41: -1 }, clueDir: 1, concept: '장기 계약은 가격 경쟁이 와도 매출을 지켜 주는 방패가 됩니다.',
      headline: '경쟁사 저가 보행보조기 출시, 케어민 가격 경쟁 우려', facts: '경쟁사가 비슷한 기능의 제품을 30% 싸게 내놓았습니다.', expectation: '시장은 케어민이 가격을 내려 마진이 크게 줄 것으로 봅니다.', remaining: '고객이 얼마나 옮겨 가는지', clue: '요양시설 고객 대부분이 케어민과 3년 장기 계약을 맺고 있다는 사업보고서 내용이 다시 주목받았습니다.',
      outcomes: [
        { id: 'ca2-hold', weight: 70, verdict: 'up', actual: '기존 고객 이탈 거의 없음', gap: '걱정보다 작은 타격', label: '고객 유지', previousBp: 600, impacts: [{ code: 'G41', bp: 420, reason: '계약 기간 동안 매출이 지켜짐' }, { code: 'G44', bp: 140, reason: '함께 납품하는 재활 기기도 그대로 유지' }] },
        { id: 'ca2-lose', weight: 30, verdict: 'meet', actual: '신규 고객 이탈로 가격을 낮춰 마진 급감', gap: '걱정이 현실이 됨', label: '신규 고객 이탈', previousBp: -700, impacts: [{ code: 'G41', bp: 0, reason: '가격을 내려야 해 마진이 줄어듦' }, { code: 'G44', bp: -120, reason: '묶음 납품 물량도 줄어듦' }] }
      ] },
    { id: 'ca2-3', step: 3, targets: ['G41'], signal: { G41: 1 }, clueDir: 1, concept: '가이던스는 회사가 스스로 내놓는 기대치라, 시장 기대와의 차이가 주가를 움직입니다.',
      headline: '케어민, 내년 실적 전망(가이던스) 발표 예정', facts: '국내 본사업 예산이 확정됐습니다.', expectation: '시장 기대치는 내년 매출 30% 성장입니다.', remaining: '회사가 내놓을 성장률', clue: '부품 협력사들이 내년 생산 인력을 40% 늘리는 계획을 공지했습니다.',
      outcomes: [
        { id: 'ca2-high', weight: 55, verdict: 'up', actual: '내년 매출 45% 성장 전망', gap: '기대보다 15%p 높음', label: '기대를 넘은 가이던스', impacts: [{ code: 'G41', bp: 580, reason: '본사업 물량이 기대보다 큼' }, { code: 'G45', bp: 180, reason: '돌봄 연계 서비스 가입도 함께 늘어날 전망' }] },
        { id: 'ca2-meet', weight: 20, verdict: 'meet', actual: '내년 매출 30% 성장 전망', gap: '기대와 같음', label: '기대에 부합', previousBp: 100, impacts: [{ code: 'G41', bp: 0, reason: '이미 주가에 반영된 숫자' }] },
        { id: 'ca2-low', weight: 25, verdict: 'down', actual: '내년 매출 15% 성장 전망', gap: '기대의 절반', label: '기대에 못 미친 가이던스', impacts: [{ code: 'G41', bp: -500, reason: '본사업 단가가 기대보다 낮음' }] }
      ] }
  ] },
  { id: 'metalprice', title: '회수 금속 가격 사건', stages: [
    { id: 're2-1', step: 1, targets: ['G46'], signal: { G46: 1 }, clueDir: -1, concept: '물량이 늘어도 파는 값이 떨어지면 이익은 늘지 않을 수 있습니다.',
      headline: '리메탈, 폐배터리 회수 물량 사상 최대', facts: '이번 분기 회수 물량이 지난해보다 2배로 늘었습니다.', expectation: '시장은 이익도 2배가 된다고 봅니다.', remaining: '회수한 금속을 파는 값', clue: '국제 금속 가격이 이번 분기에 25% 떨어졌다는 통계가 나왔습니다.',
      outcomes: [
        { id: 're2-double', weight: 35, verdict: 'meet', actual: '분기 이익 2배', gap: '기대대로 물량만큼 이익 증가', label: '이익 2배', previousBp: 540, impacts: [{ code: 'G46', bp: 0, reason: '물량 증가가 그대로 이익이 됨' }, { code: 'G50', bp: 150, reason: '폐배터리 공급처도 함께 주목받음' }] },
        { id: 're2-flat', weight: 65, verdict: 'down', actual: '분기 이익 제자리', gap: '물량은 2배였지만 이익은 그대로', label: '판매 가격 하락', previousBp: -600, impacts: [{ code: 'G46', bp: -420, reason: '금속 값이 떨어져 늘어난 물량을 상쇄함' }, { code: 'G50', bp: -150, reason: '폐배터리 매입 단가도 내려갈 전망' }] }
      ] },
    { id: 're2-2', step: 2, targets: ['G46', 'G48'], signal: { G46: -1 }, clueDir: 1, concept: '업종 전체에 닥친 악재도 회사마다 받는 충격의 크기는 다릅니다.',
      headline: '금속 가격 하락에 재활용 업체 실적 우려', facts: '재활용 업종 전체 마진이 줄 것이라는 보고서가 나왔습니다.', expectation: '시장은 리메탈 이익이 30% 줄 것으로 봅니다.', remaining: '값을 미리 정해 둔 계약의 비중', clue: '리메탈이 IR에서 “매출의 70%가 1년 동안 값을 고정한 장기 계약”이라고 밝혔습니다.',
      outcomes: [
        { id: 're2-fixed', weight: 70, verdict: 'up', actual: '이익 감소 폭 5%에 그침', gap: '걱정보다 작은 타격', label: '장기 계약으로 방어', previousBp: 600, impacts: [{ code: 'G46', bp: 420, reason: '값을 고정해 둔 계약이 하락을 막음' }, { code: 'G48', bp: 120, reason: '선별 설비 투자 계획도 그대로 유지' }] },
        { id: 're2-hit', weight: 30, verdict: 'meet', actual: '이익 30% 감소', gap: '걱정이 현실이 됨', label: '이익 급감', previousBp: -700, impacts: [{ code: 'G46', bp: 0, reason: '계약을 갱신하며 값이 크게 내려감' }, { code: 'G48', bp: -150, reason: '설비 투자를 미룸' }] }
      ] },
    { id: 're2-3', step: 3, targets: ['G46'], signal: { G46: 1 }, clueDir: 1, concept: '가동률이 오르면 고정비를 나눠 지는 물량이 늘어 이익이 빠르게 커집니다.',
      headline: '리메탈, 새 정련로 가동률 공개 예정', facts: '지난달부터 새 정련로를 돌리기 시작했습니다.', expectation: '시장 기대치는 가동률 60%입니다.', remaining: '실제 가동률', clue: '폐배터리 업체 지온테크가 리메탈에 넘기는 물량을 2배로 늘리는 계약을 공시했습니다.',
      outcomes: [
        { id: 're2-full', weight: 55, verdict: 'up', actual: '가동률 80%', gap: '기대보다 20%p 높음', label: '기대를 넘은 가동률', impacts: [{ code: 'G46', bp: 600, reason: '고정비를 넘기고 남는 몫이 커짐' }, { code: 'G50', bp: 200, reason: '공급 물량이 2배로 확정됨' }] },
        { id: 're2-meet', weight: 20, verdict: 'meet', actual: '가동률 60%', gap: '기대와 같음', label: '기대에 부합', previousBp: 120, impacts: [{ code: 'G46', bp: 0, reason: '이미 주가에 반영된 숫자' }] },
        { id: 're2-low', weight: 25, verdict: 'down', actual: '가동률 40%', gap: '기대 60%보다 20%p 낮음', label: '기대에 못 미친 가동률', impacts: [{ code: 'G46', bp: -520, reason: '새 설비의 고정비를 채우지 못함' }] }
      ] }
  ] },
  { id: 'chipsupply', title: '산업칩 공급 사건', stages: [
    { id: 'chip2-1', step: 1, targets: ['G51'], signal: { G51: 1 }, clueDir: -1, concept: '수주 기대는 혼자 받는지, 여럿이 나눠 받는지에 따라 크기가 달라집니다.',
      headline: '대형 설비업체 공장 증설, 레브칸 대량 수주 기대', facts: '설비업체가 내년에 공장 3곳을 새로 짓겠다고 발표했습니다.', expectation: '시장은 레브칸이 제어 칩을 전부 공급한다고 봅니다.', remaining: '칩을 공급할 업체 수', clue: '설비업체는 보통 핵심 부품을 2곳 이상에서 나눠 받습니다. 이번 구매처는 미정입니다.',
      outcomes: [
        { id: 'chip2-sole', weight: 35, verdict: 'meet', actual: '레브칸 단독 수주', gap: '기대대로 전부 공급', label: '단독 수주', previousBp: 560, impacts: [{ code: 'G51', bp: 0, reason: '증설 물량을 혼자 받음' }, { code: 'G55', bp: 150, reason: '연결 기판 주문도 함께 늘어남' }] },
        { id: 'chip2-split', weight: 65, verdict: 'down', actual: '2개 업체가 반씩 나눠 수주', gap: '기대한 전량의 절반', label: '나눠 받은 수주', previousBp: -600, impacts: [{ code: 'G51', bp: -420, reason: '기대의 절반만 매출로 잡힘' }] }
      ] },
    { id: 'chip2-2', step: 2, targets: ['G51', 'G53'], signal: { G51: -1 }, clueDir: 1, concept: '공급 차질 뉴스는 회사가 미리 쌓아 둔 물량을 확인하면 크기를 가늠할 수 있습니다.',
      headline: '레브칸 소재 협력사 공장 화재', facts: '칩 소재를 대는 협력사 공장 한 곳에서 불이 났습니다.', expectation: '시장은 레브칸 생산이 한 달 반쯤 멈출 것으로 봅니다.', remaining: '남은 소재로 버틸 수 있는 기간', clue: '레브칸은 핵심 소재 4개월치를 비축하는 게 목표입니다. 현재 재고는 공개하지 않았습니다.',
      outcomes: [
        { id: 'chip2-stock', weight: 70, verdict: 'up', actual: '쌓아 둔 소재로 생산 계속', gap: '걱정보다 가벼운 영향', label: '생산 차질 없음', previousBp: 600, impacts: [{ code: 'G51', bp: 420, reason: '생산 중단 걱정이 걷힘' }, { code: 'G53', bp: 140, reason: '포장 공정 일정도 그대로 유지' }] },
        { id: 'chip2-halt', weight: 30, verdict: 'meet', actual: '생산 6주 중단', gap: '걱정이 현실이 됨', label: '생산 중단', previousBp: -700, impacts: [{ code: 'G51', bp: 0, reason: '납품이 밀려 위약금까지 생길 수 있음' }, { code: 'G53', bp: -180, reason: '포장할 칩이 없어 일감이 줄어듦' }] }
      ] },
    { id: 'chip2-3', step: 3, targets: ['G51'], signal: { G51: 1 }, clueDir: 1, concept: '수율이 오르면 같은 원료로 더 많이 팔 수 있어 마진이 커집니다.',
      headline: '레브칸, 분기 수율 개선 결과 발표 예정', facts: '이번 분기부터 새 생산 방식을 적용했습니다.', expectation: '시장 기대치는 수율 85%입니다.', remaining: '실제 수율', clue: '검사 장비 업체 포르델이 IR에서 “레브칸 라인의 불량 판정이 절반으로 줄었다”고 말했습니다.',
      outcomes: [
        { id: 'chip2-high', weight: 55, verdict: 'up', actual: '수율 93%', gap: '기대보다 8%p 높음', label: '기대를 넘은 수율', impacts: [{ code: 'G51', bp: 620, reason: '불량이 줄어 마진이 커짐' }, { code: 'G52', bp: 200, reason: '검사 장비 효과가 확인돼 추가 주문' }] },
        { id: 'chip2-meet', weight: 20, verdict: 'meet', actual: '수율 85%', gap: '기대와 같음', label: '기대에 부합', previousBp: 120, impacts: [{ code: 'G51', bp: 0, reason: '이미 주가에 반영된 숫자' }] },
        { id: 'chip2-low', weight: 25, verdict: 'down', actual: '수율 76%', gap: '기대 85%보다 9%p 낮음', label: '기대에 못 미친 수율', impacts: [{ code: 'G51', bp: -540, reason: '새 생산 방식이 아직 자리 잡지 못함' }] }
      ] }
  ] },
  { id: 'gamelaunch', title: '협동 게임 흥행 사건', stages: [
    { id: 'game2-1', step: 1, targets: ['G56'], signal: { G56: 1 }, clueDir: -1, concept: '인기 순위와 매출은 다릅니다. 돈을 내는 이용자가 얼마나 되는지가 중요합니다.',
      headline: '루베칸 신작, 출시 첫 주 인기 순위 1위', facts: '출시 일주일 만에 내려받기 300만 건을 넘었습니다.', expectation: '시장은 첫 달 매출 200억 원을 기대합니다.', remaining: '돈을 내는 이용자 비율', clue: '이용자 게시판에 “돈을 안 써도 끝까지 즐길 수 있다”는 후기가 많이 올라왔습니다.',
      outcomes: [
        { id: 'game2-pay', weight: 35, verdict: 'up', actual: '첫 달 매출 210억 원', gap: '기대보다 조금 많음', label: '흥행이 매출로 이어짐', impacts: [{ code: 'G56', bp: 540, reason: '인기가 그대로 매출이 됨' }, { code: 'G57', bp: 150, reason: '서버 운영 물량이 늘어남' }] },
        { id: 'game2-free', weight: 65, verdict: 'down', actual: '첫 달 매출 90억 원', gap: '기대 200억 원의 절반 아래', label: '인기만큼 돈을 쓰지 않음', impacts: [{ code: 'G56', bp: -600, reason: '돈을 내는 이용자 비율이 낮음' }] }
      ] },
    { id: 'game2-2', step: 2, targets: ['G56', 'G58'], signal: { G56: -1 }, clueDir: 1, concept: '사람이 떠났다는 소식보다, 이미 준비된 일이 얼마나 남았는지가 중요할 수 있습니다.',
      headline: '루베칸, 신작 핵심 개발자 3명 퇴사', facts: '신작을 만든 팀의 리더급 3명이 회사를 떠났습니다.', expectation: '시장은 업데이트가 한 달 늦어질 것으로 봅니다.', remaining: '다음 업데이트 일정', clue: '회사가 다음 3개월 분량의 업데이트 초안을 검수 중입니다. 수정 범위는 미정입니다.',
      outcomes: [
        { id: 'game2-ready', weight: 70, verdict: 'up', actual: '업데이트 일정 그대로 진행', gap: '걱정보다 작은 영향', label: '일정 유지', impacts: [{ code: 'G56', bp: 600, reason: '업데이트가 멈출 걱정이 걷힘' }, { code: 'G58', bp: 120, reason: '업데이트 번역·검수 물량이 확인됨' }] },
        { id: 'game2-stop', weight: 30, verdict: 'down', actual: '업데이트 두 달 연기', gap: '예상보다 한 달 더 지연', label: '업데이트 연기', impacts: [{ code: 'G56', bp: -700, reason: '이용자가 빠져나갈 수 있음' }, { code: 'G58', bp: -120, reason: '번역·검수 일감이 미뤄짐' }] }
      ] },
    { id: 'game2-3', step: 3, targets: ['G56'], signal: { G56: 1 }, clueDir: 1, concept: '서버를 늘렸다는 협력사 공시는 이용자가 늘었다는 선행 지표가 될 수 있습니다.',
      headline: '루베칸, 신작 첫 분기 매출 공시 예정', facts: '해외 서버를 연 지 두 달이 지났습니다.', expectation: '시장 기대치는 분기 매출 350억 원입니다.', remaining: '실제 분기 매출', clue: '게임 서버 업체 텔루반이 루베칸용 서버를 1.5배로 늘렸다고 공시했습니다.',
      outcomes: [
        { id: 'game2-beat', weight: 55, verdict: 'up', actual: '분기 매출 430억 원', gap: '기대보다 80억 원 많음', label: '기대를 넘은 매출', impacts: [{ code: 'G56', bp: 600, reason: '해외 이용자가 기대보다 많음' }, { code: 'G57', bp: 200, reason: '서버 추가 계약' }] },
        { id: 'game2-meet', weight: 20, verdict: 'meet', actual: '분기 매출 350억 원', gap: '기대와 같음', label: '기대에 부합', previousBp: 110, impacts: [{ code: 'G56', bp: 0, reason: '이미 주가에 반영된 숫자' }] },
        { id: 'game2-miss', weight: 25, verdict: 'down', actual: '분기 매출 260억 원', gap: '기대보다 90억 원 적음', label: '기대에 못 미친 매출', impacts: [{ code: 'G56', bp: -520, reason: '해외 반응이 국내보다 약함' }] }
      ] }
  ] }
];


export const CARDS: ChoiceCard[] = [
  { id: 'leading', title: '단톡방 초대가 왔습니다', body: '“VIP 리딩방, 수익률 300% 보장! 가입비는 오늘까지만 받습니다.”', concept: '유사투자자문 사기', condition: '주문 시간 중 공개', options: [
    { key: 'A', label: '일단 들어가 본다', feedback: '수익을 보장한다는 말 자체가 불법 신호입니다. 금융당국에 등록된 업체인지 먼저 확인해야 합니다.' },
    { key: 'B', label: '차단하고 신고한다', feedback: '좋은 판단입니다. 보장된 수익을 파는 곳은 수익이 아니라 가입비로 돈을 법니다.' } ] },
  { id: 'insider', title: '삼촌에게 전화가 왔습니다', body: '상장사 임원인 삼촌이 “곧 우리 회사에 큰 공시가 나와. 어디인지 알려 줄까?”라고 합니다.', concept: '미공개 중요 정보', condition: '주문 시간 중 공개', options: [
    { key: 'A', label: '알려 달라고 한다', feedback: '공시 전 내부 정보로 거래하면 자본시장법 위반입니다. 전해 들은 사람도 처벌받을 수 있습니다.' },
    { key: 'B', label: '듣지 않겠다고 한다', feedback: '좋은 판단입니다. 모두가 같은 정보를 볼 때 시장이 공정해집니다.' } ] },
  { id: 'loan', title: '증권사에서 문자가 왔습니다', body: '“신용 한도가 열렸습니다. 지금 빌려서 더 사세요!”', concept: '레버리지와 반대매매', condition: '주문 시간 중 공개', options: [
    { key: 'A', label: '빌리고 싶다', feedback: '빌려 투자하면 손실도 커집니다. 담보가 부족해지면 내 뜻과 상관없이 주식이 팔리는 반대매매가 일어납니다.' },
    { key: 'B', label: '내 돈으로만 한다', feedback: '감당할 수 있는 만큼만 투자하면 하락장에서도 버틸 수 있습니다.' } ] },
  { id: 'fomo', title: '단톡방이 난리입니다', body: '“다들 이미 샀대. 너만 없어!” 어떤 종목인지도 잘 모르겠습니다.', concept: '군집 행동', condition: '주문 시간 중 공개', options: [
    { key: 'A', label: '나도 따라 사야겠다', feedback: '남들이 샀다는 이유만으로 사면 이미 오른 가격에 들어가기 쉽습니다.' },
    { key: 'B', label: '내 판단대로 한다', feedback: '근거를 먼저 확인하는 습관이 군집 행동을 줄여 줍니다.' } ] },
  { id: 'panic', title: '계좌가 파랗게 물든 날', body: '나쁜 뉴스에 가슴이 철렁하는 순간이 옵니다. 일단 전부 팔고 싶어집니다.', concept: '손실 회피', condition: '주문 시간 중 공개', options: [
    { key: 'A', label: '우선 다 팔고 싶다', feedback: '사람은 이익의 기쁨보다 손실의 고통을 더 크게 느낍니다. 공포로 판 뒤에 수수료만 낼 수도 있습니다.' },
    { key: 'B', label: '살 때의 이유를 다시 본다', feedback: '근거가 바뀌었는지 보면 감정과 판단을 나눌 수 있습니다.' } ] },
  { id: 'allin', title: '확신이 드는 종목이 생겼습니다', body: '“이번엔 진짜다.” 한 종목에 전부 넣고 싶습니다.', concept: '분산 투자', condition: '주문 시간 중 공개', options: [
    { key: 'A', label: '전부 넣고 싶다', feedback: '확신이 맞으면 크게 벌지만, 사건 하나로 계좌가 크게 흔들립니다.' },
    { key: 'B', label: '나눠서 담겠다', feedback: '서로 다른 사건에 반응하는 종목을 섞으면 위험을 줄일 수 있습니다. 같은 업종끼리는 함께 움직이니 업종도 나눠 보세요.' } ] },
  { id: 'stoploss', title: '산 종목이 10% 빠졌습니다', body: '산 이유는 그대로인데 가격만 내려갔습니다. 언제 팔지 기준은 정해 두지 않았습니다.', concept: '손절', condition: '주문 시간 중 공개', options: [
    { key: 'A', label: '더 떨어지기 전에 판다', feedback: '손실을 끊는 손절은 위험 관리입니다. 다만 기준 없이 가격만 보고 팔면 가장 낮은 곳에서 팔기 쉽습니다. 사기 전에 “어떤 일이 생기면 판다”를 정해 두세요.' },
    { key: 'B', label: '산 이유가 아직 맞는지 확인한다', feedback: '이유가 깨졌다면 팔고, 그대로라면 들고 가는 것이 판단 기준입니다. 손실 종목을 막연히 오래 들고 가는 처분 효과도 조심하세요.' } ] },
  { id: 'averaging', title: '평균 단가를 낮추고 싶습니다', body: '손실 중인 종목이 있을 때, 더 사면 평균 단가가 내려갑니다. 남은 현금의 절반을 넣을까요?', concept: '물타기', condition: '주문 시간 중 공개', options: [
    { key: 'A', label: '더 사서 평균 단가를 낮춘다', feedback: '평균 단가가 낮아져도 이미 난 손실 금액은 그대로이고, 한 종목 비중만 커집니다. 근거 없는 물타기는 손실을 키울 수 있습니다.' },
    { key: 'B', label: '처음 본다고 생각하고 판단한다', feedback: '“지금 처음 봤다면 이 가격에 살까?”라고 물으면 이미 낸 돈에 끌려가지 않습니다.' } ] },
  { id: 'divchase', title: '배당만 보고 사도 될까요?', body: '배당 기준일이라고 가정해 보세요. 회사는 잘 모르지만 배당만 보고 사려고 합니다.', concept: '배당락', condition: '주문 시간 중 공개', options: [
    { key: 'A', label: '배당 받으려고 산다', feedback: '배당받을 권리가 사라지는 배당락일에는 주가가 배당금 정도 내려가는 일이 흔합니다. 수수료까지 내면 오히려 손해일 수 있습니다.' },
    { key: 'B', label: '회사를 먼저 살펴본다', feedback: '배당은 이익의 일부를 나눠 받는 것입니다. 배당 한 번보다 회사가 꾸준히 벌 수 있는지가 중요합니다.' } ] },
  { id: 'themesms', title: '“테마주 정보” 문자가 왔습니다', body: '“가상 공연 대장주! 내일 상한가 확실. 지금 매수하세요.” 모르는 번호입니다.', concept: '테마주', condition: '주문 시간 중 공개', options: [
    { key: 'A', label: '이름이라도 검색해서 산다', feedback: '이런 문자는 먼저 사 둔 사람이 비싸게 팔 상대를 찾는 수단일 수 있습니다. “확실”이라는 말이 붙으면 더 의심하세요.' },
    { key: 'B', label: '무시하고 사업 내용을 확인한다', feedback: '테마와 실제 매출이 연결되는지 사업보고서에서 확인하는 습관이 테마주 급락을 피하게 해 줍니다.' } ] },
  { id: 'ipo', title: '공모주 청약 안내가 떴습니다', body: '“상장 첫날 두 배 간다더라.” 회사가 무엇을 파는지는 아직 못 봤습니다.', concept: '공모주 청약', condition: '주문 시간 중 공개', options: [
    { key: 'A', label: '일단 청약부터 넣는다', feedback: '공모주는 상장 첫날 공모가보다 크게 오르기도 하고 밑으로 내려가기도 합니다. 첫날 가격만 보고 넣으면 내려갈 때 버틸 근거가 없습니다.' },
    { key: 'B', label: '무엇을 파는 회사인지 먼저 본다', feedback: '공모가가 어떻게 정해졌는지, 무엇으로 돈을 버는지 확인하면 상장 첫날 가격에 덜 흔들립니다.' } ] },
  { id: 'rights', title: '유상증자 공시가 떴습니다', body: '어떤 회사가 새 주식을 발행해 돈을 모으겠다고 합니다. 규모가 꽤 큽니다.', concept: '지분 희석', condition: '주문 시간 중 공개', options: [
    { key: 'A', label: '돈이 들어오니 좋은 소식이다', feedback: '돈은 들어오지만 주식 수가 늘어 1주의 몫이 줄어듭니다. 이것이 지분 희석입니다. 그래서 대규모 유상증자 발표에 주가가 내리는 일이 많습니다.' },
    { key: 'B', label: '모은 돈을 어디에 쓰는지 본다', feedback: '좋은 판단입니다. 빚을 갚는 데 쓰는지 공장을 짓는 데 쓰는지에 따라 평가가 달라집니다. 공시의 자금 사용 목적을 보세요.' } ] },
  { id: 'bonus', title: '“주식이 두 배가 됩니다” 소식입니다', body: '무상증자로 주식 수가 두 배가 된다고 합니다.', concept: '무상증자', condition: '주문 시간 중 공개', options: [
    { key: 'A', label: '공짜로 두 배니 더 산다', feedback: '수량이 두 배가 되면 기준가가 절반으로 내려갑니다. 내 주식 전체의 값은 그대로이고 회사에 새 돈이 들어오지도 않습니다.' },
    { key: 'B', label: '내 자산이 늘어나는지 계산해 본다', feedback: '좋은 판단입니다. 피자를 더 잘게 자른 것과 같습니다. 발표 자체가 호재로 읽혀 주가가 움직일 수는 있지만, 회사 가치가 커진 것은 아닙니다.' } ] },
  { id: 'split', title: '주가가 갑자기 5분의 1이 됐습니다', body: '놀라서 봤더니 액면분할이 있었습니다. 수량은 5배로 늘어 있습니다.', concept: '액면분할', condition: '주문 시간 중 공개', options: [
    { key: 'A', label: '싸졌으니 지금 더 산다', feedback: '주가가 낮아진 만큼 수량이 늘어 시가총액은 그대로입니다. 싸진 것이 아니라 잘게 쪼개진 것입니다.' },
    { key: 'B', label: '시가총액이 그대로인지 확인한다', feedback: '좋은 판단입니다. 숫자가 작아 보여 사기 쉬워지는 효과는 있지만, 회사의 값은 바뀌지 않았습니다.' } ] },
  { id: 'short', title: '“공매도로 쉽게 번다”는 글을 봤습니다', body: '주식을 빌려서 먼저 팔고 내려가면 싸게 사서 갚는다고 합니다.', concept: '공매도', condition: '주문 시간 중 공개', options: [
    { key: 'A', label: '나도 해 보고 싶다', feedback: '예상이 틀려 주가가 오르면 비싸게 사서 갚아야 합니다. 주가가 오르는 데는 한계가 없어 손실이 원금보다 커질 수 있습니다.' },
    { key: 'B', label: '손실이 어디까지 커지는지 먼저 본다', feedback: '좋은 판단입니다. 사서 가진 주식은 최악이 0원이지만, 빌려서 판 쪽은 손실 한도가 없습니다.' } ] },
  { id: 'limitup', title: '상한가에 올라간 종목이 보입니다', body: '오늘 30% 올라 더 오르지 못하고 멈춰 있습니다. 매수 주문만 쌓여 있습니다.', concept: '상한가·하한가', condition: '주문 시간 중 공개', options: [
    { key: 'A', label: '내일도 오를 것 같아 지금 걸어 둔다', feedback: '상한가에 쌓인 주문은 내일 가격을 보장하지 않습니다. 다음 날 하한가로 돌아서면 팔 상대가 없어 빠져나오기 어렵습니다.' },
    { key: 'B', label: '왜 올랐는지 공시를 찾아본다', feedback: '좋은 판단입니다. 실적이나 공시로 설명되는 상승과 소문만으로 오른 상승은 다음 날이 다릅니다.' } ] },
  { id: 'settle', title: '팔았는데 돈이 안 보입니다', body: '오늘 주식을 팔았는데 출금 가능 금액이 그대로입니다.', concept: '결제일(T+2)', condition: '주문 시간 중 공개', options: [
    { key: 'A', label: '사고가 난 것 같아 다시 팔아 본다', feedback: '팔린 것은 맞습니다. 주식 거래는 체결 뒤 결제까지 영업일이 더 필요해 대금이 바로 출금되지 않습니다. 다시 팔면 없는 수량을 팔게 됩니다.' },
    { key: 'B', label: '결제일을 확인한다', feedback: '좋은 판단입니다. 체결일과 결제일은 다릅니다. 돈이 필요한 날이 정해져 있다면 결제일을 거꾸로 세어 팔아야 합니다.' } ] },
  { id: 'halt', title: '단톡방에 거래정지 소문이 돌았습니다', body: '“그 종목 내일 거래정지된대.” 출처는 캡처 한 장입니다.', concept: '거래정지', condition: '주문 시간 중 공개', options: [
    { key: 'A', label: '무서워서 지금 다 판다', feedback: '거래정지는 거래소가 공시로 알립니다. 캡처 한 장에 팔면 소문이 사실이 아닐 때 수수료만 내고 끝납니다.' },
    { key: 'B', label: '공시로 사실인지 확인한다', feedback: '좋은 판단입니다. 공식 공시를 먼저 보면 찌라시와 사실을 나눌 수 있습니다. 사실이라면 정지 사유와 기간이 함께 적혀 있습니다.' } ] },
  { id: 'audit', title: '감사의견 이야기가 나왔습니다', body: '어떤 회사의 회계 감사에서 “의견거절”이 나올 수 있다는 기사가 떴습니다.', concept: '감사의견', condition: '주문 시간 중 공개', options: [
    { key: 'A', label: '회계는 내 일이 아니니 넘긴다', feedback: '의견거절은 숫자를 믿기 어렵다는 뜻이고, 거래정지나 상장폐지 심사로 이어질 수 있습니다. 가장 무거운 신호입니다.' },
    { key: 'B', label: '어떤 의견이 나왔는지 확인한다', feedback: '좋은 판단입니다. 적정과 한정, 의견거절은 무게가 전혀 다릅니다. 사업보고서에서 확인할 수 있습니다.' } ] },
  { id: 'vote', title: '주주총회 안내문이 왔습니다', body: '주주에게 의결권을 행사하라는 안내가 옵니다. 안건은 임원 선임과 배당입니다.', concept: '의결권', condition: '주문 시간 중 공개', options: [
    { key: 'A', label: '한 주뿐이면 의미 없다', feedback: '보통주는 1주에 1표이고, 주주는 회사의 주인입니다. 표를 쓰지 않아도 손해는 없지만, 안건을 읽어 보는 것만으로 회사를 알게 됩니다.' },
    { key: 'B', label: '안건을 읽고 의사를 밝힌다', feedback: '좋은 판단입니다. 배당을 얼마로 정하는지, 누구를 임원으로 뽑는지가 안건에 적혀 있습니다.' } ] },
  { id: 'divtax', title: '실제 계좌에 배당금이 적게 들어왔다면?', body: '실제 계좌에 입금된 금액이 공시 금액보다 적다고 가정해 보세요. 이 게임에서는 배당소득세를 떼지 않습니다.', concept: '배당소득세', condition: '주문 시간 중 공개', options: [
    { key: 'A', label: '회사가 덜 줬다고 항의한다', feedback: '배당금은 배당소득세를 뗀 뒤 계좌에 들어옵니다. 회사가 덜 준 것이 아닙니다.' },
    { key: 'B', label: '세금을 뗀 금액인지 확인한다', feedback: '좋은 판단입니다. 받을 돈을 계산할 때는 세금을 뺀 뒤를 봐야 합니다. 세율과 기준은 바뀔 수 있어 그때 확인해야 합니다.' } ] },
  { id: 'guarantee', title: '“원금 보장 투자” 광고를 봤습니다', body: '“예금보다 안전하고 수익률은 높습니다. 원금을 보장합니다.”', concept: '예금자보호', condition: '주문 시간 중 공개', options: [
    { key: 'A', label: '안전하다니 넣어 본다', feedback: '예금은 한도까지 보호되지만 주식과 펀드는 예금자보호 대상이 아닙니다. 투자에서 원금을 보장한다는 말은 지킬 수 없는 약속입니다.' },
    { key: 'B', label: '보장이 가능한지 의심한다', feedback: '좋은 판단입니다. 등록된 금융회사인지, 무엇에 투자하는지 확인해야 합니다. 보장과 고수익을 함께 말하는 곳은 특히 위험합니다.' } ] },
  { id: 'rate', title: '기준금리 인상 뉴스가 나왔습니다', body: '“금리가 더 오를 수 있다”는 기사입니다. 적자이지만 미래 성장을 기대받는 회사라면 어떨까요?', concept: '기준금리', condition: '주문 시간 중 공개', options: [
    { key: 'A', label: '금리는 주식과 상관없다', feedback: '금리가 오르면 빌린 돈의 이자 부담이 커지고, 먼 미래의 이익을 더 많이 깎아 평가합니다. 성장주가 더 흔들리는 이유입니다.' },
    { key: 'B', label: '그 회사에 어떻게 닿는지 본다', feedback: '좋은 판단입니다. 같은 금리 뉴스가 빚이 많은 회사에는 비용이고, 이자로 돈을 버는 회사에는 기회일 수 있습니다.' } ] },
  { id: 'churn', title: '수수료 무료 이벤트가 왔습니다', body: '“이번 달 수수료 무료! 마음껏 거래하세요.”', concept: '증권거래세', condition: '주문 시간 중 공개', options: [
    { key: 'A', label: '공짜니까 많이 사고팔아 본다', feedback: '수수료가 없어도 팔 때는 증권거래세가 붙고, 자주 사고팔면 슬리피지까지 쌓입니다. 비용이 0이 되는 것은 아닙니다.' },
    { key: 'B', label: '거래 횟수를 늘릴 이유는 아니라고 본다', feedback: '좋은 판단입니다. 거래가 잦아지면 판단할 시간이 줄고 비용만 늘어나기 쉽습니다.' } ] },
  { id: 'check', title: '오늘 계좌를 쉰 번 열었습니다', body: '시세가 조금 움직일 때마다 확인하다가 일에 집중하지 못했습니다.', concept: '과잉 반응', condition: '주문 시간 중 공개', options: [
    { key: 'A', label: '자주 봐야 빨리 대응한다', feedback: '짧은 움직임은 대부분 잡음입니다. 자주 볼수록 작은 등락에 과잉 반응해 필요 없는 거래를 하게 됩니다.' },
    { key: 'B', label: '확인하는 시간을 정해 둔다', feedback: '좋은 판단입니다. 언제 확인하고 어떤 일이 생기면 움직일지 미리 정해 두면 감정에 끌려가지 않습니다.' } ] }
];

// 기존 방은 당시 기사와 속보 방향으로 재개합니다. 새 판은 같은 사실 중 위험을 다룬 개정판을 씁니다.
// 결말 선택 전에 제목과 신호를 함께 정하고 단서·확률·판정·가격 영향은 그대로 둡니다.
const riskHeadlines: Record<string,string> = {
  'semo-1': '세모륨 열전지, 시험 생산 첫 주부터 코팅 불량 우려',
  'semo-3': '세모륨 공장 증설, 주주 자금 부담 우려',
  'tar-2': '타르멜 공단 수주에 빨간불, 세 업체 가격 경쟁',
  'div-3': '타르멜 공장 대금 먼저 나간다…내년 배당 재원 부담',
  'earn-2': '도르넴, 최대 고객사 물류센터 직접 운영에 매출 우려',
  'pat-2a': '세모륨, 특허 소송 끝나도 사용료 부담 남아',
  'pat-2b': '세모륨 새 설계, 고객 인증 지연 우려',
  'raw-2': '원료값 오른 아보튠, 경쟁사 가격 동결에 부담',
  'fx-2': '환율 부담에 도르넴 수입 식품 운송 물량 위축 우려',
  'rc-2': '도르넴 리콜 비용 두고 부품사와 책임 공방',
  'oh-2': '세모륨 초기 투자자 지분 매각, 할인 폭 우려',
  'px-3': '피노벡 공연장 확장에 주주 부담 커질까',
  'cr-2': '타르멜 설비 교체 앞두고 자금 조달 부담',
  'ta-2': '도르넴, 차량 교체 부담에 흑자 유지 불안',
  'sp-1': '레오링크 발사장에 강풍 예보, 위성 추가 발사 차질 우려',
  'ca-1': '케어민, 요양시설 시범사업 뒤 보급 공백 우려',
  're-1': '회수 금속값 하락, 리메탈 설비 증설 수익성에 먹구름',
  'chip-1': '레브칸 새 칩, 시제품 통과 뒤에도 생산 불량 우려',
  'sp2-1': '레오링크 해외 제휴, 경쟁사 두 곳과 경합',
  'ca2-1': '케어민 해외 판매, 긴 인증 심사에 발목 잡힐까',
  're2-1': '국제 금속값 급락, 리메탈 회수 물량 늘어도 수익 불안',
  'game2-1': '루베칸 인기 신작, 무료 이용자만 늘어날까',
};
export const ARCS: Arc[] = originalArcs.map(arc => ({
  ...arc, stages: arc.stages.map(s => {
    const headline = riskHeadlines[s.id];
    if (!headline) return s;
    return { ...s, id: s.id+'-v2', headline, signal: { ...s.signal, [s.targets[0]]: -1 as const } };
  })
}));
const editions = [...originalArcs, ...ARCS, ...SEASON_NEWS.flat()];
export const stageById = new Map(editions.flatMap(a => a.stages.map(s => [s.id, s] as const)));
export const arcOfStage = new Map(editions.flatMap(a => a.stages.map(s => [s.id, a] as const)));
export const cardById = new Map(CARDS.map(c => [c.id, c] as const));

/** 대형 속보 후보: 장중 속보로 나오면 대상 종목이 한 번에 ±12.5% 움직여 VI가 걸리는 뉴스.
    갑작스러운 계약·인수설·경영권 분쟁·테마·사고·소송·계약 재검토처럼 실제로도 하루에 크게 움직일 만한 것만 골랐습니다.
    결말과는 관계없이 기사 분위기(signal) 방향으로 움직이고, 장 마감 가격은 지금처럼 결말로 정해집니다. */
export const SHOCK_STAGES: ReadonlySet<string> = new Set([
  'co-1', 'rumor-1', 'rumor-2b', 'px-1', 'th-1', 'game-1', 'chip-3',   // 급등 쪽
  're-2', 'ca-2', 'pat-1', 'rc-3', 'sp-2', 'game-2', 'raw-1', 'cr-1',  // 급락 쪽
  /* 2026-11 추가 사건에서: 대량 수주 기대(급등), 태양 폭풍·공장 화재·핵심 개발자 퇴사(급락) */
  'chip2-1', 'sp2-2', 'chip2-2', 'game2-2'
]);
