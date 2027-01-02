import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { ArrowLeftRight, Camera, Check, Clock3, Eye, Focus, Images, MapPin, ScanLine, Search, Sparkles, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { PartyModeProps } from './types';
import { useArcadeControls, formatArcadeKey } from '@/hooks/useArcadeControls';
import { SnapshotSceneArt, SnapshotPropThumb, SNAPSHOT_VARIANTS, isSnapshotScene, type SceneName, type SnapshotProp } from './SnapshotSwitchArt';
import './SnapshotSwitch.css';

type SwitchData={
  stage?:'observe'|'find'|'reveal';
  scene?:SceneName;
  scene_name?:string;
  change_count?:number;
  objects?:SnapshotProp[];
  before?:SnapshotProp[];
  changed?:string[];
  pins?:Array<{player:string;object:string}>;
  own_choices?:string[] | null;
  own_pin?:string;
  results?:Array<{player:string;choices?:string[]|null;hits:number;points:number}>;
};
const validScene = (name?: string): SceneName => isSnapshotScene(name) ? name : 'observatory';
function safeProps(value: unknown): SnapshotProp[] {
  if(!Array.isArray(value)||value.length!==8)return [];
  const seen=new Set<string>();
  for(const item of value) {
    if(!item||typeof item.id!=='string'||!Object.prototype.hasOwnProperty.call(SNAPSHOT_VARIANTS,item.id)||typeof item.label!=='string'||!item.label||!Number.isInteger(item.variant)||item.variant<0||item.variant>2||seen.has(item.id))return [];
    seen.add(item.id);
  }
  return value;
}
const labelOf = (objects: SnapshotProp[], id: string) => objects.find(object=>object.id===id)?.label ?? 'Object';
const variantsOf = (object: SnapshotProp) => SNAPSHOT_VARIANTS[object.id]?.[object.variant] ?? object.label;

function CameraMascot() {
  return <svg viewBox="0 0 170 115" aria-hidden="true" className="ss-mascot">
    <defs><linearGradient id="ss-camera-body" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#f7dba3"/><stop offset="1" stopColor="#bf9160"/></linearGradient></defs>
    <ellipse cx="84" cy="106" rx="62" ry="7" fill="#142a30" opacity=".25"/>
    <g className="ss-camera-bob" stroke="#233f46" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M45 63q-27-5-29 23m110-23q30-4 30 18" fill="none" stroke="#d4a46a" strokeWidth="9"/>
      <path d="M64 98v10m42-10v10" stroke="#bd9269" strokeWidth="9"/>
      <rect x="33" y="42" width="104" height="63" rx="14" fill="url(#ss-camera-body)"/>
      <rect x="33" y="66" width="104" height="24" rx="4" fill="#79928d"/>
      <rect x="64" y="28" width="45" height="18" rx="4" fill="#d4a979"/>
      <circle cx="87" cy="75" r="26" fill="#3e5960"/><circle cx="87" cy="75" r="17" fill="#8cb9bd"/><circle cx="87" cy="75" r="9" fill="#334c62"/><ellipse cx="80" cy="68" rx="4" ry="3" fill="#f6e6c2" stroke="none"/>
      <path d="M47 49h16v9H47" fill="#d9a36e"/><rect x="113" y="49" width="14" height="10" rx="3" fill="#e4d6a8"/>
      <path d="M44 78q-8 5 0 12m85-12q8 4 0 12" stroke="#f7dfb6" strokeWidth="2" fill="none"/>
      <path d="M76 32q-10-36 9-27 10 5 12 28" fill="#c48b64"/><path d="M84 8l2 6" stroke="#e6bd85"/>
    </g>
    <g className="ss-camera-spark" fill="#f1cd88"><path d="M142 28l5-13 5 13 12 5-12 5-5 13-5-13-12-5Z"/><path d="M22 43l3-9 4 9 9 3-9 4-4 9-3-9-9-4Z"/></g>
  </svg>;
}

export default function SnapshotSwitch({state,username,onAction,timeRemaining}:PartyModeProps) {
  const data = state.data as SwitchData;
  const stage=data.stage??'observe';
  const objects=safeProps(data.objects);
  const before=safeProps(data.before);
  const changed=Array.isArray(data.changed)?data.changed:[];
  const pins=Array.isArray(data.pins)?data.pins:[];
  const results=Array.isArray(data.results)?data.results:[];
  const scene=validScene(data.scene);
  const changeCount=2;
  const [selection,setSelection]=useState<string[]>([]);
  const [showBefore,setShowBefore]=useState(false);
  const [zoomed,setZoomed]=useState(false);
  const [labels,setLabels]=useState(false);
  const [selectionNotice,setSelectionNotice]=useState('');
  const [descriptionMode,setDescriptionMode]=useState(false);
  const sceneRef=useRef<HTMLDivElement>(null);
  const gridRef=useRef<HTMLDivElement>(null);
  const {settings, matchesKey}=useArcadeControls();
  useEffect(()=>{setSelection([]);setShowBefore(false);setZoomed(false);setSelectionNotice('');},[state.round,stage]);
  const active=Object.prototype.hasOwnProperty.call(state.scores,username);
  const locked=state.locked.includes(username);
  const editable=active&&!locked&&state.phase==='playing'&&timeRemaining>0&&objects.length===8;
  const observing=stage==='observe',finding=stage==='find',revealing=stage==='reveal';
  const canSelect=editable&&finding;
  const selected=locked&&finding?Array.isArray(data.own_choices)?data.own_choices.filter(id=>objects.some(o=>o.id===id)).slice(0,changeCount):[]:selection;
  const pinChoice=selected[selected.length-1]??'';
  const personalResult=results.find(r=>r.player===username);
  const displayed=revealing&&showBefore?before:objects;
  const readyCount=state.locked.length;
  const allCount=Object.keys(state.scores).length;
  const seconds=Math.max(0,timeRemaining);
  const toggleObject=(id:string)=>{
    if(!canSelect||!objects.some(o=>o.id===id))return;
    if(selected.includes(id)){setSelection(current=>current.filter(x=>x!==id));setSelectionNotice('');return;}
    // Do not silently erase an earlier answer if someone taps a third object.
    if(selected.length>=changeCount){setSelectionNotice('Remove one pick first.');return;}
    setSelection(current=>current.length>=changeCount?current:[...current,id]);setSelectionNotice('');
  };
  const submit=()=>{if(canSelect&&selected.length===changeCount)onAction({kind:'lock',choices:selected});};
  const sendPin=()=>{if(canSelect&&pinChoice&&!data.own_pin)onAction({kind:'pin',choice:pinChoice});};
  const clearSelections=()=>{setSelection([]);setSelectionNotice('');};
  const keyObject=(event:KeyboardEvent<SVGGElement|HTMLButtonElement>,id:string,source:'scene'|'grid'='scene')=>{
    if(!canSelect)return;
    const index=objects.findIndex(o=>o.id===id);
    // Scene is always a 4×2 grid; notebook may reflow from 4 to 2 columns.
    const cols=source==='scene'?4:Math.max(1,(gridRef.current?getComputedStyle(gridRef.current).gridTemplateColumns.split(' ').filter(Boolean).length:4)||4);
    const row=Math.floor(index/cols),col=index%cols,rows=Math.ceil(objects.length/cols);
    let next=-1;
    if(matchesKey('cancel',event.code)){event.preventDefault();clearSelections();return;}
    if(matchesKey('confirm',event.code)&&source==='scene') {
      event.preventDefault();
      if(!event.repeat){if(selected.length===changeCount)submit();else setSelectionNotice('Select two objects before confirming.');}return;
    }
    if(matchesKey('moveLeft',event.code))next=row*cols+(col+cols-1)%cols;
    else if(matchesKey('moveRight',event.code))next=row*cols+(col+1)%cols;
    else if(matchesKey('moveUp',event.code))next=((row+rows-1)%rows)*cols+col;
    else if(matchesKey('moveDown',event.code))next=((row+1)%rows)*cols+col;
    else if(matchesKey('interact',event.code)||event.code==='Space'||(event.code==='Enter'&&source==='scene')){event.preventDefault();if(!event.repeat)toggleObject(id);return;}
    // Native notebook Enter remains an accessible button activation. A custom
    // non-Enter confirm binding works here too without intercepting text input.
    else if(matchesKey('confirm',event.code)&&event.code!=='Enter'){event.preventDefault();if(!event.repeat)submit();return;}
    if(next>=0&&next<objects.length){
      event.preventDefault();
      const nodes=source==='scene'?sceneRef.current?.querySelectorAll<SVGGElement>('[data-object-id]'):gridRef.current?.querySelectorAll<HTMLButtonElement>('button');
      nodes?.[next]?.focus();
    }
  };
  const progressMax=observing?18:finding?45:14;
  return <section aria-label="Snapshot Switch game" className="bw-party-stage ss-stage" data-party="snapshot-switch" data-stage={stage} data-reduced-motion={settings.reducedMotion} style={{'--ss-touch-scale':settings.touchScale,'--ss-touch-opacity':settings.touchOpacity,'--ss-touch-gap':`${settings.touchSpacing}px`}as CSSProperties}>
    <header className="ss-header">
      <div className="ss-heading"><span className="ss-kicker"><ScanLine size={15}/> THE PERCEPTION CLUB / CASE {String(state.round).padStart(2,'0')}</span><h2>Snapshot Switch</h2><p>{state.instruction}</p></div><CameraMascot/>
    </header>
    <div className="ss-phase-bar">
      <div className="ss-phase-steps" aria-label="Round phases"><span className={observing?'ss-step-active':'ss-step-done'}><Eye size={13}/> Study</span><i/><span className={finding?'ss-step-active':revealing?'ss-step-done':''}><Search size={13}/> Spot</span><i/><span className={revealing?'ss-step-active':''}><Sparkles size={13}/> Reveal</span></div>
      <div className="ss-time"><Clock3 size={14}/><strong>{seconds}s</strong><span className="ss-time-track"><span style={{width:`${Math.max(0,Math.min(100,seconds/progressMax*100))}%`}}/></span></div>
    </div>
    <div className="ss-workspace" data-tool-layout={settings.touchLayout}>
      <div className="ss-photo-panel">
        <div className="ss-photo-header"><div><p className="ss-kicker"><Camera size={13}/> FILM {String(state.round).padStart(2,'0')}/{state.total}</p><h3>{data.scene_name??'A hidden room'}</h3></div><span className="ss-photo-tag"><span className="ss-live-dot"/>{observing?'ORIGINAL':revealing?showBefore?'BEFORE':'AFTER':'NEW SNAPSHOT'}</span></div>
        <div className="ss-view-controls" role="group" aria-label="Snapshot viewing controls">
          {revealing&&<button type="button" onClick={()=>setShowBefore(v=>!v)} className="ss-control ss-toggle-picture" aria-label={showBefore?'Show after snapshot':'Show before snapshot'}><ArrowLeftRight size={15}/>{showBefore?'After':'Before'} picture</button>}
          <button type="button" onClick={()=>setZoomed(v=>!v)} className="ss-control" aria-pressed={zoomed}>{zoomed?<ZoomOut size={15}/>:<ZoomIn size={15}/>} {zoomed?'Fit':'Zoom'}</button>
          <button type="button" onClick={()=>setLabels(v=>!v)} className="ss-control" aria-pressed={labels}><Focus size={15}/> Labels</button>
        </div>
        <div className={`ss-viewer ${zoomed?'ss-viewer--zoom':''}`} ref={sceneRef} key={`${state.round}-${stage}-${showBefore}`}>
          <SnapshotSceneArt scene={scene} objects={displayed} selected={finding?selected:[]} changed={revealing?changed:[]} showLabels={labels} interactive={canSelect} onObject={toggleObject} onObjectKey={keyObject}/>
        </div>
        <div className="ss-photo-footer"><span><i/> {observing?'Remember the shapes, patterns and numbers.':finding?'Tap the objects you think changed.':`Two genuine changes · ${showBefore?'original':'altered'} frame`}</span><span>{zoomed?'Pan to explore':'ENLARGE FOR DETAIL'}</span></div>
        {revealing&&<div className="ss-changes">
          <div className="ss-kicker"><Images size={14}/> Side-by-side evidence</div>
          {changed.map(id=>{const old=before.find(o=>o.id===id),current=objects.find(o=>o.id===id);return old&&current?<div className="ss-change-row" key={id}><span>{current.label}</span><div><SnapshotPropThumb object={old}/><small>{variantsOf(old)}</small></div><ArrowLeftRight size={17}/><div><SnapshotPropThumb object={current}/><small>{variantsOf(current)}</small></div></div>:null;})}
        </div>}
      </div>
      <aside className="ss-notebook">
        {observing&&<>
          <div className="ss-side-heading"><span className="ss-number-stamp">01</span><div><span className="ss-kicker">Photo study</span><h3>Commit to memory</h3></div></div>
          <p>There are eight objects in this scene. Two will be different in the next picture.</p>
          <div className="ss-observation-note"><Eye size={24}/><div><strong>Look at the silhouettes.</strong><span>Colours alone aren't enough: count, shape and direction can change too.</span></div></div>
          <button type="button" className="ss-primary-button" disabled={!editable} onClick={()=>onAction({kind:'ready'})}><Check size={18}/> {locked?'Ready · waiting':'Ready for the switch'}</button>
          <p className="ss-tiny">No score for being first. Everyone observes together.</p>
        </>}
        {finding&&<>
          <div className="ss-side-heading"><span className="ss-number-stamp">02</span><div><span className="ss-kicker">Observation sheet</span><h3>{locked?'Findings locked':'Find both changes'}</h3></div></div>
          <div className="ss-selection-bar"><span role="status">{selectionNotice||`${selected.length} / ${changeCount} objects selected`}</span><div className="ss-pick-indicator">{Array.from({length:changeCount},(_,i)=><i key={i} className={i<selected.length?'ss-pick-filled':''}/>)}</div></div>
          <div className="ss-object-grid" ref={gridRef} role="group" aria-label="Objects in the photograph">{objects.map(object=><button type="button" className="ss-object-button" key={object.id} aria-pressed={selected.includes(object.id)} aria-label={`Select ${object.label}: ${variantsOf(object)}`} title={variantsOf(object)} disabled={!canSelect} onClick={()=>toggleObject(object.id)} onKeyDown={event=>keyObject(event,object.id,'grid')}><SnapshotPropThumb object={object}/><span>{object.label}</span>{selected.includes(object.id)&&<Check className="ss-object-check" size={15}/>}</button>)}</div>
          <button type="button" className="ss-primary-button" disabled={!canSelect||selected.length!==changeCount} onClick={submit}>{locked?<Check size={18}/>:<Focus size={18}/>} {locked?'Locked in':'Lock observations'}</button>
          {canSelect&&<button className="ss-clear-picks" type="button" disabled={selected.length===0} onClick={clearSelections}><X size={13}/> Clear selections</button>}
          <details className="ss-keyboard-help"><summary>Keyboard controls</summary><p>On the photograph: {formatArcadeKey(settings.keys.moveLeft)} / {formatArcadeKey(settings.keys.moveRight)} / {formatArcadeKey(settings.keys.moveUp)} / {formatArcadeKey(settings.keys.moveDown)} to navigate. {formatArcadeKey(settings.keys.interact)} or Space to select. {formatArcadeKey(settings.keys.confirm)} to lock; {formatArcadeKey(settings.keys.cancel)} clears selections.</p></details><div className="ss-pin-board"><span className="ss-kicker"><MapPin size={14}/> Community clues</span><p>{pins.length===0?'Share one suspicion before you lock.':`${pins.length} observation${pins.length===1?'':'s'} pinned by friends.`}</p>{pins.length>0&&<ul>{pins.map(pin=><li key={pin.player}><MapPin size={12}/><strong>{pin.player}</strong><span>{labelOf(objects,pin.object)}</span></li>)}</ul>}<button type="button" className="ss-control ss-pin-button" disabled={!canSelect||!pinChoice||!!data.own_pin} onClick={sendPin}><MapPin size={14}/>{data.own_pin?`Pinned ${labelOf(objects,data.own_pin)}`:pinChoice?`Pin ${labelOf(objects,pinChoice)}`:'Select an object to pin'}</button></div>
        </>}
        {revealing&&<>
          <div className="ss-side-heading"><span className="ss-number-stamp">03</span><div><span className="ss-kicker">Evidence reveal</span><h3>{state.phase==='done'?'Mystery complete':personalResult?.hits===changeCount?'Perfect observation!':'The changes revealed'}</h3></div></div>
          <p>Each genuine change earns 50 points. Notice both for 20 bonus points.</p>
          {personalResult&&<div className="ss-personal-result" aria-label="Your observations">
          {personalResult.choices?.length?<><strong>Your picks</strong><ul>{personalResult.choices.map(id=><li className={changed.includes(id)?'ss-result-correct':'ss-result-incorrect'} key={id}>{changed.includes(id)?<Check size={14}/>:<X size={14}/>}<span>{labelOf(objects,id)} · {changed.includes(id)?'changed':'unchanged'}</span></li>)}</ul></>:<p>You did not lock any observations before time ran out.</p>}
          {changed.some(id=>!personalResult.choices?.includes(id))&&<small>Missed: {changed.filter(id=>!personalResult.choices?.includes(id)).map(id=>labelOf(objects,id)).join(', ')}</small>}
        </div>}
          <ul className="ss-result-list">{results.map(result=><li key={result.player}><div><strong>{result.player}</strong><span>{result.choices?.length===0||result.choices==null?'No observations locked':`${result.hits}/${changeCount} correct${result.hits===changeCount?' · perfect!':''}`}</span></div><strong>+{result.points}</strong></li>)}</ul>
        </>}
        {objects.length!==8&&<p role="status">Waiting for the full photograph. Controls will unlock when it arrives.</p>}
        {!active&&<div className="ss-observation-note"><Eye size={20}/><span>You're watching this investigation.</span></div>}
        {!revealing&&<details className="ss-a11y-description" open={descriptionMode} onToggle={event=>setDescriptionMode(event.currentTarget.open)}><summary>Object descriptions</summary><p>Accessible equivalents to the visual clues in the current snapshot.</p><ul>{objects.map(object=><li key={object.id}><strong>{object.label}:</strong> {variantsOf(object)}</li>)}</ul></details>}
      </aside>
    </div>
    {state.phase==='playing'&&<div className="ss-status"><span className="ss-live-dot"/> {readyCount} of {allCount} investigators {observing?'ready':'locked'} · {locked?'Waiting for the room':'Take your time — a good memory wins.'}</div>}
  </section>;
}
