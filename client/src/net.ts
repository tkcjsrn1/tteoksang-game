/* 서버 연결. 끊기면 자동 재접속하고, 앱이 백그라운드에서 돌아오면 바로 다시 연결합니다.
   이름이나 연락처는 저장하지 않습니다. 재접속 토큰만 이 브라우저나 앱에 남습니다. */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientMsg, FillInfo, GameMode, OrderKind, Role, RoomSettings, RoomView, ServerMsg, Side, StockCode } from '../../shared/types';
import { applyTick } from './live';
import {BOOK,readBook,weekOf} from './seasonBook';
import { mergeRecentArcs, parseRecentArcs } from './recent';

/* 앱은 VITE_SERVER_URL로 서버 주소를 받습니다. 웹은 페이지와 같은 서버를 씁니다. */
const BASE = (import.meta.env.VITE_SERVER_URL as string | undefined)?.replace(/\/$/, '') ?? '';
export const accountSupported = !BASE || BASE === location.origin;
export const wsUrl = () => {
  if (BASE) return BASE.replace(/^http/, 'ws') + '/ws';
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
};
/* 같은 PC에서 두 기기를 시험할 때 ?profile=b 로 토큰 저장소를 나눕니다. */
const profile = new URLSearchParams(location.search).get('profile') ?? '';
const key = (name: string) => `tteoksang:${profile}:${name}`;
export const store = {
  get(name: string) { try { return localStorage.getItem(key(name)); } catch { return null; } },
  set(name: string, v: string) { try { localStorage.setItem(key(name), v); } catch { /* 저장 불가 환경에서는 재접속 복구만 빠집니다 */ } },
  del(name: string) { try { localStorage.removeItem(key(name)); } catch { /* 무시 */ } }
};
/** 기기에 적어 둔 '최근에 본 사건'. 방을 만들 때 서버로 보냅니다. */
export function recentArcs(): string[] { return parseRecentArcs(store.get('recentArcs')); }
/** 판이 끝나면 이번 판 사건을 적어 둡니다. */
export function rememberArcs(ids: string[]) {
  if (!Array.isArray(ids) || ids.length === 0) return;
  store.set('recentArcs', JSON.stringify(mergeRecentArcs(recentArcs(), ids)));
}
/* 서버 기동을 기다리되, 응답이 오지 않아 홈의 시작 버튼이 계속 잠기는 일은 막습니다.
   방을 두 번 만들지 않도록 POST를 자동으로 재시도하지 않습니다. */
async function roomRequest<T>(path: string, options?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 55_000);
  try {
    const r = await fetch(BASE + path, { ...options, signal: controller.signal });
    if (r.status === 404 && !options) throw new Error('방을 찾을 수 없습니다. 코드를 확인해 주세요');
    if (r.status === 429) {
      const wait=Number(r.headers.get('Retry-After'));
      const retry=Number.isInteger(wait)&&wait>0&&wait<=3600 ? wait+'초 뒤' : '잠시 후';
      throw new Error('요청이 많아 연결이 지연돼요. '+retry+' 다시 시도해 주세요.');
    }
    if (!r.ok) throw new Error('서버가 응답하지 않아요. 잠시 후 다시 시도해 주세요.');
    return await r.json();
  } catch (e) {
    if (controller.signal.aborted) throw new Error('서버 응답이 늦어요. 인터넷 연결을 확인하고 다시 시도해 주세요.');
    if (e instanceof TypeError || e instanceof SyntaxError) throw new Error('서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.');
    throw e;
  } finally { clearTimeout(timer); }
}
export function createRankPractice() {
  return roomRequest<{code:string}>('/api/rooms', {method:'POST',body:JSON.stringify({mode:'solo',rankPractice:true,recentArcs:recentArcs()})});
}
export async function createRoom(mode: GameMode, settings?: RoomSettings) {
  const recent=settings?.pace==='season'
    ? readBook(store.get(BOOK),weekOf(Date.now())).articles.sort((a,b)=>b.at-a.at).map(a=>a.id)
    : recentArcs();
  return roomRequest<{ code: string }>('/api/rooms', { method: 'POST', body: JSON.stringify({ mode, settings, recentArcs: recent }) });
}
/** 운영자 열쇠는 방을 만든 기기에만 저장합니다. 다음 판도 같은 열쇠를 씁니다. */
export const operatorKey = (code: string) => `operator:${code}`;
/** 대형 화면 주소(읽기 전용). 운영자 열쇠는 주소에 넣지 않습니다. */
export const displayUrl = (code: string) => `${BASE || location.origin + location.pathname}#/display/${code}`;
export async function roomInfo(code: string) {
  return roomRequest<{ code: string; status: string; mode: GameMode }>(`/api/rooms/${code}`);
}
export const joinUrl = (code: string) => `${BASE || location.origin + location.pathname}#/room/${code}`;

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];
/** 초대 주소. PC에서 localhost로 열었다면 휴대폰이 들어올 수 있도록 PC의 와이파이 주소로 바꿉니다.
    note: 'lan'이면 같은 와이파이 안내, 'none'이면 휴대폰으로는 못 들어오는 주소라는 안내를 띄웁니다. */
