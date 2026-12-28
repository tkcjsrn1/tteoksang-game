import type {RoomView,RoundResult,PriceBreakdown,ReplayMoment,FillInfo} from '../../shared/types';

type Trade=Pick<FillInfo,'side'|'price'|'qty'|'fee'|'tax'>;

/** 선택한 일봉까지 체결된 수량만 쓴다. 배당락 조정 뒤의 기준가와 종가를 비교한다. */
export function carriedPosition(day:Pick<PriceBreakdown,'round'|'basePrice'|'closePrice'>,trades:(Pick<Trade,'side'|'qty'>&{round:number})[]){
  let qty=0;
  for(const t of trades){
    if(t.round===day.round)return;
    if(t.round<day.round)qty+=t.side==='buy'?t.qty:-t.qty;
  }
  if(qty>0)return {qty,change:qty*(day.closePrice-day.basePrice)};
}

/** 서버의 fee에는 거래세도 들어 있다. 미체결 예약금은 입출금에서 제외한다. */
export function cashMovement(f:Trade){
  const tax=f.tax??0;
  return {amount:f.price*f.qty+(f.side==='buy'?f.fee:-f.fee),commission:f.fee-tax,tax};
}

/** 이번 라운드의 가격 손익만 분리한다. 이전 보유분은 라운드 기준가, 비용은 별도다. */
export function partialSale(m:ReplayMoment,day:Pick<PriceBreakdown,'basePrice'|'closePrice'>,trades:Trade[]){
  if(m.qty<=0||!trades.some(t=>t.side==='sell'))return;
  let qty=trades.reduce((n,t)=>n+(t.side==='sell'?t.qty:-t.qty),m.qty);
  if(qty<0)return;
  const start=qty;
  let cost=qty*day.basePrice,sold=0,soldQty=0,fees=0;
  for(const t of trades){
    fees+=t.fee;
    if(t.side==='buy'){
      cost+=t.qty*t.price;
      qty+=t.qty;
    }else{
      if(qty<t.qty)return;
      const share=Math.round(cost*t.qty/qty);
      sold+=t.qty*t.price-share;
      soldQty+=t.qty;
      cost-=share;
      qty-=t.qty;
    }
  }
  const held=m.qty*day.closePrice-cost;
  if(qty!==m.qty||sold+held!==m.won||fees!==m.fees)return;
  return {start,soldQty,sold,held};
}

/** 끝난 한 판의 실제 손익에 정확히 대응하는 한 쌍만 설명한다. */
export function roundTrip(view:Pick<RoomView,'portfolio'|'report'|'news'|'startCash'|'stocks'>){
  const p=view.portfolio, r=view.report;
  if(!p||!r||p.dividendLog?.length||p.holdings.length||p.fillLog.length!==2)return;
  const [buy,sell]=p.fillLog;
  if(buy.side!=='buy'||sell.side!=='sell'||buy.qty!==sell.qty||buy.code!==sell.code||buy.round!==sell.round)return;
  const price=(sell.price-buy.price)*buy.qty;
  const costs=buy.fee+sell.fee;
  if(price-costs!==r.value-view.startCash||costs!==r.fees)return;
  const stage=view.news.find(n=>n.round===buy.round)?.cards[0];
  const right=stage?.card.targets[0]===buy.code && stage.result
    ? r.predictions.find(q=>q.round===buy.round)?.correct : undefined;
  return {buy,sell,price,costs,right,name:view.stocks.find(s=>s.code===buy.code)?.name,total:price-costs};
}

/** 배당·슬리피지 등을 중복 합산하지 않는다. */
export function reconciledRound(r:RoundResult|null|undefined){
  if(!r||r.contributions.length<2||r.contributions.reduce((n,c)=>n+c.won,-r.fees)!==r.delta)return;
  const sorted=[...r.contributions].sort((a,b)=>b.won-a.won);
  const best=sorted[0],worst=sorted[sorted.length-1];
  if(best.won<=0||worst.won>=0)return;
  return {best,worst};
}

/** 체결 내역과 남은 주식 평가액으로 판 전체를 검산한다. 수수료에는 거래세가 포함된다. */
export function profitParts(view:Pick<RoomView,'portfolio'|'report'|'startCash'>){
  const p=view.portfolio, report=view.report;
  if(!p||!report)return;
  const price=p.fillLog.reduce((n,f)=>n+(f.side==='sell'?1:-1)*f.price*f.qty,0)
    +p.holdings.reduce((n,h)=>n+h.price*h.qty,0);
  const dividends=(p.dividendLog??[]).reduce((n,d)=>n+d.amount,0);
  const costs=p.fillLog.reduce((n,f)=>n+f.fee,0);
  const total=price+dividends-costs;
  if(costs!==report.fees||total!==report.value-view.startCash)return;
  return {price,dividends,costs,total,traded:p.fillLog.length>0};
}

/** 단순 왕복의 가격 차이와 실제 비용만 설명한다. 발표 후 보유했을 경우는 추정하지 않는다. */
export function tradeExplanation({price,costs,right,total}:{
  price:number; costs:number; right?:boolean; total:number
}){
  const prefix=right===true?'예측은 맞았지만 ':'';
  const paid=costs.toLocaleString('ko-KR')+'원';
  if(total<0){
    if(price===0)return prefix+'사고판 가격은 같고 비용으로 '+paid+'이 나갔어요.';
    if(price>0)return prefix+'매매 차익 '+price.toLocaleString('ko-KR')+'원보다 비용 '+paid+'이 더 컸어요.';
    if(right)return prefix+'매도가가 매수가보다 낮았어요.';
  }
  if(total>0&&right===false)return '예측은 빗나갔지만 매매 차익이 비용보다 컸어요.';
}
