import { useId } from "react";
import { AVATAR_DECORATION_PRESETS } from "@/constants/profileDecorations";

// These palettes and insignia are original vector artwork. IDs are unchanged so
// an existing profile gets the new appearance without any data migration.
const PALETTES: Record<string, [string, string, string]> = {
  rain: ["#d1e9ff", "#629dc4", "#243b64"], fire: ["#fff1b2", "#ff9051", "#9f342f"],
  flowers: ["#fff6bf", "#ef7c9f", "#4e8d70"], cherry_blossom: ["#ffd9db", "#e68f9d", "#824f60"],
  cute: ["#ffe7f5", "#ec91c8", "#9e5789"], snow: ["#f2fcff", "#9cc9e9", "#4f7a9c"],
  butterflies: ["#ddf4fb", "#a69ce9", "#6450ab"], strawberries: ["#ffe6b1", "#f16b71", "#50856b"],
  mangos: ["#fff0b9", "#f5b43f", "#d1713c"], citrus: ["#fff1b3", "#efa84b", "#b45b2b"],
  grapes: ["#f2dcff", "#b58be3", "#63518e"], watermelon: ["#fff6d8", "#ea7280", "#438d77"],
  cats: ["#ffe4bd", "#dd9d72", "#735747"], dogs: ["#fff0d0", "#b69466", "#665343"],
  pandas: ["#f9f9f4", "#c4d4ce", "#455b61"], foxes: ["#ffe1a4", "#ec8a52", "#78402d"],
  dragons: ["#eff7cc", "#68ce9e", "#216b59"], anime: ["#fff4dc", "#e89cfc", "#675fd1"],
  music: ["#d6fff7", "#75bfc9", "#386b9d"], music_notes: ["#f7dbff", "#ca91e5", "#7255aa"],
  gaming: ["#d0ffe7", "#56d4c4", "#436bba"], fireworks: ["#fff0b1", "#e999ce", "#676fc9"],
  autumn_leaves: ["#fff0b9", "#e79d4f", "#9d4935"], mountains: ["#eff5e9", "#9aaec1", "#425f75"],
  cake: ["#fff0c2", "#f2a5ba", "#a66e78"], dessert: ["#fff2cf", "#e8af84", "#946859"],
  moon: ["#fff4ce", "#a5b7e5", "#55648d"], sun: ["#fff6b6", "#efb447", "#ca6942"],
  stars: ["#fff7cd", "#d9b96c", "#87734a"], starry_night: ["#ece8ff", "#98ade9", "#394c86"],
  clouds: ["#fffdf3", "#a8cee4", "#6c92ae"], lightning: ["#fff7b5", "#9deaf5", "#4169a2"],
  hearts: ["#ffe0db", "#e97896", "#a5496c"], bubbles: ["#f0ffff", "#8fddd8", "#638caf"],
  sakura: ["#fff0e9", "#e4a1cc", "#8470a3"], neon_arcade: ["#f4edff", "#cf83ef", "#488bc6"],
  ocean: ["#ddfff5", "#65bcc8", "#2b719d"], forest: ["#f5f3ac", "#8cbe77", "#32664d"],
  planets: ["#fff1d1", "#a89ce1", "#575789"], birds: ["#fff8e7", "#a6c7b3", "#637e9f"],
};

