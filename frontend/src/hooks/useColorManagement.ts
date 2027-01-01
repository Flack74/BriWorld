import { useState, useEffect } from 'react';
import { RoomUpdate } from '@/types/game';

interface UseColorManagementProps {
  isConnected: boolean;
  gameMode: string;
  roomUpdate: RoomUpdate | null;
  username: string;
  roomCode: string;
  selectColor: (color: string) => void;
}

export const useColorManagement = ({
  isConnected, gameMode, roomUpdate, username, roomCode, selectColor,
}: UseColorManagementProps) => {
  const hasJoined = !!roomUpdate?.players?.includes(username);
  const serverColor = roomUpdate?.player_colors?.[username] || '';
  const [showColorModal, setShowColorModal] = useState(false);
  const activeMapPlayer = isConnected && gameMode === 'WORLD_MAP' && hasJoined && roomUpdate?.status !== 'completed';
  useEffect(() => {
    // Wait for roster confirmation. Spectators are excluded by the server
    // and cannot choose a color; presenting a mandatory picker traps them.
    setShowColorModal(activeMapPlayer && !serverColor);
    if (activeMapPlayer && serverColor) {
      sessionStorage.setItem(`color_${roomCode}_${username}`, serverColor);
    }
  }, [activeMapPlayer, serverColor, roomCode, username]);

  const handleColorSelect = (color: string) => {
    if (!activeMapPlayer) return;
    selectColor(color);
    // Keep the picker available until the authoritative roster confirms the
    // color. The server may reject a simultaneous choice by another player.
  };

  return {
    showColorModal: activeMapPlayer && showColorModal,
    setShowColorModal,
    selectedColor: serverColor,
    handleColorSelect,
  };
};
