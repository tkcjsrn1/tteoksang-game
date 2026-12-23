import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCandle } from '../shared/candles';
import { candleCases, candleDirectionText } from '../client/src/lessons/data';

test('봉 연습은 상승·하락·보합·꼬리 없는 체결 사례를 구분한다', () => {
  const cases = candleCases;
  assert.deepEqual(cases.map(c => buildCandle(0, c.trades).direction), ['up', 'down', 'flat', 'up']);
  const tailLess = buildCandle(0, cases[3].trades);
  assert.equal(tailLess.open, tailLess.low);
  assert.equal(tailLess.close, tailLess.high);
  for (const c of cases) {
    assert.ok(c.question.answer);
    assert.ok(c.question.explanation.length > 20);
  }
});

test('봉 설명은 시가와 종가가 같으면 음봉이라고 하지 않는다', () => {
  const describe = candleDirectionText;
  assert.match(describe(buildCandle(0, [{ minute: 0, price: 10000, qty: 1 }])), /같습니다/);
});
