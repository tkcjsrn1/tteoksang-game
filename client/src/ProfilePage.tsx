import { useEffect, useState } from 'react';
import { ANIMALS, COLORS, type Profile, type ProfileResponse } from '../../shared/profile';
import { navigate } from './App';
import { accountSupported } from './net';
import { dir, Disclaimer, pctBp } from './ui';
import { DailyChallenge, Goals } from './DailyChallenge';
import { playerRequest } from './playerRequest';
import { RankPanel, SeasonCard } from './RankPanel';

type Action = 'recover' | 'backup' | 'register' | 'login' | 'logout' | 'alias' | 'delete' | '';
type Submit = (action: Action, body?: object) => Promise<void>;

export function ProfilePage({rank,daily=false}: {rank: boolean; daily?:boolean}) {
  const [data, setData] = useState<ProfileResponse>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit: Submit = async (action, body = {}) => {
    if (busy) return;
    setBusy(true); setError('');
    try { setData(await playerRequest<ProfileResponse>(action, action ? body : undefined)); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };
  useEffect(() => { if (accountSupported) void submit(''); }, []);
  const user = data?.profile;
  return <main className="home profile">
    <section className="sec">
      <div className="home-head">
        {!data?.recoveryKey && <button className="link back" onClick={() => navigate('/')}>← 처음으로</button>}
        {user && !data?.recoveryKey && <button className="profile-link" onClick={() => navigate(rank || daily ? '/profile' : '/rank')}>{rank || daily ? '내 프로필' : '랭크 대전'}</button>}
      </div>
      <h1 className="h1">{daily ? '오늘의 투자 챌린지' : rank ? '랭크 대전' : '내 프로필'}</h1>
      {!accountSupported && <p className="hint">계정은 게임 웹사이트에서 이용해 주세요.</p>}
      {busy && <p role="status" className="hint">계정을 확인하고 있어요.</p>}
      {error && <><p className="error" role="alert">{error}</p><button className="ghost" onClick={() => submit('')}>계정 다시 확인</button></>}
      {data?.temporary && <p className="hint">연습 서버입니다. 서버를 다시 켜면 계정과 전적이 사라져요.</p>}
      {daily && data && !data.recoveryKey && <DailyChallenge key={user ? 'player' : 'guest'} />}
      {data && !user && <Join rank={rank} submit={submit} busy={busy} />}
      {data?.recoveryKey && <Backup loginKey={data.loginKey} recoveryKey={data.recoveryKey} done={() => setData({...data, loginKey: undefined, recoveryKey: undefined})} />}
      {!daily && user && !data?.recoveryKey && <SeasonCard profile={user} />}
    </section>
    {!daily && user && !data?.recoveryKey && (rank ? <RankPanel profile={user} /> : <>
      <Goals user={user} />
      <section className="sec">
        <div className="home-head"><h2 className="h">최근 전적</h2><small>최근 20판</small></div>
        {!user.history.length ? <p className="hint">로그인한 뒤 끝낸 판이 여기에 쌓여요. 연습과 친구 대전도 기록됩니다.</p> :
          <ul className="list">{user.history.map((r,i) => <li key={i}>
            <span>{r.mode === 'ranked' ? '랭크 대전' : r.mode === 'solo' ? '혼자 연습' : '친구 대전'} · {r.excluded ? (r.excluded === 'idle' ? '미참여 · 집계 제외' : '참여 상대 없음') : `${r.players}명 중 ${r.tied ? '공동 ' : ''}${r.rank}위`}
              <small>{new Date(r.at).toLocaleDateString('ko-KR')} · {r.answers ? `예측 ${r.correct}/${r.answers}` : '예측 없음'}</small></span>
            <span className="num"><b className={dir(r.returnBp)}>{pctBp(r.returnBp)}</b>
              {r.rating?.draw ? <small>전원 동점 · 판수 유지</small> : r.rating && <small>{r.rating.delta > 0 ? '+' : ''}{r.rating.delta}점</small>}</span>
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
    <Recovery submit={submit} busy={busy} />
    <p className="hint">로그인하면 이전 기기에서는 로그아웃됩니다. 이 기기에서는 30일간 유지돼요.</p>
  </>;
}

function Recovery({submit,busy,issue=false}: {submit:Submit; busy:boolean; issue?:boolean}) {
  const [key,setKey] = useState('');
  return <details>
    <summary>{issue ? '복구 코드 새로 받기' : '로그인 코드를 잃어버렸어요'}</summary>
    <p className="hint">{issue ? '기존 복구 코드는 만료돼요. 로그인 코드는 그대로예요.' :
      '복구하면 두 코드와 기존 로그인이 모두 만료돼요. 두 코드를 모두 잃으면 복구할 수 없어요.'}</p>
    <form className="sub-actions" onSubmit={e => {
      e.preventDefault();
      void submit(issue ? 'backup' : 'recover',{key});
      setKey('');
    }}>
      <KeyField label={issue ? '현재 로그인 코드' : '일회용 복구 코드'} value={key} onChange={setKey} />
      <button className="ghost" disabled={busy || !key}>{issue ? '복구 코드 재발급' : '새 코드로 복구'}</button>
    </form>
  </details>;
}

function Backup({loginKey, recoveryKey, done}: {loginKey?: string; recoveryKey:string; done: () => void}) {
  const [notice, setNotice] = useState('');
  const [saved,setSaved] = useState(false);
  useEffect(() => {
    const warn = (e:BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true; };
    window.addEventListener('beforeunload',warn);
    return () => window.removeEventListener('beforeunload',warn);
  },[]);
  async function copy(key:string, name:string) {
    try { await navigator.clipboard.writeText(key); setNotice(name+'를 복사했어요. 다음 복사 전에 붙여넣어 보관하세요.'); }
    catch { setNotice('코드를 길게 눌러 직접 복사해 주세요.'); }
  }
  return <>
    <h2 className="h">지금만 보이는 코드를 보관하세요</h2>
    <p className="hint">두 코드를 안전한 곳에 따로 보관하세요. 다른 사람에게 보여 주면 계정을 잃을 수 있어요.</p>
    {loginKey && <><b>로그인 코드</b><code className="login-key">{loginKey}</code>
      <button className="ghost" onClick={() => copy(loginKey,'로그인 코드')}>로그인 코드 복사</button></>}
    <b>일회용 복구 코드</b><code className="login-key recovery-key">{recoveryKey}</code>
    <button className="ghost" onClick={() => copy(recoveryKey,'복구 코드')}>복구 코드 복사</button>
    <p role="status" className="hint">{notice}</p>
    <label className="backup-check"><input type="checkbox" checked={saved} onChange={e=>setSaved(e.target.checked)} /> {loginKey ? '두 코드를 따로 저장했어요' : '복구 코드를 저장했어요'}</label>
    <button className="cta" disabled={!saved} onClick={done}>코드를 보관했어요</button>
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
    <Recovery busy={busy} submit={submit} issue />
    <Recovery busy={busy} submit={submit} />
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
