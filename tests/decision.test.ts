import {test} from 'node:test';
import assert from 'node:assert/strict';
import {carriedPosition,cashMovement,partialSale,roundTrip,reconciledRound,profitParts,tradeExplanation} from '../client/src/decision';
import type {RoomView,RoundResult} from '../shared/types';

test('거래 없는 봉은 앞선 체결만 누적하고 배당락 조정 후 기준가로 주가 변동을 표시한다',()=>{
  const day={round:2,basePrice:20580,closePrice:20460};
  const trades=[{round:1,side:'buy',qty:3},{round:1,side:'sell',qty:1},{round:3,side:'sell',qty:2}] as const;
  assert.deepEqual(carriedPosition(day,[...trades]),{qty:2,change:-240});
  assert.equal(carriedPosition(day,[]),undefined);
  assert.equal(carriedPosition({...day,round:3},[...trades]),undefined);
  assert.equal(carriedPosition({...day,round:4},[...trades]),undefined);
});

test('체결된 수량과 실제 가격으로 입출금을 계산하고 거래세를 두 번 빼지 않는다',()=>{
  assert.deepEqual(cashMovement({side:'sell',price:18640,qty:1,fee:56,tax:37}),{amount:18584,commission:19,tax:37});
  assert.deepEqual(cashMovement({side:'buy',price:18730,qty:3,fee:57}),{amount:56247,commission:57,tax:0});
});

test('부분 매도와 마감 보유 손익을 비용 전으로 검산하고 원금이나 비용이 다르면 생략한다',()=>{
  const m={code:'G01',round:1,qty:2,won:-1610,fees:95} as const;
  const day={basePrice:15800,closePrice:15040};
  const trades=[{side:'buy',price:15860,qty:3,fee:48},{side:'sell',price:15890,qty:1,fee:47,tax:31}] as const;
  assert.deepEqual(partialSale(m,day,[...trades]),{start:0,soldQty:1,sold:30,held:-1640});
  assert.equal(partialSale({...m,fees:96},day,[...trades]),undefined);
  assert.equal(partialSale({...m,won:-1611},day,[...trades]),undefined);
  assert.equal(partialSale(m,day,[trades[1],trades[0]]),undefined);
  // 시작 1주 100원 + 2주 110원 중 1주 매도 원가 107원. 남은 2주의 기준 금액은 213원.
  assert.deepEqual(partialSale({...m,won:40,fees:3},{basePrice:100,closePrice:120},[
    {side:'buy',price:110,qty:2,fee:2},{side:'sell',price:120,qty:1,fee:1}
  ]),{start:1,soldQty:1,sold:13,held:27});
});

test('예측을 맞히고도 95원 손실 · 매도 수수료에 포함된 세금은 한 번만 계산한다',()=>{
  const v={startCash:10000000,stocks:[],news:[{round:1,cards:[{card:{targets:['G01']},result:{}}]}],
    report:{value:9999905,fees:75,predictions:[{round:1,correct:true}]},
    portfolio:{holdings:[],fillLog:[
      {round:1,side:'buy',code:'G01',qty:1,price:18590,fee:19},
      {round:1,side:'sell',code:'G01',qty:1,price:18570,fee:56,tax:37}]}} as unknown as RoomView;
  const pair=roundTrip(v)!;
  assert.deepEqual([pair.price,pair.costs,pair.total,pair.right],[-20,75,-95,true]);
  v.report!.predictions[0].correct=false;
  assert.equal(roundTrip(v)?.right,false);
  v.report!.predictions=[];
  assert.equal(roundTrip(v)?.right,undefined,'미응답을 오답으로 설명하지 않는다');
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

test('보유분, 부분 매도, 배당을 합쳐 본인 최종 금액과 맞을 때만 요약한다',()=>{
  const view={startCash:1000,report:{value:1025,fees:5},portfolio:{
    holdings:[{price:110,qty:1}],dividendLog:[{amount:8}],fillLog:[
      {side:'buy',price:100,qty:2,fee:2},{side:'sell',price:112,qty:1,fee:3}
    ]}} as unknown as RoomView;
  assert.deepEqual(profitParts(view),{price:22,dividends:8,costs:5,total:25,traded:true});
  view.portfolio!.dividendLog=[];
  assert.equal(profitParts(view),undefined);
});

test('같은 가격의 왕복과 이익보다 큰 비용을 구별하고, 매도 시점 탓으로 돌리지 않는다',()=>{
  const explain=(price:number,costs:number,right?:boolean)=>tradeExplanation({price,costs,right,total:price-costs});
  assert.match(explain(0,87,true)!,/예측은 맞았지만.*같.*비용.*87원/);
  assert.match(explain(30,106,false)!,/30원.*비용.*106원/);
  assert.match(explain(10,31)!,/10원.*비용.*31원/);
  assert.doesNotMatch(explain(-10,75,true)!,/발표 전에 팔아/);
  assert.match(explain(100,50,false)!,/예측은 빗나갔지만/);
  assert.equal(explain(50,50,true),undefined);
});
