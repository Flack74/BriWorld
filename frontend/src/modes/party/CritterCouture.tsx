import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from 'react';
import type { PartyModeProps } from './types';
import { useArcadeControls, formatArcadeKey } from '@/hooks/useArcadeControls';
import { CritterPortrait } from './CritterCouturePortrait';
import { wardrobeShape } from './CritterCoutureWardrobe';
import { ArrowLeft, ArrowRight, Check, ChevronRight, CircleDollarSign, Crown, Heart, LockKeyhole, RotateCcw, Sparkles, Star } from 'lucide-react';
import './CritterCouture.css';

const Scene = lazy(()=>import('./CritterCoutureScene'));
const categories = [
 {id:'base',label:'Critter',hint:'The star of the show'},
 {id:'hat',label:'Headwear',hint:'A little personality'},
 {id:'wear',label:'Outfit',hint:'Dress for the occasion'},
 {id:'prop',label:'Prop',hint:'Tell a story'},
 {id:'pose',label:'Pose',hint:'Make an entrance'},
] as const;
type Item = {id:string;slot:string;name:string;cost:number;tags:string[];color:string};
type Look = {id:string;items:string[];author?:string;tags?:string[];cost?:number;objective?:number;votes?:number;points?:number;stars?:number;accent_bonus?:number;economy_bonus?:number};
type DuelAccent = {slot:string;tag:string};
type Brief = {title:string;prompt:string;tags:string[];signature_tag?:string;signature_slot?:string};
const blank = ['fox','bare','plain','empty','wave'];
function WardrobeIcon({item}:{item:Item}){
 const c=item.color||'#d0b5bd';
 const ink='#3d2d43',cream='#fbf0d9';const shape=wardrobeShape(item.id);
 return <svg viewBox="0 0 64 64" aria-hidden="true">
  <circle cx="32" cy="32" r="29" fill={c} opacity=".15"/>
  {item.slot==='base'?<>
    {shape==='fox'?<path d="M12 28L10 8L25 20L39 20L54 8L52 28" fill={c} stroke={ink} strokeWidth="2" strokeLinejoin="round"/>:<g><circle cx="16" cy="22" r="12" fill={c} stroke={ink} strokeWidth="2"/><circle cx="48" cy="22" r="12" fill={c} stroke={ink} strokeWidth="2"/></g>}
    <ellipse cx="32" cy="35" rx="24" ry="20" fill={c} stroke={ink} strokeWidth="2"/>
    {shape==='raccoon'&&<g fill={ink}><ellipse cx="20" cy="32" rx="10" ry="7"/><ellipse cx="44" cy="32" rx="10" ry="7"/></g>}
    <ellipse cx="32" cy="44" rx="13" ry="8" fill={cream}/>
    <g fill={ink}><ellipse cx="21" cy="32" rx="3" ry="5"/><ellipse cx="43" cy="32" rx="3" ry="5"/><circle cx="32" cy="41" r="3"/></g>
  </>:shape==='bare'||shape==='plain'||shape==='empty'?<g fill="none" stroke={ink} strokeWidth="3" opacity=".55"><circle cx="32" cy="32" r="15"/><path d="M21 43L43 21"/></g>
  :shape==='beret'?<g><ellipse cx="32" cy="31" rx="24" ry="12" fill={c} stroke={ink} strokeWidth="2"/><path d="M33 19l3-8" stroke={ink} strokeWidth="4" strokeLinecap="round"/><path d="M17 39h30" stroke={ink} strokeWidth="3" strokeLinecap="round"/></g>
  :shape==='sunhat'?<g stroke={ink} strokeWidth="2"><ellipse cx="32" cy="42" rx="27" ry="8" fill={c}/><path d="M15 39Q15 12 32 14Q49 12 49 39Z" fill={c}/><path d="M16 35h32" stroke="#bb5b86" strokeWidth="7"/></g>
  :shape==='crown'?<g fill={c} stroke={ink} strokeLinejoin="round" strokeWidth="2"><path d="M12 48L7 18L22 31L32 11L42 31L57 18L52 48Z"/><circle cx="32" cy="38" r="5" fill="#dd84a8"/></g>
  :shape==='antenna'?<g stroke={ink} strokeWidth="3" strokeLinecap="round"><path d="M16 50L18 27L11 12M47 50L45 27L53 12" fill="none"/><circle cx="11" cy="12" r="6" fill={c}/><circle cx="53" cy="12" r="6" fill={c}/><path d="M15 49q17-9 34 0" fill="none" stroke={c} strokeWidth="7"/></g>
  :shape==='chef'?<g fill={cream} stroke={ink} strokeWidth="2"><path d="M15 32Q1 16 18 15Q25 1 35 12Q56 4 58 23Q58 31 49 34L47 53H17Z"/><path d="M17 42h30"/></g>
  :shape==='beanie'?<g fill={c} stroke={ink} strokeWidth="2"><path d="M12 43Q8 12 32 11Q56 12 52 43Z"/><rect x="10" y="39" width="44" height="9" rx="4" fill="#a85e45"/><circle cx="32" cy="9" r="7" fill="#f4c38a"/></g>
  :shape==='flowerclip'?<g fill={c} stroke={ink} strokeWidth="1.5">{[0,1,2,3,4,5].map(i=><ellipse key={i} cx="32" cy="17" rx="8" ry="11" transform={`rotate(${i*60} 32 32)`}/>)}<circle cx="32" cy="32" r="8" fill="#df9f5e"/></g>
  :shape==='visor'?<g fill={c} stroke={ink} strokeWidth="2"><path d="M11 28Q32 15 53 28L49 38H15Z"/><ellipse cx="34" cy="40" rx="24" ry="7" fill="#4b829e"/></g>
  :shape==='scarf'?<g fill={c} stroke={ink} strokeWidth="2"><path d="M11 15Q32 26 53 15V30Q32 39 11 30Z"/><path d="M38 29l10 25l-13 5l-10-25"/><path d="M38 45l12-4M34 38l12-4" stroke="#eaa0ad"/></g>
  :shape==='cape'?<g fill={c} stroke={ink} strokeWidth="2"><path d="M19 10L45 10L57 54L32 47L7 54Z"/><path d="M19 10Q32 23 45 10" fill="#e3bd7d"/><circle cx="32" cy="20" r="5" fill="#e3bd7d"/></g>
  :shape==='floatie'?<g><ellipse cx="32" cy="32" rx="23" ry="19" stroke={ink} strokeWidth="13" fill="none"/><ellipse cx="32" cy="32" rx="23" ry="19" stroke={c} strokeWidth="10" fill="none"/><path d="M9 32h9M46 32h9" stroke="#fff0b7" strokeWidth="9"/></g>
  :shape==='tux'||shape==='spacecoat'?<g stroke={ink} strokeWidth="2" strokeLinejoin="round"><path d="M18 13h28l11 13l-10 8v19H17V34L7 26Z" fill={c}/><path d="M24 14L32 45L40 14" fill={cream}/>{shape==='tux'?<path d="M25 19L32 25L39 19V30L32 25L25 30Z" fill="#ac6082"/>:<circle cx="43" cy="35" r="5" fill="#e4c379"/>}</g>
  :shape==='apron'||shape==='vest'||shape==='hoodie'?<g fill={c} stroke={ink} strokeWidth="2"><path d="M15 15h34l5 32H10Z"/><rect x="24" y="34" width="17" height="12" rx="3" fill={cream}/>{shape==='apron'?<path d="M20 15L24 6M44 15L40 6" stroke="#dca98b" strokeWidth="4"/>:shape==='hoodie'?<path d="M19 15Q32 37 45 15" stroke="#b8a4d0" strokeWidth="5" fill="none"/>:<path d="M32 15v31" stroke={cream} strokeWidth="4"/>}</g>
  :shape==='bouquet'?<g><path d="M20 24l12 32L44 24M32 17v39" stroke="#709b65" strokeWidth="4" fill="none"/><g fill={c} stroke={ink} strokeWidth="2"><circle cx="20" cy="20" r="9"/><circle cx="42" cy="20" r="9"/><circle cx="31" cy="10" r="8"/></g><g fill="#f4d07a"><circle cx="20" cy="20" r="3"/><circle cx="42" cy="20" r="3"/><circle cx="31" cy="10" r="3"/></g></g>
  :shape==='wand'||shape==='scepter'?<g stroke={ink} strokeWidth="2"><path d="M15 55L39 21" stroke={ink} strokeWidth="7" strokeLinecap="round"/><path d="M15 55L39 21" stroke={c} strokeWidth="4" strokeLinecap="round"/>{shape==='wand'?<path d="M44 4L48 15L60 15L50 23L54 35L44 28L34 35L38 23L28 15L40 15Z" fill={c}/>:<circle cx="44" cy="14" r="12" fill="#cf7fa7"/>}</g>
  :shape==='umbrella'?<g stroke={ink} strokeWidth="2"><path d="M6 29Q32-13 58 29Q49 23 40 29Q32 23 24 29Q15 23 6 29Z" fill={c}/><path d="M32 27v23q0 12 11 5" stroke={ink} strokeWidth="4" fill="none" strokeLinecap="round"/></g>
  :shape==='camera'?<g stroke={ink} strokeWidth="2"><rect x="7" y="20" width="50" height="31" rx="6" fill={c}/><rect x="17" y="12" width="19" height="10" rx="3" fill={cream}/><circle cx="34" cy="35" r="11" fill="#406072"/><circle cx="34" cy="35" r="5" fill="#a3d3cf"/></g>
  :shape==='book'?<g stroke={ink} strokeWidth="2"><rect x="15" y="9" width="36" height="46" rx="5" fill={c}/><rect x="19" y="14" width="28" height="33" rx="2" fill={cream}/><path d="M22 23h22M22 30h18M22 37h20" stroke="#a66c83" strokeWidth="2"/></g>
  :shape==='tea'?<g stroke={ink} strokeWidth="2"><ellipse cx="30" cy="51" rx="24" ry="6" fill={cream}/><path d="M14 23H50L45 48H19Z" fill={c}/><circle cx="52" cy="33" r="8" fill="none" stroke={c} strokeWidth="5"/><path d="M24 17Q19 9 27 5M37 17Q32 9 40 5" fill="none"/></g>
  :shape==='lantern'?<g stroke={ink} strokeWidth="2"><rect x="19" y="20" width="26" height="31" rx="4" fill="#ffda83"/><path d="M15 20L32 9L49 20Z" fill={c}/><rect x="15" y="49" width="34" height="8" rx="3" fill={c}/><circle cx="32" cy="8" r="5" fill="none"/></g>
  :<g stroke={ink} strokeWidth="3" strokeLinecap="round" fill={c}><circle cx="32" cy="14" r="8"/><path d="M32 23V39M32 39L23 54M32 39L44 54" fill="none"/><path d={shape==='wave'?'M32 28L20 39M32 28L47 13':shape==='bow'?'M32 28L17 37M32 28L49 37':shape==='twirl'?'M32 28L14 22M32 28L50 22':shape==='point'?'M32 28L20 41M32 28L55 17':shape==='present'?'M32 28L13 20M32 28L51 20':shape==='sway'?'M32 28L15 35M32 28L48 12':shape==='cheer'?'M32 28L15 8M32 28L49 8':'M32 28L23 22M32 28L41 22'} fill="none"/>{shape==='twirl'&&<path d="M14 49Q32 58 50 49" stroke={c} strokeWidth="4" fill="none"/>}</g>}
 </svg>;
}

