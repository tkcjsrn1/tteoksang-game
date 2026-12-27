import {useCallback,useEffect,useRef,useState} from 'react';
import type {ClientMsg,RoomView} from '../../shared/types';
import {challengeName,seriesCaption,reactionLabels,reactions,REACTION_MS,type Friend,type FriendsView} from '../../shared/friends';
import {Portrait} from './Portrait';
import {playerRequest} from './playerRequest';
import {navigate} from './App';
import {accountSupported,createRoom} from './net';

// 초대받을 친구 식별자는 URL이나 기기에 남기지 않습니다. 실제 대기실에 접속한 뒤 한 번만 보냅니다.
let challenge:{room:string;link:string}|undefined;
export function inviteOnArrival(room:string,link:string){challenge={room,link}}

// 현재 보이는 화면만 구독한다. 수신이 끊긴 동안에도 갱신하고, 오래된 조회가 수락·거절을 덮지 않게 한다.
function useFriends(active:boolean,inbox:boolean){
  const [data,setData]=useState<FriendsView>();
  const [busy,setBusy]=useState(false);
  const [note,setNote]=useState('');
  const [sent,setSent]=useState<string>();
  const revision=useRef(0), writing=useRef(false);
  const run=useCallback(async(action='list',link?:string,extra:{room?:string;code?:string}={},quiet=false)=>{
    if(writing.current)return false;
    const version=++revision.current;
    const read=action==='list';
    if(!read)writing.current=true;
    if(!quiet){setBusy(true);setNote('');}
    try{
      const next=await playerRequest<FriendsView>(read&&inbox?'inbox':'friends',read?undefined:{action,link,...extra});
      if(version!==revision.current)return false;
      setData(next);
      if(action==='request')setNote('친구 요청을 보냈어요.');
      if(action==='invite')setSent(link);
      return true;
    }catch(e){if(!quiet&&version===revision.current)setNote((e as Error).message);return false;}
    finally{if(!read)writing.current=false;if(version===revision.current)setBusy(false);}
  },[inbox]);
  useEffect(()=>{
    if(!active)return;
    let stream:EventSource|undefined;
    let pending=false;
    const refresh=async()=>{
      if(document.hidden)return;
      if(writing.current||pending){queued=true;return;}
      pending=true;
      await run('list',undefined,{},true);
      pending=false;
    };
    let queued=false;
    const connect=()=>{
      stream?.close();
      if(document.hidden)return;
      void refresh();
      if(typeof EventSource==='undefined')return;
      stream=new EventSource('/api/player/friends/watch');
      stream.onmessage=()=>{void refresh()};
      stream.onerror=refresh;
    };
    connect();
    // 초대 만료와 방장 이탈은 친구 상태 변경 없이도 발생한다.
    let ticks=0;
    const timer=setInterval(()=>{
      if(queued||++ticks>=((stream?.readyState===1)?30:5)){
        queued=false;ticks=0;
        void refresh();
      }
    },1000);
    document.addEventListener('visibilitychange',connect);
    return ()=>{stream?.close();clearInterval(timer);document.removeEventListener('visibilitychange',connect)};
  },[active,run]);
  const cooling=data?.friends.some(f=>f.retryIn);
  useEffect(()=>{
    const ms=data?.friends.reduce((n,f)=>Math.min(n,f.retryIn??Infinity),Infinity);
    if(!cooling||!ms||!Number.isFinite(ms))return;
    const timer=setTimeout(()=>void run('list',undefined,{},true),ms+50);
    return ()=>clearTimeout(timer);
  },[data,run,cooling]);
  const invited=sent&&data?.friends.find(f=>f.link===sent);
  const status=invited?(invited.inviting?'친구가 10분 안에 홈이나 프로필에서 입장할 수 있어요.':'초대가 종료됐어요.'):'';
  return {data,busy,note:note||status,setNote,run};
}

function invitationTitle(friend:Friend){
  return friend.invitation==='승부 결정전'?'1승 1패 · 승부 결정전 초대':(friend.invitation??'대전')+' 초대';
}

