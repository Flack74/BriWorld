import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { CritterPortrait } from './CritterCouturePortrait';
import { wardrobeShape, wardrobeColor, hexLight } from './CritterCoutureWardrobe';
import { useArcadeControls } from '@/hooks/useArcadeControls';

const palette = {
  fox: {fur: '#db805d', accent:'#fff0d7', dark:'#643c44', inner:'#f6b0a1'},
  frog: {fur: '#99b976', accent:'#e9ecc0', dark:'#516a43', inner:'#d8a0a1'},
  raccoon: {fur: '#b1a9be', accent:'#ede4cf', dark:'#51495e', inner:'#d1a3bd'},
};
type Species = keyof typeof palette;
type Mesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
const material = (color: string, roughness = .76, metallic = .03) => new THREE.MeshStandardMaterial({color, roughness, metalness: metallic});
function ellipsoid(parent: THREE.Group, color: string, x:number,y:number,z:number, sx:number,sy:number,sz:number, smooth = 24, metallic = .02) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1,smooth,16), material(color,.75,metallic));
  mesh.scale.set(sx,sy,sz); mesh.position.set(x,y,z); parent.add(mesh);return mesh;
}
function torus(parent:THREE.Group, color:string, radius:number,tube:number,x:number,y:number,z:number, horizontal=true){
  const m = new THREE.Mesh(new THREE.TorusGeometry(radius,tube,12,48),material(color,.62));m.position.set(x,y,z);if(horizontal)m.rotation.x=Math.PI/2;parent.add(m);return m;
}
function cone(parent:THREE.Group, color:string, radius:number,height:number, x:number,y:number,z:number, top=0, sides=32) {
  const mesh=new THREE.Mesh(new THREE.CylinderGeometry(top,radius,height,sides,1),material(color));mesh.position.set(x,y,z);parent.add(mesh);return mesh;
}
function box(parent:THREE.Group,color:string,x:number,y:number,z:number,sx:number,sy:number,sz:number, metallic=.01) {
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),material(color,.69,metallic));mesh.position.set(x,y,z);parent.add(mesh);return mesh;
}
function curve(parent:THREE.Group,color:string, points:THREE.Vector3[], radius:number) {
  const c=new THREE.CatmullRomCurve3(points);const m=new THREE.Mesh(new THREE.TubeGeometry(c,28,radius,12,false),material(color));parent.add(m);return m;
}
function star(parent:THREE.Group,color:string,x:number,y:number,z:number,size:number) {
  const shape=new THREE.Shape();for(let i=0;i<10;i++){const a=i*Math.PI/5+Math.PI/2;const r=i%2===0?size:size*.48;const xx=Math.cos(a)*r,yy=Math.sin(a)*r;i===0?shape.moveTo(xx,yy):shape.lineTo(xx,yy)}shape.closePath();
  const mesh=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:size*.14,bevelEnabled:true,bevelThickness:.009,bevelSize:.009,bevelSegments:2,steps:1}),material(color,.4,.32));mesh.position.set(x,y,z);parent.add(mesh);return mesh;
}
function limb(parent:THREE.Group,color:string,x:number,y:number,z:number, left:boolean){
 const g=new THREE.Group();g.position.set(x,y,z);g.rotation.z=left?-.24:.24;parent.add(g);
 ellipsoid(g,color,0,-.15,0,.16,.28,.16);ellipsoid(g,color,0,-.36,.04,.185,.18,.17);
 const shade='#e6c5ae';for(let i=-1;i<=1;i++){ellipsoid(g,shade,i*.043,-.39,.17,.034,.042,.02,12)}
 return g;
}
function addHat(h:THREE.Group,id:string) {
 const color=(fallback:string)=>wardrobeColor(id,fallback);
 switch(wardrobeShape(id)){
 case 'beret':{
   const g=new THREE.Group();g.position.set(-.07,1.01,.0);g.rotation.z=.25;h.add(g);
   ellipsoid(g,color('#74395b'),0,0,0,.66,.19,.60);torus(g,hexLight(color('#a3527b'),.15),.47,.048,0,-.10,0);ellipsoid(g,hexLight(color('#a3527b'),.15),0,.18,0,.045,.075,.045);break;}
 case 'sunhat':{
   ellipsoid(h,color('#f2cd7e'),0,.91,.02,.84,.08,.74);ellipsoid(h,color('#e8ba71'),0,1.03,0,.49,.22,.47);torus(h,'#c86b8b',.47,.047,0,.98,0);
   for(let i=0;i<5;i++){let a=i*Math.PI*2/5;ellipsoid(h,'#f5a6bd',.44+Math.cos(a)*.10,1.02+Math.sin(a)*.10,.2,.085,.075,.06,16)}ellipsoid(h,'#ffd888',.44,1.02,.265,.065,.065,.05);break;}
 case 'crown':
   cone(h,color('#e8be64'),.51,.18,0,.9,0,.53);torus(h,hexLight(color('#ffde91'),.15),.5,.04,0,.82,0);
   for(let i=0;i<7;i++){const a=i*Math.PI*2/7;cone(h,color('#f2cb6d'),.125,.33,Math.cos(a)*.46,1.12,Math.sin(a)*.46,0,5);ellipsoid(h,hexLight(color('#ffe0a0'),.20),Math.cos(a)*.46,1.29,Math.sin(a)*.46,.055,.055,.055,14)}
   for(let i=0;i<3;i++){ellipsoid(h,'#ba5988',Math.sin((i-1)*.65)*.45,.92,Math.cos((i-1)*.65)*.51,.09,.073,.032,16)}break;
 case 'antenna':
   ellipsoid(h,'#869ec1',0,.91,0,.43,.12,.46);
   for(const sign of [-1,1]) {curve(h,'#ebe4aa',[new THREE.Vector3(sign*.23,.98,0),new THREE.Vector3(sign*.33,1.30,0),new THREE.Vector3(sign*.39,1.45,.04)],.028);star(h,'#f5d67e',sign*.39,1.48,.055,.15)}
   break;
 case 'chef':
   cone(h,'#f7e7d5',.47,.35,0,1.02,0,.43);ellipsoid(h,'#fff2e4',0,1.20,0,.48,.28,.44);
   for(let i=0;i<6;i++){const a=i*Math.PI/3;ellipsoid(h,'#fdf0df',Math.cos(a)*.28,1.30,Math.sin(a)*.27,.21,.22,.23,16)}
   torus(h,'#e9caba',.47,.035,0,.88,0);break;
 case 'beanie':
   ellipsoid(h,'#ca774c',0,.98,0,.53,.26,.50);
   torus(h,'#a85e45',.49,.075,0,.84,0);
   for(let i=0;i<8;i++){const a=i*Math.PI/4;ellipsoid(h,'#e09a68',Math.cos(a)*.47,.86,Math.sin(a)*.45,.045,.09,.06,10)}
   ellipsoid(h,'#f4c38a',0,1.22,0,.13,.12,.13,16);break;
 case 'flowerclip':
   for(let i=0;i<6;i++){let a=i*Math.PI/3;ellipsoid(h,'#f6df96',.42+Math.cos(a)*.12,.83+Math.sin(a)*.12,.34,.10,.085,.038,12)}
   ellipsoid(h,'#df9f5e',.42,.83,.39,.085,.085,.045,16);break;
 case 'visor':
   ellipsoid(h,'#7bbcd4',0,.84,.02,.54,.085,.48);
   ellipsoid(h,'#4b829e',0,.85,.38,.48,.07,.27);
   box(h,'#f2ddb5',0,.88,.46,.22,.05,.04);
   star(h,'#f0d27d',.25,.91,.51,.06);break;
 }
}
function addWear(body:THREE.Group,id:string){
 const color=(fallback:string)=>wardrobeColor(id,fallback);
 switch(wardrobeShape(id)){
 case 'scarf':{
   torus(body,color('#c54f64'),.31,.09,0,1.04,.01);const a=ellipsoid(body,color('#dd6974'),.15,.78,.33,.13,.28,.065);a.rotation.z=.2;
   const b=ellipsoid(body,hexLight(color('#e8868a'),.18),-.08,.84,.32,.1,.22,.06);b.rotation.z=-.3;break;}
 case 'cape':{
   const shape=new THREE.Shape();shape.moveTo(-.26,1.10);shape.bezierCurveTo(-.5,.9,-.67,.4,-.64,.19);shape.quadraticCurveTo(0,-.09,.64,.19);shape.bezierCurveTo(.67,.4,.5,.9,.26,1.10);shape.closePath();
   const cloth=new THREE.Mesh(new THREE.ShapeGeometry(shape,24),new THREE.MeshStandardMaterial({color:color('#5d477f'),side:THREE.DoubleSide,roughness:.9}));cloth.position.z=-.23;cloth.rotation.x=-.14;body.add(cloth);
   torus(body,hexLight(color('#a67aa6'),.15),.31,.065,0,1.04,.015);ellipsoid(body,'#edca75',.02,.99,.34,.09,.10,.04);break;}
 case 'floatie':{
   torus(body,'#ea9fae',.44,.125,0,.53,.055);for(let i=0;i<8;i++){let a=i*Math.PI/4;star(body,'#fff0b0',Math.cos(a)*.46,.55,Math.sin(a)*.46,.06)}break;}
 case 'tux':{
   ellipsoid(body,color('#30445c'),0,.67,.035,.445,.48,.375);
   const bib=ellipsoid(body,'#f7e5d1',0,.75,.365,.17,.34,.077);
   for(let i=0;i<3;i++)ellipsoid(body,'#5f4661',0,.50+i*.1,.44,.028,.028,.02,12);const lb=ellipsoid(body,'#61394e',-.08,1.0,.40,.095,.06,.04);lb.rotation.z=.30;
   const rb=ellipsoid(body,'#61394e',.08,1.0,.40,.095,.06,.04);rb.rotation.z=-.30;
   ellipsoid(body,'#ecb56d',0,1,.44,.037,.037,.035);break;}
 case 'spacecoat':
   ellipsoid(body,color('#7467bd'),0,.67,.02,.445,.48,.375);
   ellipsoid(body,hexLight(color('#b5a9df'),.18),0,.65,.36,.18,.32,.077);star(body,'#e9d18a',.16,.90,.39,.09);torus(body,'#94c9d9',.31,.05,0,1.02,.015);break;
 case 'apron':
   ellipsoid(body,'#be7a61',0,.64,.30,.30,.37,.10);
   box(body,'#f0d0ae',0,.57,.40,.25,.13,.035);
   for(const side of [-1,1])curve(body,'#f0d0ae',[new THREE.Vector3(side*.14,1.0,.28),new THREE.Vector3(side*.18,.86,.40),new THREE.Vector3(side*.21,.68,.37)],.026);
   break;
 case 'vest':
   ellipsoid(body,'#7f9879',0,.67,.02,.445,.48,.375);
   ellipsoid(body,'#e2c8a5',0,.72,.357,.12,.34,.055);
   for(const side of [-1,1]){box(body,'#526f63',side*.23,.55,.29,.16,.16,.08);box(body,'#d1b27b',side*.23,.63,.34,.16,.038,.025)}
   break;
 case 'hoodie':
   ellipsoid(body,'#8669b0',0,.67,.02,.445,.48,.375);
   torus(body,'#b8a4d0',.32,.11,0,1.01,-.03);
   box(body,'#b8a4d0',0,.53,.38,.25,.15,.035);
   for(const side of [-1,1])curve(body,'#f1deba',[new THREE.Vector3(side*.08,.96,.37),new THREE.Vector3(side*.13,.86,.43),new THREE.Vector3(side*.09,.77,.42)],.012);
   star(body,'#e8cf84',.18,.82,.34,.07);break;
 }
}
function addProp(arm:THREE.Group,id:string){
 const prop=new THREE.Group();prop.position.set(.03,-.40,.20);arm.add(prop);
 const color=(fallback:string)=>wardrobeColor(id,fallback);
 switch(wardrobeShape(id)){
 case 'bouquet':
   for(let i=0;i<5;i++){const x=(i-2)*.065,y=.20+Math.sin(i*2)*.07;
    curve(prop,'#6b9b6e',[new THREE.Vector3(0,-.12,0),new THREE.Vector3(x*.5,.03,0),new THREE.Vector3(x,y,0)],.014);
    const c=color(['#e99ab6','#ebbf75','#d3a9df','#f5d6a6','#e48d95'][i]);
    for(let j=0;j<5;j++){const a=j*Math.PI*2/5;ellipsoid(prop,c,x+Math.cos(a)*.051,y+Math.sin(a)*.051,.025,.046,.055,.033,12)}
    ellipsoid(prop,'#f9d979',x,y,.056,.039,.039,.025,12);
   }break;
 case 'wand':
   cone(prop,'#deb365',.022,.47,0,.18,0,.017);star(prop,color('#f4d15f'),0,.46,.04,.14);break;
 case 'umbrella':{
   cone(prop,'#ded0b7',.018,.56,0,.26,0,.018);const dome=ellipsoid(prop,color('#bc719e'),0,.62,0,.34,.15,.30);
   for(let i=0;i<6;i++){const a=i*Math.PI/3;ellipsoid(prop,hexLight(color('#e5b5ce'),.22),Math.cos(a)*.29,.58,Math.sin(a)*.25,.065,.07,.065,12)}
   break;}
 case 'camera':
   box(prop,'#4b6978',0,.09,.04,.25,.18,.14);box(prop,'#c1c9ad',0,.19,.03,.13,.05,.1);
   const lens=cone(prop,'#303c4f',.075,.065,0,.08,.15,.075);lens.rotation.x=Math.PI/2;
   ellipsoid(prop,'#b9e1ce',0,.08,.19,.057,.057,.017,18);break;
 case 'scepter':
   cone(prop,'#dfb96a',.026,.50,0,.19,0,.022);ellipsoid(prop,'#ca729c',0,.48,0,.095,.10,.095);torus(prop,'#efcb7a',.085,.019,0,.42,0);break;
 case 'book':
   box(prop,'#a66c83',0,.12,.035,.28,.22,.07);box(prop,'#f8e3c4',0,.12,.077,.25,.19,.035);
   box(prop,'#714a66',-.12,.12,.068,.035,.23,.075);
   star(prop,'#e3b875',.05,.12,.10,.052);break;
 case 'tea':
   cone(prop,'#d6a8bd',.12,.13,0,.08,.06,.16,24);
   ellipsoid(prop,'#b47359',0,.15,.06,.137,.02,.137,20);
   const handle=torus(prop,'#f0d6db',.069,.022,.16,.095,.06,false);
   ellipsoid(prop,'#f7e3e0',0,-.015,.06,.17,.025,.17,24);break;
 case 'lantern':
   box(prop,'#a67550',0,.01,0,.22,.06,.18);box(prop,'#ffda83',0,.13,.005,.16,.18,.14);
   for(const x of [-.087,.087])for(const z of [-.077,.077])box(prop,'#9c744b',x,.12,z,.024,.23,.023);
   cone(prop,'#c49965',.17,.09,0,.26,0,.065,4);torus(prop,'#a67550',.06,.015,0,.35,0,false);break;
 }
}
function createCritter(items:string[]) {
 const species=(items.find(i=>i in palette)||'fox') as Species;
 const p=palette[species];
 const root=new THREE.Group(),body=new THREE.Group();root.add(body);
 // Stylized toy joints: soft exaggerated head, tiny upright body, separate
 // shoulder pivots and a hinged tail, so choreography reads as character acting.
 ellipsoid(body,p.fur,0,.68,.0,.42,.49,.35);
 if(!['tux','spacecoat','vest','hoodie'].includes(wardrobeShape(items[2])))ellipsoid(body,p.accent,0,.65,.28,.28,.32,.08);
 ellipsoid(body,p.dark,-.25,.15,.07,.25,.14,.31);
 ellipsoid(body,p.dark,.25,.15,.07,.25,.14,.31);
 for(const sign of [-1,1]){ellipsoid(body,p.fur,sign*.23,.30,0,.18,.20,.17)}
 const left=limb(body,p.fur,-.40,.91,0,true);
 const right=limb(body,p.fur,.40,.91,0,false);
 const head=new THREE.Group();head.position.y=1.53;body.add(head);
 ellipsoid(head,p.fur,0,0,0,species==='frog'?.69:.63,.59,.51,40);
 if(species==='fox'){
   for(const sign of [-1,1]){
    const ear=cone(head,p.fur,.23,.55,sign*.44,.47,0,.008,40);ear.rotation.z=-sign*.28;
    const inner=cone(head,p.inner,.145,.34,sign*.44,.49,.113,.004,28);inner.rotation.z=-sign*.28;
   }
   ellipsoid(head,p.accent,-.25,-.22,.39,.34,.22,.15);ellipsoid(head,p.accent,.25,-.22,.39,.34,.22,.15);
 }else if(species==='raccoon'){
   for(const sign of [-1,1]){ellipsoid(head,p.dark,sign*.43,.43,-.015,.24,.26,.17);ellipsoid(head,p.inner,sign*.43,.45,.12,.13,.15,.05);ellipsoid(head,p.dark,sign*.27,.03,.42,.29,.20,.09)}
   ellipsoid(head,p.accent,0,-.21,.43,.41,.24,.14);
 }else{
   for(const sign of [-1,1]){ellipsoid(head,p.fur,sign*.40,.31,.14,.31,.33,.28);ellipsoid(head,p.accent,sign*.40,.32,.35,.23,.24,.13)}
   ellipsoid(head,p.accent,0,-.18,.45,.48,.24,.11);
 }
 if(species!=='frog'){
   ellipsoid(head,p.accent,0,-.18,.52,.24,.165,.17);
   ellipsoid(head,p.dark,0,-.09,.65,.105,.069,.07);
 }else{
   ellipsoid(head,'#607b54',-.09,-.10,.56,.020,.025,.01,14);ellipsoid(head,'#607b54',.09,-.10,.56,.020,.025,.01,14);
 }
 const eyes:THREE.Group[]=[];
 for(const sign of [-1,1]){
   const ex=sign*(species==='frog'?.4:.27),ey=species==='frog'?.34:.07,ez=species==='frog'?.46:.49;
   const eyeGroup=new THREE.Group();eyeGroup.position.set(ex,ey,ez);head.add(eyeGroup);eyes.push(eyeGroup);
   ellipsoid(eyeGroup,'#282332',0,0,0,.105,.145,.071);
   ellipsoid(eyeGroup,'#fff5dc',-.028,.045,.057,.031,.042,.013,16);
   ellipsoid(head,'#e4a2a6',sign*.43,-.17,.49,.093,.050,.025,16);
   // slight brow arch & smile
   const brow=ellipsoid(head,p.dark,ex,ey+.19,ez-.035,.11,.024,.030,16);brow.rotation.z=-sign*.10;
 }
 curve(head,p.dark,[new THREE.Vector3(-.19,-.28,.57),new THREE.Vector3(0,-.32,.62),new THREE.Vector3(.19,-.28,.57)],.017);
 const tail=new THREE.Group();tail.position.set(.24,.53,-.26);body.add(tail);
 if(species==='fox'){
    const bush=ellipsoid(tail,p.fur,.32,.23,-.20,.56,.22,.25,32);bush.rotation.z=.65;
    const tip=ellipsoid(tail,p.accent,.65,.46,-.20,.23,.20,.21,24);tip.rotation.z=.65;
 }else if(species==='raccoon'){
    for(let i=0;i<6;i++){const m=ellipsoid(tail,i%2===0?p.dark:p.fur,.17+i*.12,.08+i*.084,-.16,.15-i*.009,.17-i*.012,.16-i*.009,18);m.rotation.z=.55}
 }
 const hatMount=new THREE.Group();hatMount.position.y=species==='frog'?-.30:-.26;head.add(hatMount);addHat(hatMount,items[1]);addWear(body,items[2]);addProp(right,items[3]);
 return {root,body,head,left,right,tail,eyes,pose:items[4]||'wave'};
}
export default function CritterCoutureScene({items,spinning=false,reducedMotion=false,onAvailable}:{items:string[];spinning?:boolean;reducedMotion?:boolean;onAvailable?:(available:boolean)=>void}){
 const host=useRef<HTMLDivElement>(null);
 const controller=useRef<{replace:(items:string[])=>void;spin:boolean;reduce:boolean;rotate:(angle:number)=>void}|null>(null);
 const [usable,setUsable]=useState(false);
 const {matchesKey}=useArcadeControls();
 const current=useRef(items);current.current=items;
 useEffect(()=>{
   if(!host.current)return;
   const container=host.current;
   let renderer:THREE.WebGLRenderer;
   try{
     // Avoid attempting WebGL in jsdom and older unsupported mobiles.
     if(!window.WebGLRenderingContext)return;
     renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
   }catch{return;}
   // Software WebGL (including older mobile drivers) benefits from a smaller
   // backing buffer; the CSS scene and captured viewport remain full resolution.
   const gl=renderer.getContext();
   const debug=gl.getExtension('WEBGL_debug_renderer_info');
   const software=!!debug&&/swiftshader|llvmpipe|software/i.test(String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)));
   renderer.setPixelRatio(1);renderer.outputColorSpace=THREE.SRGBColorSpace;
   renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.22;
   container.appendChild(renderer.domElement);
   renderer.domElement.setAttribute('aria-hidden','true');
   const scene=new THREE.Scene();
   const camera=new THREE.PerspectiveCamera(35,1,.1,50);
   camera.position.set(0,1.68,6.3);camera.lookAt(0,1.40,0);
   scene.add(new THREE.HemisphereLight('#fff2e2','#775b92',2.4));
   const key=new THREE.DirectionalLight('#fff1d8',3.2);key.position.set(3,5,5);scene.add(key);
   const rim=new THREE.DirectionalLight('#dbadf8',2.3);rim.position.set(-3,2,-4);scene.add(rim);
   const fill=new THREE.DirectionalLight('#ff8eb8',.85);fill.position.set(-4,1,3);scene.add(fill);
   const stage=new THREE.Group();scene.add(stage);
   const disk=new THREE.Mesh(new THREE.CylinderGeometry(1.30,1.39,.12,64),material('#7e526a',.56,.13));disk.position.y=-.04;stage.add(disk);
   torus(stage,'#efc276',1.29,.025,0,.02,0);
   const shadow=new THREE.Mesh(new THREE.CircleGeometry(.78,48),new THREE.MeshBasicMaterial({color:'#432736',transparent:true,opacity:.26}));
   shadow.rotation.x=-Math.PI/2;shadow.position.y=.027;shadow.scale.set(1,.58,1);stage.add(shadow);
   let model=createCritter(current.current);let modelKey=current.current.join("|");model.root.rotation.y=-.17;scene.add(model.root);
   const dispose=(o:THREE.Object3D)=>o.traverse(child=>{if(child instanceof THREE.Mesh){child.geometry?.dispose();const list=Array.isArray(child.material)?child.material:[child.material];list.forEach(mat=>mat.dispose());}});
   let frame=0;const start=performance.now();
   let contextLost=false,visible=true;
   const render=()=>{if(!contextLost)renderer.render(scene,camera)};
   const resize=()=>{
     const w=container.clientWidth,h=container.clientHeight;if(!w||!h)return;
     const targetPixels=software?170000:480000;
     renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,software?1:1.5,Math.sqrt(targetPixels/(w*h))));
     renderer.setSize(w,h,false);camera.aspect=w/h;
     // Portrait / short displays do not cut off the wardrobe or crown.
     const fit=Math.min(1,w/h);camera.position.z=6.25/Math.max(.68,fit);camera.updateProjectionMatrix();render();
   };
   const lost=(event:Event)=>{event.preventDefault();contextLost=true;setUsable(false)};
   const restored=()=>{contextLost=false;setUsable(true);resize()};
   renderer.domElement.addEventListener('webglcontextlost',lost);renderer.domElement.addEventListener('webglcontextrestored',restored);
   const intersection=typeof IntersectionObserver!=='undefined'?new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??true}):null;intersection?.observe(container);
   const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(resize):null;observer?.observe(container);resize();
   let drag:{x:number;y:number;id:number;started:boolean}|null=null,manual=0;let renderedReduced=false;let lastDraw=-Infinity;let dirty=false;let handTurnUntil=0;
   controller.current={replace(next){const nextKey=next.join("|");if(nextKey===modelKey)return;modelKey=nextKey;scene.remove(model.root);dispose(model.root);model=createCritter(next);model.root.rotation.y=manual;scene.add(model.root);dirty=true;render()},spin:false,reduce:false,rotate(angle){manual+=angle;handTurnUntil=performance.now()+2500;model.root.rotation.y=manual;render()}};
   const down=(event:PointerEvent)=>{if(!event.isPrimary)return;drag={x:event.clientX,y:event.clientY,id:event.pointerId,started:false};};
   const move=(event:PointerEvent)=>{
     if(!drag||drag.id!==event.pointerId)return;
     const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
     if(!drag.started){if(Math.abs(dy)>8&&Math.abs(dy)>Math.abs(dx)){drag=null;return}if(Math.abs(dx)<5)return;drag.started=true;renderer.domElement.setPointerCapture?.(event.pointerId)}
     manual+=dx*.011;drag.x=event.clientX;drag.y=event.clientY;handTurnUntil=performance.now()+2500;dirty=true;
   };
   const up=(event:PointerEvent)=>{if(drag?.id===event.pointerId)drag=null;};
   renderer.domElement.addEventListener('pointerdown',down);renderer.domElement.addEventListener('pointermove',move);renderer.domElement.addEventListener('pointerup',up);renderer.domElement.addEventListener('pointercancel',up);renderer.domElement.addEventListener('lostpointercapture',up);
   const animate=(now:number)=>{
     const t=(now-start)/1000, controls=controller.current;
     if(!document.hidden && document.hasFocus() && visible && !contextLost && controls && (!controls.reduce||!renderedReduced||dirty) && now-lastDraw>=(software?52:29)){
       lastDraw=now;
       const m=controls.reduce?0:1;
       model.body.position.y=Math.sin(t*2.8)*.026*m;model.head.rotation.z=Math.sin(t*1.6)*.055*m;model.tail.rotation.y=Math.sin(t*2.1)*.17*m;
       model.left.rotation.z=-.30;model.right.rotation.z=.30;
       if(model.pose==='wave')model.right.rotation.z=(.30+1.35+Math.sin(t*5)*.25*m)*(m||.7);
       if(model.pose==='point'){model.right.rotation.z=1.9;model.head.rotation.y=.14}
       if(model.pose==='bow'){model.body.rotation.x=controls.reduce ? .22 :(Math.sin(t*2.5)+1)*.13}
       else model.body.rotation.x=0;
       if(model.pose==='snuggle')model.body.position.y=Math.max(0,Math.sin(t*4))*.13*m;
       if(model.pose==='present'){model.left.rotation.z=-1.13;model.right.rotation.z=1.13;model.head.rotation.y=Math.sin(t*2)*.14*m;}
       if(model.pose==='sway'){model.body.rotation.z=Math.sin(t*2.7)*.12*m;model.left.rotation.z=-.8;model.right.rotation.z=.8;}
       else model.body.rotation.z=0;
       if(model.pose==='cheer'){model.left.rotation.z=-2.15;model.right.rotation.z=2.15;model.body.position.y=Math.max(0,Math.sin(t*3.7))*.19*m;}
       if(drag?.started||now<handTurnUntil||dirty) model.root.rotation.y=manual;
       else if(model.pose==='twirl'&&controls.spin&&m)model.root.rotation.y=manual+t*1.4;
       else model.root.rotation.y=manual+(controls.spin?Math.sin(t*1.1)*.8*m:-.17+Math.sin(t*.65)*.16*m);
       const blink=t%4.7<.10 && m;
       model.eyes.forEach(eye=>eye.scale.y=blink ? .14 : 1);
       render();renderedReduced=controls.reduce;dirty=false;
     }else if(controls&&!controls.reduce){renderedReduced=false;}
     frame=requestAnimationFrame(animate);
   };frame=requestAnimationFrame(animate);setUsable(true);
   return()=>{controller.current=null;cancelAnimationFrame(frame);observer?.disconnect();intersection?.disconnect();renderer.domElement.removeEventListener('pointerdown',down);renderer.domElement.removeEventListener('pointermove',move);renderer.domElement.removeEventListener('pointerup',up);renderer.domElement.removeEventListener('pointercancel',up);renderer.domElement.removeEventListener('lostpointercapture',up);renderer.domElement.removeEventListener('webglcontextlost',lost);renderer.domElement.removeEventListener('webglcontextrestored',restored);dispose(scene);renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();};
 },[]);
 const key=items.join('|');
 useEffect(()=>{controller.current?.replace(items)},[key]);
 useEffect(()=>{if(controller.current){controller.current.spin=spinning;controller.current.reduce=reducedMotion}},[spinning,reducedMotion,usable]);
 useEffect(()=>{onAvailable?.(usable)},[usable,onAvailable]);
 return <div className="couture-model" role="group" aria-label="Custom critter preview" onKeyDown={event=>{
    if(!usable||event.ctrlKey||event.altKey||event.metaKey||event.defaultPrevented)return;
    if(matchesKey('moveLeft',event.code)||matchesKey('moveRight',event.code)){
     event.preventDefault();event.stopPropagation();
     controller.current?.rotate(matchesKey('moveLeft',event.code)?-Math.PI/8:Math.PI/8);
    }
  }}>
    {!usable&&<div className="couture-portrait-fallback"><CritterPortrait items={items}/></div>}
    <div className="couture-webgl" ref={host}/>
    {usable&&<div className="couture-turn-controls" aria-label="Rotate outfit"><button type="button" aria-label="Turn critter left" onClick={()=>controller.current?.rotate(-Math.PI/4)}>↶</button><button type="button" aria-label="Turn critter right" onClick={()=>controller.current?.rotate(Math.PI/4)}>↷</button></div>}
 </div>;
}
