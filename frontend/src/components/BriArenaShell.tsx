import { CSSProperties, ReactNode, useEffect, useState } from "react";
import { ChevronLeft, Hash, UsersRound } from "lucide-react";
import Leaderboard from "@/components/Leaderboard";
import GameChat from "@/components/GameChat";
import MuteButton from "@/components/MuteButton";
import { MobileMultiplayerPanels } from "@/components/MobileMultiplayerPanels";
import { GameChatMessage, LeaderboardPlayer } from "@/types/game";

// The visual viewport shrinks with mobile keyboards whereas some browsers keep
// the layout viewport unchanged. Keeping an explicit height makes the arena
// and bottom sheet controls remain available above the keyboard.
export function useBriViewport() {
  const read = () => ({height: typeof window === "undefined" ? 768 : window.visualViewport?.height ?? window.innerHeight, top: typeof window === "undefined" ? 0 : window.visualViewport?.offsetTop ?? 0});
  const [viewport,setViewport]=useState(read);
  useEffect(()=>{
    const update=()=>setViewport(read());
    window.addEventListener("resize",update);
    window.visualViewport?.addEventListener("resize",update);
    window.visualViewport?.addEventListener("scroll",update);
    return ()=>{
      window.removeEventListener("resize",update);
      window.visualViewport?.removeEventListener("resize",update);
      window.visualViewport?.removeEventListener("scroll",update);
    };
  },[]);
  return viewport;
}

interface Props {
  title: string; roomCode: string; roomType: string; onLeave: () => void;
  players: LeaderboardPlayer[]; chatMessages: GameChatMessage[];
  onSendMessage: (message:string) => void;
  headerContent: ReactNode; children: ReactNode;
  showPlayerColors?: boolean; isMap?: boolean;
}

export function BriArenaShell({title,roomCode,roomType,onLeave,players,chatMessages,onSendMessage,headerContent,children,showPlayerColors,isMap}:Props) {
  const viewport=useBriViewport();
  const multiplayer=roomType!=="SINGLE";
  const [wide,setWide]=useState(()=>typeof window!=="undefined"&&window.matchMedia("(min-width:1240px) and (min-height:600px)").matches);
  useEffect(()=>{
    const query=window.matchMedia("(min-width:1240px) and (min-height:600px)");
    const sync=()=>setWide(query.matches);
    sync();query.addEventListener("change",sync);
    return()=>query.removeEventListener("change",sync);
  },[]);
  const style={"--bw-viewport-height":`${viewport.height}px`,"--bw-viewport-top":`${viewport.top}px`} as CSSProperties;
  return <div className={"bw-app bw-arena"+(multiplayer?" is-multiplayer":"")+(isMap?" is-map":"")} style={style}>
    <header className="bw-arena-header">
      <div className="bw-arena-header-inner">
        <div className="bw-arena-identity">
          <button className="bw-icon-button" aria-label="Leave game" title="Leave game" onClick={onLeave}><ChevronLeft size={24}/></button>
          <div className="min-w-0"><h1>{title}</h1><div className="bw-arena-room">{multiplayer?<><Hash size={12}/><span title={roomCode}>{roomCode}</span><span className="bw-room-dot"/><UsersRound size={12}/><span>{players.length}</span></>:<span>Solo session</span>}</div></div>
        </div>
        <div className="bw-arena-header-right">{headerContent}<MuteButton/></div>
      </div>
    </header>
    <div className="bw-arena-grid">
      {multiplayer&&wide&&<aside className="bw-arena-rail bw-score-rail"><Leaderboard players={players} messageCount={chatMessages.length} showPlayerColors={showPlayerColors}/></aside>}
      <main className="bw-arena-content">{children}</main>
      {multiplayer&&wide&&<aside className="bw-arena-rail bw-chat-rail"><GameChat messages={chatMessages} onSendMessage={onSendMessage} players={players.map(p=>p.name)}/></aside>}
    </div>
    {multiplayer&&!wide&&<MobileMultiplayerPanels players={players} chatMessages={chatMessages} onSendMessage={onSendMessage} showPlayerColors={showPlayerColors}/>}
  </div>;
}
