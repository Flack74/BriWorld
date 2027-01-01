import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Check, Gamepad2, Music2, Settings2, Volume2, VolumeX } from "lucide-react";
import { BriWorldNav } from "@/components/BriWorldNav";
import AudioManager from "@/lib/audioManager";
import { getMusicUrl } from "@/lib/api";
import "@/components/briAccount.css";

function storedVolume(key: string, fallback: number) {
  const stored = localStorage.getItem(key);
  if (stored === null) return fallback;
  const val = Number(stored);
  return Number.isFinite(val) ? Math.max(0, Math.min(1, val)) : fallback;
}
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
  const [loggedIn,setLoggedIn] = useState(() => !!localStorage.getItem("token"));
  const [audioMuted, setAudioMuted] = useState(localStorage.getItem("audioMuted") === "true");
  const [bgMusicEnabled, setBgMusicEnabled] = useState(localStorage.getItem("bgMusicEnabled") !== "false");
  const [bgMusicVolume, setBgMusicVolume] = useState(() => storedVolume("bgMusicVolume",0.3));
  const [bgMusicTrack, setBgMusicTrack] = useState(localStorage.getItem("bgMusicTrack") || getMusicUrl("/Music/briworld-background-1.mp3"));
  const [sfxVolume, setSfxVolume] = useState(() => storedVolume("sfxVolume",0.5));
  const [notificationEnabled, setNotificationEnabled] = useState(localStorage.getItem("notificationEnabled") !== "false");
  const [correctAnswerEnabled, setCorrectAnswerEnabled] = useState(localStorage.getItem("correctAnswerEnabled") !== "false");
  const [gameCompleteEnabled, setGameCompleteEnabled] = useState(localStorage.getItem("gameCompleteEnabled") !== "false");

  const tracks = [
    { name: "Background 1", path: getMusicUrl("/Music/briworld-background-1.mp3") },
    { name: "Background 2", path: getMusicUrl("/Music/briworld-background-2.mp3") },
    { name: "Background 3", path: getMusicUrl("/Music/briworld-background-3-chopin-nocturne-in-e-flat-major-op-9.mp3") },
    { name: "Background 4", path: getMusicUrl("/Music/briworld-background-4.mp3") },
  ];
  useEffect(() => {
    const audio = AudioManager.getInstance();
    if (bgMusicEnabled && !audioMuted) audio.setBackgroundMusic(bgMusicTrack);
    else audio.stopBackgroundMusic();
  }, [bgMusicEnabled, bgMusicTrack, audioMuted]);

  function updateToggle(set: (value:boolean)=>void, key:string, value:boolean) { set(value); localStorage.setItem(key,String(value)); }
  function goBack() { if ((window.history.state?.idx ?? 0) > 0) navigate(-1); else navigate("/lobby"); }
  function logout() {
    localStorage.removeItem("token"); localStorage.removeItem("refreshToken");localStorage.removeItem("username");setLoggedIn(false);
  }
  return <div className="bw-app">
    <BriWorldNav loggedIn={loggedIn} username={localStorage.getItem("username")} onLogout={logout}/>
    <main className="bw-account-main">
      <header className="bw-page-heading">
        <div><span className="bw-eyebrow"><Settings2 size={16} aria-hidden/> YOUR EXPERIENCE</span><h1>Settings</h1><p>Choose what you hear while playing. Changes save on this device.</p></div>
        <button className="bw-account-back" onClick={goBack}><ArrowLeft size={17} aria-hidden/> Back</button>
      </header>
      <div className="bw-settings-grid">
        <section className="bw-settings-section" aria-labelledby="master-audio">
          <div className="bw-settings-heading"><span className="bw-settings-icon"><VolumeX size={21} aria-hidden /></span><div><h2 id="master-audio">Master audio</h2><p>Take control of every sound.</p></div></div>
          <ToggleRow id="audio-muted" title="Mute all audio" description="Silence music and effects." checked={audioMuted} onChange={value=>{setAudioMuted(value);AudioManager.getInstance().setGlobalMute(value);}} />
          {audioMuted && <div className="bw-settings-note">Audio is muted. You can still configure your preferences below.</div>}
        </section>
        <section className="bw-settings-section bw-settings-music" aria-labelledby="background-music">
          <div className="bw-settings-heading"><span className="bw-settings-icon"><Music2 size={21} aria-hidden /></span><div><h2 id="background-music">Background music</h2><p>Choose the soundtrack for your games.</p></div></div>
          <ToggleRow id="music-enabled" title="Play music" description="Enable background music during gameplay." checked={bgMusicEnabled} onChange={value=>updateToggle(setBgMusicEnabled,"bgMusicEnabled",value)}/>
          {bgMusicEnabled && <>
            <VolumeControl id="music-volume" title="Music volume" value={bgMusicVolume} onChange={value=>{setBgMusicVolume(value);AudioManager.getInstance().setBackgroundVolume(value);}}/>
            <div className="bw-settings-volume"><p style={{fontWeight:650,color:"var(--bw-ink)",fontSize:14}}>Track</p><div className="bw-settings-tracklist" role="group" aria-label="Background tracks">
              {tracks.map(track=><button type="button" className="bw-settings-track" key={track.path} aria-pressed={bgMusicTrack===track.path} onClick={()=>{setBgMusicTrack(track.path);localStorage.setItem("bgMusicTrack",track.path);}}>{bgMusicTrack===track.path?<Check size={16} aria-hidden/>:<Music2 size={16} aria-hidden/>}{track.name}</button>)}
            </div></div>
          </>}
        </section>
        <section className="bw-settings-section" aria-labelledby="sfx">
          <div className="bw-settings-heading"><span className="bw-settings-icon"><Volume2 size={21} aria-hidden /></span><div><h2 id="sfx">Sound effects</h2><p>Customize feedback during matches.</p></div></div>
          <VolumeControl id="sfx-volume" title="Effects volume" value={sfxVolume} onChange={value=>{setSfxVolume(value);AudioManager.getInstance().setSFXVolume(value);}}/>
          <ToggleRow id="ping-notification" title="Ping notification" description="Play a sound when you're mentioned." checked={notificationEnabled} onChange={value=>updateToggle(setNotificationEnabled,"notificationEnabled",value)}/>
          <ToggleRow id="correct-answer" title="Correct answer" description="Hear feedback after a correct answer." checked={correctAnswerEnabled} onChange={value=>updateToggle(setCorrectAnswerEnabled,"correctAnswerEnabled",value)}/>
          <ToggleRow id="game-complete" title="Game complete" description="Play a sound when a match finishes." checked={gameCompleteEnabled} onChange={value=>updateToggle(setGameCompleteEnabled,"gameCompleteEnabled",value)}/>
        </section>
      </div>
      <footer className="bw-settings-footer"><span className="inline-flex items-center gap-2"><Check size={17} aria-hidden/> Preferences save automatically</span><button className="bw-primary" onClick={goBack}><Gamepad2 size={18} aria-hidden/> Done</button></footer>
    </main>
  </div>;
};

export default Settings;
