import type { CSSProperties, ReactNode } from "react";

const modeVisuals = {
  FLAG: { hue: "345", label: "Recognition" },
  WORLD_MAP: { hue: "174", label: "Exploration" },
  SILHOUETTE: { hue: "205", label: "Recognition" },
  BORDER_LOGIC: { hue: "40", label: "Deduction" },
  ATLAS_DISPATCH: { hue: "188", label: "Strategy" },
  SIGNAL_GARDEN: { hue: "142", label: "Strategy" },
  PASSPORT_MARKET: { hue: "28", label: "Drafting" },
  CASEBOOK: { hue: "265", label: "Deduction" },
  SPLIT_DECISION: { hue: "310", label: "Social" },
  DAILY_CIRCUIT: { hue: "48", label: "Daily challenge" },
  SKETCH_RELAY: { hue:"310", label:"Creative" },
  ROOM_SERVICE: { hue:"28", label:"Co-op" },
  SNAPSHOT_SWITCH: { hue:"185", label:"Observation" },
  COURT_OF_NONSENSE: { hue:"38", label:"Comedy" },
  MIDNIGHT_MUSEUM: { hue:"270", label:"Deduction" },
  GHOSTLIGHT_HOTEL: { hue:"280", label:"Social deduction" },
  CRITTER_COUTURE: { hue:"335", label:"Creative" },
  TUMBLEWOOD: { hue:"150", label:"Cozy building" },
  CLOUDHOP_CREW: { hue:"203", label:"Platform racing" },
} as const;
type ModeKey = keyof typeof modeVisuals;
function modeKey(mode:string):ModeKey {
  const key=mode==="FLAG_QUIZ"?"FLAG":mode;
  return Object.prototype.hasOwnProperty.call(modeVisuals,key)?key as ModeKey:"WORLD_MAP";
}
export function modeVisual(mode:string) {return modeVisuals[modeKey(mode)];}

