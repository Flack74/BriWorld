import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export type HotelProp = { id:string; name:string; cell:number; tint?:string };
export interface HotelSceneProps {
  props:HotelProp[];
  cursor:number;
  selectedCell:number|null;
  targetCell:number|null;
  requestCell:number|null;
  viaCell?:number|null;
  validCells:number[];
  reducedMotion:boolean;
  disabled:boolean;
  onCell:(cell:number)=>void;
  onFocusCell:(cell:number)=>void;
}
export const cellLabel=(cell:number)=>String.fromCharCode(65+Math.floor(cell/4))+(1+cell%4);
const coords=(cell:number)=>new THREE.Vector3((cell%4-1.5)*1.18,0,(Math.floor(cell/4)-1.5)*1.18);
const colorMap: Record<string,string>={lamp:'#f7c467',tea:'#a5e4df',bag:'#bf986f',key:'#f9ce7a',flowers:'#d6a0e8',clock:'#c88169',parcel:'#abcabb',bell:'#e7bb64'};
export function HotelPropIcon({id,tint,className}:{id:string;tint?:string;className?:string}) {
 const gold=tint??'#efc477',edge='#483a3e',wash=tint??colorMap[id]??'#d6b9e7';
 return <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
  <ellipse cx="32" cy="56" rx="23" ry="5" fill="#17233444"/>
  {id==='lamp'?<><path d="M20 12h24l5 7-5 8v22H20V27l-5-8Z" fill={gold} stroke={edge} strokeWidth="1.8"/><path d="M25 25h14v20H25z" fill="#fff2b0"/><path d="M21 23h22M20 48h24" stroke="#936244" strokeWidth="4"/><path d="M26 12v-3q6-9 12 0v3" stroke={gold} strokeWidth="3" fill="none"/></>:
  id==='tea'?<><ellipse cx="31" cy="50" rx="25" ry="7" fill="#b5cace"/><path d="M14 26h36l-6 20-10 4-14-4Z" fill={wash} stroke={edge} strokeWidth="1.5"/><path d="M50 28q14-8 12 6-1 10-14 7" stroke={wash} strokeWidth="6" fill="none"/><ellipse cx="32" cy="27" rx="18" ry="5" fill="#926244"/><path d="M28 19q-8-7 2-12m9 13q-4-9 3-12" stroke="#f1dfb9" strokeWidth="3" fill="none" strokeLinecap="round"/></>:
  id==='bag'?<><rect x="9" y="17" width="46" height="36" rx="6" fill={wash} stroke={edge} strokeWidth="2"/><path d="M9 22q23 20 46 0v11q-23 14-46 0Z" fill="#81543b"/><path d="M19 17v-6h26v6" stroke={gold} strokeWidth="4" fill="none"/><path d="M30 32h6v9h-6z" fill={gold}/><path d="M14 48h36" stroke="#f0ce95" strokeWidth="1" strokeDasharray="2 3"/></>:
  id==='key'?<><circle cx="21" cy="22" r="13" stroke={gold} strokeWidth="8" fill="none"/><path d="m32 33 23 21m-8-14 6-6m-1 14 7-7" stroke={gold} strokeWidth="8" strokeLinecap="round"/><path d="m14 15 8-3" stroke="#fff3b4" strokeWidth="2"/></>:
  id==='flowers'?<><path d="m22 37 20 0-4 21H26Z" fill="#879baa" stroke={edge}/><path d="M32 38 20 20m13 17 14-17M33 35V12" stroke="#72b998" strokeWidth="4"/>{[[20,19],[33,12],[47,20]].map(([x,y],i)=><g key={i} fill={i===1?'#f2d18c':wash}><circle cx={x-4} cy={y} r="6"/><circle cx={x+4} cy={y} r="6"/><circle cx={x} cy={y-4} r="6"/><circle cx={x} cy={y+4} r="6"/><circle cx={x} cy={y} r="3" fill={gold}/></g>)}</>:
  id==='clock'?<><path d="M14 19Q32-1 50 19v36H14Z" fill={wash} stroke={edge} strokeWidth="2"/><circle cx="32" cy="30" r="15" fill="#f1dfbd" stroke={gold} strokeWidth="3"/><path d="M32 18v12l9 6m-21 9h24" stroke={edge} strokeWidth="3" strokeLinecap="round"/><path d="M21 49h22v5H21z" fill={gold}/></>:
  id==='parcel'?<><path d="M10 20 32 10 55 20v30L32 59 10 50Z" fill={wash} stroke={edge}/><path d="M10 20 32 29 55 20M32 29v30" stroke="#557d7c" strokeWidth="2" fill="none"/><path d="m25 13 7 3 7-3 7 4-9 8v32h-9V25l-9-8Z" fill="#b35a7c"/><path d="M31 15Q2-5 21 19l12 3q24 0 17-9-9-8-17 5" fill="#e3a6b7" stroke="#b35a7c" strokeWidth="2"/></>:
  <><path d="M12 48q2-25 20-29 18 4 20 29Z" fill={gold} stroke={edge} strokeWidth="2"/><ellipse cx="32" cy="49" rx="24" ry="5" fill="#ae7742"/><path d="M32 20v-9m-9 1h18" stroke={gold} strokeWidth="5" strokeLinecap="round"/><path d="M20 33q4-9 10-10" stroke="#fff1b6" strokeWidth="3" fill="none"/></>}
 </svg>;
}

