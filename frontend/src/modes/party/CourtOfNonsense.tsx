import { useEffect, useRef, useState, type CSSProperties } from "react";
import { BadgeCheck, Check, Clock3, FileText, Gavel, Landmark, Scale, ScrollText, Sparkles, Vote } from "lucide-react";
import { formatArcadeKey, useArcadeControls } from "@/hooks/useArcadeControls";
import type { PartyModeProps } from "./types";
import "./CourtOfNonsense.css";

type Side="A"|"B";
type Argument={player:string;side:Side;evidence:string;framing:string;custom?:string};
type Ballot={player:string;side:Side;reason:string};
type CourtData={
  stage:"argument"|"vote"|"verdict";players:string[];case_title:string;brief:string;
  sides:[string,string];advocates:[string,string];jury?:string[];role?:Side|"jury";evidence?:string[];framing?:string[];
  arguments?:Argument[];my_argument?:Argument;my_vote?:Ballot;reasons?:string[];
  result?:{side_a:number;side_b:number;verdict:Side|"tie";votes:Ballot[];points:Record<string,number>};
};
const sideColor={A:"#e2b464",B:"#86c5cb"};
const cards=["#d4b476","#7fbaa5","#b29bc8"];
function Advocate({side,lit=false}:{side:Side;lit?:boolean}) {
  const c=sideColor[side];
  return <svg viewBox="0 0 140 158" className={`cn-advocate ${lit?"cn-advocate-lit":""}`} aria-hidden="true">
    <ellipse cx="70" cy="148" rx="51" ry="8" fill="#160f27" opacity=".45"/>
    <path d="M24 147V107q0-30 34-33h24q34 3 34 33v40Z" fill="#372a49" stroke="#231d34" strokeWidth="3"/>
    <path d="M47 91 70 114l23-23-8 56H55Z" fill="#eae0cd"/>
    <path d="m70 114-7 15 7 16 7-16Z" fill={c}/>
    <path fill={c} stroke="#231d34" strokeWidth="2.5" d="M47 89 32 101l19 23-6-13 25 36-16-46Zm46 0 15 12-19 23 6-13-25 36 16-46Z"/>
    {side==="A"?<g>
      <path d="M24 35 11 6 42 16l28-5 30 5 30-10-13 29q11 42-18 52H42Q14 75 24 35Z" fill="#dba268" stroke="#674f49" strokeWidth="3"/>
      <path d="M21 13 30 35 44 20Z M119 13 111 35 96 20Z" fill="#e5c2a3"/>
      <path d="M29 49 70 61l41-12q-4 32-41 40Q33 81 29 49Z" fill="#fff0d8"/>
    </g>:<g>
      <path d="M24 40q-18-3-17-20 1-13 14-13 16 0 23 18h50Q97 7 113 7q17 0 17 16-1 14-17 17 10 25-7 39-12 9-36 9-23 0-36-9Q17 63 24 40Z" fill="#c9c0bc" stroke="#5a4e64" strokeWidth="3"/>
      <path d="M15 25q-2-8 5-9 9 0 12 11Z M108 27q3-14 12-11 7 2 4 9Z" fill="#e0acbb"/>
      <path d="M28 46Q48 25 70 48 92 25 112 46l-7 22Q89 79 70 67 51 79 35 68Z" fill="#67576e"/>
      <path d="M46 66q12-9 24 1 12-10 24-1-5 20-24 20T46 66Z" fill="#ede1d9"/>
    </g>}
    <path d="M38 40q7-4 13 0m38 0q7-4 13 0" stroke="#493846" fill="none" strokeWidth="3" strokeLinecap="round"/>
    <g fill={side==="A"?"#40313a":"#fff4db"}><ellipse cx="48" cy="52" rx="4.2" ry="6.5"/><ellipse cx="92" cy="52" rx="4.2" ry="6.5"/></g>
    <path d="m63 67 7 7 7-7Z" fill="#58464b"/>
    <path d="M55 78q15 9 30 0" stroke="#5e4a50" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
    <path d="M14 107q-5-8 5-11 12-4 20 11l5 9H22Z" fill={side==="A"?"#dba268":"#c9c0bc"} stroke="#5e4a50" strokeWidth="2.5"/>
    <path d="M96 112h25q9 0 12 8v11H96Z" fill={side==="A"?"#dba268":"#c9c0bc"} stroke="#5e4a50" strokeWidth="2.5"/>
    <rect x="29" y="112" width="25" height="18" rx="2" fill="#fff0d3" stroke="#8c745c" strokeWidth="1.5" transform="rotate(-12 34 117)"/>
    <path d="M33 117h15m-14 4h12" stroke="#b29064" strokeWidth="1.5" transform="rotate(-12 34 117)"/>
  </svg>;
}
function Judge({verdict=false}:{verdict?:boolean}) {
  return <svg className={`cn-judge ${verdict?"cn-verdict-judge":""}`} viewBox="0 0 158 166" aria-hidden="true">
    <ellipse cx="79" cy="155" rx="57" ry="8" fill="#160f27" opacity=".5"/>
    <path fill="#30263e" stroke="#21192c" strokeWidth="3" d="M22 151v-40q5-32 42-33h30q37 0 42 33v40Z"/>
    <path fill="#d8bd81" d="M43 97h72l-8 54H51Z"/>
    <path fill="#f8e8be" stroke="#a98b60" strokeWidth="2" d="m58 90 21 21 21-21 9 12-30 33-30-33Z"/>
    <path fill="#a77f60" stroke="#5c414c" strokeWidth="3" d="M29 41 18 6 47 18l32-4 32 4 29-12-11 35q10 40-11 53H40Q19 81 29 41Z"/>
    <path fill="#e9d6aa" stroke="#7a594e" strokeWidth="1.5" d="M32 49q4-26 25-26 14 0 22 17 8-17 22-17 21 0 25 26 2 31-24 39-14 2-23-10-9 12-23 10Q30 80 32 49Z"/>
    <path fill="#d39f5d" stroke="#8e6847" strokeWidth="2" d="m69 63 10 14 10-14-10-5Z"/>
    <path stroke="#594451" strokeWidth="3" fill="none" strokeLinecap="round" d="M38 40q8-6 18-4m46 0q10-2 18 4"/>
    <g fill="none" stroke="#7e6455" strokeWidth="3"><circle cx="57" cy="52" r="17"/><circle cx="101" cy="52" r="17"/><path d="M74 52h10"/></g>
    <g fill="#473647"><ellipse cx="57" cy="52" rx="5" ry="7"/><ellipse cx="101" cy="52" rx="5" ry="7"/></g>
    <path fill="#b79065" d="M24 30q-4-15 14-22 39-17 82 4 15 7 14 19l-22-8Q80 12 48 23Z"/>
    <path fill="#d6c4a6" stroke="#a18a75" strokeWidth="1.5" d="M24 24 18 36q-8 28 4 49l12-3-2-19 6-20 4-23Z M134 24l6 12q8 28-4 49l-12-3 2-19-6-20-4-23Z"/>
    <g className="cn-gavel" transform-origin="119px 125px"><path d="m110 132 33-39" stroke="#624939" strokeWidth="7" strokeLinecap="round"/><rect x="132" y="80" width="25" height="15" rx="4" fill="#b08960" stroke="#634639" strokeWidth="2" transform="rotate(39 143 87)"/><path d="m136 82 12 10" stroke="#e1c397" strokeWidth="3" strokeLinecap="round"/></g>
    <path d="M114 127q-1-10 7-10t12 9q2 9-7 10-9 1-12-9ZM31 116q13-2 15 9 1 11-13 11h-9v-15Z" fill="#b58a66" stroke="#6c4f4d" strokeWidth="2"/>
  </svg>;
}
function EvidenceIllustration({index,side}:{index:number;side?:Side}) {
  const color=cards[index%cards.length], border=side?sideColor[side]:"#c8b7a2";
  return <svg viewBox="0 0 84 66" aria-hidden="true" className="cn-evidence-illustration">
    <rect x="3" y="4" width="78" height="58" rx="8" fill="#2d2940" stroke={border} opacity=".88"/>
    <path d="M12 52h60M14 11h56" stroke={border} strokeWidth="1" opacity=".3"/>
    {index%3===0?<g><rect x="26" y="12" width="36" height="43" rx="3" fill={color} transform="rotate(10 44 33)" stroke="#b0a08a"/><path d="m31 23 22 4m-23 4 18 3m-20 5 21 4" stroke="#63544a" strokeWidth="2" strokeLinecap="round"/><path d="M20 52 30 40" stroke="#e1c68d" strokeWidth="4" strokeLinecap="round"/><circle cx="39" cy="30" r="14" fill="#a6d8d018" stroke="#d7cbb0" strokeWidth="2.4"/></g>:index%3===1?<g><path d="M20 28h44l-6 26H26Z" fill={color} stroke="#6c6755"/><rect x="15" y="21" width="54" height="9" rx="4" fill="#e2c5a0" stroke="#8c755d"/><path d="M42 54V22m-18 18h34" stroke="#e7d8b9" strokeWidth="2"/><path d="m42 21-12-8 5-3 7 11 8-12 4 5Z" fill="#e6a75a"/></g>:<g><path d="M19 48 32 17h19l13 31v6H19Z" fill={color} stroke="#6c526e" strokeWidth="2"/><path d="M27 49h29" stroke="#e7d9c8" strokeWidth="2"/><path d="M37 19v-4q4-6 9 0v4" stroke="#d4ba88" fill="none" strokeWidth="2"/><rect x="32" y="30" width="19" height="10" rx="4" fill="#f5d681"/></g>}
  </svg>;
}

