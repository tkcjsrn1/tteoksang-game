import {test} from 'node:test';
import assert from 'node:assert/strict';
import {roundTrip,reconciledRound,profitParts,tradeExplanation} from '../client/src/decision';
import type {RoomView,RoundResult} from '../shared/types';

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
