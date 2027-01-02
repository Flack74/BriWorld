import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Bell, Check, Clock3, Footprints, Ghost, LockKeyhole, MapPin, Search, ShieldCheck, Sparkles, Users, Vote } from 'lucide-react';
import { formatArcadeKey, useArcadeControls } from '@/hooks/useArcadeControls';
import type { PartyModeProps } from './types';
import GhostlightHotelScene, { HotelPropIcon, cellLabel } from './GhostlightHotelScene';
import type {HotelProp} from './GhostlightHotelScene';
import './MysteryArcade.css';
import {useMysteryGamepad,type MysteryPadAction} from './MysteryGamepad';

type Request={prop:string;name:string;target:number;via?:number;guest?:string;brief?:string;tint?:string};
type Plan={kind:'move'|'prank'|'inspect'|'guard'|'wait';prop?:string;from?:number;to?:number};
type HotelResult={player:string;vote:string;points:number;request?:Request;completed:boolean;prankster:boolean};
interface HotelData {
 stage:'service'|'deduction'|'reveal'|'done';
 night_title?:string;night_brief?:string;
 turn:number;turn_total:number;players:string[];props:HotelProp[];
 fulfilled:number;request_total:number;log:string[];reports:{player:string;text:string}[];
 role?:'bellhop'|'prankster';request?:Request;prank_used?:boolean;note?:string;note_shared?:boolean;own_plan?:Plan;own_vote?:string;plan_feedback?:string;
 prankster?:string;caught?:boolean;prank_happened?:boolean;results?:HotelResult[];
}
const adjacent=(a:number,b:number)=>a>=0&&b>=0&&a<16&&b<16&&Math.abs(Math.floor(a/4)-Math.floor(b/4))+Math.abs(a%4-b%4)===1;
function HotelButton({children,onClick,disabled=false,pressed,className='',label}: {children:ReactNode;onClick:()=>void;disabled?:boolean;pressed?:boolean;className?:string;label?:string}){
 return <button type="button" className={'mystery-btn '+className} onClick={onClick} disabled={disabled} aria-pressed={pressed} aria-label={label}>{children}</button>;
}
function HotelGhost({prank=false}:{prank?:boolean}){
 return <svg viewBox="0 0 134 132" aria-hidden="true" className="gh-mascot">
   <ellipse cx="66" cy="124" rx="48" ry="5" fill="#110f1c55"/>
   <path d="M29 92q-12 7-18-3-3-10 17-20m76 1q20 8 17 20-10 8-19 2" fill="#c6bae6" stroke="#553961" strokeWidth="3" strokeLinejoin="round"/>
   <path d="M66 19q37 0 40 42l6 44-12-4-12 14-14-12-14 12-14-12-12 10-14-11 6-42q3-41 40-41" fill={prank?'#b3a3da':'#d5c7f0'} stroke="#553961" strokeWidth="3"/>
   <path d="M31 79q28 18 70 0l4 16q-39 17-78-1Z" fill="#9f8cc8" opacity=".4"/>
   <ellipse cx="50" cy="66" rx="6" ry="9" fill="#382945"/><ellipse cx="83" cy="66" rx="6" ry="9" fill="#382945"/><circle cx="48" cy="63" r="2" fill="#fff"/><circle cx="81" cy="63" r="2" fill="#fff"/>
   <ellipse cx="39" cy="80" rx="8" ry="4" fill="#e3a2b9"/><ellipse cx="94" cy="80" rx="8" ry="4" fill="#e3a2b9"/>
   <path d={prank?'M55 87q10-12 22-1':'M55 84q11 10 22 0'} stroke="#6a445f" strokeWidth="2.7" strokeLinecap="round" fill="none"/>
   <path d="M37 33 41 9h51l7 24Z" fill="#773d56" stroke="#39263e" strokeWidth="3"/>
   <path d="M37 30q30 5 62 0l-2 7q-29 6-59 0Z" fill="#e9bc78"/>
   <path d="M62 17h10l4 4-9 7-9-7Z" fill="#f0d89c"/>
 </svg>
}

