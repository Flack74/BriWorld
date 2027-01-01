import { useState, useRef, useEffect, lazy, Suspense, type CSSProperties } from "react";
import { MessageCircle, Send, Smile, X } from "lucide-react";
import type { EmojiClickData, EmojiStyle, Theme as EmojiPickerTheme } from "emoji-picker-react";
import {useTheme} from "@/contexts/ThemeContext";
const EmojiPicker = lazy(() => import("emoji-picker-react"));
// Set the library's actual theme plus the shared design tokens. Keep the
// large emoji dataset in the lazy chunk; no runtime enum import.
const emojiPickerStyle = {
  "--epr-bg-color":"var(--bw-chat-bg)",
  "--epr-text-color":"var(--bw-chat-ink)",
  "--epr-picker-border-color":"var(--bw-chat-border)",
  "--epr-highlight-color":"var(--bw-accent)",
  "--epr-category-icon-active-color":"var(--bw-accent)",
  "--epr-category-label-bg-color":"var(--bw-chat-bg)",
  "--epr-category-label-text-color":"var(--bw-chat-muted)",
  "--epr-search-input-bg-color":"var(--bw-bg)",
  "--epr-search-input-bg-color-active":"var(--bw-bg)",
  "--epr-search-input-text-color":"var(--bw-chat-ink)",
  "--epr-search-input-placeholder-color":"var(--bw-chat-muted)",
  "--epr-search-border-color":"var(--bw-chat-border)",
  "--epr-search-border-color-active":"var(--bw-accent)",
  "--epr-hover-bg-color":"var(--bw-accent-soft)",
  "--epr-focus-bg-color":"var(--bw-accent-soft)",
  "--epr-emoji-variation-picker-bg-color":"var(--bw-chat-bg)",
  "--epr-skin-tone-picker-menu-color":"var(--bw-chat-bg)",
  "--epr-category-navigation-button-size":"var(--bw-emoji-nav-size, 22px)",
  "--epr-horizontal-padding":"5px",
  "--epr-header-padding":"var(--bw-emoji-header-padding, 7px 5px)",
  "--epr-search-input-height":"40px",
  "--epr-emoji-size":"var(--bw-emoji-size, 26px)",
  "--epr-emoji-padding":"var(--bw-emoji-padding, 5px)",
  "--epr-picker-border-radius":"5px",
} as CSSProperties;

interface Message {
  id: string;
  sender: string;
  text: string;
  color: "correct" | "opponent";
  timestamp?: Date;
  playerColor?: string;
  avatarUrl?: string;
  reactions?: Record<string, string[]>; // emoji -> array of usernames
}

interface GameChatProps {
  messages: Message[];
  onSendMessage: (text: string) => void;
  players?: string[]; // Add players list for mentions
}