// Small original vector emblems: each shows the shape of its gameplay rather
// than an unrelated emoji or generic feature icon. One stroke language.
function Mark({mode}:{mode:ModeKey}) {
  let body:ReactNode;
  switch(mode) {
    case "FLAG": body=<><path d="M8 29V5m2 2c6-6 11 6 18 0v12c-7 6-12-6-18 0" strokeWidth="2"/><path d="M10 12c6-5 11 5 18 0" opacity=".65"/><path d="M5 29h11"/></>;break;
    case "WORLD_MAP": body=<><circle cx="17" cy="17" r="12"/><ellipse cx="17" cy="17" rx="5.5" ry="12"/><path d="M5 17h24M8 10h18M8 24h18"/><circle cx="21" cy="12" r="2.5" fill="currentColor" stroke="none"/></>;break;
    case "SILHOUETTE": body=<><path d="m7 5 9 3 5-4 6 7-4 7 5 6-6 5-5-6-7 2-6-7 4-5Z" fill="currentColor" fillOpacity=".2"/><path d="M4 9V4h5m16 0h5v5M4 25v5h5m16 0h5v-5" opacity=".7"/></>;break;
    case "BORDER_LOGIC": body=<><path d="m17 3 13 7v14l-13 7L4 24V10Z"/><path d="M17 3v9m13-2-8 5m8 9-8-5m-5 12v-9M4 24l8-5M4 10l8 5"/><path d="m17 12 5 3v4l-5 3-5-3v-4Z" fill="currentColor" fillOpacity=".3"/></>;break;
    case "ATLAS_DISPATCH": body=<><path d="M5 27c7-10 10-2 15-11l6-8" strokeDasharray="2.5 3"/><circle cx="5" cy="27" r="2.5" fill="currentColor"/><circle cx="16" cy="21" r="3"/><path d="m21 7 9-2-2 9-3-4-4-3Z" fill="currentColor" fillOpacity=".3"/><path d="M7 11h8m-4-4v8" opacity=".65"/></>;break;
    case "SIGNAL_GARDEN": body=<><rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13.5" y="4" width="7" height="7" rx="2" fill="currentColor" fillOpacity=".25"/><rect x="23" y="4" width="7" height="7" rx="2"/><rect x="4" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2" fill="currentColor" fillOpacity=".25"/><rect x="23" y="13.5" width="7" height="7" rx="2"/><rect x="4" y="23" width="7" height="7" rx="2"/><rect x="13.5" y="23" width="7" height="7" rx="2" fill="currentColor" fillOpacity=".25"/><rect x="23" y="23" width="7" height="7" rx="2" fill="currentColor" fillOpacity=".25"/></>;break;
    case "PASSPORT_MARKET": body=<><rect x="7" y="4" width="20" height="26" rx="3" fill="currentColor" fillOpacity=".08"/><circle cx="17" cy="15" r="6"/><ellipse cx="17" cy="15" rx="2.5" ry="6"/><path d="M11 15h12M12 24h10m-8-21v-1"/></>;break;
    case "CASEBOOK": body=<><path d="M4 8h12l3 4h11v17H4Z" fill="currentColor" fillOpacity=".12"/><path d="M9 18h8m-8 5h6"/><circle cx="23" cy="18" r="5" fill="none"/><path d="m26.5 21.5 4 4"/></>;break;
    case "SPLIT_DECISION": body=<><path d="M17 5v24M4 10h9v12H4zm17 0h9v12h-9z" strokeWidth="1.5"/><path d="m6.5 15.5 2 2 3-4m12.5 3h4" strokeWidth="1.8"/><circle cx="17" cy="5" r="2" fill="currentColor"/></>;break;
    case "DAILY_CIRCUIT": body=<><rect x="5" y="6" width="24" height="23" rx="3"/><path d="M5 12h24M11 3v6m12-6v6"/><circle cx="11" cy="19" r="2" fill="currentColor"/><circle cx="17" cy="19" r="2"/><circle cx="23" cy="19" r="2"/><path d="M11 25h12"/></>;break;
    case "SKETCH_RELAY": body=<><path d="m6 26 4-10 14-12 6 6-14 14-10 4Z"/><path d="m21 7 6 6M6 26l5 1"/></>;break;
    case "ROOM_SERVICE": body=<><path d="M5 25h24M7 23a10 10 0 0 1 20 0m-10-13V7m-3 0h6"/><path d="M8 29h18"/></>;break;
    case "SNAPSHOT_SWITCH": body=<><rect x="4" y="7" width="26" height="20" rx="3"/><path d="m4 22 8-7 6 5 4-3 8 5"/><circle cx="23" cy="12" r="2"/></>;break;
    case "COURT_OF_NONSENSE": body=<><path d="M17 4v25M5 8h24M9 8 3 20h12L9 8Zm16 0-6 12h12L25 8ZM10 29h14"/></>;break;
    case "MIDNIGHT_MUSEUM": body=<><path d="m4 11 13-8 13 8ZM7 13v13m7-13v13m6-13v13m7-13v13M4 28h26"/><circle cx="17" cy="9" r="2"/></>;break;
    case "GHOSTLIGHT_HOTEL": body=<><path d="M7 26V13a10 10 0 0 1 20 0v13l-5-3-5 3-5-3Z"/><circle cx="13" cy="14" r="1.6" fill="currentColor"/><circle cx="21" cy="14" r="1.6" fill="currentColor"/></>;break;
    case "CRITTER_COUTURE": body=<><path d="m5 10 7-5 5 5 5-5 7 5-4 7-3-3v16H12V14l-3 3Z"/><path d="M17 16v8m-3-4h6"/></>;break;
    case "TUMBLEWOOD": body=<><path d="M17 29V15m-6 14h12"/><path d="M17 4c-9 0-10 13-3 15 3 4 13 0 13-6C27 8 22 4 17 4Z" fill="currentColor" fillOpacity=".18"/><path d="M4 29h26"/></>;break;
    case "CLOUDHOP_CREW": body=<><path d="M5 21a6 6 0 0 1 8-6 7 7 0 0 1 13 2 5 5 0 0 1 0 10H9a5 5 0 0 1-4-6Z"/><path d="m13 10 4-6 4 6M17 4v14"/></>;break;
  }
  return <svg viewBox="0 0 34 34" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{body}</svg>
}
export function ModeBadge({mode, size="normal"}:{mode:string;size?:"normal"|"small"|"large"}) {
  const {hue}=modeVisual(mode);
  return <span aria-hidden="true" className={`bw-mode-mark bw-mode-mark-${size}`} style={{"--mode-hue":hue} as CSSProperties}><Mark mode={modeKey(mode)}/></span>;
}