const standard=(color:string,rough=.7,metal=0)=>new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal});
function cube(w:number,h:number,d:number,m:THREE.Material,x=0,y=0,z=0) {
 const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;return mesh;
}
function sphere(r:number,m:THREE.Material,x=0,y=0,z=0,sx=1,sy=1,sz=1){
 const mesh=new THREE.Mesh(new THREE.SphereGeometry(r,20,12),m);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);mesh.castShadow=true;mesh.receiveShadow=true;return mesh;
}
function cylinder(rt:number,rb:number,h:number,m:THREE.Material,x=0,y=0,z=0){
 const mesh=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,24),m);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;return mesh;
}
function torus(r:number,t:number,m:THREE.Material,x=0,y=0,z=0){
 const mesh=new THREE.Mesh(new THREE.TorusGeometry(r,t,10,32),m);mesh.position.set(x,y,z);mesh.castShadow=true;return mesh;
}
function rod(a:THREE.Vector3,b:THREE.Vector3,r:number,m:THREE.Material){
 const d=b.clone().sub(a);const m1=cylinder(r,r,d.length(),m);
 m1.position.copy(a.clone().add(b).multiplyScalar(.5));m1.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());return m1;
}

function propModel(id:string,tint?:string){
 const g=new THREE.Group(), brass=standard(tint??'#d6a252',.34,.5), dark=standard('#4b313d'), ivory=standard('#e6d8ba',.35), teal=standard(tint??'#8dbdbb',.34), rose=standard('#ab5772',.68);
 if(id==='lamp'){
  const light=new THREE.MeshStandardMaterial({color:'#ffe29d',emissive:'#f5ad39',emissiveIntensity:.65,roughness:.4});
  g.add(cylinder(.26,.32,.10,brass,0,.06),cylinder(.16,.25,.12,brass,0,.48),cylinder(.17,.17,.35,light,0,.27));
  for(let i=0;i<4;i++){const a=i*Math.PI/2;g.add(cylinder(.023,.023,.40,dark,Math.cos(a)*.205,.29,Math.sin(a)*.205))}
  g.add(torus(.085,.025,brass,0,.625));g.add(cylinder(.13,.20,.075,brass,0,.55));
 }else if(id==='tea'){
  g.add(cylinder(.33,.31,.05,ivory,0,.035),sphere(.21,teal,-.08,.22,0,1,.83,1));
  const lid=cylinder(.11,.18,.06,ivory,-.08,.39,0);g.add(lid,sphere(.045,brass,-.08,.445,0));
  g.add(rod(new THREE.Vector3(.03,.23,0),new THREE.Vector3(.25,.36,0),.055,teal));
  const handle=torus(.13,.035,teal,-.30,.24,0);g.add(handle);
  g.add(cylinder(.084,.06,.11,ivory,.19,.095,.14));
 }else if(id==='bag'){
  const leather=standard(tint??'#926447'),strap=standard('#684536');
  g.add(cube(.46,.36,.25,leather,0,.19),cube(.46,.10,.27,strap,0,.34),cube(.05,.34,.26,brass,-.16,.19),cube(.05,.34,.26,brass,.16,.19));
  g.add(cube(.07,.07,.028,brass,0,.25,.155));const handle=torus(.10,.026,strap,0,.40,0);handle.scale.y=.7;g.add(handle);
 }else if(id==='key'){
  const ring=torus(.15,.045,brass,-.15,.14,0);ring.rotation.x=-Math.PI/2;g.add(ring);
  g.add(cube(.37,.08,.08,brass,.13,.11,0),cube(.05,.08,.12,brass,.22,.11,.09),cube(.07,.08,.17,brass,.32,.11,.10));
 }else if(id==='flowers'){
  g.add(cylinder(.18,.12,.27,teal,0,.145),cylinder(.19,.19,.045,brass,0,.285));
  const stem=standard('#579783'), petal=[standard(tint??'#d696cb'),standard('#f0c877'),standard(tint??'#b79dd8')];
  for(let i=0;i<3;i++){const x=(i-1)*.16,y=.51+(i%2)*.06,z=i%2*.06;g.add(rod(new THREE.Vector3(0,.28,0),new THREE.Vector3(x,y,z),.019,stem));for(let j=0;j<5;j++){const a=j*Math.PI*2/5;g.add(sphere(.075,petal[i],x+.073*Math.cos(a),y+.06*Math.sin(a),z,.8,1,.7))}g.add(sphere(.046,brass,x,y,z+.055))}
 }else if(id==='clock'){
  const wood=standard(tint??'#995b54'),face=cylinder(.18,.18,.06,ivory,0,.34,.09);face.rotation.x=Math.PI/2;
  g.add(cube(.42,.42,.20,wood,0,.225),sphere(.21,wood,0,.44,0,1,.95,.52),face);
  const rim=torus(.18,.023,brass,0,.34,.13);g.add(rim,cube(.025,.13,.03,dark,0,.39,.147),cube(.10,.025,.03,dark,.04,.34,.147),cube(.48,.065,.25,brass,0,.04));
 }else if(id==='parcel'){
  g.add(cube(.43,.38,.39,teal,0,.205),cube(.44,.055,.40,ivory,0,.40));
  g.add(cube(.06,.405,.41,rose,0,.205),cube(.445,.405,.06,rose,0,.205));
  const r1=torus(.09,.026,rose,-.075,.49,0),r2=torus(.09,.026,rose,.075,.49,0);r1.scale.y=.55;r2.scale.y=.55;r1.rotation.z=.4;r2.rotation.z=-.4;g.add(r1,r2,sphere(.043,brass,0,.457,0));
 }else{
  const bell=new THREE.Mesh(new THREE.SphereGeometry(.26,32,16,0,Math.PI*2,0,Math.PI/2),brass);bell.position.y=.09;bell.scale.y=.88;g.add(bell,cylinder(.29,.30,.06,dark,0,.06),cylinder(.04,.064,.11,brass,0,.36),sphere(.055,brass,0,.43));
 }
 return g;
}