function Invitations({feed}:{feed:ReturnType<typeof useFriends>}){
  const {data,busy,run}=feed;
  const pending=data?.friends.filter(f=>f.room||f.state==='received')??[];
  const card=useRef<HTMLDivElement>(null);
  const [outOfView,setOutOfView]=useState(false);
  const first=pending.find(f=>f.room);
  useEffect(()=>{
    const el=card.current;
    setOutOfView(false);
    if(!el||!first||!('IntersectionObserver' in window))return;
    const observer=new IntersectionObserver(([entry])=>setOutOfView(!entry.isIntersecting));
    observer.observe(el);
    return ()=>observer.disconnect();
  },[first?.room,first?.link]);
  if(!pending.length)return null;
  return <><section className="invite-inbox" aria-live="polite" aria-label="받은 초대">
    {pending.map(f=><div key={f.link} ref={f===first?card:undefined} tabIndex={-1}><strong><FriendLabel friend={f}/> 님의 {f.room?invitationTitle(f):'친구 요청'}</strong>
      <div className="btn-row">
        {f.room?<button className="ghost" onClick={()=>navigate('/room/'+f.room)}>초대받은 방 입장</button>
          :<button className="ghost" disabled={busy} onClick={()=>run('accept',f.link)}>수락</button>}
        <button className="link" disabled={busy} onClick={()=>run(f.room?'decline':'remove',f.link,{room:f.room})}>거절</button>
      </div></div>)}
  </section>
  {first&&outOfView&&<div className="invite-jump">
    <button className="ghost" onClick={()=>{
      card.current?.focus({preventScroll:true});
      card.current?.scrollIntoView({block:'center'});
    }}>{invitationTitle(first)} 보기</button>
  </div>}</>;
}

export function useFriendInbox(active:boolean){return useFriends(accountSupported&&active,true)}
export function FriendInbox(){
  const feed=useFriendInbox(true);
  return <Inbox feed={feed}/>;
}
export function Inbox({feed}:{feed:ReturnType<typeof useFriendInbox>}){
  return <><Invitations feed={feed}/>{feed.note&&<p role="status">{feed.note}</p>}</>;
}

export function useRoomFriends(view:RoomView){
  const [peers,setPeers]=useState<Friend[]>([]);
  const code=view.mode==='friend'&&!view.operated&&!view.ranked&&view.you.role==='player'&&accountSupported?view.code:null;
  const roster=view.leaderboard.filter(r=>r.kind==='human').map(r=>r.playerId).sort().join(',');
  useEffect(()=>{
    setPeers([]);
    if(!code)return;
    let live=true;
    void playerRequest<FriendsView>('friends?room='+code).then(data=>{if(live)setPeers(data.friends)}).catch(()=>{});
    return ()=>{live=false};
  },[code,roster,view.status,view.you.id]);
  return peers;
}

export function FriendLabel({friend}:{friend:Friend}){
  return <span className="friend-label">{friend.character&&<Portrait name={friend.character}/>}{friend.alias}</span>
}

export function ChallengeButton({friend,short=false,rematch}:{friend:Friend;short?:boolean;rematch?:()=>void}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const start=async()=>{
    if(busy)return;
    if(rematch){rematch();return;}
    setBusy(true);setError('');
    try{
      const {code}=await createRoom('friend',{pace:'quick'});
      inviteOnArrival(code,friend.link);
      navigate('/room/'+code);
    }catch(e){setError((e as Error).message);setBusy(false)}
  };
  const name=challengeName(friend.lastGame);
  return <><button className="ghost challenge" disabled={busy} onClick={start}>
    {busy?'방 만드는 중…':short?name+' 초대':name+' 방 만들고 초대 · 2분 30초'}
  </button>{error&&<p role="alert">{error}</p>}</>;
}

