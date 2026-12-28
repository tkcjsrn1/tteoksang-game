import type {RoomView,RoundResult} from '../../shared/types';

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
