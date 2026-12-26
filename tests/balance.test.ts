/* 게임의 핵심 메시지 "뉴스대로 사면 이기는 게임이 아니다"를 숫자로 지킵니다.
   사건을 추가하거나 영향값을 바꿔 이 테스트가 깨지면, 기준을 낮추지 말고 콘텐츠를 고치세요. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentBalance, npcBalance } from '../server/src/balance';
import { ARCS, stageById } from '../server/src/content';

test('첫 대상 회사의 변동 이유가 있고 단서와 결과가 엇갈린 사례도 설명한다', () => {
  for (const stage of ARCS.flatMap(arc => arc.stages)) {
    for (const out of stage.outcomes) {
      assert.ok(out.impacts.find(i => i.code === stage.targets[0])?.reason.trim(), stage.id+'/'+out.id);
    }
  }
  const farm = stageById.get('fa-2')!;
  assert.match(farm.remaining, /요금/);
  const hit = farm.outcomes.find(o => o.id === 'fa-hit')!;
  assert.equal(hit.verdict, 'meet');
  assert.equal(hit.impacts[0].bp, 0);
  assert.match(hit.impacts[0].reason, /18%.*인상/);
  assert.match(stageById.get('earn-3')!.outcomes.find(o => o.id === 'low')!.impacts[0].reason, /대기/);
});

test('기대 수준은 첫 회사의 사건 영향이 0이다. 계약 불확실성 해소만 별도로 설명한다', () => {
  for (const stage of ARCS.flatMap(a => a.stages)) for (const outcome of stage.outcomes) {
    if (outcome.verdict !== 'meet') continue;
    const lead = outcome.impacts.find(i => i.code === stage.targets[0])!;
    const confirmed = stage.id === 'nu-3a' && outcome.id === 'meet';
    assert.equal(lead.bp, confirmed ? 150 : 0, stage.id);
    if (confirmed) assert.match(lead.reason, /불확실성/);
  }
});

test('호재처럼 보이는 헤드라인을 따라 사면 평균적으로 이득이 거의 없다', () => {
  const c = contentBalance();
  assert.ok(Math.abs(c.headlineUp) <= 60, `헤드라인 추종 기대 영향 ${c.headlineUp.toFixed(0)}bp`);
});
test('주문 전 단서를 읽으면 평균적으로 유리하다', () => {
  const c = contentBalance();
  assert.ok(c.clue >= 120, `단서 추종 기대 영향 ${c.clue.toFixed(0)}bp`);
  assert.ok(c.clue - c.headlineUp >= 100, '단서와 헤드라인의 차이가 작음');
});
test('NPC 속보 추격형의 평균 수익률은 분산형보다 낮다', () => {
  const r = npcBalance(200);
  const chaser = r.find(x => x.label.includes('속보'))!, div = r.find(x => x.label.includes('분산'))!;
  assert.ok(chaser.mean < div.mean, `속보 추격형 ${chaser.mean.toFixed(2)}% / 분산형 ${div.mean.toFixed(2)}%`);
});
