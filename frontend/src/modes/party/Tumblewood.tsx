import {lazy,Suspense,useCallback,useEffect,useRef,useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode} from "react";
import {
 ArrowDown,ArrowLeft,ArrowRight,ArrowUp,Check,ChevronRight,Clock3,DoorOpen,Flower2,
 Grid2X2,Heart,Info,Leaf,MapPin,Moon,RotateCcw,RotateCw,Sparkles,Sun,CloudRain,Trash2,Trees,Flag,Hand,Target,
} from "lucide-react";
import {formatArcadeKey,useArcadeControls} from "@/hooks/useArcadeControls";
import type {PartyAction,PartyModeProps} from "./types";
import "./Tumblewood.css";

const Diorama=lazy(()=>import("./TumblewoodScene"));
const palette=[
 {id:"path",name:"Path",hint:"Connect to entrance",color:"#cfad78"},
 {id:"tree",name:"Tree",hint:"Cool shade",color:"#7b9662"},
 {id:"flowers",name:"Flowers",hint:"Wild blooms",color:"#b18fbd"},
 {id:"pond",name:"Pond",hint:"Quiet waterfront",color:"#6ba6ac"},
 {id:"bench",name:"Bench",hint:"A little rest",color:"#c08e57"},
 {id:"kiosk",name:"Kiosk",hint:"Woodland snacks",color:"#7c9c79"},
] as const;
type TileID = (typeof palette)[number]["id"];
interface Guest {id:string; name:string; animal:string; wish:string; features:[TileID,TileID]; zone?:"any"|"quiet"|"near"; pair_distance?:number}
interface Visit {guest:Guest; satisfied:boolean; points:number; detail:string; feature_reached?:[boolean,boolean]; closest_distance?:number}
interface Contract {kind:"compact"|"landmark"|"diversity"|"duo"|"budget";title:string;description:string;target:number;cell?:number;feature?:TileID}
interface ContractProgress {satisfied:boolean;progress:number;target:number;detail:string}
interface Result {visits:Visit[]; earned:number; bonus:number; guests_happy:number; connected_paths:number; contract?:ContractProgress}
interface MoveReceipt {player:string;kind:string;tile:string;cell:number;revision:number}
interface PendingAction {kind:string;revision:number;number?:number;choice?:string}
interface Data {
 size:number;gate:number;board:string[];terrain:string[];stock:Record<string,number>;guests:Guest[];
 weather:string;layout?:string;budget:number;budget_remaining:number;reachable:number[];accessible:number[];
 owners:Record<number,string>;revision:number;preview:Result;result?:Result;contract?:Contract;
 last_move?:MoveReceipt; own_move?:MoveReceipt;
}
const zoneName=(zone?:Guest["zone"])=>zone==="quiet"?"Quiet grove · 3+ tiles from gate":zone==="near"?"Near entrance · within 2 tiles":"Any meadow";
const zoneShort=(zone?:Guest["zone"])=>zone==="quiet"?"Quiet grove":zone==="near"?"Near gate":"Any spot";
const spacingName=(g:Guest)=>g.pair_distance===1?"Side by side":"Within 2 tiles";
const spacingShort=(g:Guest)=>g.pair_distance===1?"adjacent":"≤2 apart";
const isCoarseTouch=()=>typeof window!=="undefined"&&(window.matchMedia?.("(pointer: coarse)")?.matches??false);
function quickPlacePreference(){try{const saved=localStorage.getItem("briworld.tumblewood.quickPlace");return saved==null?isCoarseTouch():saved==="true"}catch{return isCoarseTouch()}}
const defaultResult:Result={visits:[],earned:0,bonus:0,guests_happy:0,connected_paths:0};
const titleFor=(id:string)=>palette.find(p=>p.id===id)?.name??({grass:"Meadow",gate:"Entrance",rock:"Boulders"}[id]??id);
const weatherNames:Record<string,string>={morning:"Morning breeze",sunset:"Soft sunset","spring-rain":"Spring shower",starlight:"Starry evening","golden-hour":"Golden afternoon"};

