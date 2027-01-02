import {API_BASE} from "@/lib/apiBase";
import type {PartyAction} from "@/modes/party/types";
import {toast} from "sonner";
import {projectPartyFrame,partyActionEpoch,renderedActionEpoch,type PartyFrame} from "@/lib/partyFrame";
import {chatBytes,CHAT_MAX_BYTES,nextChatBudget,type ChatBudget} from "@/lib/chatBudget";
import { useState, useEffect, useRef, useMemo } from "react";
import {
  WebSocketMessage,
  GameState,
  GameStateSnapshot,
  RoomUpdate,
  ChatMessage,
  GameConfig,
} from "@/types/game";
import type { WebSocketOutgoingMessage } from "@/types/ws";

function buildWebSocketUrl(params: {
  roomCode: string;
  username: string;
  sessionId: string;
  gameMode: GameConfig["gameMode"];
  roomType: "SINGLE" | "PRIVATE" | "PUBLIC";
  rounds: number;
  timeout: number;
  token: string;
 ticket?:string;
 guestToken?: string;
 joinExisting?: boolean;
 watchOnly?: boolean;
}): string {
  const explicitWsUrl = import.meta.env.VITE_WS_URL;
  const apiBase = API_BASE;

  let baseUrl: URL;

  if (explicitWsUrl) {
    baseUrl = new URL(explicitWsUrl, window.location.origin);
  } else if (apiBase) {
    const apiUrl = new URL(apiBase, window.location.origin);
    apiUrl.protocol = apiUrl.protocol === "https:" ? "wss:" : "ws:";
    apiUrl.pathname = "/ws";
    apiUrl.search = "";
    baseUrl = apiUrl;
  } else {
    const fallback = new URL(window.location.origin);
    fallback.protocol = fallback.protocol === "https:" ? "wss:" : "ws:";
    fallback.pathname = "/ws";
    baseUrl = fallback;
  }

  baseUrl.searchParams.set("room", params.roomCode);
  baseUrl.searchParams.set("username", params.username);
  baseUrl.searchParams.set("session", params.sessionId);
  baseUrl.searchParams.set("mode", params.gameMode);
  baseUrl.searchParams.set("type", params.roomType);
  baseUrl.searchParams.set("rounds", String(params.rounds));
  baseUrl.searchParams.set("timeout", String(params.timeout));
  if(params.ticket)baseUrl.searchParams.set("ticket",params.ticket);
  else {
   if(params.token) baseUrl.searchParams.set("token",params.token);
   if(params.guestToken) baseUrl.searchParams.set("guest_token",params.guestToken);
  }
 if(params.joinExisting)baseUrl.searchParams.set("join_existing","true");
 if(params.watchOnly)baseUrl.searchParams.set("watch","true");

  return baseUrl.toString();
}

// Guest identities are signed by the backend, scoped to a display name and
// kept across waiting/game routes and network reconnects (not account JWTs).
const guestSessions=new Map<string,Promise<string>>();
async function getGuestToken(username:string):Promise<string>{
 const key="briworld-guest-session:"+username;
 try {const saved=JSON.parse(sessionStorage.getItem(key)||"null");if(saved&&saved.expires>Date.now()+60_000)return saved.token;} catch { /* ignore invalid local cache */ }
 if(guestSessions.has(key))return guestSessions.get(key)!;
 const task=(async()=>{
 const apiBase=API_BASE;
 const response=await fetch(apiBase+"/ws/guest-session",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username})});
 if(response.status===404)return ""; // old backend during deployment only; new backend still rejects missing credentials
 if(!response.ok){const body=await response.json().catch(()=>({}));throw new Error(body.error||"Unable to create guest session");}
 const result=await response.json();
 if(typeof result.token!=="string"||!Number.isFinite(result.expires_in))throw new Error("Invalid guest session");
 sessionStorage.setItem(key,JSON.stringify({token:result.token,expires:Date.now()+result.expires_in*1000}));
 return result.token as string;
 })();
 guestSessions.set(key,task);
 try{return await task}finally{guestSessions.delete(key)}
}

