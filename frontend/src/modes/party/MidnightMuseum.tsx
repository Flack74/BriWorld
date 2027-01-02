import { useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import { Check, Clock3, FileText, Fingerprint, Gem, LockKeyhole, Pin, Search, ShieldCheck, Users, Vote } from 'lucide-react';
import { useArcadeControls, formatArcadeKey } from '@/hooks/useArcadeControls';
import type { PartyModeProps } from './types';
import './MysteryArcade.css';
import {useMysteryGamepad,type MysteryPadAction} from './MysteryGamepad';

type Exhibit = { id: string; name:string; gallery:string; shape?:string; tint?:string };
type Statement = {player:string;kind:'clue'|'statement'|'inspection';text:string};
type Station = {id:string;title:string;description:string};
type Ballot = {suspect:string;object:string};
type Result = Ballot & {player:string;points:number;thief:boolean};
interface MuseumData {
  stage:'investigate'|'vote'|'reveal'|'done';
  case_title?:string;case_brief?:string;case_rule?:string;forged_register?:boolean;
  players:string[];
  exhibits:Exhibit[];
  board:Statement[];
  stations:Station[];
  role?:'witness'|'thief';
  clue?:string; secret_object?:string; pinned?:boolean; statement_sent?:boolean;
  inspect_used?:boolean;inspect_result?:string; own_ballot?:Ballot;
  thief?:string;target?:string;target_id?:string;caught?:boolean;results?:Result[];
}

export function MuseumArtifact({id,shape,tint,className}: {id:string;shape?:string;tint?:string;className?:string}) {
 const family=shape??({opal:"gem",astrolabe:"instrument",bird:"bird",clock:"clock"}[id]||"clock");
  const uid = useId().replace(/:/g,'');
  const gold = `url(#${uid}-gold)`, glass=`url(#${uid}-glass)`, jade=`url(#${uid}-jade)`;
  return <svg viewBox="0 0 120 100" className={className} aria-hidden="true">
    <defs>
      <linearGradient id={uid+'-gold'} x1="0" x2=".85" y2="1"><stop stopColor="#fff3a2"/><stop offset=".42" stopColor="#e1a74c"/><stop offset="1" stopColor="#875023"/></linearGradient>
      <radialGradient id={uid+'-glass'} cx=".28" cy=".24" r=".85"><stop stopColor="#ffffef"/><stop offset=".25" stopColor="#d6f7ff"/><stop offset=".6" stopColor={tint??"#76b9d4"}/><stop offset="1" stopColor="#7e63ba"/></radialGradient>
      <linearGradient id={uid+'-jade'} x2=".7" y2="1"><stop stopColor="#c5f6bf"/><stop offset=".52" stopColor={tint??"#70bc9e"}/><stop offset="1" stopColor="#226962"/></linearGradient>
    </defs>
    <ellipse cx="60" cy="92" rx="38" ry="5" fill="#0005"/>
    <path d="M28 85 35 77h50l7 8-5 6H33Z" fill={gold}/><path d="M36 77h48v5H36z" fill="#fff0b0" opacity=".7"/>
    {family==='gem'?<g><path d="M37 68Q23 53 35 32 42 12 61 11 80 10 89 31 100 49 82 69L64 82Z" fill={gold}/><ellipse cx="61" cy="44" rx="25" ry="32" fill={glass} stroke="#fff8d2" strokeWidth="2"/><path d="m45 26 14 7 9-9 8 18-14 10-15-8Z" fill="#fff" opacity=".34"/><path d="m39 53 14 12 14-6-4 13-17-4Z" fill="#f4cbfa" opacity=".8"/><path d="m25 74 15-12 10 15 11-5 13 5 10-15 12 12-7 8H32Z" fill={gold}/><path d="M47 19q5-7 12-7" stroke="#fff" strokeWidth="4" strokeLinecap="round"/></g>:
    family==='instrument'?<g stroke={gold} fill="none" strokeWidth="5"><path d="m60 15 0-7m0 55v14"/><ellipse cx="60" cy="42" rx="30" ry="31"/><ellipse cx="60" cy="42" rx="15" ry="30" transform="rotate(-33 60 42)"/><ellipse cx="60" cy="42" rx="30" ry="10" transform="rotate(18 60 42)"/><path d="m41 20 39 43m-42-5 46-27" strokeWidth="2"/><circle cx="60" cy="42" r="6" fill={gold}/><path d="m56 7h8m-16 70h24" strokeWidth="4"/></g>:
    family==='bird'?<g><path d="M38 71Q28 53 44 36 52 30 56 18L66 10 80 16 83 27 96 32 85 38 79 36 76 50 92 61Q101 70 84 77L65 79 63 86H51l1-8Z" fill={jade} stroke="#b9e9bf" strokeWidth="1.5"/><path d="M47 39Q67 37 76 55L62 70 44 71q5-12 3-32" fill="#b1e7af" opacity=".66"/><path d="M54 45 66 57 49 65M58 16q7-8 17 1" fill="none" stroke="#e0f5c4" strokeWidth="3" strokeLinecap="round"/><circle cx="75" cy="23" r="3" fill="#244a46"/><path d="M61 72 83 65 72 74" fill="#1c7774"/></g>:
    family==='vessel'?<g><path d="M45 12h30l-4 15q0 7 13 19 16 16-3 32H39q-19-16-3-32 13-12 13-19Z" fill={jade} stroke={gold} strokeWidth="2"/><ellipse cx="60" cy="14" rx="15" ry="5" fill={gold}/><path d="M35 51q25 12 50 0M39 66q21 9 42 0" fill="none" stroke={gold} strokeWidth="3"/><path d="m43 33-13 6q-9 10 3 18m45-24 13 6q9 10-3 18" stroke={gold} strokeWidth="4" fill="none"/></g>:
    family==='scroll'?<g><path d="m31 22 63-6-8 54-53 9Z" fill={tint??"#d4bc8a"} stroke={gold} strokeWidth="3"/><path d="M31 22q-11-12-15 4l9 51q3 10 16 1M94 16q13-6 13 7l-11 49q-2 7-13 1" fill="#d8c7a0" stroke={gold} strokeWidth="3"/><path d="m39 31 42-6m-40 15 32-5m-30 15 39-6m-38 15 23-4" stroke="#5c5257" strokeWidth="2" strokeLinecap="round"/><circle cx="76" cy="63" r="8" fill="#a74751" stroke="#efb783" strokeWidth="2"/></g>:
    family==='mask'?<g><path d="M24 28q13-19 36 1 25-20 37-1l-7 32-16 10-14-13-14 13-15-10z" fill={tint??"#bc8eb5"} stroke={gold} strokeWidth="3"/><path d="M31 38q13-5 23 8-16 12-24-2m59-6q-13-5-23 8 16 12 24-2" fill="#203143"/><path d="M60 30v26m-33-9-8 10m75-11 9 11" stroke={gold} strokeWidth="3"/><circle cx="60" cy="34" r="4" fill="#fff4cc"/><path d="M48 68h24" stroke={gold} strokeWidth="5"/></g>:
    family==='box'?<g><path d="m24 39 35-17 37 17-35 19Z" fill={tint??"#cfa888"} stroke={gold} strokeWidth="3"/><path d="M24 39v28l36 17 36-17V39L60 58Z" fill={jade} stroke={gold} strokeWidth="3"/><path d="M60 58v25m-35-31 35 17 36-17" stroke={gold} strokeWidth="3"/><path d="M54 59h13v15H54z" fill={gold}/><circle cx="60" cy="66" r="3" fill="#624449"/></g>:
    <g><path d="M34 36Q34 15 60 10 86 15 86 36v44H34Z" fill={tint??"#35536c"} stroke={gold} strokeWidth="4"/><path d="m30 38 30-25 30 25" stroke={gold} strokeWidth="5" fill="none"/><circle cx="60" cy="44" r="20" fill="#fbdf9b" stroke="#8b5b29" strokeWidth="2"/><path d="M60 28v4m16 12h-4M60 60v-4M44 44h4m12 0V32m0 12 9 8" stroke="#543d38" strokeWidth="2" strokeLinecap="round"/><path d="m49 68h22v9H49Z" fill={gold}/><circle cx="60" cy="72" r="3.5" fill="#fff0a7"/></g>}
  </svg>;
}

function MuseumPortrait({thief=false}: {thief?:boolean}){
  return <svg viewBox="0 0 154 142" className="mm-portrait" aria-hidden="true">
    <ellipse cx="76" cy="132" rx="59" ry="8" fill="#101724" opacity=".5"/>
    <path d="M102 112q38-19 42-45-18 10-26 0l-12 16-20 8z" fill={thief?'#9ca2aa':'#bf7047'} stroke="#18232b" strokeWidth="3"/>
    <path d="M119 78q16 3 25-11-4 21-22 33" fill="#f3ccad"/>
    <path d="M43 84q33-15 65 0l6 42H34Z" fill={thief?'#383a57':'#275a62'} stroke="#132d35" strokeWidth="3"/>
    <path d="M60 91 75 111l18-20 9 12-14 24H61l-13-24Z" fill="#e5b873"/><path d="m74 112 10 7-10 8-8-8z" fill="#b64b47"/>
    <path d="m39 55-5-35 28 14 26-1 25-14-4 37 8 19Q112 95 77 95 40 95 34 75Z" fill={thief?'#a2a7a9':'#cb7648'} stroke="#172e37" strokeWidth="3"/>
    <path d="m39 29 19 16-16 2zm68 0-18 15 15 2Z" fill="#efb297"/>
    <path d="M41 66q15-11 25 0 10 16 10 16 6-19 17-18 12-8 19 7l-9 18-28 5-28-7Z" fill="#ffe3bf"/>
    {thief&&<path d="M43 55q15-11 28 3l6 6 7-6q12-14 25-4v15l-13 9-19-8-18 9-15-9Z" fill="#373e50"/>}
    <ellipse cx="59" cy="61" rx="4.8" ry="7" fill="#1c2634"/><ellipse cx="94" cy="61" rx="4.8" ry="7" fill="#1c2634"/><circle cx="58" cy="59" r="1.4" fill="#fff"/><circle cx="93" cy="59" r="1.4" fill="#fff"/>
    <path d="M70 76q6-5 13 0l-6 6Z" fill="#26303b"/><path d="M70 85q7 5 13 0" stroke="#74473e" strokeWidth="2" strokeLinecap="round" fill="none"/>
    <path d="M33 42q-2-15 17-20 7-14 26-14 21 0 28 14 16 6 16 20Z" fill={thief?'#414961':'#406a65'} stroke="#192a31" strokeWidth="3"/>
    <path d="M34 42q37 7 86 0l-6 8H40Z" fill="#c79c53"/><path d="M75 10 65 36m21-25 4 24" stroke="#1c3a42" strokeWidth="2" opacity=".55"/>
    {!thief&&<g transform="translate(110 100) rotate(25)" className="mm-magnify"><circle r="13" fill="#a8dff0" fillOpacity=".4" stroke="#ffda90" strokeWidth="4"/><path d="M0 13v19" stroke="#c9a45b" strokeWidth="7" strokeLinecap="round"/><path d="M-8-5q1-5 7-7" stroke="#fff" strokeWidth="2" fill="none"/></g>}
  </svg>;
}

function MuseumStationArt({id}: {id:string}){
 const uid=useId().replace(/:/g,'');
 const brass=`url(#${uid}-brass)`;
 return <svg className="mm-station-art" viewBox="0 0 90 64" aria-hidden="true"><defs><linearGradient id={uid+'-brass'} x2=".85" y2="1"><stop stopColor="#f8e2a4"/><stop offset=".5" stopColor="#dcaa60"/><stop offset="1" stopColor="#865831"/></linearGradient></defs><ellipse cx="46" cy="56" rx="37" ry="6" fill="#0b17284d"/>
 {id==='camera'?<g><path d="M12 18 57 12l17 12-47 7-15-5Z" fill="#426a7d" stroke="#adcecf" strokeWidth="1.5"/><path d="m12 26 15 5 47-7-4 23-43 8-15-11Z" fill="#254451" stroke="#8eacb6" strokeWidth="1.5"/><path d="M28 32v22" stroke="#132a39" strokeWidth="2"/><ellipse cx="58" cy="36" rx="15" ry="12" fill={brass}/><ellipse cx="59" cy="36" rx="10" ry="8" fill="#4a7c9f" stroke="#b5d8e5" strokeWidth="2"/><ellipse className="mm-camera-light" cx="60" cy="35" rx="5" ry="4" fill="#cdeef0"/><path d="M26 52 19 58H10" fill="none" stroke={brass} strokeWidth="5" strokeLinecap="round"/><circle cx="20" cy="36" r="2.5" fill="#ed805a"/></g>:
 id==='cabinet'?<g><path d="M20 51V9h50v42" fill="#7db8c438" stroke="#ebd3a2" strokeWidth="2"/><path d="M21 10 31 5h39l10 7v39" fill="#a0cedb19" stroke="#acccd5" strokeWidth="1.5"/><path d="M15 52h65v7H15Z" fill={brass}/><path d="M34 40 45 21 57 40 47 49Z" fill="#a6ebde" stroke="#d4ffef" strokeWidth="1.5"/><path d="M44 21 41 40l6 9" fill="none" stroke="#f1ffff" strokeWidth="1.5"/><path d="M26 17v20M75 17v24" stroke="#d7edf4" strokeWidth="1.5" opacity=".7"/><path d="m62 38 9 0 2 11-12 0Z" fill={brass}/><path d="M64 39v-4q3-5 5 0v4" stroke={brass} fill="none" strokeWidth="2"/></g>:
 <g><path d="m15 17 30-7 30 7v40l-30-6-30 6Z" fill="#6f4b3e" stroke={brass} strokeWidth="2"/><path d="M17 16q16-8 28 0 17-8 28 0v35q-15-5-28 0-17-5-28 0Z" fill="#e8d8ac"/><path d="M45 16v35" stroke="#8e6b4c" strokeWidth="2"/><path d="m22 24 18-1m-18 7 16-1m-16 7 18-1m9-10 18 1m-18 5 13 1m-13 5 18 1m-18 5 17 1" stroke="#8f765c" strokeWidth="1.6" strokeLinecap="round"/><path d="m64 13 16 8-22 16 6-20Z" fill="#8cc5c9" stroke="#d5eedc" strokeWidth="1.5"/><path d="m80 21-16 12-6 4 1-5Z" fill={brass}/></g>}
 </svg>
}
function MysteryButton({children, onClick, disabled=false, pressed, className='',label}: {children:React.ReactNode;onClick:()=>void;disabled?:boolean;pressed?:boolean;className?:string;label?:string}){
 return <button type="button" className={'mystery-btn '+className} onClick={onClick} disabled={disabled} aria-pressed={pressed} aria-label={label}>{children}</button>;
}

function MuseumBoard({board}: {board: Statement[]}) {
 return <aside className="mm-board mystery-panel" aria-label="Public evidence board">
   <div className="mystery-kicker"><Pin size={14}/> Shared evidence <span>{board.length} reports</span></div>
   <h3>What did we see?</h3>
   <p className="mystery-muted">Pinned clues and player statements are reports, not verified guilt. Talk it through before voting.</p>
   {board.length===0?<div className="mm-empty"><svg viewBox="0 0 100 60" aria-hidden><path d="M20 9h60v43H20Z" fill="#c9a873" opacity=".17"/><path d="M26 15h46v29H26Z" fill="none" stroke="currentColor" strokeDasharray="4 5"/><path d="m45 18 8 0 7 7-4 6h-5v13h-3V31l-5-1-4-6Z" fill="currentColor"/></svg><span>The corkboard is empty. Pin your first clue.</span></div>:
   <div className="mm-cards">{board.map((entry,i)=><article key={i} className={'mm-clue-card mm-clue-'+entry.kind}><div><span className="mm-thumbtack"/><span className="mm-report-kind">{entry.kind==='statement'?'Testimony':entry.kind==='inspection'?'Inspection':'Private clue'}</span><strong>{entry.player}</strong></div><p>{entry.text}</p></article>)}</div>}
 </aside>;
}

function MuseumRound({state,username,onAction,timeRemaining}:PartyModeProps) {
 const data=state.data as unknown as MuseumData;
 const {settings,matchesKey,keyFor}=useArcadeControls();
 const arena=useRef<HTMLElement>(null);
 useEffect(()=>{const scroller=arena.current?.closest<HTMLElement>('.bw-arena-scroll');if(scroller)scroller.scrollTop=0},[data.stage,state.round]);
 const [statement,setStatement]=useState('');
 const [suspect,setSuspect]=useState('');
 const [artifact,setArtifact]=useState('');
 const locked=state.locked.includes(username);
 const active=!!data.role;
 const playing=state.phase==='playing';
 const editable=active && !locked && playing;
 const investigate=playing&&data.stage==='investigate';
 const voting=playing&&data.stage==='vote';
 const own=data.own_ballot;
 const shareInspection=(data.board??[]).some(x=>x.player===username && x.kind==='inspection');
 const players=data.players??Object.keys(state.scores);
 const artifacts=data.exhibits??[];
 const board=data.board??[];
 const canVote=editable&&!!suspect&&!!artifact;
 const statementTooLong=new Blob([statement.trim()]).size>256;
 const confirm=()=>{if(investigate&&editable)onAction({kind:'ready'});else if(voting&&canVote)onAction({kind:'vote',choices:[suspect,artifact]})};
 const navigateButtons=(direction:number)=>{
  const buttons=Array.from(arena.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')??[]);
  if(buttons.length){const index=buttons.indexOf(document.activeElement as HTMLButtonElement);buttons[index<0?(direction>0?0:buttons.length-1):(index+direction+buttons.length)%buttons.length]?.focus()}
 };
 const pad=(action:MysteryPadAction)=>{
  if(!editable)return;
  if(action==='left'||action==='up')navigateButtons(-1);
  else if(action==='right'||action==='down')navigateButtons(1);
  else if(action==='interact'){const button=document.activeElement;if(button instanceof HTMLButtonElement&&arena.current?.contains(button))button.click()}
  else if(action==='confirm')confirm();
  else if(action==='cancel'){setSuspect('');setArtifact('');arena.current?.focus()}
 };
 useMysteryGamepad(settings.gamepadEnabled&&editable,arena,pad);
 const handleKey=(e:KeyboardEvent<HTMLElement>)=>{
  const target=e.target as HTMLElement;if(!editable||['INPUT','TEXTAREA','SELECT'].includes(target.tagName)||e.metaKey||e.altKey||e.ctrlKey)return;
  for(const [direction,action] of [['moveLeft','left'],['moveRight','right'],['moveUp','up'],['moveDown','down']] as const)if(matchesKey(direction,e.code)){e.preventDefault();pad(action);return}
  if(matchesKey('interact',e.code)){e.preventDefault();pad('interact')}
  else if(matchesKey('confirm',e.code)&&(target===e.currentTarget||e.code!=='Enter')){e.preventDefault();confirm()}
  else if(matchesKey('cancel',e.code)){e.preventDefault();pad('cancel')}
 };
 const style={'--mystery-hit':`${Math.round(44*settings.touchScale)}px`,'--mystery-gap':`${Math.max(4,settings.touchSpacing)}px`,'--mystery-opacity':settings.touchOpacity} as CSSProperties;
 return <section ref={arena} className="mystery-stage mm-stage" style={style} data-reduced-motion={settings.reducedMotion} data-controls-side={settings.touchLayout} aria-label="Midnight Museum" tabIndex={0} onKeyDown={handleKey}>
  <header className="mystery-hero mm-hero">
    <img src="/art/midnight-museum.webp" alt=""/>
    <div className="mystery-hero-shade"/>
    <div className="mystery-hero-copy"><div className="mystery-kicker"><Gem size={16}/> The Grand Gallery · Case {state.round}/{state.total}</div><h2>Midnight Museum</h2><p>{investigate?(data.case_title?data.case_title+' · '+data.case_brief:'The lights went out. One of us knows why.'):voting?(data.case_title??'The shutters are closing. Make your accusation.'):'The gallery reveals its secrets.'}</p></div>
    <div className="mystery-phase"><span><Clock3 size={14}/> {timeRemaining}s</span><strong>{investigate?'INVESTIGATE':voting?'ACCUSE':'CASE CLOSED'}</strong><small>{state.locked.length}/{players.length} ready</small></div>
   </header>
   {playing&&<div className="mystery-steps" aria-label="Case progression"><span className={investigate?'is-current':'is-done'}>01 / Investigate</span><span className={voting?'is-current':''}>02 / Accuse</span><span>03 / Reveal</span>{investigate&&active&&<MysteryButton className="mystery-accent mm-ready" disabled={!editable} onClick={confirm}><Check size={15}/> {locked?'Ready — waiting':'Finish investigation'}</MysteryButton>}</div>}
   {investigate&&<div className="mystery-workspace">
    <div className="mystery-primary">
     {active?<div className="mystery-panel mm-role">
       <div className="mm-role-copy"><div className="mystery-kicker"><LockKeyhole size={14}/> Private dossier</div><h3>{data.role==='thief'?'You are the thief':'You are a witness'}</h3>
        <p>{data.role==='thief'?<>Missing exhibit: <strong>{data.secret_object}</strong>. Blend in, pin your decoy report or improvise an alibi, then cast a believable accusation. Escape the majority.</>:'Piece together what happened. Share accurate reports and identify both the missing exhibit and the thief.'}</p>
        <div className="mm-secret"><small>{data.role==='thief'?'Your planted story':'Your witness clue'}</small><p>{data.clue}</p></div>
        <MysteryButton disabled={!editable||!!data.pinned} className="mystery-accent" onClick={()=>onAction({kind:'pin'})}>{data.pinned?<><Check size={16}/> Clue pinned</>:<><Pin size={16}/> Pin my clue</>}</MysteryButton>
        {data.case_rule&&<div className="mm-case-rule" role="note"><ShieldCheck size={14}/><div><strong>{data.forged_register?"Forged register · verify a station":"Opening case · elimination"}</strong><span>{data.case_rule}</span></div></div>}
       </div><MuseumPortrait thief={data.role==='thief'}/>
      </div>:<div className="mystery-panel"><h3>Gallery observer</h3><p className="mystery-muted">You can watch public clues. Private roles and evidence stay with the players.</p></div>}
     <div className="mystery-panel">
       <div className="mystery-kicker"><Search size={14}/> Inspect the gallery <span>{data.inspect_used?'0':'1'} token</span></div>
       <h3>One look behind the glass.</h3>
       <div className="mm-stations">{(data.stations??[]).map((station)=>{return <MysteryButton key={station.id} className="mm-station" disabled={!editable||!!data.inspect_used} onClick={()=>onAction({kind:'inspect',choice:station.id})}><MuseumStationArt id={station.id}/><strong>{station.title}</strong><small>{station.description}</small></MysteryButton>})}</div>
       <div className="mm-gallery-strip" aria-label="Exhibits on display">{artifacts.map(x=><div key={x.id}><MuseumArtifact id={x.id} shape={x.shape} tint={x.tint}/><span>{x.name}</span></div>)}</div>
       {!!data.inspect_result&&<div className="mm-inspect" role="status"><div><strong>Inspection note</strong><p>{data.inspect_result}</p></div><MysteryButton disabled={!editable||shareInspection} onClick={()=>onAction({kind:'share_inspection'})}>{shareInspection?'Shared':'Share note'}</MysteryButton></div>}
     </div>
     {active&&<div className="mystery-panel">
       <div className="mystery-kicker"><FileText size={14}/> Testimony</div><label className="mm-label" htmlFor="mm-testimony">Say what you think happened</label>
       <div className="mm-statement"><textarea id="mm-testimony" rows={2} maxLength={160} disabled={!editable||!!data.statement_sent} placeholder="I saw someone near the cabinet…" value={statement} onChange={e=>setStatement(e.target.value)}/><MysteryButton disabled={!editable||!!data.statement_sent||!statement.trim()||statementTooLong} onClick={()=>onAction({kind:'statement',text:statement.trim()})}>{data.statement_sent?<Check size={16}/>:<FileText size={16}/>} {data.statement_sent?'Posted':'Post'}</MysteryButton></div>{statementTooLong&&<p className="mystery-muted" role="alert">Shorten your statement to fit the room’s message limit.</p>}
     </div>}
    </div><MuseumBoard board={board}/>
   </div>}
   {voting&&<div className="mystery-workspace">
      <div className="mystery-panel mm-ballot">
        <div className="mystery-kicker"><Vote size={16}/> Secret ballot</div><h3>Who took what?</h3><p className="mystery-muted">Only your own ballot is visible until reveal. A correct thief earns 100 points, correct exhibit earns 50. The thief earns 150 by evading the majority.</p>
        {!active&&<p className="mystery-muted">You are spectating this case.</p>}
        {data.case_rule&&<div className="mm-case-rule" role="note"><ShieldCheck size={14}/><div><strong>{data.forged_register?"Forged register · verify a station":"Opening case · elimination"}</strong><span>{data.case_rule}</span></div></div>}
        <fieldset><legend>Choose the suspect</legend><div className="mm-suspects">{players.map((p,i)=><MysteryButton key={p} className="mm-suspect" disabled={!editable} pressed={(own?.suspect??suspect)===p} onClick={()=>setSuspect(p)}><span className="mm-player-stamp">{String(i+1).padStart(2,'0')}</span><span>{p}{p===username?' (you)':''}</span><Fingerprint size={16}/></MysteryButton>)}</div></fieldset>
        <fieldset><legend>Choose the missing exhibit</legend><div className="mm-exhibits">{artifacts.map(x=><MysteryButton key={x.id} className="mm-exhibit" disabled={!editable} pressed={(own?.object??artifact)===x.id} onClick={()=>setArtifact(x.id)}><MuseumArtifact id={x.id} shape={x.shape} tint={x.tint}/><strong>{x.name}</strong><small>{x.gallery}</small></MysteryButton>)}</div></fieldset>
        {active&&<MysteryButton className="mystery-accent mystery-wide" disabled={!canVote} onClick={confirm}><LockKeyhole size={16}/>{locked?'Accusation locked':'Lock accusation'} <kbd>{formatArcadeKey(keyFor('confirm'))}</kbd></MysteryButton>}
      </div>
      <MuseumBoard board={board}/>
   </div>}
   {!playing&&<div className="mystery-reveal">
       <div className="mystery-panel mm-reveal-head"><div className="mystery-kicker"><ShieldCheck size={16}/> Case report</div><h3>{data.caught?'The thief was caught!':'The thief escaped!'}</h3><div className="mm-reveal-feature"><MuseumPortrait thief/><div><p>The culprit</p><strong>{data.thief}</strong><p>Missing exhibit</p><strong>{data.target}</strong></div><MuseumArtifact id={data.target_id??''} shape={artifacts.find(x=>x.id===data.target_id)?.shape} tint={artifacts.find(x=>x.id===data.target_id)?.tint}/></div></div>
       <div className="mystery-panel"><div className="mystery-kicker"><Users size={16}/> {state.phase==='done'?'Final standings':'Investigation results'}</div><div className="mystery-results">{(data.results??[]).map(r=><div key={r.player}><div><strong>{r.player} {r.thief&&<small> · Thief</small>}</strong><span>{r.suspect? r.suspect+' / '+r.object:'No ballot'}</span></div><b>+{r.points}</b><small>{state.scores[r.player]} total</small></div>)}</div></div>
       <MuseumBoard board={board}/>
   </div>}
 </section>
}
export function MidnightMuseum(props:PartyModeProps) {
 return <MuseumRound key={props.state.round} {...props}/>;
}
export default MidnightMuseum;
