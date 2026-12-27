import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {ProviderLogin} from './ProviderLogin';
import {FriendsPanel} from './FriendsPanel';
import { rewards } from '../../shared/daily';
import { AVATARS, ANIMALS, CHARACTERS, COLORS, type Profile, type ProfileResponse } from '../../shared/profile';
import {Portrait} from './Portrait';
import { navigate } from './App';
import { accountSupported } from './net';
import {MIN_PREDICTIONS,START_CASH} from '../../shared/rules';
import { dir, Disclaimer, pct, pctBp, won } from './ui';
import { DailyChallenge, Goals, type DailyDraft } from './DailyChallenge';
import { canUsePasswords, chooseLogin, saveLogin } from './passwords';
import { playerRequest } from './playerRequest';
import { RankPanel, SeasonCard } from './RankPanel';

type Action = 'style' | 'recover' | 'backup' | 'register' | 'login' | 'logout' | 'alias' | 'delete' | '';
type Submit = (action: Action, body?: object) => Promise<void>;

export function ProfilePage({rank,daily=false,deletion=false}: {rank: boolean; daily?:boolean; deletion?:boolean}) {
  const [draft, setDraft] = useState<DailyDraft>();
  const [deleted,setDeleted]=useState(false);
  const [data, setData] = useState<ProfileResponse>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit: Submit = async (action, body = {}) => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      setData(await playerRequest<ProfileResponse>(action, action ? body : undefined));
      if(action==='delete')setDeleted(true);
    }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };
  useEffect(() => { if (accountSupported) void submit(''); }, []);
  const user = data?.profile;
  if(deletion)return <main className="home profile">
    <section className="sec">
      <button className="link back" onClick={()=>navigate('/')}>← 처음으로</button>
      <h1 className="h1">떡상개론 계정 삭제</h1>
      <p>앱을 설치하지 않아도 이 페이지에서 탈퇴할 수 있어요. 로그인한 뒤 확인용 로그인 코드를 입력하고 삭제 버튼을 눌러 주세요.</p>
      <h2 className="h">삭제되는 정보</h2>
      <p>계정과 별명, 외부 계정 연결, 프로필과 친구 관계, 개인 전적과 랭크 기록, 커리어와 챌린지 응답을 삭제합니다. 되돌릴 수 없습니다.</p>
      <h2 className="h">별도로 남는 정보</h2>
      <p>다른 참가자의 기록과 기기에 남은 일반 기록·매매 메모는 유지됩니다. 방과 주문 기록은 방의 마지막 저장에서 24시간이 지난 뒤 서버 정리 때 삭제합니다. 계정과 연결하지 않는 베타 통계와 제보 집계는 30일간 유지합니다.</p>
      {busy&&<p role="status">처리 중입니다.</p>}
      {error&&<p role="alert" className="error">{error}</p>}
      {deleted?<p role="status">계정 삭제가 완료됐어요.</p>:user?<><b>{user.alias}</b>
        {user.active&&<button className="ghost" onClick={()=>navigate('/room/'+user.active)}>진행 중인 랭크 대전 복귀</button>}
        <DeleteForm user={user} submit={submit} busy={busy}/>
      </>:data?<DeletionLogin submit={submit} busy={busy}/>:error&&<button className="ghost" onClick={()=>submit('')}>다시 연결</button>}
      <button className="link" onClick={()=>navigate('/profile')}>내 프로필 · 계정 복구</button>
    </section>
    <Disclaimer/>
  </main>;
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
      {daily && data && !data.recoveryKey && <DailyChallenge key={user ? 'player' : 'guest'} draft={draft} change={setDraft} />}
      {data&&!data.recoveryKey&&(!user||(!rank&&!daily))&&<ProviderLogin key={user?'link':'login'} data={data} done={setData}/>}
      {data && !user && <Join rank={rank} submit={submit} busy={busy} />}
      {data?.recoveryKey && <Backup alias={user?.alias} loginKey={data.loginKey} recoveryKey={data.recoveryKey} done={() => setData({...data, loginKey: undefined, recoveryKey: undefined})} />}
      {!daily && user && !data?.recoveryKey && <SeasonCard profile={user} />}
    </section>
    {!daily && user && !data?.recoveryKey && (rank ? <RankPanel profile={user} /> : <>
      <ProgressCard key={user.style.avatar+user.style.title+user.style.character} user={user} submit={submit} busy={busy}/>
      <FriendsPanel/>
      <Goals user={user} />
      <section className="sec">
        <div className="home-head"><h2 className="h">최근 전적</h2><small>최근 20판</small></div>
        {!user.history.length ? <p className="hint">로그인한 뒤 끝낸 판이 여기에 쌓여요. 연습과 친구 대전도 기록됩니다.</p> :
          <ul className="list">{user.history.map((r,i) => <li key={i}>
            <span>{r.mode === 'ranked' ? '랭크 대전' : r.mode === 'solo' ? '혼자 연습' : '친구 대전'} · {r.excluded ? (r.excluded === 'idle' ? '미참여 · 집계 제외' : '참여 상대 없음') : `${r.players}명 중 ${r.tied ? '공동 ' : ''}${r.rank}위`}
              <small>{new Date(r.at).toLocaleDateString('ko-KR')} · {r.answers ? `예측 ${r.correct}/${r.answers}` : '예측 없음'}</small>
              <small>{r.trades===undefined||r.fees===undefined||r.tax===undefined?'체결·비용 기록 없음':
                '체결 '+r.trades+'건 · 수수료 '+won(r.fees)+' · 세금 '+won(r.tax)}</small></span>
            <span className="num"><b className={dir(r.profitWon??r.returnBp)}>{r.profitWon===undefined?pctBp(r.returnBp):pct(r.profitWon*100/START_CASH)}</b>
              {r.rating?.draw ? <small>전원 동점 · 판수 유지</small> : r.rating && <small>{r.rating.delta > 0 ? '+' : ''}{r.rating.delta}점</small>}</span>
          </li>)}</ul>}
        <button className="link" onClick={() => navigate('/records')}>기기에 남은 일반 기록 보기</button>
      </section>
      <Manage key={user.alias} user={user} busy={busy} submit={submit} />
    </>)}
    <Disclaimer />
  </main>;
}

