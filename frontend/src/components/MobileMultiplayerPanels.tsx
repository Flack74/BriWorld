import { useRef, useState } from "react";
import { useBriViewport } from "@/hooks/useBriViewport";
import { MessageCircle, Trophy } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import Leaderboard from "@/components/Leaderboard";
import GameChat from "@/components/GameChat";
import { GameChatMessage, LeaderboardPlayer } from "@/types/game";

interface MobileMultiplayerPanelsProps {
  players: LeaderboardPlayer[];
  chatMessages: GameChatMessage[];
  onSendMessage: (message: string) => boolean|void;
  chatDraft?:string;onChatDraftChange?:(text:string)=>void;
  showPlayerColors?: boolean;
  bottomOffsetClass?: string;
}

export function MobileMultiplayerPanels({players,chatMessages,onSendMessage,showPlayerColors=false,chatDraft,onChatDraftChange}:MobileMultiplayerPanelsProps) {
  const [activePanel,setActivePanel]=useState<"leaderboard"|"chat"|null>(null);
  const {height:vh,top:vTop}=useBriViewport();
  const triggerRef=useRef<HTMLButtonElement|null>(null);
  const titleRef=useRef<HTMLHeadingElement|null>(null);
  const sheetHeight=Math.min(vh*.86,Math.max(0,vh-12));
  return <>
    <div className="bw-arena-dock" aria-label="Multiplayer panels">
      <button type="button" className="bw-dock-button" aria-label="Room scores" title="Room scores" onClick={event=>{triggerRef.current=event.currentTarget;setActivePanel("leaderboard")}} aria-haspopup="dialog"><Trophy size={18}/><span>Scores</span><small>{players.length}</small></button>
      <button type="button" className="bw-dock-button" aria-label="Game chat" title="Game chat" onClick={event=>{triggerRef.current=event.currentTarget;setActivePanel("chat")}} aria-haspopup="dialog"><MessageCircle size={18}/><span>Chat</span><small>{chatMessages.length}</small></button>
    </div>
    <Sheet open={!!activePanel} onOpenChange={open=>{if(!open)setActivePanel(null);}}>
      <SheetContent side="bottom" className="bw-arena-sheet" style={{height:sheetHeight,top:vTop+vh-sheetHeight,bottom:"auto"}} onOpenAutoFocus={event=>{event.preventDefault();titleRef.current?.focus({preventScroll:true});}} onCloseAutoFocus={event=>{event.preventDefault();triggerRef.current?.focus({preventScroll:true});}}>
        <SheetHeader className="bw-arena-sheet-header"><SheetTitle tabIndex={-1} ref={titleRef}>{activePanel==="leaderboard"?"Room scores":"Game chat"}</SheetTitle><SheetDescription>{activePanel==="leaderboard"?"Live scores in this match":"Talk with the other players."}</SheetDescription></SheetHeader>
        <div className="bw-arena-sheet-content">{activePanel==="leaderboard"?<Leaderboard players={players} messageCount={chatMessages.length} showPlayerColors={showPlayerColors}/>:activePanel==="chat"?<GameChat messages={chatMessages} onSendMessage={onSendMessage} draft={chatDraft} onDraftChange={onChatDraftChange} players={players.map(p=>p.name)}/>:null}</div>
      </SheetContent>
    </Sheet>
  </>;
}