export function FriendsPanel({room}:{room?:string}){
  const [code,setCode]=useState('');
  const [open,setOpen]=useState(false);
  const feed=useFriends(accountSupported&&(!room||open),!open&&!room);
  const {data,busy,note,setNote,run}=feed;
  useEffect(()=>{
    if(!room||challenge?.room!==room)return;
    const {link}=challenge;
    challenge=undefined;
    setOpen(true);
    void run('invite',link,{room});
  },[room]);
  if(!accountSupported)return null;
  return <>{!room&&<Invitations feed={feed}/>}
  {!open&&note&&<p role="status">{note}</p>}
  <details open={open} className={'friends '+(room?'':'sec')} onToggle={e=>{
    setOpen(e.currentTarget.open);
  }}>
    <summary>{room?'등록한 친구 초대':'친구와 상대 전적'}</summary>
    {open&&<>
      {!room&&<>
        <p className="hint">친구에게만 알려 주세요. 로그인·복구 코드는 절대 공유하지 마세요.</p>
        {data?.code?<div>
          <p>한 번만 사용 · 발급 후 10분 <b className="num">{data.code}</b></p>
          <button className="ghost" onClick={async()=>{
            try{await navigator.clipboard.writeText(data.code!);setNote('친구 초대 코드를 복사했어요.');}
            catch{setNote('코드를 길게 눌러 복사해 주세요.');}
          }}>친구 코드 복사</button>
          <button disabled={busy} className="link" onClick={()=>run('revoke')}>초대 코드 취소</button>
        </div>:<button className="ghost" disabled={busy} onClick={()=>run('issue')}>친구 초대 코드 만들기</button>}
        <form onSubmit={e=>{e.preventDefault();void run('request',undefined,{code:code.trim()}).then(ok=>{if(ok)setCode('')});}}>
          <input autoComplete="off" aria-label="친구 초대 코드" placeholder="친구 초대 코드 16자리" maxLength={16}
            value={code} onChange={e=>setCode(e.target.value.toLowerCase())}/>
          <button className="ghost" disabled={busy||!/^[a-f0-9]{16}$/.test(code)}>친구 요청</button>
        </form>
        <p className="hint">두 사람 모두 공개를 선택하면 최근 90초 내 친구 목록을 열었거나 게임에 연결된 상태를 서로 볼 수 있어요.</p>
      </>}
      {note&&<p role="status">{note}</p>}
      <button disabled={busy} className="link" onClick={()=>run()}>친구 목록 새로고침</button>
      {data?.friends.filter(f=>room?f.state==='friends':f.state!=='received').map(f=>{
        const action=(op:string,label:string)=><button className="link" disabled={busy} onClick={()=>run(op,f.link,{room})}>{label}</button>;
        return <div className="friend-row" key={f.link}>
          <b><FriendLabel friend={f}/>{f.online===undefined?'':f.online?' · 접속 중':' · 오프라인'}</b>
          {room?(f.retryIn?<small role="status">잠시 후 다시 초대할 수 있어요.</small>
            : f.inviting===room?<small>초대 전송 완료</small>:action('invite','방 초대')):<>
            {f.games&&<small>친구 대전 · {f.games.wins}승 {f.games.draws}무 {f.games.losses}패</small>}
            {f.lastGame&&<>
              {f.lastGame.series&&<small>{seriesCaption(f.lastGame.series)}</small>}
              <small>최근 맞대결 · {f.lastGame.mine===f.lastGame.other?'무승부':f.lastGame.mine<f.lastGame.other?'승리':'패배'}
                {f.lastGame.gap!=null&&' · '+Math.abs(f.lastGame.gap).toLocaleString('ko-KR')+'원 차이'}</small>
              <small>NPC 포함 · 나 {f.lastGame.mineTied?'공동 ':''}{f.lastGame.mine}위 / 친구 {f.lastGame.otherTied?'공동 ':''}{f.lastGame.other}위</small>
            </>}
            {f.state==='sent'&&<small>수락 대기 중</small>}
            {f.inviting?<button className="ghost" onClick={()=>navigate('/room/'+f.inviting)}>초대한 방으로 돌아가기</button>
              :f.retryIn?<small role="status">잠시 후 다시 초대할 수 있어요.</small>
              :f.games&&!f.room&&<ChallengeButton friend={f}/>}
            {f.games&&action(f.sharing?'hide':'show',f.sharing?'접속 상태 숨기기':'접속 상태 공개')}
            {action('remove',f.games?'친구 삭제':f.state==='received'?'거절':'요청 취소')}
          </>}
        </div>;
      })}
      {data&&!data.friends.some(f=>!room||f.state==='friends')&&<small>아직 등록한 친구가 없어요.</small>}
    </>}
  </details></>;
}

export function Reactions({view,send}:{view:RoomView;send:(m:ClientMsg)=>void}){
  const [cool,setCool]=useState(false);
  useEffect(()=>{
    if(!cool)return;
    const timer=setTimeout(()=>setCool(false),REACTION_MS);
    return ()=>clearTimeout(timer);
  },[cool]);
  if(view.ranked||view.operated||view.mode!=='friend')return null;
  const rise=view.leaderboard.filter(r=>r.kind==='human'&&r.prevRank>r.rank).sort((a,b)=>(b.prevRank-b.rank)-(a.prevRank-a.rank))[0];
  return <section className="reactions">
    {view.phase==='recap'&&rise&&<p>순위 상승 · {rise.label} {rise.prevRank}위 → {rise.rank}위</p>}
    {view.you.role==='player'&&reactions.map((emoji,index)=><button key={emoji} disabled={cool}
      aria-label={reactionLabels[index]} onClick={()=>{send({t:'react',index,round:view.round});setCool(true);}}>{emoji}</button>)}
  </section>;
}
