import { Crown, Trophy, UsersRound } from "lucide-react";
import { useState } from "react";

interface Player {
  id: string;
  name: string;
  score: number;
  isYou?: boolean;
  isLeader?: boolean;
  isHost?: boolean;
  color: "correct" | "opponent";
  avatar?: string;
  avatarUrl?: string;
  bannerUrl?: string;
  playerColor?: string;
}

interface LeaderboardProps { players: Player[]; messageCount: number; showPlayerColors?: boolean; }

function PlayerAvatar({ name, url, playerColor }: { name: string; url?: string; playerColor?: string }) {
  const [failed,setFailed]=useState(false);
  return <span className="bw-player-avatar" style={playerColor?{backgroundColor:playerColor}:undefined}>
    {url&&!failed?<img src={url} alt="" onError={()=>setFailed(true)}/>:<span>{name.slice(0,1).toUpperCase()}</span>}
  </span>;
}

export default function Leaderboard({players,messageCount,showPlayerColors=false}:LeaderboardProps) {
  return <section className="bw-room-scoreboard" aria-label="Room scoreboard">
    <div className="bw-rail-heading"><Trophy size={19}/><div><strong>Scoreboard</strong><small>{players.length} {players.length===1?"player":"players"}</small></div></div>
    <div className="bw-room-score-list">
      {players.length===0?<div className="bw-rail-empty"><UsersRound size={22}/><p>Waiting for players…</p></div>:players.map((player)=>{
        const position=1+players.filter(other=>other.score>player.score).length;
        return <div className={"bw-room-player"+(player.isYou?" is-you":"")} key={player.id}>
          <span className="bw-room-position">{position===1?<Crown size={17} aria-label="1st place"/>:position}</span>
          <PlayerAvatar key={player.avatarUrl || player.name} name={player.name} url={player.avatarUrl} playerColor={showPlayerColors?player.playerColor:undefined}/>
          <span className="bw-room-name"><strong title={player.name}>{player.name}</strong><small>{player.isYou?"You":player.isHost?"Host":"Player"}{showPlayerColors&&player.playerColor&&<span className="bw-player-color" style={{backgroundColor:player.playerColor}}/>}</small></span>
          <span className="bw-room-score">{player.score.toLocaleString()}<small>{showPlayerColors?"countries":"pts"}</small></span>
        </div>
      })}
    </div>
    <div className="bw-room-score-footer"><span>Room activity</span><span>{messageCount} messages</span></div>
  </section>;
}
