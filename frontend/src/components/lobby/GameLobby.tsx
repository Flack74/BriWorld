import { useState, useEffect, useRef, type FC } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { RoomTypeSelector } from "./RoomTypeSelector";
import { ModeCarousel } from "./ModeCarousel";
import { RoomCodeInput } from "./RoomCodeInput";
import { RoundsModal } from "@/components/RoundsModal";
import { LobbyState, RoomType } from "../../types/lobby";
import { MODE_VISIBILITY, GAME_MODES, MODE_GUIDES } from "../../constants/gameModes";
import { ArrowRight, Edit2, UsersRound, Play, RefreshCw, Settings2, Eye, Compass, Check } from "lucide-react";
import { getOrCreateGuestUsername } from "@/lib/guestUsername";
import { ModeBadge } from "@/components/ModeBadge";
import { api } from "@/lib/api";

interface PublicRoom { id: string; host: string; players: number; maxPlayers: number; mode: string; status?: string; }
const modeById = (id: string | null | undefined) => id ? Object.values(GAME_MODES).find(mode => mode.id === id) ?? GAME_MODES[id] : undefined;

export const GameLobby: FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const isLoggedIn = !!localStorage.getItem("token");
  const [username, setUsername] = useState(() => getOrCreateGuestUsername());
  const [editingUsername, setEditingUsername] = useState(false);
  const [tempUsername, setTempUsername] = useState(username);
  const [state, setState] = useState<LobbyState>(() => {
    const requestedMode = (location.state as {preferredMode?: string} | null)?.preferredMode ?? new URLSearchParams(location.search).get("mode");
    const requested = modeById(requestedMode);
    const supportsSolo = requested && MODE_VISIBILITY.single.some(id => GAME_MODES[id]?.id === requested.id);
    const supportsPrivate = requested && MODE_VISIBILITY.private.some(id => GAME_MODES[id]?.id === requested.id);
    return {roomType: supportsSolo || !supportsPrivate ? "single" : "private", selectedMode: requested?.id ?? null, roomCode:""};
  });
  const [selectedRounds, setSelectedRounds] = useState(10);
  const [selectedTimeout, setSelectedTimeout] = useState(15);
  const [showRoundsModal, setShowRoundsModal] = useState(false);
  const [publicRooms, setPublicRooms] = useState<PublicRoom[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [roomError, setRoomError] = useState(false);
  const [isStarting,setIsStarting]=useState(false);
  const [startError,setStartError]=useState("");
  const starting=useRef(false);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);

  const fetchPublicRooms = async () => {
    setIsRefreshing(true);
    setRoomError(false);
    try {
      const data = await api.getRooms() as PublicRoom[] | { rooms?: PublicRoom[] };
      const rooms = Array.isArray(data) ? data : data?.rooms || [];
      setPublicRooms(Array.isArray(rooms) ? rooms : []);
    } catch {
      setPublicRooms([]);
      setRoomError(true);
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    if (state.roomType !== "public") return;
    void fetchPublicRooms();
    const interval = setInterval(() => { if (!document.hidden) void fetchPublicRooms(); }, 10000);
    return () => clearInterval(interval);
  }, [state.roomType]);

  const visibleModes = MODE_VISIBILITY[state.roomType].map(id => GAME_MODES[id]).filter(Boolean);
  const selectedMode = modeById(state.selectedMode);

  const handleRoomTypeChange = (roomType: RoomType) => {
    const supported = MODE_VISIBILITY[roomType].some(id => GAME_MODES[id]?.id === state.selectedMode);
    setState({roomType, selectedMode: supported ? state.selectedMode : null, roomCode:""});
  };

  const handleModeSelect = (modeId: string) => {
    setState(prev => ({...prev, selectedMode: modeId}));

  };

  const handleSaveUsername = () => {
    if (tempUsername.trim().length < 3) return;
    setUsername(tempUsername.trim());
    localStorage.setItem("username", tempUsername.trim());
    setEditingUsername(false);
  };

  const joining = state.roomType === "private" && !!state.roomCode;
  const getCtaLabel = () => joining ? "Join room" : state.roomType === "single" ? "Start game" : state.roomType === "private" ? "Create private room" : "Create public room";

  const handleStart = async (overrides?: Partial<LobbyState>,watchOnly=false) => {
    const nextState = {...state, ...overrides};
    if (starting.current || !nextState.selectedMode || (nextState.roomType==="private" && nextState.roomCode && !/^[A-HJ-NP-Z2-9]{6}$/.test(nextState.roomCode))) return;
    starting.current=true;setIsStarting(true);setStartError("");
    try {
      // Names stored on another device can become stale after a profile
      // rename. Use the account's current server identity before joining.
      const token=localStorage.getItem("token");
      let playerName=username;
      if(token) {
        const profile=await api.getProfile() as {username?:string};
        if(!mounted.current)return;
        if(localStorage.getItem("token")!==token || !profile.username) throw new Error("Your account changed. Try again.");
        playerName=profile.username;
        localStorage.setItem("username",playerName);
        setUsername(playerName);
      }
      const actualModeId = modeById(nextState.selectedMode)?.id || nextState.selectedMode;
      if (!nextState.roomCode) ['currentRoomCode','gameMode','roomType','rounds'].forEach(key => sessionStorage.removeItem(key));
      const config = {username:playerName,gameMode:actualModeId,rounds:selectedRounds,roomType:nextState.roomType.toUpperCase() as "SINGLE" | "PRIVATE" | "PUBLIC",roomCode:nextState.roomCode || undefined,watchOnly,timeout:selectedTimeout};
      navigate(watchOnly || nextState.roomType === "single" ? "/game" : "/waiting", {state:config});
    } catch(error) {
      if(mounted.current)setStartError(error instanceof Error?error.message:"Unable to verify your account. Try again.");
    } finally {
      starting.current=false;if(mounted.current)setIsStarting(false);
    }
  };

  return (
    <div className="bw-lobby">
      <div className="bw-lobby-title">
        <div><h1>Let's play.</h1><p>Solo, private or public. You choose.</p></div>
        {!isLoggedIn && <div className="bw-guest">
          <span className="bw-guest-avatar">{username.charAt(0).toUpperCase()}</span>
          {editingUsername ? <form className="bw-guest-edit" onSubmit={event=>{event.preventDefault();handleSaveUsername();}}>
            <input value={tempUsername} onChange={e=>setTempUsername(e.target.value)} aria-label="Guest username" maxLength={30} minLength={3} required autoFocus/>
            <button type="submit" className="bw-icon-button" aria-label="Save username" disabled={tempUsername.trim().length < 3}><Check size={17}/></button><button type="button" className="bw-text-link" onClick={()=>{setEditingUsername(false);setTempUsername(username);}}>Cancel</button>
          </form> : <div className="min-w-0"><small>Playing as guest</small><div className="bw-guest-name"><strong title={username}>{username}</strong><button type="button" onClick={()=>setEditingUsername(true)} className="bw-icon-button" aria-label="Edit guest username"><Edit2 size={15}/></button></div></div>}
        </div>}
      </div>
      <RoomTypeSelector selected={state.roomType} onChange={handleRoomTypeChange}/>
      {state.roomType === "private" && <RoomCodeInput value={state.roomCode} onChange={code=>setState(prev=>({...prev,roomCode:code.toUpperCase()}))}/>}
      <div className="bw-lobby-columns">
        <div className="min-w-0">
          <ModeCarousel modes={visibleModes} selectedMode={state.selectedMode} onSelect={handleModeSelect}/>
          {state.roomType === "public" && <section className="bw-public-rooms">
            <div className="bw-section-head"><div><span className="bw-eyebrow">MULTIPLAYER</span><h2>Live rooms</h2></div><button type="button" className="bw-icon-button" onClick={()=>void fetchPublicRooms()} disabled={isRefreshing} aria-label="Refresh rooms"><RefreshCw size={18} className={isRefreshing?"animate-spin":""}/></button></div>
            {publicRooms.length ? <div className="bw-room-list">{publicRooms.map(room=><div className="bw-live-room" key={room.id}>
              <span className="bw-room-avatar"><UsersRound size={19}/></span>
              <div className="min-w-0 flex-1"><strong className="block truncate">{room.host}</strong><small>{modeById(room.mode)?.title || room.mode} · {room.players}/{room.maxPlayers} players</small></div>
              {room.status === 'in_progress' && <><span className="bw-live-indicator">Live</span><button className="bw-icon-button" aria-label="Watch game" disabled={isStarting} onClick={()=>handleStart({roomType:"public",roomCode:room.id,selectedMode:room.mode},true)}><Eye size={18}/></button></>}
              {room.status !== "in_progress" && room.players < room.maxPlayers && <button className="bw-secondary" disabled={isStarting} onClick={()=>handleStart({roomType:"public",roomCode:room.id,selectedMode:room.mode})}><Play size={14}/>Join</button>}
            </div>)}</div> : <div className="bw-empty-room"><UsersRound size={25}/><p>{isRefreshing?"Finding public rooms…":roomError?"Couldn't load public rooms. Try refreshing.":"No active rooms yet. Start one and invite others to play."}</p></div>}
          </section>}
        </div>
        <aside className="bw-lobby-setup" data-has-selection={!!selectedMode} aria-label="Game setup">
          <div className="bw-setup-details">
            <div className="bw-eyebrow">YOUR SELECTION</div>
            <div className="bw-setup-title">{selectedMode ? <><ModeBadge mode={selectedMode.id} size="small"/><strong>{selectedMode.title}</strong></> : <strong>Choose a game</strong>}</div>
            <p>{selectedMode?.description || "Pick a game from the collection to get started."}</p>
            <div className="bw-setup-meta"><span>{state.roomType === "single" ? "Solo play" : state.roomType === "private" ? "Private room" : "Public room"}</span>{state.roomCode && <span>Code · {state.roomCode}</span>}</div>
          </div>
          {selectedMode&&<details className="bw-mode-guide" key={selectedMode.id}><summary>How to play <span aria-hidden="true">+</span></summary><ol>{(MODE_GUIDES[selectedMode.id]??MODE_GUIDES.FLAG).map((rule,index)=><li key={rule}><span>{index+1}</span><p>{rule}</p></li>)}</ol></details>}
          {selectedMode && ["FLAG","SILHOUETTE","BORDER_LOGIC"].includes(selectedMode.id) && !joining && <button type="button" className="bw-round-control" onClick={()=>setShowRoundsModal(true)}><Settings2 size={17}/><span>{selectedRounds} rounds · {selectedTimeout}s</span><span>Change</span></button>}
          <button className="bw-primary bw-setup-cta" type="button" onClick={()=>handleStart()} disabled={isStarting || !selectedMode || (joining && !/^[A-HJ-NP-Z2-9]{6}$/.test(state.roomCode))}><span>{isStarting?"Connecting…":getCtaLabel()}</span><ArrowRight size={18}/></button>
          {startError&&<p role="alert" className="text-sm text-destructive">{startError}</p>}
          <small className="bw-setup-hint">{selectedMode ? state.roomType === "private" && !state.roomCode ? "Share your room code with friends before starting." : state.roomType === "public" ? "Other players can join your room." : "Play at your own pace." : "Choose a game to unlock play."}</small>
        </aside>
      </div>
      <RoundsModal open={showRoundsModal} onClose={()=>setShowRoundsModal(false)} onSelectRounds={setSelectedRounds} onSelectTimeout={setSelectedTimeout} isLoggedIn={isLoggedIn} selectedTimeout={selectedTimeout} selectedRounds={selectedRounds}/>
    </div>
  );
};
