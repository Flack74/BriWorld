import { memo, useId, type ReactNode, type KeyboardEvent } from 'react';
import { EXTRA_SNAPSHOT_VARIANTS, ExtraSnapshotProp, ExtraSnapshotBackdrop, EXTRA_SCENE_PALETTES, type ExtraSceneName } from './SnapshotSwitchExtraArt';

export type SnapshotProp = { id: string; label: string; variant: number };
export const SNAPSHOT_SCENES=['observatory','market','greenhouse','workshop','library','bakery','musicroom','campground'] as const;
export type SceneName = typeof SNAPSHOT_SCENES[number];
export function isSnapshotScene(name: unknown): name is SceneName { return typeof name==='string' && (SNAPSHOT_SCENES as readonly string[]).includes(name); }

// Each alternative changes shape, count, orientation or pattern in addition to
// colour. Names also supply an equivalent clue for assistive technology.
export const SNAPSHOT_VARIANTS: Record<string, [string, string, string]> = {
  moon: ['Crescent moon', 'Half moon', 'Full moon'],
  telescope: ['Telescope pointing left', 'Telescope pointing up', 'Telescope pointing right'],
  globe: ['Ringed planet', 'Cratered planet', 'Striped planet'],
  books: ['Two tall books', 'Three stacked books', 'Four upright books'],
  thermos: ['Tall flask', 'Round flask', 'Cup with a lid'],
  star: ['Triangle constellation', 'Cross constellation', 'Circle constellation'],
  chest: ['Closed wooden chest', 'Open wooden chest', 'Two stacked crates'],
  clock: ['Round clock', 'Square clock', 'Hexagon clock'],
  lantern: ['Square lantern', 'Dome lantern', 'Round lantern'],
  fruit: ['Apples in a basket', 'Pears in a basket', 'Oranges in a basket'],
  flowers: ['Tulips', 'Daisies', 'Sunflowers'],
  bird: ['Crested bird', 'Round owl', 'Long-legged, long-billed bird'],
  jug: ['Tall handled jug', 'Round handled jug', 'Stout teapot'],
  rug: ['Diamond-patterned rug', 'Striped rug', 'Checkerboard rug'],
  packages: ['One wrapped parcel', 'Two stacked parcels', 'Three small parcels'],
  sign: ['Cup symbol', 'Star symbol', 'Leaf symbol'],
  plant: ['Broad-leaf plant', 'Fern fronds', 'Flowering plant'],
  cactus: ['Barrel cactus', 'Tall branching cactus', 'Flowering cactus'],
  watering: ['Classic watering can', 'Tall watering can', 'Twin-spout watering can'],
  butterfly: ['Rounded-wing butterfly', 'Pointed-wing butterfly', 'Spotted butterfly'],
  boots: ['Two tall boots', 'Two short boots', 'Single striped boot'],
  mushrooms: ['Two mushrooms', 'Three mushrooms', 'Five mushrooms'],
  pots: ['One flowerpot', 'Two flowerpots', 'Three flowerpots'],
  tools: ['Hand shovel', 'Garden rake', 'Pruning shears'],
  ship: ['Ship with one sail', 'Ship with two sails', 'Ship with three sails'],
  compass: ['Round compass', 'Square compass', 'Hexagonal compass'],
  buoys: ['One buoy', 'Two buoys', 'Three buoys'],
  fish: ['Single blue fish', 'Pair of fish', 'Long orange fish facing left'],
  rope: ['Round rope coil', 'Figure-eight rope', 'Knotted rope'],
  bottle: ['Upright message bottle', 'Horizontal message bottle', 'Tall thin message bottle'],
  anchor: ['Round-fluke anchor', 'Arrow-fluke anchor', 'Three-pronged anchor'],
  flag: ['Triangular pennant', 'Square flag', 'Swallowtail flag'],
  ...EXTRA_SNAPSHOT_VARIANTS,
};

const INK = '#213f46';
const IVORY = '#f4e7c8';
const GOLD = '#e9b466';
const CORAL = '#d97d59';
const MINT = '#8cbe9e';
const BLUE = '#71a1b8';
const PURPLE = '#b293c0';
const PALE = '#d9e4ca';
const PIGMENTS = [CORAL, MINT, BLUE];

