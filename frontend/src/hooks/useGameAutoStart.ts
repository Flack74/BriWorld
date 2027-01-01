import { useEffect, useRef } from "react";
import { GameState, RoomUpdate } from "@/types/game";

interface UseGameAutoStartProps {
  isConnected: boolean;
  gameState: GameState | null;
  roomUpdate: RoomUpdate | null;
  gameMode: string;
  roomType: string;
  username: string;
  startGame: () => void;
  setWSMapMode: (mode: string) => void;
}

const autoStartModes = new Set([
  "FLAG", "SILHOUETTE", "BORDER_LOGIC", "ATLAS_DISPATCH",
  "SIGNAL_GARDEN", "PASSPORT_MARKET", "CASEBOOK", "DAILY_CIRCUIT","CRITTER_COUTURE","TUMBLEWOOD","CLOUDHOP_CREW",
]);

export const useGameAutoStart = ({
  isConnected, gameState, roomUpdate, gameMode, roomType, username,
  startGame, setWSMapMode,
}: UseGameAutoStartProps) => {
  // Latest callbacks but primitive readiness dependencies, so frequent
  // snapshots won't cancel/restart the delay or cause duplicate requests.
  const actions = useRef({ startGame, setWSMapMode });
  actions.current = { startGame, setWSMapMode };
  const status = gameState?.status || roomUpdate?.status;
  const isMap = gameMode === "WORLD_MAP";
  const mapReady = !!roomUpdate?.player_colors?.[username] &&
    (roomType === "SINGLE" || roomUpdate?.owner === username);
  const ready = isConnected && status === "waiting" &&
    (isMap ? mapReady : roomType === "SINGLE" && autoStartModes.has(gameMode));

  useEffect(() => {
    if (!ready) return;
    if (isMap) actions.current.setWSMapMode("FREE");
    const timer = setTimeout(() => actions.current.startGame(), 300);
    // A disconnect or leaving the route during the delay invalidates the
    // request; a subsequent valid waiting connection can auto-start again.
    return () => clearTimeout(timer);
  }, [ready, isMap, gameMode, roomType, username]);
};
