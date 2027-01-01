import { GameMode, RoomType } from "../types/lobby";
type ModeConfig = GameMode & {roomTypes: RoomType[]; family: "classic"|"party"|"daily"|"arcade"};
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
 {id:"SKETCH_RELAY",title:"Sketch Relay",description:"Draw, pass and reveal the ridiculous story",icon:"🎨",roomTypes:["private","public"],family:"arcade"},
 {id:"ROOM_SERVICE",title:"Room Service",description:"Run a chaotic little café with friends",icon:"🍳",roomTypes:["private","public"],family:"arcade"},
 {id:"SNAPSHOT_SWITCH",title:"Snapshot Switch",description:"Notice what changed in animated scenes",icon:"🔍",roomTypes:["private","public"],family:"arcade"},
 {id:"COURT_OF_NONSENSE",title:"Court of Nonsense",description:"Defend absurd dilemmas in a tiny courtroom",icon:"⚖️",roomTypes:["private","public"],family:"arcade"},
 {id:"MIDNIGHT_MUSEUM",title:"Midnight Museum",description:"Unmask the thief through secret witness clues",icon:"🌙",roomTypes:["private","public"],family:"arcade"},
 {id:"GHOSTLIGHT_HOTEL",title:"Ghostlight Hotel",description:"Serve ghostly guests and uncover the prankster",icon:"👻",roomTypes:["private","public"],family:"arcade"},
 {id:"CRITTER_COUTURE",title:"Critter Couture",description:"Dress original critters for ridiculous runway briefs",icon:"✨",roomTypes:all,family:"arcade"},
 {id:"TUMBLEWOOD",title:"Tumblewood",description:"Build a miniature park and delight its visitors",icon:"🌳",roomTypes:all,family:"arcade"},
 {id:"CLOUDHOP_CREW",title:"Cloudhop Crew",description:"Race across floating islands with nimble explorers",icon:"☁️",roomTypes:all,family:"arcade"},
];
export const GAME_MODES = Object.fromEntries(definitions.map(({roomTypes,...m})=>[m.id==="FLAG"?"FLAG_QUIZ":m.id,m])) as Record<string,GameMode & {family?:ModeConfig["family"]}>;
export const MODE_VISIBILITY = Object.fromEntries((["single","private","public"] as RoomType[]).map(x=>[x,definitions.filter(m=>m.roomTypes.includes(x)).map(m=>m.id==="FLAG"?"FLAG_QUIZ":m.id)])) as Record<RoomType,string[]>;
export const PARTY_MODES=new Set(definitions.filter(d=>d.family!=="classic").map(d=>d.id));
export const ARCADE_MODES=new Set(definitions.filter(d=>d.family==="arcade").map(d=>d.id));
export const isArcadeMode=(mode:string)=>ARCADE_MODES.has(mode);
export const ARCADE_CAPACITY:Record<string,{min:number,max:number}>={
 SKETCH_RELAY:{min:2,max:6},
 ROOM_SERVICE:{min:2,max:6},
 SNAPSHOT_SWITCH:{min:2,max:6},
 COURT_OF_NONSENSE:{min:3,max:6},
 MIDNIGHT_MUSEUM:{min:4,max:6},
 GHOSTLIGHT_HOTEL:{min:4,max:6},
 CRITTER_COUTURE:{min:2,max:6},
 TUMBLEWOOD:{min:2,max:4},
 CLOUDHOP_CREW:{min:2,max:6},
};
export const modeMinimum=(mode:string)=>ARCADE_CAPACITY[mode]?.min??2;
export const modeMaximum=(mode:string)=>ARCADE_CAPACITY[mode]?.max??6;
export const isPartyMode=(mode:string)=>PARTY_MODES.has(mode);
export const isExplorationMode=(mode:string)=>mode==="WORLD_MAP";
export const isRoundBasedMode=(mode:string)=>definitions.some(m=>m.id===mode&&mode!=="WORLD_MAP");

// Read before playing, not a mandatory tutorial. The server remains the
// authority for validation and scoring; these are concise player instructions.
export const MODE_GUIDES: Record<string, string[]> = {
 SKETCH_RELAY:["Draw the prompt using the canvas, then pass the result to a friend.", "The reveal shows how the original idea changed. Vote for a favorite, never your own."],
 ROOM_SERVICE:["Read your station orders and coordinate ingredient handoffs.", "Complete correct dishes together; recover from waste and finish each service wave."],
 SNAPSHOT_SWITCH:["Study the illustrated scene before it changes.", "Compare the new scene, then mark the changed objects and lock your answer."],
 COURT_OF_NONSENSE:["Read the absurd case, make your argument and pick evidence.", "A rotating jury votes for its favorite side. Nobody is eliminated."],
 MIDNIGHT_MUSEUM:["Read your private witness clue, inspect evidence, then discuss with friends.", "Privately vote for the thief and missing artifact. Reveal the truth and rotate roles."],
 GHOSTLIGHT_HOTEL:["Serve guests by moving and repairing the right props, while one mischievous guest tries to disrupt service.", "Share what you saw, then privately vote for the secret prankster."],
 CRITTER_COUTURE:["Choose a wardrobe to match the absurd brief within your budget.", "Watch the runway and vote for a rival; solo earns stars based on matching the brief."],
 TUMBLEWOOD:["Place paths and park pieces within your budget to delight three tiny visitors.", "Connect both wishes by paths, keep them within two tiles of each other and respect each visitor’s preferred zone. Play solo or cooperatively."],
 CLOUDHOP_CREW:["Use movement, jump and dash controls to cross the floating islands.", "Reach checkpoints and finish the course; choose your controls in Settings."],

 FLAG:["Recognize the flag. Type a country name or choose from the four answer options.","Every correct answer earns 70 points, plus up to 30 for speed. Each player has one answer per round."],
 WORLD_MAP:["Name any unclaimed country to color it on the map.","Solo: explore at your own pace. Multiplayer: claim as many countries as possible in three minutes."],
 SILHOUETTE:["Identify the outline, not its size or orientation.","Correct answers score 70–100 points. All players can use answer choices; solo players can also use region hints. Each round locks your first answer."],
 BORDER_LOGIC:["The list contains every land neighbor of one country.","Name the country that matches all borders. You get one answer."],
 ATLAS_DISPATCH:["Read your mission brief: checkpoint, closed connection and abstract fuel budget.","Share private clues with your crew, then vote for the best route. The captain breaks tied votes."],
 SIGNAL_GARDEN:["Select a connected group of at least two matching symbols. Your preview shows its points.","Solo: featured signals earn a bonus. With friends: choosing the same cluster splits its points."],
 PASSPORT_MARKET:["Collect countries that satisfy your secret contract while spending travel points wisely.","With friends, use reservation priority or choose a backup when your first card is contested."],
 CASEBOOK:["Use the briefing and spend evidence tokens to discover clues. Keep optional notes in the deduction grid.","Lock the correct suspect and place. Saving unused evidence tokens earns a bonus."],
 SPLIT_DECISION:["Pick one of two dilemmas, then predict how many OTHER players will pick A.","Reveal the room’s choices together. You score for accurate predictions, not for choosing the popular answer."],
 DAILY_CIRCUIT:["Three puzzles: flag, map pin and country deduction. A new set arrives each UTC day.","Each correct answer is worth 100 points. Replay privately or share the scorecard with friends."],
};