export function useJoinUrl(code: string): { url: string; note: 'ok' | 'lan' | 'none' } {
  const local = !BASE && LOCAL_HOSTS.includes(location.hostname);
  const [state, setState] = useState<{ url: string; note: 'ok' | 'lan' | 'none' }>({ url: joinUrl(code), note: local ? 'none' : 'ok' });
  useEffect(() => {
    if (!local) { setState({ url: joinUrl(code), note: 'ok' }); return; }
    let alive = true;
    fetch('/api/lan').then(r => r.ok ? r.json() : { addrs: [] }).then((d: { addrs: string[] }) => {
      if (!alive) return;
      const ip = d.addrs[0];
      if (ip) setState({ url: `${location.protocol}//${ip}${location.port ? `:${location.port}` : ''}${location.pathname}#/room/${code}`, note: 'lan' });
      else setState({ url: joinUrl(code), note: 'none' });
    }).catch(() => { if (alive) setState({ url: joinUrl(code), note: 'none' }); });
    return () => { alive = false; };
  }, [code, local]);
  return state;
}
/** 초대 주소 아래에 붙이는 안내 문구 */
export const joinNote = (note: 'ok' | 'lan' | 'none') => note === 'lan'
  ? '휴대폰이 이 PC와 같은 와이파이에 있어야 들어올 수 있어요. 안 열리면 Windows 방화벽에서 Node.js의 "개인 네트워크" 접근을 허용해 주세요.'
  : note === 'none' ? '지금 주소(localhost)로는 다른 기기가 들어올 수 없어요. PC의 와이파이 주소나 배포된 주소로 열어 주세요.' : '';

