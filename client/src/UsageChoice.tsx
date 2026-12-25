import { useEffect, useState } from 'react';
import { KEEP_DAYS } from '../../shared/beta';
import { accountSupported } from './net';
import { chooseUsage, optedIn } from './beta';

export function UsageChoice(){
  const [enabled,setEnabled] = useState(optedIn);
  const [error,setError] = useState(false);
  useEffect(()=>{
    const sync=()=>setEnabled(optedIn());
    window.addEventListener('storage',sync);
    return ()=>window.removeEventListener('storage',sync);
  },[]);
  if(!accountSupported)return null;
  return <div className="usage-choice">
    <label className="settings-row">이용 통계 보내기 (선택)
      <input type="checkbox" checked={enabled} onChange={e=>{
        setError(!chooseUsage(e.target.checked));
        setEnabled(optedIn());
      }}/>
    </label>
    <p className="hint">이 기기의 방문·다음 날 방문, 하루 첫 판의 예측·체결·완주·재대전과 챌린지 참여를 셉니다.</p>
    <details><summary>수집 범위와 끄는 방법</summary>
      <p>게임 개선에 쓸 항목 이름만 전송합니다. 서버에는 날짜별 합계를 {KEEP_DAYS}일간 보관합니다. 계정, 방 번호, 주문 내용은 통계에 넣지 않습니다.</p>
      <p>중복을 줄이기 위해 기기에 오늘 보낸 항목과 날짜를, 이 탭에 첫 방 번호를 기억합니다. 끄면 기록을 지우고 전송을 멈춥니다. 이미 합산한 값은 개인별로 구분할 수 없습니다.</p>
      <p>통계를 켜지 않아도 모든 기능을 쓸 수 있습니다. 통계와 제보의 요청 횟수를 제한할 때 연결 주소를 최대 1분간 서버 메모리에서 사용합니다.</p>
    </details>
    {error&&<p role="alert">브라우저의 저장 권한을 확인해 주세요.</p>}
  </div>;
}
