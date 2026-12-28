export interface Friend {
  link:string; alias:string; character?:import('./profile').Character; state:'sent'|'received'|'friends';
  sharing?:boolean; online?:boolean; room?:string;
  invitation?:ReturnType<typeof challengeName>|'대전';
  invitationDraws?:number;
  inviting?:string; retryIn?:number;
  games?:{wins:number;draws:number;losses:number};
  lastGame?:{mine:number;other:number;mineTied?:boolean;otherTied?:boolean;gap?:number;series?:Series};
  playerId?:string; revenge?:boolean; ownCharacter?:import('./profile').Character;
}
export interface FriendsView { code?:string; friends:Friend[] }
export const reactions=['🚀','😱','🤔','👏'] as const;
export const reactionLabels=['떡상 가자','물렸다','단서가 수상해요','나이스'];
export const REACTION_MS=3000;

export interface Series { wins:number; losses:number; draws:number }
export const ended=(s:Series)=>Math.max(s.wins,s.losses)>=2;
export function challengeName(last:Friend['lastGame']){
  const s=last?.series;
  if(s&&ended(s))return '번개전';
  if(s?.wins===1&&s.losses===1)return '승부 결정전';
  return last&&last.mine>last.other?'복수전':'번개전';
}
export function seriesCaption(s:Series){
  return (ended(s)?s.wins===2?'시리즈 승리':'시리즈 패배':'이번 시리즈')+' · '+s.wins+'승 '+s.draws+'무 '+s.losses+'패';
}

export function invitationTitle(friend:Pick<Friend,'invitation'|'invitationDraws'>){
  if(friend.invitation!=='승부 결정전')return (friend.invitation??'대전')+' 초대';
  const draws=friend.invitationDraws;
  return (draws==null?'':`1승 ${draws}무 1패 · `)+'승부 결정전 초대';
}
