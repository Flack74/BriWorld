import { useState, type ReactNode } from "react";
import { Clock3, Gamepad2, Maximize, Minimize } from 'lucide-react';
import {useArcadeDisplay} from '@/hooks/useArcadeDisplay';
import { ModeRenderer } from '@/modes/ModeRenderer';
import { GameChatMessage, GameState, LeaderboardPlayer } from '@/types/game';
import type { PartyAction } from '@/modes/party/types';
import { BriArenaShell } from '@/components/BriArenaShell';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { ArcadeControlPanel } from "@/components/ArcadeControlPanel";
import { GAME_MODES,isArcadeMode } from '@/constants/gameModes';

interface QuizModeLayoutProps {
  roomCode: string;
  roomType: string;
  gameState: GameState;
  username: string;
  players: LeaderboardPlayer[];
  chatMessages: GameChatMessage[];
  onLeave: () => void;
  onSubmitAnswer: (answer: string) => void;
  onSendMessage: (message: string) => boolean|void;
  onPartyAction?: (action: PartyAction) => void;
  footer?: ReactNode;
}

export function QuizModeLayout({roomCode,roomType,gameState,username,players,chatMessages,onLeave,onSubmitAnswer,onSendMessage,onPartyAction,footer}:QuizModeLayoutProps) {
  const [controlsOpen,setControlsOpen]=useState(false);
  const arcade=isArcadeMode(gameState?.game_mode??"");
  const display=useArcadeDisplay(arcade);
  const title=Object.values(GAME_MODES).find(mode=>mode.id===gameState?.game_mode)?.title || "BriWorld";
  const round=gameState?.current_round||1;
  const total=gameState?.total_rounds||10;
  const time=gameState?.time_remaining;
  return <><BriArenaShell arcade={arcade} immersive={display.immersive} displayNotice={display.notice} onDismissDisplayNotice={display.dismiss} title={title} roomCode={roomCode} roomType={roomType} players={players} chatMessages={chatMessages} onLeave={onLeave} onSendMessage={onSendMessage} headerContent={<>
    {roomType==="SINGLE"&&<div className="bw-arena-score"><small>Score</small><strong>{gameState?.scores?.[username]??0}</strong></div>}
    <div className="bw-arena-round"><small>Round</small><strong>{round}<span> / {total}</span></strong></div>
    {arcade&&<button type="button" className="bw-icon-button" aria-label={display.immersive?"Exit fullscreen":"Enter fullscreen"} title={display.immersive?"Exit fullscreen or focus mode":"Fullscreen (orientation in Controls)"} aria-pressed={display.immersive} disabled={display.busy} onClick={()=>void display.toggle()}>{display.immersive?<Minimize size={20}/>:<Maximize size={20}/>}</button>}
    {arcade&&<button className="bw-icon-button" aria-label="Customize game controls" title="Controls" onClick={()=>setControlsOpen(true)}><Gamepad2 size={20}/></button>}
    {time!==undefined&&time>0&&<div className={"bw-arena-timer"+(time<=5?" is-urgent":"")} aria-label={`${time} seconds remaining`}><Clock3 size={17}/><strong>{time}s</strong></div>}
  </>}>
    <div className="bw-arena-scroll"><div className="w-full min-w-0"><ModeRenderer gameState={gameState} username={username} roomCode={roomCode} roomType={roomType} onSubmitAnswer={onSubmitAnswer} onPartyAction={onPartyAction}/>{footer && <div className="mx-auto mt-4 flex w-full max-w-4xl flex-wrap justify-end gap-2 rounded-xl border border-border bg-card p-3 sm:p-4">{footer}</div>}</div></div>
  </BriArenaShell>{arcade&&<Dialog open={controlsOpen} onOpenChange={setControlsOpen}><DialogContent className="max-w-xl max-h-[85dvh] overflow-auto"><DialogHeader><DialogTitle>Game controls</DialogTitle><DialogDescription>Changes apply immediately on this device. Online rounds keep running.</DialogDescription></DialogHeader><ArcadeControlPanel/></DialogContent></Dialog>}</>;
}
