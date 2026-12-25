import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { WebSocket } from 'ws';
import { Hub } from '../server/src/hub';
import { MemoryStore } from '../server/src/store';
import type { ClientMsg, ServerMsg } from '../shared/types';

async function socket(base:string, cookie = '', origin=base) {
  const ws = new WebSocket(base.replace('http:', 'ws:') + '/ws', { origin, headers:{cookie} });
  const messages: ServerMsg[] = [];
  ws.on('message', raw => messages.push(JSON.parse(raw.toString())));
  await once(ws,'open');
  return {
    send: (msg:ClientMsg) => ws.send(JSON.stringify(msg)),
    async read<T extends ServerMsg['t']>(type:T) {
      const deadline=Date.now()+5000;
      while (Date.now() < deadline) {
        const found=messages.findIndex(m=>m.t===type);
        if(found!==-1) return messages.splice(found,1)[0] as Extract<ServerMsg,{t:T}>;
        await new Promise(r=>setTimeout(r,10));
      }
      throw Error(type+' 응답이 없습니다');
    }
  };
}

test('랭크는 로그인한 네 계정만 참가하며 코드·관전·중복 매칭을 막고 재시작 후 같은 자리를 복원한다', async () => {
  const store = new MemoryStore();
  let hub = new Hub({store});
  let base = 'http://127.0.0.1:' + await hub.listen(0);
  try {
    const people = await Promise.all([1,2,3,4].map(()=>store.accounts.register()));
    const cookies = people.map(person=>'tteoksang_session='+person.session);
    const guest=await socket(base);
    guest.send({t:'rankJoin'});
    await guest.read('error');
    const other=await socket(base,cookies[0],'https://other.invalid');
    other.send({t:'rankJoin'});
    await other.read('error');
    const custom = await fetch(base+'/api/rooms',{method:'POST',body:'{"mode":"ranked"}'});
    assert.equal(custom.status,400);
    const cancelled=await socket(base,cookies[0]);
    cancelled.send({t:'rankJoin'});
    await cancelled.read('waiting');
    cancelled.send({t:'rankCancel'});
    await cancelled.read('rankCancelled');
    const players=await Promise.all(cookies.map(key=>socket(base,key)));
    const first=players[0];
    first.send({t:'rankJoin'});
    assert.equal((await first.read('waiting')).count,1);
    const secondTab=await socket(base,cookies[0]);
    secondTab.send({t:'rankJoin'});
    await secondTab.read('error');
    for(const p of players.slice(1)) p.send({t:'rankJoin'});
    const {code}=await first.read('matched');
    // 대기 취소를 보내기 직전에 성사된 랭크가 있으면 해당 방으로 복귀해야 한다.
    players[3].send({t:'rankCancel'});
    assert.equal((await players[3].read('matched')).code,code);
    assert.equal((await players[3].read('matched')).code,code);
    assert.equal((await fetch(base+'/api/rooms/'+code)).status,404);
    const room=hub.rooms.get(code)!;
    guest.send({t:'hello',code,token:room.humans[0].token});
    await guest.read('error');
    first.send({t:'hello',code,display:true});
    await first.read('error');
    first.send({t:'hello',code,token:room.humans[1].token});
    assert.equal((await first.read('welcome')).token,null);
    const {view}=await first.read('view');
    assert.equal(view.you.id,room.humans[0].id);
    assert.equal(view.you.isHost,false);
    assert.equal(view.leaderboard.length,4);
    secondTab.send({t:'rankJoin'});
    assert.equal((await secondTab.read('matched')).code,code);
    assert.equal(hub.rooms.size,1);
    await hub.close();
    hub = new Hub({store});
    base='http://127.0.0.1:'+await hub.listen(0);
    const rejoined=await socket(base,cookies[0]);
    rejoined.send({t:'hello',code});
    const after=(await rejoined.read('view')).view;
    assert.equal(after.you.id,view.you.id);
    assert.equal(after.round,view.round);
    assert.deepEqual(after.portfolio,view.portfolio);
    const profile=await (await fetch(base+'/api/player',{headers:{cookie:cookies[0]}})).json();
    assert.equal(profile.profile.active,code);
    assert.equal(profile.profile.history.length,0);
  } finally {await hub.close();}
});