function ProgressCard({user,submit,busy}:{user:Profile;submit:Submit;busy:boolean}){
  const [avatar,setAvatar]=useState(user.style.avatar), [title,setTitle]=useState(user.style.title);
  const [character,setCharacter]=useState(user.style.character);
  const saveButton=useRef<HTMLButtonElement>(null);
  // 글꼴·칭호에 따라 미리보기 줄 수가 바뀐다. 저장이 가려진 만큼만 보정한다.
  useLayoutEffect(()=>{
    const button=saveButton.current;
    if(button?.closest('details')?.open)button.scrollIntoView({block:'nearest'});
  },[character,title,avatar]);
  const progress=user.progress;
  const earned=rewards(progress).filter(r=>r.earned);
  const next=rewards(progress).find(r=>!r.earned);
  const count=progress.confidenceCount??0;
  const games=user.history.filter(r=>!r.excluded).reverse();
  const returns=games.map(r=>r.profitWon===undefined?r.returnBp/100:r.profitWon*100/START_CASH);
  const max=Math.max(...returns.map(Math.abs))||1;
  const answers=games.reduce((n,g)=>n+g.answers,0), hits=games.reduce((n,g)=>n+g.correct,0);
  return <section className="sec growth">
    <h2 className="h">내 성장 기록</h2>
    <details className="customize" onToggle={e=>{if(e.currentTarget.open)e.currentTarget.scrollIntoView({block:"start"})}}><summary>내 칭호와 아바타 선택</summary>
      <p className="hint">친구로 수락한 상대에게 별명과 캐릭터가 보여요. 처음 다섯 업적은 아이콘도 하나씩 열어 줘요.</p>
      <div className="character-grid" role="group" aria-label="캐릭터 선택">
        {CHARACTERS.map(c=><button type="button" key={c} aria-pressed={character===c}
          onClick={()=>setCharacter(character===c?undefined:c)}>
          <Portrait name={c}/>{c}
        </button>)}
      </div>
      <p className="hint style-preview">{character&&<Portrait name={character}/>}미리보기 · {avatar} {user.alias} · {title||earned.at(-1)?.title||'칭호 없음'}</p>
      <label>칭호 <select aria-label="칭호" value={title} onChange={e=>setTitle(e.target.value)}>
        <option value="">자동 선택</option>{earned.map(r=><option key={r.title}>{r.title}</option>)}
      </select></label>
      <label>업적 아이콘 <select aria-label="아바타" value={avatar} onChange={e=>setAvatar(e.target.value)}>
        {AVATARS.slice(0,earned.length+1).map(a=><option key={a}>{a}</option>)}
      </select></label>
      <button ref={saveButton} className="ghost save-style" disabled={busy||(title===user.style.title&&avatar===user.style.avatar&&character===user.style.character)}
        onClick={()=>submit('style',{title,avatar,character})}>꾸미기 저장</button>
    </details>
    {progress.bestProfit!=null&&<p>개인 최고 수익률 <b>{pct(progress.bestProfit*100/START_CASH)}</b>{!!progress.longestRun&&<> · 단독 1위 {progress.winRun?progress.winRun+'연승 · ':''}최장 {progress.longestRun}연승</>}</p>}
    {next&&<p className="hint">다음 칭호 · {next.title} — {next.goal}</p>}
    {count>=MIN_PREDICTIONS&&<p>확신도를 선택한 누적 {count}건 · 평균 확신도 {Math.round((progress.confidenceSum??0)/count)}% · 적중률 {Math.round((progress.confidenceHits??0)*100/count)}%</p>}
    {games.length>0&&<>
      <p>최근 20판 중 집계 {games.length}판 · {answers?'예측 정답 '+hits+'/'+answers:'예측 없음'}</p>
      <svg role="img" viewBox="0 0 300 96" aria-label={'오래된 판부터 수익률 '+returns.map(pct).join(', ')}>
        <path d="M0 48 H300" stroke="var(--muted)" strokeDasharray="4 3"/>
        {returns.map((r,i)=>{
          const h=44*r/max, w=300/games.length;
          return <rect key={i} x={(i+.5)*w-Math.min(12,w*.4)} y={48-Math.max(0,h)} width={Math.min(24,w*.8)}
            height={Math.max(1,Math.abs(h))} rx="2" fill={h>0?'var(--up)':h<0?'var(--down)':'var(--muted)'}/>;
        })}
      </svg>
      <p className="hint">판별 수익률 · 가운데가 0% · 오른쪽이 최근 경기</p>
    </>}
    {user.peaks.map(r=><p key={r.season}>시즌 {r.season} 경기 후 최고 {r.points}점</p>)}
  </section>;
}

