import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { Hub } from '../server/src/hub';

test('운영 환경은 DB 없이 임시 계정 서버로 시작하지 않는다', () => {
  const child = spawnSync(process.execPath, ['--import','tsx','server/src/index.ts'], {
    encoding:'utf8', timeout:12000, windowsHide:true,
    env:{...process.env, PORT:'0', NODE_ENV:'production', DATABASE_URL:'', TIME_DIVISOR:'1', ALLOW_TEST_HOOKS:'0'}
  });
  assert.equal(child.status,1);
  assert.match(child.stderr,/DATABASE_URL/);
  assert.doesNotMatch(child.stdout,/서버 실행 중/);
});

test('운영 서버는 테스트 훅·가속 시계·잘못된 공개 주소를 거부하고 접속 정보를 출력하지 않는다',()=>{
  const defaults={...process.env,NODE_ENV:'production',PORT:'0',TIME_DIVISOR:'1',
    DATABASE_URL:'postgres://fake:synthetic-only@127.0.0.1:1/game',ALLOW_TEST_HOOKS:'0',PUBLIC_URL:''};
  for(const [extra,why] of [
    [{ALLOW_TEST_HOOKS:'1'},/ALLOW_TEST_HOOKS/],
    [{TIME_DIVISOR:'4'},/TIME_DIVISOR/],
    [{PUBLIC_URL:'http://localhost'},/PUBLIC_URL/],
    [{PUBLIC_URL:'https://example.org/path'},/PUBLIC_URL/],
    [{PUBLIC_URL:'https://example.org'},/서버 시작 실패/]
  ] as const){
    const child=spawnSync(process.execPath,['--import','tsx','server/src/index.ts'],{
      encoding:'utf8',timeout:15000,windowsHide:true,env:{...defaults,...extra}
    });
    assert.equal(child.status,1);
    assert.match(child.stderr,why);
    assert.doesNotMatch(child.stdout+child.stderr,/synthetic-only/);
  }
});

test('DB 통합 검사는 개발자가 쓰던 .pgdata를 지우지 않는다', () => {
  const code = readFileSync('tests/postgres.integration.ts','utf8');
  assert.ok(!code.includes("path.resolve('.pgdata')"));
  assert.match(code,/mkdtempSync/);
});

test('상태·방 응답은 캐시하지 않고 프레임 표시와 콘텐츠 유형 추정을 막는다',async()=>{
  const hub = new Hub();
  const base = 'http://127.0.0.1:'+await hub.listen(0);
  try {
    for (const path of ['/api/health','/api/rooms/000000','/api/player']) {
      const r = await fetch(base+path);
      assert.equal(r.headers.get('cache-control'),'no-store');
      assert.equal(r.headers.get('x-content-type-options'),'nosniff');
      assert.equal(r.headers.get('x-frame-options'),'DENY');
    }
  } finally { await hub.close(); }
});
