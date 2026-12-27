import {useEffect,useState,type RefObject} from 'react';

/** 복기를 읽는 위치는 유지한다. 이동과 참가 동의는 각각 사용자가 선택한다. */
export function InviteJump({target,label}:{target:RefObject<HTMLElement>;label:string}){
  const [hidden,setHidden]=useState(false);
  const [dismissed,setDismissed]=useState(false);
  useEffect(()=>{
    const el=target.current;
    if(!el||!('IntersectionObserver' in window))return;
    const observer=new IntersectionObserver(([entry])=>{
      setHidden(entry.intersectionRatio<0.8);
    },{threshold:[0,0.8]});
    observer.observe(el);
    return ()=>observer.disconnect();
  },[target]);
  if(!hidden||dismissed)return null;
  return <div className="invite-jump" role="status">
    <button className="ghost" onClick={()=>{
      target.current?.focus({preventScroll:true});
      target.current?.scrollIntoView({block:'center'});
    }}>{label} 보기</button>
    <button className="ghost" aria-label="초대 알림 닫기" onClick={()=>setDismissed(true)}>×</button>
  </div>;
}
