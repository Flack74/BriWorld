import { api } from './api';
import type { GameMode } from '@/types/game';

export interface FriendPlayer { id: string; username: string }
export interface FriendInvite {
  id: string;
  sender: FriendPlayer;
  mode: GameMode;
  expires_at: string;
}
export interface FriendList {
  friends: FriendPlayer[];
  incoming: FriendPlayer[];
  outgoing: FriendPlayer[];
  blocked: FriendPlayer[];
  invites: FriendInvite[];
}
export interface FriendLookup {
  user: FriendPlayer;
  relationship: 'none' | 'friend' | 'incoming' | 'outgoing';
}
export type FriendAction = 'accept' | 'decline' | 'cancel' | 'remove' | 'block' | 'unblock';
export interface AcceptedInvite {
  success: true;
  room_code: string;
  mode: GameMode;
  username: string;
}
type Success = { success: true };

const post = <T,>(path: string, body?: object) => api.request<T>(path, {
  method: 'POST',
  ...(body && { body: JSON.stringify(body) }),
});

export const friendsApi = {
  list: (signal?: AbortSignal) => api.request<FriendList>('/friends', { signal }),
  lookup: (username: string) => api.request<FriendLookup>(`/friends/lookup?username=${encodeURIComponent(username)}`),
  request: (targetId: string) => post<Success>('/friends/request', { target_id: targetId }),
  act: (peerId: string, action: FriendAction) => post<Success>(`/friends/${encodeURIComponent(peerId)}/${action}`),
  invite: (friendId: string, roomCode: string) => post<Success>('/friends/invites', { friend_id: friendId, room_code: roomCode }),
  acceptInvite: (inviteId: string) => post<AcceptedInvite>(`/friends/invites/${encodeURIComponent(inviteId)}/accept`),
  declineInvite: (inviteId: string) => post<Success>(`/friends/invites/${encodeURIComponent(inviteId)}/decline`),
};

export function friendModeName(mode: GameMode): string {
  const names: Record<GameMode,string> = {
    FLAG: 'Flag Quiz', WORLD_MAP: 'World Map', SILHOUETTE: 'Silhouette', BORDER_LOGIC: 'Border Logic',
    ATLAS_DISPATCH: 'Atlas Dispatch', SIGNAL_GARDEN: 'Signal Garden', PASSPORT_MARKET: 'Passport Market',
    CASEBOOK: 'Casebook', SPLIT_DECISION: 'Split Decision', DAILY_CIRCUIT: 'Daily Circuit',SKETCH_RELAY:'Sketch Relay',ROOM_SERVICE:'Room Service',SNAPSHOT_SWITCH:'Snapshot Switch',COURT_OF_NONSENSE:'Court of Nonsense',MIDNIGHT_MUSEUM:'Midnight Museum',GHOSTLIGHT_HOTEL:'Ghostlight Hotel',CRITTER_COUTURE:'Critter Couture',TUMBLEWOOD:'Tumblewood',CLOUDHOP_CREW:'Cloudhop Crew',
  };
  return names[mode] || 'Private match';
}
