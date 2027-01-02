import { useLayoutEffect, useRef,useState,useEffect, type CSSProperties, type ReactNode } from "react";
import { useBriViewport } from "@/hooks/useBriViewport";
import { ChevronLeft, Hash, UsersRound } from "lucide-react";
import Leaderboard from "@/components/Leaderboard";
import GameChat from "@/components/GameChat";
import MuteButton from "@/components/MuteButton";
import { MobileMultiplayerPanels } from "@/components/MobileMultiplayerPanels";
import { GameChatMessage, LeaderboardPlayer } from "@/types/game";

interface Props {
  title: string; roomCode: string; roomType: string; onLeave: () => void;
  players: LeaderboardPlayer[]; chatMessages: GameChatMessage[];
  onSendMessage: (message:string) => boolean|void;
  headerContent: ReactNode; children: ReactNode;
  showPlayerColors?: boolean; isMap?: boolean; arcade?:boolean; immersive?:boolean; displayNotice?:string; onDismissDisplayNotice?:()=>void;
}

export function BriArenaShell({title,roomCode,roomType,onLeave,players,chatMessages,onSendMessage,headerContent,children,showPlayerColors,isMap,arcade,immersive,displayNotice,onDismissDisplayNotice}:Props) {
  const viewport=useBriViewport();
  const [chatDraft,setChatDraft]=useState("");
  useEffect(()=>{setChatDraft("")},[roomCode]);
  const arenaRef=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    // Classic quiz/party forms live in a scrolling arena. A keyboard resize
    // can make an already-focused field disappear below the new scrollport.
    // Reposition only its local scroll container, never the document.
    const scroll=arenaRef.current?.querySelector<HTMLElement>(".bw-arena-scroll");
    const focused=document.activeElement;
    if(!scroll || !(focused instanceof HTMLElement) || !scroll.contains(focused) ||
       !focused.matches('input, textarea, select, [contenteditable="true"]')) return;
    const bounds=scroll.getBoundingClientRect();
    const form=focused.closest("form");
    const target=form && form.getBoundingClientRect().height<=bounds.height-16 ? form : focused;
    const rect=target.getBoundingClientRect();
    if(rect.bottom>bounds.bottom-8) scroll.scrollTop+=rect.bottom-bounds.bottom+8;
    else if(rect.top<bounds.top+8) scroll.scrollTop-=bounds.top+8-rect.top;
  },[viewport.height,viewport.width,viewport.top,viewport.left]);
  const multiplayer=roomType!=="SINGLE";
  const landscape=viewport.width>=600&&viewport.width>viewport.height;
  const wide=viewport.width>=1240&&viewport.height>=600&&!immersive;
  const style={
    "--bw-viewport-width":`${viewport.width}px`,
    "--bw-viewport-height":`${viewport.height}px`,
    "--bw-viewport-top":`${viewport.top}px`,
    "--bw-viewport-left":`${viewport.left}px`,
  } as CSSProperties;
  const classes=["bw-app","bw-arena",multiplayer&&"is-multiplayer",isMap&&"is-map",
    multiplayer&&wide&&"has-wide-rails",arcade&&"is-arcade",arcade&&immersive&&"is-immersive",arcade&&landscape&&"is-landscape",viewport.height<400&&"is-compact-viewport",
    viewport.height<240&&"is-short-viewport"].filter(Boolean).join(" ");
  return <div ref={arenaRef} className={classes} style={style}>
    <header className="bw-arena-header">
      <div className="bw-arena-header-inner">
        <div className="bw-arena-identity">
          <button className="bw-icon-button" aria-label="Leave game" title="Leave game" onClick={onLeave}><ChevronLeft size={24}/></button>
          <div className="min-w-0"><h1>{title}</h1><div className="bw-arena-room">{multiplayer?<><Hash size={12}/><span title={roomCode}>{roomCode}</span><span className="bw-room-dot"/><UsersRound size={12}/><span>{players.length}</span></>:<span>Solo session</span>}</div></div>
        </div>
        <div className="bw-arena-header-right">{headerContent}<MuteButton/></div>
      </div>
    </header>
    {displayNotice&&<div className="bw-display-notice" role="status"><span>{displayNotice}</span><button type="button" onClick={onDismissDisplayNotice} aria-label="Dismiss display message">Dismiss</button></div>}
    <div className="bw-arena-grid">
      {multiplayer&&wide&&<aside className="bw-arena-rail bw-score-rail"><Leaderboard players={players} messageCount={chatMessages.length} showPlayerColors={showPlayerColors}/></aside>}
      <main className="bw-arena-content">{children}</main>
      {multiplayer&&wide&&<aside className="bw-arena-rail bw-chat-rail"><GameChat messages={chatMessages} onSendMessage={onSendMessage} draft={chatDraft} onDraftChange={setChatDraft} players={players.map(p=>p.name)}/></aside>}
    </div>
    {multiplayer&&!wide&&<MobileMultiplayerPanels players={players} chatMessages={chatMessages} onSendMessage={onSendMessage} showPlayerColors={showPlayerColors} chatDraft={chatDraft} onChatDraftChange={setChatDraft}/>}
  </div>;
}