function Star({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return <path transform={`translate(${x} ${y}) scale(${scale})`} d="M0 -8 2 -2 8 0 2 2 0 8 -2 2 -8 0 -2 -2Z" fill="currentColor" />;
}
function Flower({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`}><path d="M0-9C7-11 9-4 5-1C14 0 10 8 3 6C1 14-7 11-6 4C-14 3-13-5-5-5C-5-12-1-15 0-9Z" fill="var(--cosmetic-mid)" stroke="currentColor" strokeWidth=".9"/><circle r="2.6" fill="currentColor"/></g>;
}

function Insignia({ presetId }: { presetId: string }) {
  const vibe = AVATAR_DECORATION_PRESETS.find(p => p.id === presetId)?.vibe;
  switch (presetId) {
    case "moon": return <><path d="M25 8a13 13 0 1 0 12 20A12 12 0 0 1 25 8Z" fill="currentColor"/><Star x={37} y={14} scale={.65}/><Star x={98} y={91}/><Star x={88} y={105} scale={.5}/></>;
    case "sun": return <><circle cx="22" cy="22" r="8" fill="currentColor"/>{[0,45,90,135,180,225,270,315].map(a=><path key={a} d="M22 8v4" transform={`rotate(${a} 22 22)`} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>)}<Star x={99} y={97}/></>;
    case "planets": return <><ellipse cx="22" cy="23" rx="17" ry="5" fill="none" stroke="currentColor" transform="rotate(-28 22 23)" strokeWidth="2"/><circle cx="22" cy="23" r="9" fill="var(--cosmetic-mid)" stroke="currentColor"/><path d="M7 31Q22 27 37 15" fill="none" stroke="currentColor" strokeWidth="2"/><Star x={102} y={90} scale={.7}/><circle cx="92" cy="103" r="4" fill="currentColor"/></>;
    case "lightning": return <><path d="M25 8 12 25h12l-5 16 18-22H24Z" fill="currentColor" stroke="var(--cosmetic-dark)" strokeWidth="1.2"/><path d="M105 84 91 99h9l-6 13 16-18h-9Z" fill="var(--cosmetic-mid)" stroke="currentColor"/></>;
    case "fire": return <><path d="M12 38C1 19 22 19 19 5c12 7 14 16 11 22 5-2 8-8 8-12 7 11 3 24-9 28Z" fill="var(--cosmetic-dark)" stroke="var(--cosmetic-mid)" strokeWidth="1.8"/><path d="M21 37c-5-9 8-11 6-20 9 8 11 16 3 23Z" fill="currentColor"/><path d="M87 104Q80 90 94 80c-1 8 3 11 5 11q4-4 4-9 13 20-8 26Z" fill="var(--cosmetic-mid)" stroke="currentColor"/></>;
    case "rain": return <g fill="none" stroke="currentColor" strokeLinecap="round"><path d="m18 8-8 15m17-10-9 17m17-9-8 16m65 43-10 16m19-7-10 17m19-8-7 14" strokeWidth="2.5"/><path d="M8 26h10m1 7h8m65 68h8" opacity=".65"/></g>;
    case "snow": return <>{[[20,21,1],[97,97,.85]].map(([x,y,s],i)=><g key={i} transform={`translate(${x} ${y}) scale(${s})`} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">{[0,60,120,180,240,300].map(a=><path key={a} d="M0 0V-12m-4 4 4 4 4-4" transform={`rotate(${a})`}/>)}</g>)}</>;
    case "mountains": return <><path d="M6 31 18 10l9 8 6-5 10 21Z" fill="var(--cosmetic-dark)" stroke="currentColor" strokeWidth="1.2"/><path d="m12 21 6-11 9 8-6-1-3 4-3-3ZM84 100l13-17 12 18-12-6-5 6Z" fill="currentColor"/></>;
    case "birds": return <g fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M8 18q12-6 16 8 3-14 15-17M84 96q13-9 17 4 1-11 13-14"/><path d="M12 31q4-6 8 0" opacity=".6"/></g>;
    case "clouds": return <><path d="M7 28c-2-6 3-11 9-11 0-12 22-13 22 1 11 0 10 15 0 15H13Z" fill="var(--cosmetic-mid)" stroke="currentColor" strokeWidth="1.4"/><path d="M82 101c0-8 8-11 13-7 4-12 17-6 17 1 6 8-2 12-8 12H90Z" fill="currentColor"/></>;
    case "ocean": return <g fill="none" strokeLinecap="round"><path d="M6 30Q15 12 29 12Q42 13 36 24q-4 5-10 0 5 9 15 8M84 101q8-17 18-17t11 18" stroke="var(--cosmetic-mid)" strokeWidth="5"/><path d="M6 26Q15 8 29 12M83 98q9-17 18-17t12 17" stroke="currentColor" strokeWidth="1.8"/></g>;
    case "butterflies": return <g fill="var(--cosmetic-mid)" stroke="currentColor" strokeWidth="1.2"><path d="M23 27C-1 19 9 2 21 14l4 8c3-18 21-18 17-4-2 5-8 8-15 9 14 3 12 16 3 11l-5-8c-4 17-16 11-12 4Z"/><path d="M98 98c-13-21-22-2 0 2-14 8 3 14 3 2 13 14 20-6 2-3 9-15-5-16-5-1Z"/></g>;
    case "cats": return <><path d="m10 24 2-17 13 11 13-8 1 20-12-8-6 2Z" fill="var(--cosmetic-mid)" stroke="currentColor" strokeWidth="1.3"/><path d="m15 14 6 7m13-3-6 5" stroke="currentColor" strokeWidth="2"/><path d="M87 102c0-9 12-14 15-5 1-6 11-6 12 1 1 11-25 16-27 4Z" fill="var(--cosmetic-mid)"/><circle cx="94" cy="87" r="4" fill="currentColor"/><circle cx="107" cy="87" r="4" fill="currentColor"/></>;
    case "dogs": return <><path d="M10 15Q8 5 18 8l9 13q0-15 13-10l-2 23Q28 41 20 24 6 40 8 27Z" fill="var(--cosmetic-dark)" stroke="currentColor" strokeWidth="1.5"/><path d="M87 92q-6-6-10 0t4 9l17 0q8 9 11 2t-4-8q6-7-1-8l-7 5Z" fill="currentColor" transform="rotate(-24 95 96)"/></>;
    case "pandas": return <><circle cx="14" cy="13" r="10" fill="var(--cosmetic-dark)" stroke="currentColor" strokeWidth="1.5"/><circle cx="34" cy="20" r="9" fill="var(--cosmetic-dark)" stroke="currentColor" strokeWidth="1.5"/><path d="M86 108q9-17 24-22m-12 10-6-8m9 4 8 1" stroke="var(--cosmetic-mid)" strokeWidth="3" strokeLinecap="round"/></>;
    case "foxes": return <><path d="M7 9 23 21 38 10 39 27 23 36 8 26Z" fill="var(--cosmetic-mid)" stroke="currentColor" strokeWidth="1.4"/><path d="m11 24 12 12 12-12-12 4Z" fill="currentColor"/><path d="M87 107q20 1 16-18 17 12 2 24Z" fill="var(--cosmetic-mid)" stroke="currentColor" strokeWidth="1.5"/></>;
    case "fireworks": return <g stroke="currentColor" strokeLinecap="round">{[[23,20,1],[98,96,.85]].map(([x,y,s],i)=><g key={i} transform={`translate(${x} ${y}) scale(${s})`}>{[0,45,90,135,180,225,270,315].map(a=><path key={a} transform={`rotate(${a})`} d="M0-4 0-12m0-4v-2" strokeWidth="2"/>)}</g>)}</g>;
    case "dragons": return <><path d="M7 31 12 8l12 11 11-9-5 15 10 5-14 2-7 10 1-14Z" fill="var(--cosmetic-dark)" stroke="currentColor" strokeWidth="1.8"/><path d="M10 22 19 16l4 7 8-4" fill="none" stroke="var(--cosmetic-mid)" strokeWidth="2"/><path d="M85 104 91 85l5 11 6-7 3 11 10 2-17 11Z" fill="var(--cosmetic-mid)" stroke="currentColor"/></>;
  }
  if (vibe === "petals") return <><Flower x={20} y={20}/><Flower x={33} y={13} scale={.62}/><Flower x={99} y={98}/><Flower x={86} y={105} scale={.57}/></>;
  if (vibe === "hearts") return <g fill="var(--cosmetic-mid)" stroke="currentColor" strokeWidth="1.2"><path d="M23 34C-10 14 17 3 23 17 30 3 53 14 23 34Z"/><path d="M96 108c-24-15-5-26 0-14 7-10 26 0 0 14Z"/></g>;
  if (vibe === "notes") return <g fill="currentColor"><path d="M16 15 36 9v19c-9 8-18-2-4-6V15l-12 4v13c-9 10-20-1-4-6Z"/><path d="M98 84v17c-10 8-18-2-4-5V83l15-5v6Z"/></g>;
  if (vibe === "leaves") return <g fill="var(--cosmetic-mid)" stroke="currentColor" strokeWidth="1"><path d="M12 9Q39 11 29 31 6 36 12 9ZM83 92Q110 76 112 106 92 114 83 92Z"/><path fill="none" d="m14 14 23 24m69 63-19-10"/></g>;
  if (vibe === "animals") return <g fill="var(--cosmetic-mid)" stroke="currentColor" strokeWidth="1.3"><path d="M8 29 12 7l14 10 12-8 1 24-15 7Z"/><path d="m10 15 8 6m16-7-5 7" fill="none"/><path d="M86 102c-1-9 9-15 13-8 5-7 15 0 11 8-4 8-20 10-24 0Z"/><circle cx="94" cy="86" r="3"/><circle cx="106" cy="86" r="3"/></g>;
  if (vibe === "fruit") return <g fill="var(--cosmetic-mid)" stroke="currentColor" strokeWidth="1.4"><path d={presetId==="watermelon"?"M6 14Q24 39 42 14Z":presetId==="mangos"?"M12 15Q30 1 36 17Q40 40 15 38Q4 34 12 15Z":presetId==="grapes"?"M24 11c-18-8-21 14-10 14-8 13 8 20 14 9 16 5 22-18 9-19Z":"M24 13C8 3 4 17 12 31 19 46 29 38 37 24 44 9 30 8 24 13Z"}/><path d="M24 14 19 7m4 6q4-9 12-6" fill="none" strokeWidth="2"/><path d="M88 92q10-13 20 0 12 15-10 18-18-1-10-18Z"/></g>;
  if (vibe === "sweet") return <><path d="M10 15h29l-4 22H14Z" fill="var(--cosmetic-mid)" stroke="currentColor"/><path d="M10 15q5-9 11-5 10-9 18 5v5q-9 7-15 0-7 7-14 0Z" fill="currentColor"/><path d="M83 102 97 84l16 18Z" fill="var(--cosmetic-mid)" stroke="currentColor"/><path d="M91 100h15" stroke="currentColor" strokeWidth="2"/></>;
  if (vibe === "bubbles") return <g fill="var(--cosmetic-mid)" fillOpacity=".2" stroke="currentColor"><circle cx="20" cy="20" r="11"/><circle cx="33" cy="8" r="4"/><path d="M13 19q1-5 5-6" fill="none" strokeWidth="1.8"/><circle cx="98" cy="98" r="10"/><circle cx="112" cy="85" r="5"/></g>;
  if (["gaming","neon_arcade"].includes(presetId)) return <g fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round"><path d="M8 27V9h19M8 17h12v16h12V21h8M86 109h24V85m-10 1v12h-14"/><path stroke="var(--cosmetic-mid)" d="M14 13h9m10 17h7m56 65h8"/></g>;
  return <><Star x={22} y={22} scale={1.45}/><Star x={38} y={10} scale={.64}/><Star x={99} y={97} scale={1.2}/><Star x={85} y={111} scale={.5}/><path d="M7 38 15 30m91 41 5-9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></>;
}

export function getCosmeticPalette(presetId: string) {
  return PALETTES[presetId] ?? null;
}

export function AvatarCosmetic({ presetId, animate = false }: { presetId: string; animate?: boolean }) {
  const id = useId();
  const palette = getCosmeticPalette(presetId);
  if (!palette) return null;
  const [light, mid, dark] = palette;
  const vibe = AVATAR_DECORATION_PRESETS.find(p => p.id === presetId)?.vibe;
  const cosmic = vibe === "cosmic" || presetId === "fireworks";
  const organic = vibe === "petals" || vibe === "leaves" || vibe === "animals" || vibe === "butterflies";
  const electronic = presetId === "gaming" || presetId === "neon_arcade" || presetId === "lightning";
  return <svg className={`bw-cosmetic-frame${animate ? " is-animated" : ""}`} aria-hidden="true" focusable="false" viewBox="0 0 120 120" fill="none" style={{ color: light, "--cosmetic-mid": mid, "--cosmetic-dark": dark } as React.CSSProperties}>
    <defs><linearGradient id={id} x1="10" y1="10" x2="110" y2="110" gradientUnits="userSpaceOnUse"><stop stopColor={light}/><stop offset=".45" stopColor={mid}/><stop offset=".7" stopColor={dark}/><stop offset="1" stopColor={light}/></linearGradient></defs>
    <circle cx="60" cy="60" r="51" stroke={dark} strokeWidth="7" opacity=".92"/>
    <circle cx="60" cy="60" r="51" stroke={`url(#${id})`} strokeWidth="3.2"/>
    {cosmic ? <g stroke={mid} fill="none" opacity=".82"><path d="M12 57C-2 84 22 115 74 110M46 8C95 0 124 31 107 67" strokeWidth="1.3"/><path d="M18 46 13 53m89 17 6-5" strokeWidth="2.1" strokeLinecap="round"/></g>
      : organic ? <g stroke={mid} strokeWidth="1.9" fill="none"><path d="M14 44Q6 64 18 83T44 108M75 12Q98 13 107 36T110 73"/><path d="M13 60q-7-4-8-11M18 83q-8-1-10-10M96 25q7 1 10 8M109 47q8 4 7 10"/></g>
      : electronic ? <g stroke={mid} strokeWidth="1.6" fill="none"><path d="M38 5H80L91 16M115 38V80L104 91M82 115H40L29 104M5 82V40L16 29"/><path d="m49 5 5 5m61 38-5 4m-39 62-5-4m-61-37 5-4"/></g>
      : vibe === "waves" || vibe === "bubbles" || vibe === "clouds" || vibe === "raindrops" ? <path stroke={mid} strokeWidth="1.7" d="M8 48Q1 65 11 83T42 112M78 9Q96 7 106 30T112 70" strokeLinecap="round"/>
      : <circle cx="60" cy="60" r="55" stroke={mid} strokeWidth=".9" strokeDasharray="35 10 7 11" opacity=".8"/>}
    <path className="bw-cosmetic-sheen" d="M59 9A51 51 0 0 1 107 42M9 60a51 51 0 0 0 29 46" stroke={light} strokeWidth="2" strokeLinecap="round"/>
    <Insignia presetId={presetId}/>
  </svg>;
}
