import { useState, useEffect } from 'react';
import AudioManager from '@/lib/audioManager';
import { GameState } from '@/types/game';

interface UseGameModalsProps {
  ws: WebSocket | null;
  gameState: GameState | null;
  isConnected?: boolean;
  gameStats: { correct: number; incorrect: number };
}

export const useGameModals = ({ ws, gameState, isConnected = false, gameStats }: UseGameModalsProps) => {
  const [showGameOver, setShowGameOver] = useState(false);
  const [showCongratsModal, setShowCongratsModal] = useState(false);
  const isReconnecting = !!gameState && gameState.status === "in_progress" && !isConnected;
  const [wasReconnected, setWasReconnected] = useState(false);

  // Handle game completion
  useEffect(() => {
    if (!ws) return;

    const handleMessage = (event: MessageEvent) => {
      try {
        const message = JSON.parse(event.data);

        if (message.type === 'game_completed') {
          AudioManager.getInstance().playGameComplete();

        }
      } catch (error) {
        // Ignore
      }
    };

    ws.addEventListener('message', handleMessage);
    return () => ws.removeEventListener('message', handleMessage);
  }, [ws]);

  // A reconnect can receive a completed snapshot without a completion event.
  useEffect(() => {
    setShowGameOver(gameState?.status === 'completed');
  }, [gameState?.status]);

  // Check for all countries found (197)
  useEffect(() => {
    if (gameStats.correct >= 197) {
      const timer=setTimeout(() => setShowCongratsModal(true), 3500);
      return ()=>clearTimeout(timer);
    }
  }, [gameStats.correct]);

  return {
    showGameOver,
    setShowGameOver,
    showCongratsModal,
    setShowCongratsModal,
    isReconnecting,
    wasReconnected,
    setWasReconnected,
  };
};
