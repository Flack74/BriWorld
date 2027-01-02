import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export interface TumblewoodSceneProps {
 board:string[]; guideTiles:number[]; reachable:number[]; accessible:number[]; selected:number|null;
 marker:number|null; markerComplete:boolean; pendingCell:number|null; size:number; weather:string; guests:{id:string;animal:string;happy?:boolean}[]; revealing:boolean;
 rotation:number; reducedMotion:boolean; onSelect:(cell:number)=>void; onUnavailable:()=>void;
}

const square = new RoundedBoxGeometry(.992,.12,.992,2,.035);
const pathSquare = new THREE.BoxGeometry(.35,.025,.35);
const pathStrip = new THREE.BoxGeometry(.35,.025,.68);
function material(color:number, roughness=.86) { return new THREE.MeshStandardMaterial({color,roughness}); }
const themes:Record<string,{sky:number; grass:number; lit:number; ground:number; ambient:number; sun:number;sunIntensity:number;atmosphere:string}> = {
 morning:{sky:0xc7dce5,grass:0x81aa68,lit:0xe8f3b0,ground:0x9c704a,ambient:0xc5e9ff,sun:0xffe9b3,sunIntensity:2.35,atmosphere:"morning"},
 sunset:{sky:0xf0c3a0,grass:0x83aa70,lit:0xe7e69f,ground:0x9c704a,ambient:0xe3bbbf,sun:0xffddc1,sunIntensity:2.55,atmosphere:"sunset"},
 "spring-rain":{sky:0xafbbc6,grass:0x72a27d,lit:0xbdd8a0,ground:0x886f56,ambient:0xbad3de,sun:0xf5eacb,sunIntensity:1.7,atmosphere:"rain"},
 starlight:{sky:0x394c6a,grass:0x6da589,lit:0xb9e2c1,ground:0x665e58,ambient:0xa4b6ef,sun:0xcad9ff,sunIntensity:2.1,atmosphere:"night"},
 "golden-hour":{sky:0xe1d2ac,grass:0x88b274,lit:0xe9e6a3,ground:0x986b44,ambient:0xe3d8bd,sun:0xffe9be,sunIntensity:2.5,atmosphere:"golden"},
};
const palette = {darkSoil:0x624431, midSoil:0xb17d55, moss:0x80955a, grass:0x99b16f, cream:0xe9cd9b, pebble:0xc6beac, dark:0x394d43};
const baseMaterial=material(palette.midSoil), darkMaterial=material(palette.darkSoil);
const pathMaterial=material(palette.cream), pebbleMaterial=material(palette.pebble);
const grassTrim=material(0x779c62);
const edgeGeometry=new THREE.SphereGeometry(.07,7,5);
const roundShadow = new THREE.CircleGeometry(.30,20);
const shadowMaterial = new THREE.MeshBasicMaterial({color:0x364838,opacity:.17,transparent:true,depthWrite:false});
const cloudMaterial=new THREE.MeshBasicMaterial({color:0xfff7df,transparent:true,opacity:.42,depthWrite:false});
const cloudGeo=new THREE.SphereGeometry(1,12,8);

const coord = (i:number,size:number) => new THREE.Vector3(i%size-(size-1)/2,0,Math.floor(i/size)-(size-1)/2);
function neighbors(cell:number,size:number):number[]{
  const result:number[]=[];
  if(cell%size>0)result.push(cell-1);
  if(cell%size<size-1)result.push(cell+1);
  if(cell>=size)result.push(cell-size);
  if(cell<size*(size-1))result.push(cell+size);
  return result;
}
function blobShadow(x:number,z:number,scale=1){
 const obj=new THREE.Mesh(roundShadow,shadowMaterial);obj.rotation.x=-Math.PI/2;obj.position.set(x,.069,z);obj.scale.setScalar(scale);return obj;
}
function tileColor(i:number,size:number,grass:number){
 const col=new THREE.Color(grass);
 // Seeded organic hue and brightness differences, not a rigid chessboard.
 const n=Math.sin(i*12.9898+4.1)*43758.5453;
 const f=n-Math.floor(n);
 return col.offsetHSL((f-.5)*.028,(f-.5)*.07,(f-.5)*.035);
}
function cloud(x:number,y:number,z:number,scale:number){
 const group=new THREE.Group();group.position.set(x,y,z);group.scale.setScalar(scale);
 for(const [ox,oy,oz,sx,sy,sz] of [[0,0,0,1,.33,.7],[-.67,.1,0,.64,.36,.5],[.66,.17,.04,.72,.37,.55],[.08,.28,.02,.64,.43,.63]]){
  const m=new THREE.Mesh(cloudGeo,cloudMaterial);m.position.set(ox,oy,oz);m.scale.set(sx,sy,sz);group.add(m);
 }
 return group;
}
function disposeObjects(root:THREE.Object3D){
 const geo=new Set<THREE.BufferGeometry>(), mats=new Set<THREE.Material>();
 root.traverse(n=>{if(n instanceof THREE.Mesh){geo.add(n.geometry);(Array.isArray(n.material)?n.material:[n.material]).forEach(m=>mats.add(m));}});
 // These assets are intentionally cached at module scope; other instances may be using them.
 const sharedGeometry=new Set<THREE.BufferGeometry>([square,pathSquare,pathStrip,edgeGeometry,roundShadow,cloudGeo]);
 const sharedMaterial=new Set<THREE.Material>([baseMaterial,darkMaterial,pathMaterial,pebbleMaterial,grassTrim,shadowMaterial,cloudMaterial]);
 for(const g of geo)if(!sharedGeometry.has(g))g.dispose();
 for(const m of mats)if(!sharedMaterial.has(m))m.dispose();
}