const GameChat = ({ messages, onSendMessage, players = [] }: GameChatProps) => {
  const {theme}=useTheme();
  const [input, setInput] = useState("");
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [reactingToMessage, setReactingToMessage] = useState<string | null>(null);
  const pickerTrigger=useRef<HTMLButtonElement|null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messageListRef = useRef<HTMLDivElement>(null);
  
  // Mention autocomplete state
  const [showMentions, setShowMentions] = useState(false);
  const [mentionSearch, setMentionSearch] = useState("");
  const [mentionStartPos, setMentionStartPos] = useState(0);
  const [selectedMentionIndex, setSelectedMentionIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  
  // Rate limiting state
  const [messageTimes, setMessageTimes] = useState<number[]>([]);
  const [showSpamWarning, setShowSpamWarning] = useState(false);
  const [isChatMuted, setIsChatMuted] = useState(false);
  const [muteEndTime, setMuteEndTime] = useState<number | null>(null);
  const [spamStartTime, setSpamStartTime] = useState<number | null>(null);
  
  const handleReaction = (messageId: string, emoji: string) => {
    // Send reaction via WebSocket
    onSendMessage(`REACTION:${messageId}:${emoji}`);
    setReactingToMessage(null);
    pickerTrigger.current?.focus({preventScroll:true});
  };
  // Update mute timer display
  useEffect(() => {
    if (isChatMuted && muteEndTime) {
      const interval = setInterval(() => {
        if (Date.now() >= muteEndTime) {
          setIsChatMuted(false);
          setMuteEndTime(null);
          setSpamStartTime(null);
          setMessageTimes([]);
          clearInterval(interval);
        }
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [isChatMuted, muteEndTime]);
  
  const onEmojiClick = (emojiData: EmojiClickData) => {
    setInput(previous=>previous+emojiData.emoji);
    setShowEmojiPicker(false);
    pickerTrigger.current?.focus({preventScroll:true});
  };
  
  const onReactionEmojiClick = (messageId: string, emojiData: EmojiClickData) => {
    handleReaction(messageId, emojiData.emoji);
  };
  
  // Filter players for mention autocomplete
  const filteredPlayers = players.filter(player => 
    player.toLowerCase().startsWith(mentionSearch.toLowerCase())
  );
  
  // Handle input change with mention detection
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    const cursorPos = e.target.selectionStart || 0;
    
    setInput(value);
    
    // Check for @ mention
    const textBeforeCursor = value.slice(0, cursorPos);
    const lastAtIndex = textBeforeCursor.lastIndexOf('@');
    
    if (lastAtIndex !== -1) {
      const textAfterAt = textBeforeCursor.slice(lastAtIndex + 1);
      // Only show mentions if @ is at start or after space, and no space after @
      const charBeforeAt = lastAtIndex > 0 ? textBeforeCursor[lastAtIndex - 1] : ' ';
      if ((charBeforeAt === ' ' || lastAtIndex === 0) && !textAfterAt.includes(' ')) {
        setShowMentions(true);
        setMentionSearch(textAfterAt);
        setMentionStartPos(lastAtIndex);
        setSelectedMentionIndex(0);
        return;
      }
    }
    
    setShowMentions(false);
  };
  
  // Handle mention selection
  const selectMention = (username: string) => {
    const before = input.slice(0, mentionStartPos);
    const after = input.slice(mentionStartPos + mentionSearch.length + 1);
    const newValue = before + '@' + username + ' ' + after;
    setInput(newValue);
    setShowMentions(false);
    inputRef.current?.focus();
  };
  
  // Handle keyboard navigation in mention list
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showMentions || filteredPlayers.length === 0) return;
    
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedMentionIndex(prev => 
        prev < filteredPlayers.length - 1 ? prev + 1 : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedMentionIndex(prev => 
        prev > 0 ? prev - 1 : filteredPlayers.length - 1
      );
    } else if (e.key === 'Enter' && showMentions) {
      e.preventDefault();
      selectMention(filteredPlayers[selectedMentionIndex]);
    } else if (e.key === 'Escape') {
      setShowMentions(false);
    }
  };

  useEffect(() => {
    if(messageListRef.current) messageListRef.current.scrollTop=messageListRef.current.scrollHeight;
  }, [messages]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    
    const now = Date.now();
    
    // Check if user is muted
    if (isChatMuted && muteEndTime && now < muteEndTime) {
      return;
    } else if (isChatMuted && muteEndTime && now >= muteEndTime) {
      // Unmute user
      setIsChatMuted(false);
      setMuteEndTime(null);
      setSpamStartTime(null);
      setMessageTimes([]);
    }
    
    // Rate limiting: max 8 messages per 10 seconds
    const recentMessages = messageTimes.filter(time => now - time < 10000);
    
    if (recentMessages.length >= 8) {
      // Show spam warning
      setShowSpamWarning(true);
      setTimeout(() => setShowSpamWarning(false), 3000);
      
      // Track spam start time
      if (!spamStartTime) {
        setSpamStartTime(now);
      } else if (now - spamStartTime > 120000) { // 2 minutes of spamming
        // Mute for 5 minutes
        setIsChatMuted(true);
        setMuteEndTime(now + 300000); // 5 minutes
        setSpamStartTime(null);
        setMessageTimes([]);
      }
      return;
    }
    
    // Reset spam tracking if user behaves
    if (spamStartTime && recentMessages.length < 5) {
      setSpamStartTime(null);
    }
    
    // Send message and update rate limiting
    onSendMessage(input);
    setInput("");
    setMessageTimes(prev => [...prev.filter(time => now - time < 10000), now]);
  };

  const closePicker=()=>{setShowEmojiPicker(false);setReactingToMessage(null);pickerTrigger.current?.focus({preventScroll:true})};
  const pickerOpen=showEmojiPicker||!!reactingToMessage;
  return (
    <section className="bw-game-chat" aria-label="Game chat">
      <div className="bw-rail-heading"><MessageCircle size={19}/><div><strong>Game chat</strong><small>Talk with the room</small></div></div>
      <div className="bw-chat-messages" role="log" aria-label="Room messages" aria-live="polite" ref={messageListRef}>
        {!messages.length&&<div className="bw-rail-empty"><MessageCircle size={25}/><p>Say hello to the room.</p></div>}
        {messages.map(msg=><div key={msg.id} className="bw-chat-message">
          <span className="bw-chat-avatar" style={msg.playerColor?{backgroundColor:msg.playerColor}:undefined}>{msg.avatarUrl?<img src={msg.avatarUrl} alt="" onError={e=>{e.currentTarget.style.display="none";}}/>:msg.sender.charAt(0).toUpperCase()}</span>
          <div className="bw-chat-message-content">
            <div className="bw-chat-message-meta"><strong title={msg.sender}>{msg.sender}</strong><button type="button" className="bw-icon-button" aria-label={`React to message from ${msg.sender}`} aria-expanded={reactingToMessage===msg.id} onClick={event=>{pickerTrigger.current=event.currentTarget;setShowEmojiPicker(false);setReactingToMessage(reactingToMessage===msg.id?null:msg.id);}}><Smile size={15}/></button></div>
            <p>{msg.text}</p>
            {msg.reactions&&Object.keys(msg.reactions).length>0&&<div className="bw-chat-reactions">{Object.entries(msg.reactions).map(([emoji,users])=><button type="button" key={emoji} onClick={()=>handleReaction(msg.id,emoji)} aria-label={`React ${emoji} (${users.length})`}>{emoji} <span>{users.length}</span></button>)}</div>}
          </div>
        </div>)}
        <div ref={messagesEndRef}/>
      </div>
      {pickerOpen && <section className="bw-chat-picker" aria-label="Emoji picker" onKeyDown={event=>{if(event.key==="Escape"){event.preventDefault();event.stopPropagation();closePicker()}}}>
        <div className="bw-chat-picker-head"><strong>{reactingToMessage?"React to message":"Choose an emoji"}</strong><button className="bw-icon-button" type="button" aria-label="Close emoji picker" onClick={closePicker}><X size={17}/></button></div>
        <Suspense fallback={<div className="bw-rail-empty">Loading emoji picker…</div>}>
          <EmojiPicker onEmojiClick={data=>reactingToMessage?onReactionEmojiClick(reactingToMessage,data):onEmojiClick(data)} width="100%" height="100%" theme={theme as EmojiPickerTheme} emojiStyle={"native" as EmojiStyle} style={emojiPickerStyle} autoFocusSearch={false} lazyLoadEmojis previewConfig={{showPreview:false}}/>
        </Suspense>
      </section>}
      <form className="bw-chat-compose" onSubmit={handleSubmit}>
        {showSpamWarning&&<div className="bw-chat-warning" role="alert">Slow down a little before sending.</div>}
        {isChatMuted&&muteEndTime&&<div className="bw-chat-warning" role="status">Chat muted for {Math.max(1,Math.ceil((muteEndTime-Date.now())/60000))} min.</div>}
        <div className="bw-chat-input-row">
          <div className="bw-chat-input-wrap">
            <input ref={inputRef} aria-label="Chat message" enterKeyHint="send" autoComplete="off" value={input} onChange={handleInputChange} onKeyDown={handleKeyDown} placeholder={isChatMuted?"Chat muted…":"Message…"} disabled={isChatMuted}/>
            {showMentions&&filteredPlayers.length>0&&<div className="bw-chat-mentions" aria-label="Mention suggestions">{filteredPlayers.map((player,index)=><button key={player} type="button" className={index===selectedMentionIndex?"is-selected":""} onClick={()=>selectMention(player)}><span>{player.charAt(0).toUpperCase()}</span>{player}</button>)}</div>}
          </div>
          <button type="button" className="bw-icon-button" aria-label="Choose emoji" aria-expanded={showEmojiPicker} onClick={event=>{pickerTrigger.current=event.currentTarget;setReactingToMessage(null);setShowEmojiPicker(!showEmojiPicker);}}><Smile size={18}/></button>
          <button type="submit" className="bw-primary bw-chat-send" aria-label="Send message" disabled={isChatMuted||!input.trim()}><Send size={17}/></button>
        </div>
      </form>
    </section>
  );

};

export default GameChat;
