import type {PartySnapshot} from "@/modes/party/types";
/* -------------------------------------------------------------------------- */
/*                                CORE ENUMS                                  */
/* -------------------------------------------------------------------------- */

export type GameStatus = "waiting" | "in_progress" | "completed";

export type GameMode = "FLAG" | "WORLD_MAP" | "SILHOUETTE" | "BORDER_LOGIC" | "ATLAS_DISPATCH" | "SIGNAL_GARDEN" | "PASSPORT_MARKET" | "CASEBOOK" | "SPLIT_DECISION" | "DAILY_CIRCUIT" | "SKETCH_RELAY" | "ROOM_SERVICE" | "SNAPSHOT_SWITCH" | "COURT_OF_NONSENSE" | "MIDNIGHT_MUSEUM" | "GHOSTLIGHT_HOTEL" | "CRITTER_COUTURE" | "TUMBLEWOOD" | "CLOUDHOP_CREW";

export type RoomType = "SINGLE" | "PRIVATE" | "PUBLIC";

export type MapPlayMode = "FREE";

/* -------------------------------------------------------------------------- */
/*                              TEAM BATTLE TYPES                             */
/* -------------------------------------------------------------------------- */

export interface TeamVote {
  /** Raw answer text submitted by player */
  answer?: string;
  /** ISO country code if backend normalizes answers */
  country_code?: string;
  /** Unix timestamp (ms) for ordering / anti-spam */
  timestamp?: number;
}

export interface TeamBattleState {
  red_team: string[];
  blue_team: string[];
  red_score: number;
  blue_score: number;
  votes: Record<string, TeamVote>; // player -> vote (STRICT, no any)
  voting_ended: boolean;
  red_answer?: string;
  blue_answer?: string;
}

/* -------------------------------------------------------------------------- */
/*                                GAME STATE                                  */
/* -------------------------------------------------------------------------- */

export interface GameState {
  party?:PartySnapshot;
  round_id?: number;
  snapshot_version?: number;
  round_active?:boolean;
  status: GameStatus;
  current_round: number;
  total_rounds: number;
  completed_rounds?: number;
  correct_rounds?: Record<string, number>;
  question?: Question;
  scores: Record<string, number>;
  time_remaining: number;

  game_mode: GameMode;
  room_type: RoomType;

  // Map modes
  map_play_mode?: MapPlayMode;
  current_country?: string;
  painted_countries?: Record<string, string>;
  player_colors?: Record<string, string>;
  player_avatars?: Record<string, string>;
  player_banners?: Record<string, string>;

  // Timers / sync (reconnect + WS sync)
  deadline?: number; // unix timestamp from backend (authoritative)

  // Gameplay systems
  combo_multiplier?: Record<string, number>;
  penalties?: Record<string, number>;
  answered?: Record<string, boolean>;
  submitted?: Record<string, boolean>;
  eliminated_players?: Record<string, boolean>;
  active_players?: number;
  hints_revealed?: number;

  // Modes
  team_battle?: TeamBattleState;

  audio?: {
    anthem_url: string;
    played: Record<string, boolean>;
  };

  emoji?: {
    emoji_sequence: string;
    valid_answers: string[];
  };
}

/* -------------------------------------------------------------------------- */
/*                                 QUESTION                                   */
/* -------------------------------------------------------------------------- */

export interface Question {
  type: string;
  flag_code?: string;
  flag_url?: string;
  country_name: string;
  country_code?: string;
  time_limit: number;

  // Mode-specific fields
  emoji?: string;
  silhouette?: string; // IMPORTANT for silhouette bug you mentioned
  capital?: string;
  neighbors?: string[];
  options?: string[];

  hints?: {
    region?: string;
    neighbors?: number;
    first_letter?: string;
  };
}

/* -------------------------------------------------------------------------- */
/*                               COUNTRY DATA                                 */
/* -------------------------------------------------------------------------- */

export interface CountryFacts {
  code: string;
  name: string;
  capital: string;
  population: string;
  region: string;
  flag: string;
}

/* -------------------------------------------------------------------------- */
/*                                 PLAYER                                     */
/* -------------------------------------------------------------------------- */

export interface Player {
  id: string;
  name: string;
  score: number;
  color?: string;
}

/* -------------------------------------------------------------------------- */
/*                                 CHAT                                       */
/* -------------------------------------------------------------------------- */

export interface ChatMessage {
  id: string;
  sender: string;
  content: string;
  timestamp: Date;
  isSystem?: boolean;
  reactions?: Record<string, string[]>;
}

export interface LeaderboardPlayer {
  id: string;
  name: string;
  score: number;
  isYou: boolean;
  isLeader: boolean;
  isHost?: boolean;
  color: "correct" | "opponent";
  avatar: string;
  avatarUrl?: string;
  bannerUrl?: string;
  playerColor?: string;
}

export interface GameChatMessage {
  id: string;
  sender: string;
  text: string;
  color: "correct" | "opponent";
  timestamp?: Date;
  playerColor?: string;
  avatarUrl?: string;
  reactions?: Record<string, string[]>;
}

