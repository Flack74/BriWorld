import {FriendInvitePicker} from "@/components/FriendInvitePicker";
import {GAME_MODES,modeMinimum,modeMaximum} from "@/constants/gameModes";
import { useState, useEffect, useMemo, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Users, Crown, Copy, Check, ChevronLeft } from "lucide-react";
import { LeaveRoomDialog } from "@/components/LeaveRoomDialog";
import { GameConfig } from "@/types/game";
import { useWebSocket } from "@/hooks/useWebSocket";
import { getOrCreateGuestUsername } from "@/lib/guestUsername";
import { api } from "@/lib/api";

const getStoredConfig = (): GameConfig | null => {
  const gameMode = sessionStorage.getItem("gameMode");
  const roomType = sessionStorage.getItem("roomType");
  const roomCode = sessionStorage.getItem("currentRoomCode") || undefined;
  const rounds = Number(sessionStorage.getItem("rounds") || 10);
  const timeout = Number(sessionStorage.getItem("timeout") || 15);
  const username =
    sessionStorage.getItem("username") ||
    localStorage.getItem("username") ||
    getOrCreateGuestUsername();

  if (!gameMode || !roomType || !username) {
    return null;
  }

  return {
    username,
    gameMode: gameMode as GameConfig["gameMode"],
    roomType: roomType as GameConfig["roomType"],
    roomCode,
    rounds,
    timeout,
  };
};

function WaitingRoomFrame({onBack,children}:{onBack:()=>void;children:ReactNode}) {
  return <div className="bw-app bw-waiting-shell">
    <header className="bw-waiting-nav bw-container" aria-label="Waiting room navigation">
      <button type="button" className="bw-secondary bw-waiting-back" onClick={onBack}>
        <ChevronLeft size={17} aria-hidden="true"/> Back
      </button>
    </header>
    <main className="bw-waiting-main" aria-label="Waiting room">
      {children}
    </main>
  </div>;
}