function PieceIcon({kind,className}:{kind:string;className?:string}){
 const base=<path d="M7 37Q30 24 53 37L30 51Z" fill="#abd085" stroke="#6f9a64" strokeWidth="1" strokeLinejoin="round"/>;
 let art;
 switch(kind){
 case "path":art=<><path d="m15 35 9-5 20 12-9 6z" fill="#d7b77c"/><path d="m21 37 15 9M27 33l15 9" stroke="#f0d2a2" strokeWidth="2.5" strokeLinecap="round"/></>;break;
 case "tree":art=<><path d="M30 37V17" stroke="#8d6043" strokeWidth="5" strokeLinecap="round"/><circle cx="22" cy="23" r="10" fill="#6d9c72"/><circle cx="38" cy="23" r="11" fill="#78975d"/><circle cx="30" cy="14" r="11.5" fill="#a7c178"/><path d="M29 27q5-4 10-2" stroke="#c6d391" strokeWidth="1.7" fill="none"/></>;break;
 case "flowers":art=<>{[[-9,0],[8,3],[1,-8]].map(([x,y],i)=><g key={i} transform={`translate(${30+x} ${27+y})`}><path d="M0 0v13" stroke="#548a65" strokeWidth="2"/><path d="M0 8q-7-7-9-1Q-4 12 0 9" fill="#75a17a"/>{[0,1,2,3,4].map(k=><circle key={k} cx={Math.cos(k*1.256)*4} cy={Math.sin(k*1.256)*4} r="3.7" fill={["#d49caf","#f1d282","#bca9d4"][i]}/>)}<circle r="2.5" fill="#edb35b"/></g>)}</>;break;
 case "pond":art=<><ellipse cx="30" cy="36" rx="17" ry="9" fill="#82c4c1" stroke="#5f9ca2" strokeWidth="2"/><path d="M19 35q7-3 14 0m-4 5q8 2 14-2" fill="none" stroke="#d5e9d3" strokeWidth="1.6" strokeLinecap="round"/><ellipse cx="37" cy="32" rx="5" ry="2.5" fill="#679e75"/><circle cx="37" cy="31" r="2.5" fill="#e4b1bf"/></>;break;
 case "bench":art=<><path d="M17 31v10m25-12v11" stroke="#6f5947" strokeWidth="4" strokeLinecap="round"/><path d="m15 28 27-3 7 5-28 5z" fill="#c89a64" stroke="#a8784c" strokeWidth="1.3"/><path d="m16 26-1-13 27-3 1 14z" fill="#ca9861" stroke="#a57849" strokeWidth="1.5"/><path d="m17 20 26-3" stroke="#f3c490" strokeWidth="2"/></>;break;
 case "kiosk":art=<><path d="M15 38V21h30v17Z" fill="#b58954" stroke="#7e694f"/><path d="M18 38V27h24v11" fill="#e7d0a0"/><path d="M15 18v10m30-10v10" stroke="#5e5f46" strokeWidth="3"/><path d="M12 13h36l4 10H8z" fill="#789f83"/><path d="M17 13h5l-1 10h-7m16-10h5l1 10h-6m14-10h4l4 10h-6" fill="#f1e4bc"/><path d="M9 24h42" stroke="#527f64" strokeWidth="3"/></>;break;
 case "gate":art=<><path d="M16 38V13m28 25V13" stroke="#b48b59" strokeWidth="5" strokeLinecap="round"/><rect x="14" y="11" width="32" height="12" rx="4" fill="#6e986a" stroke="#e4bc82" strokeWidth="2"/><path d="M26 17q4-5 9-1-4 6-9 1Z" fill="#f1e4bc"/></>;break;
 case "rock":art=<><path d="m12 37 7-14 14-4 12 12-6 13-19-1z" fill="#9daba4"/><path d="m19 23 15-4 7 9-14 3z" fill="#c3c8b7"/><path d="m34 43 5-14 9-2 7 11-7 5z" fill="#84968e"/><path d="M15 31q8-11 15-1" stroke="#7d9e67" strokeWidth="3" fill="none"/></>;break;
 default:art=<><path d="M29 35v-8m3 2 3-5m-9 6-3-4" stroke="#699055" strokeWidth="1.6" strokeLinecap="round"/><path d="M20 42v-4m19 2v-4" stroke="#709b58" strokeWidth="1.4"/></>;
 }
 return <svg className={className} viewBox="0 0 60 55" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">{base}{art}</svg>;
}
const animalColors:Record<string,[string,string]>={fox:["#ce8958","#d6b256"],rabbit:["#ddc7ab","#769b79"],otter:["#91aaa1","#d0aa51"],duck:["#e1ca74","#82a9a6"],cat:["#9ba0ae","#d7a1b6"],hedgehog:["#b89c85","#a89bc5"],bear:["#ab846a","#709a76"],frog:["#a9c488","#d38466"]};
function GuestIcon({animal}:{animal:string}){
 const [fur,cloth]=animalColors[animal]??animalColors.fox;
 const pointed=animal==="fox"||animal==="cat", rabbit=animal==="rabbit", duck=animal==="duck",frog=animal==="frog";
 return <svg viewBox="0 0 58 58" aria-hidden="true" className="tumblewood-guest-icon" xmlns="http://www.w3.org/2000/svg">
 <circle cx="29" cy="29" r="28" fill="#f0e6c8"/><path d="M7 58q2-20 22-20t22 20" fill={cloth}/>
 {pointed?<><path d="M12 23 9 6 26 17m20 6 3-17-17 11" fill={fur} stroke="#725f52" strokeWidth="1.1" strokeLinejoin="round"/><path d="m15 17-3-7 9 7m22 0 3-7-9 7" fill="#f3d9bd"/></>:rabbit?<><ellipse cx="20" cy="13" rx="6" ry="12" fill={fur}/><ellipse cx="38" cy="13" rx="6" ry="12" fill={fur}/><ellipse cx="20" cy="11" rx="2.7" ry="8" fill="#e6afbd"/><ellipse cx="38" cy="11" rx="2.7" ry="8" fill="#e6afbd"/></>:duck?<path d="M27 12q-7-8 1-8 10 0 4 9" fill={fur}/>:<><circle cx="13" cy="17" r={frog?8:7} fill={fur}/><circle cx="45" cy="17" r={frog?8:7} fill={fur}/><circle cx="13" cy="17" r="3.6" fill="#e4d5bb"/><circle cx="45" cy="17" r="3.6" fill="#e4d5bb"/></>}
 <ellipse cx="29" cy="30" rx="21" ry="19" fill={fur}/>
 {animal==="hedgehog"&&<path d="m9 28 0-11 6 3 4-11 6 5 6-7 5 7 8-4 4 10 4 8-8-7-15-7-13 7z" fill="#795b4c"/>}
 <path d="M13 34q7-3 16 2 9-5 16-2-2 14-16 14t-16-14" fill="#f8e5cb"/>
 <ellipse cx="21" cy="28" rx="2.3" ry="3.4" fill="#39403a"/><ellipse cx="37" cy="28" rx="2.3" ry="3.4" fill="#39403a"/>
 <circle cx="20.4" cy="27" r=".8" fill="white"/><circle cx="36.4" cy="27" r=".8" fill="white"/>
 {duck?<ellipse cx="29" cy="36" rx="8" ry="3.5" fill="#d9a34d"/>:<><path d="m26 34 3-2 3 2-3 3z" fill="#5c5549"/><path d="M25 39q4 3 8 0" fill="none" stroke="#6e594b" strokeWidth="1.25" strokeLinecap="round"/></>}
 <path d="M14 46q15 6 30 0l-3 8H17Z" fill={cloth}/><path d="M34 50 43 54 41 58 33 55Z" fill={cloth}/>
 </svg>;
}
function WeatherIcon({weather}:{weather:string}){const Icon=weather==="starlight"?Moon:weather==="spring-rain"?CloudRain:Sun;return <Icon size={16} aria-hidden="true"/>}

