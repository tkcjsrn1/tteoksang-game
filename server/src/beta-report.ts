import { areas, frequency, kinds, reasons, type Area, type Kind, type Metric } from '../../shared/beta';
import { DAY_MS } from '../../shared/daily';
import type { Counter } from './beta';

function fraction(value:number,base:number) {
  if(!base) return value?'집계 확인':'—';
  if(value>base) return '집계 확인';
  return value+'/'+base+' ('+(value*100/base).toFixed(1)+'%)';
}

/** 전날 방문 분모를 구하려고 기간 직전의 하루도 읽는다. 오늘은 잠정치다. */
export function report(rows:Counter[],today:number,days:number) {
  const byDay = new Map<number,Map<string,number>>();
  const total = new Map<string,number>();
  for(const {day,item,total:count} of rows) {
    if(day>today||day<today-days)continue;
    if(item.startsWith('usage/')){
      const counts = byDay.get(day)??new Map<string,number>();
      counts.set(item.slice(6),count);
      byDay.set(day,counts);
    } else if(item.startsWith('feedback/')&&day>today-days){
      total.set(item,(total.get(item)??0)+count);
    }
  }
  const activity=Array.from({length:days},(_,i)=>{
    const day=today-i;
    const n=(key:Metric)=>byDay.get(day)?.get(key)??0;
    return {
      날짜:new Date(day*DAY_MS).toISOString().slice(0,10), 방문:n('visit'), 첫판:n('play'),
      예측:fraction(n('predict'),n('play')), 체결:fraction(n('fill'),n('play')),
      완주:fraction(n('finish'),n('play')), 재대전이동:fraction(n('again'),n('finish')),
      챌린지:n('challenge'), 전날방문후재방문:fraction(n('back'),byDay.get(day-1)?.get('visit')??0)
    };
  });
  const feedback=[...total].sort((a,b)=>b[1]-a[1]).map(([item,건수])=>{
    const [,area,kind,reason,freq]=item.split('/');
    const options:Record<string,string>=reasons[kind as Kind]??{};
    return {화면:areas[area as Area],분류:kinds[kind as Kind],항목:options[reason],
      반복:frequency[freq as keyof typeof frequency]??'—',건수};
  });
  return {activity,feedback};
}