const WaitingRoom = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const config = useMemo(
    () => (location.state as GameConfig | null) || getStoredConfig(),
    [location.state],
  );

  const [copied, setCopied] = useState(false);
  const [roomCode, setRoomCode] = useState<string>("");
  const [mapInitialized, setMapInitialized] = useState(false);
  const [showLeaveDialog, setShowLeaveDialog] = useState(false);
  const [creationError,setCreationError]=useState(false);

  // Redirect if config missing (NEVER early return before hooks)
  useEffect(() => {
    if (!config) {
      sessionStorage.removeItem("currentRoomCode");
      sessionStorage.removeItem("gameMode");
      sessionStorage.removeItem("roomType");
      sessionStorage.removeItem("rounds");
      navigate("/lobby");
    }
  }, [config, navigate]);

  // Persist session config (for refresh recovery)
  useEffect(() => {
    if (!config) return;

    sessionStorage.setItem("username", config.username);
    sessionStorage.setItem("gameMode", config.gameMode);
    sessionStorage.setItem("roomType", config.roomType);
    sessionStorage.setItem("rounds", String(config.rounds ?? 10));
    sessionStorage.setItem("timeout", String(config.timeout ?? 15));
  }, [config]);

  // Generate / restore room code (STABLE + MULTIPLAYER SAFE)
  useEffect(() => {
    if (!config) return;

    // Joining existing room
    if (config.roomCode) {
      setRoomCode(config.roomCode);
      sessionStorage.setItem("currentRoomCode", config.roomCode);
      return;
    }

    // Private room → get code from backend
    if (config.roomType === "PRIVATE" || config.roomType === "PUBLIC") {
      const saved = sessionStorage.getItem("currentRoomCode");
      if (saved) {
        setRoomCode(saved);
        return;
      }

      // Ignore late responses after leaving the lobby.
      let cancelled=false;
      api.createRoom({
        game_mode: config.gameMode,
        room_type: config.roomType,
      })
        .then((data: { room_code: string }) => {
          if(cancelled)return;
          const newCode = data.room_code;
          if (!newCode) {
            throw new Error("Missing room code in create-room response");
          }

          sessionStorage.setItem("currentRoomCode", newCode);
          setRoomCode(newCode);
        })
        .catch((err) => {
          if(!cancelled)setCreationError(true);
        });
      return ()=>{cancelled=true;};
    }

    // No room needed for other types.
  }, [config, navigate]);

  // Stable websocket config (prevents reconnect loops)
  const wsConfig = useMemo(() => {
    if (!config || !roomCode) return null;

    return {
      roomCode,
      username: config.username,
      gameMode: config.gameMode,
      roomType: config.roomType,
      rounds: config.rounds,
      timeout: config.timeout,
      joinExisting:Boolean(config.roomCode),
    };
  }, [
    config?.gameMode,
    config?.roomType,
    config?.rounds,
    config?.timeout,
    config?.username,
    config?.roomCode,
    roomCode,
  ]);

  // MUST be called unconditionally (React Hooks rule)
  const {
    ws,
    isConnected,
 connectionError,
    gameState,
    roomUpdate,
    startGame,
    setMapMode,
  } = useWebSocket(wsConfig);

  // Navigate when game starts
  useEffect(() => {
    if (!config || !roomCode) return;

    if (gameState?.status === "in_progress" || gameState?.status === "completed") {
      navigate("/game", { state: { ...config, roomCode } });
    }
  }, [gameState?.status, config, roomCode, navigate]);

  // Auto initialize world map mode (owner only)
  useEffect(() => {
    if (
      config?.gameMode === "WORLD_MAP" &&
      roomUpdate &&
      !roomUpdate.map_mode &&
      roomUpdate.owner === config.username &&
      !mapInitialized
    ) {
      setMapMode("FREE");
      sessionStorage.setItem("mapMode", "FREE");
      setMapInitialized(true);
    }
  }, [config, roomUpdate, mapInitialized, setMapMode]);

  const handleCopyCode = () => {
    navigator.clipboard.writeText(roomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleStartGame = () => {
    startGame();
  };

  const handleLeaveRoom = () => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "leave_room" }));
      setTimeout(() => ws.close(), 100);
    }
    sessionStorage.removeItem("currentRoomCode");
    sessionStorage.removeItem("gameMode");
    sessionStorage.removeItem("roomType");
    sessionStorage.removeItem("rounds");
    sessionStorage.removeItem("timeout");
    sessionStorage.removeItem("mapMode");
    navigate("/lobby");
  };

  if (!config) return null;

  // The Back control remains at the top even while room creation or the
  // socket is pending; the actual room card can center independently.
  const frame = (content:ReactNode) => (
    <WaitingRoomFrame onBack={()=>setShowLeaveDialog(true)}>
      {content}
      <LeaveRoomDialog open={showLeaveDialog} onConfirm={handleLeaveRoom} onCancel={()=>setShowLeaveDialog(false)}/>
    </WaitingRoomFrame>
  );
  if (creationError || connectionError) {
    return frame(<section className="bw-waiting-card bw-panel space-y-4">
      <h1 className="text-xl font-semibold">{creationError?"Could not create room":"Could not join room"}</h1>
      <p className="text-muted-foreground">{creationError?"Try again from the lobby.":connectionError}</p>
      <Button onClick={handleLeaveRoom}>Return to lobby</Button>
    </section>);
  }
  if (!roomCode || !isConnected || !roomUpdate) {
    return frame(<div className="bw-waiting-card bw-panel text-center" role="status">
      <p className="text-muted-foreground">{!roomCode?"Preparing room…":!isConnected?"Connecting to room…":"Syncing room state…"}</p>
    </div>);
  }

  const displayPlayers = roomUpdate.players;
  const displayOwner = roomUpdate.owner;
  const displayIsOwner = displayOwner === config.username;
  const actualGameMode = roomUpdate.game_mode || config.gameMode;
  const minimum=roomUpdate.min_players??modeMinimum(actualGameMode), maximum=roomUpdate.max_players??modeMaximum(actualGameMode);
  const modeTitle=Object.values(GAME_MODES).find(m=>m.id===actualGameMode)?.title||actualGameMode;
  const playerBanners = roomUpdate.player_banners || {};
  const playerAvatars = roomUpdate.player_avatars || {};

  return frame(
      <section className="bw-waiting-card bw-panel" aria-labelledby="waiting-room-title">
        <div className="text-left mb-6">
          <div className="flex gap-2 items-center text-muted-foreground text-xs font-semibold uppercase tracking-wider mb-2"><Users className="h-4 w-4 text-primary"/> {config.roomType==="PRIVATE"?"Private lobby":"Public lobby"}</div>
          <h1 id="waiting-room-title" className="bw-waiting-title">{modeTitle}</h1>
          <p className="text-muted-foreground">
            {config.roomType==="PRIVATE"?"Invite your friends, then start when everyone joins.":"Wait for other players to join, then start the game."}
          </p>
        </div>

        {config.roomType === "PRIVATE" && (
          <div className="mb-4 p-3 bg-muted/30 rounded-xl flex justify-between items-center border border-border">
            <div><p className="text-xs text-muted-foreground mb-1">Room code (optional)</p><span className="font-mono font-semibold text-lg tracking-wider">{roomCode}</span></div>
            <Button variant="outline" size="icon" className="h-11 w-11" aria-label="Copy room code" onClick={handleCopyCode}>
              {copied ? <Check /> : <Copy />}
            </Button>
          </div>
        )}

        {config.roomType==="PRIVATE" && displayIsOwner && localStorage.getItem("token") && <div className="mb-5"><FriendInvitePicker roomCode={roomCode}/></div>}
        <div className="mb-6">
          <h2 className="font-semibold mb-3">
            Players ({displayPlayers.length}/{maximum})
          </h2>
          {displayPlayers.map((player: string) => (
            <div
              key={player}
              className="bw-waiting-player mb-3 overflow-hidden"
            >
              <div
                className={"bw-waiting-player-row flex items-center gap-3 p-3"+(playerBanners[player]?" has-banner":"")}
                style={{
                  backgroundImage: playerBanners[player]
                    ? `linear-gradient(rgba(8,12,18,0.45), rgba(8,12,18,0.72)), url(${playerBanners[player]})`
                    : undefined,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                }}
              >
                {playerAvatars[player] ? (
                  <img
                    src={playerAvatars[player]}
                    alt={player}
                    className="bw-waiting-avatar h-11 w-11 rounded-full object-cover"
                  />
                ) : (
                  <div className="bw-waiting-avatar bw-waiting-avatar-fallback flex h-11 w-11 items-center justify-center rounded-full text-sm font-bold">
                    {player.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">
                    {player}
                  </div>
                  <div className="bw-waiting-player-status text-xs">
                    {player === displayOwner ? "Room owner" : "Ready in lobby"}
                  </div>
                </div>
                {player === displayOwner && (
                  <Crown className="bw-waiting-crown h-4 w-4 shrink-0" />
                )}
              </div>
            </div>
          ))}
        </div>

        {displayIsOwner ? (
          <Button className="w-full h-12 rounded-[5px]" disabled={displayPlayers.length<minimum} onClick={handleStartGame}>
            {displayPlayers.length<minimum?minimum===2?"Waiting for another player":`Waiting for ${minimum-displayPlayers.length} more player(s)`:"Start game"}
          </Button>
        ) : (
          <div className="text-center text-muted-foreground">
            Waiting for {displayOwner} to start the game...
          </div>
        )}
      </section>
  );
};

export default WaitingRoom;