// Use a single-use room-bound ticket instead of putting reusable account
// or guest JWTs in the browser's WebSocket URL. Only older backends during
// a rolling deployment lack this endpoint and require the legacy handshake.
async function getSocketTicket(scope:{room:string;username:string;session:string;mode:string;room_type:string;join_existing:boolean;watch:boolean},token:string,guestToken?:string):Promise<string|undefined>{
 const headers:Record<string,string>={"Content-Type":"application/json"};
 if(token)headers.Authorization="Bearer "+token;
 const response=await fetch(API_BASE+"/ws/ticket",{method:"POST",headers,body:JSON.stringify({...scope,...(!token?{guest_token:guestToken}:{})}),cache:"no-store"});
 if(response.status===404)return undefined;
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.error||"Could not create game connection");
 if(typeof data.ticket!=="string"||data.ticket.length!==43)throw new Error("Invalid game connection ticket");
 return data.ticket;
}

interface UseWebSocketProps {
  roomCode: string;
  username: string;
  gameMode: GameConfig["gameMode"];
  roomType: "SINGLE" | "PRIVATE" | "PUBLIC";
  rounds?: number;
  timeout?: number;
  joinExisting?: boolean;
  watchOnly?: boolean;
}

interface WebSocketHookReturn {
  ws: WebSocket | null;
  isConnected: boolean;
 connectionError:string|null;
  gameState: GameState | null;
  roomUpdate: RoomUpdate | null;
  messages: ChatMessage[];
  sendMessage: (message: WebSocketOutgoingMessage) => void;
  sendAnswer: (answer: string, responseTime: number) => void;
  sendPartyAction:(action:PartyAction)=>void;
  sendChatMessage: (message: string) => boolean;
  startGame: () => void;
  selectColor: (color: string) => void;
  setMapMode: (mode: "FREE") => void;
  sendPaintCountry: (countryCode: string) => void;
}