function OutfitScene({items,reducedMotion,runway}:{items:string[];reducedMotion:boolean;runway:boolean}){
 const [illustrated,setIllustrated]=useState(()=>{try{return localStorage.getItem('bw.couture.preview')==='2d'}catch{return false}});
 const [available,setAvailable]=useState(false);
 const toggleIllustration=()=>{const next=!illustrated;setIllustrated(next);setAvailable(false);try{localStorage.setItem('bw.couture.preview',next?'2d':'3d')}catch{/* Storage is optional. */}};
 return <div className="couture-stage">
  <div className="couture-stage-light left"/><div className="couture-stage-light right"/>
  <div className="couture-stage-top"><span className="couture-live-dot"/> {runway?'Runway • live show':'Atelier • fitting room'} <button className="couture-preview-toggle" type="button" aria-label={illustrated?'Use interactive 3D preview':'Use lightweight illustrated preview'} aria-pressed={illustrated} onClick={toggleIllustration}>{illustrated?'2D':'3D'}</button></div>
  {illustrated?<div className="couture-portrait-fallback"><CritterPortrait items={items}/></div>:<Suspense fallback={<div className="couture-portrait-fallback"><CritterPortrait items={items}/></div>}>
    <Scene items={items} reducedMotion={reducedMotion} spinning={runway} onAvailable={setAvailable}/>
  </Suspense>}
  <div className="couture-stage-caption"><span>{items[0]==='frog'?'MOCHI':items[0]==='raccoon'?'FIG':'PIP'}</span><span>{available&&!illustrated?'Swipe or use turn buttons':'Illustrated preview'}</span></div>
 </div>;
}

