import { getMusicUrl } from "./api";
export type MusicCategory = "instrumental" | "vocal";
export type MusicTrack = { id: string; name: string; path: string; category: MusicCategory };
export type EffectChoice = { id: string; name: string; path: string; };
export type EffectKind = "countdown" | "correct" | "complete" | "notification";

export const MUSIC_TRACKS: readonly MusicTrack[] = [
  {id:"legacy-1",name:"Background 1",path:"/Music/briworld-background-1.mp3",category:"instrumental"},
  {id:"legacy-2",name:"Background 2",path:"/Music/briworld-background-2.mp3",category:"instrumental"},
  {id:"legacy-3",name:"Background 3 · Chopin",path:"/Music/briworld-background-3-chopin-nocturne-in-e-flat-major-op-9.mp3",category:"instrumental"},
  {id:"legacy-4",name:"Background 4",path:"/Music/briworld-background-4.mp3",category:"instrumental"},
  {id:"compass-cafe",name:"Compass Café",path:"/audio/music/01-Compass-Cafe.mp3",category:"instrumental"},
  {id:"northbound",name:"Northbound",path:"/audio/music/03-Northbound.mp3",category:"instrumental"},
  {id:"meridian-drift",name:"Meridian Drift",path:"/audio/music/04-Meridian-Drift.mp3",category:"instrumental"},
  {id:"star-map",name:"Star Map",path:"/audio/music/05-Star-Map.mp3",category:"instrumental"},
  {id:"celestial-transit",name:"Celestial Transit",path:"/audio/music/22-Celestial-Transit.mp3",category:"instrumental"},
  {id:"gymnopedie",name:"Gymnopédie No. 1 · opening",path:"/audio/music/23-Satie-Gymnopedie-Excerpt.mp3",category:"instrumental"},
  {id:"holizna-garden-eyes",name:"Garden Eyes · HoliznaCC0",path:"/audio/music/holizna-garden-eyes.mp3",category:"vocal"},
  {id:"holizna-eden",name:"Eden · HoliznaCC0",path:"/audio/music/holizna-eden.mp3",category:"vocal"},
  {id:"megafire-asre-novin",name:"Asre Novin · Megafire",path:"/audio/music/megafire-asre-novin.mp3",category:"vocal"},
  {id:"tadz-good-ole-days",name:"Good Ole Days · Tadz",path:"/audio/music/tadz-good-ole-days.mp3",category:"vocal"},
  {id:"zelie-la-paloma",name:"La Paloma · Zélie de Lussan (1903)",path:"/audio/music/zelie-de-lussan-la-paloma.mp3",category:"vocal"},
];
export const EFFECTS: Record<EffectKind, readonly EffectChoice[]> = {
  countdown:[
    {id:"stopwatch",name:"Stopwatch",path:"/audio/effects/24-Countdown-Stopwatch.mp3"},
    {id:"clockwork",name:"Clockwork",path:"/audio/effects/13-Countdown-Clockwork.mp3"},
  ],
  correct:[
    {id:"original",name:"Original",path:"/Music/SFX/briworld-correct_answer.wav"},
    {id:"glass-chime",name:"Glass Chime",path:"/audio/effects/11-Correct-Glass-Chime.mp3"},
    {id:"coin-sparkle",name:"Coin Sparkle",path:"/audio/effects/17-Correct-Coin-Sparkle.mp3"},
  ],
  complete:[{id:"original",name:"Original",path:"/Music/SFX/briworld-game-complete.mp3"}],
  notification:[{id:"original",name:"Original",path:"/Music/SFX/briworld-notification.wav"}],
};
export const EFFECT_SETTINGS: Record<EffectKind,{enabled:string;choice:string}> = {
  countdown:{enabled:"countdownEnabled",choice:"countdownSound"},
  correct:{enabled:"correctAnswerEnabled",choice:"correctAnswerSound"},
  complete:{enabled:"gameCompleteEnabled",choice:"gameCompleteSound"},
  notification:{enabled:"notificationEnabled",choice:"notificationSound"},
};
export function audioUrl(path:string):string {
  // Legacy owner-supplied assets remain on the existing backend. New choices
  // use the frontend CDN and never request Render for their audio bytes.
  return path.startsWith("/Music/") ? getMusicUrl(path) : path;
}
export function resolveMusicTrack(value:string|null):MusicTrack {
  return MUSIC_TRACKS.find(track=>track.id===value || track.path===value || (value && value.endsWith(track.path))) || MUSIC_TRACKS[0];
}
export function selectedMusicTrack():MusicTrack {
  return resolveMusicTrack(localStorage.getItem("bgMusicTrack"));
}
export function selectedEffect(kind:EffectKind):EffectChoice {
  return EFFECTS[kind].find(x=>x.id===localStorage.getItem(EFFECT_SETTINGS[kind].choice)) || EFFECTS[kind][0];
}
export function volume(key:string,fallback:number):number {
  const value=localStorage.getItem(key);
  const n=value===null?fallback:Number(value);
  return Number.isFinite(n)?Math.max(0,Math.min(1,n)):fallback;
}