export interface OrderOutcome { ok: boolean; reason?: string; fill?: FillInfo | null }
const SILENCE_MS = 12_000;
type Session = { socket: WebSocket; lastSeen: number; round: number; player: string | null };
function canSend(session: Session | null): session is Session {
  return !!session && session.socket.readyState === WebSocket.OPEN && Date.now() - session.lastSeen < SILENCE_MS;
}
/** staff: 대형 화면으로 들어갈 때. operatorToken이 맞으면 운영자, 아니면 읽기 전용 대형 화면이 됩니다. */
export function useRoom(code: string, staff?: { operatorToken: string | null }) {
  const staffMode = !!staff, opKey = staff?.operatorToken ?? null;
  const [reaction,setReaction]=useState<Extract<ServerMsg,{t:'reaction'}>>();
  useEffect(()=>{
    if(!reaction)return;
    const timer=setTimeout(()=>setReaction(undefined),2000);
    return ()=>clearTimeout(timer);
  },[reaction]);
  const [view, setView] = useState<RoomView | null>(null);
  // 뉴스와 장중 사이에 화면이 바뀌어도 마지막으로 누른 답으로 확신도를 전송한다.
  const sequence = useRef(0);
  const [draft, setDraft] = useState<Extract<ClientMsg, { t: 'predict' }>>();
  useEffect(() => {
    if (!draft) return;
    const timeout = setTimeout(() => {
      setDraft(undefined);
      setError('예측 저장을 확인하지 못했어요. 선택한 답을 확인해 주세요.');
    }, 6000);
    return () => clearTimeout(timeout);
  }, [draft]);
  const [role, setRole] = useState<Role | null>(null);
  const [online, setOnline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const session = useRef<Session | null>(null);
  const reconnect = useRef<() => void>(() => {});
  const [slow, setSlow] = useState(false);
  const pending = useRef(new Map<string, { msg: ClientMsg; round: number; player: string | null; resolve: (o: OrderOutcome) => void }>());

  useEffect(() => {
    let active: WebSocket | null = null, retry = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const slowTimer = setTimeout(() => setSlow(true), 4000);
    const tokenKey = `room:${code}`;
    /* 교체된 연결의 늦은 close·view가 새 연결을 덮지 않게 합니다. */
    function disconnect() {
      clearTimeout(timer);
      if (active) {
        active.onopen = active.onclose = active.onerror = active.onmessage = null;
        active.close();
      }
      active = null;
      session.current = null;
    }
    function lost() {
      disconnect();
      setDraft(undefined);
      setOnline(false);
      setSlow(true);
      timer = setTimeout(connect, Math.min(4000, 400 * 2 ** retry++));
    }
    function checkResponse() {
      const current = session.current;
      if (!canSend(current)) return lost();
      const idle = Date.now() - current.lastSeen;
      if (idle >= 5000) current.socket.send('{"t":"ping"}');
      timer = setTimeout(checkResponse, Math.min(5000, SILENCE_MS - idle));
    }
    function connect() {
      disconnect();
      setOnline(false);
      setError(null);
      const ws = active = new WebSocket(wsUrl());
      let welcomed = false;
      /* 잠든 서버가 기동되는 시간과 소켓이 열린 뒤의 입장 응답 대기를 구분합니다. */
      timer = setTimeout(lost, 55_000);
      ws.onopen = () => {
        clearTimeout(timer);
        timer = setTimeout(lost, 10_000);
        ws.send(JSON.stringify(staffMode
          ? { t: 'hello', code, token: null, display: true, operatorToken: opKey }
          : { t: 'hello', code, token: store.get(tokenKey) } satisfies ClientMsg));
      };
      ws.onmessage = e => {
        const m = JSON.parse(e.data) as ServerMsg;
        const now = Date.now();
        if(m.t==='reaction'){setReaction(m);return;}
        if (m.t === 'error') {
          setDraft(undefined);
          setError(m.reason);
          if (!session.current) {
            disconnect();
            retry = 0;
            clearTimeout(slowTimer);
            setView(null);
          }
          return;
        }
        if (m.t === 'welcome' && m.code === code) {
          welcomed = true;
          if (m.token) store.set(tokenKey, m.token);
          setRole(m.role);
          return;
        }
        if (!welcomed) return;
        if (m.t === 'view' && m.view.code === code) {
          const first = !session.current;
          const { round, you } = m.view;
          session.current = { socket: ws, lastSeen: now, round, player: you.id };
          setDraft(d => first || d?.round !== round || !m.view.prediction?.open ||
            d?.receipt === m.predictionReceipt ? undefined : d);
          setView(m.view); setOffset(m.view.serverNow - now); setError(null);
          if (!first) return;
          clearTimeout(timer); clearTimeout(slowTimer);
          retry = 0;
          setOnline(true); setSlow(false);
          timer = setTimeout(checkResponse, 5000);
          /* 입장과 최신 화면 확인 후 같은 사람·라운드의 미응답 요청만 같은 ID로 재시도합니다. */
          pending.current.forEach((p, id) => {
            if (p.player === you.id && p.round === round) ws.send(JSON.stringify(p.msg));
            else {
              pending.current.delete(id);
              p.resolve({ ok: false, reason: '참가자나 라운드가 바뀌어 재전송하지 않았어요. 체결 내역을 확인해 주세요.' });
            }
          });
          return;
        }
        if (!session.current) return;
        session.current.lastSeen = now;
        if (m.t === 'ack') { const p = pending.current.get(m.requestId); if (p) { pending.current.delete(m.requestId); p.resolve({ ok: m.ok, reason: m.reason, fill: m.fill }); } }
        else if (m.t === 'tick') setView(v => applyTick(v, m));
      };
      ws.onclose = ws.onerror = lost;
    }
    connect();
    reconnect.current = connect;
    /* Android 앱이 백그라운드에서 돌아오면 끊어진 소켓을 바로 복구합니다. */
    const wake = () => {
      if (document.visibilityState !== 'visible') return;
      if (!active ? retry > 0 : active.readyState >= WebSocket.CLOSING || (session.current && !canSend(session.current))) connect();
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => {
      disconnect(); clearTimeout(slowTimer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
    };
  }, [code, staffMode, opKey]);

  const round = view?.round;
  const send = useCallback((m: ClientMsg) => {
    if (!canSend(session.current)) return;
    if (m.t === 'predict') {
      if (round !== session.current.round) return;
      const next = { ...m, round, receipt: String(++sequence.current) };
      setDraft(next);
      session.current.socket.send(JSON.stringify(next));
      return;
    }
    const scoped = m.t === 'card' || m.t === 'done';
    session.current.socket.send(JSON.stringify(scoped ? { ...m, round } : m));
  }, [round]);
  const request = useCallback((msg: Extract<ClientMsg, { requestId: string }>) => new Promise<OrderOutcome>(resolve => {
    /* 연결 전·단절 중의 새 주문은 보관하지 않습니다. 이미 보냈지만 응답을 못 받은 주문만 재시도합니다. */
    if (!canSend(session.current)) {
      resolve({ ok: false, reason: '연결이 끊겨 요청을 보내지 않았습니다. 다시 연결된 뒤 시세를 확인하고 요청해 주세요' });
      return;
    }
    if (round !== session.current.round) {
      resolve({ ok: false, reason: '라운드가 바뀌어 요청을 보내지 않았어요.' });
      return;
    }
    msg = { ...msg, round };
    pending.current.set(msg.requestId, { msg, round, player: session.current.player, resolve });
    send(msg);
    setTimeout(() => { if (pending.current.delete(msg.requestId)) resolve({ ok: false, reason: '서버 응답이 늦습니다. 내 자산에서 체결 내역을 확인해 주세요' }); }, 6000);
  }), [send, round]);
  const placeOrder = useCallback((code: StockCode, side: Side, qty: number, kind: OrderKind = 'market', limit?: number) => request({ t: 'order', requestId: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`, code, side, qty, kind, limit }), [request]);
  const setStop = useCallback((code: StockCode, stop: number | null, take: number | null) => request({ t: 'stop', requestId: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`, code, stop, take }), [request]);
  const cancelOrder = useCallback((code: StockCode) => request({ t: 'cancel', requestId: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`, code }), [request]);
  const displayed = draft && online && view?.prediction?.open && draft.round === view.round
    ? { ...view, prediction: { ...view.prediction, choice: draft.choice, confidence: draft.confidence, saving: true } }
    : view;
  return { view: displayed, reaction, role, online, slow, retry: () => reconnect.current(), error, offset, send, placeOrder, cancelOrder, setStop };
}
export function useSecondsLeft(endsAt: number | null | undefined, offset: number) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 250); return () => clearInterval(t); }, []);
  if (!endsAt) return 0;
  return Math.max(0, (endsAt - (Date.now() + offset)) / 1000);
}