// Touch movement responds on the initial press, with a bounded repeat while
// held. Keyboard/screen-reader clicks still perform exactly one step.
function HoldDirection({label,onMove,children}:{label:string;onMove:()=>void;children:ReactNode}){
 const current=useRef(onMove);current.current=onMove;
 const start=useRef<ReturnType<typeof setTimeout>|null>(null),repeat=useRef<ReturnType<typeof setInterval>|null>(null);
 const stop=useCallback(()=>{if(start.current!==null)clearTimeout(start.current);if(repeat.current!==null)clearInterval(repeat.current);start.current=repeat.current=null;},[]);
 useEffect(()=>stop,[stop]);
 const down=(e:PointerEvent<HTMLButtonElement>)=>{
  if(!e.isPrimary||e.button!==0)return;
  e.preventDefault();stop();current.current();
  try{e.currentTarget.setPointerCapture(e.pointerId)}catch{/* browser lacks pointer capture */}
  start.current=setTimeout(()=>{current.current();repeat.current=setInterval(()=>current.current(),145)},300);
 };
 return <button type="button" aria-label={label} onPointerDown={down} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onPointerLeave={e=>{if(!e.currentTarget.hasPointerCapture?.(e.pointerId))stop()}} onContextMenu={e=>e.preventDefault()} onClick={e=>{if(e.detail===0)current.current()}}>{children}</button>;
}

