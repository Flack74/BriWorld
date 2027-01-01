import { Clock3 } from 'lucide-react';
import { ModeRenderer } from '@/modes/ModeRenderer';
import { GameChatMessage, GameState, LeaderboardPlayer } from '@/types/game';
import type { PartyAction } from '@/modes/party/types';
import { BriArenaShell } from '@/components/BriArenaShell';
import { GAME_MODES } from '@/constants/gameModes';

interface QuizModeLayoutProps {
  roomCode: string;
  roomType: string;
  gameState: GameState;
  username: string;
  players: LeaderboardPlayer[];
  chatMessages: GameChatMessage[];
  onLeave: () => void;
  onSubmitAnswer: (answer: string) => void;
  onSendMessage: (message: string) => void;
  onPartyAction?: (action: PartyAction) => void;
}

export function QuizModeLayout({roomCode,roomType,gameState,username,players,chatMessages,onLeave,onSubmitAnswer,onSendMessage,onPartyAction}:QuizModeLayoutProps) {
  const title=Object.values(GAME_MODES).find(mode=>mode.id===gameState?.game_mode)?.title || "BriWorld";
  const round=gameState?.current_round||1;
  const total=gameState?.total_rounds||10;
  const time=gameState?.time_remaining;
  return <BriArenaShell title={title} roomCode={roomCode} roomType={roomType} players={players} chatMessages={chatMessages} onLeave={onLeave} onSendMessage={onSendMessage} headerContent={<>
    {roomType==="SINGLE"&&<div className="bw-arena-score"><small>Score</small><strong>{gameState?.scores?.[username]??0}</strong></div>}
    <div className="bw-arena-round"><small>Round</small><strong>{round}<span> / {total}</span></strong></div>
    {time!==undefined&&time>0&&<div className={"bw-arena-timer"+(time<=5?" is-urgent":"")} aria-label={`${time} seconds remaining`}><Clock3 size={17}/><strong>{time}s</strong></div>}
  </>}>
    <div className="bw-arena-scroll"><ModeRenderer gameState={gameState} username={username} roomCode={roomCode} roomType={roomType} onSubmitAnswer={onSubmitAnswer} onPartyAction={onPartyAction}/></div>
  </BriArenaShell>;
}
