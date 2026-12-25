import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Hub } from '../server/src/hub';
import { Accounts } from '../server/src/accounts';
import type { ProfileResponse } from '../shared/profile';

test('복구 코드는 한 번만 쓰며, 이전 기기와 이전 두 코드는 무효가 된다', async () => {
  const hub = new Hub(), base = 'http://127.0.0.1:' + await hub.listen(0);
  const post = (action:string, key?:string, cookie='') => fetch(base+'/api/player/'+action,
    {method:'POST',headers:{Origin:base,'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify({key})});
  try {
    const first = await post('register');
    const cookie = first.headers.get('set-cookie')!.split(';')[0];
    const data = await first.json() as ProfileResponse;
    assert.ok(data.recoveryKey && data.loginKey !== data.recoveryKey);
    assert.equal((await post('backup','wrong',cookie)).status,401);
    const next = await (await post('backup',data.loginKey,cookie)).json() as ProfileResponse;
    assert.equal((await post('recover',data.recoveryKey)).status,401);
    const attempts = await Promise.all([post('recover',next.recoveryKey),post('recover',next.recoveryKey)]);
    assert.deepEqual(attempts.map(r=>r.status).sort(),[200,401]);
    const result = await attempts.find(r=>r.ok)!.json() as ProfileResponse;
    assert.ok(result.loginKey && result.recoveryKey && result.profile?.alias === data.profile?.alias);
    assert.ok(!JSON.stringify(result.profile).includes(result.recoveryKey));
    assert.equal((await post('login',data.loginKey)).status,401);
    assert.equal((await post('backup',result.loginKey,cookie)).status,401);
    assert.equal((await post('login',result.loginKey)).status,200);
  } finally { await hub.close(); }
});

test('계정 생성·별명·다른 기기 로그인·로그아웃·탈퇴. 기기 기록을 전적으로 받지 않는다', async () => {
  const hub = new Hub(), base = 'http://127.0.0.1:' + await hub.listen(0);
  const api = (action = '', cookie = '', data: object = {}, origin = base) =>
    fetch(base + '/api/player' + action, { method: action ? 'POST' : 'GET',
      headers: { Origin: origin, 'Content-Type': 'application/json', Cookie: cookie },
      body: action ? JSON.stringify(data) : undefined });
  const read = async (cookie: string) => (await (await api('', cookie)).json() as ProfileResponse).profile;
  try {
    assert.equal(await read(''), null);
    assert.equal((await api('/register', '', {}, 'https://other.invalid')).status, 403);
    const register = await api('/register');
    const setCookie = register.headers.get('set-cookie')!;
    assert.ok(setCookie.includes('HttpOnly') && setCookie.includes('SameSite=Strict'));
    assert.equal(register.headers.get('cache-control'), 'no-store');
    const cookie = setCookie.split(';')[0];
    const { loginKey, profile } = await register.json() as ProfileResponse;
    assert.ok(loginKey && profile && !cookie.includes(loginKey));
    assert.equal((await api('/login', '', {key:'bad'})).status, 401);
    assert.equal((await api('/register', cookie)).status, 409);
    assert.equal((await api('/alias', cookie, {alias: '직접입력'})).status, 400);
    assert.equal((await api('/alias', cookie, {alias: '은빛 수달 17', points: 9999})).status, 200);
    assert.equal((await api('/style',cookie,{title:'첫걸음',avatar:'🌱'})).status,400);
    assert.equal((await api('/style',cookie,{title:'',avatar:'👑'})).status,400);
    assert.equal((await api('/style',cookie,{title:'',avatar:'🌱'})).status,200);
    const player = await read(cookie);
    assert.deepEqual(player?.style,{title:'',avatar:'🌱'});
    assert.equal(player?.alias, '은빛 수달 17');
    assert.equal(player?.standing.points, 1000);
    assert.deepEqual(player?.history, []);
    assert.ok(!JSON.stringify(player).includes(loginKey));
    const second = await api('/login','',{key:loginKey});
    const other = second.headers.get('set-cookie')!.split(';')[0];
    assert.ok(other !== cookie);
    assert.equal(await read(cookie), null);
    assert.equal((await read(other))?.alias, '은빛 수달 17');
    assert.equal((await api('/logout',other)).status, 200);
    assert.equal(await read(other), null);
    const last = (await api('/login','',{key:loginKey})).headers.get('set-cookie')!.split(';')[0];
    assert.equal((await api('/delete',last)).status, 401);
    assert.equal((await api('/delete',last,{key:loginKey})).status, 200);
    assert.equal(await read(last), null);
    assert.equal((await api('/login','',{key:loginKey})).status, 401);
  } finally { await hub.close(); }
});

test('만료된 계정 세션으로는 프로필을 가져올 수 없다', async t => {
  const accounts = new Accounts();
  const { account } = await accounts.register();
  const { createHash } = await import('node:crypto');
  const another = await accounts.register();
  const session = createHash('sha256').update(another.session).digest('hex');
  assert.ok(await accounts.resolve(session));
  t.mock.method(Date, 'now', () => account.expires + 1000);
  assert.equal(await accounts.resolve(session), null);
});