function disposeTree(object:THREE.Object3D){
 const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>();
 object.traverse(o=>{if(o instanceof THREE.Mesh){geometries.add(o.geometry);if(Array.isArray(o.material))o.material.forEach(m=>materials.add(m));else materials.add(o.material)}});
 geometries.forEach(x=>x.dispose());materials.forEach(x=>x.dispose());
}

function FlatBoard({props,cursor,selectedCell,targetCell,requestCell,viaCell,validCells,disabled,onCell,onFocusCell}:HotelSceneProps) {
 return <div className="gh-flat-grid" role="group" aria-label="Hotel floor tiles">{Array.from({length:16},(_,i)=>{const prop=props.find(p=>p.cell===i);return <button type="button" key={i} data-cell={i} className={['gh-flat-cell',cursor===i?'gh-cursor':'',selectedCell===i||targetCell===i?'gh-chosen':'',requestCell===i?'gh-destination':'',viaCell===i?'gh-via':'',validCells.includes(i)?'gh-valid':''].join(' ')} disabled={disabled} onFocus={()=>onFocusCell(i)} onClick={()=>onCell(i)} aria-label={cellLabel(i)+' '+(prop?.name??'empty')+(requestCell===i?' target':'')} aria-pressed={selectedCell===i||targetCell===i}><span>{cellLabel(i)}</span>{prop?<HotelPropIcon id={prop.id} tint={prop.tint}/>:<span className="gh-empty-tile">·</span>}<small>{prop?.name??(requestCell===i?'Deliver here':viaCell===i?'Route stop':'Empty')}</small></button>})}</div>;
}

