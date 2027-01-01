import { useState, useEffect, useRef } from 'react';
import { GameConfig, GameState, RoomUpdate } from '@/types/game';
import AudioManager from '@/lib/audioManager';

interface UseGameStateProps {
  config: GameConfig;
  gameState: GameState | null;
  roomUpdate: RoomUpdate | null;
  ws: WebSocket | null;
}

export const useGameState = ({ config, gameState, roomUpdate, ws }: UseGameStateProps) => {
  const [startTime, setStartTime] = useState<number>();
  const guessedCountries = Object.entries(gameState?.painted_countries ?? {}).filter(([,player])=>player===config.username).map(([code])=>code);
  const hasGuessedThisRound = Boolean(gameState?.submitted?.[config.username] || gameState?.answered?.[config.username]);
  const completed = gameState?.completed_rounds ?? 0;
  const correct = gameState?.game_mode === 'WORLD_MAP' ? guessedCountries.length : gameState?.correct_rounds?.[config.username] ?? 0;
  const gameStats = {correct, incorrect: gameState?.game_mode === 'WORLD_MAP' ? 0 : Math.max(0,completed-correct)};
  const countdownRound=useRef<number|null>(null);
  const playedRound=useRef<number|null>(null);

  // Reset round state when new round starts
  useEffect(() => {
    if (!ws) return;

    const handleMessage = (event: MessageEvent) => {
      try {
        const message = JSON.parse(event.data);

        if (message.type === 'round_started') {
          setStartTime(Date.now());
          const epoch=message.payload?.round_id;
          if(typeof epoch==="number"&&countdownRound.current!==epoch){AudioManager.getInstance().stopCountdown();countdownRound.current=epoch;}
        }
        if(['round_ended','game_completed','game_restarted'].includes(message.type)) AudioManager.getInstance().stopCountdown();
        if (message.type === 'answer_submitted' && message.payload?.player === config.username) {
          if(message.payload.is_correct) AudioManager.getInstance().playCorrectAnswer();
          AudioManager.getInstance().stopCountdown();
        }
        if (message.type === 'country_painted' && message.payload?.player === config.username) {
          AudioManager.getInstance().playCorrectAnswer();
        }
      } catch (error) {
        // Ignore
      }
    };

    ws.addEventListener('message', handleMessage);
    return () => ws.removeEventListener('message', handleMessage);
  }, [ws, config.username]);

  // A three-second clip starts at the server's remaining time. A skipped
  // timer tick or resumed socket seeks to the corresponding tick, never
  // starts a second countdown after a player answered.
  useEffect(() => {
    const audio=AudioManager.getInstance();
    const epoch=gameState?.round_id ?? gameState?.current_round ?? null;
    if(countdownRound.current!==epoch){
      audio.stopCountdown();countdownRound.current=epoch;
    }
    const mapSolo=config.gameMode==="WORLD_MAP" && config.roomType==="SINGLE";
    const isClassicQuiz=["FLAG","SILHOUETTE","BORDER_LOGIC"].includes(config.gameMode);
    if(!gameState||mapSolo||config.watchOnly||gameState.status!=="in_progress"||gameState.round_active===false|| (isClassicQuiz&&hasGuessedThisRound)||gameState.time_remaining<=0) {
      audio.stopCountdown();return;
    }
    if(epoch!==null&&gameState.time_remaining<=3&&playedRound.current!==epoch){
      playedRound.current=epoch;
      audio.playCountdown(gameState.time_remaining);
    }
  },[gameState?.round_id,gameState?.current_round,gameState?.status,gameState?.round_active,gameState?.time_remaining,config.gameMode,config.roomType,config.watchOnly,hasGuessedThisRound]);
  useEffect(()=>()=>AudioManager.getInstance().stopCountdown(),[]);

  return {
    startTime,
    gameStats,
    guessedCountries,
    hasGuessedThisRound,
    setStartTime,
  };
};
