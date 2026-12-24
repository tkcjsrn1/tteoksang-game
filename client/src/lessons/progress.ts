import { store } from '../net';
import { candleCases, LESSONS } from './data';

const questions = (id:string) => id === 'candle' ? candleCases.map(c=>c.id) : ['main'];
const key = (id:string,question:string) => 'lesson:'+id+':'+question;
export function markAnswer(id:string,correct:boolean,question='main',hintUsed=false) {
  const name = key(id,question);
  if (correct) {
    store.set('passed:'+id,'1');
    // 도움을 받아 고친 문제도 다음에 혼자 다시 풀 수 있게 남깁니다.
    if (hintUsed) store.set(name,'review');
    else store.del(name);
  } else store.set(name,'miss');
}
export function lessonProgress(id:string) {
  const retry = questions(id).find(q=>store.get(key(id,q)));
  return {retry,passed:store.get('passed:'+id)==='1'};
}
export function lessonSummary() {
  const ready = LESSONS.filter(l=>l.ready);
  return { total:ready.length, passed:ready.filter(l=>lessonProgress(l.id).passed).length,
    review:ready.filter(l=>lessonProgress(l.id).retry) };
}