export function Tumblewood({state,username,onAction,timeRemaining}:PartyModeProps){
 const data=state.data as unknown as Partial<Data>;
 const size=data.size??5,gate=data.gate??22,board=data.board??[];
 const guests=data.guests??[],stock=data.stock??{},weather=data.weather??"morning";
 const reachable=data.reachable??[],accessible=data.accessible??[],owners=data.owners??{};
 const preview=data.preview??defaultResult,result=data.result??preview,contract=data.contract;
 const [tool,setTool]=useState<TileID>("path");
 const initialCell=[gate-size,gate-1,gate+1].find(i=>board[i]==="grass")??gate-size;
 const [selected,setSelected]=useState<number|null>(initialCell);
 const [view,setView]=useState<"scene"|"plan">(()=>{try{return localStorage.getItem("briworld.tumblewood.view")==="plan"?"plan":"scene"}catch{return"scene"}});
 const chooseView=(next:"scene"|"plan")=>{setView(next);try{localStorage.setItem("briworld.tumblewood.view",next)}catch{/* available without persistence */}};
 const [rotation,setRotation]=useState(0);
 const [quickPlace,setQuickPlace]=useState(quickPlacePreference);
 const [guestDetails,setGuestDetails]=useState(false);
 const [guideID,setGuideID]=useState<string|null>(null);
 const toggleGuide=(id:string)=>setGuideID(old=>old===id?null:id);
 const changeQuickPlace=()=>setQuickPlace(v=>{const next=!v;try{localStorage.setItem("briworld.tumblewood.quickPlace",String(next))}catch{/* still usable */}return next});
 const [webglUnavailable,setWebglUnavailable]=useState(false);
 const [pending,setPending]=useState<number|null>(null);
 const pendingRef=useRef<PendingAction|null>(null);
 const [actionNotice,setActionNotice]=useState("");
 const [pendingCell,setPendingCell]=useState<{cell:number;kind:"place"|"remove";tile?:TileID}|null>(null);
 const [celebrate,setCelebrate]=useState(false);
 const previousHappy=useRef(0);
 const [confirmOpen,setConfirmOpen]=useState(false);
 const keyboardZone=useRef<HTMLDivElement>(null);
 const {settings,keyFor,matchesKey}=useArcadeControls();
 const active=Object.prototype.hasOwnProperty.call(state.scores,username),locked=state.locked.includes(username),playing=state.phase==="playing";
 const buildable=playing&&active&&!locked;
 const selectedType=selected==null?null:board[selected];
 const remaining=data.budget_remaining??16;
 const canPlace=buildable&&selected!==null&&selectedType==="grass"&&(stock[tool]??0)>0&&remaining>0&&pending==null;
 const canRemove=buildable&&selected!==null&&owners[selected]===username&&pending==null;
 const clearPending=useCallback(()=>{pendingRef.current=null;setPending(null);setPendingCell(null)},[]);
 useEffect(()=>{setTool("path");setSelected(initialCell);setConfirmOpen(false);setActionNotice("");setGuideID(null);clearPending();previousHappy.current=0;setCelebrate(false)},[state.round,gate,size,clearPending]);
 // The board revision is shared: a teammate's move is not our acknowledgement.
 // The server keeps the latest receipt for this viewer, even when another move
 // wins the next broadcast. Old deployments can still reconcile by board state.
 useEffect(()=>{setConfirmOpen(false)},[data.revision,state.phase,locked]);
 useEffect(()=>{
  const action=pendingRef.current;if(!action)return;
  if(!playing||locked){clearPending();return;}
  if((data.revision??0)<=action.revision||action.kind==="open")return;
  const receipt=data.own_move??data.last_move;
  if(receipt&&receipt.player===username&&receipt.revision>action.revision&&receipt.kind===action.kind&&receipt.cell===action.number&&(action.kind!=="place"||receipt.tile===action.choice)){
   clearPending();return;
  }
  const cell=action.number;
  if(cell==null)return;
  if(action.kind==="place"){
   if(board[cell]===action.choice&&owners[cell]===username){clearPending();return;}
   if(board[cell]!=="grass"){clearPending();setActionNotice("Another ranger just used that meadow. Choose a different tile.");return;}
   if((stock[action.choice??""]??0)<1||remaining<1){clearPending();setActionNotice("Your team used the remaining supplies. Choose another piece or remove one you placed.");return;}
  }else if(action.kind==="remove"&&owners[cell]!==username){
   clearPending();if(board[cell]!=="grass")setActionNotice("That tile changed before your removal arrived.");
  }
 },[data.revision,data.own_move,data.last_move,playing,locked,board,owners,stock,remaining,username,clearPending]);
 useEffect(()=>{if(pending==null)return;const timer=setTimeout(()=>{clearPending();setActionNotice("Still waiting for the park. Check the tile, then try again if nothing changed.");},3000);return()=>clearTimeout(timer);},[pending,clearPending]);
 useEffect(()=>{if(!playing)return;const n=preview.guests_happy;if(n>previousHappy.current){setCelebrate(true);const timer=setTimeout(()=>setCelebrate(false),720);previousHappy.current=n;return()=>clearTimeout(timer)}previousHappy.current=n;setCelebrate(false)},[preview.guests_happy,playing]);
 useEffect(()=>{if(!stock[tool]){const next=palette.find(x=>(stock[x.id]??0)>0);if(next)setTool(next.id)}},[data.revision]);
 const selectCell=useCallback((cell:number)=>{if(Number.isInteger(cell)&&cell>=0&&cell<size*size)setSelected(cell)},[size]);
 const unavailable=useCallback(()=>{setWebglUnavailable(true);setView("plan")},[]);
 const moveSelection=(dx:number,dy:number)=>{
  setSelected(old=>{if(old==null)return initialCell;const x=Math.max(0,Math.min(size-1,old%size+dx));const y=Math.max(0,Math.min(size-1,Math.floor(old/size)+dy));return y*size+x});
 };
 const perform=(action:PartyAction)=>{
  if(!buildable||pendingRef.current)return;
  pendingRef.current={...action,revision:data.revision??0};setActionNotice("");setPending(data.revision??0);
  if((action.kind==="place"||action.kind==="remove")&&typeof action.number==="number"){
   setPendingCell({cell:action.number,kind:action.kind,tile:action.choice as TileID|undefined});
  }
  onAction(action);
 };
 const activateCell=(cell:number,allowQuick=true)=>{
  if(!Number.isInteger(cell)||cell<0||cell>=size*size)return;
  selectCell(cell);
  if(allowQuick&&quickPlace&&buildable&&!pendingRef.current&&board[cell]==="grass"&&(stock[tool]??0)>0&&remaining>0){
   perform({kind:"place",number:cell,choice:tool});
  }
 };
 const place=()=>{if(canPlace&&selected!==null)perform({kind:"place",number:selected,choice:tool})};
 const remove=()=>{if(canRemove&&selected!==null)perform({kind:"remove",number:selected})};
 const interact=()=>{if(canPlace)place();else if(canRemove)remove();};
 const actionRef=useRef({moveSelection,interact});actionRef.current={moveSelection,interact};
 useEffect(()=>{if(selected===null||view!=="plan"||!(document.activeElement instanceof HTMLElement)||!document.activeElement.classList.contains("tumblewood-tile"))return;keyboardZone.current?.querySelector<HTMLButtonElement>(`[data-cell="${selected}"]`)?.focus({preventScroll:true});},[selected,view]);
 const handleKeys=(event:KeyboardEvent<HTMLDivElement>)=>{
  if(event.altKey||event.ctrlKey||event.metaKey)return;
  const code=event.code;const target=event.target as HTMLElement;
  if(["INPUT","TEXTAREA"].includes(target.tagName)||target.isContentEditable)return;
  if(matchesKey("moveLeft",code)){event.preventDefault();moveSelection(-1,0)}
  else if(matchesKey("moveRight",code)){event.preventDefault();moveSelection(1,0)}
  else if(matchesKey("moveUp",code)){event.preventDefault();moveSelection(0,-1)}
  else if(matchesKey("moveDown",code)){event.preventDefault();moveSelection(0,1)}
  else if(matchesKey("interact",code)||(matchesKey("confirm",code)&&target.tagName!=="BUTTON")){event.preventDefault();interact()}
  else if(matchesKey("cancel",code)){event.preventDefault();setSelected(null)}
 };
 useEffect(()=>{
  if(!settings.gamepadEnabled||!navigator.getGamepads)return;
  let raf=0,held="",lastAt=0;
  const tick=(now:number)=>{
   raf=requestAnimationFrame(tick);const el=keyboardZone.current;
   if(!el?.contains(document.activeElement)||document.visibilityState==="hidden")return;
   const pad=Array.from(navigator.getGamepads()).find(g=>g?.connected);
   if(!pad)return;
   const x=pad.axes[0]??0,y=pad.axes[1]??0;
   const key=pad.buttons[14]?.pressed||x<-.6?"left":pad.buttons[15]?.pressed||x>.6?"right":pad.buttons[12]?.pressed||y<-.6?"up":pad.buttons[13]?.pressed||y>.6?"down":pad.buttons[0]?.pressed?"place":"";
   if(key&&(key!==held||now-lastAt>240&&key!=="place")){
     held=key;lastAt=now;const a=actionRef.current;
     if(key==="left")a.moveSelection(-1,0);else if(key==="right")a.moveSelection(1,0);else if(key==="up")a.moveSelection(0,-1);else if(key==="down")a.moveSelection(0,1);else a.interact();
   }
   if(!key)held="";
  };raf=requestAnimationFrame(tick);return()=>cancelAnimationFrame(raf);
 },[settings.gamepadEnabled]);
 const openGates=()=>{
  if(!buildable||pending!==null)return;
  if((preview.guests_happy<guests.length||contract&&!preview.contract?.satisfied)&&!confirmOpen){setConfirmOpen(true);return;}
  perform({kind:"open"});setConfirmOpen(false);
 };
 const selectedName=selected!==null?`Row ${Math.floor(selected/size)+1}, tile ${selected%size+1}`:"Choose a tile";
 const selectedMeta=selectedType?titleFor(selectedType):"";
 const rating=playing?preview:result;
 const guidedGuest=playing?guests.find(g=>g.id===guideID):undefined;
 const guideTiles=guidedGuest?board.flatMap((tile,i)=>{
  if(tile==="rock"||tile==="gate"||tile==="path")return [];
  const distance=Math.abs(i%size-gate%size)+Math.abs(Math.floor(i/size)-Math.floor(gate/size));
  return (guidedGuest.zone==="quiet"?distance>=3:guidedGuest.zone==="near"?distance<=2:true)?[i]:[];
 }):[];
 const partialVisitors=rating.visits.filter(v=>v.points>0&&!v.satisfied).length;
 const contributed=Object.entries(owners).filter(([,name])=>name===username).map(([cell])=>Number(cell));
 const connectedContribution=contributed.filter(i=>reachable.includes(i)||accessible.includes(i)&&board[i]!=="grass").length;
 const marker=contract?.kind==="landmark"?contract.cell??0:null;
 const contractReady=rating.contract?.satisfied??false;
 const welcomeText=playing?data.layout??"Build a little woodland worth visiting.":"The gates are open!";
 const statusText=!playing?state.phase==="done"?"Expedition complete":"Visitors have arrived":!active?"Watching this woodland":locked?"Waiting for your fellow rangers":"Build together";
 const style={"--tw-touch-scale":String(settings.touchScale),"--tw-touch-spacing":`${settings.touchSpacing}px`,"--tw-touch-opacity":String(settings.touchOpacity)} as CSSProperties;
 return <section className="tumblewood" aria-label="Tumblewood park game" data-control-side={settings.touchLayout} data-motion={settings.reducedMotion?"reduced":"full"} style={style}>
  <header className="tumblewood-header">
   <div className="tumblewood-heading"><div className="tumblewood-brand-icon"><Trees size={26} strokeWidth={1.8}/></div><div><p className="tumblewood-overline">THE LITTLE WOODLANDS <span> / </span> SEASON {state.round}</p><h2>Tumblewood<span>.</span></h2><p>{welcomeText}</p></div></div>
   <div className="tumblewood-header-stats"><div className="tumblewood-weather" title={weatherNames[weather]??weather} aria-label={weatherNames[weather]??weather}><WeatherIcon weather={weather}/><span>{weatherNames[weather]??weather}</span></div><div className="tumblewood-timer"><Clock3 size={15}/><span>{Math.max(0,timeRemaining)}s</span></div></div>
  </header>
  <div className="tumblewood-mission">
   <div className="tumblewood-mission-wish"><Info size={16}/><span><strong>Every guest has two wishes.</strong> Both wishes must touch a connected path. Check each guest’s preferred area and spacing.</span></div>
   <div className="tumblewood-score-preview" data-celebrating={celebrate?"true":"false"} aria-live="polite" aria-label={`${rating.guests_happy} of ${guests.length} visitors delighted, ${rating.earned} points`}><Heart size={15} fill="currentColor"/><b>{rating.guests_happy}/{guests.length}</b><span>delighted</span><i/><Sparkles size={14}/><b>{rating.earned}</b><span>pts</span></div>
  </div>
  {contract&&<div className="tumblewood-contract" data-kind={contract.kind} data-target={contract.target} data-feature={contract.feature??""} data-cell={contract.cell??0} data-complete={contractReady?"true":"false"} aria-label={`Ranger contract: ${contract.title}. ${contract.description}`}>
   <div className="tumblewood-contract-icon">{contractReady?<Check size={20}/>:contract.kind==="landmark"?<Flag size={20}/>:<Target size={20}/>}</div>
   <div className="tumblewood-contract-copy"><p>RANGER CONTRACT <span>· +10 BONUS</span></p><b>{contract.title}</b><small>{contract.description}</small></div>
   <div className="tumblewood-contract-progress"><b>{rating.contract?.detail??"Build to complete"}</b><span>{playing?contractReady?"On track · delight all guests":"Optional bonus":rating.bonus>0?"Earned +10":contractReady?"All guests needed":"Not completed"}</span></div>
  </div>}
  <div className="tumblewood-quick-wishes" aria-label="Visitor wishes at a glance">{guests.map(g=><button type="button" key={g.id} aria-label={`Show ${g.name}’s preferred area`} aria-pressed={guideID===g.id} disabled={!playing} onClick={()=>toggleGuide(g.id)}><GuestIcon animal={g.animal}/><span><b>{g.name}</b><small>{g.features.map(titleFor).join(" + ")} · {zoneShort(g.zone)} · {spacingShort(g)}</small></span>{rating.visits.find(v=>v.guest.id===g.id)?.satisfied&&<Check size={11}/>}</button>)}</div>
  <div className="tumblewood-workspace">
   <div className="tumblewood-main">
    <div className="tumblewood-map-shell" ref={keyboardZone} tabIndex={0} onKeyDown={handleKeys} aria-label="Park editing area. Use your movement keys to select a tile and interact to place or remove a piece.">
     <div className="tumblewood-map-toolbar">
      <div><span className="tumblewood-pip"/><span>{view==="scene"?"Live 3D woodland":"Park planner"}</span></div>
      <div className="tumblewood-map-buttons">
       {!webglUnavailable&&<button type="button" aria-pressed={view==="scene"} onClick={()=>chooseView("scene")} title="3D view"><Trees size={15}/> <span>3D</span></button>}
       <button type="button" aria-pressed={view==="plan"} onClick={()=>chooseView("plan")} title="Plan view"><Grid2X2 size={15}/> <span>Plan</span></button>
       {view==="scene"&&<><button type="button" aria-label="Rotate island left" onClick={()=>setRotation(r=>r-1)}><RotateCcw size={15}/></button><button type="button" aria-label="Rotate island right" onClick={()=>setRotation(r=>r+1)}><RotateCw size={15}/></button></>}
      </div>
     </div>
     {guidedGuest&&<div className="tumblewood-map-guide" aria-live="polite"><MapPin size={15}/><span><b>{guidedGuest.name}: {zoneShort(guidedGuest.zone)}</b> · Blue cells are in the preferred area; bright blue cells already touch a connected route.</span><button type="button" onClick={()=>setGuideID(null)} aria-label="Clear visitor area guide">Clear</button></div>}
     <div className="tumblewood-scene-frame">
      {view==="scene"&&!webglUnavailable?<Suspense fallback={<div className="tumblewood-loading-panel">Your woodland is settling into place…</div>}><Diorama board={board} guideTiles={guideTiles} accessible={accessible} reachable={reachable} selected={selected} marker={marker} markerComplete={contractReady} pendingCell={pendingCell?.cell??null} size={size} weather={weather} guests={guests.map(g=>({...g,happy:rating.visits.find(v=>v.guest.id===g.id)?.satisfied??false}))} revealing={!playing} reducedMotion={settings.reducedMotion} rotation={rotation} onSelect={cell=>{activateCell(cell);if(!quickPlace)keyboardZone.current?.focus({preventScroll:true})}} onUnavailable={unavailable}/></Suspense>:<div className={"tumblewood-plan-view tumblewood-weather-"+weather}>
       <div className="tumblewood-plan-card"><div className="tumblewood-plan-grid" role="group" aria-label="Park tiles" style={{gridTemplateColumns:`repeat(${size},minmax(0,1fr))`}}>
        {board.map((tile,i)=><button key={i} type="button" data-guided={guideTiles.includes(i)?accessible.includes(i)?"reachable":"zone":undefined} className={`tumblewood-tile ${reachable.includes(i)?"tumblewood-reachable":""} ${accessible.includes(i)?"tumblewood-accessible":""} ${selected===i?"tumblewood-selected":""} ${marker===i?(contractReady?"tumblewood-landmark tumblewood-landmark-done":"tumblewood-landmark"):""} ${pendingCell?.cell===i?"tumblewood-tile-pending":""}`} aria-label={`${titleFor(tile)}, row ${Math.floor(i/size)+1}, tile ${i%size+1}${guideTiles.includes(i)?accessible.includes(i)?", reachable preferred area":", preferred area":""}`} aria-pressed={selected===i} data-cell={i} onClick={e=>activateCell(i,e.detail!==0)}><PieceIcon kind={pendingCell?.cell===i&&pendingCell.kind==="place"&&tile==="grass"?pendingCell.tile??tool:tile}/>{marker===i&&<span className="tumblewood-marker-tag" title="Ranger trail marker"><Flag size={10}/></span>}{owners[i]&&owners[i]!==username&&<span className="tumblewood-tile-tag" title={owners[i]}>{owners[i].slice(0,1).toUpperCase()}</span>}{tile==="gate"&&<span className="tumblewood-gate-tag">GATE</span>}</button>)}
       </div><div className="tumblewood-plan-key"><span><i/>Connected route</span><span><i/>Reachable wish</span><span><i/>Meadow</span>{marker!==null&&<span className="tumblewood-key-marker"><Flag size={11}/>Trail marker</span>}</div></div>
      </div>}
     </div>
     <div className="tumblewood-map-footer"><span><MapPin size={14}/><b>{selectedName}</b>{selectedMeta&&<span> · {selectedMeta}</span>}</span><span className="tumblewood-touch-hint">{quickPlace?"Tap a meadow to build":"Tap to select, then Place"}</span><span className="tumblewood-keyhint">{[keyFor("moveLeft"),keyFor("moveUp"),keyFor("moveDown"),keyFor("moveRight")].map(formatArcadeKey).join(" ")} <span>move</span> · {formatArcadeKey(keyFor("interact"))} <span>build</span></span></div>
    </div>
    {playing&&<div className="tumblewood-editor">
     <div className="tumblewood-editor-head"><div><h3>Ranger's satchel</h3><p>{quickPlace?"Choose a piece, then tap a meadow to build.":"Choose a piece and a meadow tile."}</p></div><button type="button" className="tumblewood-quick-toggle" aria-label="Tap to build" aria-pressed={quickPlace} onClick={changeQuickPlace}><Hand size={15}/><span>Tap build</span><i>{quickPlace?"ON":"OFF"}</i></button><div className="tumblewood-budget"><strong>{remaining}</strong><span>pieces left</span><div className="tumblewood-budget-meter"><i style={{width:`${Math.max(0,Math.min(100,remaining/(data.budget??16)*100))}%`}}/></div></div></div>
     <div className="tumblewood-palette" role="group" aria-label="Building pieces">{palette.map(item=><button key={item.id} type="button" className="tumblewood-piece" aria-label={`${item.name}, ${stock[item.id]??0} left`} aria-pressed={tool===item.id} disabled={!buildable||!(stock[item.id]>0)} onClick={()=>setTool(item.id)}><PieceIcon kind={item.id}/><span>{item.name}<small>{item.hint}</small></span><b>{stock[item.id]??0}</b></button>)}</div>
     <div className="tumblewood-controls" data-layout={settings.touchLayout}>
      <div className="tumblewood-dpad" aria-label="Move tile selection">
       <HoldDirection label="Select tile left" onMove={()=>moveSelection(-1,0)}><ArrowLeft/></HoldDirection><HoldDirection label="Select tile up" onMove={()=>moveSelection(0,-1)}><ArrowUp/></HoldDirection><HoldDirection label="Select tile down" onMove={()=>moveSelection(0,1)}><ArrowDown/></HoldDirection><HoldDirection label="Select tile right" onMove={()=>moveSelection(1,0)}><ArrowRight/></HoldDirection>
      </div>
      <div className="tumblewood-build-actions"><button className="tumblewood-undo" type="button" disabled={!canRemove} aria-label="Remove selected piece" onClick={remove}><Trash2 size={16}/></button><button className="tumblewood-cta" type="button" disabled={!canPlace} onClick={place}>{pendingCell?.kind==="place"?"Building…":`Place ${titleFor(tool)}`} <ChevronRight size={16}/></button></div>
     </div>
     <p className="tumblewood-action-state" aria-live="polite">{actionNotice?actionNotice:pendingCell?pendingCell.kind==="place"?"Planting your piece…":"Packing your piece…":!active?"Spectators can inspect the park.":locked?"You opened your gates. The others can continue building.":selected===null?"Select a tile to build.":selectedType==="grass"?`${titleFor(tool)} ready to place`:canRemove?"Your piece is selected. You can remove it and recover the piece.":selectedType==="rock"?"Protected boulders are part of the island.":selectedType==="gate"?"The entrance is fixed. Connect a path beside it.":"This tile is already occupied."}</p>
    </div>}
    {!playing&&<div className="tumblewood-reveal"><div className="tumblewood-reveal-title"><Sparkles size={22}/><div><p>{state.phase==="done"?"WOODLAND JOURNEY COMPLETE":"OPENING DAY"}</p><h3>{result.guests_happy===guests.length?"A little paradise!":result.earned>0?"A lovely beginning":"There is always tomorrow"}</h3></div><strong>+{result.earned}<small>round pts</small></strong></div><div className="tumblewood-reveal-line"><span>{result.connected_paths} connected paths</span><span>{result.guests_happy} happy visitors</span>{partialVisitors>0&&<span>{partialVisitors} partly delighted {partialVisitors===1?"guest":"guests"}</span>}{result.bonus>0&&<span className="tumblewood-bonus">+{result.bonus} ranger contract bonus</span>}</div>{active&&Object.keys(state.scores).length>1&&<div className="tumblewood-contribution"><Leaf size={16}/><div><b>Your contribution</b><span>{contributed.length>0?`${contributed.length} retained ${contributed.length===1?"piece":"pieces"} · ${connectedContribution} on the connected route or reachable`:"Your team built this woodland together."}</span></div></div>}</div>}
   </div>
   <aside className="tumblewood-aside" data-details={guestDetails?"expanded":"collapsed"}>
    <button type="button" className="tumblewood-landscape-details" aria-expanded={guestDetails} onClick={()=>setGuestDetails(v=>!v)}>Visitor details {guestDetails?"−":"+"}</button>
    <div className="tumblewood-guests">
     <div className="tumblewood-guest-heading"><div><p className="tumblewood-overline">THE VISITOR LIST</p><h3>{playing?"Coming to town":"Visitor journal"}</h3></div><span>{guests.length} guests</span></div>
     {guests.map(g=>{const visit=rating.visits.find(v=>v.guest.id===g.id);const satisfied=visit?.satisfied??false;const points=visit?.points??0;
       return <article key={g.id} data-zone={g.zone??"any"} data-distance={g.pair_distance??2} className={`tumblewood-guest ${satisfied?"tumblewood-guest-happy":""}`}><div className="tumblewood-guest-profile"><GuestIcon animal={g.animal}/><div><b>{g.name}</b><p>{g.wish}</p></div>{satisfied?<span className="tumblewood-guest-check" title="Delighted"><Check size={15}/></span>:<span className="tumblewood-guest-points">{points}/50</span>}</div><div className="tumblewood-guest-features">{g.features.map((f,index)=><span key={f} data-reached={(visit?.feature_reached?.[index]??satisfied)?"yes":"no"} title={(visit?.feature_reached?.[index]??satisfied)?"Reachable within this guest’s preferred area":"Not reachable in this guest’s preferred area"}><PieceIcon kind={f}/>{titleFor(f)}{(visit?.feature_reached?.[index]??satisfied)&&<Check className="tumblewood-wish-check" size={13}/>}</span>)}</div><div className="tumblewood-zone"><MapPin size={11}/><span>{zoneName(g.zone)} · {spacingName(g)}</span>{playing&&<button type="button" className="tumblewood-guide-button" aria-label={`Show ${g.name}’s preferred area`} aria-pressed={guideID===g.id} onClick={()=>toggleGuide(g.id)}>{guideID===g.id?"Hide":"Show"} area</button>}</div><div className="tumblewood-guest-detail">{visit?.detail??"Waiting for a route"}</div></article>
     })}
     <div className="tumblewood-help"><Leaf size={17}/><p>Diagonal paths don't connect. Guests now want different areas and spacing each expedition. Delight them all and finish your ranger contract for +10.</p></div>
    </div>
    <div className="tumblewood-open">
     <div className="tumblewood-open-status"><span className="tumblewood-pip"/><span>{statusText}</span><b>{state.locked.length}/{Object.keys(state.scores).length}</b></div>
     {playing?<>
       <button type="button" className="tumblewood-cta tumblewood-open-gates" disabled={!buildable||pending!==null} onClick={openGates}>{locked?<><Check size={18}/> Gates opened</>:confirmOpen?<><DoorOpen size={18}/> {preview.guests_happy===guests.length?"Open without bonus?":"Open with current wishes?"}</>:<><DoorOpen size={18}/> Open the gates</>}</button>
       {confirmOpen?<button type="button" className="tumblewood-ghost-button" onClick={()=>setConfirmOpen(false)}>Keep building</button>:<p>{locked?"Your team's remaining rangers can finish.":active?"Open when you're satisfied with the park. Everyone builds the same island.":"Watch your fellow rangers create a park."}</p>}
     </>:<p>{state.phase==="done"?"Thanks for visiting Tumblewood.":"Enjoy the visitors before the next island opens."}</p>}
    </div>
    {data.last_move&&<div className="tumblewood-log" aria-live="polite"><Flower2 size={14}/><span><b>{data.last_move.player===username?"You":data.last_move.player}</b> {data.last_move.kind==="remove"?"removed":"placed"} {titleFor(data.last_move.tile).toLowerCase()}.</span></div>}
   </aside>
  </div>
  <footer className="tumblewood-footer"><span>ISLAND {state.round} / {state.total}</span><span><Sparkles size={12}/> {state.scores[username]??0} total park points</span><span>COOPERATIVE EXPEDITION</span></footer>
 </section>;
}
export default Tumblewood;
