import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GameRoom} from '../server/src/room';
import {Duels} from '../server/src/duel';

function setup(){
  const room=GameRoom.create({code:'123456',mode:'friend',now:1,settings:{pace:'quick'}});
  const [a,b]=['a','b'].map(id=>{
    const token=room.join(null,2).token!;
    const p=room.player(token)!;
    p.accountId=id;
    p.predictions={1:{stageId:'private',choice:'up',confidence:70,correct:true},
      2:{stageId:'secret',choice:'meet',confidence:null,correct:null}};
    return {room,token,role:'player' as const,account:{id}};
  });
  room.s.status='finished';
  return {room,a,b};
}
const share={t:'duel',action:'share',enabled:true} as const;
test('예측은 본인 인증과 친구 양쪽 동의가 모두 필요하며 철회하거나 친구 해제 시 다시 감춘다',async()=>{
  const {a,b,room}=setup();
  const d=new Duels(async()=>true,()=>0);
  assert.equal(await new Duels(async()=>false,()=>0).act(a,share),false);
  for(const bad of [{...a,account:b.account},{...a,account:undefined},{...a,role:'spectator' as const}]){
    assert.equal(await d.act(bad,share),false);
  }
  room.s.status='playing';
  assert.equal(await d.act(a,share),false);
  room.s.status='finished';
  assert.ok(await d.act(a,share));
  assert.equal(d.view(b)?.other,undefined);
  assert.equal(d.view(a)?.other,undefined);
  assert.ok(await d.act(b,share));
  assert.deepEqual(d.view(a)?.other,[{round:1,choice:'up',confidence:70,correct:true}]);
  for(const role of ['display','operator','spectator'] as const)assert.equal(d.view({...a,role}),undefined);
  assert.equal(d.view({...a,account:b.account}),undefined);
  assert.ok(await d.act(b,{...share,enabled:false}));
  assert.equal(d.view(a)?.other,undefined);
  assert.equal(d.view(b)?.other,undefined);
  assert.ok(d.clear(room,'a','b'));
  assert.equal(d.view(a),undefined);
});
test('친구 확인 중에 철회한 동의는 뒤늦게 적용하지 않는다',async()=>{
  const {a}=setup();
  const d=new Duels(async()=>true,()=>0);
  const waiting=d.act(a,share);
  await d.act(a,{...share,enabled:false});
  assert.equal(await waiting,false);
  assert.equal(d.view(a)?.sharing,false);
});

const extra={t:'duel',action:'extra',enabled:true} as const;
const answer={t:'duel',action:'answer',choice:'meet'} as const;
test('한 문제 더 · 무승부와 양쪽 동의 필요, 15초에만 공개, 재제출과 재시작 차단, 원래 판 불변',async()=>{
  const {a,b,room}=setup();
  let now=20;
  const d=new Duels(async()=>true,()=>now);
  room.humans[0].cash++;
  assert.equal(await d.act(a,extra),false);
  room.humans[0].cash--;
  const snapshot=JSON.stringify(room.s);
  assert.equal(await d.act(a,answer),false);
  assert.ok(await d.act(a,extra));
  assert.equal(d.view(b)?.question,undefined);
  assert.ok(await d.act(a,{...extra,enabled:false}));
  assert.ok(await d.act(b,extra));
  assert.equal(d.view(a)?.question,undefined);
  assert.ok(await d.act(a,extra));
  const q=d.view(b)!.question!;
  assert.equal(q.endsAt,15020);
  assert.deepEqual(Object.keys(q).sort(),['choice','clue','endsAt','expectation','facts','headline','options','scenarios']);
  assert.deepEqual(q.options,d.view(a)?.question?.options);
  const pick=q.options![0];
  const invalid=(['up','meet','down'] as const).find(c=>!q.options!.includes(c));
  if(invalid)assert.equal(await d.act(a,{...answer,choice:invalid}),false);
  assert.equal(await d.act(a,{...answer,choice:'bad' as 'meet'}),false);
  assert.ok(await d.act(a,{...answer,choice:pick}));
  assert.equal(await d.act(a,{...answer,choice:'down'}),false);
  assert.equal(d.view(b)?.question?.choice,undefined);
  assert.equal(d.view(a)?.question?.choice,pick);
  assert.equal(d.expire(room,15019),false);
  assert.equal(d.view(b)?.question?.result,undefined);
  now=15020;
  assert.equal(await d.act(b,answer),false);
  assert.equal(d.expire(room,now),true);
  assert.equal(d.expire(room,now),false);
  assert.equal(d.view(b)?.question?.result?.other,pick);
  assert.ok(q.options!.includes(d.view(b)?.question?.result?.verdict!));
  if(invalid)assert.ok(d.view(b)?.question?.result?.gradingNote);
  assert.equal(d.view(b)?.other,undefined);
  assert.equal(await d.act(a,extra),false);
  assert.equal(JSON.stringify(room.s),snapshot);
});
test('랭크, 운영자, 세 명 방, 다음 판이 열린 방에서 연장전을 시작할 수 없다',async()=>{
  const {a,room}=setup();
  const d=new Duels(async()=>true,()=>1);
  room.s.rankedSeason=1;
  assert.equal(await d.act(a,extra),false);
  assert.equal(await d.act(a,share),false);
  delete room.s.rankedSeason;
  room.s.operatorToken='test';
  assert.equal(await d.act(a,extra),false);
  room.s.operatorToken=null;
  room.s.nextRoomCode='999999';
  assert.equal(await d.act(a,extra),false);
  room.s.nextRoomCode=null;
  room.s.players.push({...room.humans[0],accountId:'third'});
  assert.equal(await d.act(a,extra),false);
  assert.equal(await d.act(a,share),false);
});

test('관계 확인 지연 중 연장 제안을 취소하고 재요청하면 마지막 동의만 남는다',async()=>{
  const {a,b}=setup();
  const checks:((ok:boolean)=>void)[]=[];
  const d=new Duels(()=>new Promise(resolve=>checks.push(resolve)),()=>1);
  const old=d.act(a,extra);
  await d.act(a,{...extra,enabled:false});
  const latest=d.act(a,extra);
  checks[1](true);
  assert.equal(await latest,true);
  checks[0](false);
  assert.equal(await old,false);
  assert.equal(d.view(b)?.invited,true);
  assert.ok(await d.act(a,{...extra,enabled:false}));
  assert.equal(d.view(b)?.invited,false);
});

import {comparePredictions} from '../client/src/prediction';
test('예측 승부는 함께 답한 라운드만 세고 서로 다른 선택 중 적중이 갈린 기사를 먼저 보여준다',()=>{
  const one={round:1,choice:'up' as const,confidence:null,correct:false};
  const two={...one,round:2,correct:true};
  const three={...two,round:3};
  const mine=[one,two,three];
  assert.equal(comparePredictions(mine,[]).winner,null);
  assert.equal(comparePredictions([one],[two]).winner,null);
  assert.equal(comparePredictions(mine,[one,two]).winner,'무승부');
  const other=[{...one,choice:'meet' as const},{...one,round:2,choice:'down' as const}];
  const score=comparePredictions(mine,other);
  assert.equal(score.total,2);
  assert.equal(score.a,1);
  assert.equal(score.b,0);
  assert.equal(score.split?.a.round,2);
  assert.equal(comparePredictions(other,mine).winner,'친구 승리');
});
