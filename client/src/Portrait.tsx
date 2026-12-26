import type {Character} from '../../shared/profile';

export function Portrait({name}:{name:Character}){
  const rabbit=name==='새벽 토끼', bear=name==='노을 곰';
  const fur=rabbit?'#fff8e9':bear?'#bd6c38':'#685fae';
  return <svg className="portrait" width="64" height="64" viewBox="0 0 80 80" role="img" aria-label={name}>
    <rect width="80" height="80" rx="26" fill={rabbit?'#91e2d8':bear?'#ffca7a':'#292756'}/>
    <path d="M10 20h8m-4-4v8m45 40h8m-4-4v8M62 10v8m-4-4h8" stroke="white" strokeWidth="2" strokeLinecap="round"/>
    <g stroke="#322b45" strokeWidth="2.6" strokeLinejoin="round" fill={fur}>
      {rabbit?<><path d="M23 37C6 1 32-7 37 32M43 32C48-7 74 1 57 37"/><path d="M25 16l5 14m25-14-5 14" stroke="#ee9f95" strokeWidth="5" strokeLinecap="round"/></>
        :bear?<><circle cx="22" cy="29" r="11"/><circle cx="58" cy="29" r="11"/></>
        :<path d="M19 43L13 14l23 12h8l23-12-6 29Z"/>}
      <path d="M14 48Q14 24 40 24Q66 24 66 48C66 72 14 72 14 48Z"/>
      {!rabbit&&!bear&&<><circle fill="#fff4dc" cx="29" cy="43" r="11"/><circle fill="#fff4dc" cx="51" cy="43" r="11"/></>}
      {bear&&<ellipse cx="40" cy="53" rx="12" ry="9" fill="#ffe6b9" stroke="none"/>}
      <g fill="#252039"><circle cx="29" cy="44" r="2.6"/><circle cx="51" cy="44" r="2.6"/></g>
      {bear||rabbit?<path d="M36 51l4 3 4-3m-4 3v3" strokeLinecap="round" fill="none"/>:<path d="M35 52l5 7 5-7-5-3Z" fill="#ffc450"/>}
    </g>
    <path d="M22 64l7-3 11 8 11-8 7 3-6 11H28Z" fill="#24489a"/><path d="M35 66h10l-5 8Z" fill="#ffdb68"/>
  </svg>;
}
