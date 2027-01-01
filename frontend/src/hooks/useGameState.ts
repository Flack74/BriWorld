import { useState, useEffect } from 'react';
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
  const [countdownPlayed, setCountdownPlayed] = useState(false);

  // Reset round state when new round starts
  useEffect(() => {
    if (!ws) return;

    const handleMessage = (event: MessageEvent) => {
      try {
        const message = JSON.parse(event.data);

        if (message.type === 'round_started') {
          setStartTime(Date.now());
          setCountdownPlayed(false);
        }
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

  // Countdown sound effect
  useEffect(() => {
    if (!gameState) return;

    const timedModes = ['FLAG','SILHOUETTE','BORDER_LOGIC'];
    
    if (
      timedModes.includes(config.gameMode) &&
      gameState.time_remaining === 4 &&
      !countdownPlayed &&
      !hasGuessedThisRound
    ) {
      AudioManager.getInstance().playCountdown();
      setCountdownPlayed(true);
    }
  }, [gameState, config.gameMode, countdownPlayed, hasGuessedThisRound]);

  return {
    startTime,
    gameStats,
    guessedCountries,
    hasGuessedThisRound,
    setStartTime,
  };
};
