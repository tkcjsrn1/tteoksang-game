import {useEffect,useState} from 'react';
import type {ClientMsg,RoomView} from '../../shared/types';
import {reactionLabels,reactions,REACTION_MS,type FriendsView} from '../../shared/friends';
import {playerRequest} from './playerRequest';
import {navigate} from './App';
import {accountSupported,createRoom} from './net';

// 초대받을 친구 식별자는 URL이나 기기에 남기지 않습니다. 실제 대기실에 접속한 뒤 한 번만 보냅니다.
let challenge:{room:string;link:string}|undefined;

export function FriendsPanel({room}:{room?:string}){
  const [code,setCode]=useState('');
  const [data,setData]=useState<FriendsView>();
  const [busy,setBusy]=useState(false);
  const [note,setNote]=useState('');
  const [open,setOpen]=useState(false);
  const challengeFriend=async(link:string)=>{
    if(busy)return;
    setBusy(true);setNote('');
    try{
      const {code}=await createRoom('friend',{pace:'quick'});
      challenge={room:code,link};
      navigate('/room/'+code);
    }catch(e){setNote((e as Error).message);setBusy(false);}
  };
  const run=async(action='list',link?:string)=>{
    if(busy)return;
    setBusy(true);setNote('');
    try{
      setData(await playerRequest<FriendsView>('friends',{action,link,code:code.trim(),room}));
      if(action==='request'){setCode('');setNote('친구 요청을 보냈어요.');}
      if(action==='invite')setNote('친구가 10분 안에 프로필의 친구 목록에서 입장할 수 있어요.');
    }catch(e){setNote((e as Error).message);}
    finally{setBusy(false);}
  };
  useEffect(()=>{
    if(!room||challenge?.room!==room)return;
    const {link}=challenge;
    challenge=undefined;
    setOpen(true);
    void run('invite',link);
  },[room]);
  if(!accountSupported)return null;
  return <details open={open} className={'friends '+(room?'':'sec')} onToggle={e=>{
    if(e.currentTarget.open&&!open)void run();
    setOpen(e.currentTarget.open);
  }}>
    <summary>{room?'등록한 친구 초대':'친구와 상대 전적'}</summary>
    {open&&<>
      {!room&&<>
        <p className="hint">친구에게만 알려 주세요. 로그인·복구 코드는 절대 공유하지 마세요.</p>
        {data?.code?<div>
          <p>한 번만 사용 · 발급 후 10분 <b className="num">{data.code}</b></p>
          <button disabled={busy} className="link" onClick={()=>run('revoke')}>초대 코드 취소</button>
        </div>:<button className="ghost" disabled={busy} onClick={()=>run('issue')}>친구 초대 코드 만들기</button>}
        <form onSubmit={e=>{e.preventDefault();void run('request');}}>
          <input autoComplete="off" aria-label="친구 초대 코드" placeholder="친구 초대 코드 16자리" maxLength={16}
            value={code} onChange={e=>setCode(e.target.value.toLowerCase())}/>
          <button className="ghost" disabled={busy||!/^[a-f0-9]{16}$/.test(code)}>친구 요청</button>
        </form>
        <p className="hint">두 사람 모두 공개를 선택하면 최근 90초 내 친구 목록을 열었거나 게임에 연결된 상태를 서로 볼 수 있어요.</p>
      </>}
      {note&&<p role="status">{note}</p>}
      <button disabled={busy} className="link" onClick={()=>run()}>친구 목록 새로고침</button>
      {data?.friends.filter(f=>!room||f.state==='friends').map(f=>{
        const action=(op:string,label:string)=><button className="link" disabled={busy} onClick={()=>run(op,f.link)}>{label}</button>;
        return <div className="friend-row" key={f.link}>
          <b>{f.alias}{f.online===undefined?'':f.online?' · 접속 중':' · 오프라인'}</b>
          {room?action('invite','방 초대'):<>
            {f.games&&<small>친구 대전 · {f.games.wins}승 {f.games.draws}무 {f.games.losses}패</small>}
            {f.lastGame&&<small>최근 맞대결 · 나 {f.lastGame.mine}위 / 친구 {f.lastGame.other}위</small>}
            {f.state==='received'&&action('accept','수락')}
            {f.state==='sent'&&<small>수락 대기 중</small>}
            {f.room&&<button className="ghost" onClick={()=>navigate('/room/'+f.room)}>초대받은 방 입장</button>}
            {f.games&&!f.room&&<button className="ghost" disabled={busy} onClick={()=>challengeFriend(f.link)}>
              {f.lastGame&&f.lastGame.mine>f.lastGame.other?'복수전':'번개전'} 방 만들고 초대 · 2분 30초
            </button>}
            {f.games&&action(f.sharing?'hide':'show',f.sharing?'접속 상태 숨기기':'접속 상태 공개')}
            {action('remove',f.games?'친구 삭제':f.state==='received'?'거절':'요청 취소')}
          </>}
        </div>;
      })}
      {data&&!data.friends.some(f=>!room||f.state==='friends')&&<small>아직 등록한 친구가 없어요.</small>}
    </>}
  </details>;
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
