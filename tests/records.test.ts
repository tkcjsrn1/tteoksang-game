/* 개인 기록 저장 규칙 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addRecord, MAX_RECORDS, parseRecords, summarize, type GameRecord } from '../client/src/recordStore';

const rec = (code: string, ret: number, rank = 2, at = 1_000_000_000): GameRecord => ({ code, mode: 'solo', at, rank, players: 4, returnPct: ret, fees: 1000, bestHuman: rank === 1 });

test('같은 방은 한 번만 기록하고, 최신이 앞이며 50판까지만 남긴다', () => {
  let list: GameRecord[] = [];
  list = addRecord(list, rec('111111', 1));
  list = addRecord(list, rec('111111', 1, 2, 1_000_000_500));
  assert.equal(list.length, 1);
  list = addRecord(list, rec('222222', -2));
  assert.equal(list[0].code, '222222');
  for (let i = 0; i < 80; i++) list = addRecord(list, rec(String(300000 + i), 0));
  assert.equal(list.length, MAX_RECORDS);
});
test('요약: 평균·최고·최저·1위 횟수', () => {
  const s = summarize([rec('1', 4, 1), rec('2', -2), rec('3', 1)])!;
  assert.equal(s.games, 3);
  assert.equal(s.avgReturn, 1);
  assert.equal(s.bestReturn, 4);
  assert.equal(s.worstReturn, -2);
  assert.equal(s.firsts, 1);
  assert.equal(s.totalFees, 3000);
  assert.equal(summarize([]), null);
});
test('깨진 저장값은 빈 목록으로 읽는다', () => {
  assert.deepEqual(parseRecords('{oops'), []);
  assert.deepEqual(parseRecords('{"a":1}'), []);
  assert.deepEqual(parseRecords(null), []);
  assert.equal(parseRecords(JSON.stringify([rec('1', 1), { code: 2 }])).length, 1);
});

test('예전 혼자 연습 1위 기록도 사람끼리 겨룬 1위 횟수에서는 뺀다', () => {
  const s = summarize([rec('1', 4, 1), { ...rec('2', 2, 2), mode: 'friend', bestHuman: true }])!;
  assert.equal(s.firsts, 1);
  assert.equal(s.humanFirsts, 1);
});

test('소액 손익을 반올림한 ±0.00%와 실제 보합을 구분한다',async()=>{
  const {displayReturn,exactReturn}=await import('../client/src/recordStore');
  assert.equal(displayReturn(-0.0035),'손실 0.01% 미만');
  assert.equal(displayReturn(0.00001),'수익 0.01% 미만');
  assert.equal(displayReturn(-.01),'−0.01%');
  assert.equal(exactReturn(-.00951),'−0.00951%');
  assert.equal(exactReturn(0.00001),'+0.00001%');
  assert.equal(displayReturn(0),'0.00%');
  assert.equal(displayReturn(1.2),'+1.20%');
});

test('기기 기록의 단독 우승 연속 횟수와 같은 기록 재방문을 구분한다',async()=>{
  const {recentPerformance}=await import('../client/src/recordStore');
  const winner={...rec('one',3),soloFirst:true};
  const other={...rec('two',2),soloFirst:true};
  const list=[winner,other,rec('tie',0),winner];
  assert.deepEqual(recentPerformance(list),{best:3,winRun:2,raised:false});
  assert.equal(recentPerformance(list.slice(0,3)).raised,true);
  assert.equal(recentPerformance([other]).raised,false);
});
