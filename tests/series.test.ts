import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GameRoom} from '../server/src/room';
import {nextSeries,scoreAfter} from '../server/src/series';
import {challengeName} from '../shared/friends';

function duel(ids:string[],winner:string,previous?:GameRoom){
  const r=GameRoom.create({mode:'friend',code:'888888',now:1,settings:{pace:'quick'}});
  if(previous)r.s.seriesSeed=nextSeries(previous);
  for(const id of ids){
    const p=r.player(r.join(null,2).token)!;
    p.accountId=id;
    if(winner===id)p.cash+=50;
  }
  r.s.status='finished';
  return r;
}
test('무승부만 있으면 결정전이 아니다. 연결한 같은 두 명만 1승 1패를 양쪽에 표시하고 2승에서 끝난다',()=>{
  const draw=duel(['a','b'],'');
  assert.equal(challengeName({mine:1,other:1,series:scoreAfter(draw,'a')}),'번개전');
  const one=duel(['a','b'],'a');
  const two=duel(['b','a'],'b',one);
  for(const id of ['a','b']){
    const series=scoreAfter(two,id);
    assert.deepEqual(series,{wins:1,losses:1,draws:0});
    assert.equal(challengeName({mine:id==='a'?2:1,other:id==='a'?1:2,series}),'승부 결정전');
  }
  const three=duel(['a','b'],'b',two);
  assert.equal(scoreAfter(three,'b')!.wins,2);
  assert.equal(nextSeries(three),undefined);
  assert.equal(scoreAfter(duel(['a','c'],'a',two),'a')!.wins,1);
  assert.equal(scoreAfter(duel(['a','b','c'],'a',two),'a'),undefined);
});
