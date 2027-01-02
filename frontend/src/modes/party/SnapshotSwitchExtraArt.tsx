import type { ReactNode } from 'react';

const INK='#213f46', IVORY='#f4e7c8', GOLD='#e9b466', CORAL='#d97d59', MINT='#8cbe9e', BLUE='#71a1b8', PURPLE='#b293c0';
const TONES=[CORAL,MINT,BLUE];

export const EXTRA_SNAPSHOT_VARIANTS: Record<string,[string,string,string]> = {
  scroll:['Rolled scroll with ribbon','Unrolled parchment scroll','Two rolled scrolls'],
  inkwell:['Square inkwell','Round inkwell','Two ink bottles'],
  quill:['Straight feather','Curved feather','Two crossed feathers'],
  bookend:['Owl bookend','Triangular bookend','Arch-shaped bookend'],
  magnifier:['Round magnifying glass','Square magnifying glass','Two magnifying glasses'],
  bookmark:['Ribbon bookmark with tassel','Notched bookmark','Star-shaped page clip'],
  bread:['Long baguette','Round loaf','Three bread slices'],
  cake:['Cupcake','Two-tier cake','Slice of layer cake'],
  rollingpin:['Smooth rolling pin','Ridged rolling pin','Two little rolling pins'],
  cookiejar:['Closed cookie jar','Open cookie jar with lid beside it','Three stacked cookies'],
  whisk:['Balloon whisk','Flat whisk','Two little whisks'],
  cup:['Straight-sided mug','Wide teacup on a saucer','Two cups'],
  guitar:['Acoustic guitar','Electric guitar','Short ukulele'],
  trumpet:['Straight bugle','Curved trumpet with three valves','Double-bell horn'],
  drum:['Low snare drum','Tall drum','Two small drums'],
  metronome:['Triangular metronome','Rectangular metronome','Round metronome with pendulum'],
  maracas:['One shaker','Two crossed shakers','Three egg shakers'],
  record:['Single vinyl record','Record partially in sleeve','Two overlapping records'],
  backpack:['Square backpack','Rounded backpack','Hiking backpack with bedroll'],
  tent:['A-frame tent','Dome tent','Tunnel tent'],
  campmug:['Single enamel mug','Tall insulated mug','Two camping mugs'],
  binoculars:['Long binoculars','Single monocular','Compact folding binoculars'],
  flashlight:['Upright flashlight','Horizontal flashlight','Headlamp with strap'],
  sleepingbag:['Rolled sleeping bag','Unrolled tapered sleeping bag','Two rolled sleeping bags'],
};

