import { koreaDay } from '../../shared/daily';
import type { Metric } from '../../shared/beta';
import { accountSupported } from './net';

const consent = 'tteoksang:usage-consent-v1';
const ledger = 'tteoksang:usage-today';
const firstGame = 'tteoksang:first-game';
type Day = { day:number; sent:Metric[] };

export function optedIn() {
  try { return accountSupported && localStorage.getItem(consent)==='yes'; }
  catch { return false; }
}

// 분석 요청은 게임 세션과 분리한다. 실패해도 주문·재연결을 막거나 재시도하지 않는다.
export function betaPost(route:'usage'|'feedback',data:object,signal?:AbortSignal) {
  return fetch('/api/beta/'+route,{
    method:'POST', credentials:'omit', referrerPolicy:'origin', mode:'same-origin', signal,
    headers:{'Content-Type':'application/json'}, body:JSON.stringify(data), keepalive:true
  });
}

export function chooseUsage(yes:boolean) {
  try {
    if (yes) {
      localStorage.setItem(consent,'yes');
      observe('visit');
    } else {
      localStorage.removeItem(consent);
      localStorage.removeItem(ledger);
      sessionStorage.removeItem(firstGame);
    }
    return optedIn()===yes;
  } catch { return false; }
}

export function observe(metric:Metric,room?:string) {
  if(!optedIn()) return;
  try {
    const today = koreaDay(Date.now());
    const prev:Day|null = JSON.parse(localStorage.getItem(ledger)??'null');
    const state:Day = prev?.day===today && Array.isArray(prev.sent) ? prev : {day:today,sent:[]};
    const count = (value:Metric) => {
      if(state.sent.includes(value)) return;
      state.sent.push(value);
      localStorage.setItem(ledger,JSON.stringify(state));
      void betaPost('usage',{metric:value}).catch(()=>{});
    };
    count('visit');
    if(prev?.day===today-1) count('back');
    if(metric==='visit'||metric==='back'||state.sent.includes(metric))return;
    if(metric==='challenge')return count(metric);
    // 같은 판의 체결·완주만 집계한다. 방 번호는 이 탭의 일시 저장소에만 쓰고 전송하지 않는다.
    if(!room)return;
    const marker=today+'/'+room;
    if(metric==='play')sessionStorage.setItem(firstGame,marker);
    else if(!state.sent.includes('play')||sessionStorage.getItem(firstGame)!==marker)return;
    if(metric==='again'&&!state.sent.includes('finish'))return;
    count(metric);
  } catch { /* 저장이 막힌 브라우저에서도 게임을 계속한다. */ }
}
