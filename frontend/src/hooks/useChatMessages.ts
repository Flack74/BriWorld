import { useMemo, useRef, useEffect } from 'react';
import AudioManager from '@/lib/audioManager';
import { ChatMessage, GameChatMessage, GameState, RoomUpdate } from '@/types/game';

interface UseChatMessagesProps {
  messages: ChatMessage[];
  username: string;
  gameState: GameState | null;
  roomUpdate: RoomUpdate | null;
  playerAvatars: Record<string, string>;
}

export const useChatMessages = ({
  messages,
  username,
  gameState,
  roomUpdate,
  playerAvatars,
}: UseChatMessagesProps) => {
  const notifiedMessages=useRef(new Set<string>());

  // Only notify for complete mentions, once per message, while keeping the
  // notification ledger bounded to the server/client chat history.
  useEffect(() => {
    if(!username)return;
    const currentIds=new Set(messages.map(msg=>msg.id));
    for(const id of notifiedMessages.current){if(!currentIds.has(id))notifiedMessages.current.delete(id);}
    const escaped=username.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
    const mention=new RegExp(`(?:^|\\s)@${escaped}(?=$|[\\s.,!?;:])`,"iu");
    let notify=false;
    for(const msg of messages){
      if(!notifiedMessages.current.has(msg.id)&&msg.sender!==username&&mention.test(msg.content)){
        notifiedMessages.current.add(msg.id);notify=true;
      }
    }
    if(notify)AudioManager.getInstance().playNotification();
  }, [messages, username]);

  // Transform messages for GameChat
  const chatMessages = useMemo<GameChatMessage[]>(() => {
    return messages.map(msg => ({
      id: msg.id,
      sender: msg.sender,
      text: msg.content,
      color: (msg.sender === username ? 'correct' : 'opponent') as 'correct' | 'opponent',
      timestamp: msg.timestamp,
      playerColor: gameState?.player_colors?.[msg.sender] || roomUpdate?.player_colors?.[msg.sender],
      avatarUrl: playerAvatars[msg.sender],
      reactions: msg.reactions,
    }));
  }, [messages, username, gameState, roomUpdate, playerAvatars]);

  return chatMessages;
};