function Wood({ x, y, w = 400, h = 22, color = '#b1825a' }: { x: number; y: number; w?: number; h?: number; color?: string }) {
  return <g>
    <path d={`M${x} ${y}h${w}l-12 ${h}h-${w-24}Z`} fill={color} stroke={INK} strokeWidth="3"/>
    <path d={`M${x+17} ${y+5}h${w-34}M${x+25} ${y+h-5}h${w-50}`} stroke="#ffffff" opacity=".14" fill="none" strokeWidth="2"/>
    <path d={`M${x+33} ${y+h}v38l12-38m${w-66} 0v38l-12-38`} fill="#755c49" stroke={INK} strokeWidth="2.5"/>
  </g>;
}
function Stars({ x, y, count = 14, spreadX = 310, spreadY = 145, color = '#f7d595' }: { x: number; y: number; count?: number; spreadX?: number; spreadY?: number; color?: string }) {
  return <g>{Array.from({length: count}, (_, i) => {
    const a = x + (i * 97 + 17) % spreadX, b = y + (i * 61 + 43) % spreadY;
    return i % 4 === 0 ? <path key={i} d={`M${a-8} ${b}h16m-8-8v16`} stroke={color} strokeWidth="2" strokeLinecap="round" opacity=".8"/> : <circle key={i} cx={a} cy={b} r={i % 3 === 0 ? 3 : 1.7} fill={color} opacity=".8"/>;
  })}</g>;
}
function Frame({ x, y, w = 190, h = 120, fill = '#274c5a', border = '#c39a68', children }: { x: number; y: number; w?: number; h?: number; fill?: string; border?: string; children?: ReactNode }) {
  return <g><rect x={x-9} y={y-9} width={w+18} height={h+18} rx="9" fill={border} stroke={INK} strokeWidth="3"/><rect x={x} y={y} width={w} height={h} rx="4" fill={fill} stroke={INK} strokeWidth="2"/>{children}</g>;
}
function PlantSilhouette({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`} opacity=".32" stroke="#244a3a" strokeWidth="3"><path d="M-38 3h76l-12 49h-49Z" fill="#abc29a"/><path d="M0 4q-2-60-32-100M0 4Q20-51 41-87M0-10Q-5-45 2-112" fill="none" strokeWidth="5"/><path d="M-10-40q-57-8-53-49 39-6 53 49M10-32q55-3 60-42-39-11-60 42M0-68q-24-30 1-61 28 35-1 61" fill="#426d52"/></g>;
}
const SceneBackdrop = memo(function SceneBackdrop({ scene, uid }: { scene: SceneName; uid: string }) {
  const extraPalette = EXTRA_SCENE_PALETTES[scene as ExtraSceneName];
  const defs = <defs>
    <linearGradient id={uid+'wall'} x1="0" y1="0" x2="0" y2="1">
      {extraPalette ? <><stop stopColor={extraPalette[0]}/><stop offset="1" stopColor={extraPalette[1]}/></> : scene === 'observatory' ? <><stop stopColor="#235066"/><stop offset="1" stopColor="#487a87"/></> : scene === 'market' ? <><stop stopColor="#a7625e"/><stop offset="1" stopColor="#dca477"/></> : scene === 'greenhouse' ? <><stop stopColor="#9cb69a"/><stop offset="1" stopColor="#c9d7ad"/></> : <><stop stopColor="#3e7483"/><stop offset="1" stopColor="#8ca7a1"/></>}
    </linearGradient>
    <linearGradient id={uid+'floor'} x1="0" y1="0" x2="0" y2="1"><stop stopColor={scene === 'market' ? '#9f805d' : '#9a8d76'}/><stop offset="1" stopColor={scene === 'market' ? '#584945' : '#5c6860'}/></linearGradient>
    <linearGradient id={uid+'lit'} x1="0" y1="0" x2="1" y2=".7"><stop stopColor="#fff1c7" stopOpacity=".35"/><stop offset="1" stopColor="#fff0cb" stopOpacity="0"/></linearGradient>
    <radialGradient id={uid+'vignette'} cx=".5" cy=".42" r=".75"><stop offset=".48" stopColor="#122f38" stopOpacity="0"/><stop offset="1" stopColor="#172d32" stopOpacity=".32"/></radialGradient>
    <linearGradient id={uid+'beam'} x1="0" y1="0" x2=".8" y2="1"><stop stopColor="#fff0c8" stopOpacity=".23"/><stop offset="1" stopColor="#fff0c8" stopOpacity="0"/></linearGradient>
    <pattern id={uid+'grain'} width="35" height="35" patternUnits="userSpaceOnUse"><path d="M3 8h7m18 12h3M15 31h5" stroke="#fff5d1" strokeWidth=".8" opacity=".26"/><circle cx="4" cy="29" r=".9" fill="#1c3838" opacity=".2"/></pattern>
  </defs>;
  const floor = <g><rect y="575" width="1280" height="145" fill={`url(#${uid}floor)`}/>{Array.from({length: 9}, (_, i) => <path key={i} d={`M${640+(i-4)*110} 575L${640+(i-4)*260} 720`} stroke="#344642" strokeWidth="3" opacity=".24"/>)}<path d="M0 622h1280m0 48H0" stroke="#344642" strokeWidth="2.5" opacity=".24"/><path d="M0 575h1280" stroke="#2a4846" strokeWidth="4"/></g>;
  let setting: ReactNode;
  switch (scene) {
    case 'observatory':
      setting = <g>
        <path d="M50 0h1180v410Q640 260 50 410Z" fill="#274e60" opacity=".56"/>
        <path d="M78 0v400M1202 0v400" stroke="#234b58" strokeWidth="18"/>
        <path d="M125 25Q640-97 1155 25" fill="none" stroke="#9baaa1" strokeWidth="4" opacity=".66"/>
        <path d="M328 244V82Q640-164 952 82v162Z" fill="#e2b778" stroke={INK} strokeWidth="7"/>
        <path d="M344 228V91Q640-143 936 91v137Z" fill="#172c4d" stroke={INK} strokeWidth="5"/>
        <Stars x={350} y={55} spreadX={565} spreadY={162} count={35}/>
        <path d="M357 195q110-57 220 0t220-5 129-9" fill="none" stroke="#90b5c5" strokeWidth="4" opacity=".4"/>
        <path d="M640 15v213M344 138h592" stroke="#b69c73" strokeWidth="7"/>
        <Frame x={53} y={42} w={155} h={107}><path d="M70 128l120-66m-66 9L88 111m28-46l73 48" stroke="#93bacc" strokeWidth="1.5"/><Stars x={73} y={54} count={12} spreadX={110} spreadY={82}/></Frame>
        <Frame x={1068} y={42} w={155} h={107}><circle cx="1145" cy="94" r="39" fill="none" stroke="#dac994" strokeWidth="1.5"/><circle cx="1145" cy="94" r="26" fill="none" stroke="#dac994" strokeWidth="1.5"/><path d="M1145 57v74m-35-37h70m-63-25 56 48" stroke="#dac994" strokeWidth="1.5"/><circle cx="1160" cy="79" r="5" fill="#f9d98b"/></Frame>
        <Wood x={43} y={300} w={1194} color="#a87f60"/>
        <path d="M50 366h1180v227H50Z" fill="#476263" stroke="#23454c" strokeWidth="6"/>
        <path d="M68 383h1144v197H68Z" fill="#5f7770" stroke="#a18c73" strokeWidth="3"/>
        <path d="M94 399h1092v162H94Z" fill="none" stroke="#354e4d" strokeWidth="2"/>
        <Wood x={40} y={595} w={1200} color="#b59269"/>
        <path d="M93 624h1094v85H93Z" fill="#705e4d" stroke={INK} strokeWidth="3"/>
        {Array.from({length:4},(_,i)=><g key={i}><rect x={108+i*272} y="640" width="250" height="53" rx="6" fill="#937b5a" stroke="#384b45" strokeWidth="2"/><path d={`M${207+i*272} 651h52`} stroke="#e0c296" strokeWidth="5" strokeLinecap="round"/></g>)}
      </g>; break;
    case 'market':
      setting = <g>
        <path d="M22 0h1236v100L1115 135 970 90 825 135 680 90 535 135 390 90 245 135 100 90 22 108Z" fill="#f1bc7a" stroke={INK} strokeWidth="4"/>
        {Array.from({length:9},(_,i)=><path key={i} d={`M${22+i*139} 0h67l10 93-43 29-45-28Z`} fill={i%2===0?'#9e4e54':'#bd735c'} opacity=".78"/>)}
        <path d="M55 133v432m1170-432v432" stroke="#5e4c48" strokeWidth="12"/>
        <path d="M80 141q540 62 1120-10" fill="none" stroke="#744e44" strokeWidth="3"/>
        {Array.from({length:13},(_,i)=><path key={i} d={`M${97+i*88} ${154+8*Math.sin(i/2)}l9 24 10-23`} fill={i%3===0?'#e9bd76':i%3===1?'#5a897c':'#9e5164'} stroke="#604b47" strokeWidth="1.2"/>)}
        <rect x="111" y="192" width="1058" height="394" rx="18" fill="#ad795c" opacity=".31"/>
        <path d="M68 310h1144l-15 21H83Z" fill="#ce9e6d" stroke={INK} strokeWidth="4"/>
        <path d="M95 340h1090v241H95Z" fill="#c59773" stroke="#795a4d" strokeWidth="4"/>
        <path d="M117 356h1045v205H117Z" fill="#e0ae7e" stroke="#9c7358" strokeWidth="2"/>
        {Array.from({length:15},(_,i)=><path key={i} d={`M${131+i*72} 357v203`} stroke="#926a53" strokeWidth="1.5" opacity=".33"/>)}
        <Wood x={50} y={595} w={1180} color="#d0a375"/>
        <path d="M76 623h1128v87H76Z" fill="#9f735d" stroke="#4d5348" strokeWidth="3"/>
        {Array.from({length:4},(_,i)=><g key={i}><rect x={94+i*278} y="637" width="257" height="55" rx="5" fill="#c4946a" stroke="#725d4c" strokeWidth="2"/><path d={`M${111+i*278} 658h223`} stroke="#e0b88a" strokeWidth="2"/></g>)}
      </g>; break;
    case 'greenhouse':
      setting = <g>
        <path d="M60 400V130Q640-110 1220 130v270" fill="#e9e3b9" stroke="#587a63" strokeWidth="8"/>
        <path d="M75 135Q640-90 1205 135" fill="none" stroke="#7f9c77" strokeWidth="5"/>
        {Array.from({length:8},(_,i)=><path key={i} d={`M${85+i*158} ${118-68*Math.sin(i*Math.PI/7)}V390`} stroke="#749578" strokeWidth="5" opacity=".75"/>)}
        <path d="M75 160h1130m-1130 80h1130m-1130 81h1130" stroke="#7f9c77" strokeWidth="4" opacity=".7"/>
        <g fill="#7ba57c" opacity=".46"><path d="M85 291q140-90 270-20t250 0 270 15 330-29v130H85Z"/><path d="M75 324q220-89 415 14t365-7 350-39v97H75Z" fill="#78966b"/></g>
        <path d="M90 160Q240 88 360 143L965 604 807 615Z" fill={`url(#${uid}lit)`}/>
        <PlantSilhouette x={84} y={281} scale={1.1}/><PlantSilhouette x={1200} y={281} scale={.85}/>
        <Wood x={42} y={313} w={1196} color="#b19366"/>
        <path d="M76 347h1128v240H76Z" fill="#a3b190" stroke="#658065" strokeWidth="5"/>
        <path d="M94 363h1092v208H94Z" fill="#bec9a2" stroke="#899a79" strokeWidth="3"/>
        <path d="M112 371h1056v192" fill="none" stroke="#ebdfbd" strokeWidth="2.5"/>
        <Wood x={40} y={595} w={1200} color="#bfa579"/>
        <path d="M90 625h1100v80H90Z" fill="#8a8264" stroke="#54634e" strokeWidth="3"/>
        {Array.from({length:5},(_,i)=><g key={i}><rect x={103+i*218} y="643" width="195" height="49" rx="5" fill="#ada783" stroke="#66745b" strokeWidth="2"/><circle cx={200+i*218} cy="654" r="4" fill="#ecdb9d"/></g>)}
      </g>; break;
    case 'library':case 'bakery':case 'musicroom':case 'campground':
      setting = <ExtraSnapshotBackdrop scene={scene}/>; break;
    default:
      setting = <g>
        <path d="M0 65h1280m-1280 57h1280m-1280 56h1280m-1280 57h1280m-1280 57h1280m-1280 57h1280" stroke="#2b5664" strokeWidth="3" opacity=".43"/>
        <Frame x={390} y={27} w={500} h={178} border="#c5a06f" fill="#9ebbc0"><path d="M390 119q87-14 172 0t170 0 158-12v98H390Z" fill="#4d899a"/><path d="M390 148q80-14 180 1t155-3 165 0v59H390Z" fill="#3f7488"/><circle cx="825" cy="70" r="23" fill="#efd5a1"/><path d="M492 128l88-49 124 49-28 14H516Z" fill="#bd9370"/><path d="M597 50v78m2-74-64 68h64Zm10 13v55h54Z" fill="#f1e8ce" stroke="#6f847d" strokeWidth="2"/><path d="M400 171h480m-240-143v177" stroke="#bba77d" strokeWidth="5"/></Frame>
        <path d="M122 34q84 90 155 0m730 0q79 90 155 0" stroke="#d3ab74" strokeWidth="6" strokeLinecap="round" fill="none"/>
        {Array.from({length:4},(_,i)=><path key={i} d={`M${110+i*53} 36v41l24-21Z M${988+i*53} 36v41l24-21Z`} fill={i%2===0?'#cc8b68':'#e7c88f'} stroke="#35525b" strokeWidth="1.5"/>)}
        <Wood x={39} y={307} w={1202} color="#ac9475"/>
        <path d="M67 345h1146v244H67Z" fill="#699096" stroke="#335763" strokeWidth="5"/>
        <path d="M85 365h1110v207H85Z" fill="#80a1a0" stroke="#587d84" strokeWidth="3"/>
        <path d="M90 402h1100m-1100 45h1100m-1100 45h1100m-1100 45h1100" stroke="#527a7b" strokeWidth="2" opacity=".3"/>
        <Wood x={40} y={595} w={1200} color="#b69b7e"/>
        <path d="M76 624h1128v84H76Z" fill="#727b6b" stroke="#38525a" strokeWidth="3"/>
        {Array.from({length:4},(_,i)=><g key={i}><rect x={90+i*279} y="642" width="256" height="49" rx="5" fill="#919581" stroke="#4c625f" strokeWidth="2"/><path d={`M${197+i*279} 654h43`} stroke="#bfc1a1" strokeWidth="4" strokeLinecap="round"/></g>)}
      </g>;
  }
  return <>{defs}<rect width="1280" height="720" fill={`url(#${uid}wall)`}/>{floor}{setting}<path d="M160 0h180L940 720H690Z" fill={`url(#${uid}beam)`} pointerEvents="none"/><rect width="1280" height="720" fill={`url(#${uid}grain)`} opacity=".48" pointerEvents="none"/><rect width="1280" height="720" fill={`url(#${uid}vignette)`} pointerEvents="none"/></>;
});

function Petal({cx,cy,color,kind}: {cx:number;cy:number;color:string;kind:number}) {
  return kind===0?<g transform={`translate(${cx} ${cy})`}><path d="M-18-10q12 5 18-13 5 17 18 12 12 29-18 31-30-2-18-30Z" fill={color} stroke={INK} strokeWidth="2.5"/><path d="M0-18v34" stroke="#fff2cc" strokeOpacity=".38" strokeWidth="1.8"/></g>:<g transform={`translate(${cx} ${cy})`}>{Array.from({length:8},(_,i)=><ellipse key={i} cy="-15" rx={kind===1?7:11} ry="15" fill={color} stroke={INK} strokeWidth="1.8" transform={`rotate(${45*i})`}/>)}<circle r="11" fill={kind===1?GOLD:'#795944'} stroke={INK} strokeWidth="2.3"/></g>;
}
function Fish({ x=0,y=0,scale=1,color=BLUE,long=false }: {x?:number;y?:number;scale?:number;color?:string;long?:boolean}) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`}><path d={long?'M-37 0Q-3-28 45-15L65 0 45 15Q-3 28-37 0Z':'M-48 0Q-8-39 42-15L56 0 42 15Q-8 39-48 0Z'} fill={color}/><path d="M-42 0l-27-22v44Z" fill={color}/><path d="M2-18l12-17 9 21M3 17l14 9 7-16" fill={GOLD}/><circle cx="31" cy="-5" r="4.8" fill={IVORY}/><circle cx="32" cy="-5" r="2.3" fill={INK}/><path d="M10-14q-5 14 0 27m-14-25q-5 12 0 25" fill="none" stroke="#fff0c4" strokeWidth="2.3" opacity=".45"/></g>;
}

// SVG props are positioned on stable authored shelves. There are no arbitrary
// uploads, raster dependencies or generated answer images on the server.
// One palette per photograph, not seven gradient definitions per object.
// Thumbnail SVG roots retain their own IDs for browser-compatible references.
const SWATCHES=[IVORY,GOLD,CORAL,MINT,BLUE,PURPLE,PALE];
function tint(base:string,light:number) {
  const n=parseInt(base.slice(1),16);
  return '#'+[n>>16&255,n>>8&255,n&255].map(v=>Math.max(0,Math.min(255,Math.round(v+(light>0?255-v:v)*light))).toString(16).padStart(2,'0')).join('');
}
const PaletteDefs = memo(function PaletteDefs({uid}:{uid:string}) {
  return <defs>{SWATCHES.map(base=><linearGradient key={base} id={uid+base.slice(1)} x1="0" y1="0" x2=".89" y2="1"><stop offset="0" stopColor={tint(base,.20)}/><stop offset=".45" stopColor={base}/><stop offset="1" stopColor={tint(base,-.20)}/></linearGradient>)}</defs>;
});
// Art only changes when a prop's identity or variant changes, not each timer
// tick, selection, pin or remote player's lock.
const PropArt = memo(function PropArt({ id, v, paletteId }: { id: string; v: number; paletteId?:string }) {
  const localUid=useId().replace(/[^a-zA-Z0-9_-]/g,'p');
  const propUid=paletteId??localUid;
  const pigment=(base:string)=>`url(#${propUid}${base.slice(1)})`;
  const color=pigment(PIGMENTS[v] ?? CORAL);
  let art: ReactNode;
  switch(id){
    case 'moon': art=<g transform="translate(0 -76)">{v===0?<path d="M26-61Q-51-56-57 9-56 73 18 60-24 43-23 6-21-29 26-61Z" fill="#f8d78d"/>:v===1?<path d="M0-63A63 63 0 0 0 0 63Z" fill="#e8c98c"/>:<g><circle r="61" fill="#f5d88e"/><circle cx="-20" cy="-20" r="13" fill="#d5b576" stroke="none"/><circle cx="23" cy="22" r="17" fill="#dfc185" stroke="none"/><circle cx="31" cy="-24" r="8" fill="#d5b576" stroke="none"/></g>}<path d="M-5 63v25m-31 0h70" stroke="#d5b07a" strokeWidth="4" fill="none"/></g>;break;
    case 'telescope':art=<><path d="M0-59l-43 61m43-61 42 61m-42-61v61" stroke="#b6885c" strokeWidth="6" fill="none"/><circle cy="-63" r="13" fill="#b28b58"/><g transform={`translate(0 -68) rotate(${[-146,-82,-34][v]})`}><rect x="-55" y="-21" width="115" height="40" rx="10" fill={color}/><rect x="-72" y="-26" width="35" height="50" rx="8" fill="#e5bb79"/><rect x="42" y="-29" width="33" height="56" rx="8" fill="#f2d192"/><path d="M-22-12h45" stroke="#f4e6be" strokeWidth="3" opacity=".5"/></g></>;break;
    case 'globe':art=<><path d="M-31 4h62M0-17V4" stroke="#ba9765" strokeWidth="7"/><circle cy="-75" r="55" fill={pigment(v===0?PURPLE:v===1?BLUE:GOLD)}/>{v===0?<ellipse cy="-75" rx="82" ry="17" fill="none" stroke="#f2d8a3" strokeWidth="11" transform="rotate(-22 0 -75)"/>:v===1?<g><circle cx="-20" cy="-94" r="12" fill="#507d9b"/><circle cx="21" cy="-58" r="15" fill="#507d9b"/><circle cx="18" cy="-108" r="7" fill="#507d9b"/></g>:<g stroke="#cb7759" fill="none" strokeWidth="12"><path d="M-45-98q45 26 90 1"/><path d="M-49-76q49 29 98 0"/><path d="M-42-49q42 18 84-1"/></g>}</>;break;
    case 'books':art=<>{v===1?<g>{[0,1,2].map((_,i)=><g key={i} transform={`translate(${i%2?12:-8} ${-16-i*31}) rotate(${i===1?4:-3})`}><rect x="-79" y="-14" width="158" height="28" rx="4" fill={pigment(PIGMENTS[i])}/><path d="M-67-8h133v16H-67" fill={pigment(IVORY)}/><path d="M-55-3h112m-112 6h95" stroke="#b59c78" strokeWidth="1.5"/></g>)}</g>:Array.from({length:v===0?2:4},(_,i)=><g key={i} transform={`translate(${(i-(v===0?.5:1.5))*38} 0) rotate(${i===0?-5:i===3?5:0})`}><rect x="-16" y={-107-(i%2)*21} width="34" height={107+(i%2)*21} rx="4" fill={pigment(PIGMENTS[i%3])}/><path d={`M-9 ${-93-(i%2)*21}h20m-20 15h20M-9-17h20`} stroke="#f0d9a6" strokeWidth="2" fill="none"/></g>)}</>;break;
    case 'thermos': art=<g>{v===0?<><rect x="-30" y="-128" width="60" height="128" rx="20" fill={color}/><rect x="-23" y="-143" width="46" height="24" rx="5" fill="#d9b17d"/></>:v===1?<><path d="M-19-115h39v27q41 17 41 51Q61 1 0 1t-60-38q0-33 41-51Z" fill={color}/><rect x="-24" y="-130" width="48" height="23" rx="7" fill="#e4b879"/></>:<><path d="M-52-95h104L36 1h-72Z" fill={color}/><path d="M49-86q50-1 30 34Q67-36 43-41" fill="none" strokeWidth="9"/><ellipse cy="-96" rx="56" ry="9" fill="#e4b879"/></>}<path d="M-17-71q17-9 34 0v40q-17 10-34 0Z" fill="#f2d392"/><path d="M-8-51h16m-8-8v16" stroke="#826f52" fill="none" strokeWidth="2.5"/></g>;break;
    case 'star':art=<><rect x="-73" y="-125" width="146" height="122" rx="5" fill="#c19b70"/><rect x="-63" y="-115" width="126" height="103" rx="3" fill="#26465e"/><path d={['M-43-26 4-96 44-26Z','M0-98V-23M-43-60h86','M-41-58-15-95 25-86 45-48 10-24-36-32Z'][v]} stroke="#b1d6dd" strokeWidth="6" strokeDasharray="9 4" fill="none"/>{(v===0?[[-43,-26],[4,-96],[44,-26]]:v===1?[[0,-98],[0,-23],[-43,-60],[43,-60],[0,-60]]:[[-41,-58],[-15,-95],[25,-86],[45,-48],[10,-24],[-36,-32]]).map(([x,y],i)=><circle key={i} cx={x} cy={y} r="8.5" fill="#f7db99" stroke="none"/>)}</>;break;
    case 'chest':art=<>{v===2?<g>{[0,1].map((i)=><g key={i} transform={`translate(${i?8:0} ${-size(i)})`}><rect x="-68" y="-32" width="136" height="32" rx="5" fill="#be946c"/><path d="M-52-27l104 22m0-22L-52-5" stroke="#896647" fill="none" strokeWidth="2"/></g>)}</g>:<><rect x="-73" y="-69" width="146" height="69" rx="7" fill="#b99870"/>{v===0?<path d="M-73-69q0-37 37-39h72q37 2 37 39Z" fill="#d2ad78"/>:<path d="M-73-69l-16-53q58-34 145-5l17 58Z" fill="#e0bd84"/>}<path d="M-42-106v106m84-106V0" stroke="#886e51" strokeWidth="8" fill="none"/><rect x="-14" y="-78" width="28" height="26" rx="5" fill={pigment(GOLD)}/>{v===1&&<ellipse cy="-70" rx="40" ry="12" fill="#b5c5a1"/>}</>}</>;break;
    case 'clock':case 'compass': {
      const comp=id==='compass';const cy=-63;
      art=<g>{v===0?<circle cy={cy} r="63" fill={pigment(GOLD)}/>:v===1?<rect x="-61" y={cy-61} width="122" height="122" rx="7" fill={color}/>:<path d={`M-53 ${cy-31}L0 ${cy-64} 53 ${cy-31} 53 ${cy+31} 0 ${cy+64} -53 ${cy+31}Z`} fill={color}/>}<circle cy={cy} r="46" fill={pigment(IVORY)}/>{Array.from({length:12},(_,i)=><path key={i} d={`M0 ${cy-40}v${i%3===0?8:5}`} stroke="#806f59" strokeWidth="2" transform={`rotate(${i*30} 0 ${cy})`}/>)}{comp?<path d={`M0 ${cy-35}l12 35-12 35-12-35Z`} fill={v===1?MINT:CORAL} transform={`rotate(${v*35-25} 0 ${cy})`}/>:<path d={`M0 ${cy}L${[-22,20,0][v]} ${cy-18}M0 ${cy}l5 30`} strokeWidth="5" fill="none"/>}<circle cy={cy} r="5" fill={INK}/></g>;break;
    }
    case 'lantern':art=<g><path d="M-15-143q0-23 15-23t15 23" fill="none" strokeWidth="4"/><path d={['M-45-120h90v115h-90Z','M-50-83q0-53 50-62 50 9 50 62v78H-50Z','M-21-137q-70 32-58 85Q-68 2 0 4 68 2 78-52 90-105 21-137Z'][v]} fill="#f1c885"/><path d="M0-116v102m-37-51h74" fill="none" stroke="#7b6547" strokeWidth="4"/><path d="M-46-124h92m-101 124h110" stroke={color} strokeWidth="11" strokeLinecap="round"/></g>;break;
    case 'fruit':art=<g>{Array.from({length:6},(_,i)=>{const x=(i%3-1)*37+(i>2?11:0),y=-47-Math.floor(i/3)*32;return v===1?<path key={i} d={`M${x-8} ${y-18}q8-19 16 0 0 12 10 17 19 25-17 30-36-3-15-30 10-7 6-17Z`} fill="#b0c57a"/>:<g key={i}>{v===0?<path d={`M${x} ${y-17}q-24-12-23 12 0 24 16 26l7-3 7 3q16-2 16-26 1-24-23-12Z`} fill={pigment(CORAL)}/>:<circle cx={x} cy={y} r="23" fill="#e9a54c"/>}<path d={`M${x} ${y-20}q4-9 10-12`} stroke="#62876b" strokeWidth="3" fill="none"/></g>})}<path d="M-85-56h170L65 1H-65Z" fill="#d6b481"/>{[0,1,2,3].map(i=><path key={i} d={`M-75 ${-44+i*12}h150`} stroke="#947657" fill="none" strokeWidth="2.4"/>)}{Array.from({length:7},(_,i)=><path key={i} d={`M${-60+i*20} -53l-7 51`} stroke="#947657" fill="none" strokeWidth="2.4"/>)}</g>;break;
    case 'flowers':case 'plant':{
      const foliage=id==='plant';const flowerCount=foliage?3:5;
      art=<g>{Array.from({length:flowerCount},(_,i)=>{const x=(i-(flowerCount-1)/2)*29,y=-88-(i%2)*38;
        return <g key={i}><path d={`M${i*5-8}-30Q${x} -71 ${x} ${y}`} stroke="#507c59" strokeWidth="4.2" fill="none"/>
        {foliage&&v!==2?(v===0?<path d={`M${x} ${y}q-45-26-49 3 9 27 49 0 47 24 44-8-9-25-44 5Z`} fill="#719e6a"/>:<g>{Array.from({length:5},(_,j)=><path key={j} d={`M${x} ${y+j*12}q-29-18-37-3 11 16 37 3 29-17 37-3-9 16-37 3Z`} fill={j%2?MINT:'#75a37a'}/>)}</g>):<Petal cx={x} cy={y} color={v===0?CORAL:v===1?IVORY:GOLD} kind={v}/>}</g>})}<path d="M-51-57h102L37 2h-74Z" fill={foliage?color:'#cfaa72'}/><path d="M-49-53h98" stroke="#f5d9a4" strokeWidth="6"/><path d="M-31-26h62m-56 14h50" stroke="#7b7959" strokeWidth="2" fill="none"/></g>;break;
    }
    case 'bird':art=v===2?<g>
      <path d="M-62 4H63M-22-31l8 35m30-36L9 4" stroke="#ac8858" strokeWidth="6" fill="none"/>
      <path d="M-50-68Q-36-114 11-105 40-95 36-63 14-32-35-35Z" fill={color}/><path d="M11-104Q0-136 27-148q20-9 32 8-11 27-23 48" fill={color}/><circle cx="39" cy="-142" r="20" fill={color}/><path d="M55-149 91-140 54-131Z" fill={pigment(GOLD)}/><circle cx="44" cy="-146" r="6.5" fill="#e9dbb6"/><circle cx="45" cy="-146" r="3" fill={INK}/><path d="M-44-71Q2-95 17-65-17-40-44-71Z" fill="#a3bdba"/>
    </g>:<g><path d="M-50 4h103M-10-15v19m30-19v19" stroke="#c0a579" strokeWidth="5" fill="none"/><ellipse cx="-2" cy="-58" rx={v===1?48:42} ry="54" fill={color}/><ellipse cx="4" cy="-40" rx="31" ry="33" fill="#e9dbb6"/><circle cx="15" cy="-98" r={v===1?37:29} fill={color}/>{v===0?<path d="M-3-121l-12-25 25 16 14-23 3 31Z" fill="#e7bd72"/>:<path d="M-12-123l-12-20 29 10 34-10 6 22" fill="#8da17e"/>}<circle cx="23" cy="-101" r="9" fill={pigment(IVORY)}/><circle cx="25" cy="-101" r="4" fill={INK}/>{v===1&&<><circle cx="-7" cy="-101" r="9" fill={pigment(IVORY)}/><circle cx="-7" cy="-101" r="4" fill={INK}/></>}<path d="M35-89l19 6-20 8Z" fill={pigment(GOLD)}/><path d="M-31-61q-39 17-29-23 26-14 44 12" fill="#739d91"/></g>;break;
    case 'jug':case 'watering': {
      const can=id==='watering';
      art=<g>{v===0?<path d="M-34-101h68v14q27 13 27 43Q61 0 0 0t-61-44q0-30 27-43Z" fill={color}/>:v===1?<path d="M-30-126h60v43Q70-67 70-35 63 2 0 2T-70-35q0-32 40-48Z" fill={color}/>:<path d="M-63-71q6-19 28-23h70q22 4 28 23L51-3H-51Z" fill={color}/>}
      <path d="M49-70q55-35 50 15-5 34-48 27" fill="none" strokeWidth="11" stroke={color}/>
      {can||v===2?<path d="M-47-46l-53-38-9 11 46 62Z" fill={color}/>:<path d="M-28-98l-13-19h75l-6 18" fill={pigment(IVORY)}/>}
      {can&&v===2&&<path d="M50-46l45-42 10 13-41 60Z" fill={color}/>}
      {can?<path d="M-106-87l-11 7 13 18 15-7Z" fill={pigment(GOLD)}/>:<path d="M-24-48q24-15 48 0v22q-24 15-48 0Z" fill="#f5dcab"/>}
      <path d="M-21-32q21-10 42 0" stroke="#f3ddb3" fill="none" strokeWidth="3"/></g>;break;
    }
    case 'rug':art=<g transform="scale(1 .74)"><path d="M-89-116h178V0H-89Z" fill="#bfa478"/><path d="M-79-106h158V-10H-79Z" fill={color}/>{v===0?<g>{[-48,0,48].map(x=><path key={x} d={`M${x} -100l23 42-23 42-23-42Z`} fill="#eac58f"/>)}</g>:v===1?<g>{Array.from({length:7},(_,i)=><path key={i} d={`M${-70+i*22}-105v94`} stroke={i%2?IVORY:INK} strokeWidth="6" opacity=".68"/>)}</g>:<g>{Array.from({length:6},(_,i)=>Array.from({length:4},(_,j)=>(i+j)%2===0?<rect key={i+'-'+j} x={-78+i*26} y={-105+j*24} width="26" height="24" fill="#f2d29c" stroke="none"/>:null))}</g>}{Array.from({length:12},(_,i)=><path key={i} d={`M${-80+i*14} -116v-9m0 125v9`} stroke="#e8c59c" strokeWidth="3"/>)}</g>;break;
    case 'packages':case 'pots':{
      const pot=id==='pots',count=v+1;
      art=<g>{Array.from({length:count},(_,i)=>{const x=count===3?(i-1)*52:count===2?(i?26:-26):0;const y=count===2&&i===1?-60:0;const w=count===1?120:count===2?82:57;const h=pot?72:count===1?100:65;
        return <g key={i} transform={`translate(${x} ${y})`}>{pot?<><path d={`M${-w/2} ${-h}h${w}L${w/2-9} 1h-${w-18}Z`} fill={pigment(PIGMENTS[i%3])}/><ellipse cy={-h} rx={w/2} ry="9" fill="#9b805e"/><path d={`M${-w/2} ${-h+12}h${w}`} stroke="#f2d7a6" strokeWidth="4"/></>:<><rect x={-w/2} y={-h} width={w} height={h} rx="6" fill={pigment(PIGMENTS[i%3])}/><path d={`M0 0v-${h}M${-w/2} ${-h/2}h${w}`} stroke="#f2d6a5" strokeWidth="7"/><path d={`M0 ${-h}q-26-30-28-9 5 16 28 9 24-26 28-9-2 17-28 9Z`} fill="#ead3a2"/></>}</g>})}</g>;break;
    }
    case 'sign':art=<><rect x="-74" y="-133" width="148" height="132" rx="16" fill="#c79d6e"/><rect x="-62" y="-121" width="124" height="108" rx="10" fill={color}/>{v===0?<g><path d="M-36-89h50v35q-4 20-25 20t-25-20Z" fill={pigment(IVORY)}/><path d="M15-81q33-6 31 12-3 18-31 15" fill="none" strokeWidth="6" stroke={IVORY}/></g>:v===1?<path d="M0-110 11-79 43-79 17-59 27-28 0-48-27-28-17-59-43-79-11-79Z" fill={pigment(IVORY)}/>:<path d="M-35-22q-8-72 65-84 23 67-50 76M-35-22l57-63" fill={pigment(IVORY)} strokeWidth="3"/>}</>;break;
    case 'cactus':art=<><g>{v===0?<ellipse cy="-66" rx="50" ry="69" fill="#7fa16b"/>:v===1?<path d="M-21-20v-102q0-33 22-33t23 33v43h24v-39q0-18 13-18t13 18v51q-2 16-16 16H24v31Z" fill="#6f9c73"/>:<><ellipse cy="-76" rx="43" ry="63" fill="#86af7a"/><Petal cx={25} cy={-127} color={CORAL} kind={2}/></>}<path d="M-25-36q-12-51 7-89M0-19v-110M25-39q12-51-6-86" stroke="#ccd097" strokeWidth="3" fill="none" opacity=".65"/></g><path d="M-53-32H53L41 1h-82Z" fill="#cc9873"/><path d="M-52-30H52" stroke="#f2bf87" strokeWidth="5"/></>;break;
    case 'butterfly':art=<g transform="translate(0 -81)">{v===1?<path d="M0 3Q-15-72-79-72q-5 56 53 80-47 29-11 53Q-7 35 0 3 15-72 79-72q5 56-53 80 47 29 11 53Q7 35 0 3Z" fill={color}/>:v===2?<path d="M0 5Q-31-65-75-45Q-63 0-45 12Q-89 44-48 58Q-14 58 0 5 31-65 75-45Q63 0 45 12Q89 44 48 58Q14 58 0 5Z" fill={color}/>:<path d="M0 2q-52-91-74-33-19 52 44 53-50 42-4 43Q-8 57 0 2 52-91 74-33q19 52-44 53 50 42 4 43Q8 57 0 2Z" fill={color}/>}<ellipse ry="37" rx="7" fill="#516351"/><path d="M-3-31q-8-23-20-24m26 24q8-23 20-24" fill="none" strokeWidth="3"/>{v===2&&<g fill={pigment(IVORY)}>{[-1,1].map(sign=><g key={sign}><circle cx={sign*43} cy="-18" r="18"/><circle cx={sign*47} cy="35" r="13"/></g>)}</g>}</g>;break;
    case 'boots':art=<g>{Array.from({length:v===2?1:2},(_,i)=><g key={i} transform={`translate(${v===2?0:(i-.5)*70} 0)`}><path d={v===1?"M-19-80h43v39q5 20 41 25L47 1h-77l-7-16q18-23 18-45Z":"M-19-135h43v86q5 20 41 25L47 1h-77l-7-20q18-28 18-45Z"} fill={color}/><path d="M-29-5h79" stroke="#4c5f60" strokeWidth="6"/>{v===2&&<path d="M-17-99h39m-39 16h39m-39 17h39" stroke={IVORY} strokeWidth="6" fill="none"/>}</g>)}</g>;break;
    case 'mushrooms': art=<g>{Array.from({length:[2,3,5][v]},(_,i)=>{const n=[2,3,5][v]; const x=(i-(n-1)/2)*(n===5?29:53),h=63+(i%2)*37; return <g key={i}><path d={`M${x-8} 0l3-${h}h10l4 ${h}Z`} fill="#e2d6a8"/><path d={`M${x-32} ${-h}q2-47 32-46t32 46q-33 15-64 0Z`} fill={pigment(PIGMENTS[i%3])}/><circle cx={x-10} cy={-h-12} r="6" fill={pigment(IVORY)}/><circle cx={x+12} cy={-h-24} r="5" fill={pigment(IVORY)}/></g>})}</g>;break;
    case 'tools':art=<g transform="translate(0 -73) rotate(-21)">{v===0?<><path d="M0-69v93" stroke="#9b8259" strokeWidth="11"/><path d="M-25-78q25-18 50 0v13h-50Z" fill={pigment(CORAL)}/><path d="M-34 26h68Q32 79 0 82-32 78-34 26Z" fill="#98b6b3"/></>:v===1?<><path d="M0-76v93" stroke="#9b8259" strokeWidth="11"/><path d="M-49 18h98v17h-98Z" fill="#9eb6a6"/>{[-39,-20,0,20,39].map(x=><path key={x} d={`M${x} 36v39`} stroke="#9eb6a6" strokeWidth="8"/>)}</>:<><path d="M0 12L-47-75q54 21 47 87L46-75q-54 22-46 87Z" fill="#b8c7b5"/><circle cy="18" r="10" fill={pigment(GOLD)}/><ellipse cx="-25" cy="56" rx="17" ry="26" fill={pigment(CORAL)} transform="rotate(21 -25 56)"/><ellipse cx="25" cy="56" rx="17" ry="26" fill={pigment(CORAL)} transform="rotate(-21 25 56)"/></>}</g>;break;
    case 'ship':art=<g><path d="M-83-44H83L55-4H-51Z" fill="#b18b63"/><path d="M-67-28H66" stroke="#ecd5a2" strokeWidth="4"/>{Array.from({length:v+1},(_,i)=>{const x=(i-v/2)*43;const h=115-(i%2)*22;return <g key={i}><path d={`M${x} -42v-${h}`} stroke="#6f6650" strokeWidth="4"/><path d={`M${x-2} ${-43-h+8}q-47 50-38 ${h-12}h40Z`} fill={pigment(IVORY)}/><path d={`M${x} ${-43-h}l26 8-26 11Z`} fill={color}/></g>})}<path d="M-40 1v7h80V1" stroke="#7d684e" strokeWidth="5" fill="none"/></g>;break;
    case 'buoys':art=<g>{Array.from({length:v+1},(_,i)=><g key={i} transform={`translate(${(i-v/2)*52} 0) scale(${v===2?.8:1})`}><ellipse cy="-59" rx="31" ry="46" fill={pigment(PIGMENTS[i%3])}/><path d="M-30-75h60v29h-60Z" fill={pigment(IVORY)}/><path d="M-6-103v-17q6-14 12 0v17m-11 89v15" stroke="#8e7958" strokeWidth="5" fill="none"/></g>)}</g>;break;
    case 'fish':art=<g><path d="M-83-127h166V-4H-83Z" fill="#c6a77b"/>{v===1?<><Fish x={-8} y={-90} scale={.7} color={BLUE}/><Fish x={15} y={-36} scale={.64} color={CORAL}/></>:<g transform={v===2?"scale(-1 1)":undefined}><Fish y={-64} color={v===0?BLUE:CORAL} long={v===2} scale={1.05}/></g>}</g>;break;
    case 'rope':art=<g>{v===0?<g fill="none" stroke="#c9aa78" strokeWidth="12">{[65,47,30,13].map(r=><ellipse key={r} cy="-51" rx={r} ry={r*.56}/>)}</g>:v===1?<path d="M0-48q-80-76-86-22-7 62 86 22 84-68 84-22Q86-9 0-48Z" stroke="#d2b07d" strokeWidth="16" fill="none"/>:<path d="M-78-8q64-92 94-78 60 24 4 54-66 21-69-27 9-62 93-34l37 85" fill="none" stroke="#d0b27f" strokeWidth="16"/>}<path d="M-64-9q37-14 61-3 41 15 61-2" stroke="#93744f" strokeWidth="5" fill="none" opacity=".6"/></g>;break;
    case 'bottle':art=<g transform={v===1?"translate(0 -35) rotate(90) translate(0 44)":''}><path d={v===2?'M-14-154h28v45q25 22 25 45V0h-78v-64q0-23 25-45Z':'M-16-126h32v37q33 17 33 41V0h-98v-48q0-24 33-41Z'} fill="#8db7a0"/><rect x="-19" y={v===2?-165:-138} width="38" height="14" rx="3" fill="#b7976a"/><path d="M-24-66q38-12 46 3v46q-28 7-46-4Z" fill={pigment(IVORY)}/><path d="M-12-50h24m-24 11h17m-17 11h22" stroke="#9a805d" strokeWidth="2"/></g>;break;
    case 'anchor':art=<g><circle cy="-135" r="13" fill="none" stroke="#bdad89" strokeWidth="10"/><path d="M0-120v108M-30-97h60" strokeWidth="10" stroke="#a5b1a4" fill="none"/>{v===0?<path d="M-70-52Q-58 4 0 4T70-52" stroke="#a5b1a4" strokeWidth="12" fill="none"/>:v===1?<><path d="M-63-64L-39-5Q0 14 39-5L63-64" stroke="#91a69d" strokeWidth="13" fill="none"/><path d="M-79-83l39 24-38 14ZM79-83 40-59 78-45Z" fill="#91a69d"/></>:<><path d="M-71-56V-20Q-61-2 0 4Q61-2 71-20V-56M0 0v-50" stroke="#78988e" strokeWidth="13" fill="none"/><path d="M-71-78l-22 34h44ZM71-78 49-44h44ZM0-75l-23 33h46Z" fill="#78988e"/></>}</g>;break;
    case 'flag':art=<><path d="M-58 1v-150" stroke="#ba9d70" strokeWidth="8"/><circle cx="-58" cy="-153" r="7" fill={pigment(GOLD)}/><path d={['M-54-143 78-105-54-66Z','M-54-143H77v83H-54Z','M-54-143H80L46-101 80-59H-54Z'][v]} fill={color}/><path d="M-19-110l10 18 20-2-15 14 7 19-16-10-18 10 7-19-14-14 19 2Z" fill={pigment(IVORY)}/><path d="M-85 3h53" stroke="#9e8b62" strokeWidth="7" strokeLinecap="round"/></>;break;
    default:art=Object.prototype.hasOwnProperty.call(EXTRA_SNAPSHOT_VARIANTS,id)?<ExtraSnapshotProp id={id} v={v} pigment={pigment}/>:<path d="M-40-95h80V0h-80Z" fill={color}/>;
  }
  return <g stroke={INK} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">{!paletteId&&<PaletteDefs uid={propUid}/>} {art}</g>;
});
function size(i:number){return i*32;}

