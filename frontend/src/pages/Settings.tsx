import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Check, Gamepad2, Music2, Settings2, Volume2, VolumeX, Play, Square } from "lucide-react";
import { BriWorldNav } from "@/components/BriWorldNav";
import { ArcadeControlPanel } from "@/components/ArcadeControlPanel";
import AudioManager from "@/lib/audioManager";
import { EFFECTS, EffectKind, MUSIC_TRACKS, MusicCategory, resolveMusicTrack, selectedEffect, selectedMusicTrack, volume } from "@/lib/audioCatalog";
import "@/components/briAccount.css";

function ToggleRow({ id, title, description, checked, onChange }: { id: string; title: string; description: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <div className="bw-settings-row">
    <div><label id={`${id}-label`} htmlFor={id}>{title}</label><p id={`${id}-description`}>{description}</p></div>
    <button id={id} type="button" role="switch" aria-checked={checked} aria-labelledby={`${id}-label`} aria-describedby={`${id}-description`} onClick={() => onChange(!checked)} className="bw-settings-switch"><span aria-hidden /></button>
  </div>;
}
function VolumeControl({ id, title, value, onChange }: { id:string; title:string; value:number; onChange:(value:number)=>void }) {
  return <div className="bw-settings-volume">
    <div className="bw-settings-volume-head"><label htmlFor={id}>{title}</label><span className="bw-settings-volume-value" aria-hidden>{Math.round(value*100)}%</span></div>
    <input id={id} type="range" min={0} max={1} step={0.1} value={value} aria-valuetext={`${Math.round(value*100)} percent`} onChange={e=>onChange(Number(e.target.value))} className="bw-settings-range" />
  </div>;
}

const Settings = () => {
  const navigate = useNavigate();
  const [tab,setTab]=useState<"audio"|"controls">("audio");
  const [loggedIn,setLoggedIn] = useState(() => !!localStorage.getItem("token"));
  const [audioMuted, setAudioMuted] = useState(localStorage.getItem("audioMuted") === "true");
  const [bgMusicEnabled, setBgMusicEnabled] = useState(localStorage.getItem("bgMusicEnabled") !== "false");
  const [bgMusicVolume, setBgMusicVolume] = useState(() => volume("bgMusicVolume",0.3));
  const [bgMusicTrack, setBgMusicTrack] = useState(()=>selectedMusicTrack().id);
  const [musicCategory,setMusicCategory] = useState<MusicCategory>(()=>selectedMusicTrack().category);
  const [sfxVolume, setSfxVolume] = useState(() => volume("sfxVolume",0.5));
  const [notificationEnabled, setNotificationEnabled] = useState(localStorage.getItem("notificationEnabled") !== "false");
  const [correctAnswerEnabled, setCorrectAnswerEnabled] = useState(localStorage.getItem("correctAnswerEnabled") !== "false");
  const [gameCompleteEnabled, setGameCompleteEnabled] = useState(localStorage.getItem("gameCompleteEnabled") !== "false");

  const [countdownEnabled,setCountdownEnabled]=useState(localStorage.getItem("countdownEnabled")!=="false");
  const [effectChoices,setEffectChoices]=useState(()=>({countdown:selectedEffect("countdown").id,correct:selectedEffect("correct").id}));
  const [preview,setPreview]=useState<EffectKind|null>(null);
  const currentTrack=resolveMusicTrack(bgMusicTrack);
  const visibleTracks=MUSIC_TRACKS.filter(track=>track.category===musicCategory);
  useEffect(()=>()=>AudioManager.getInstance().stopPreview(),[]);
  function previewSound(kind:"countdown"|"correct"){
    const audio=AudioManager.getInstance();
    if(preview===kind){audio.stopPreview();setPreview(null);return;}
    if(audio.previewEffect(kind,effectChoices[kind],()=>setPreview(null)))setPreview(kind);
  }
  function chooseEffect(kind:"countdown"|"correct",id:string){
    const a=AudioManager.getInstance();a.stopPreview();setPreview(null);
    a.setEffectChoice(kind,id);setEffectChoices(prev=>({...prev,[kind]:id}));
  }
  function soundChoice(kind:"countdown"|"correct",label:string){
    return <div className="bw-settings-choice">
      <label htmlFor={kind+"-sound"}>{label}</label>
      <div className="bw-settings-selectrow">
        <select id={kind+"-sound"} value={effectChoices[kind]} onChange={e=>chooseEffect(kind,e.target.value)}>
          {EFFECTS[kind].map(choice=><option key={choice.id} value={choice.id}>{choice.name}</option>)}
        </select>
        <button type="button" className="bw-secondary bw-sound-preview" disabled={audioMuted} onClick={()=>previewSound(kind)} aria-label={preview===kind?"Stop "+label+" preview":"Preview "+label}>
          {preview===kind?<Square size={16} aria-hidden/>:<Play size={16} aria-hidden/>}{preview===kind?"Stop":"Preview"}
        </button>
      </div>
    </div>;
  }

  useEffect(() => {
    const audio = AudioManager.getInstance();
    if (bgMusicEnabled && !audioMuted) audio.setBackgroundMusic(bgMusicTrack);
    else audio.stopBackgroundMusic();
  }, [bgMusicEnabled, bgMusicTrack, audioMuted]);

  function updateToggle(set: (value:boolean)=>void, key:string, value:boolean) { set(value); localStorage.setItem(key,String(value)); }
  function effectToggle(kind:EffectKind,set:(value:boolean)=>void,value:boolean){
    set(value);AudioManager.getInstance().setEffectEnabled(kind,value);
    if(!value&&preview===kind){AudioManager.getInstance().stopPreview();setPreview(null);}
  }
  function chooseMusic(id:string){
    if(!id)return;
    setBgMusicTrack(id);
    localStorage.setItem("bgMusicTrack",id);
  }
  function goBack() { if ((window.history.state?.idx ?? 0) > 0) navigate(-1); else navigate("/lobby"); }
  function logout() {
    localStorage.removeItem("token"); localStorage.removeItem("refreshToken");localStorage.removeItem("username");setLoggedIn(false);
  }
  return <div className="bw-app">
    <BriWorldNav loggedIn={loggedIn} username={localStorage.getItem("username")} onLogout={logout}/>
    <main className="bw-account-main">
      <header className="bw-page-heading">
        <div><span className="bw-eyebrow"><Settings2 size={16} aria-hidden/> YOUR EXPERIENCE</span><h1>Settings</h1><p>Make BriWorld feel right for you. Changes save on this device.</p></div>
        <button className="bw-account-back" onClick={goBack}><ArrowLeft size={17} aria-hidden/> Back</button>
      </header>
      <div className="bw-settings-pages" role="group" aria-label="Settings section"><button type="button" aria-pressed={tab==="audio"} onClick={()=>setTab("audio")}><Volume2 size={18}/> Audio</button><button type="button" aria-pressed={tab==="controls"} onClick={()=>{AudioManager.getInstance().stopPreview();setPreview(null);setTab("controls");}}><Gamepad2 size={18}/> Game controls</button></div>
      {tab==="audio"&&<div className="bw-settings-grid">
        <div className="bw-settings-stack">
        <section className="bw-settings-section" aria-labelledby="master-audio">
          <div className="bw-settings-heading"><span className="bw-settings-icon"><VolumeX size={21} aria-hidden /></span><div><h2 id="master-audio">Master audio</h2><p>Take control of every sound.</p></div></div>
          <ToggleRow id="audio-muted" title="Mute all audio" description="Silence music and effects." checked={audioMuted} onChange={value=>{setAudioMuted(value);if(value)setPreview(null);AudioManager.getInstance().setGlobalMute(value);}} />
          {audioMuted && <div className="bw-settings-note">Audio is muted. You can still configure your preferences below.</div>}
        </section>
        <section className="bw-settings-section bw-settings-music" aria-labelledby="background-music">
          <div className="bw-settings-heading"><span className="bw-settings-icon"><Music2 size={21} aria-hidden /></span><div><h2 id="background-music">Background music</h2><p>Choose the soundtrack for your games.</p></div></div>
          <ToggleRow id="music-enabled" title="Play music" description="Enable background music during gameplay." checked={bgMusicEnabled} onChange={value=>updateToggle(setBgMusicEnabled,"bgMusicEnabled",value)}/>
          {bgMusicEnabled && <>
            <VolumeControl id="music-volume" title="Music volume" value={bgMusicVolume} onChange={value=>{setBgMusicVolume(value);AudioManager.getInstance().setBackgroundVolume(value);}}/>
            <div className="bw-settings-volume">
              <div className="bw-settings-volume-head"><label htmlFor="background-track">Track</label><span className="bw-settings-audio-current">{currentTrack.name}</span></div>
              <div className="bw-settings-audio-tabs" role="group" aria-label="Music category">
                 {(["instrumental","vocal"] as const).map(category=><button key={category} type="button" aria-pressed={musicCategory===category} disabled={!MUSIC_TRACKS.some(track=>track.category===category)} onClick={()=>setMusicCategory(category)}>{category==="instrumental"?"Instrumental":"Vocal"}</button>)}
              </div>
              <select className="bw-settings-audio-select" id="background-track" value={currentTrack.category===musicCategory?bgMusicTrack:""} onChange={e=>chooseMusic(e.target.value)}>
                {currentTrack.category!==musicCategory&&<option value="" disabled>Select a {musicCategory} track</option>}
                {visibleTracks.map(track=><option key={track.id} value={track.id}>{track.name}</option>)}
              </select>
              <p className="bw-settings-audio-hint">Selecting a track plays it when music is enabled and not muted.</p>
            </div>
          </>}
        </section>
        </div>
        <section className="bw-settings-section" aria-labelledby="sfx">
          <div className="bw-settings-heading"><span className="bw-settings-icon"><Volume2 size={21} aria-hidden /></span><div><h2 id="sfx">Sound effects</h2><p>Customize feedback during matches.</p></div></div>
          <VolumeControl id="sfx-volume" title="Effects volume" value={sfxVolume} onChange={value=>{setSfxVolume(value);AudioManager.getInstance().setSFXVolume(value);}}/>
          <ToggleRow id="ping-notification" title="Ping notification" description="Play a sound when you're mentioned." checked={notificationEnabled} onChange={value=>effectToggle("notification",setNotificationEnabled,value)}/>
          <ToggleRow id="correct-answer" title="Correct answer" description="Hear feedback after a correct answer or country claimed." checked={correctAnswerEnabled} onChange={value=>effectToggle("correct",setCorrectAnswerEnabled,value)}/>
          {correctAnswerEnabled&&soundChoice("correct","Correct-answer sound")}
          <ToggleRow id="countdown-enabled" title="Countdown" description="Hear the final three seconds of a timed round." checked={countdownEnabled} onChange={value=>effectToggle("countdown",setCountdownEnabled,value)}/>
          {countdownEnabled&&soundChoice("countdown","Countdown sound")}
          <ToggleRow id="game-complete" title="Game complete" description="Play a sound when a match finishes." checked={gameCompleteEnabled} onChange={value=>effectToggle("complete",setGameCompleteEnabled,value)}/>
        </section>
      </div>}
      {tab==="controls"&&<section className="bw-settings-section bw-controls-settings" aria-labelledby="arcade-controls"><div className="bw-settings-heading"><span className="bw-settings-icon"><Gamepad2 size={21}/></span><div><h2 id="arcade-controls">Game controls</h2><p>Customize keyboard, touch and accessibility preferences.</p></div></div><ArcadeControlPanel/></section>}
      <footer className="bw-settings-footer"><span className="inline-flex items-center gap-2"><Check size={17} aria-hidden/> Preferences save automatically</span><button className="bw-primary" onClick={goBack}><Gamepad2 size={18} aria-hidden/> Done</button></footer>
    </main>
  </div>;
};

export default Settings;
