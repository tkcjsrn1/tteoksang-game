// 지원 브라우저에서 사용자가 누를 때만 비밀번호 관리자에 로그인 코드를 맡긴다.
// 복구 코드는 이 모듈로 전달하지 않는다. 브라우저별 지원 차이 때문에 수동 입력도 유지한다.
type LoginCredential = Credential & {password:string};
type PasswordConstructor = new (data:{id:string;password:string})=>LoginCredential;
const Password = (globalThis as typeof globalThis & {PasswordCredential?:PasswordConstructor}).PasswordCredential;
const prefix = '떡상개론 · ';

export function canUsePasswords() {
  return !!Password && globalThis.isSecureContext && typeof navigator.credentials?.store==='function' &&
    typeof navigator.credentials?.get==='function';
}

export async function saveLogin(alias:string,loginKey:string) {
  if(!Password) return false;
  try {
    await navigator.credentials.store(new Password({id:prefix+alias,password:loginKey}));
    return true;
  } catch { return false; }
}

export async function chooseLogin(signal:AbortSignal) {
  if(!Password) return;
  try {
    const options = {password:true,mediation:'required' as const,signal};
    const credential=await navigator.credentials.get(options);
    if(!signal.aborted && credential instanceof Password && credential.id.startsWith(prefix)) return credential.password;
  } catch { /* 선택 취소와 지원하지 않는 브라우저 모두 직접 입력으로 돌아간다. */ }
}