const SCENE_LAYOUT: Record<SceneName, Array<[number,number,number]>> = {
  observatory: [[170,300,.83],[480,300,1.05],[795,300,.92],[1100,300,.85],[170,595,1.25],[480,595,1.3],[795,595,1.28],[1100,595,1.2]],
  market: [[170,305,.9],[480,305,.92],[795,305,.92],[1100,305,.94],[170,595,1.15],[480,595,1.25],[795,595,1.2],[1100,595,1.18]],
  greenhouse: [[170,310,1.0],[480,310,.93],[795,310,1.02],[1100,310,.94],[170,595,1.05],[480,595,1.15],[795,595,1.25],[1100,595,1.2]],
  workshop: [[170,304,.86],[480,304,.9],[795,304,.9],[1100,304,.9],[170,595,1.15],[480,595,1.05],[795,595,1.12],[1100,595,1.08]],
  library: [[170,305,.88],[480,305,.9],[795,305,.92],[1100,305,.87],[170,595,1.12],[480,595,1.08],[795,595,1.12],[1100,595,1.1]],
  bakery: [[170,305,.88],[480,305,.92],[795,305,.9],[1100,305,.9],[170,595,1.12],[480,595,1.12],[795,595,1.08],[1100,595,1.1]],
  musicroom: [[170,305,.87],[480,305,.88],[795,305,.9],[1100,305,.88],[170,595,1.05],[480,595,1.12],[795,595,1.08],[1100,595,1.08]],
  campground: [[170,305,.86],[480,305,.87],[795,305,.9],[1100,305,.88],[170,595,1.06],[480,595,1.08],[795,595,1.1],[1100,595,1.06]],
};

