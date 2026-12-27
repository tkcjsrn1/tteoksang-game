import {useState,useEffect} from 'react';
import type {RoomView} from '../../shared/types';
import {BOOK,readBook,collect,weekOf,comparison} from './seasonBook';
import {store} from './net';

export function seasonReplay(view:RoomView){
  const week=view.seasonBookWeek;
  if(week==null)return '한 판 더';
  if(week!==weekOf(view.serverNow))return '시즌 한 판 더';
  const book=collect(readBook(store.get(BOOK),week),view);
  return book.articles.length===2&&view.news.length===2&&week===weekOf(view.serverNow+60_000)
    ?'새 기사 두 편 읽기':'시즌 한 판 더';
}

export function SeasonNotebook({view,children}:{view?:RoomView;children?:React.ReactNode}){
  const week=view?.seasonBookWeek??weekOf(Date.now());
  const [book,setBook]=useState(()=>readBook(store.get(BOOK),week));
  const [cleared,setCleared]=useState(false);
  useEffect(()=>{
    if(!view||view.seasonBookWeek==null||cleared)return;
    const next=collect(readBook(store.get(BOOK),week),view);
    setBook(next);
    if(weekOf(view.serverNow)===week)store.set(BOOK,JSON.stringify(next));
  },[week,view?.code,view?.round,view?.status,view?.seasonBookWeek,cleared]);
  if(view&&view.seasonBookWeek==null||!book.articles.length||cleared)return <>{children}</>;
  const count=book.articles.length;
  const repeat=view?.phase==='recap'&&comparison(book,view);
  return <>
  {repeat&&<section className="panel season-compare">
    <h3>{repeat.previous===repeat.current?'같은 기사, 같은 결과':'같은 기사, 달라진 결과'}</h3>
    <p><span>지난번</span> {repeat.previous}</p>
    <p><span>이번</span> <b>{repeat.current}</b></p>
    <p><span>기대</span> {repeat.expectation}</p>
  </section>}
  {children}
  <details className="notebook">
    <summary>{week===weekOf(view?.serverNow??Date.now())?'이번 주':'지난 주차'} 기사 수첩 · {count}/4 {count===4?'완성':''}</summary>
    <p className="hint">이 기기에서 공개된 기사예요. 월요일에 새로 시작해요.</p>
    {book.articles.map(a=><div key={a.id}><b>{a.title}</b>
      <p>{a.previous&&<>지난 결과 {a.previous} → </>}{a.result}</p></div>)}
    <button type="button" className="link" onClick={()=>{
      const current=readBook(store.get(BOOK),week);
      if(current.articles.length)store.set(BOOK,JSON.stringify({week,articles:[],clearedThrough:Math.max(...current.articles.map(a=>a.at))}));
      setCleared(true);
    }}>이 기기의 수첩 비우기</button>
  </details></>;
}