/* -------------------------------------------------------------------------- */
/*                              ROOM UPDATE (WS)                              */
/* -------------------------------------------------------------------------- */

export interface RoomUpdate {
  players: string[];
  current_count: number;
  min_players?:number;
  max_players?:number;
  status: GameStatus;
  current_round: number;

  owner?: string;
  game_mode?: GameMode;
  map_mode?: string;
  room_type?: RoomType;
  scores?: Record<string, number>;

  player_colors?: Record<string, string>;
  player_avatars?: Record<string, string>;
  player_banners?: Record<string, string>;

  team_battle?: TeamBattleState;
}

/* -------------------------------------------------------------------------- */
/*                           WEBSOCKET PAYLOAD TYPES                          */
/* -------------------------------------------------------------------------- */

export type RoomUpdatePayload = RoomUpdate;

export type StateSnapshotPayload = GameState;

export interface AnswerSubmittedPayload {
  round_id?:number;
  player: string;
  is_correct: boolean;
  country_name?: string;
  country_code?: string;
  color?: string;
}

export interface PlayerEventPayload {
  player: string;
}

export interface PlayerDisconnectedPayload {
  player: string;
  grace_period_sec: number;
}

export interface ErrorPayload {
  message: string;
}

export interface GameStateSnapshot extends GameState {
  owner?: string;
  players?: string[];
  current_count?: number;
  min_players?:number;
  max_players?:number;
  map_mode?: string;
  player_avatars?: Record<string, string>;
  player_banners?: Record<string, string>;
}

/* -------------------------------------------------------------------------- */
/*                       PRODUCTION-GRADE WS MESSAGE CONTRACT                 */
/* -------------------------------------------------------------------------- */

export type WebSocketMessage =
 | { type:"start_game_error";payload:{error:string} }
 | { type:"paint_rejected"|"color_rejected"|"promotion_rejected";payload:{error?:string} }
 | { type:"room_expired"|"room_closed";payload:{message?:string} }
 | { type:"connected";payload?:unknown }
 | { type:"timer_update";payload:{round_id?:number;time_remaining:number;deadline?:number} }
 | { type:"country_painted";payload:{painted_countries:Record<string,string>;player_colors:Record<string,string>;scores:Record<string,number>} }
 | { type:"game_completed";payload:GameState }
 | { type:"chat_message";payload:{id?:string;player_name:string;message:string;timestamp?:number|string} }
 | { type:"message_reaction";payload:{message_id:string;reactions:Record<string,string[]>;username:string} }
 | { type:"session_invalid"|"room_full"|"room_type_mismatch"|"game_mode_mismatch"|"unsupported_game_mode"|"session_collision"|"redirect_spectator";payload:{message?:string;[key:string]:unknown} }

  | {type:"party_state";payload:{round_id:number;version:number;time_remaining:number;state:PartySnapshot}}
  | {type:"party_error"|"chat_error";payload:{message:string}}
  | { type: "room_joined"; payload: StateSnapshotPayload }
  | { type: "room_update"; payload: RoomUpdatePayload }
  | { type: "state_snapshot"; payload: StateSnapshotPayload }
  | { type: "game_started"; payload: StateSnapshotPayload }
  | { type: "game_restarted"; payload: StateSnapshotPayload }
  | { type: "answer_submitted"; payload: AnswerSubmittedPayload }
  | { type: "score_update"; payload: { scores: Record<string, number>;round_id?:number } }
  | { type: "player_joined"; payload: PlayerEventPayload }
  | { type: "player_reconnected"; payload: PlayerEventPayload }
  | { type: "player_disconnected"; payload: PlayerDisconnectedPayload }
  | { type: "player_removed_inactive"; payload: PlayerEventPayload }
  | { type: "round_started"; payload: StateSnapshotPayload }
  | { type: "round_ended"; payload: StateSnapshotPayload }
  | { type: "game_over"; payload: StateSnapshotPayload }
  | { type: "error"; payload: ErrorPayload };

/* -------------------------------------------------------------------------- */
/*                             LEGACY SAFE FALLBACK                           */       
/* -------------------------------------------------------------------------- */

export interface UnknownWebSocketMessage {
  type: string;
  payload?: unknown; // NEVER use `any` in production
}


/* -------------------------------------------------------------------------- */
/*                              ANSWER EVENT                                  */
/* -------------------------------------------------------------------------- */

export interface AnswerSubmitted {
  player: string;
  is_correct: boolean;
  country_name?: string;
  country_code?: string;
  color?: string;
}

/* -------------------------------------------------------------------------- */
/*                              GAME CONFIG                                   */
/* -------------------------------------------------------------------------- */

export interface GameConfig {
  username: string;
  gameMode: GameMode;
  rounds: number;
  roomType: RoomType;
  roomCode?: string;
  watchOnly?: boolean;
  timeout?: number;
}