export function SnapshotSceneArt({scene, objects, selected = [], changed = [], interactive = false, onObject, onObjectKey, showLabels = false}: {
  scene: SceneName; objects: SnapshotProp[]; selected?: string[]; changed?: string[]; interactive?: boolean;
  onObject?: (id:string)=>void; onObjectKey?: (event:KeyboardEvent<SVGGElement>,id:string)=>void;
  showLabels?: boolean;
}) {
  const uid=useId().replace(/[^a-zA-Z0-9_-]/g,'s');
  const layout=SCENE_LAYOUT[scene] ?? SCENE_LAYOUT.observatory;
  return <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" className="ss-scene-art" role={interactive?'group':'img'} aria-label="Illustrated room snapshot">
    <PaletteDefs uid={uid+"props"}/><SceneBackdrop scene={scene} uid={uid}/>
    {objects.map((obj,i)=>{
      const [x,y,scale]=layout[i]??layout[0];
      const active=selected.includes(obj.id),correct=changed.includes(obj.id),variant=SNAPSHOT_VARIANTS[obj.id]?.[obj.variant]??obj.label;
      return <g key={obj.id} transform={`translate(${x} ${y})`} className={`ss-prop ${interactive?'ss-prop--interactive':''} ${active?'ss-prop--selected':''} ${correct?'ss-prop--correct':''}`} role={interactive?'button':'img'} tabIndex={interactive?0:undefined} aria-label={`${obj.label}: ${variant}`} aria-pressed={interactive?active:undefined} data-object-id={obj.id} onClick={interactive?()=>onObject?.(obj.id):undefined} onKeyDown={interactive?event=>onObjectKey?.(event,obj.id):undefined}>
        <rect x="-124" y={i<4?-194:-202} width="248" height={i<4?204:218} rx="26" fill="transparent" stroke="transparent" strokeWidth="5" className="ss-prop-hit"/>
        <ellipse cy="4" rx={i<4?86:105} ry="11" fill="#183d43" opacity=".19" pointerEvents="none"/>
        <g transform={`scale(${scale})`} pointerEvents="none"><PropArt id={obj.id} v={Math.min(2,Math.max(0,obj.variant))} paletteId={uid+"props"}/></g>
        {(active||correct)&&<g pointerEvents="none"><circle cx="106" cy={i<4?-178:-184} r="20" fill={correct?'#bfe89b':'#f6d88b'} stroke="#233e42" strokeWidth="4"/><path d={`M97 ${i<4?-178:-184}l6 6 11-13`} stroke="#253d3a" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round"/></g>}
        {showLabels&&<g pointerEvents="none"><rect x="-97" y="14" width="194" height="30" rx="10" fill="#203a40" opacity=".93"/><text x="0" y="35" fill="#fff6df" fontFamily="Arial,sans-serif" fontSize="19" fontWeight="700" textAnchor="middle">{obj.label}</text></g>}
      </g>;
    })}
    <g opacity=".78" stroke="#fce7b0" fill="none" strokeWidth="3" pointerEvents="none"><path d="M15 52V18h36m1214 34V18h-36M15 668v34h36m1214-34v34h-36"/></g>
  </svg>;
}

export const SnapshotPropThumb=memo(function SnapshotPropThumb({object}: {object: SnapshotProp}) {
  return <svg xmlns="http://www.w3.org/2000/svg" viewBox="-112 -190 224 208" aria-hidden="true" className="ss-prop-thumbnail"><ellipse cy="5" rx="87" ry="10" fill="#193c42" opacity=".12"/><PropArt id={object.id} v={Math.min(2,Math.max(0,object.variant))}/></svg>;
},(a,b)=>a.object.id===b.object.id&&a.object.variant===b.object.variant);
