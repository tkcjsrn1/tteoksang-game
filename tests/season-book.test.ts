import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collect,readBook,weekOf,comparison,weeklyStats,answerReview} from '../client/src/seasonBook';
import type {RoomView} from '../shared/types';
test('주간 수첩은 공개 전 결과를 무시하고 지난 결과를 중복 갱신하지 않는다',()=>{
  const t=Date.parse('2026-12-28T00:00:00+09:00');
  const week=weekOf(t-1);
  assert.equal(weekOf(t),week+1);
  const view=(code:string,actual?:string)=>({code,seasonBookAt:code==='a'?1:2,seasonBookWeek:week,news:[{round:1,cards:[{
    card:{stageId:'w-heat',headline:'교체'},result:actual?{actual}:null}]}]} as RoomView);
  const empty=readBook(null,week);
  assert.deepEqual(collect(empty,view('a')),empty);
  const one=collect(empty,view('a','19대'));
  const two=collect(one,view('b','36대'));
  assert.deepEqual(collect(two,view('b','36대')),two);
  assert.deepEqual(collect(two,view('a','19대')),two);
  const cleared={week,articles:[],clearedThrough:2};
  assert.deepEqual(collect(cleared,view('b','36대')),cleared);
  assert.equal(two.articles[0].previous,'19대');
  assert.equal(comparison(two,view('a','19대')),undefined);
  assert.equal(comparison(two,view('b')),undefined);
  assert.equal(comparison(two,view('b','36대'))?.previous,'19대');
  assert.equal(comparison(cleared,view('b','36대')),undefined);
  assert.equal(comparison(two,{...view('b','36대'),seasonBookWeek:week+1}),undefined);
  assert.equal(readBook(JSON.stringify(two),week+1).articles.length,0);
  assert.deepEqual(readBook('{',week),empty);
});
import {SEASON_NEWS} from '../server/src/season-news';
import {questions} from '../server/src/uncertainty';
test('시즌 48개 기사 모두 발표 전 모르는 내용과 알려진 내용을 하나씩 갖는다',()=>{
  for(const arc of SEASON_NEWS.flat())assert.equal(new Set(questions[arc.stages[0].id]).size,2);
});

import {ARCS} from '../server/src/content';
test('번개전 후보마다 해당 기사에서 읽을 수 있는 정보와 남은 변수를 구분한다',()=>{
  for(const arc of ARCS.filter(a=>a.id!=='dividend')){
    assert.equal(new Set(questions[arc.stages[0].id]).size,2,arc.id);
  }
});

import {gradingNote,reasoning} from '../server/src/reasoning';
test('모든 시즌·번개전 첫 기사의 반론 문제는 예측에 따라 정답을 바꾸고 문장 복사를 피한다',()=>{
  for(const arc of [...SEASON_NEWS.flat(),...ARCS.filter(a=>a.id!=='dividend')]){
    const {id,remaining,clue}=arc.stages[0];
    const up=reasoning(id,'up')!,down=reasoning(id,'down')!;
    const stage=arc.stages[0];
    const outcomes=new Set(stage.outcomes.filter(o=>o.weight>0).map(o=>o.verdict));
    assert.equal(Boolean(gradingNote(stage)),outcomes.size===2,id);
    if(id==='chip2-1')assert.match(gradingNote(stage)!,/전량.*단독 수주.*기대 수준/);
    assert.ok(up?.reason,id);
    assert.notEqual(up.answer,up.alternative,id);
    assert.equal(up.answer,down.alternative,id);
    assert.equal(up.alternative,down.answer,id);
    for(const text of [up.answer,down.answer]){
      assert.ok(![remaining,clue,...questions[id]].includes(text),id);
    }
  }
});

test('첫 세 편 판정이 같아도 틀린 문제와 다른 판정을 우선하고 이전 수첩의 답은 살린다',()=>{
  const book=readBook(JSON.stringify({week:1,articles:['down','down','down','meet','up','down','up','up'].map((verdict,i)=>({
    id:String(i),at:1,title:'기사',result:'첫 결과',firstCorrect:i!==2,
    review:{verdict,actual:'첫 결과',expectation:'기대',reason:'이유'}
  }))}),1);
  const ids=weeklyStats(book).quiz.map(a=>a.id);
  assert.deepEqual(ids,['2','3','4']);
  const saved=readBook(JSON.stringify(answerReview(book,'2','down')),1);
  assert.deepEqual(weeklyStats(saved).quiz.map(a=>a.id),ids);
  assert.equal(weeklyStats(saved).pending?.id,'3');
  book.articles[0].review!.pick='down';
  assert.equal(weeklyStats(book).solved,1);
  assert.equal(weeklyStats(book).pending?.id,'3');
});

test('주간 8편을 모으면 첫 공개 결과로만 복습하고 반복 게임과 새로고침에도 점수를 보존한다',()=>{
  const view=(n:number,changed=false)=>({
    seasonBookAt:n+1,seasonBookWeek:10,
    news:[{round:1,cards:[{card:{stageId:String(n%8),headline:'기사 '+n%8,expectation:'10대'},
      result:{actual:changed?'9대':'10대',verdict:changed?'down':'meet',impacts:[{reason:'출하'}]}}]}],
    report:{predictions:n%2===0?[{round:1,correct:!changed}]:[]}
  } as RoomView);
  let book=readBook(null,10);
  for(let i=0;i<8;i++){
    assert.equal(weeklyStats(book).quiz.length,0);
    book=collect(book,view(i));
  }
  assert.equal(book.articles.length,8);
  assert.equal(weeklyStats(book).answered,4);
  assert.equal(weeklyStats(book).correct,4);
  assert.equal(book.best,1);
  assert.equal(answerReview(book,'2','up'),book);
  book=answerReview(book,'0','meet');
  assert.equal(answerReview(book,'0','up'),book);
  book=readBook(JSON.stringify(book),10);
  book=collect(book,view(8,true));
  assert.equal(book.articles[0].result,'9대');
  assert.equal(book.articles[0].review?.actual,'10대');
  assert.equal(weeklyStats(book).correct,4);
  assert.equal(book.best,1);
  book=answerReview(answerReview(book,'1','up'),'2','meet');
  assert.equal(weeklyStats(book).pending,undefined);
  assert.equal(weeklyStats(book).solved,2);
  assert.equal(readBook(JSON.stringify(book),11).articles.length,0);
  const previous={week:10,articles:book.articles.slice(0,4).map(({id,title,at,result})=>({id,title,at,result}))};
  assert.deepEqual(readBook(JSON.stringify(previous),10),previous);
});
