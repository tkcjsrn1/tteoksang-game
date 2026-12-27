export interface Friend {
  link:string; alias:string; character?:import('./profile').Character; state:'sent'|'received'|'friends';
  sharing?:boolean; online?:boolean; room?:string;
  games?:{wins:number;draws:number;losses:number};
  lastGame?:{mine:number;other:number;mineTied?:boolean;otherTied?:boolean;gap?:number};
  playerId?:string; revenge?:boolean;
}
export interface FriendsView { code?:string; friends:Friend[] }
export const reactions=['🚀','😱','🤔','👏'] as const;
export const reactionLabels=['떡상 가자','물렸다','단서가 수상해요','나이스'];
export const REACTION_MS=3000;