export function TumblewoodScene(props:TumblewoodSceneProps){
 const host=useRef<HTMLDivElement>(null);
 const live=useRef(props);live.current=props;
 const refresh=useRef<()=>void>(()=>{});
 const [loaded,setLoaded]=useState(false);
 const [notice,setNotice]=useState("");
 const visualKey=props.board.join(",")+"|"+props.reachable.join(",")+"|"+props.guideTiles.join(",")+"|"+props.accessible.join(",")+"|"+props.weather+"|"+props.selected+"|"+props.marker+"|"+props.markerComplete+"|"+props.pendingCell+"|"+props.rotation+"|"+props.revealing+"|"+props.guests.map(g=>g.id+String(g.happy)).join(",")+"|"+props.reducedMotion;
 useEffect(()=>{refresh.current()},[visualKey]);
 useEffect(()=>{
  const el=host.current;if(!el)return;
  if(typeof WebGLRenderingContext==="undefined"){live.current.onUnavailable();return;}
  let renderer:THREE.WebGLRenderer;
  try{
   renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:"low-power"});
  }catch{live.current.onUnavailable();return;}
  let stopped=false;let frame=0;let observer:ResizeObserver|undefined;
  renderer.setClearColor(0x000000,0);renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.98;
  // Real GPUs render at the device pixel ratio cap; software WebGL gets
  // a lower refresh load so a CPU-only browser can still build a park.
  let software=false;
  try{
    const gl=renderer.getContext(),debug=gl.getExtension("WEBGL_debug_renderer_info");
    const info=debug?String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)):"";
    software=/swiftshader|llvmpipe|software|softpipe/i.test(info);
  }catch{/* privacy-restricted GPU details: adaptive frame budget still applies */}
  const touch=window.matchMedia?.("(pointer:coarse)")?.matches||navigator.maxTouchPoints>0;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,software?1:touch?1.25:1.5));
  el.appendChild(renderer.domElement);
  renderer.domElement.className="tumblewood-canvas";renderer.domElement.setAttribute("aria-hidden","true");
  const scene=new THREE.Scene(), camera=new THREE.OrthographicCamera(-4.8,4.8,4,-4,.1,80);
  const hemi=new THREE.HemisphereLight(0xe0f7ff,0x765b48,1.55),sun=new THREE.DirectionalLight(0xffe3b0,2.4);
  sun.position.set(-4,10,6);scene.add(hemi,sun);
  const island=new THREE.Group(), tileGroup=new THREE.Group(), propsGroup=new THREE.Group(), guestsGroup=new THREE.Group(), skyGroup=new THREE.Group(), landscape=new THREE.Group();
  island.add(tileGroup,propsGroup,guestsGroup,landscape);scene.add(island,skyGroup);
  const size=live.current.size||5;
  const soilGeometry = new RoundedBoxGeometry(size+.62,.64,size+.62,3,.22);
  const topGeometry = new RoundedBoxGeometry(size+.46,.27,size+.46,3,.16);
  const underGeometry = new RoundedBoxGeometry(size+.08,.34,size+.08,3,.17);
  const soil=new THREE.Mesh(soilGeometry,baseMaterial);soil.position.y=-.48;island.add(soil);
  const under=new THREE.Mesh(underGeometry,darkMaterial);under.position.y=-.76;island.add(under);
  const trim=new THREE.Mesh(topGeometry,grassTrim);trim.position.y=-.12;island.add(trim);
  const pier=new THREE.Mesh(new RoundedBoxGeometry(3.05,.17,.94,2,.04),baseMaterial);pier.position.set(0,-.035,size/2+.36);island.add(pier);
  const plankGeo=new THREE.BoxGeometry(.17,.028,.91);
  for(let j=0;j<17;j++){const plank=new THREE.Mesh(plankGeo,j%2?pathMaterial:pebbleMaterial);plank.position.set(-1.36+j*.17,.065,size/2+.36);island.add(plank);}
  // Repeating little stone/earth details along the exposed strata.
  for(let i=0;i<22;i++){
   const f=i/21,side=i%2;const rock=new THREE.Mesh(edgeGeometry,i%3===0?darkMaterial:pebbleMaterial);
   rock.position.set(side?size/2+.29:-size/2-.29,-.36-(i%4)*.09,-size/2+.25+(size-.5)*f);
   rock.scale.set(.65,.75,1.35);island.add(rock);
   const front=rock.clone();front.position.set(-size/2+.15+(size-.3)*f,-.38-(i%3)*.10,size/2+.29);island.add(front);
  }
  // A tiny procedural, single-shared turf texture creates hand-painted
  // mottling without external downloads or large texture memory.
  const turfCanvas=document.createElement("canvas");turfCanvas.width=96;turfCanvas.height=96;
  const turfCtx=turfCanvas.getContext("2d");
  let turfTexture:THREE.CanvasTexture|null=null;
  if(turfCtx){
    const d=turfCtx.createImageData(96,96);
    for(let y=0;y<96;y++)for(let x=0;x<96;x++){
      const f=Math.sin(x*.07)*Math.cos(y*.1)+Math.sin(x*.23+y*.16)*.35;
      const rnd=Math.sin(x*12.13+y*78.3)*43758.5453;
      const lum=Math.round(245+f*3+(rnd-Math.floor(rnd)-.5)*7);
      const j=(y*96+x)*4;d.data[j]=d.data[j+1]=d.data[j+2]=lum;d.data[j+3]=255;
    }
    turfCtx.putImageData(d,0,0);
    turfTexture=new THREE.CanvasTexture(turfCanvas);turfTexture.colorSpace=THREE.SRGBColorSpace; turfTexture.anisotropy=2;
  }
  const tiles:THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>[]=[];
  for(let i=0;i<size*size;i++){
   const m=material(palette.grass);if(turfTexture)m.map=turfTexture;const tile=new THREE.Mesh(square,m);const p=coord(i,size);
   tile.position.set(p.x,0,p.z);tile.userData.cell=i;tileGroup.add(tile);tiles.push(tile);
  }
  // Subtle grass sprigs give empty meadow cells character without impersonating
  // buildable habitats. Batched into one mesh, so decorative density is cheap.
  const bladeGeo=new THREE.ConeGeometry(.023,.105,4);
  const bladeMat=material(0x799e58);
  const blades=new THREE.InstancedMesh(bladeGeo,bladeMat,size*size*5);
  const bladeDummy=new THREE.Object3D();
  blades.instanceMatrix.setUsage(THREE.DynamicDrawUsage);island.add(blades);
  // Deliberately noninteractive foliage along the island's raised perimeter.
  // Low, clustered silhouettes keep all 25 build tiles unobstructed.
  const tuftGeo=new THREE.IcosahedronGeometry(1,1);
  const tuftMat=material(0xffffff);
  const decoCount=60;
  const tufts=new THREE.InstancedMesh(tuftGeo,tuftMat,decoCount);
  const budsGeo=new THREE.SphereGeometry(1,7,5);
  const budsMat=material(0xffffff);
  const buds=new THREE.InstancedMesh(budsGeo,budsMat,72);
  const decorDummy=new THREE.Object3D();
  let tuftsN=0,budsN=0;
  const leafColors=[0x759a60,0x8db071,0x658e5b,0xa0bb72,0x6a9e69];
  const bloomColors=[0xe5b9d0,0xe8ce80,0xe6dfd1,0xb2a1cd];
  for(let side=0;side<4;side++){
   for(let j=0;j<8;j++){
    const along=-2.25+j*.64;
    // Front centre remains an unobstructed entrance and pier.
    if(side===3&&Math.abs(along)<1.60)continue;
    const edge=2.63+.05*Math.sin(j*2.4+side);
    const x=side===0?-edge:side===1?edge:along;
    const z=side===2?-edge:side===3?edge:along;
    for(let k=0;k<2;k++){
      const a=j*1.9+k*2.1;
      decorDummy.position.set(x+Math.sin(a)*.055,.06+Math.abs(Math.sin(j))*.02,z+Math.cos(a)*.055);
      const v=.10+(j%3)*.014;
      decorDummy.scale.set(v,.065+(k%2)*.026,v*.83);decorDummy.rotation.set(.1,a,.1);decorDummy.updateMatrix();
      if(tuftsN<decoCount){tufts.setMatrixAt(tuftsN,decorDummy.matrix);tufts.setColorAt(tuftsN++,new THREE.Color(leafColors[(j+k+side)%leafColors.length]));}
      if(j%3!==1){
       for(let f=0;f<2;f++){
        const a2=a+f*2.7;decorDummy.position.set(x+Math.sin(a2)*.085,.142+f*.032,z+Math.cos(a2)*.085);
        decorDummy.scale.set(.025,.021,.025);decorDummy.rotation.set(0,0,0);decorDummy.updateMatrix();
        if(budsN<72){buds.setMatrixAt(budsN,decorDummy.matrix);buds.setColorAt(budsN++,new THREE.Color(bloomColors[(j+side+f)%4]));}
       }
      }
    }
   }
  }
  tufts.count=tuftsN;tufts.instanceMatrix.needsUpdate=true;if(tufts.instanceColor)tufts.instanceColor.needsUpdate=true;
  buds.count=budsN;buds.instanceMatrix.needsUpdate=true;if(buds.instanceColor)buds.instanceColor.needsUpdate=true;
  landscape.add(tufts,buds);
  // Small layered leaves decorate the outer soil strata, keeping the earth
  // cross-section from looking like a perfectly manufactured rectangle.
  const vineGeo=new THREE.SphereGeometry(1,7,5),vineMat=material(0x6e985d);
  const vines=new THREE.InstancedMesh(vineGeo,vineMat,25);let vineN=0;
  for(const [x,z,side] of [[-2.77,-1,0],[-2.77,1.7,0],[2.77,.6,1],[-1.9,2.77,3],[1.9,2.77,3]]){
    for(let k=0;k<5;k++){
      decorDummy.position.set(x+(side===3?Math.sin(k)*.055:0),-.15-k*.071,z+(side===3?0:Math.sin(k)*.056));
      decorDummy.scale.set(side===3?.07:.04,.074,side===3?.04:.075);decorDummy.rotation.set(0,0,k%2?.7:-.7);
      decorDummy.updateMatrix();vines.setMatrixAt(vineN++,decorDummy.matrix);
    }
  }
  vines.instanceMatrix.needsUpdate=true;landscape.add(vines);
  const rippleGeo=new THREE.RingGeometry(.07,.085,24);
  const rippleMat=new THREE.MeshBasicMaterial({color:0xe6fff2,transparent:true,opacity:.45,depthWrite:false});
  let ripples:THREE.Mesh[]=[];
  const heartShape=new THREE.Shape();
  heartShape.moveTo(0,-.12);heartShape.bezierCurveTo(-.20,.03,-.16,.20,-.04,.15);heartShape.bezierCurveTo(0,.12,.04,.15,.08,.16);heartShape.bezierCurveTo(.20,.17,.23,.03,0,-.12);
  const heartGeo=new THREE.ShapeGeometry(heartShape,12),heartMat=new THREE.MeshBasicMaterial({color:0xf2a9bb,side:THREE.DoubleSide,transparent:true,opacity:.9,depthWrite:false});
  const selector=new THREE.Group();
  const selectionColor=new THREE.MeshBasicMaterial({color:0xefffa5});
  const selectEdge=new THREE.BoxGeometry(.94,.025,.027);
  for(let j=0;j<4;j++){const line=new THREE.Mesh(selectEdge,selectionColor);if(j%2){line.rotation.y=Math.PI/2;line.position.x=(j===1?.46:-.46)}else{line.position.z=j===0?.46:-.46}selector.add(line)}
  selector.position.y=.08;selector.visible=false;island.add(selector);
  const markerMaterial=new THREE.MeshBasicMaterial({color:0xffc95e,side:THREE.DoubleSide});
  const markerMesh=new THREE.Mesh(new THREE.RingGeometry(.29,.35,4),markerMaterial);markerMesh.rotation.x=-Math.PI/2;markerMesh.rotation.z=Math.PI/4;markerMesh.visible=false;island.add(markerMesh);
  const skyClouds=[cloud(-6,-.25,-2,.85),cloud(6,.3,1,.9),cloud(-1,-1.8,6,1.05),cloud(1,1,-6,.72)];
  skyClouds.forEach(c=>skyGroup.add(c));
  // Seeded deterministic decorative rain / fireflies, separate from server state.
  const partGeo=new THREE.SphereGeometry(.028,6,4),partMat=new THREE.MeshBasicMaterial({color:0xe8efaa,transparent:true,opacity:.66,depthWrite:false});
  const particles=new THREE.InstancedMesh(partGeo,partMat,24),partDummy=new THREE.Object3D();
  const partData=Array.from({length:24},(_,i)=>({x:Math.sin(i*79.9)*3.8,z:Math.cos(i*41.1)*3.8,y:(i*1.7)%2.7}));
  particles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for(let i=0;i<24;i++){const p=partData[i];partDummy.position.set(p.x,p.y,p.z);partDummy.updateMatrix();particles.setMatrixAt(i,partDummy.matrix);}
  particles.instanceMatrix.needsUpdate=true;scene.add(particles);
  let models:THREE.Group|null=null;
  let previousBoard="",previousGuests="",previousWeather="",previousPaths="",lastRotation=live.current.rotation;
  let previousTileTypes:string[]=[];let loadedTileAssets=false;
  const cellProps:Record<number,THREE.Group>={},cellRipples:Record<number,THREE.Mesh[]>={};
  const pathLinks=new THREE.Group();propsGroup.add(pathLinks);
  let rotation=Math.PI/4+live.current.rotation*Math.PI/2, targetRotation=rotation;
  let lastTime=performance.now(),lastPaint=0,renderCost=0,dirty=true,width=0,height=0;
  const animalMeshes:{mesh:THREE.Object3D;path:number[];offset:number;heart?:THREE.Mesh;shadow:THREE.Mesh}[]=[];
  const fallbackAssets=new Map<string,THREE.Object3D>();
  function fallback(name:string){
   const old=fallbackAssets.get(name);if(old)return old.clone(true);
   const g=new THREE.Group();const sphere=(c:number,x:number,y:number,z:number,sx:number,sy:number,sz:number)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(1,10,7),material(c));m.position.set(x,y,z);m.scale.set(sx,sy,sz);g.add(m)};
   if(name==="tree"){const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.05,.08,.42,8),material(0x86583d));trunk.position.y=.22;g.add(trunk);sphere(0x63985d,0,.65,0,.32,.32,.29);sphere(0x94b374,-.12,.68,.13,.23,.24,.22);}
   else if(name==="pond"){sphere(0x68aeb6,0,.045,0,.34,.03,.27);}
   else if(name==="flowers"){for(let i=0;i<5;i++)sphere(i%2?0xe6bb79:0xb98ebe,Math.sin(i*1.3)*.2,.21,Math.cos(i*1.3)*.2,.07,.07,.07)}
   else if(name==="rock"){sphere(0xa5a799,0,.13,0,.27,.16,.24)}
   else if(name==="bench"||name==="kiosk"||name==="gate"){const box=new THREE.Mesh(new RoundedBoxGeometry(.58,.26,.3,2,.035),material(name==="kiosk"?0xc89352:0x967554));box.position.y=.17;g.add(box);}
   else{sphere(0xe1b27e,0,.34,0,.18,.18,.17);sphere(0x84a064,0,.12,0,.13,.15,.12);}
   fallbackAssets.set(name,g);return g.clone(true);
  }
  const cloneModel=(name:string)=>models?.getObjectByName(name)?.clone(true)??fallback(name);
  function fit(){
   const w=el.clientWidth,h=el.clientHeight;if(w<2||h<2)return;
   if(w===width&&h===height)return;width=w;height=h;
   renderer.setSize(w,h,false);dirty=true;
   const aspect=w/h,span=6.65;
   const halfY= Math.max(span/2,7.75/(aspect*2));
   camera.left=-halfY*aspect;camera.right=halfY*aspect;camera.top=halfY;camera.bottom=-halfY;camera.updateProjectionMatrix();
  }
  function updateCamera(a:number){const radius=9.7;camera.position.set(Math.cos(a)*radius,9.0,Math.sin(a)*radius);camera.lookAt(0,.16,0);camera.updateMatrixWorld();}
  function sync(){
   if(stopped)return;dirty=true;const next=live.current;
   if(previousWeather!==next.weather){previousWeather=next.weather;const theme=themes[next.weather]??themes.morning;hemi.color.setHex(theme.ambient);hemi.groundColor.setHex(theme.ground);sun.color.setHex(theme.sun);sun.intensity=theme.sunIntensity*.72;partMat.color.setHex(next.weather==="spring-rain"?0xc3e3ef:0xf1f0a1);particles.visible=true;partMat.opacity=next.weather==="starlight"?.75:next.weather==="spring-rain"?.55:.35;}
   const theme=themes[next.weather]??themes.morning;
   const accessible=new Set(next.accessible), reachable=new Set(next.reachable), guided=new Set(next.guideTiles);
   next.board.forEach((tile,i)=>{if(!tiles[i])return;const color=tileColor(i,size,theme.grass);if(tile==="path"&&reachable.has(i))color.setHex(0xb2c88d);if(accessible.has(i))color.lerp(new THREE.Color(theme.lit),.25);if(tile==="rock")color.multiplyScalar(.9);if(guided.has(i))color.lerp(new THREE.Color(accessible.has(i)?0x81e8ef:0x77bac9),accessible.has(i)?.8:.55);tiles[i].material.color.copy(color);});
   if(next.selected!=null&&tiles[next.selected]){selector.visible=true;selector.position.copy(coord(next.selected,size));selector.position.y=.077;}else selector.visible=false;
   selectionColor.color.setHex(next.pendingCell===next.selected&&next.pendingCell!=null?0xffcf81:0xefffa5);
   markerMesh.visible=next.marker!=null&&!!tiles[next.marker];
   if(markerMesh.visible&&next.marker!=null){markerMesh.position.copy(coord(next.marker,size));markerMesh.position.y=.105;markerMaterial.color.setHex(next.markerComplete?0xc7ff9b:0xffc95e)}
   const boardKey=next.board.join(",")+"|"+(models?"loaded":"fallback");
   if(previousBoard!==boardKey){
    previousBoard=boardKey;
    const upgraded=loadedTileAssets!==!!models;
    loadedTileAssets=!!models;
    let bladeCount=0;
    next.board.forEach((tile,i)=>{
      if(tile!=="grass")return;
      const p=coord(i,size);
      for(let k=0;k<5;k++){
        const a=i*2.399+k*1.8, offset=.31+(k%2)*.03;
        bladeDummy.position.set(p.x+Math.cos(a)*offset,.11,p.z+Math.sin(a)*offset);
        bladeDummy.rotation.set(.22*Math.sin(a),a,.2*Math.cos(a));
        bladeDummy.scale.set(1,.6+(k%3)*.2,1);bladeDummy.updateMatrix();
        blades.setMatrixAt(bladeCount++,bladeDummy.matrix);
      }
    });
    blades.count=bladeCount;blades.instanceMatrix.needsUpdate=true;
    next.board.forEach((tile,i)=>{
     // Preserve unaffected models when a ranger edits a single cell. Shared
     // GLB geometries/materials remain cached for the life of this scene.
     if(!upgraded&&previousTileTypes[i]===tile)return;
     if(cellProps[i]){propsGroup.remove(cellProps[i]);delete cellProps[i];}
     delete cellRipples[i];
     if(tile==="grass")return;
     const group=new THREE.Group();group.userData.cell=i;cellProps[i]=group;propsGroup.add(group);
     const pos=coord(i,size);
     if(tile==="path"){
      const centre=new THREE.Mesh(pathSquare,pathMaterial);centre.position.set(pos.x,.073,pos.z);group.add(centre);
     }else{
      const obj=cloneModel(tile);obj.position.set(pos.x,.061,pos.z);obj.userData.cell=i;
      // Face the entrance, with a slight variation between natural objects.
      if(["tree","flowers","rock","pond"].includes(tile))obj.rotation.y=(i*1.37)%Math.PI;
      group.add(blobShadow(pos.x,pos.z,tile==="tree"?1.15:.84),obj);
      if(tile==="pond"){
       const localRipples:THREE.Mesh[]=[];cellRipples[i]=localRipples;
       for(let k=0;k<2;k++){const ripple=new THREE.Mesh(rippleGeo,rippleMat);ripple.position.set(pos.x-.09+k*.12,.17,pos.z-.03);ripple.rotation.x=-Math.PI/2;group.add(ripple);localRipples.push(ripple);}
      }
     }
    });
    previousTileTypes=next.board.slice();
    ripples=Object.values(cellRipples).flat();
    const pathKey=next.board.map(v=>v==="path"||v==="gate"?v:"").join(",");
    if(previousPaths!==pathKey){
     previousPaths=pathKey;pathLinks.clear();
     next.board.forEach((tile,i)=>{
      if(tile!=="path")return;
      const pos=coord(i,size);
      for(const n of neighbors(i,size)){
       if(!["path","gate"].includes(next.board[n])||(next.board[n]==="path"&&n<i))continue;
       const dst=coord(n,size),strip=new THREE.Mesh(pathStrip,pathMaterial);
       strip.position.set((pos.x+dst.x)/2,.073,(pos.z+dst.z)/2);
       if(dst.x!==pos.x)strip.rotation.y=Math.PI/2;
       pathLinks.add(strip);
      }
     });
    }
   }
   const guestKey=next.guests.map(g=>g.id+(next.revealing?String(g.happy):"")).join(",")+"|"+next.revealing+"|"+(next.revealing?next.reachable.join(","):"waiting")+"|"+(models?"loaded":"fallback");
   if(previousGuests!==guestKey){
    previousGuests=guestKey;guestsGroup.clear();animalMeshes.length=0;
    const allowed=new Set(next.reachable),gate=size*size-3,visited=new Set<number>(),route:number[]=[];
    function tour(cell:number){
     visited.add(cell);route.push(cell);
     for(const n of neighbors(cell,size))if(allowed.has(n)&&!visited.has(n)){tour(n);route.push(cell);}
    }
    tour(gate);
    next.guests.forEach((g,i)=>{
      const mesh=cloneModel(g.id); const start=coord(route[i%route.length],size);
      mesh.position.set(start.x+(i-1)*.22,.085,start.z+.23);mesh.scale.setScalar(1.17);
      if(!next.revealing)mesh.position.set(-1.1+i*1.1,.10,size/2+.32);
      // Guests wander on paths during reveal. Preview characters wait just outside the gate.
      const shadow=blobShadow(mesh.position.x,mesh.position.z,.64);shadow.position.y=.098;guestsGroup.add(shadow,mesh);
      const heart=next.revealing&&g.happy?new THREE.Mesh(heartGeo,heartMat):undefined;
      if(heart){heart.position.copy(mesh.position);heart.position.y+=.96;heart.quaternion.copy(camera.quaternion);guestsGroup.add(heart)}
      animalMeshes.push({mesh,path:route,offset:i*Math.max(.9,route.length/3),heart,shadow});
    });
   }
   if(next.rotation!==lastRotation){targetRotation+=(next.rotation-lastRotation)*Math.PI/2;lastRotation=next.rotation;}
  }
  refresh.current=sync;
  try{
   const loader=new GLTFLoader();
   loader.load("/models/tumblewood/props.glb",g=>{
    if(stopped){disposeObjects(g.scene);return;}models=g.scene;previousBoard="";previousGuests="";sync();setLoaded(true);setNotice("");
   },undefined,()=>{if(!stopped){setLoaded(true);setNotice("Lightweight 3D models in use");}});
  }catch{setLoaded(true);setNotice("Lightweight 3D models in use");}
  // Start the scene immediately. Asset load replaces the small procedural placeholders.
  sync();fit();updateCamera(rotation);
  if(typeof ResizeObserver!=="undefined"){observer=new ResizeObserver(fit);observer.observe(el);}
  else window.addEventListener("resize",fit);
  const ray=new THREE.Raycaster();const pointer=new THREE.Vector2();let down:{x:number;y:number;id:number}|null=null;
  const onDown=(e:PointerEvent)=>{if(e.isPrimary&&e.button===0)down={x:e.clientX,y:e.clientY,id:e.pointerId};};
  const onUp=(e:PointerEvent)=>{
   if(!down||down.id!==e.pointerId||Math.hypot(down.x-e.clientX,down.y-e.clientY)>(e.pointerType==="touch"?14:12)){down=null;return;}
   down=null;const rect=renderer.domElement.getBoundingClientRect();
   pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);
   ray.setFromCamera(pointer,camera);const hits=ray.intersectObjects([...tiles,...propsGroup.children],true);
   for(const hit of hits){
    let obj:THREE.Object3D|null=hit.object;
    while(obj&&obj!==island){
      if(Number.isInteger(obj.userData.cell)){live.current.onSelect(obj.userData.cell as number);return;}
      obj=obj.parent;
    }
   }
  };
  const lost=()=>{if(!stopped)live.current.onUnavailable()};
  renderer.domElement.addEventListener("pointerdown",onDown);renderer.domElement.addEventListener("pointerup",onUp);renderer.domElement.addEventListener("pointercancel",()=>{down=null});renderer.domElement.addEventListener("webglcontextlost",lost);
  const animate=(now:number)=>{
   if(stopped)return;frame=requestAnimationFrame(animate);
   if(document.visibilityState==="hidden"){lastTime=now;return;}
   const delta=Math.min((now-lastTime)/1000,.05);lastTime=now;const t=now/1000;
   if(live.current.reducedMotion){rotation=targetRotation;}
   else {const d=targetRotation-rotation;rotation+=d*Math.min(1,delta*8);}
   updateCamera(rotation);
   for(let i=0;i<animalMeshes.length;i++){
     const entry=animalMeshes[i],reveal=live.current.revealing,mesh=entry.mesh;
     if(live.current.reducedMotion)continue;
     if(reveal){
       // Walk between connected neighbouring path cells only; disconnected sections never appear here.
       const route=entry.path;const phase=(t*.45+entry.offset)%(Math.max(route.length,1));
       const a=route[Math.floor(phase)%route.length], b=route[(Math.floor(phase)+1)%route.length];
       const ap=coord(a,size),bp=coord(b,size);
       const near=neighbors(a,size).includes(b);const frac=phase%1;const lerp=near?frac:0;
       mesh.position.set(THREE.MathUtils.lerp(ap.x,bp.x,lerp)+(i-1)*.12,.095+Math.abs(Math.sin(t*6+i))*.045,THREE.MathUtils.lerp(ap.z,bp.z,lerp)+.12);
       if(near)mesh.rotation.y=Math.atan2(bp.x-ap.x,bp.z-ap.z);
     }else{mesh.position.y=.10+Math.sin(t*2.2+i)*.013;mesh.rotation.z=Math.sin(t*1.8+i)*.04;}
     entry.shadow.position.x=mesh.position.x;entry.shadow.position.z=mesh.position.z;
     if(entry.heart){entry.heart.position.copy(mesh.position);entry.heart.position.y+=.98+Math.sin(t*2+i)*.035;entry.heart.quaternion.copy(camera.quaternion);entry.heart.scale.setScalar(.86+Math.sin(t*2.5+i)*.08);}
   }
   if(!live.current.reducedMotion){
    ripples.forEach((ring,i)=>ring.scale.setScalar(.55+((t*.55+i*.41)%1)*1.45));
    skyClouds.forEach((c,i)=>c.position.y+=Math.sin(t*.25+i)*delta*.04);
    partData.forEach((p,i)=>{partDummy.position.set(p.x+Math.sin(t*.5+i)*.2,p.y-(live.current.weather==="spring-rain"?(t*.8)%2.8:Math.sin(t+i)*.08),p.z);partDummy.updateMatrix();particles.setMatrixAt(i,partDummy.matrix);});
    particles.instanceMatrix.needsUpdate=true;
   }
   // Idle building uses a 30Hz cosmetic preview; the reveal can animate at
   // the browser refresh rate. Reduced motion only redraws after changes.
   const nominal=software?(live.current.revealing?70:95):(live.current.revealing?(touch?24:12):(touch?38:30));
   // After a slow frame leave the main thread breathing room for input.
   // Measure from render completion; a CPU frame that took 100ms must
   // not schedule another heavy draw immediately on the next rAF.
   const interval=Math.max(nominal,Math.min(180,renderCost*.9));
   if(dirty||!live.current.reducedMotion&&now-lastPaint>=interval){
    const began=performance.now();renderer.render(scene,camera);
    lastPaint=performance.now();renderCost=renderCost*.7+(lastPaint-began)*.3;dirty=false;
   }
  };
  frame=requestAnimationFrame(animate);
  return ()=>{
   stopped=true;cancelAnimationFrame(frame);observer?.disconnect();window.removeEventListener("resize",fit);refresh.current=()=>{};
   renderer.domElement.removeEventListener("pointerdown",onDown);renderer.domElement.removeEventListener("pointerup",onUp);renderer.domElement.removeEventListener("webglcontextlost",lost);
   if(renderer.domElement.parentNode===el)el.removeChild(renderer.domElement);
   disposeObjects(scene);rippleGeo.dispose();rippleMat.dispose();heartGeo.dispose();heartMat.dispose();turfTexture?.dispose();models&&disposeObjects(models);fallbackAssets.forEach(g=>disposeObjects(g));
   renderer.dispose();try{renderer.forceContextLoss()}catch{/* WebGL extension unavailable */}
  };
 },[props.size]);
 return <div className={"tumblewood-3d tumblewood-weather-"+props.weather}>
    <div className="tumblewood-clouds" aria-hidden="true"/>
    <div ref={host} className="tumblewood-webgl"/>
    {!loaded&&<span className="tumblewood-loading">Preparing the little woodland…</span>}
    {notice&&<span className="tumblewood-loading">{notice}</span>}
  </div>;
}
export default TumblewoodScene;
