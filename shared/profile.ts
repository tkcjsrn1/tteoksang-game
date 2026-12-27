/** 실명 대신 제공하는 프로필 조합. 자유 입력과 연락처는 받지 않습니다. */
export const ANIMALS = ['사슴', '수달', '고래', '너구리', '판다', '여우', '참새', '두루미', '해달', '토끼', '다람쥐', '거북'];
export const COLORS = ['파란', '푸른', '노란', '빨간', '하얀', '검은', '은빛', '금빛'];
export function validAlias(alias: unknown): alias is string {
  if (typeof alias !== 'string') return false;
  const [color, animal, number] = alias.split(' ');
  return COLORS.includes(color) && ANIMALS.includes(animal) && /^[1-9]\d$/.test(number) && alias === [color, animal, number].join(' ');
}

export const AVATARS=['🌱','🔎','🧭','🦉','🌳','🏅'];
export const CHARACTERS=['새벽 토끼','노을 곰','밤하늘 부엉이'] as const;
export type Character=typeof CHARACTERS[number];
export interface Style { title:string; avatar:string; character?:Character }
export interface Standing { points: number; games: number; wins: number }
export interface MatchRecord {
  mode: 'solo' | 'friend' | 'ranked';
  at: number; rank: number; tied?: boolean; players: number; returnBp: number;
  correct: number; answers: number;
  duel?:boolean;
  confidence?:{count:number;hits:number;sum:number};
  profitWon?:number; twoFriends?:boolean; series?:import('./friends').Series;
  fees?:number; tax?:number; trades?:number;
  rating?: Rating;
  excluded?: 'idle' | 'alone';
}
export interface Rating extends Standing { comparisons?:{label:string;outcome:string;change:number}[]; season: number; delta: number; draw?: boolean }
export interface BoardRow extends Standing { alias: string; place: number }
export interface Profile {
  alias: string;
  season: number;
  standing: Standing;
  place: number | null;
  previous: BoardRow | null;
  best: BoardRow[];
  history: MatchRecord[];
  style: Style;
  peaks: {season:number;points:number}[];
  active: string | null;
  progress: import('./daily').Progress;
  seasons: (Standing & {season:number})[];
}
export type Provider='google'|'apple';
export interface ProfileResponse { providers?:Provider[]; linked?:Provider[]; profile: Profile | null; temporary: boolean; loginKey?: string; recoveryKey?: string }
