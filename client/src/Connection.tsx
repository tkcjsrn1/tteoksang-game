import { useEffect, useState } from 'react';
import { navigate } from './App';
import { Disclaimer } from './ui';
import type { useRoom } from './net';

type Connection = ReturnType<typeof useRoom>;

export function RoomEntry({ room, display = false }: { room: Connection; display?: boolean }) {
  return (
    <main className={display ? 'display center' : 'center'}>
      {room.error ? <p className="error" role="alert">{room.error}</p> : <>
        <h1 className="h1">{display ? '대형 화면을 준비하고 있어요' : '방에 들어가고 있어요'}</h1>
        <p className="hint" role="status">{room.slow
          ? '접속이 늦어지고 있어요. 자동으로 다시 연결합니다. 인터넷 연결을 확인해 주세요.'
          : '첫 접속은 30초 이상 걸릴 수 있어요.'}</p>
        {room.slow && <button className="cta" onClick={room.retry}>지금 다시 연결</button>}
      </>}
      <button className="ghost" onClick={() => navigate('/')}>처음으로</button>
      <Disclaimer />
    </main>
  );
}

/** 첫 화면을 받은 다음에만 사용합니다. 대기실·주문 창·대형 화면에서 같은 상태를 알립니다. */
export function ConnectionNotice({ room }: { room: Connection }) {
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    if (!room.online) { setRestored(true); return; }
    if (restored) {
      const timer = setTimeout(() => setRestored(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [room.online, restored]);
  if (room.online) return restored ? <p role="status" className="connection restored">다시 연결됐어요. 최신 화면을 불러왔어요.</p> : null;
  const trading = room.view?.phase === 'trade' && room.role === 'player';
  return <div className="connection offline">
    <p role="status"><b>다시 연결하고 있어요.</b><br />{trading ? '새 주문은 전송되지 않아요. 복구 후 시세와 체결 내역을 확인해 주세요.' : '마지막으로 받은 화면입니다. 최신 정보를 기다리고 있어요.'}</p>
    <button className="ghost small" onClick={room.retry}>지금 다시 연결</button>
  </div>;
}
