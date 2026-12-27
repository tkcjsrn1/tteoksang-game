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
  const right=stage?.card.targets[0]===buy.code && !!stage.result && r.predictions.some(q=>q.round===buy.round&&q.correct);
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
