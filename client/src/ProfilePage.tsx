import { useEffect, useState } from 'react';
import { ANIMALS, COLORS, type Profile, type ProfileResponse } from '../../shared/profile';
import { navigate } from './App';
import { accountSupported } from './net';
import { dir, Disclaimer, pctBp } from './ui';
import { RankPanel, SeasonCard } from './RankPanel';

type Action = 'register' | 'login' | 'logout' | 'alias' | 'delete' | '';
type Submit = (action: Action, body?: object) => Promise<void>;

async function request(action: Action, body: object): Promise<ProfileResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 55_000);
  try {
    const res = await fetch('/api/player' + (action ? '/' + action : ''), {
      method: action ? 'POST' : 'GET', signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: action ? JSON.stringify(body) : undefined, cache: 'no-store'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? '계정을 확인하지 못했어요.');
    return data;
  } catch (e) {
    if (e instanceof Error && e.name === 'Error') throw e;
    throw new Error('서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
  } finally { clearTimeout(timer); }
}

export function ProfilePage({rank}: {rank: boolean}) {
  const [data, setData] = useState<ProfileResponse>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit: Submit = async (action, body = {}) => {
    if (busy) return;
    setBusy(true); setError('');
    try { setData(await request(action, body)); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };
  useEffect(() => { if (accountSupported) void submit(''); }, []);
  const user = data?.profile;
  return <main className="home profile">
    <section className="sec">
      <div className="home-head">
        <button className="link back" onClick={() => navigate('/')}>← 처음으로</button>
        {user && !data?.loginKey && <button className="profile-link" onClick={() => navigate(rank ? '/profile' : '/rank')}>{rank ? '내 프로필' : '랭크 대전'}</button>}
      </div>
      <h1 className="h1">{rank ? '랭크 대전' : '내 프로필'}</h1>
      {!accountSupported && <p className="hint">계정은 게임 웹사이트에서 이용해 주세요.</p>}
      {busy && <p role="status" className="hint">계정을 확인하고 있어요.</p>}
      {error && <><p className="error" role="alert">{error}</p><button className="ghost" onClick={() => submit('')}>계정 다시 확인</button></>}
      {data?.temporary && <p className="hint">연습 서버입니다. 서버를 다시 켜면 계정과 전적이 사라져요.</p>}
      {data && !user && <Join rank={rank} submit={submit} busy={busy} />}
      {data?.loginKey && <Backup loginKey={data.loginKey} done={() => setData({...data, loginKey: undefined})} />}
      {user && !data?.loginKey && <SeasonCard profile={user} />}
    </section>
    {user && !data?.loginKey && (rank ? <RankPanel profile={user} /> : <>
      <section className="sec">
        <div className="home-head"><h2 className="h">최근 전적</h2><small>최근 20판</small></div>
        {!user.history.length ? <p className="hint">로그인한 뒤 끝낸 판이 여기에 쌓여요. 연습과 친구 대전도 기록됩니다.</p> :
          <ul className="list">{user.history.map((r,i) => <li key={i}>
            <span>{r.mode === 'ranked' ? '랭크 대전' : r.mode === 'solo' ? '혼자 연습' : '친구 대전'} · {r.players}명 중 {r.tied && '공동 '}{r.rank}위
              <small>{new Date(r.at).toLocaleDateString('ko-KR')} · {r.answers ? `예측 ${r.correct}/${r.answers}` : '예측 없음'}</small></span>
            <span className="num"><b className={dir(r.returnBp)}>{pctBp(r.returnBp)}</b>
              {r.rating && <small>{r.rating.delta > 0 ? '+' : ''}{r.rating.delta}점</small>}</span>
          </li>)}</ul>}
        <button className="link" onClick={() => navigate('/records')}>기기에 남은 일반 기록 보기</button>
      </section>
      <Manage key={user.alias} user={user} busy={busy} submit={submit} />
    </>)}
    <Disclaimer />
  </main>;
}

function KeyField({label, value, onChange}: {label: string; value: string; onChange: (s: string) => void}) {
  return <label className="hint">{label}
    <input type="password" autoComplete="off" autoCapitalize="none" spellCheck={false}
      required maxLength={64} value={value} onChange={e => onChange(e.target.value.trim())} />
  </label>;
}

function Join({rank, submit, busy}: {rank: boolean; submit: Submit; busy: boolean}) {
  const [key, setKey] = useState('');
  return <>
    {rank && <p className="hint strong">4인 자동 매칭 · 5라운드 · 한 판 약 9분</p>}
    <p className="lede">별명으로 시작하고 다른 기기에서도 전적을 이어 보세요.</p>
    <p className="hint">가입하면 별명과 경기 결과가 서버에 저장됩니다. 랭크 대전에서는 별명과 순위가 공개됩니다. 혼자 연습과 친구 대전은 가입 없이도 가능해요.</p>
    <button className="cta" disabled={busy} onClick={() => submit('register')}>새 계정 만들기</button>
    <form className="sub-actions" onSubmit={e => { e.preventDefault(); void submit('login',{key}); }}>
      <KeyField label="이미 계정이 있다면 로그인 코드" value={key} onChange={setKey} />
      <button className="ghost" disabled={busy || !key}>로그인</button>
    </form>
    <p className="hint">로그인하면 이전 기기에서는 로그아웃됩니다. 이 기기에서는 30일간 유지돼요.</p>
  </>;
}

function Backup({loginKey, done}: {loginKey: string; done: () => void}) {
  const [notice, setNotice] = useState('');
  async function copy() {
    try { await navigator.clipboard.writeText(loginKey); setNotice('복사했어요. 안전한 곳에 따로 보관해 주세요.'); }
    catch { setNotice('코드를 길게 눌러 직접 복사해 주세요.'); }
  }
  return <>
    <h2 className="h">로그인 코드를 보관해 주세요</h2>
    <p className="hint">지금 한 번만 보여 드려요. 이 코드를 아는 사람은 계정에 들어올 수 있어요. 공유하지 마세요. 잃어버리면 로그아웃한 뒤 복구할 수 없습니다.</p>
    <code className="login-key">{loginKey}</code>
    <button className="ghost" onClick={copy}>로그인 코드 복사</button>
    <p role="status" className="hint">{notice}</p>
    <button className="cta" onClick={done}>코드를 보관했어요</button>
  </>;
}

function Manage({user, submit, busy}: {user: Profile; submit: Submit; busy: boolean}) {
  const [parts, setParts] = useState(user.alias.split(' '));
  const [key, setKey] = useState('');
  return <section className="sec">
    <h2 className="h">별명 바꾸기</h2>
    <div className="alias-fields">
      {[COLORS, ANIMALS, Array.from({length:90}, (_,i) => String(i + 10))].map((values,i) =>
        <select key={i} aria-label={['색상','동물','번호'][i]} value={parts[i]}
          onChange={e => setParts(parts.map((p,j) => j === i ? e.target.value : p))}>
          {values.map(v => <option key={v}>{v}</option>)}
        </select>)}
    </div>
    <button className="ghost" disabled={busy || parts.join(' ') === user.alias} onClick={() => submit('alias', {alias: parts.join(' ')})}>별명 저장</button>
    <p className="hint">로그아웃 전 로그인 코드를 보관했는지 확인하세요. 기기에 저장된 일반 기록은 그대로 남아요.</p>
    <button className="ghost" disabled={busy} onClick={() => submit('logout')}>로그아웃</button>
    <details><summary>계정 탈퇴</summary>
      <form className="sub-actions" onSubmit={e => { e.preventDefault(); void submit('delete',{key}); }}>
        <p className="hint">서버의 계정과 전적을 모두 지우며 되돌릴 수 없습니다. 진행 중인 랭크 대전은 먼저 끝내 주세요.</p>
        <KeyField label="확인용 로그인 코드" value={key} onChange={setKey} />
        <button disabled={busy || !key || !!user.active} className="ghost">계정과 전적 영구 삭제</button>
      </form>
    </details>
  </section>;
}