function validCode(key:string) {
  return /^[a-zA-Z0-9_-]{32}$/.test(key);
}

function KeyField({label,value,onChange,login=false}: {label:string;value:string;onChange:(s:string)=>void;login?:boolean}) {
  const [visible,setVisible] = useState(false);
  return <div className="key-field">
    <label className="hint">{label}
      <input type={visible?'text':'password'} autoComplete={login?'current-password':'off'}
        name={login?'password':undefined} autoCapitalize="none" spellCheck={false}
        placeholder="32자리 코드 붙여넣기" required maxLength={100} value={value}
        onChange={e=>onChange(e.target.value.replace(/\s/g,''))} />
    </label>
    <button className="link" type="button" aria-pressed={visible} onClick={()=>setVisible(!visible)}>
      {visible?'숨기기':'보기'}
    </button>
    {value && !validCode(value) && <small role="status" className="error">
      {value.length===32 ? '영문, 숫자, -와 _만 쓸 수 있어요.' : '코드 길이를 확인하세요. '+value.length+'/32자'}
    </small>}
  </div>;
}

function Join({rank, submit, busy}: {rank: boolean; submit: Submit; busy: boolean}) {
  const [key, setKey] = useState('');
  const [picking,setPicking] = useState(false);
  const [notice,setNotice] = useState('');
  const picker = useRef<AbortController>();
  useEffect(()=>()=>picker.current?.abort(),[]);
  async function signInSaved(){
    const controller = picker.current = new AbortController();
    setPicking(true);setNotice('');
    const saved = await chooseLogin(controller.signal);
    if(controller.signal.aborted) return;
    if(saved && validCode(saved)) await submit('login',{key:saved});
    else setNotice('선택한 코드가 없어요. 보관한 로그인 코드를 직접 입력해 주세요.');
    setPicking(false);
  }
  return <>
    {rank && <p className="hint strong">4인 우선 · 1분 후 2인전 선택 가능 · 약 9분</p>}
    <p className="lede">이메일 없이 별명으로 시작해요.</p>
    <p className="hint">가입하면 별명과 경기 결과가 서버에 저장됩니다. 랭크 대전에서는 별명과 순위가 공개됩니다. 혼자 연습과 친구 대전은 가입 없이도 가능해요.</p>
    <button className="cta" disabled={busy || picking} onClick={() => submit('register')}>새 계정 만들기</button>
    {canUsePasswords() && <button className="ghost" disabled={busy || picking} onClick={signInSaved}>저장한 계정으로 로그인</button>}
    {notice && <p className="hint" role="status">{notice}</p>}
    <form className="sub-actions" onSubmit={e => { e.preventDefault(); if(!picking && validCode(key)) void submit('login',{key}); }}>
      <KeyField login label="이미 계정이 있다면 로그인 코드" value={key} onChange={setKey} />
      <button className="ghost" disabled={busy || picking || !validCode(key)}>로그인</button>
    </form>
    <Recovery submit={submit} busy={busy || picking} />
    <p className="hint">로그인하면 이전 기기에서는 로그아웃됩니다. 이 기기에서는 30일간 유지돼요.</p>
  </>;
}

