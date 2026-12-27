import {test} from 'node:test';
import assert from 'node:assert/strict';
import {roundTrip,reconciledRound} from '../client/src/decision';
import type {RoomView,RoundResult} from '../shared/types';

test('예측을 맞히고도 95원 손실 · 매도 수수료에 포함된 세금은 한 번만 계산한다',()=>{
  const v={startCash:10000000,stocks:[],news:[{round:1,cards:[{card:{targets:['G01']},result:{}}]}],
    report:{value:9999905,fees:75,predictions:[{round:1,correct:true}]},
    portfolio:{holdings:[],fillLog:[
      {round:1,side:'buy',code:'G01',qty:1,price:18590,fee:19},
      {round:1,side:'sell',code:'G01',qty:1,price:18570,fee:56,tax:37}]}} as unknown as RoomView;
  const pair=roundTrip(v)!;
  assert.deepEqual([pair.price,pair.costs,pair.total,pair.right],[-20,75,-95,true]);
  v.portfolio!.fillLog[1].qty=2;
  assert.equal(roundTrip(v),undefined);
  v.portfolio!.fillLog[1].qty=1;v.report!.value++;
  assert.equal(roundTrip(v),undefined);
});
test('서로 다른 방향의 기여도가 비용과 맞을 때만 설명한다',()=>{
  const r={contributions:[{won:-500},{won:20100}],delta:19590,fees:10} as RoundResult;
  assert.equal(reconciledRound(r)?.best.won,20100);
  r.fees++;assert.equal(reconciledRound(r),undefined);
});