function ScrollRoll({x=0,y=0,scale=1,angle=0}: {x?:number;y?:number;scale?:number;angle?:number}) {
 return <g transform={`translate(${x} ${y}) scale(${scale}) rotate(${angle} 0 -52)`}><rect x="-39" y="-112" width="78" height="112" rx="15" fill="#e8cf9e"/><ellipse cx="0" cy="-107" rx="39" ry="13" fill="#f4e3bb"/><path d="M-21-107q20-14 35 0t-14 2" fill="none" stroke="#aa8960" strokeWidth="2.8"/><path d="M-39-54h78v20h-78Z" fill={CORAL}/><path d="M0-44l-20 35 23-12 14 13Z" fill="#b65948"/><path d="M-33-88v21m66-20v22" stroke="#bc9f71" opacity=".65"/></g>;
}
function Feather({x=0,y=0,angle=0,curved=false,color=IVORY,scale=1}: {x?:number;y?:number;angle?:number;curved?:boolean;color?:string;scale?:number}) {
 return <g transform={`translate(${x} ${y}) scale(${scale}) rotate(${angle} 0 -64)`}><path d={curved?'M0 0Q-36-38 17-136 65-126 46-79 35-40 0 0Z':'M0 0Q-55-80 0-150 56-80 0 0Z'} fill={color}/><path d={curved?'M0 0Q17-66 30-130M11-25l-26-34m35 6 33-24m-28-1-18-28':'M0 0v-141M0-30l-27-42m27 18 28-42M0-80l-23-29m23 4 21-28'} stroke="#876f55" strokeWidth="3" fill="none"/></g>;
}
function Cookie({x=0,y=0,scale=1}: {x?:number;y?:number;scale?:number}) {
 return <g transform={`translate(${x} ${y}) scale(${scale})`}><ellipse rx="48" ry="18" cy="-13" fill="#c4925e"/><ellipse rx="48" ry="12" cy="-24" fill="#e9ba7e"/>{[-26,-8,13,30].map((n,i)=><circle key={i} cx={n} cy={-24+(i%2)*5-2} r="4" fill="#785743" stroke="none"/>)}</g>;
}
function Drum({x=0,y=0,w=110,h=80,fill=CORAL}: {x?:number;y?:number;w?:number;h?:number;fill?:string}) {
 return <g transform={`translate(${x} ${y})`}><path d={`M${-w/2} -${h}h${w}V-9Q0 12 ${-w/2} -9Z`} fill={fill}/><ellipse cy={-h} rx={w/2} ry="16" fill="#f0dbad"/><path d={`M${-w/2} -${h-7}L${-w/4} -7 0 -${h-7} ${w/4} -7 ${w/2} -${h-7}`} stroke="#ead2a2" strokeWidth="3" fill="none"/><path d={`M${-w/2} -15q${w/2} 17 ${w} 0`} fill="none" stroke="#88745c" strokeWidth="5"/></g>;
}
function Shaker({x=0,y=0,angle=0,scale=1,color=CORAL}: {x?:number;y?:number;angle?:number;scale?:number;color?:string}) {
 return <g transform={`translate(${x} ${y}) scale(${scale}) rotate(${angle} 0 -55)`}><rect x="-8" y="-61" width="16" height="61" rx="8" fill="#ad8c64"/><ellipse cy="-100" rx="28" ry="36" fill={color}/><path d="M-27-106h54m-50 18h46" stroke="#efcf91" strokeWidth="5" fill="none"/><circle cx="3" cy="-119" r="6" fill="#f7e4be" stroke="none" opacity=".55"/></g>;
}
function SleepingRoll({x=0,y=0,scale=1}: {x?:number;y?:number;scale?:number}) {
 return <g transform={`translate(${x} ${y}) scale(${scale})`}><rect x="-64" y="-78" width="128" height="78" rx="34" fill="#8cbe9e"/><ellipse cx="51" cy="-39" rx="24" ry="39" fill="#d9e4ca"/><path d="M51-65q25 10 8 30-18 23-17-11 0-14 15-10" stroke="#668978" strokeWidth="3.5" fill="none"/><path d="M-38-77v75m50-75V-2" stroke="#765d4b" strokeWidth="8"/><rect x="-44" y="-44" width="14" height="17" rx="3" fill={GOLD}/></g>;
}

/** Additional original vector props. Each variant has visibly different
 * geometry/count/orientation, and the same stable footprint and object ID.
 * The caller's pigment function supplies the existing scene gradient palette. */
