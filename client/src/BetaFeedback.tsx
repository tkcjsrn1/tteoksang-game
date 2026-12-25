import { useEffect, useRef, useState, type FormEvent } from 'react';
import { areas, kinds, reasons, frequency, KEEP_DAYS, type Area, type Kind } from '../../shared/beta';
import { betaPost } from './beta';
import { accountSupported } from './net';
import { useSheetDismiss } from './sheetStack';

function FeedbackForm({initial,close}:{initial:Area;close:()=>void}){
  const [area,setArea]=useState<Area>(initial);
  const [kind,setKind]=useState<Kind>('bug');
  const [reason,setReason]=useState('');
  const [times,setTimes]=useState('');
  const [busy,setBusy]=useState(false);
  const [sent,setSent]=useState(false);
  const [error,setError]=useState('');
  const sending=useRef(false);
  const done=useRef<HTMLHeadingElement>(null);
  useSheetDismiss(close);
  useEffect(()=>{if(sent)done.current?.focus();},[sent]);
  const ready=!!reason&&(kind!=='bug'||!!times);
  async function submit(e:FormEvent){
    e.preventDefault();
    if(!ready||sending.current||sent)return;
    sending.current=true;
    setError('');setBusy(true);
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),12000);
    try{
      const response=await betaPost('feedback',{area,kind,reason,frequency:kind==='bug'?times:'na'},controller.signal);
      if(response.status===204)setSent(true);
      else setError(response.status===429?'제보가 많아요. 1분 뒤 다시 시도해 주세요.':'보내지 못했어요. 잠시 후 다시 시도해 주세요.');
    }catch{
      setError('접수를 확인하지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.');
    }finally{
      clearTimeout(timeout);sending.current=false;setBusy(false);
    }
  }
  if(sent)return <section className="beta-sent">
    <h3 tabIndex={-1} ref={done}>접수했어요</h3>
    <p>{areas[area]} · {kinds[kind]}</p>
    <p className="hint">해당 항목에 한 건을 더했어요. 개선할 순서를 정할 때 참고할게요.</p>
    <button type="button" className="cta" onClick={close}>확인</button>
  </section>;
  return <form className="beta-form" onSubmit={submit}>
    <fieldset disabled={busy}>
      <legend>어떤 의견인가요?</legend>
      <div className="beta-kinds">
        {Object.entries(kinds).map(([id,label])=>
          <button type="button" key={id} aria-pressed={kind===id} onClick={()=>{
            if(kind!==id){setKind(id as Kind);setReason('');setTimes('');setError('');}
          }}>{label}</button>)}
      </div>
      <label>화면
        <select value={area} onChange={e=>setArea(e.target.value as Area)}>
          {Object.entries(areas).map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label>{kind==='bug'?'어떤 오류였나요?':'내용'}
        <select required value={reason} onChange={e=>setReason(e.target.value)}>
          <option value="">선택해 주세요</option>
          {Object.entries(reasons[kind]).map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      {kind==='bug'&&<label>발생 횟수
        <select required value={times} onChange={e=>setTimes(e.target.value)}>
          <option value="">선택해 주세요</option>
          {Object.entries(frequency).map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </select>
      </label>}
    </fieldset>
    <p className="hint">선택한 항목만 전송해 날짜별로 {KEEP_DAYS}일간 합산합니다. 계정 정보와 화면은 보내지 않으며 개별 답변은 제공하지 않아요.</p>
    {error&&<p className="error" role="alert">{error}</p>}
    <button className="cta" disabled={busy||!ready}>{busy?'보내는 중…':'의견 보내기'}</button>
  </form>;
}

export function BetaFeedback({area}:{area:Area}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [open,setOpen]=useState(false);
  if(!accountSupported)return null;
  const close=()=>dialog.current?.close();
  return <>
    <button className="beta-open" type="button" aria-haspopup="dialog"
      onClick={()=>{dialog.current?.showModal();setOpen(true);}}>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 18a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-7l-6 4v-4Z M7 9h10 M7 13h6"/>
      </svg>베타 의견·오류 제보
    </button>
    <dialog ref={dialog} aria-label="베타 의견·오류 제보" className="settings-dialog beta-dialog" onClose={()=>setOpen(false)}>
      <div className="settings-head">
        <h2 className="h">베타 의견·오류 제보</h2>
        <button type="button" className="ghost small" onClick={close}>닫기</button>
      </div>
      {open&&<FeedbackForm initial={area} close={close}/>}
    </dialog>
  </>;
}
