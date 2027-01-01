import { useMemo } from 'react';
import { GameState, LeaderboardPlayer, RoomUpdate } from '@/types/game';

interface UsePlayersProps { gameState: GameState | null; roomUpdate: RoomUpdate | null; username: string; }

export const usePlayers = ({ gameState, roomUpdate, username }: UsePlayersProps) => {
  // The most recent roster/snapshot is authoritative. Never keep stale
  // profile pictures for a name that left and rejoined with different assets.
  const playerAvatars=useMemo(()=>roomUpdate?.player_avatars??gameState?.player_avatars??{},[roomUpdate?.player_avatars,gameState?.player_avatars]);
  const playerBanners=useMemo(()=>roomUpdate?.player_banners??gameState?.player_banners??{},[roomUpdate?.player_banners,gameState?.player_banners]);
  const players=useMemo<LeaderboardPlayer[]>(()=>{
    const mode=gameState?.game_mode??roomUpdate?.game_mode;
    const scores=gameState?.scores??roomUpdate?.scores??{};
    // Active scores include disconnected players whose match scores remain
    // valid, while the current roster covers waiting-room players.
    const names=new Set([...Object.keys(scores),...(roomUpdate?.players??[])]);
    const counts:Record<string,number>={};
    if(mode==='WORLD_MAP'&&gameState?.painted_countries){
      for(const owner of Object.values(gameState.painted_countries))counts[owner]=(counts[owner]??0)+1;
    }
    const sorted=Array.from(names,name=>({
      id:name,name,score:mode==='WORLD_MAP'?(gameState?.painted_countries?(counts[name]??0):Math.round((scores[name]??0)/10)):(scores[name]??0),
      isYou:name===username,isLeader:false,isHost:name===roomUpdate?.owner,
      color:(name===username?'correct':'opponent') as 'correct'|'opponent',
      avatar:name.charAt(0).toUpperCase(),avatarUrl:playerAvatars[name],bannerUrl:playerBanners[name],
      playerColor:gameState?.player_colors?.[name]??roomUpdate?.player_colors?.[name],
    })).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name));
    return sorted.map(p=>({...p,isLeader:p.score===sorted[0]?.score}));
  },[gameState,roomUpdate,username,playerAvatars,playerBanners]);
  return {players,playerAvatars,playerBanners};
};