export function ExtraSnapshotProp({id,v,pigment}: {id:string;v:number;pigment:(hex:string)=>string}) {
 const color=pigment(TONES[v]??CORAL);
 let art:ReactNode;
 switch(id){
 case 'scroll':art=v===0?<ScrollRoll/>:v===1?<g><path d="M-70-115q17-20 39-2H65q20 0 15 23L65-14H-73q-12-11 0-26Z" fill="#efdbad"/><ellipse cx="-68" cy="-30" rx="14" ry="21" fill="#c7a77b"/><ellipse cx="70" cy="-105" rx="13" ry="13" fill="#d3b486"/><path d="M-43-93h87m-87 14h63m-63 15h89m-89 14h48" stroke="#977958" strokeWidth="3" fill="none"/></g>:<><ScrollRoll x={-40} scale={.78} angle={-13}/><ScrollRoll x={35} scale={.78} angle={10}/></>;break;
 case 'inkwell':art=<g>{v===0?<><rect x="-57" y="-89" width="114" height="89" rx="11" fill={color}/><rect x="-35" y="-116" width="70" height="29" rx="7" fill={GOLD}/><rect x="-37" y="-66" width="74" height="43" rx="5" fill={IVORY}/></>:v===1?<><path d="M-20-111h40v31Q72-67 65-26 58 2 0 2T-65-26q-7-41 45-54Z" fill={color}/><ellipse cy="-109" rx="28" ry="10" fill={GOLD}/><ellipse cy="-38" rx="34" ry="19" fill={IVORY}/></>:<>{[-34,34].map((x,i)=><g key={i} transform={`translate(${x} 0)`}><rect x="-28" y={-88-i*20} width="56" height={88+i*20} rx="12" fill={pigment(TONES[i])}/><rect x="-18" y={-108-i*20} width="36" height="20" rx="4" fill={GOLD}/><path d="M-15-50h30v24h-30Z" fill={IVORY}/></g>)}</>}<path d="M-12-45h24m-18 11h12" stroke="#a58863" strokeWidth="2.5" fill="none"/></g>;break;
 case 'quill':art=v===0?<Feather angle={-17}/>:v===1?<Feather curved angle={9} color={pigment(GOLD)}/>:<><Feather x={-15} angle={-25} scale={.78} color={BLUE}/><Feather x={15} angle={25} scale={.78} color={IVORY}/></>;break;
 case 'bookend':art=<g><rect x="-78" y="-13" width="156" height="14" rx="5" fill="#bc9269"/>{v===0?<><path d="M-49-13v-95l19-26 30 18 30-18 19 26v95Z" fill={color}/><circle cx="-21" cy="-84" r="22" fill={IVORY}/><circle cx="21" cy="-84" r="22" fill={IVORY}/><circle cx="-19" cy="-82" r="8" fill={INK}/><circle cx="19" cy="-82" r="8" fill={INK}/><path d="M-8-69h16L0-53Z" fill={GOLD}/></>:v===1?<path d="M-67-13V-134L65-13Z M-43-26h63l-63-64Z" fill={color} fillRule="evenodd"/>:<path d="M-65-13v-59q0-64 65-64t65 64v59H35v-57q0-35-35-35t-35 35v57Z" fill={color}/>}</g>;break;
 case 'magnifier':art=<g transform={v===1?'rotate(24 0 -50)':'rotate(-20 0 -55)'}>{v===2?<>{[-35,35].map((x,i)=><g key={i} transform={`translate(${x} ${i?-16:0}) scale(.67)`}><circle cy="-91" r="49" fill={GOLD}/><circle cy="-91" r="39" fill="#a9c9c0"/><path d="M0-43v43" stroke="#8e674c" strokeWidth="15"/><path d="M-25-104q11-15 24-17" stroke="#f8efd1" strokeWidth="4" fill="none"/></g>)}</>:<>{v===0?<circle cy="-94" r="55" fill={GOLD}/>:<rect x="-52" y="-146" width="104" height="104" rx="10" fill={GOLD}/>}<path d="M0-40v43" stroke="#986742" strokeWidth="19" fill="none"/>{v===0?<circle cy="-94" r="43" fill="#a7c8c2"/>:<rect x="-40" y="-134" width="80" height="80" rx="4" fill="#a7c8c2"/>}<path d="M-27-106q11-19 30-21" stroke="#f4e6c2" strokeWidth="5" opacity=".8" fill="none"/></>}</g>;break;
 case 'bookmark':art=<g>{v===0?<><path d="M-26-149h52V-29L0-12-26-29Z" fill={color}/><circle cy="-136" r="6" fill={IVORY}/><path d="M0-136q-57 22-48 90" fill="none" stroke="#a87845" strokeWidth="5"/><path d="M-60-50h24l-5 49h-14Z" fill={GOLD}/></>:v===1?<><path d="M-33-139h66V0L0-28-33 0Z" fill={color}/><path d="M-22-121H22M-22-91H22M-22-61H22" fill="none" stroke={IVORY} strokeWidth="5"/></>:<><path d="M0-126 15-87 58-87 24-61 37-20 0-43-37-20-24-61-58-87-15-87Z" fill={GOLD}/><path d="M0-21q-25 12-27 24m27-24q25 12 27 24" stroke="#b99059" strokeWidth="8" fill="none"/></>}</g>;break;
 case 'bread':art=v===0?<g transform="rotate(-20 0 -44)"><rect x="-89" y="-87" width="178" height="72" rx="36" fill="#d7a15e"/>{[-46,0,46].map(x=><path key={x} d={`M${x-12}-79l17 35`} stroke="#f4d9a1" strokeWidth="7" fill="none"/>)}</g>:v===1?<g><path d="M-73-18q-15-97 73-113t73 113Z" fill="#c58f53"/><ellipse cy="-27" rx="76" ry="21" fill="#dfad68"/><path d="M-38-100q7 20 20 27m17-42q3 23 16 33m18-32q-1 22 11 33" stroke="#f4d9a1" strokeWidth="5" fill="none"/></g>:<g>{[-35,0,35].map((x,i)=><g key={i} transform={`translate(${x} ${-i*9})`}><path d="M-34 0v-76q-24-52 34-52t34 52V0Z" fill="#c88d52"/><path d="M-25-10v-70q-17-36 25-36t25 36v70Z" fill="#f3d49c"/><circle cx="-8" cy="-75" r="4" fill="#d5ad6f" stroke="none"/><circle cx="7" cy="-35" r="7" fill="#d5ad6f" stroke="none"/></g>)}</g>;break;
 case 'cake':art=v===0?<g><path d="M-47-62h94L33 0h-66Z" fill="#b37a51"/><path d="M-58-62q-7-23 15-35-12-29 17-35 19-28 48-6 35 4 28 31 22 14 8 45Z" fill={color}/><circle cx="7" cy="-137" r="13" fill="#c45b56"/><path d="M-28-55l8 46m20-46v47m25-47-5 46" stroke="#f1c88e" fill="none"/></g>:v===1?<g><rect x="-72" y="-71" width="144" height="71" rx="12" fill="#d3a36b"/><ellipse cy="-71" rx="72" ry="12" fill={IVORY}/><rect x="-50" y="-131" width="100" height="60" rx="8" fill={color}/><ellipse cy="-131" rx="50" ry="12" fill={IVORY}/><path d="M-70-39h140m-100-62h60" stroke="#f0d8ac" strokeWidth="8"/><path d="M0-145v-18" stroke={GOLD} strokeWidth="7"/></g>:<g><path d="M-72-96 36-137 75-90 33-6-72-18Z" fill="#b77d58"/><path d="M-72-96 36-137 75-90 33-67Z" fill={color}/><path d="M-72-68 33-40 63-65M-72-42 33-16 47-38" stroke={IVORY} strokeWidth="9" fill="none"/><circle cx="33" cy="-121" r="11" fill={CORAL}/></g>;break;
 case 'rollingpin':art=<g>{(v===2?[-38,38]:[0]).map((n,i)=><g key={i} transform={`translate(0 ${v===2?n-52:-54}) rotate(${v===2?(i?12:-12):-22}) scale(${v===2?.67:1})`}><rect x="-89" y="-7" width="178" height="14" rx="7" fill="#b18155"/><rect x="-61" y="-27" width="122" height="54" rx={v===1?5:24} fill="#d7aa73"/>{v===1?[-44,-22,0,22,44].map(x=><path key={x} d={`M${x}-24v48`} stroke="#9a714d" strokeWidth="4"/>):<path d="M-43-15h77" stroke="#f4dcaa" strokeWidth="4" fill="none"/>}</g>)}</g>;break;
 case 'cookiejar':art=v===2?<>{[0,1,2].map(i=><Cookie key={i} y={-i*27}/>)}</>:<g><path d="M-44-105h88q24 11 24 42V-8Q0 12-68-8v-55q0-31 24-42Z" fill="#cba77c"/><rect x="-41" y="-58" width="82" height="43" rx="8" fill={IVORY}/><Cookie y={-16} scale={.46}/>{v===0?<><ellipse cy="-106" rx="53" ry="13" fill={color}/><circle cy="-124" r="12" fill={color}/></>:<><ellipse cy="-102" rx="45" ry="12" fill="#8d6850"/><Cookie x={-17} y={-96} scale={.43}/><ellipse cx="76" cy="-13" rx="17" ry="40" fill={color} transform="rotate(27 76 -13)"/></>}</g>;break;
 case 'whisk':art=<g>{(v===2?[-35,35]:[0]).map((x,i)=><g key={i} transform={`translate(${x} 0) rotate(${v===2?(i?15:-15):8}) scale(${v===2?.75:1})`}><rect x="-10" y="-67" width="20" height="67" rx="9" fill={color}/>{v===1?<><path d="M0-67L-44-134h88L0-67ZM0-70l-20-64m20 64 20-64" fill="none" stroke="#a8b9a8" strokeWidth="5"/></>:<>{[-31,-15,15,31].map(k=><path key={k} d={`M0-66Q${k*1.7} -110 ${k}-131 0-170 0-66Z`} fill="none" stroke="#a8b9a8" strokeWidth="4"/>)}</>}</g>)}</g>;break;
 case 'cup':case 'campmug':{
  const camp=id==='campmug',count=v===2?2:1;
  art=<g>{Array.from({length:count},(_,i)=><g key={i} transform={`translate(${count===2?(i-.5)*79:0} 0) scale(${count===2?.68:1})`}><path d={v===1&&!camp?'M-65-74H65Q59 0 0 0T-65-74Z':v===1&&camp?'M-39-124h78L30 1h-60Z':'M-49-98h98V-8Q0 10-49-8Z'} fill={color}/><path d={v===1&&camp?'M38-93q40-14 40 22T34-39':'M48-78q54-6 43 28-6 21-43 13'} fill="none" stroke={color} strokeWidth="11"/><ellipse cy={v===1?(camp?-124:-74):-98} rx={v===1?(camp?39:65):49} ry="9" fill={IVORY}/>{v===1&&!camp?<ellipse cy="2" rx="77" ry="9" fill={GOLD}/>:<path d="M-29-41h58" stroke={IVORY} strokeWidth="7" fill="none"/>}</g>)}</g>;break;
 }
 case 'guitar':art=<g transform={`translate(0 -4) rotate(${v===1?-15:12} 0 -75) scale(${v===2?.78:1})`}><path d="M-8-148h16v111H-8Z" fill="#b28b66"/><rect x="-13" y="-164" width="26" height="26" rx="3" fill="#dbb67d"/>{v===1?<path d="M-18-56Q-64-77-63-40L-55-1H45L60-40 31-32 12-55Z" fill={color}/>:v===2?<ellipse cy="-34" rx="53" ry="42" fill={color}/>:<path d="M-18-62q-43-18-42 14 0 16-7 26-9 29 35 28h64q44 1 35-28-7-10-7-26 1-32-42-14Z" fill={color}/>}<circle cy="-32" r="15" fill="#715846"/><path d="M-6-157V-5m6-152V-5m6-152V-5" stroke="#f5e5ac" strokeWidth="1.8" fill="none"/><path d="M-18-7h36" stroke="#705743" strokeWidth="6"/></g>;break;
 case 'trumpet':art=<g>{v===0?<path d="M-93-65h135l45-37v74L42-59H-93Z" fill={GOLD}/>:v===1?<><path d="M-91-76H41l45-35v74L41-69H-66v33q0 23 25 23h31q25 0 25-23v-30" stroke="#d7a85f" strokeWidth="13" fill="none"/><path d="M40-73l47-38v76Z" fill={GOLD}/>{[-40,-15,10].map(x=><path key={x} d={`M${x}-88v34m-8-31h16`} stroke="#e9c995" strokeWidth="6" fill="none"/>)}</>:<><path d="M-80-53h65Q5-53 8-85t24-28h19l34-21v50L51-108H31Q14-95 11-61 4-48-15-48H-80Z" fill={GOLD}/><path d="M-10-53h32l26 15h13l32-19v52L61-31H46L22-46H-10Z" fill="#d4a35e"/></>}<ellipse cx="-91" cy={v===1?-74:v===2?-51:-62} rx="8" ry="15" fill="#e4c88f"/><path d="M-42-2h84" stroke="#8a7355" strokeWidth="4" fill="none"/></g>;break;
 case 'drum':art=v===0?<Drum h={58} fill={color}/>:v===1?<Drum w={90} h={128} fill={color}/>:<><Drum x={-44} w={79} h={63} fill={CORAL}/><Drum x={44} w={76} h={92} fill={BLUE}/></>;break;
 case 'metronome':art=<g>{v===0?<path d="M-61 0-28-140h56L61 0Z" fill={color}/>:v===1?<rect x="-53" y="-139" width="106" height="139" rx="10" fill={color}/>:<><circle cy="-64" r="64" fill={GOLD}/><path d="M-46-14h92V0h-92Z" fill={color}/></>}<path d="M-11-120h22v70h-22Z" fill={IVORY}/>{[0,1,2,3].map(i=><path key={i} d={`M-9 ${-111+i*16}h18`} stroke="#927558" strokeWidth="2"/>)}<path d={`M0-21L${[-26,26,-30][v]} -115`} stroke="#765b4c" strokeWidth="5"/><circle cy="-21" r="10" fill={GOLD}/><rect x={[-22,15,-25][v]} y="-75" width="20" height="15" rx="3" fill={GOLD}/></g>;break;
 case 'maracas':art=v===0?<Shaker angle={-20}/>:v===1?<><Shaker x={-27} angle={-28} scale={.8}/><Shaker x={25} angle={27} scale={.8} color={MINT}/></>:<g>{[-56,0,56].map((x,i)=><g key={i}><ellipse cx={x} cy="-38" rx="25" ry="37" fill={pigment(TONES[i])}/><path d={`M${x-23}-38h46`} stroke={IVORY} strokeWidth="7"/></g>)}</g>;break;
 case 'record':art=<g>{v===1&&<rect x="-82" y="-136" width="121" height="132" rx="6" fill={CORAL}/>}{(v===2?[-23,23]:[v===1?34:0]).map((x,i)=><g key={i} transform={`translate(${x} ${v===2&&i?-11:0}) scale(${v===2?.78:v===1?.82:1})`}><circle cy="-65" r="65" fill="#32454b"/>{[56,46,37].map(r=><circle key={r} cy="-65" r={r} stroke="#61767b" strokeWidth="2" fill="none"/>)}<circle cy="-65" r="23" fill={v===2&&i?GOLD:MINT}/><circle cy="-65" r="7" fill="#f4d8a6"/><path d="M-42-101q21-12 33-9" stroke="#9ea9a1" fill="none" strokeWidth="3"/></g>)}</g>;break;
 case 'backpack':art=<g><path d="M-27-134v-12q27-19 54 0v12" fill="none" stroke="#94764e" strokeWidth="7"/>{v===0?<rect x="-65" y="-132" width="130" height="132" rx="9" fill={color}/>:<path d="M-62-10v-83q0-46 62-46t62 46v83Q0 11-62-10Z" fill={color}/>}<path d="M-52-127h104v45H-52Z" fill={v===1?GOLD:IVORY}/><rect x="-43" y="-65" width="86" height="56" rx="8" fill="#b88960"/><path d="M-38-49h76" stroke="#f2cd95" strokeWidth="5"/><rect x="-10" y="-88" width="20" height="23" rx="3" fill={GOLD}/>{v===2&&<g transform="translate(0 -140) scale(.62)"><SleepingRoll/></g>}</g>;break;
 case 'tent':art=<g>{v===0?<><path d="M-82 0 0-147 82 0Z" fill={color}/><path d="M-36 0 0-97 36 0Z" fill="#4b6a64"/></>:v===1?<><path d="M-86 0q0-130 86-130T86 0Z" fill={color}/><path d="M-42 0q0-78 42-78T42 0Z" fill="#4b6a64"/><path d="M0-130v22" stroke={GOLD} strokeWidth="4"/></>:<><path d="M-88 0v-44q0-70 49-70H35q53 0 53 70V0Z" fill={color}/><path d="M-80 0v-43q0-54 42-54t42 54V0Z" fill="#4b6a64"/><path d="M38-113v113" stroke={GOLD} strokeWidth="4" fill="none"/></>}<path d="M-96 0H96M-80-8l-14-12m174 12 14-12" stroke="#75634e" strokeWidth="4" fill="none"/></g>;break;
 case 'binoculars':art=<g>{v===1?<g transform="rotate(-34 0 -59)"><rect x="-28" y="-145" width="56" height="145" rx="12" fill={color}/><rect x="-34" y="-139" width="68" height="28" rx="7" fill="#56736f"/><rect x="-30" y="-18" width="60" height="18" rx="5" fill="#d5ba8c"/><path d="M-19-60h38" stroke={GOLD} strokeWidth="7"/></g>:<g>{[-43,43].map((x,i)=><g key={i} transform={`translate(${x} 0)`}><path d={v===0?'M-26-135h52l15 111h-82Z':'M-31-91h62l9 66h-80Z'} fill={color}/><ellipse cy="-24" rx="38" ry="22" fill="#344f58"/><ellipse cy="-24" rx="27" ry="14" fill="#87a9b0"/><ellipse cx="-7" cy="-29" rx="7" ry="4" fill={IVORY} stroke="none"/><path d={v===0?'M-25-117h50':'M-31-77h62'} stroke={GOLD} strokeWidth="6"/></g>)}<rect x="-22" y={v===0?-103:-67} width="44" height="41" rx="12" fill="#617b72"/><circle cy={v===0?-111:-73} r="16" fill={GOLD}/></g>}</g>;break;
 case 'flashlight':art=v===2?<g><ellipse cy="-60" rx="78" ry="36" fill="none" stroke="#967e62" strokeWidth="17"/><rect x="-36" y="-90" width="72" height="61" rx="13" fill={color}/><circle cy="-60" r="25" fill={GOLD}/><circle cy="-60" r="14" fill={IVORY}/></g>:<g transform={v===1?'translate(0 -25) rotate(90 0 -45)':''}><rect x="-29" y="-94" width="58" height="94" rx="14" fill={color}/><path d="M-42-145H42L30-94h-60Z" fill="#62786d"/><ellipse cy="-145" rx="42" ry="11" fill="#e9d5a3"/><rect x="-11" y="-74" width="22" height="25" rx="6" fill={GOLD}/><path d="M-20-12h40m-40-10h40" stroke="#dec28d" strokeWidth="4"/></g>;break;
 case 'sleepingbag':art=v===0?<SleepingRoll/>:v===1?<g transform="rotate(15 0 -66)"><path d="M-48-132q48-31 96 0L30 0h-60Z" fill={color}/><ellipse cy="-128" rx="44" ry="19" fill="#c1c99e"/><path d="M0-107v99m-36-81h72m-64 35h56m-48 35h40" stroke="#e4d6ad" strokeWidth="3" fill="none"/></g>:<><SleepingRoll x={-42} scale={.64}/><SleepingRoll x={42} scale={.64}/></>;break;
 default:return null;
 }
 return <g>{art}</g>;
}