// Server caps raw text at 100 Unicode code points and 256 UTF-8 bytes.
// JS input.maxLength counts UTF-16 units; enforce the exact wire limit instead.
export function limitCourtLine(raw:string):string {
 let out="",bytes=0,count=0;
 for(const ch of raw){
  const cp=ch.codePointAt(0)!;
  const size=cp<=0x7f?1:cp<=0x7ff?2:cp<=0xffff?3:4;
  if(count===100||bytes+size>256)break;
  if(cp>=0xd800&&cp<=0xdfff)continue;
  out+=ch;bytes+=size;count++;
 }
 return out;
}
export default function CourtOfNonsense(props:PartyModeProps){
  const data=props.state.data as unknown as CourtData;
  return <CourtRound key={`${props.state.round}:${data.stage}`} {...props} data={data}/>;
}

function CourtRound({state,username,onAction,timeRemaining,data}:PartyModeProps&{data:CourtData}) {
  const {settings,matchesKey,keyFor}=useArcadeControls();
  const playing=state.phase==="playing";
  const member=(data.players??[]).includes(username);
  const locked=state.locked.includes(username);
  const [pending,setPending]=useState(false);const pendingRef=useRef(false);const pendingTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  useEffect(()=>()=>{if(pendingTimer.current)clearTimeout(pendingTimer.current)},[]);
  const isAdvocate=data.role==="A"||data.role==="B";
  const canArgue=playing&&data.stage==="argument"&&isAdvocate&&!locked&&!pending;
  const validSides=new Set((data.arguments??[]).map(a=>a.side));
  const canVote=playing&&data.stage==="vote"&&data.role==="jury"&&!locked&&!pending&&validSides.size>0;
  const [evidence,setEvidence]=useState(data.my_argument?.evidence??"");
  const [framing,setFraming]=useState(data.my_argument?.framing??"");
  const [custom,setCustom]=useState(data.my_argument?.custom??"");
  const [vote,setVote]=useState<Side|null>(data.my_vote?.side??null);
  const [reason,setReason]=useState<number|null>(data.my_vote?Math.max(0,(data.reasons??[]).indexOf(data.my_vote.reason)):null);
  const canSubmit=canArgue&&!!evidence&&!!framing;
  const canSubmitVote=canVote&&vote!==null&&validSides.has(vote)&&reason!==null;
  const selectedEvidence=locked?data.my_argument?.evidence??evidence:evidence;
  const selectedFraming=locked?data.my_argument?.framing??framing:framing;
  const selectedCustom=locked?data.my_argument?.custom??"":custom;
  const selectedVote=locked?data.my_vote?.side??vote:vote;
  const selectedReason=locked&&data.my_vote?(data.reasons??[]).indexOf(data.my_vote.reason):reason;
  const verdict=data.result?.verdict;
  const advocateLocked=(side:Side)=>playing&&data.stage==="argument"?data.role===side&&locked:validSides.has(side);
  const submittedCount=state.locked.length;
  const targetCount=data.stage==="argument"?2:Math.max(0,(data.players?.length??3)-2);
  const submit=()=>{
    if(pendingRef.current||(!canSubmit&&!canSubmitVote))return;
    pendingRef.current=true;setPending(true);
    if(canSubmit)onAction({kind:"argue",choices:[evidence,framing],...(custom.trim()?{text:custom.trim()}:{})});
    else if(canSubmitVote&&vote&&reason!==null)onAction({kind:"vote",choice:vote,number:reason});
    pendingTimer.current=setTimeout(()=>{pendingRef.current=false;setPending(false)},1600);
  };
  useEffect(()=>{
    const keydown=(e:KeyboardEvent)=>{
      const t=e.target as HTMLElement|null;
      if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||t?.closest("input,textarea,select,button,[contenteditable=true],[role=dialog]"))return;
      if(matchesKey("confirm",e.code)&&(canSubmit||canSubmitVote)){e.preventDefault();submit();}
    };
    window.addEventListener("keydown",keydown);return()=>window.removeEventListener("keydown",keydown);
  },[matchesKey,canSubmit,canSubmitVote,evidence,framing,custom,vote,reason,onAction]); // all draft/action inputs
  const stageName=data.stage==="argument"?"Opening arguments":data.stage==="vote"?"Jury deliberation":"Verdict";
  return <section className={`cn-stage bw-party-stage ${settings.reducedMotion?"cn-reduced":""}`} style={{"--cn-touch":settings.touchScale} as CSSProperties} aria-label="Court of Nonsense game" data-party="court-of-nonsense" data-stage={data.stage} data-role={data.role??"spectator"}>
    <header className="cn-hud">
      <div className="cn-title"><div className="cn-icon"><Scale size={23}/></div><div><span className="cn-kicker">The extraordinary court</span><h2>Court of Nonsense</h2></div></div>
      <div className="cn-status"><span><Clock3 size={14}/>{playing?`${Math.max(0,timeRemaining)}s`:"Reveal"}</span><span><Landmark size={14}/>Case {state.round}/{state.total}</span><span><Vote size={14}/>{stageName}</span></div>
    </header>
    <div className="cn-scene">
      <div className="cn-stage-heading"><span className="cn-kicker">{stageName}</span><strong>{data.stage==="verdict"?"Order in the court!":data.stage==="vote"?"The jury must decide":"The court is in session."}</strong></div>
      <div className="cn-cast">
        {(["A","B"] as const).map((side,i)=><div className={`cn-cast-advocate cn-cast-${side.toLowerCase()}`} key={side} style={{"--cn-side":sideColor[side]} as CSSProperties}>
          <Advocate side={side} lit={advocateLocked(side)||verdict===side}/>
          <div className="cn-nameplate"><span>Side {side}</span><strong>{data.advocates?.[i]===username?"You":data.advocates?.[i]}</strong>{advocateLocked(side)&&<Check size={13}/>}</div>
        </div>)}
        <div className="cn-bench"><Judge verdict={data.stage==="verdict"}/><span className="cn-nameplate"><span>Presiding</span><strong>Judge Hoot</strong></span></div>
      </div>
      {data.result&&<div className="cn-verdict-seal"><BadgeCheck size={18}/>{verdict==="tie"?"Hung jury":`Side ${verdict} prevails`}</div>}
    </div>
    <div className="cn-case cn-panel">
      <div className="cn-case-tag"><ScrollText size={16}/><span>Case file {String(state.round).padStart(2,"0")}</span></div>
      <h3>{data.case_title}</h3><p>{data.brief}</p>
      <div className="cn-side-row">{(data.sides??[]).map((text,i)=><div key={i} className={`cn-side cn-side-${i?"b":"a"}`}><span>Side {i?"B":"A"} · {data.advocates?.[i]===username?"You":data.advocates?.[i]}</span><strong>{text}</strong></div>)}</div>
    </div>
    {playing&&data.stage==="argument"&&(isAdvocate?<div className="cn-panel cn-argument-builder">
      <div className="cn-panel-head"><span className="cn-kicker">Your brief · Side {data.role}</span><h3>Make the case</h3><p>Choose one exhibit and one closing argument. They stay private until reveal.</p></div>
      <div className="cn-builder-grid"><div><h4>1 · Evidence</h4><div className="cn-evidence-list">{(data.evidence??[]).map((item,i)=><button type="button" key={item} className="cn-evidence" aria-pressed={selectedEvidence===item} disabled={!canArgue} onClick={()=>setEvidence(item)}><EvidenceIllustration index={i} side={data.role as Side}/><span>{item}</span>{selectedEvidence===item&&<Check size={16}/>}</button>)}</div></div>
      <div><h4>2 · Closing argument</h4><div className="cn-framing-list">{(data.framing??[]).map((item,i)=><button type="button" key={item} className="cn-framing" aria-pressed={selectedFraming===item} disabled={!canArgue} onClick={()=>setFraming(item)}><span className="cn-num">{i+1}</span><span>“{item}”</span>{selectedFraming===item&&<Check size={16}/>}</button>)}</div></div></div>
      <label className="cn-original-line"><span>Optional: your own closing line <small>{Array.from(selectedCustom).length}/100</small></span><input aria-label="Your own closing line" value={selectedCustom} disabled={!canArgue} maxLength={200} onChange={e=>setCustom(limitCourtLine(e.target.value))} enterKeyHint="done" onKeyDown={e=>{if(e.key==="Enter"&&!e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.blur()}}} aria-describedby="cn-line-help" placeholder="Make a playful case for the fictional dilemma…" autoComplete="off"/><small id="cn-line-help">Fictional only; no real names or attacks. Counsel names are hidden until verdict. Up to 100 characters / 256 bytes.</small></label>
      <button type="button" className="cn-primary" disabled={!canSubmit} onClick={submit}>{locked?<><Check size={18}/> Argument recorded</>:pending?<>Recording argument…</>:<><Gavel size={17}/> Submit argument <kbd>{formatArcadeKey(keyFor("confirm"))}</kbd></>}</button>
    </div>:<div className="cn-panel cn-wait"><div className="cn-wait-icon"><Scale size={26}/></div><div><span className="cn-kicker">{data.role==="jury"?"You are a juror":"Spectator gallery"}</span><h3>The advocates are preparing their case.</h3><p>{data.role==="jury"?"Read the brief above. Once both exhibits are revealed, choose the argument that convinces or entertains you the most.":"Private evidence is sealed until the argument reveal."}</p></div></div>)}
    {data.stage!=="argument"&&<div className="cn-panel cn-statements">
      <div className="cn-panel-head"><span className="cn-kicker">Entered into evidence</span><h3>Closing statements</h3><p>Read both exhibits before voting.</p></div>
      <div className="cn-statements-grid">{(["A","B"] as const).map(side=>{
        const arg=data.arguments?.find(x=>x.side===side);
        return <article className={`cn-statement cn-side-${side.toLowerCase()}`} key={side}><div className="cn-statement-title"><span>Side {side}</span><strong>{data.advocates?.[side==="A"?0:1]===username?"You":data.advocates?.[side==="A"?0:1]}</strong></div>{arg?<><EvidenceIllustration index={side==="A"?0:2} side={side}/><p className="cn-exhibit"><FileText size={15}/>{arg.evidence}</p><blockquote>“{arg.framing}”</blockquote>{arg.custom&&<p className="cn-original-quote"><span>Original closing line</span>“{arg.custom}”</p>}</>:<p className="cn-missing">No argument was submitted before time ran out.</p>}</article>;
      })}</div>
    </div>}
    {playing&&data.stage==="vote"&&(data.role==="jury"?<div className="cn-panel cn-ballot">
      <div className="cn-panel-head"><span className="cn-kicker">Secret jury ballot</span><h3>What is your verdict?</h3><p>{validSides.size===0?"No arguments arrived. Court will declare a hung jury shortly.":validSides.size===1?"One counsel submitted an argument. Vote only for the eligible case.":"Choose the more convincing side and tell the court why. Your ballot stays private until the reveal."}</p></div>
      <div className="cn-side-row cn-votes">{(data.sides??[]).map((text,i)=>{const side:Side=i?"B":"A";return <button key={side} type="button" className={`cn-side cn-side-${side.toLowerCase()}`} aria-pressed={selectedVote===side} disabled={!canVote||!validSides.has(side)} onClick={()=>setVote(side)}><span>{validSides.has(side)?`Vote ${side}`:`Side ${side} · no argument`}</span><strong>{text}</strong>{selectedVote===side&&<Check size={17}/>}</button>;})}</div>
      <div className="cn-reasons"><h4>Reason for your decision</h4><div>{(data.reasons??[]).map((text,i)=><button type="button" key={text} aria-pressed={selectedReason===i} disabled={!canVote} onClick={()=>setReason(i)}>{text}{selectedReason===i&&<Check size={14}/>}</button>)}</div></div>
      <button type="button" className="cn-primary" disabled={!canSubmitVote} onClick={submit}>{locked?<><Check size={17}/> Vote recorded</>:pending?<>Recording vote…</>:<><Vote size={17}/> Lock verdict <kbd>{formatArcadeKey(keyFor("confirm"))}</kbd></>}</button>
    </div>:<div className="cn-panel cn-wait"><Scale size={28}/><div><h3>{isAdvocate?"Your fate is in their hands.":"The jury is deliberating."}</h3><p>Jurors cast their ballots secretly. Sit tight for the ruling.</p></div></div>)}
    {!playing&&data.result&&<div className="cn-panel cn-results">
      <div className="cn-result-banner"><Sparkles size={27}/><div><span className="cn-kicker">The verdict</span><h3>{verdict==="tie"?"Hung jury — equally absurd!":`The court rules for Side ${verdict}!`}</h3><p>{verdict==="tie"?"No side received more votes.":data.sides?.[verdict==="A"?0:1]}</p></div></div>
      <div className="cn-tally">{([["A",data.result.side_a],["B",data.result.side_b]] as const).map(([side,count])=><div key={side} className={`cn-side cn-side-${side.toLowerCase()}`}><span>Votes for {side}</span><strong>{count}</strong></div>)}</div>
      <ul className="cn-result-list">{(data.players??[]).map(p=>{const v=data.result?.votes?.find(x=>x.player===p);return <li key={p}><div><strong>{p===username?"You":p}</strong><small>{v?`Side ${v.side} · ${v.reason}`:data.advocates.includes(p)?"Advocate":"Abstained"}</small></div><span>+{data.result?.points?.[p]??0}</span></li>})}</ul>
    </div>}
    {playing&&<div className="cn-readiness" aria-label="Court progress"><span>{submittedCount}/{targetCount} {data.stage==="argument"?"arguments entered":"jurors voted"}</span><div className="cn-progress"><span style={{width:`${targetCount?Math.min(100,submittedCount/targetCount*100):0}%`}}/></div><div className="cn-players">{Array.from({length:targetCount},(_,i)=><span key={i} className={i<submittedCount?"cn-player-ready":""}>{i<submittedCount?<Check size={12}/>:<Clock3 size={12}/>}<b>{data.stage==="argument"?`Argument ${i+1}`:`Ballot ${i+1}`}</b></span>)}{locked&&<span className="cn-player-ready"><Check size={12}/><b>Your submission recorded</b></span>}</div></div>}
    {!member&&playing&&<p className="cn-spectator">You’re watching this case from the gallery.</p>}
  </section>;
}
export {CourtOfNonsense};
