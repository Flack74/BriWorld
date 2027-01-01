import {lazy,Suspense,type CSSProperties} from "react";
import type {GameState} from "@/types/game";
import type {PartyAction} from "./party/types";
import {FlagMode} from "./FlagMode";
import {SilhouetteMode} from "./SilhouetteMode";
import {BorderLogicMode} from "./BorderLogicMode";
const AtlasDispatch=lazy(()=>import("./party/AtlasDispatch").then(m=>({default:m.AtlasDispatch})));
const SignalGarden=lazy(()=>import("./party/SignalGarden").then(m=>({default:m.SignalGarden})));
const PassportMarket=lazy(()=>import("./party/PassportMarket").then(m=>({default:m.PassportMarket})));
const Casebook=lazy(()=>import("./party/Casebook").then(m=>({default:m.Casebook})));
const SplitDecision=lazy(()=>import("./party/SplitDecision").then(m=>({default:m.SplitDecision})));
const DailyCircuit=lazy(()=>import("./party/DailyCircuit").then(m=>({default:m.DailyCircuit})));
import {useArcadeControls} from "@/hooks/useArcadeControls";
import {isArcadeMode,isPartyMode} from "@/constants/gameModes";

const SketchRelay=lazy(()=>import("./party/SketchRelay"));
const RoomService=lazy(()=>import("./party/RoomService"));
const SnapshotSwitch=lazy(()=>import("./party/SnapshotSwitch"));
const CourtOfNonsense=lazy(()=>import("./party/CourtOfNonsense"));
const MidnightMuseum=lazy(()=>import("./party/MidnightMuseum"));
const GhostlightHotel=lazy(()=>import("./party/GhostlightHotel"));
const CritterCouture=lazy(()=>import("./party/CritterCouture"));
const Tumblewood=lazy(()=>import("./party/Tumblewood"));
const CloudhopCrew=lazy(()=>import("./party/CloudhopCrew"));
interface Props {
 gameState: GameState; username: string; onSubmitAnswer:(answer:string)=>void;
 onPartyAction?:(action:PartyAction)=>void; roomCode?:string; roomType?:string;
}
const partyUi={ATLAS_DISPATCH:AtlasDispatch,SIGNAL_GARDEN:SignalGarden,PASSPORT_MARKET:PassportMarket,CASEBOOK:Casebook,SPLIT_DECISION:SplitDecision,DAILY_CIRCUIT:DailyCircuit,SKETCH_RELAY:SketchRelay,ROOM_SERVICE:RoomService,SNAPSHOT_SWITCH:SnapshotSwitch,COURT_OF_NONSENSE:CourtOfNonsense,MIDNIGHT_MUSEUM:MidnightMuseum,GHOSTLIGHT_HOTEL:GhostlightHotel,CRITTER_COUTURE:CritterCouture,TUMBLEWOOD:Tumblewood,CLOUDHOP_CREW:CloudhopCrew};
export function ModeRenderer({gameState,username,onSubmitAnswer,onPartyAction,roomCode="",roomType="SINGLE"}:Props){
 const {settings}=useArcadeControls();
 if(!gameState)return <p role="status" className="p-4 text-muted-foreground">Connecting to your game…</p>;
 const mode=gameState.game_mode;
 if(isPartyMode(mode)){
  const Component=partyUi[mode as keyof typeof partyUi];
  if(!gameState.party||!Component)return <p role="status" className="p-4 text-muted-foreground">Preparing the game…</p>;
  return <div className={isArcadeMode(mode)?"bw-arcade-stage mx-auto max-w-[1150px]":"w-full min-w-0 max-w-4xl mx-auto"} data-reduced-motion={settings.reducedMotion} data-touch-layout={settings.touchLayout} style={{"--arcade-touch-scale":settings.touchScale,"--arcade-touch-opacity":settings.touchOpacity,"--arcade-touch-spacing":settings.touchSpacing+"px"} as CSSProperties}><Suspense fallback={<p role="status" className="p-4 text-muted-foreground">Loading game…</p>}><Component state={gameState.party} username={username} onAction={onPartyAction??(()=>{})} timeRemaining={gameState.time_remaining}/></Suspense></div>;
 }
 const props={gameState,username,onSubmitAnswer,roomCode,roomType};
 return <div className="w-full min-w-0 max-w-3xl mx-auto">
  {mode==="FLAG"?<FlagMode {...props}/>:mode==="SILHOUETTE"?<SilhouetteMode {...props}/>:mode==="BORDER_LOGIC"?<BorderLogicMode {...props}/>:<p role="status">Preparing game…</p>}
 </div>;
}