export type ExtraSceneName='library'|'bakery'|'musicroom'|'campground';
export const EXTRA_SCENE_PALETTES:Record<ExtraSceneName,[string,string]> = {
 library:['#644d50','#a58a73'],
 bakery:['#8c665e','#e4bc8b'],
 musicroom:['#434a65','#82969b'],
 campground:['#456961','#91ad89'],
};

function DisplayShelves({wood,panel,inner,drawer}: {wood:string;panel:string;inner:string;drawer:string}) {
 return <g>
   <rect x="69" y="348" width="1142" height="241" rx="8" fill={panel} stroke={INK} strokeWidth="5"/>
   <rect x="87" y="366" width="1106" height="205" rx="5" fill={inner} stroke="#526458" strokeWidth="2.5"/>
   {[88,365,642,919].map((x,i)=><rect key={i} x={x+11} y="381" width="252" height="174" rx="8" stroke="#e8d5ad" strokeWidth="2" strokeOpacity=".23" fill="none"/>)}
   {[305,595].map(y=><g key={y}><path d={`M43 ${y}h1194l-10 23H53Z`} fill={wood} stroke={INK} strokeWidth="3.5"/><path d={`M69 ${y+7}h1142`} stroke="#f3dfad" strokeWidth="2" opacity=".48"/><path d={`M94 ${y+23}v24l13-24m1059 0v24l-13-24`} fill="#8d7558" stroke={INK} strokeWidth="2"/></g>)}
   <rect x="91" y="625" width="1098" height="84" rx="6" fill={panel} stroke={INK} strokeWidth="4"/>
   {Array.from({length:4},(_,i)=><g key={i}><rect x={103+i*272} y="638" width="253" height="56" rx="7" fill={drawer} stroke="#48594f" strokeWidth="2"/><path d={`M${207+i*272} 650h44`} stroke="#ead4a0" strokeWidth="5" strokeLinecap="round"/></g>)}
 </g>;
}

