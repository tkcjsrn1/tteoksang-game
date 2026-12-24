import assert from 'node:assert/strict';
import { test } from 'node:test';
import { training } from '../client/src/rankPractice';
import { stageById } from '../server/src/content';

test('대기 중에 서로 다른 30개 문제를 풀고 세 가지 판정을 모두 연습한다',()=>{
  assert.equal(new Set(training.map(t=>t.headline)).size,30);
  for(const answer of ['up','meet','down']) {
    assert.equal(training.filter(t=>t.answer===answer && t.why && t.expected).length,10);
  }
});

test('원료와 환율은 계약 기간만 공개하고 보장된 수량은 결말까지 미정이다',()=>{
  for (const id of ['raw-1','fx-1']) {
    const s=stageById.get(id)!;
    assert.doesNotMatch(s.clue,/6개월분|1년분/);
    assert.match(s.remaining,/물량|비율/);
    assert.match(s.outcomes.find(o=>o.verdict==='meet')!.gap,/예상|기대/);
  }
});

test('검사·회수와 공급 방침은 확정 전 단계이고 기대와 결과의 비교 기준을 표시한다',()=>{
  for(const id of ['ca-2','fa2-2','fa-1','chip2-1','fa2-1']) {
    assert.match(stageById.get(id)!.clue,/예비|조사 중|검토|미정|확정되지/);
  }
  assert.match(stageById.get('rate-2')!.expectation,/여가.*%/);
  assert.match(stageById.get('oh-2')!.expectation,/2%/);
  assert.match(stageById.get('avo-3a')!.outcomes.find(o=>o.verdict==='down')!.actual,/다음 달/);
});
