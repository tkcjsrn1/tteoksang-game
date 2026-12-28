import {useState,useEffect} from 'react';
import {WEEKLY_ARTICLES} from '../../shared/ranking';
import {choices,predictionText} from './prediction';
import type {RoomView} from '../../shared/types';
import {BOOK,readBook,collect,weekOf,comparison,weeklyStats,answerReview} from './seasonBook';
import {store} from './net';

export function seasonReplay(view:RoomView){
  const week=view.seasonBookWeek;
  if(week==null)return '한 판 더';
  if(week!==weekOf(view.serverNow))return '시즌 한 판 더';
  const book=collect(readBook(store.get(BOOK),week),view);
  return book.articles.length<=WEEKLY_ARTICLES-2&&view.news.length===2&&week===weekOf(view.serverNow+60_000)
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
  const {answered,correct,pending,quiz,solved}=weeklyStats(book);
  const title=['기대 분석가','단서 수집가','뉴스 탐정','결과 해설가'][week%4];
  const currentWeek=week===weekOf(view?.serverNow??Date.now());
  const repeat=view?.phase==='recap'&&comparison(book,view);
  const prompt=currentWeek&&pending&&view?.status==='finished';
  return <>
  {repeat&&<section className="panel season-compare">
    <h3>{repeat.previous===repeat.current?'같은 기사, 같은 결과':'같은 기사, 달라진 결과'}</h3>
    <p><span>지난번</span> {repeat.previous}</p>
    <p><span>이번</span> <b>{repeat.current}</b></p>
    <p><span>기대</span> {repeat.expectation}</p>
  </section>}
  {children}
  {repeat&&<p className="hint repeat-reason">같은 단서여도 실제 결과는 판마다 다시 정해요. {repeat.reason}</p>}
  <details className={prompt?'notebook quiz-ready':'notebook'} onToggle={e=>{
      if(prompt&&e.currentTarget.open)e.currentTarget.scrollIntoView({block:'start'});
    }}>
    <summary>{prompt&&<b>복습 퀴즈 풀기 · {quiz.filter(a=>a.review?.pick).length}/3</b>}
      {currentWeek?'이번 주':'지난 주차'} 기사 수첩 · {count}/{WEEKLY_ARTICLES} {count===WEEKLY_ARTICLES?'완성 · '+title+(pending&&!prompt&&currentWeek&&!view?' · 복습 퀴즈':''):''}</summary>
    <p className="hint">이 기기에서 공개된 기사예요. 월요일에 새로 시작해요.</p>
    <p className="weekly-score"><span>첫 예측 {answered?correct+'/'+answered+' 적중 ('+Math.round(correct*100/answered)+'%)':'기록 없음'}</span>
      {book.best!=null&&<span>한 판 최다 {book.best}개 적중</span>}</p>
    <p className="hint">처음 읽을 때 답한 기사만 세요. {count<WEEKLY_ARTICLES&&<>이번 주 {WEEKLY_ARTICLES-count}편 더 모으면 〈{title}〉 칭호와 복습 퀴즈가 열려요.</>}</p>
    {quiz.length===3&&<div className="weekly-quiz">
      <b>첫 결과 복습 · {quiz.filter(a=>a.review?.pick).length}/3</b>
      {quiz.filter(a=>a.review?.pick).map(a=><p key={a.id}>{a.review!.pick===a.review!.verdict?'정답':'오답'} · {a.review!.actual} · {predictionText[a.review!.verdict]}<br/>{a.review!.reason}</p>)}
      {pending?.review&&currentWeek?<div key={pending.id}>
        <p>{pending.title}</p>
        <p>시장 기대 · {pending.review.expectation}<br/>실제 · {pending.review.actual}</p>
        <p>기대와 비교하면 어땠나요?</p>
        {choices.map(c=><button type="button" className="ghost" key={c} onClick={()=>{
          const fresh=readBook(store.get(BOOK),week);
          const next=answerReview(fresh,pending.id,c);
          if(next===fresh)return;
          store.set(BOOK,JSON.stringify(next));
          setBook(next);
        }}>{predictionText[c]}</button>)}
      </div>:!pending&&<strong role="status">복습 완료 · {solved}/3 정답</strong>}
    </div>}
    {book.articles.map(a=><div key={a.id}><b>{a.title}</b>
      <p>{a.previous&&<>지난 결과 {a.previous} → </>}{a.result}</p></div>)}
    <button type="button" className="link" onClick={()=>{
      const current=readBook(store.get(BOOK),week);
      if(current.articles.length)store.set(BOOK,JSON.stringify({week,articles:[],clearedThrough:Math.max(...current.articles.map(a=>a.at))}));
      setCleared(true);
    }}>이 기기의 수첩 비우기</button>
  </details></>;
}