function HotelRound({state,username,onAction,timeRemaining}:PartyModeProps){
 const data=state.data as unknown as HotelData;
 const {settings,matchesKey,keyFor}=useArcadeControls();
 const arena=useRef<HTMLElement>(null);
 useEffect(()=>{const scroller=arena.current?.closest<HTMLElement>('.bw-arena-scroll');if(scroller)scroller.scrollTop=0},[data.stage,state.round]);
 const [mode,setMode]=useState<Plan['kind']>('move');
 const [selected,setSelected]=useState<string|null>(null);
 const [target,setTarget]=useState<number|null>(null);
 const [cursor,setCursor]=useState(0);
 const [suspect,setSuspect]=useState('');
 useEffect(()=>{setMode('move');setSelected(null);setTarget(null);setSuspect('')},[data.turn,data.stage]);
 const playing=state.phase==='playing';
 const locked=state.locked.includes(username);
 const active=!!data.role;
 const editable=active&&!locked&&playing;
 const service=playing&&data.stage==='service';
 const voting=playing&&data.stage==='deduction';
 const props=data.props??[];
 const players=data.players??Object.keys(state.scores);
 const prop=props.find(p=>p.id===selected);
 const request=data.request;
 const requestProp=props.find(p=>p.id===request?.prop);
 const requestDone=!!request&&requestProp?.cell===request.target;
 const viaCell=request?.via!==undefined&&requestProp&&requestProp.cell!==request.target&&requestProp.cell!==request.via?request.via:null;
 const roleGuide=data.role==='prankster'?'Use one secret prank before ordinary moves, unless a secured delivery blocks it. Ordinary moves help you blend in; avoid the group vote.':data.role==='bellhop'?'Deliver your guest’s request and work with other staff. Inspect for clues or secure a completed delivery against pranks.':'Watch the hotel without seeing private requests or plans.';
 const own=data.own_plan;
 const validCells=(mode==='move'||mode==='prank')&&prop?Array.from({length:16},(_,i)=>i).filter(i=>adjacent(prop.cell,i)&&(mode==='prank'||!props.some(p=>p.cell===i))):mode==='inspect'?Array.from({length:16},(_,i)=>i):[];
 const chooseMode=(value:Plan['kind'])=>{setMode(value);setSelected(null);setTarget(null)};
 const chooseCell=(cell:number)=>{
  if(!editable||!service)return;
  setCursor(cell);
  if(mode==='inspect'){setTarget(cell);return}
  if(mode==='wait'||mode==='guard')return;
  if(prop&&validCells.includes(cell)){setTarget(cell);return}
  const occupied=props.find(p=>p.cell===cell);
  if(occupied){setSelected(occupied.id);setTarget(null)}
  else{setSelected(null);setTarget(null)}
 };
 const moveCursor=(dr:number,dc:number)=>setCursor(n=>Math.max(0,Math.min(3,Math.floor(n/4)+dr))*4+Math.max(0,Math.min(3,n%4+dc)));
 const canSubmit=editable&&service&&(mode==='wait'||mode==='guard'&&requestDone||mode==='inspect'&&target!==null&&!data.note||!!prop&&target!==null&&validCells.includes(target));
 const confirm=()=>{
  if(service&&canSubmit){
    if(mode==='wait')onAction({kind:'wait'});
    else if(mode==='guard'&&requestDone)onAction({kind:'guard',choice:request!.prop});
    else if(mode==='inspect')onAction({kind:'inspect',number:target!});
    else onAction({kind:mode,choice:selected!,number:target!});
  } else if(voting&&editable&&suspect)onAction({kind:'vote',choice:suspect});
 };
 const pad=(action:MysteryPadAction)=>{
  if(!editable)return;
  if(service){
   if(action==='left')moveCursor(0,-1);else if(action==='right')moveCursor(0,1);
   else if(action==='up')moveCursor(-1,0);else if(action==='down')moveCursor(1,0);
   else if(action==='interact')chooseCell(cursor);
   else if(action==='confirm')confirm();
   else if(action==='cancel'){setSelected(null);setTarget(null)}
  }else if(voting) {
   if(action==='left'||action==='up'||action==='right'||action==='down'){
    const at=players.indexOf(suspect),step=action==='left'||action==='up'?-1:1;
    setSuspect(players[at<0?(step>0?0:players.length-1):(at+step+players.length)%players.length]??'')
   }else if(action==='confirm'||action==='interact')confirm();else if(action==='cancel')setSuspect('');
  }
 };
 useMysteryGamepad(settings.gamepadEnabled&&editable,arena,pad);
 const handleKey=(event:KeyboardEvent<HTMLElement>)=>{
  const el=event.target as HTMLElement;
  if(!editable||['INPUT','TEXTAREA','SELECT'].includes(el.tagName))return;
  if(event.ctrlKey||event.altKey||event.metaKey)return;
  const moves=[['moveLeft',0,-1],['moveRight',0,1],['moveUp',-1,0],['moveDown',1,0]] as const;
  for(const [action,r,c] of moves){if(matchesKey(action,event.code)){event.preventDefault();if(service)moveCursor(r,c);else pad(r===-1?'up':r===1?'down':c===-1?'left':'right');return}}
  if(matchesKey('interact',event.code)){event.preventDefault();pad('interact')}
  // Only consume confirm on the arena itself or tile buttons; native buttons retain Enter activation.
  else if(matchesKey('confirm',event.code)&&(el===event.currentTarget||el.hasAttribute('data-cell')||event.code!=='Enter')){event.preventDefault();confirm()}
  else if(matchesKey('cancel',event.code)){setSelected(null);setTarget(null)}
 };
 const style={'--mystery-hit':`${Math.round(44*settings.touchScale)}px`,'--mystery-gap':`${Math.max(4,settings.touchSpacing)}px`,'--mystery-opacity':settings.touchOpacity} as CSSProperties;
 const visibleLogs=data.log??[];
 return <section ref={arena} className="mystery-stage gh-stage" data-reduced-motion={settings.reducedMotion} data-controls-side={settings.touchLayout} style={style} aria-label="Ghostlight Hotel" onKeyDown={handleKey} tabIndex={0}>
  <header className="mystery-hero gh-hero"><img src="/art/ghostlight-hotel.webp" alt=""/><div className="mystery-hero-shade"/>
   <div className="mystery-hero-copy"><div className="mystery-kicker"><Bell size={16}/> Grand Hotel · Night {state.round}/{state.total}</div><h2>Ghostlight Hotel</h2><p>{service?(data.night_title?data.night_title+' · '+data.night_brief:'Moonlight check-in. Keep the guests happy.'):voting?(data.night_title??'Someone has been playing tricks.'):'The night shift has ended.'}</p></div>
   <div className="mystery-phase"><span><Clock3 size={14}/> {timeRemaining}s</span><strong>{service?'SERVICE '+data.turn+'/'+data.turn_total:voting?'FINAL VOTE':'HOTEL AUDIT'}</strong><small>{state.locked.length}/{players.length} ready</small></div>
  </header>
  <div className="gh-progress" aria-label="Guest requests fulfilled"><div><Bell size={18}/><span><strong>{data.fulfilled??0}</strong> / {data.request_total??0} deliveries complete</span></div><div className="gh-progress-track">{Array.from({length:data.request_total??0},(_,i)=><span key={i} className={i<data.fulfilled?'full':''}/>)}</div></div>
  {service&&<div className="gh-workspace" data-request={!!request}>
    <div className="gh-arena mystery-panel">
      <div className="mystery-kicker"><MapPin size={14}/> Lobby floor <span>Shift {data.turn}/{data.turn_total}</span></div>
      <p className="mystery-muted">Every staff member makes one plan. The hotel resolves them together when the bell rings.</p>
      <GhostlightHotelScene props={props} cursor={cursor} selectedCell={prop?.cell??null} targetCell={target} requestCell={request?.target??null} viaCell={viaCell} validCells={validCells} reducedMotion={settings.reducedMotion} disabled={!editable} onCell={chooseCell} onFocusCell={setCursor}/>
      <div className="gh-board-legend"><span><i className="gh-legend-valid"/> Allowed destination</span><span><i className="gh-legend-target"/> Your guest's room</span>{viaCell!==null&&<span><i className="gh-legend-via"/> Suggested route stop</span>}<span><i className="gh-legend-current"/> Selection</span></div>
      {active&&<div className="gh-controls" data-side={settings.touchLayout}>
        <div className="gh-dpad" role="group" aria-label="Move selection"><HotelButton label="Move cursor up" className="gh-up" disabled={!editable} onClick={()=>moveCursor(-1,0)}><ArrowUp size={19}/></HotelButton><HotelButton label="Move cursor left" className="gh-left" disabled={!editable} onClick={()=>moveCursor(0,-1)}><ArrowLeft size={19}/></HotelButton><HotelButton label="Move cursor down" className="gh-down" disabled={!editable} onClick={()=>moveCursor(1,0)}><ArrowDown size={19}/></HotelButton><HotelButton label="Move cursor right" className="gh-right" disabled={!editable} onClick={()=>moveCursor(0,1)}><ArrowRight size={19}/></HotelButton></div>
        <div className="gh-control-action"><span>Cursor {cellLabel(cursor)}</span><HotelButton disabled={!editable||mode==='wait'||mode==='guard'} onClick={()=>chooseCell(cursor)}><MapPin size={17}/> Select <kbd>{formatArcadeKey(keyFor('interact'))}</kbd></HotelButton><small>Tap a tile, or use your mapped movement and interact keys.</small></div>
      </div>}
    </div>
    <aside className="gh-side mystery-primary">
      <div className="mystery-panel gh-role"><div><div className="mystery-kicker"><LockKeyhole size={14}/> Private staff badge</div><h3>{data.role==='prankster'?'Secret prankster':data.role==='bellhop'?'Night bellhop':'Lobby observer'}</h3><p className="gh-role-guidance">{roleGuide}</p><details className="gh-role-help"><summary>Role guide</summary><p>{roleGuide}</p></details></div><HotelGhost prank={data.role==='prankster'}/></div>
      {request&&<div className="mystery-panel gh-request"><div className="mystery-kicker"><Bell size={14}/> Your guest request</div><div><HotelPropIcon id={request.prop} tint={request.tint}/><div><strong>{request.name}</strong><span>{requestProp?cellLabel(requestProp.cell):'?'} → {viaCell!==null&&<>{cellLabel(viaCell)} → </>}<b>{cellLabel(request.target)}</b></span><small>{requestDone?'Delivered — keep it safe!':viaCell!==null?'Two-step delivery · stop at blue tile':request.brief??'Reach the marked green room'}</small></div>{requestDone&&<Check size={21}/>}</div>{request.guest&&<p className="gh-guest">{request.guest}</p>}{editable&&!requestDone&&requestProp&&<HotelButton className="gh-quick-item" onClick={()=>{setMode('move');setSelected(request.prop);setTarget(null);setCursor(requestProp.cell)}}>Select request item</HotelButton>}</div>}
      {active&&<div className="mystery-panel gh-plans"><div className="mystery-kicker"><Footprints size={14}/> Plan one action</div><div className="gh-actions" role="group" aria-label="Choose hotel action">
        <HotelButton disabled={!editable} pressed={mode==='move'} onClick={()=>chooseMode('move')}><Footprints size={16}/> Move</HotelButton>
        <HotelButton disabled={!editable||!!data.note} pressed={mode==='inspect'} onClick={()=>chooseMode('inspect')}><Search size={16}/> Inspect</HotelButton>
        {requestDone&&<HotelButton disabled={!editable} pressed={mode==='guard'} onClick={()=>chooseMode('guard')}><ShieldCheck size={16}/> Secure</HotelButton>}
        {data.role==='prankster'&&<HotelButton disabled={!editable||!!data.prank_used} pressed={mode==='prank'} onClick={()=>chooseMode('prank')}><Ghost size={16}/> Prank</HotelButton>}
        <HotelButton disabled={!editable} pressed={mode==='wait'} onClick={()=>chooseMode('wait')}><Clock3 size={16}/> Wait</HotelButton>
      </div>
      <div className="gh-plan-preview" role="status">
        {locked?<><Check size={17}/> {own?.kind==='move'||own?.kind==='prank'?props.find(p=>p.id===own.prop)?.name+' → '+cellLabel(own.to??0):own?.kind==='inspect'?'Inspect '+cellLabel(own.to??0):own?.kind==='guard'?'Secure delivery':'Wait'} · Plan locked</>:
        mode==='wait'?'Skip this service turn.':mode==='guard'?'Protect your completed delivery from moves and pranks this shift.':mode==='inspect'?(target===null?'Select any hallway tile to inspect.':'Review camera at '+cellLabel(target)):!prop?'Select a prop on the board.':target===null?prop.name+' · select an adjacent destination.':prop.name+' → '+cellLabel(target)}
      </div>
      <HotelButton className="mystery-accent mystery-wide" disabled={!canSubmit} onClick={confirm}><LockKeyhole size={16}/>{locked?'Plan locked':'Commit plan'} <kbd>{formatArcadeKey(keyFor('confirm'))}</kbd></HotelButton></div>}
      {data.plan_feedback&&<p className="gh-private-feedback" role="status"><Bell size={13}/><span>{data.plan_feedback}</span></p>}{data.note&&<div className="mystery-panel gh-report"><div className="mystery-kicker"><Search size={14}/> Private hallway report</div><p>{data.note}</p><HotelButton disabled={!editable||!!data.note_shared} onClick={()=>onAction({kind:'share_note'})}>{data.note_shared?<Check size={16}/>:<MapPin size={16}/>} {data.note_shared?'Report shared':'Share report'}</HotelButton></div>}
    </aside>
    <div className="mystery-panel gh-log"><div className="mystery-kicker"><Bell size={15}/> Hotel log <span>All staff</span></div><h3>Something stirred in the corridor…</h3><div className="gh-log-list">{visibleLogs.map((log,i)=><p key={i}><span>{String(i+1).padStart(2,'0')}</span>{log}</p>)}</div>{(data.reports??[]).map((r,i)=><p className="gh-shared" key={i}><strong>{r.player}</strong> · {r.text}</p>)}</div>
  </div>}
  {voting&&<div className="mystery-workspace gh-deduce">
    <div className="mystery-panel"><div className="mystery-kicker"><Vote size={16}/> Final staff vote</div><h3>Who was playing tricks?</h3><p className="mystery-muted">A strict majority of bellhops catches the prankster. Bellhops earn 50 points for identifying them and 100 for delivering their request. The prankster earns points for a successful prank and escape.</p>
      {request&&<div className="gh-audit-request"><HotelPropIcon id={request.prop} tint={request.tint}/><span><strong>{request.name}</strong><small>{requestDone?'Your delivery is complete.':'Your delivery is unfinished.'}</small></span></div>}
      <div className="mm-suspects">{players.map((p,i)=><HotelButton key={p} className="mm-suspect" disabled={!editable} pressed={(data.own_vote??suspect)===p} onClick={()=>setSuspect(p)}><span className="mm-player-stamp">{String(i+1).padStart(2,'0')}</span><span>{p}{p===username?' (you)':''}</span><Ghost size={16}/></HotelButton>)}</div>
      {active&&<HotelButton className="mystery-accent mystery-wide" disabled={!editable||!suspect} onClick={confirm}><LockKeyhole size={16}/>{locked?'Vote locked':'Lock prankster vote'}</HotelButton>}
    </div><aside className="mystery-panel"><div className="mystery-kicker"><Search size={14}/> Staff reports</div><h3>What does the night tell us?</h3>{data.plan_feedback&&<p className="gh-private-feedback"><Bell size={13}/><span>{data.plan_feedback}</span></p>}{data.note&&<div className="gh-report gh-private"><p>{data.note}</p><HotelButton disabled={!editable||!!data.note_shared} onClick={()=>onAction({kind:'share_note'})}>{data.note_shared?'Shared':'Share my report'}</HotelButton></div>}{(data.reports??[]).map((r,i)=><p key={i} className="gh-shared"><strong>{r.player}</strong> · {r.text}</p>)}<div className="gh-log-list">{visibleLogs.map((log,i)=><p key={i}><span>{String(i+1).padStart(2,'0')}</span>{log}</p>)}</div></aside>
  </div>}
  {!playing&&<div className="mystery-reveal"><div className="mystery-panel gh-reveal-head"><div><div className="mystery-kicker"><ShieldCheck size={16}/> Night audit</div><h3>{data.caught?'Mystery solved!':'The prankster slipped away!'}</h3><p>Secret prankster: <strong>{data.prankster}</strong></p><p>{data.prank_happened?'A prank was played during the night.':'No successful prank was played.'}</p><p><strong>{data.fulfilled} / {data.request_total}</strong> guest requests fulfilled.</p></div><HotelGhost prank/></div>
    <div className="mystery-panel"><div className="mystery-kicker"><Users size={15}/> {state.phase==='done'?'Final results':'Your colleagues'}</div><div className="mystery-results">{(data.results??[]).map(r=><div key={r.player}><div><strong>{r.player}{r.prankster&&<small> · Prankster</small>}</strong><span>{r.request? r.request.name+(r.completed?' · Delivered':' · Unfinished'):'Secret role'} · {r.vote?'Voted '+r.vote:'No vote'}</span></div><b>+{r.points}</b><small>{state.scores[r.player]} total</small></div>)}</div></div></div>}
 </section>
}
export function GhostlightHotel(props:PartyModeProps){return <HotelRound key={props.state.round} {...props}/>}
export default GhostlightHotel;