/** Static, authored scene architecture deliberately never changes between the
 * two snapshots. The eight foreground props can be permuted into either shelf
 * without occluding one another; background decoration is not a clickable clue. */
export function ExtraSnapshotBackdrop({scene}: {scene:ExtraSceneName}) {
 let wall:ReactNode;
 switch(scene){
 case 'library':wall=<g>
   <path d="M0 0h1280v305H0Z" fill="#5f4b4c" opacity=".32"/>
   <path d="M350 252V106Q640-117 930 106v146Z" fill="#d0b682" stroke="#473d3b" strokeWidth="8"/>
   <path d="M366 238V112Q640-90 914 112v126Z" fill="#386170" stroke="#b5a076" strokeWidth="5"/>
   <path d="M640 15v222m-274-86h548M498 47v190m284-190v190" stroke="#d9be89" strokeWidth="4.5" opacity=".8"/>
   <path d="M375 216q95-85 178-20 90-106 163-2 86-72 187 16v28H375Z" fill="#9ca68a" opacity=".75"/>
   {[52,1050].map(x=><g key={x}><rect x={x} y="33" width="178" height="224" rx="9" fill="#6a4f40" stroke="#463e39" strokeWidth="5"/><rect x={x+13} y="47" width="152" height="184" fill="#393f40" stroke="#b69d73" strokeWidth="3"/>{Array.from({length:7},(_,i)=><rect key={i} x={x+18+i*21} y={121-i%3*16} width="15" height={105+i%3*16} rx="2" fill={['#a47b65','#91a18a','#677b86','#b4a075'][i%4]}/>)}</g>)}
   <path d="M285 18v278m710-278v278" stroke="#a18b6e" strokeWidth="6" opacity=".7"/>
   <DisplayShelves wood="#ba986f" panel="#7c6251" inner="#a18b71" drawer="#9d7a5c"/>
 </g>;break;
 case 'bakery':wall=<g>
   <rect x="43" y="40" width="1194" height="265" rx="13" fill="#ead9af" stroke="#9b785e" strokeWidth="5"/>
   {Array.from({length:11},(_,i)=><path key={i} d={`M${62+i*114} 41v264`} stroke="#bb9a77" strokeWidth="2.5" opacity=".75"/>)}
   {[92,145,198,251].map(y=><path key={y} d={`M45 ${y}h1190`} stroke="#c1a181" strokeWidth="2.5" opacity=".65"/>)}
   <path d="M423 295V132q0-91 108-91h218q108 0 108 91v163Z" fill="#ae825d" stroke="#7b5d48" strokeWidth="7"/>
   <path d="M450 295V140q0-70 85-70h211q85 0 85 70v155Z" fill="#665c50" stroke="#d5b17d" strokeWidth="6"/>
   <path d="M467 280V142q0-52 71-52h204q72 0 72 52v138Z" fill="#74888a"/>
   <path d="M480 223h322M485 247h313" stroke="#e1ba80" strokeWidth="5" opacity=".75"/>
   <g fill="#b69671" stroke="#997558" strokeWidth="2">{[185,1085].map(x=><g key={x} transform={`translate(${x} 157)`}><circle r="57" fill="#d8b985"/><path d="M0 37V-40M0-9q-51-16-33-42 32 3 33 42m0-3q44-13 35-38-34 0-35 38m0 20q-42-4-44-29 37-3 44 29m0 0q42-8 44-29-37-3-44 29" fill="#a2805d"/></g>)}</g>
   <DisplayShelves wood="#d4ac77" panel="#956e58" inner="#c6a483" drawer="#c6996d"/>
 </g>;break;
 case 'musicroom':wall=<g>
   {Array.from({length:11},(_,i)=><g key={i}><rect x={59+i*106} y="31" width="95" height="239" rx="8" fill={i%2?'#6b7c83':'#526672'} opacity=".9"/>{Array.from({length:6},(_,j)=><path key={j} d={`M${70+i*106+j*14} 47v205`} stroke="#a4acaa" strokeWidth="2" opacity=".24"/>)}</g>)}
   <path d="M0 0h215Q188 177 97 296H0ZM1280 0h-215q27 177 118 296h97Z" fill="#654d68" stroke="#464559" strokeWidth="3"/>
   <path d="M61 0Q54 196 20 285M137 0Q117 174 64 285m1155-285q7 196 41 285m-117-285q20 174 73 285" stroke="#ad879e" strokeWidth="5" opacity=".36" fill="none"/>
   <g stroke="#e3c391" strokeWidth="4" opacity=".75" fill="none"><path d="M351 90q290-52 580 0M351 106q290-52 580 0M351 122q290-52 580 0M351 138q290-52 580 0"/>{[420,594,804].map((x,i)=><g key={i} transform={`translate(${x} ${111-i%2*20})`}><ellipse rx="12" ry="8" fill="#e3c391"/><path d="M11 0v-53l17 10v35" fill="none"/></g>)}</g>
   <DisplayShelves wood="#b29581" panel="#5b6571" inner="#849399" drawer="#797f82"/>
 </g>;break;
 default:wall=<g>
   <path d="M27 0h1226v305H27Z" fill="#b7ccb1" opacity=".42"/>
   <path d="M44 253 230 62 405 204 630 21 870 208 1044 73 1236 251v54H44Z" fill="#729285"/>
   <path d="M320 202 630 21 870 208 630 79 502 164Z" fill="#d3dec4" opacity=".9"/>
   <path d="M43 284q230-78 384-46t382-11 426 28v51H43Z" fill="#638978"/>
   {[80,156,1077,1152].map((x,i)=><g key={i} transform={`translate(${x} 250) scale(${i%2?.85:1})`}><rect x="-8" y="-71" width="16" height="82" fill="#755f4c"/><path d="M0-191 43-106H24L62-50H-62l38-56h-19Z" fill="#476b59" stroke="#35584f" strokeWidth="3"/></g>)}
   <path d="M0 0h1280L1240 62Q640 19 40 62Z" fill="#ac8c63" stroke="#5d6250" strokeWidth="4"/>
   <path d="M36 57v247m1208-247v247" stroke="#7e7858" strokeWidth="17"/>
   <DisplayShelves wood="#b3966a" panel="#6f8161" inner="#a4b08b" drawer="#90966d"/>
 </g>;break;
 }
 return wall;
}