export default function CritterCouture({state,username,onAction,timeRemaining}:PartyModeProps){
 const stage=String(state.data.stage||'dress');
 const catalog=(state.data.catalog||[]) as Item[];
 const brief=(state.data.brief||{title:'Runway challenge',prompt:'Create a look for the runway.',tags:[]}) as Brief;
 const budget=Number(state.data.budget||8);
 const solo=!!state.data.solo;
 const duel=!!state.data.duel;
 const judgesOnly=!!state.data.judges_only;
 const accent=(state.data.duel_accent||null) as DuelAccent|null;
 const active=Object.prototype.hasOwnProperty.call(state.scores,username);
 const locked=state.locked.includes(username);
 const {settings,matchesKey,keyFor}=useArcadeControls();
 const [category,setCategory]=useState(0);
 const [matchingOnly,setMatchingOnly]=useState(false);
 const [items,setItems]=useState<string[]>(blank);
 const [preview,setPreview]=useState('');
 const [submitted,setSubmitted]=useState(false);
 const section=useRef<HTMLElement>(null);
 const optionRefs=useRef<Array<HTMLButtonElement|null>>([]);
 const lastOwn=state.data.own_look as Look|undefined;
 const voteLooks=(Array.isArray(state.data.looks)?state.data.looks:[]) as Look[];
 const results=(Array.isArray(state.data.results)?state.data.results:[]) as Look[];
 const ownID=String(state.data.own_id||'');
 const ownVote=String(state.data.own_vote||'');
 const isDress=stage==='dress'&&state.phase==='playing';
 const isVote=stage==='vote'&&state.phase==='playing';
 const selectable=active&&!locked&&!submitted&&state.phase==='playing';
 const selected=lastOwn?.items||items;
 const chosen=catalog.filter(x=>selected.includes(x.id));
 const cost=chosen.reduce((sum,i)=>sum+i.cost,0);
 const tagSet=new Set(chosen.flatMap(i=>i.tags));
 const hits=brief.tags.filter(t=>t===brief.signature_tag&&brief.signature_slot
   ?chosen.some(i=>i.slot===brief.signature_slot&&i.tags.includes(t))
   :tagSet.has(t));
 const signatureCategory=categories.find(c=>c.id===brief.signature_slot);
 const accentCategory=categories.find(c=>c.id===accent?.slot);
 const accentHit=duel&&!!accent&&chosen.some(i=>i.slot===accent.slot&&i.tags.includes(accent.tag));
 const economyHit=duel&&hits.length>=2&&budget-cost>=1;
 const duelScore=hits.length*20+(accentHit?20:0)+(economyHit?20:0);
 const pendingGoals=brief.tags.filter(t=>!hits.includes(t)).map(t=>t===brief.signature_tag&&signatureCategory?`${t} ${signatureCategory.label.toLowerCase()}`:t);
 if(duel&&!accentHit&&accent&&accentCategory)pendingGoals.push(`${accent.tag} ${accentCategory.label.toLowerCase()} (accent)`);
 if(duel&&!economyHit&&budget-cost===0)pendingGoals.push('save 1 token');
 const isAccentTag=(i:Item,t:string)=>duel&&accent?.slot===i.slot&&accent.tag===t;
 const pool=isVote?voteLooks:results;
 const currentLook=pool.find(l=>l.id===(preview||ownVote))||pool.find(l=>l.id!==ownID)||pool[0];
 const outfit=isDress?selected:currentLook?.items||blank;
 const matchesBrief=(i:Item)=>i.tags.some(t=>(brief.tags.includes(t)&&(t!==brief.signature_tag||i.slot===brief.signature_slot))||isAccentTag(i,t));
 const allOptions=catalog.filter(i=>i.slot===categories[category].id);
 const options=allOptions.filter(i=>!matchingOnly||matchesBrief(i)||selected.includes(i.id)||i.cost===0);
 const [error,setError]=useState('');
 useEffect(()=>{setCategory(0);setMatchingOnly(false);setItems(blank);setPreview('');setSubmitted(false);setError('')},[state.round,stage]);
 useEffect(()=>{if(locked)setSubmitted(false)},[locked]);
 useEffect(()=>{if(!submitted)return;const timeout=setTimeout(()=>setSubmitted(false),2000);return()=>clearTimeout(timeout)},[submitted]);
 const choose=(item:Item)=>{
   if(!selectable||!isDress)return;
   const next=items.map((id,index)=>categories[index].id===item.slot?item.id:id);
   const nextCost=catalog.filter(i=>next.includes(i.id)).reduce((sum,i)=>sum+i.cost,0);
   if(nextCost>budget){setError('That item would exceed the budget. Swap an accessory first.');return;}
   setError('');setItems(next);
 };
 const lock=()=>{
   if(!selectable)return;
   if(isDress&&chosen.length===categories.length&&cost<=budget){setSubmitted(true);onAction({kind:'wardrobe_lock',choices:selected})}
   if(isVote&&currentLook&&currentLook.id!==ownID){setSubmitted(true);onAction({kind:'runway_vote',choice:currentLook.id})}
 };
 const nativeKeys=new Set(['Enter','Space']);
 const canLock=selectable&&(isDress?chosen.length===5&&cost<=budget:isVote&&!!currentLook&&currentLook.id!==ownID);
 const rootStyle={'--couture-touch-scale':settings.touchScale,'--couture-touch-gap':`${settings.touchSpacing??8}px`} as CSSProperties;
 return <section aria-label="Critter Couture game" className={`bw-party-stage couture ${settings.reducedMotion?'couture-reduced':''} couture-layout-${settings.touchLayout}`} data-party="couture" ref={section} style={rootStyle} onKeyDown={event=>{
   if(!selectable||event.defaultPrevented||event.repeat||event.ctrlKey||event.metaKey||event.altKey)return;
   const tag=(event.target as HTMLElement).tagName;
   if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT')return;
   if(matchesKey('confirm',event.code)&&!(tag==='BUTTON'&&nativeKeys.has(event.code))){if(canLock){event.preventDefault();lock()}return;}
   if(isDress&&(matchesKey('moveLeft',event.code)||matchesKey('moveRight',event.code))){
     event.preventDefault();const next=(category+(matchesKey('moveRight',event.code)?1:4))%5;setCategory(next);setError('');
   }
 }}>
   <header className="couture-header">
     <div className="couture-fashion-brand"><span className="couture-crest"><Crown size={22}/></span><div><span>THE BRIWORLD ATELIER</span><h2>Critter <em>Couture</em></h2></div></div>
     <div className="couture-round"><span>SHOW {state.round} / {state.total}</span><strong>{isDress?'STYLE':isVote?'VOTE':state.phase==='done'?'FINALE':'REVEAL'}</strong><span className="couture-countdown">{state.phase==='done'?'Complete':`${Math.max(0,timeRemaining)}s`}</span></div>
   </header>
   <div className="couture-brief"><div><span className="couture-overline"><Sparkles size={14}/> {duel?'DOUBLE ACT • FASHION DUEL':"TODAY'S FASHION BRIEF"}</span><h3>{brief.title}</h3><p>{brief.prompt}</p></div><div className="couture-targets">{brief.tags.map(tag=><span key={tag} className={isDress&&hits.includes(tag)?'met':''}>{isDress&&hits.includes(tag)?<Check size={14}/>:<Star size={12}/>} {tag}{tag===brief.signature_tag&&signatureCategory&&<small> · {signatureCategory.label}</small>}</span>)}</div>{signatureCategory&&<p className="couture-signature-tip"><Sparkles size={13}/> Signature style: match <strong>{brief.signature_tag}</strong> with your <strong>{signatureCategory.label.toLowerCase()}</strong>. Other slots don’t count toward this tag.</p>}
   {duel&&accent&&accentCategory&&<div className="couture-duel-brief" aria-label="Duel judges bonuses"><span className={isDress&&accentHit?'met':''}>{isDress&&accentHit?<Check size={14}/>:<Sparkles size={13}/>} <span><strong>Judge’s accent · +20</strong><small>{accent.tag} {accentCategory.label.toLowerCase()}</small></span></span><span className={isDress&&economyHit?'met':''}>{isDress&&economyHit?<Check size={14}/>:<CircleDollarSign size={14}/>} <span><strong>Smart spend · +20</strong><small>2+ brief tags and 1 token left</small></span></span></div>}
   </div>
   <div className={`couture-body ${isVote?'couture-vote-body':''}`}>
     <div className="couture-showcase">
       <span className="sr-only">Current look: {outfit.map(id=>catalog.find(i=>i.id===id)?.name||id).join(", ")}</span>
       <OutfitScene items={outfit} reducedMotion={settings.reducedMotion} runway={!isDress}/>
       {isDress&&<div className="couture-meter"><div><span className="couture-overline">BRIEF MATCHES</span><strong>{hits.length}<small> / {brief.tags.length}</small></strong></div><div className="couture-star-row">{brief.tags.map(t=><Star key={t} size={24} fill={hits.includes(t)?'#e9bb78':'none'} stroke={hits.includes(t)?'#e9bb78':'#9c798e'}/>)}</div><div className="couture-budget"><span><CircleDollarSign size={16}/> TOKENS</span><strong>{cost}<small> / {budget}</small></strong></div></div>}
       {isVote&&currentLook&&<div className="couture-stage-note"><span>Look {currentLook.id.split('-').slice(-1)[0]}</span><strong>{currentLook.id===ownID?'Your entry':currentLook.id===ownVote?'Your vote is locked':'Anonymous contender'}</strong></div>}
       {!isDress&&!isVote&&currentLook&&<div className="couture-stage-note"><span>{currentLook.author||'Runway'} </span><strong>+{currentLook.points||0} points</strong></div>}
     </div>
     <div className="couture-workspace">
       {isDress?<>
         <div className="couture-workspace-top"><span className="couture-overline">THE WARDROBE</span><strong>{budget-cost} tokens left</strong></div>
         <nav className="couture-tabs" aria-label="Wardrobe categories">{categories.map((c,index)=><button key={c.id} type="button" aria-label={`${c.label} ${index+1}`} aria-current={index===category?'page':undefined} onClick={()=>setCategory(index)}>{c.label}<span>{c.id===brief.signature_slot?'★':duel&&c.id===accent?.slot?'✦':index+1}</span></button>)}</nav>
         <div className="couture-category-header"><div><h3>{categories[category].label}</h3><p>{categories[category].hint}</p></div><button type="button" className="couture-reset" disabled={!selectable} onClick={()=>{setItems(blank);setError('')}} aria-label="Reset outfit"><RotateCcw size={17}/> Reset</button></div>
         <div className="couture-filter"><span>{options.length} / {allOptions.length} pieces</span><button type="button" aria-pressed={matchingOnly} onClick={()=>setMatchingOnly(v=>!v)}><Sparkles size={14}/> {matchingOnly?'Show all pieces':'Brief picks only'}</button></div>
         <div className="couture-catalog" role="group" aria-label={categories[category].label+' options'}>
           {options.map((item,index)=>{
             const selectedItem=selected.includes(item.id);
             const overBudget=cost-(chosen.find(i=>i.slot===item.slot)?.cost||0)+item.cost>budget;
             return <button ref={e=>{optionRefs.current[index]=e}} key={item.id} type="button" className={`couture-item ${selectedItem?'selected':''} ${overBudget?'over-budget':''}`} aria-pressed={selectedItem} aria-label={`${item.name}, ${item.cost} tokens, ${item.tags.join(', ')||'no tags'}`} disabled={!selectable||overBudget} onClick={()=>choose(item)} onKeyDown={event=>{
               if(matchesKey('moveUp',event.code)||matchesKey('moveDown',event.code)||matchesKey('moveLeft',event.code)||matchesKey('moveRight',event.code)){
                 event.stopPropagation();event.preventDefault();
                 const parent=event.currentTarget.parentElement;
                 const stride=parent?Math.max(1,getComputedStyle(parent).gridTemplateColumns.split(' ').length):2;
                 const delta=matchesKey('moveUp',event.code)?-stride:matchesKey('moveDown',event.code)?stride:matchesKey('moveLeft',event.code)?-1:1;
                 for(let next=index+delta;next>=0&&next<options.length;next+=delta){
                   const target=optionRefs.current[next];
                   if(target&&!target.disabled){target.focus();break;}
                 }
               }
             }}>
             <span className="couture-icon" style={{'--item-color':item.color} as CSSProperties}><WardrobeIcon item={item}/>{selectedItem&&<span className="couture-item-check"><Check size={12}/></span>}</span><div><strong>{item.name}</strong><span className="couture-item-tags">{item.tags.length?item.tags.map(t=><span key={t} className={isAccentTag(item,t)?'accent-tag':brief.tags.includes(t)&&(t!==brief.signature_tag||item.slot===brief.signature_slot)?'target-tag':''}>{t}</span>):'Minimal'}</span></div><span className="couture-price">{item.cost===0?'FREE':`${item.cost}¢`}</span>
             </button>
           })}
         </div>
         <div className="couture-category-nav"><button type="button" onClick={()=>setCategory((category+4)%5)}><ArrowLeft size={16}/> Previous</button><button type="button" onClick={()=>setCategory((category+1)%5)}>Next <ArrowRight size={16}/></button></div>
       </>:isVote?<>
         <div className="couture-workspace-top"><span className="couture-overline">ANONYMOUS RUNWAY</span><strong>{state.locked.length} / {Object.keys(state.scores).length} voted</strong></div>
         <h3>Who wore it best?</h3><p className="couture-muted">Tap a look to watch the critter's entrance. Your own entry can't receive your vote.</p>
         <div className="couture-looks">{voteLooks.map((look,index)=><button key={look.id} className={`couture-look ${currentLook?.id===look.id?'selected':''}`} type="button" onClick={()=>setPreview(look.id)} aria-pressed={currentLook?.id===look.id}>
          <span className="couture-look-portrait"><CritterPortrait items={look.items}/></span><strong>Look {index+1}</strong><small>{look.id===ownID?'Your entry':look.id===ownVote?'Voted':'Preview'}</small>
         </button>)}</div>
       </>:<>
         <div className="couture-workspace-top"><span className="couture-overline">{state.phase==='done'?'FINAL LOOKS':'AFTER THE SHOW'}</span><strong>{solo?'Completion stars':duel||judgesOnly?'Judge’s report':'Audience results'}</strong></div>
         <h3>{solo?'Your style report':'The results are in'}</h3>{judgesOnly&&<p className="couture-muted">Fewer than three looks arrived. The studio judges scored brief matches instead of a forced audience vote.</p>}
         {results.length===0&&<p className="couture-muted">No looks were submitted this round. On to the next show!</p>}
         <div className="couture-results" aria-live="polite">{results.map(look=>{
           const rank=1+results.filter(other=>(other.points||0)>(look.points||0)).length;
           const tied=results.some(other=>other.id!==look.id&&(other.points||0)===(look.points||0));
           const rankLabel=`${tied?'Tied for place':'Place'} ${rank}`;
           return <button key={look.id} type="button" className={`couture-result ${currentLook?.id===look.id?'selected':''}`} onClick={()=>setPreview(look.id)} aria-pressed={currentLook?.id===look.id}>
           <span className="couture-result-rank" aria-label={rankLabel} title={rankLabel}>{rank===1?<Crown size={22}/>:rank}{tied&&<small>Tie</small>}</span><span className="couture-result-portrait"><CritterPortrait items={look.items}/></span><span className="couture-result-info"><strong>{look.author}</strong><small>{(look.tags||[]).length} brief matches{!solo&&!duel&&!judgesOnly?` · ${look.votes||0} audience votes`:''}</small>{!solo&&!duel&&!judgesOnly&&<small>{look.objective||0} brief + {Math.max(0,(look.points||0)-(look.objective||0))} audience pts</small>}{duel&&<small>{look.objective||0} brief + {look.accent_bonus||0} accent + {look.economy_bonus||0} spend pts</small>}{judgesOnly&&<small>Brief score scaled to 100</small>}{solo&&<span className="couture-result-stars">{[0,1,2].map(i=><Star size={14} key={i} fill={i<(look.stars||0)?'#e9bb78':'none'}/>)}</span>}</span><span className="couture-result-points">+{look.points||0}<small>pts</small></span>
         </button>})}</div>
       </>}
       {error&&<p className="couture-error" role="alert">{error}</p>}
       {state.phase==='playing'&&<div className="couture-footer">
         <p className="couture-status" aria-live="polite">{!active?'Watching the show · spectator':locked?'Locked in. Waiting for the other stylists…':submitted?'Submitting…':isDress?(duel?`${duelScore}/100 judge score preview · ${budget-cost} tokens remaining`:`${hits.length} brief tags matched · ${budget-cost} tokens remaining`):currentLook?.id===ownID?'Select a rival look to vote.':'Choose your favorite rival.'}</p>
         {isDress&&selectable&&<p className="couture-remaining">{pendingGoals.length?`Still to match: ${pendingGoals.join(' · ')}`:'All reachable judging goals met.'}</p>}
         <button type="button" className="couture-lock" disabled={!canLock} onClick={lock}>{locked?<><Check size={18}/> Locked</>:submitted?'Submitting…':isDress?<><LockKeyhole size={16}/> Lock my look <ChevronRight size={17}/></>:<><Heart size={17}/> Vote for this look</>} {!locked&&!submitted&&<kbd>{formatArcadeKey(keyFor('confirm'))}</kbd>}</button>
       </div>}
       {!isDress&&!isVote&&<p className="couture-muted couture-next-note">{state.phase==='done'?'The collection is complete.':'Next fashion brief arrives automatically.'}</p>}
     </div>
   </div>
   <div className="couture-footnote"><span><Sparkles size={14}/> Style is subjective; matching the brief earns objective points.</span><span>{solo?'3 matching tags = 3 stars, up to 100 points.':duel?'60 brief + 20 judge’s accent + 20 smart spend.':judgesOnly?'Short runway: brief matches determine all points.':'Up to 60 brief points + 40 audience points.'}</span></div>
 </section>;
}

export { CritterCouture };