function Recovery({submit,busy,issue=false}: {submit:Submit; busy:boolean; issue?:boolean}) {
  const [key,setKey] = useState('');
  return <details>
    <summary>{issue ? '복구 코드 새로 받기' : '로그인 코드를 잃어버렸어요'}</summary>
    <p className="hint">{issue ? '기존 복구 코드는 만료돼요. 로그인 코드는 그대로예요.' :
      '복구하면 두 코드와 기존 로그인이 만료되고 간편 로그인 연결도 해제돼요. 두 코드를 모두 잃으면 재발급할 수 없어요.'}</p>
    <form className="sub-actions" onSubmit={e => {
      e.preventDefault();
      void submit(issue ? 'backup' : 'recover',{key});
      setKey('');
    }}>
      <KeyField label={issue ? '현재 로그인 코드' : '일회용 복구 코드'} value={key} onChange={setKey} />
      <button className="ghost" disabled={busy || !validCode(key)}>{issue ? '복구 코드 재발급' : '새 코드로 복구'}</button>
    </form>
  </details>;
}

function Backup({alias, loginKey, recoveryKey, done}: {alias?:string; loginKey?: string; recoveryKey:string; done: () => void}) {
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
    <p className="hint">{loginKey ? '평소에는 로그인 코드만 필요해요. 분실에 대비해 복구 코드는 다른 곳에 저장하세요.' : '이전 복구 코드는 만료됐어요. 새 복구 코드를 로그인 코드와 따로 보관하세요.'} 다른 사람에게 보여 주지 마세요.</p>
    {loginKey && <><b>로그인 코드</b><code className="login-key">{loginKey}</code>
      {alias && canUsePasswords() && <button className="ghost" onClick={async ()=>{
        const requested = await saveLogin(alias,loginKey);
        setNotice(requested?'비밀번호 관리자에서 저장 여부를 확인하세요. 복구 코드는 따로 보관하세요.':
          '저장을 요청하지 못했어요. 로그인 코드를 직접 복사해 주세요.');
      }}>비밀번호 관리자에 로그인 코드 저장</button>}
      <button className="ghost" onClick={() => copy(loginKey,'로그인 코드')}>로그인 코드 복사</button></>}
    <b>일회용 복구 코드 · 로그인 코드 분실 시</b><code className="login-key recovery-key">{recoveryKey}</code>
    <button className="ghost" onClick={() => copy(recoveryKey,'복구 코드')}>복구 코드 복사</button>
    <p role="status" className="hint">{notice}</p>
    <label className="backup-check"><input type="checkbox" checked={saved} onChange={e=>setSaved(e.target.checked)} /> {loginKey ? '두 코드를 따로 저장했어요' : '복구 코드를 저장했어요'}</label>
    <button className="cta" disabled={!saved} onClick={done}>코드를 보관했어요</button>
  </>;
}

function DeletionLogin({submit,busy}:{submit:Submit;busy:boolean}){
  const [key, setKey] = useState('');
  return <form className="sub-actions" onSubmit={e=>{e.preventDefault();if(validCode(key))void submit('login',{key});}}>
    <p className="hint">로그인하면 다른 기기에서는 로그아웃됩니다. 로그인만으로는 계정이 삭제되지 않습니다.</p>
    <KeyField login label="로그인 코드" value={key} onChange={setKey}/>
    <button className="ghost" disabled={busy||!validCode(key)}>로그인</button>
  </form>;
}

function DeleteForm({user,submit,busy}:{user:Profile;submit:Submit;busy:boolean}){
  const [key,setKey]=useState('');
  return <form className="sub-actions" onSubmit={e=>{
    e.preventDefault();
    if(!user.active&&validCode(key))void submit('delete',{key});
  }}>
    <p className="hint">서버의 계정과 전적을 지우며 되돌릴 수 없습니다. 진행 중인 랭크 대전은 먼저 끝내 주세요.</p>
    <KeyField label="확인용 로그인 코드" value={key} onChange={setKey} />
    <button disabled={busy || !validCode(key) || !!user.active} className="ghost">계정과 전적 영구 삭제</button>
  </form>;
}

function Manage({user, submit, busy}: {user: Profile; submit: Submit; busy: boolean}) {
  const [parts, setParts] = useState(user.alias.split(' '));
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
      <button className="link" onClick={()=>navigate('/delete-account')}>삭제되는 정보와 보관 기간 보기</button>
      <DeleteForm user={user} submit={submit} busy={busy}/>
    </details>
  </section>;
}