export const useWebSocket = (
  props: UseWebSocketProps | null
): WebSocketHookReturn => {
  const [ws, setWs] = useState<WebSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
 const [connectionError,setConnectionError]=useState<string|null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
 const [partyFrame,setPartyFrame]=useState<PartyFrame|null>(null);
 const partyVersion=useRef({round:0,version:0});
 const renderedState=useMemo(()=>projectPartyFrame(gameState,partyFrame),[gameState,partyFrame]);
  const [roomUpdate, setRoomUpdate] = useState<RoomUpdate | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const admittedSocketRef=useRef<WebSocket|null>(null);
  const chatBudgetRef=useRef<ChatBudget>({tokens:6,last:Date.now()});
 const roundId=useRef(0);
 const snapshotVersion=useRef(0);

  const applySnapshot = (snapshot: GameStateSnapshot) => {
    if(snapshot.round_id!==undefined && snapshot.round_id<roundId.current)return;
    if(snapshot.snapshot_version!==undefined && snapshot.snapshot_version<snapshotVersion.current)return;
    if(snapshot.round_id!==undefined)roundId.current=snapshot.round_id;
    if(snapshot.snapshot_version!==undefined)snapshotVersion.current=snapshot.snapshot_version;
 setGameState(snapshot as GameState);
    setRoomUpdate({
      players: snapshot.players || Object.keys(snapshot.scores || {}),
      current_count:
        snapshot.current_count ??
        snapshot.players?.length ??
        Object.keys(snapshot.scores || {}).length,
      min_players: snapshot.min_players,
      max_players: snapshot.max_players,
      status: snapshot.status,
      current_round: snapshot.current_round,
      owner: snapshot.owner,
      game_mode: snapshot.game_mode,
      room_type: snapshot.room_type,
      scores: snapshot.scores,
      map_mode: snapshot.map_mode,
      player_colors: snapshot.player_colors,
      player_avatars: snapshot.player_avatars,
      player_banners: snapshot.player_banners,
      team_battle: snapshot.team_battle,
    });
  };

  const roomCode = props?.roomCode;
  const username = props?.username;
  const gameMode = props?.gameMode;
  const roomType = props?.roomType;
  const rounds = props?.rounds ?? 10;
  const timeout = props?.timeout ?? 15;
  const joinExisting=Boolean(props?.joinExisting);
  const watchOnly=Boolean(props?.watchOnly);

  useEffect(() => {
    if (!roomCode || !username || !gameMode || !roomType) return;

    let sessionId = sessionStorage.getItem("sessionId");
    if (!sessionId) {
      sessionId = generateSessionId();
      sessionStorage.setItem("sessionId", sessionId);
    }

    let websocket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let joinTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectAttempts = 0;
    let everAdmitted=false;
    let cancelled = false;

    roundId.current=0;snapshotVersion.current=0;partyVersion.current={round:0,version:0};setPartyFrame(null);setConnectionError(null);
 setGameState(null);setRoomUpdate(null);setMessages([]);admittedSocketRef.current=null;chatBudgetRef.current={tokens:6,last:Date.now()};
 const connect = async () => {
      if (cancelled) return;

      const token=localStorage.getItem("token")||"";
      let guestToken:string|undefined,ticket:string|undefined;
      try{
        if(!token)guestToken=await getGuestToken(username);
        if(cancelled)return;
        ticket=await getSocketTicket({room:roomCode,username,session:sessionId,mode:gameMode,room_type:roomType,join_existing:joinExisting||everAdmitted,watch:watchOnly},token,guestToken);
      }catch(err){
        if(cancelled)return;
        setConnectionError(err instanceof Error?err.message:"Could not connect guest session");
        reconnectAttempts++;if(reconnectAttempts<4)reconnectTimer=setTimeout(connect,Math.min(1000*reconnectAttempts,5000));return;
      }
      if(cancelled)return;
      const wsUrl=buildWebSocketUrl({roomCode,username,sessionId,gameMode,roomType,rounds,timeout,token,guestToken,ticket,joinExisting:joinExisting||everAdmitted,watchOnly});
      const socket = new WebSocket(wsUrl);
      websocket = socket;
      wsRef.current = socket;

      socket.onopen = () => {
        if(cancelled||wsRef.current!==socket)return;
        roundId.current=0; snapshotVersion.current=0; partyVersion.current={round:0,version:0};
 setConnectionError(null);
        admittedSocketRef.current=null;setIsConnected(false);
        setWs(socket);
        joinTimer=setTimeout(()=>{if(!cancelled&&wsRef.current===socket)socket.close()},15000);
      };

      socket.onmessage = (event) => {
        if(cancelled||wsRef.current!==socket)return;
        try {
          const message: WebSocketMessage = JSON.parse(event.data);

          switch (message.type) {
          case "party_state": {
            const p=message.payload;
            if(p.round_id<roundId.current||p.round_id<partyVersion.current.round||(p.round_id===partyVersion.current.round&&p.version<partyVersion.current.version))break;
            roundId.current=p.round_id;partyVersion.current={round:p.round_id,version:p.version};
            setPartyFrame({roundId:p.round_id,state:p.state});
            setGameState(prev=>prev?{...prev,round_id:p.round_id,current_round:p.state.round,total_rounds:p.state.total,time_remaining:p.time_remaining,scores:p.state.scores}:prev);
            break;
          }
          case "party_error": toast.error(message.payload.message);break;
          case "chat_error":toast.error(message.payload.message,{id:"chat-rate-limit"});break;
          // 🔥 CRITICAL: Handle authoritative snapshot (fixes desync & blank UI)
          case "state_snapshot": {
            applySnapshot(message.payload as GameStateSnapshot);
            break;
          }

          // 🖼️ Wait for images before starting timer (fixes flag/silhouette delay)
          case "round_started": {
            applySnapshot(message.payload as GameStateSnapshot);
            break;
          }

          case "game_restarted":
          case "game_started":
            if((message.payload.round_id??0)<roundId.current || (message.payload.snapshot_version??snapshotVersion.current)<snapshotVersion.current)break;
            setPartyFrame(null);
            applySnapshot(message.payload as GameStateSnapshot);
            break;

          case "start_game_error":
            alert(message.payload.error || "Cannot start game");
            break;

          // Handle initial connection confirmation
          case "connected":
            break;

          // New servers emit a complete, versioned room update. Legacy
          // servers still send partial metadata during rolling deployment;
          // update only their lobby metadata, not authoritative game state.
          case "room_update": {
            const updatePayload = message.payload as RoomUpdate & Partial<GameStateSnapshot>;
            if (updatePayload.snapshot_version !== undefined) {
              applySnapshot(updatePayload as GameStateSnapshot);
            } else {
              setRoomUpdate(updatePayload);
              setGameState(prev => prev ? {
                ...prev,
                player_colors: updatePayload.player_colors ?? prev.player_colors,
                player_banners: updatePayload.player_banners ?? prev.player_banners,
              } : prev);
            }
            break;
          }

          // Handle room_joined — flat payload with full room state
          case "room_joined": {
            if(joinTimer)clearTimeout(joinTimer);
            reconnectAttempts=0;
            everAdmitted=true;
            admittedSocketRef.current=socket;setIsConnected(true);
            setPartyFrame(null);
            applySnapshot(message.payload as GameStateSnapshot);
            break;
          }

          case "timer_update":
 if(message.payload.round_id!==undefined&&message.payload.round_id!==roundId.current) break;
            setGameState((prev) =>
              prev
                ? {
                  ...prev,
                  time_remaining: Math.min(prev.time_remaining, message.payload.time_remaining),
                  deadline: message.payload.deadline ?? prev.deadline,
                }
                : prev,
            );
            break;

          case "answer_submitted":
            if(message.payload.round_id!==undefined && message.payload.round_id!==roundId.current)break;
            if(message.payload.player===username){
              const correct=message.payload.is_correct;
              setGameState(prev=>prev?{...prev,submitted:{...prev.submitted,[username]:true},answered:{...prev.answered,[username]:correct}}:prev);
            }
            break;
          case "score_update":
 if(snapshotVersion.current>0)break; // the following authoritative snapshot owns scores
 if(message.payload.round_id!==undefined&&message.payload.round_id!==roundId.current) break;
            setGameState((prev) =>
              prev ? { ...prev, scores: message.payload.scores } : prev,
            );
            break;

          case "country_painted":
 if(snapshotVersion.current>0)break; // snapshots own both the map and scores
            setGameState((prev) =>
              prev ? {
                ...prev,
                painted_countries: message.payload.painted_countries,
                player_colors: message.payload.player_colors,
                scores: message.payload.scores,
              } : prev,
            );
            break;

          case "game_completed": {
            const finalState = message.payload as GameState;

            applySnapshot(finalState as GameStateSnapshot);
            break;
          }

          case "chat_message": {
            const timestamp = message.payload.timestamp
              ? new Date(message.payload.timestamp).getTime()
              : Date.now();

            const chatMsg: ChatMessage = {
              id: message.payload.id || `${message.payload.player_name}-${timestamp}`,
              sender: message.payload.player_name,
              content: message.payload.message,
              timestamp: new Date(timestamp),
              isSystem: false,
            };

            setMessages((prev) => [...prev.slice(-199), chatMsg]);
            break;
          }

          case "message_reaction": {
            const reactionPayload = message.payload as {
              message_id: string;
              reactions: Record<string, string[]>;
              username: string;
            };

            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === reactionPayload.message_id
                  ? { ...msg, reactions: reactionPayload.reactions }
                  : msg,
              ),
            );
            break;
          }

          case "room_expired":
          case "room_closed":
            cancelled=true;setConnectionError(message.payload.message||"This room is no longer available.");socket.close();break;
          case "paint_rejected":
          case "color_rejected":
          case "promotion_rejected":
            toast.error(message.payload.error||"That action was rejected.");break;
          case "session_invalid":
          case "room_full":
          case "room_type_mismatch":
          case "game_mode_mismatch":
          case "unsupported_game_mode":
            cancelled=true;setConnectionError(message.payload.message||"Connection rejected");
            window.dispatchEvent(new CustomEvent("session_collision",{detail:message.payload}));
            websocket.close();
            break;
          case "session_collision":
            cancelled=true;setConnectionError(message.payload.message||"Display name already in this room");
            window.dispatchEvent(
              new CustomEvent("session_collision", {
                detail: message.payload,
              }),
            );
            break;

          case "redirect_spectator":
            window.dispatchEvent(
              new CustomEvent("redirect_spectator", {
                detail: message.payload,
              }),
            );
            break;

          default:
            break;
          }
        } catch (error) {
          // Ignore parsing errors
        }
      };

      socket.onclose = (event) => {
        if(wsRef.current!==socket)return;
        if(joinTimer)clearTimeout(joinTimer);
        wsRef.current=null;admittedSocketRef.current=null;
        setIsConnected(false);
        setWs((current) => (current === socket ? null : current));

        if (cancelled) {
          return;
        }
        // A second device/tab using the same identity intentionally replaces
        // this session. Never start an endless two-tab reconnect war.
        if(event.code===4001){cancelled=true;setConnectionError("This game session is open on another tab or device.");return;}

        reconnectAttempts += 1;
        if(reconnectAttempts>=6){setConnectionError("Could not reconnect to the game server. Return to the lobby to try again.");return;}
        const delay = Math.min(1000 * reconnectAttempts, 5000);
        reconnectTimer = setTimeout(connect, delay);
      };

      socket.onerror = () => {
        if(wsRef.current===socket)setIsConnected(false);
      };
    };

    connect();

    return () => {
      cancelled = true;
      if(admittedSocketRef.current===websocket)admittedSocketRef.current=null;
      if(joinTimer)clearTimeout(joinTimer);
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }
      if (
        websocket &&
        (websocket.readyState === WebSocket.OPEN ||
          websocket.readyState === WebSocket.CONNECTING)
      ) {
        websocket.close();
      }
    };
  }, [roomCode, username, gameMode, roomType, rounds, timeout,joinExisting,watchOnly]);

  const sendMessage = (message: WebSocketOutgoingMessage) => {
    if (isConnected && wsRef.current?.readyState === WebSocket.OPEN && admittedSocketRef.current===wsRef.current) {
      wsRef.current.send(JSON.stringify(message));return true;
    }
    return false;
  };

  const sendAnswer = (answer: string, responseTime: number) => {
    const epoch=renderedActionEpoch(renderedState,roundId.current);
    if(!epoch)return;
    sendMessage({
      type: "submit_answer",
      payload: { answer, response_time_ms: responseTime,round_id:epoch },
    });
  };

  // Bind to the epoch represented by this render. A queued click from an
 // old phase may otherwise be tagged with a newer socket epoch and be accepted.
 const sendPartyAction=(action:PartyAction)=>{
   const epoch=partyActionEpoch(renderedState,partyFrame);
   if(!epoch||epoch!==roundId.current)return;
   sendMessage({type:"party_action",payload:{round_id:epoch,action}});
 };

  const sendChatMessage = (message:string):boolean=>{
    if(!message.trim()||chatBytes(message)>CHAT_MAX_BYTES)return false;
    const next=nextChatBudget(chatBudgetRef.current,Date.now());
    if(!next.allowed){chatBudgetRef.current=next.budget;return false}
    if(!sendMessage({type:"chat_message",payload:{message}}))return false;
    chatBudgetRef.current=next.budget;return true;
  };

  const startGame = () => {
    sendMessage({ type: "start_game" });
  };

  const selectColor = (color: string) => {
    sendMessage({
      type: "set_color",
      payload: { color },
    });
  };

  const setMapMode = (mode: "FREE") => {
    sendMessage({
      type: "set_map_mode",
      payload: { mode },
    });
  };

  const sendPaintCountry = (countryCode: string) => {
    const epoch=renderedActionEpoch(renderedState,roundId.current);
    if(!epoch)return;
    sendMessage({
      type: "paint_country",
      payload: { country_code: countryCode, round_id:epoch },
    });
  };

  return {
    ws,
    isConnected,
 connectionError,
    gameState:renderedState,
    roomUpdate,
    messages,
    sendMessage,
    sendAnswer,
    sendPartyAction,
    sendChatMessage,
    startGame,
    selectColor,
    setMapMode,
    sendPaintCountry,
  };
};

function generateSessionId(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return Array.from(array, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}
