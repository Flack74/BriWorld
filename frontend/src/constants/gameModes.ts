import { GameMode, RoomType } from "../types/lobby";
type ModeConfig = GameMode & {roomTypes: RoomType[]; family: "classic"|"party"|"daily"};
const all: RoomType[]=["single","private","public"];
const definitions: ModeConfig[]=[
 {id:"FLAG",title:"Flag Quiz",description:"Recognize flags in fast, friendly rounds",icon:"🚩",roomTypes:all,family:"classic"},
 {id:"WORLD_MAP",title:"World Map",description:"Claim countries and explore the atlas",icon:"🗺️",roomTypes:all,family:"classic"},
 {id:"SILHOUETTE",title:"Silhouette",description:"Solve outlines with optional clues",icon:"🌏",roomTypes:all,family:"classic"},
 {id:"BORDER_LOGIC",title:"Border Logic",description:"Deduce a country from its neighbors",icon:"🧭",roomTypes:all,family:"classic"},
 {id:"ATLAS_DISPATCH",title:"Atlas Dispatch",description:"Coordinate a mission and choose your route",icon:"🛤️",roomTypes:all,family:"party"},
 {id:"SIGNAL_GARDEN",title:"Signal Garden",description:"Predict rivals and claim symbolic clusters",icon:"🌱",roomTypes:all,family:"party"},
 {id:"PASSPORT_MARKET",title:"Passport Market",description:"Draft cards and fulfill secret travel contracts",icon:"🎟️",roomTypes:all,family:"party"},
 {id:"CASEBOOK",title:"The Casebook",description:"Uncover clues and solve a logic mystery",icon:"🔎",roomTypes:all,family:"party"},
 {id:"SPLIT_DECISION",title:"Split Decision",description:"Predict your friends' choices",icon:"⚖️",roomTypes:["private","public"],family:"party"},
 {id:"DAILY_CIRCUIT",title:"Atlas Daily Circuit",description:"Three daily geography puzzles; compare scorecards",icon:"📅",roomTypes:["single"],family:"daily"},
];
export const GAME_MODES = Object.fromEntries(definitions.map(({roomTypes,...m})=>[m.id==="FLAG"?"FLAG_QUIZ":m.id,m])) as Record<string,GameMode & {family?:ModeConfig["family"]}>;
export const MODE_VISIBILITY = Object.fromEntries((["single","private","public"] as RoomType[]).map(x=>[x,definitions.filter(m=>m.roomTypes.includes(x)).map(m=>m.id==="FLAG"?"FLAG_QUIZ":m.id)])) as Record<RoomType,string[]>;
export const PARTY_MODES=new Set(definitions.filter(d=>d.family!=="classic").map(d=>d.id));
export const isPartyMode=(mode:string)=>PARTY_MODES.has(mode);
export const isExplorationMode=(mode:string)=>mode==="WORLD_MAP";
export const isRoundBasedMode=(mode:string)=>definitions.some(m=>m.id===mode&&mode!=="WORLD_MAP");
