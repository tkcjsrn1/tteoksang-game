import type {RoomView,PredictionChoice} from '../../shared/types';
import {seasonAt,seasonWeek,WEEKLY_ARTICLES} from '../../shared/ranking';

export const BOOK='season-book-v1';
export const weekOf=(time:number)=>(seasonAt(time)-1)*8+seasonWeek(time);
type Review={expectation:string;actual:string;reason:string;verdict:PredictionChoice;pick?:PredictionChoice};
type Article={id:string;title:string;result:string;previous?:string;at:number;firstCorrect?:boolean;review?:Review};
export interface Book {week:number;articles:Article[];quizIds?:string[];clearedThrough?:number;best?:number}
const validChoice=(x:unknown)=>x==='up'||x==='meet'||x==='down';
function valid(a:Article){
  const r=a?.review;
  return a&&Number.isFinite(a.at)&&[a.id,a.title,a.result,a.previous??''].every(k=>typeof k==='string')&&
    (a.firstCorrect==null||typeof a.firstCorrect==='boolean')&&
    (!r||[r.expectation,r.actual,r.reason].every(k=>typeof k==='string')&&validChoice(r.verdict)&&(r.pick==null||validChoice(r.pick)));
}
export function readBook(raw:string|null,week:number):Book{
  try{
    const b=JSON.parse(raw??'null');
    if(b&&b.week===week&&Array.isArray(b.articles)&&b.articles.length<=WEEKLY_ARTICLES&&
      (b.clearedThrough==null||Number.isFinite(b.clearedThrough))&&
      (b.best==null||[0,1,2].includes(b.best))&&b.articles.every(valid)&&
      new Set(b.articles.map((a:Article)=>a.id)).size===b.articles.length)return b;
  }catch{}
  return {week,articles:[]};
}
export function collect(book:Book,view:Pick<RoomView,'seasonBookAt'|'news'|'seasonBookWeek'|'prediction'|'report'>){
  const at=view.seasonBookAt;
  if(view.seasonBookWeek!==book.week||at==null||at<=(book.clearedThrough??-1))return book;
  const articles=[...book.articles];
  for(const n of view.news){
    const first=n.cards[0];
    if(!first?.result)continue;
    const {card,result}=first;
    const old=articles.find(a=>a.id===card.stageId);
    if(old&&old.at>=at)continue;
    const answer=view.report?.predictions.find(p=>p.round===n.round)?.correct??
      (view.prediction?.stageId===card.stageId?view.prediction.correct:null);
    // 첫 공개 때의 판단과 퀴즈는 같은 기사에 다른 결말이 나와도 바뀌지 않는다.
    const review=old?.review??(result.verdict&&{expectation:card.expectation,actual:result.actual,
      reason:result.impacts[0]?.reason??result.gap,verdict:result.verdict});
    const next={id:card.stageId,title:card.headline,at,result:result.actual,previous:old?.result,
      firstCorrect:old?old.firstCorrect:answer??undefined,review};
    if(old)articles[articles.indexOf(old)]=next;
    else if(articles.length<WEEKLY_ARTICLES)articles.push(next);
  }
  if(!view.report?.predictions.length)return {...book,articles};
  const correct=view.report.predictions.filter(p=>p.correct).length;
  return {...book,articles,best:Math.max(book.best??0,correct)};
}

/** 첫 공개 때의 판정만 쓴다. 진행 중인 이전 버전 수첩은 이미 푼 문제부터 이어 간다. */
function reviewSet(book:Book){
  if(book.articles.length!==WEEKLY_ARTICLES)return [];
  const pool=book.articles.filter(a=>a.review);
  if(pool.length<3)return [];
  const ids=book.quizIds;
  if(Array.isArray(ids)&&ids.length===3&&new Set(ids).size===3&&ids.every(id=>pool.some(a=>a.id===id))){
    return ids.map(id=>pool.find(a=>a.id===id)!);
  }
  const chosen=pool.filter(a=>a.review!.pick).slice(0,3);
  const candidates=pool.filter(a=>!a.review!.pick)
    .sort((a,b)=>Number(b.firstCorrect===false)-Number(a.firstCorrect===false));
  while(chosen.length<3){
    const index=candidates.findIndex(a=>!chosen.some(b=>b.review!.verdict===a.review!.verdict));
    chosen.push(candidates.splice(Math.max(0,index),1)[0]);
  }
  return chosen;
}

export function weeklyStats(book:Book){
  const answered=book.articles.filter(a=>typeof a.firstCorrect==='boolean');
  const quiz=reviewSet(book);
  return {answered:answered.length,correct:answered.filter(a=>a.firstCorrect).length,quiz,
    solved:quiz.filter(a=>a.review?.pick===a.review?.verdict).length,
    pending:quiz.find(a=>!a.review?.pick)};
}

export function answerReview(book:Book,id:string,pick:PredictionChoice){
  const {pending:next,quiz}=weeklyStats(book);
  if(!next?.review||next.id!==id)return book;
  return {...book,quizIds:quiz.map(a=>a.id),articles:book.articles.map(a=>a!==next?a:{...a,review:{...next.review!,pick}})};
}

/** 예전 방을 다시 열었을 때 더 늦은 판의 결과를 지난 판으로 잘못 붙이지 않는다. */
export function comparison(book:Book,view:Pick<RoomView,'news'|'seasonBookAt'|'seasonBookWeek'>){
  const first=view.news.at(-1)?.cards[0];
  if(!first?.result||view.seasonBookWeek!==book.week)return;
  const entry=book.articles.find(a=>a.id===first.card.stageId&&a.at===view.seasonBookAt);
  if(!entry?.previous||entry.result!==first.result.actual)return;
  return {previous:entry.previous,expectation:first.card.expectation,current:entry.result,reason:first.result.impacts?.[0]?.reason};
}
