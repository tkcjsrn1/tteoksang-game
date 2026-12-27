import type {RoomView} from '../../shared/types';
import {seasonAt,seasonWeek} from '../../shared/ranking';

export const BOOK='season-book-v1';
export const weekOf=(time:number)=>(seasonAt(time)-1)*8+seasonWeek(time);
type Article={id:string;title:string;result:string;previous?:string;at:number};
export interface Book {week:number;articles:Article[];clearedThrough?:number}
export function readBook(raw:string|null,week:number):Book{
  try{
    const b=JSON.parse(raw??'null');
    if(b&&b.week===week&&Array.isArray(b.articles)&&b.articles.length<=4&&
      (b.clearedThrough==null||Number.isFinite(b.clearedThrough))&&
      b.articles.every((a:Article)=>a&&Number.isFinite(a.at)&&[a.id,a.title,a.result,a.previous??''].every(k=>typeof k==='string')))return b;
  }catch{}
  return {week,articles:[]};
}
export function collect(book:Book,view:Pick<RoomView,'seasonBookAt'|'news'|'seasonBookWeek'>){
  const at=view.seasonBookAt;
  if(view.seasonBookWeek!==book.week||at==null||at<=(book.clearedThrough??-1))return book;
  const articles=[...book.articles];
  for(const n of view.news){
    const first=n.cards[0];
    if(!first?.result)continue;
    const {card,result}=first;
    const old=articles.find(a=>a.id===card.stageId);
    if(old&&old.at>=at)continue;
    const next={id:card.stageId,title:card.headline,at,result:result.actual,previous:old?.result};
    if(old)articles[articles.indexOf(old)]=next;
    else if(articles.length<4)articles.push(next);
  }
  return {...book,articles};
}

/** 예전 방을 다시 열었을 때 더 늦은 판의 결과를 지난 판으로 잘못 붙이지 않는다. */
export function comparison(book:Book,view:Pick<RoomView,'news'|'seasonBookAt'|'seasonBookWeek'>){
  const first=view.news.at(-1)?.cards[0];
  if(!first?.result||view.seasonBookWeek!==book.week)return;
  const entry=book.articles.find(a=>a.id===first.card.stageId&&a.at===view.seasonBookAt);
  if(!entry?.previous||entry.result!==first.result.actual)return;
  return {previous:entry.previous,expectation:first.card.expectation,current:entry.result};
}
