import { useEffect, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Gamepad2, Keyboard, RotateCcw, Smartphone } from "lucide-react";
import { ARCADE_ACTIONS, ARCADE_ACTION_LABELS, ArcadeAction, formatArcadeKey, useArcadeControls } from "@/hooks/useArcadeControls";
import "./arcade-controls.css";
export function ArcadeControlPanel(){
  const {settings,updateSettings,bindKey,resetSettings}=useArcadeControls();
  const [capture,setCapture]=useState<ArcadeAction|null>(null);
  const [message,setMessage]=useState("");
  useEffect(()=>{
    if(!capture)return;
    const handler=(e:KeyboardEvent)=>{
      e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
      if(e.repeat)return;
      if(e.code==="Escape"){setCapture(null);setMessage("Key change cancelled.");return;}
      if(e.metaKey||e.altKey||e.ctrlKey||!bindKey(capture,e.code)){setMessage("Use a single letter, number, arrow, Space or modifier key.");return;}
      setMessage(ARCADE_ACTION_LABELS[capture]+" set to "+formatArcadeKey(e.code)+".");setCapture(null);
    };
    window.addEventListener("keydown",handler,true);return()=>window.removeEventListener("keydown",handler,true);
  },[capture,bindKey]);
  return <div className="bw-controls-panel" data-arcade-controls-dialog><div className="bw-controls-column">
    <div className="bw-controls-heading"><div><Keyboard size={22}/><h3>PC controls</h3></div><button className="bw-secondary" type="button" onClick={()=>{resetSettings();setCapture(null);setMessage("Default controls restored.");}}><RotateCcw size={15}/> Reset</button></div>
    <p className="bw-controls-help">Select a key, then press your replacement. If it is in use, the bindings swap. Press Esc to cancel. WASD is the default; arrow keys also work when those bindings are unchanged. Mouse and native keyboard navigation remain available.</p>
    <div className="bw-controls-keygrid">{ARCADE_ACTIONS.map(action=><button className="bw-controls-key" key={action} type="button" aria-label={"Change "+ARCADE_ACTION_LABELS[action]+" key"} aria-pressed={capture===action} onClick={()=>{setCapture(action);setMessage("Press a key for "+ARCADE_ACTION_LABELS[action]+".");}}><span>{ARCADE_ACTION_LABELS[action]}</span><kbd>{capture===action?"Press key…":formatArcadeKey(settings.keys[action])}</kbd></button>)}</div>
    {capture&&<button type="button" className="bw-secondary" onClick={()=>{setCapture(null);setMessage("Key change cancelled.");}}>Cancel binding</button>}
    <p className="bw-controls-message" role="status">{message}</p>
    <div className="bw-controls-toggle"><div><Gamepad2 size={20}/><span><strong>Gamepad enabled</strong><small>For games supporting standard gamepad inputs.</small></span></div><button type="button" role="switch" aria-label="Gamepad enabled" aria-checked={settings.gamepadEnabled} className="bw-settings-switch" onClick={()=>updateSettings({gamepadEnabled:!settings.gamepadEnabled})}><span/></button></div>
    <div className="bw-controls-toggle"><div><span><strong>Reduced motion</strong><small>Limit camera effects and decorative movement, without changing gameplay.</small></span></div><button type="button" role="switch" aria-label="Reduced motion" aria-checked={settings.reducedMotion} className="bw-settings-switch" onClick={()=>updateSettings({reducedMotion:!settings.reducedMotion})}><span/></button></div>
    </div><div className="bw-controls-column"><div className="bw-controls-heading"><div><Smartphone size={22}/><h3>Mobile controls</h3></div></div>
    <p className="bw-controls-help">Put movement on your preferred side and adjust the size, spacing, and opacity of on-screen arcade controls.</p>
    <div className="bw-orientation-preference"><strong>Fullscreen orientation</strong><p className="bw-controls-help">Landscape is the default. Switch to portrait or let the device rotate freely. Browsers that cannot lock orientation still let you rotate manually.</p><div className="bw-controls-layout" role="group" aria-label="Fullscreen orientation">{(["landscape","portrait","auto"] as const).map(o=><button type="button" aria-pressed={settings.fullscreenOrientation===o} key={o} onClick={()=>updateSettings({fullscreenOrientation:o})}>{o==="auto"?"Auto":o==="landscape"?"Landscape":"Portrait"}</button>)}</div></div>
    <div className="bw-controls-layout" role="group" aria-label="Movement control side"><button type="button" aria-pressed={settings.touchLayout==="left"} onClick={()=>updateSettings({touchLayout:"left"})}>Left-handed movement</button><button type="button" aria-pressed={settings.touchLayout==="right"} onClick={()=>updateSettings({touchLayout:"right"})}>Right-handed movement</button></div>
    <div className="bw-controls-sliders">
      {([{id:"touchScale",label:"Button size",min:.8,max:1.3,step:.05,value:settings.touchScale,display:Math.round(settings.touchScale*100)+"%"},{id:"touchOpacity",label:"Opacity",min:.5,max:1,step:.05,value:settings.touchOpacity,display:Math.round(settings.touchOpacity*100)+"%"},{id:"touchSpacing",label:"Spacing",min:0,max:24,step:2,value:settings.touchSpacing,display:settings.touchSpacing+" px"}] as const).map(s=><label key={s.id} htmlFor={"arc-"+s.id}><span>{s.label}<strong>{s.display}</strong></span><input id={"arc-"+s.id} type="range" min={s.min} max={s.max} step={s.step} value={s.value} onChange={e=>updateSettings({[s.id]:Number(e.target.value)})}/></label>)}
    </div>
    <div className={"bw-controls-preview "+(settings.touchLayout==="right"?"is-reversed":"")} aria-label="Touch layout preview" style={{"--control-size":settings.touchScale,"--control-gap":settings.touchSpacing+"px","--control-opacity":settings.touchOpacity} as React.CSSProperties}>
      <div className="bw-controls-pad"><span/><i><ArrowUp/></i><span/><i><ArrowLeft/></i><i><ArrowDown/></i><i><ArrowRight/></i></div><div className="bw-controls-preview-world"><span>PLAY FIELD</span><div/></div><div className="bw-controls-actions"><i>Dash</i><i>Jump</i></div>
    </div>
    <p className="bw-controls-help">Preferences are saved on this device. Individual games may use only a subset of these controls.</p></div>
  </div>
}
