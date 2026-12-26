import {useEffect,useState} from 'react';
import {stages,type CareerState,type Task} from '../../shared/career';
import {playerRequest} from './playerRequest';
import {navigate} from './App';
import {Disclaimer} from './ui';
import {TermLink} from './glossary/GlossaryContext';

function useStart(){
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const start=async(stage:number)=>{
    setBusy(true);
    try{const r=await playerRequest<{code:string}>('career',{stage});navigate('/room/'+r.code);}
    catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  };
  return {start,busy,error,setError};
}
export function Career(){
  const [state,setState]=useState<CareerState>();
  const {start,busy,error,setError}=useStart();
  useEffect(()=>{playerRequest<CareerState>('career',{}).then(setState).catch(e=>setError(e.message));},[]);
  return <main className="home profile">
    <section className="sec growth">
      <button className="link back" onClick={()=>navigate('/')}>← 처음으로</button>
      <h1 className="h1">투자자 커리어</h1>
      <p>혼자 연습한 뒤 마지막 확인 문제를 풀면 다음 단계가 열려요. 완료 단계는 계정에 저장되고 일반 전적과 랭크는 그대로예요. 확인 문제는 판이 끝난 뒤 2시간 안에 풀어 주세요.</p>
      {error&&<p className="error" role="alert">{error}</p>}
      {!state&&error&&<button className="cta" onClick={()=>navigate('/profile')}>내 프로필에서 로그인</button>}
      {state&&<>
        <b>완료 {state.completed}/{stages.length}</b>
        <progress aria-label="커리어 진행" value={state.completed} max={stages.length}/>
        {(state.active||state.latest)&&<button className="ghost" onClick={()=>navigate('/room/'+(state.active||state.latest))}>
          {state.active?'진행 중인 단계로 복귀':'최근 결과와 확인 문제'}</button>}
        {stages.map((s,i)=><section key={s.name} className="season-card">
          <b>{i+1}. {s.name} · {i?3:1}라운드</b>
          <p>{s.goal}</p>
          <button className="ghost" disabled={busy||!!state.active||i>state.completed} onClick={()=>start(i+1)}>
            {i>state.completed?'이전 단계 완료 후 열림':i<state.completed?'다시 하기':(i+1)+'단계 시작'}</button>
        </section>)}
      </>}
    </section><Disclaimer/>
  </main>;
}

export function CareerResult({code}:{code:string}){
  const [task,setTask]=useState<Task>(),[correct,setCorrect]=useState<boolean>();
  const [checking,setChecking]=useState(false);
  const [explanation,setExplanation]=useState('');
  const {start,busy,error,setError}=useStart();
  useEffect(()=>{
    let active=true;
    playerRequest<{task:Task;passed:boolean;explanation?:string}>('career',{room:code}).then(r=>{
      if(active){setTask(r.task);setCorrect(r.passed || undefined);setExplanation(r.explanation??'');}
    }).catch(e=>{if(active)setError(e.message);});
    return ()=>{active=false;};
  },[code]);
  async function check(answer:number){
    setChecking(true);setError('');
    try{
      const result=await playerRequest<{correct:boolean;explanation?:string}>('career',{room:code,answer});
      setCorrect(result.correct);
      setExplanation(result.explanation??'');
    }
    catch(e){setError((e as Error).message);}
    finally{setChecking(false);}
  }
  return <section className="sec growth">
    {error&&<p role="alert">{error}</p>}
    {task&&<>
      <h2 className="h">{stages[task.stage-1].name} · {correct?'완료':task.eligible?'확인 문제':'다시 도전'}</h2>
      <p>{stages[task.stage-1].goal}</p>
      <p>{task.evidence}</p>
      {task.eligible&&!correct&&<>
        <b>{task.question}</b>
        {task.answers.map((ans,i)=><button className="ghost" disabled={checking} key={ans} onClick={()=>check(i)}>{ans}</button>)}
        {correct===false&&<p role="status">아래 복기와 수업을 참고해서 다시 골라 보세요.</p>}
      </>}
      {correct&&<p role="status">단계 완료 · 계정에 저장했어요.</p>}
      {correct&&explanation&&<p className="lesson-box">{explanation}</p>}
      {correct&&task.stage===stages.length&&<b>커리어 5단계 모두 완료 · 내 예측 복기에서 당시 단서와 거래를 비교해 보세요.</b>}
      {correct&&<button className="link" onClick={()=>setCorrect(undefined)}>확인 문제 다시 풀기</button>}
      {correct&&task.stage<stages.length&&<button className="cta" disabled={busy} onClick={()=>start(task.stage+1)}>다음 단계 시작</button>}
      <button className="ghost" disabled={busy} onClick={()=>start(task.stage)}>이 단계 다시 하기</button>
      {task.stage===1&&<p className="hint"><TermLink id="fee"/>를 포함한 금액이 현금에서 빠져요.</p>}
      <button className="link" onClick={()=>navigate('/lessons/'+stages[task.stage-1].lesson)}>관련 수업 보기</button>
    </>}
    <button className="link" onClick={()=>navigate('/career')}>커리어 목록</button>
  </section>;
}