export default function GhostlightHotelScene(props:HotelSceneProps) {
 const host=useRef<HTMLDivElement>(null);
 const latest=useRef(props);latest.current=props;
 const [available,setAvailable]=useState(false);
 const [failed,setFailed]=useState(false);
 const [flat,setFlat]=useState(()=>{try{return localStorage.getItem('briworld.hotel.view.v1')==='flat'}catch{return false}});
 const supported=typeof WebGL2RenderingContext!=='undefined';
 const toggleView=()=>{
   const next=!flat;setAvailable(false);setFlat(next);
   try{localStorage.setItem('briworld.hotel.view.v1',next?'flat':'3d')}catch{/* Private browsing may block persistence. */}
 };
 const [points,setPoints]=useState<{left:number;top:number}[]>([]);
 useEffect(()=>{
  const el=host.current;
  if(!el||flat||failed||!supported)return;
  let renderer:THREE.WebGLRenderer;
  try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});}catch{setFailed(true);return;}
  const coarse=window.matchMedia('(pointer: coarse)').matches;
  renderer.setPixelRatio(Math.min(coarse?1.3:1.75,window.devicePixelRatio||1));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  // The hotel is mostly static; refresh its shadow map only for actual prop
  // moves/model loads, not for decorative idle motion on every frame.
  renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.3;
  renderer.domElement.setAttribute('aria-hidden','true');
  el.appendChild(renderer.domElement);
  const scene=new THREE.Scene();
  const camera=new THREE.OrthographicCamera(-4.8,4.8,4,-4,.1,40);
  camera.position.set(6.45,7.0,8.4);camera.lookAt(0,.35,0);
  scene.add(new THREE.HemisphereLight('#d8bdf8','#56445f',2.1));
  const key=new THREE.DirectionalLight('#ffd4a0',3);key.position.set(-2,7,5);key.castShadow=true;
  key.shadow.mapSize.set(coarse?512:1024,coarse?512:1024);key.shadow.camera.left=-5;key.shadow.camera.right=5;key.shadow.camera.top=5;key.shadow.camera.bottom=-5;key.shadow.bias=-.0003;key.shadow.normalBias=.015;scene.add(key);
  const fill=new THREE.DirectionalLight('#8da4e8',1.1);fill.position.set(5,4,-5);scene.add(fill);
  // Original cutaway hotel architecture: carved plinth, copper inlay, checkerboard tiles and two arched back walls.
  const wood=standard('#452e49'),trim=standard('#c49462',.38,.35),border=standard('#72506b'),wall=standard('#6f4c72'),plaster=standard('#846282'),windowMat=standard('#5062a6',.35),night=standard('#29395d',.36);
  scene.add(cube(5.28,.23,5.28,wood,0,-.27),cube(5.16,.055,5.16,trim,0,-.13),cube(4.98,.08,4.98,border,0,-.065),cube(5.18,.027,.08,trim,0,.025,2.58),cube(.08,.027,5.18,trim,2.58,.025,0));
  const tileMeshes: THREE.Mesh<THREE.BoxGeometry,THREE.MeshStandardMaterial>[]=[];
  const fasteners=new THREE.InstancedMesh(new THREE.CylinderGeometry(.018,.018,.012,12),standard('#c6a37b',.46,.2),32);
  fasteners.receiveShadow=true;
  const fastenerTransform=new THREE.Matrix4();
  for(let i=0;i<16;i++){
    const p=coords(i),m=standard((Math.floor(i/4)+i%4)%2?'#aa8e9e':'#c0a5b1');
    const tile=cube(1.14,.075,1.14,m,p.x,0,p.z) as THREE.Mesh<THREE.BoxGeometry,THREE.MeshStandardMaterial>;
    scene.add(tile);tileMeshes.push(tile);
    // tiny brass tile corner fasteners
    fasteners.setMatrixAt(i*2,fastenerTransform.makeTranslation(p.x-.5,.047,p.z-.5));
    fasteners.setMatrixAt(i*2+1,fastenerTransform.makeTranslation(p.x+.5,.047,p.z+.5));
  }
  scene.add(fasteners);
  scene.add(cube(5.05,1.68,.15,wall,0,.82,-2.51),cube(.15,1.68,5.05,wall,-2.51,.82,0));
  scene.add(cube(5.05,.12,.20,trim,0,1.67,-2.51),cube(.20,.12,5.05,trim,-2.51,1.67,0));
  scene.add(cube(5.05,.14,.22,wood,0,.095,-2.43),cube(.22,.14,5.05,wood,-2.43,.095,0));
  for(const pos of [-1.78,0,1.78]){
    scene.add(cube(.10,1.56,.10,plaster,pos,.85,-2.40),cube(.10,1.56,.10,plaster,-2.40,.85,pos));
    scene.add(cube(.17,.09,.17,trim,pos,1.60,-2.39),cube(.17,.09,.17,trim,-2.39,1.60,pos));
  }
  function archedWindow(x:number,z:number,rotate:boolean){
    const g=new THREE.Group();const arch=new THREE.Shape();arch.moveTo(-.40,.27);arch.lineTo(.40,.27);arch.lineTo(.40,1.05);arch.absarc(0,1.05,.40,0,Math.PI,false);arch.lineTo(-.4,.27);
    const outside=new THREE.Mesh(new THREE.ShapeGeometry(arch),trim);outside.position.z=.002;g.add(outside);
    const small=arch.clone();const pane=new THREE.Mesh(new THREE.ShapeGeometry(small),night);pane.scale.set(.9,.91,1);pane.position.set(0,.05,.015);g.add(pane);
    const sky=cube(.67,.36,.03,windowMat,0,.99,.035);g.add(sky);
    g.add(cube(.035,.94,.04,trim,0,.88,.062),cube(.70,.035,.04,trim,0,.82,.062),cube(.52,.035,.04,trim,0,1.15,.062),cube(.98,.09,.15,trim,0,.27,.06));
    const moon=sphere(.10,standard('#f5ddd1',.35),.19,1.18,.06,1,1,.25);g.add(moon);g.position.set(x,0,z);if(rotate)g.rotation.y=Math.PI/2;scene.add(g);
  }
  archedWindow(-.89,-2.42,false);archedWindow(.89,-2.42,false);archedWindow(-2.42,-.89,true);archedWindow(-2.42,.89,true);
  let alive=true,frame=0,lastRender=0;
  const mascots:THREE.Object3D[]=[];
  const loader=new GLTFLoader();
  for(const item of [{src:'/art/ghostlight-ghost.glb',x:2.80,z:-1.9,s:.66},{src:'/art/ghostlight-porter.glb',x:-1.75,z:2.74,s:.57}]){
    loader.load(item.src,gltf=>{
      if(!alive){disposeTree(gltf.scene);return}
      const model=gltf.scene;model.scale.setScalar(item.s);model.position.set(item.x,0,item.z);model.rotation.y=.43;
      model.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=true;o.receiveShadow=true}});
      model.userData.baseY=0;scene.add(model);mascots.push(model);renderer.shadowMap.needsUpdate=true;
    },undefined,()=>{/* Board stays playable if a decorative character asset fails. */});
  }
  const models=new Map<string,THREE.Group>();
  function resize(){
    const w=Math.max(1,el.clientWidth),h=Math.max(1,el.clientHeight),aspect=w/h;
    renderer.setSize(w,h,false);
    const vertical=Math.max(3.35,4.05/aspect);
    camera.left=-vertical*aspect;camera.right=vertical*aspect;camera.top=vertical;camera.bottom=-vertical;camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    setPoints(Array.from({length:16},(_,i)=>{const p=coords(i);p.y=.06;p.z+=.34;p.x+=.12;p.project(camera);return {left:(p.x*.5+.5)*100,top:(.5-p.y*.5)*100}}));
  }
  const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(resize):null;observer?.observe(el);
  resize();setAvailable(true);
  // Mesh picking makes the whole miniature floor/prop interactive rather
  // than forcing players to hit a small overlaid coordinate badge.
  const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
  const pick=(event:PointerEvent)=>{
    const current=latest.current;if(current.disabled)return;
    const r=renderer.domElement.getBoundingClientRect();if(!r.width||!r.height)return;
    pointer.set((event.clientX-r.left)/r.width*2-1,1-(event.clientY-r.top)/r.height*2);
    raycaster.setFromCamera(pointer,camera);
    const hitModels=raycaster.intersectObjects(Array.from(models.values()),true);
    if(hitModels.length){
      const hit=hitModels[0].object;
      for(const [id,model] of models){
        for(let node:THREE.Object3D|null=hit;node;node=node.parent){
          if(node===model){const item=current.props.find(p=>p.id===id);if(item){current.onCell(item.cell);return}}
        }
      }
    }
    const hitTiles=raycaster.intersectObjects(tileMeshes,false);
    if(hitTiles.length){const tile=tileMeshes.findIndex(m=>m===hitTiles[0].object);if(tile>=0)current.onCell(tile)}
  };
  let start:{x:number;y:number;id:number}|null=null;
  const pointerDown=(e:PointerEvent)=>{if(e.isPrimary&&e.button===0)start={x:e.clientX,y:e.clientY,id:e.pointerId}};
  const pointerUp=(e:PointerEvent)=>{const p=start;start=null;if(p&&p.id===e.pointerId&&Math.hypot(p.x-e.clientX,p.y-e.clientY)<=12)pick(e)};
  const pointerCancel=()=>{start=null};
  renderer.domElement.addEventListener('pointerdown',pointerDown);renderer.domElement.addEventListener('pointerup',pointerUp);renderer.domElement.addEventListener('pointercancel',pointerCancel);
  let visible=true;const observerVisibility=typeof IntersectionObserver!=='undefined'?new IntersectionObserver(entries=>{visible=entries.some(entry=>entry.isIntersecting)}):null;observerVisibility?.observe(el);
  const clock=new THREE.Clock();
  function animate(now:number){
    if(!alive)return;
    const cap=document.hasFocus()?(coarse?32:16):100;
    if(now-lastRender<cap||document.hidden||!visible){frame=requestAnimationFrame(animate);return}
    lastRender=now;
    const dt=Math.min(clock.getDelta(),.05),t=clock.elapsedTime;
    const current=latest.current;
    if(!el.clientWidth||!el.clientHeight){frame=requestAnimationFrame(animate);return}
    for(const item of current.props){
      let model=models.get(item.id);
      if(!model){model=propModel(item.id,item.tint);const p=coords(item.cell);model.position.set(p.x,.06,p.z);scene.add(model);models.set(item.id,model);renderer.shadowMap.needsUpdate=true}
      const dest=coords(item.cell);dest.y=.06;
      if(model.position.distanceToSquared(dest)>.001)renderer.shadowMap.needsUpdate=true;
      if(current.reducedMotion)model.position.copy(dest);else model.position.lerp(dest,Math.min(1,dt*9));
      model.rotation.y=current.reducedMotion?0:Math.sin(t*1.3+item.cell)*.06;
    }
    for(let i=0;i<tileMeshes.length;i++){
      const sel=i===current.selectedCell||i===current.targetCell;
      const isRequest=i===current.requestCell;const via=i===current.viaCell;
      const valid=current.validCells.includes(i);
      const material=tileMeshes[i].material;
      material.color.set(sel?'#f4c350':isRequest?'#a5d5bc':via?'#b2bbf2':valid?'#87c6b5':(Math.floor(i/4)+i%4)%2?'#aa8e9e':'#c0a5b1');
      material.emissive.set(sel?'#5a3512':valid?'#163c35':'#000000');
      material.emissiveIntensity=sel ? .33 : .13;
    }
    mascots.forEach((m,i)=>{m.position.y=current.reducedMotion?0:Math.sin(t*2.4+i)*.035+.04});
    renderer.render(scene,camera);frame=requestAnimationFrame(animate);
  }
  frame=requestAnimationFrame(animate);
  const lost=(event:Event)=>{event.preventDefault();setAvailable(false);setFailed(true)};
  renderer.domElement.addEventListener('webglcontextlost',lost);
  return ()=>{
    alive=false;cancelAnimationFrame(frame);observer?.disconnect();renderer.domElement.removeEventListener('webglcontextlost',lost);observerVisibility?.disconnect();renderer.domElement.removeEventListener('pointerdown',pointerDown);renderer.domElement.removeEventListener('pointerup',pointerUp);renderer.domElement.removeEventListener('pointercancel',pointerCancel);disposeTree(scene);renderer.dispose();renderer.forceContextLoss();if(el.contains(renderer.domElement))el.removeChild(renderer.domElement);
  }
 },[flat,failed,supported]);
 const showFlat=flat||!available||failed;
 return <div className="gh-scene-wrap">
   <div className="gh-scene-toolbar"><span>{showFlat?'Floor plan':'Miniature 3D lobby'}</span>{supported&&!failed&&<button type="button" className="gh-view-toggle" onClick={toggleView}>{flat?'3D view':'Flat view'}</button>}</div>
   <div className="gh-viewport" hidden={showFlat}><div className="gh-scene" ref={host}/>
   {!showFlat&&<div className="gh-overlay" role="group" aria-label="Hotel floor tiles">{points.map((p,i)=>{const item=props.props.find(x=>x.cell===i);const chosen=props.selectedCell===i||props.targetCell===i;return <button key={i} type="button" data-cell={i}
    style={{left:p.left+'%',top:p.top+'%'}} className={['gh-world-cell',chosen?'gh-chosen':'',props.requestCell===i?'gh-destination':'',props.viaCell===i?'gh-via':'',props.validCells.includes(i)?'gh-valid':'',props.cursor===i?'gh-cursor':''].join(' ')}
    disabled={props.disabled} aria-label={cellLabel(i)+' '+(item?.name??'empty')+(props.requestCell===i?' target':'')} aria-pressed={chosen} onFocus={()=>props.onFocusCell(i)} onClick={()=>props.onCell(i)} title={item?.name??cellLabel(i)}>{cellLabel(i)}</button>})}</div>}</div>
   {showFlat&&<FlatBoard {...props}/>}
 </div>
}
