import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collect,readBook,weekOf,comparison} from '../client/src/seasonBook';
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
