import { collectibleXAt, platformXAt, type HopCourse, type HopPlatform, type HopRunner } from "./cloudhopPhysics";

type Ctx = CanvasRenderingContext2D;
type Palette = { body: string; shade: string; light: string; scarf: string };
export const HOP_SKINS: Record<string, {name:string; palette:Palette}> = {
  russet:{name:"Kip",palette:{body:"#ee9251",shade:"#b75441",light:"#fff2cf",scarf:"#2b8296"}},
  mint:{name:"Mochi",palette:{body:"#81c6b1",shade:"#368b87",light:"#eff9d9",scarf:"#d87562"}},
  lilac:{name:"Nova",palette:{body:"#b69bdc",shade:"#8065b5",light:"#fff2df",scarf:"#e7a83c"}},
};
const clamp=(v:number,min:number,max:number)=>Math.min(max,Math.max(min,v));
const spriteRatio=()=>typeof window!=="undefined"&&window.matchMedia?.("(pointer: coarse)")?.matches?1.45:1.75;
type Sprite={canvas:HTMLCanvasElement;x:number;y:number;width:number;height:number};
function makeSprite(x:number,y:number,width:number,height:number,ratio:number,paint:(ctx:Ctx)=>void):Sprite|null{
  if(typeof document==="undefined")return null;
  const canvas=document.createElement("canvas");
  canvas.width=Math.ceil(width*ratio);canvas.height=Math.ceil(height*ratio);
  const q=canvas.getContext("2d");
  if(!q)return null;
  q.setTransform(ratio,0,0,ratio,-x*ratio,-y*ratio);
  paint(q);
  return {canvas,x,y,width:canvas.width/ratio,height:canvas.height/ratio};
}
function blit(ctx:Ctx,s:Sprite){ctx.drawImage(s.canvas,s.x,s.y,s.width,s.height);}
function shape(ctx:Ctx, d:string, fill:string|CanvasGradient, stroke?:string, width=1) {
  const path=new Path2D(d);ctx.fillStyle=fill;ctx.fill(path);
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.lineJoin="round";ctx.stroke(path);}
}
function ellipse(ctx:Ctx,x:number,y:number,rx:number,ry:number,fill:string|CanvasGradient,angle=0) {
  ctx.beginPath();ctx.ellipse(x,y,rx,ry,angle,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
}
function line(ctx:Ctx,d:string,color:string,w=1) {
  ctx.strokeStyle=color;ctx.lineWidth=w;ctx.lineCap="round";ctx.lineJoin="round";ctx.stroke(new Path2D(d));
}
function gradient(ctx:Ctx,x1:number,y1:number,x2:number,y2:number,stops:[number,string][]) {
  const g=ctx.createLinearGradient(x1,y1,x2,y2);stops.forEach(([p,c])=>g.addColorStop(p,c));return g;
}
function rnd(a:number,b:number) {
  // Stable visual noise, independent of the gameplay RNG/replay.
  const v=Math.sin(a*123.34+b*456.21)*43758.5453;return v-Math.floor(v);
}
function star(ctx:Ctx,x:number,y:number,r:number,t:number,enabled:boolean) {
  const pulse=enabled?1+Math.sin(t*.085+x*.02)*.09:1;
  r*=pulse;
  ctx.save();ctx.translate(x,y);
  const glow=ctx.createRadialGradient(0,0,0,0,0,r*2.4);
  glow.addColorStop(0,"rgba(255,239,160,.38)");glow.addColorStop(1,"rgba(255,238,153,0)");
  ellipse(ctx,0,0,r*2.4,r*2.4,glow);
  const points:string[]=[];
  for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,sz=i%2?r*.48:r;points.push((Math.cos(a)*sz).toFixed(2)+","+(Math.sin(a)*sz).toFixed(2));}
  shape(ctx,"M"+points.join(" L")+" Z",gradient(ctx,0,-r,0,r,[[0,"#fff7bc"],[.55,"#ffdf73"],[1,"#edaf44"]]),"#c88437",1.4);
  shape(ctx,"M -2 -7 L 2 -10 L 5 -3 L 0 -1 Z","#fffde1");
  ctx.restore();
}

// Coins are solid, bright, outlined pickups, never a thin spinning sliver.
// The drawn radius matches the larger authoritative collection envelope.
function drawCollectibleVector(ctx:Ctx,x:number,y:number,kind:string,t:number,reduced:boolean) {
  const gem=kind==="gem",r=gem?22:18;
  const pulse=reduced?0:Math.sin(t*.085+x*.018);
  ctx.save();ctx.translate(x,y);
  const glow=ctx.createRadialGradient(0,0,2,0,0,r+12);
  glow.addColorStop(0,gem?"rgba(112,251,255,.48)":"rgba(255,222,94,.55)");
  glow.addColorStop(1,"rgba(255,231,146,0)");
  ellipse(ctx,0,0,r+12,r+12,glow);
  if(gem){
    shape(ctx,"M0 -23 L19 -9 L22 5 L0 23 L-22 5 L-19 -9 Z",
      gradient(ctx,-13,-21,15,20,[[0,"#f2fffe"],[.37,"#78f4ec"],[1,"#2877c0"]]),"#184a72",2.5);
    shape(ctx,"M0 -22 L8 -5 L0 20 L-9 -5Z","#b5ffef");
    shape(ctx,"M-19 -9 L-9 -5 L0 -22 Z","#fff");
    line(ctx,"M-21 5 H21 M0 -22 L8 -5 L0 20","#2cabc2",1.5);
  }else{
    ellipse(ctx,1,2,r+2,r+2,"#915220");
    ellipse(ctx,-1,-1,r,r,gradient(ctx,-r,-r,r,r,[[0,"#fff7a7"],[.45,"#ffd347"],[1,"#e58b1f"]]));
    ctx.beginPath();ctx.arc(-1,-1,r-4,0,Math.PI*2);ctx.lineWidth=2;ctx.strokeStyle="#b46522";ctx.stroke();
    ctx.beginPath();ctx.arc(-1,-2,r-2,Math.PI,Math.PI*1.77);ctx.strokeStyle="#fffac6";ctx.lineWidth=2.5;ctx.stroke();
    const pts=Array.from({length:10},(_,i)=>{
      const a=-Math.PI/2+i*Math.PI/5,sz=i%2?4.8:10;return (Math.cos(a)*sz).toFixed(1)+","+(Math.sin(a)*sz).toFixed(1);
    });
    shape(ctx,"M"+pts.join(" L")+" Z","#fff4a3","#bd7521",1.1);
  }
  if(!reduced){
    ctx.globalAlpha=.5+pulse*.25;
    const shine=r+4;shape(ctx,`M${shine-4} -${shine} l4 -5 l4 5 l-4 5Z`,"#fffdf0");
  }
  ctx.restore();
}
const collectibleSprites=new Map<string,Sprite>();
function collectibleSprite(kind:string){
  const type=kind==="gem"?"gem":"coin";
  let sprite=collectibleSprites.get(type);
  if(!sprite){
    sprite=makeSprite(-38,-38,76,76,spriteRatio(),ctx=>drawCollectibleVector(ctx,0,0,type,0,true))??undefined;
    if(sprite)collectibleSprites.set(type,sprite);
  }
  return sprite;
}
function collectible(ctx:Ctx,x:number,y:number,kind:string,t:number,reduced:boolean){
  const sprite=collectibleSprite(kind);
  if(!sprite){drawCollectibleVector(ctx,x,y,kind,t,reduced);return;}
  ctx.save();ctx.translate(x,y);
  const pulse=reduced?1:1+Math.sin(t*.085+x*.018)*.035;
  ctx.scale(pulse,pulse);blit(ctx,sprite);ctx.restore();
}
type Burst={x:number;y:number;at:number;kind:"coin"|"gem"|"flag"|"landing"|"fall";label?:string};
type VisualState={mask:number;points:number;cp:number;deaths:number;ground:boolean;events:Burst[];land:number};
const visualState=new WeakMap<HopRunner,VisualState>();
function feedback(c:HopCourse,s:HopRunner,t:number){
  let v=visualState.get(s);
  if(!v){v={mask:0,points:0,cp:0,deaths:0,ground:true,events:[],land:-100};visualState.set(s,v);}
  if(s.stars!==v.mask){
    const gained=s.stars&~v.mask;
    c.stars.forEach((coin,i)=>{
      if(gained&(1<<i))v!.events.push({x:collectibleXAt(c,coin,s.tick),y:coin.y,at:t,kind:coin.kind==="gem"?"gem":"coin"});
    });
    const delta=s.rewardPoints-v.points;
    if(delta>0)v.events.push({x:s.x,y:s.y-74,at:t,kind:s.combo>=3?"gem":"coin",label:`+${delta}${s.combo>=3?"  CHAIN":""}`});
    v.mask=s.stars;v.points=s.rewardPoints;
  }
  if(s.cp!==v.cp){
    v.events.push({x:s.x,y:s.y-85,at:t,kind:"flag",label:"FLAG SAVED"});v.cp=s.cp;
  }
  if(s.deaths!==v.deaths){
    v.events.push({x:s.x,y:s.y-50,at:t,kind:"fall",label:"BACK ON TRACK"});v.deaths=s.deaths;
  }
  if(s.ground&&!v.ground){v.events.push({x:s.x,y:s.y-6,at:t,kind:"landing"});v.land=t;}
  v.ground=s.ground;
  if(v.events.length){v.events=v.events.filter(e=>t-e.at<34);if(v.events.length>20)v.events=v.events.slice(-20);}
  return v;
}
// Feedback is also a sprite, not freshly stroked text and 7 particle
// ellipses per pickup per frame. Labels are small, bounded and evicted.
const labelSprites=new Map<string,Sprite>();
const burstSprites=new Map<string,Sprite>();
function labelSprite(kind:Burst["kind"],label:string){
  const key=kind+":"+label;
  let sprite=labelSprites.get(key);
  if(!sprite){
    const fontSize=kind==="flag"?12:15;
    const width=Math.ceil(label.length*fontSize*.68+18);
    sprite=makeSprite(-width/2,-14,width,28,1.6,q=>{
      q.font=`800 ${fontSize}px system-ui`;q.textAlign="center";q.textBaseline="middle";
      q.strokeStyle="#213949";q.lineWidth=4;q.lineJoin="round";q.strokeText(label,0,0);
      q.fillStyle=kind==="gem"?"#bafff0":"#fff1a3";q.fillText(label,0,0);
    })??undefined;
    if(sprite){if(labelSprites.size>=32)labelSprites.delete(labelSprites.keys().next().value!);labelSprites.set(key,sprite);}
  }
  return sprite;
}
function burstSprite(kind:Burst["kind"]){
  let sprite=burstSprites.get(kind);
  if(!sprite){
    sprite=makeSprite(-18,-18,36,36,1.5,q=>{
      const color=kind==="gem"?"#99fff6":kind==="landing"?"#f2e8cd":"#ffdc67";
      if(kind!=="landing"){
        q.beginPath();q.arc(0,0,12,0,Math.PI*2);q.strokeStyle=color;q.lineWidth=2.1;q.stroke();
      }
      for(let j=0;j<7;j++){
        const angle=j*Math.PI*2/7,spread=kind==="landing"?6:12;
        ellipse(q,Math.cos(angle)*spread,Math.sin(angle)*spread*(kind==="landing"?.28:1),2.3,1.9,color,angle);
      }
    })??undefined;
    if(sprite)burstSprites.set(kind,sprite);
  }
  return sprite;
}
function drawFeedback(ctx:Ctx,v:VisualState,t:number,reduced:boolean){
  for(const e of v.events){
    const age=t-e.at,fade=1-age/34;
    ctx.save();ctx.translate(e.x,e.y);
    if(e.label){
      const sprite=labelSprite(e.kind,e.label);
      const yy=reduced?-9:-age*.75;
      ctx.globalAlpha=reduced?1:Math.min(1,fade*2);ctx.translate(0,yy);
      if(sprite)blit(ctx,sprite);
      else {ctx.font="800 13px system-ui";ctx.textAlign="center";ctx.fillStyle="#fff1a3";ctx.fillText(e.label,0,0);}
    }else if(!reduced){
      ctx.globalAlpha=fade;
      const sprite=burstSprite(e.kind),base=e.kind==="landing"?6:12;
      const scale=1+age*.9/base;
      ctx.scale(scale,scale);if(sprite)blit(ctx,sprite);
    }
    ctx.restore();
  }
}

function drawCloudVector(ctx:Ctx,x:number,y:number,scale:number,alpha:number) {
  ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);ctx.globalAlpha=alpha;
  const g=gradient(ctx,0,-44,0,18,[[0,"#fff8e4"],[1,"#c6d9e4"]]);
  shape(ctx,"M-77 12 C-99 -4 -64 -26 -43 -16 C-39 -42 -8 -48 9 -29 C24 -38 45 -23 43 -10 C77 -16 92 10 67 21 C38 31 -40 29 -77 12Z",g);
  ctx.restore();
}

let cloudSprite:Sprite|null=null;
function cloud(ctx:Ctx,x:number,y:number,scale:number,alpha:number){
  cloudSprite??=makeSprite(-103,-49,203,87,1.4,q=>drawCloudVector(q,0,0,1,1));
  if(!cloudSprite){drawCloudVector(ctx,x,y,scale,alpha);return;}
  ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);ctx.globalAlpha=alpha;blit(ctx,cloudSprite);ctx.restore();
}
function drawPlatform(ctx:Ctx,p:HopPlatform,index:number,t:number,reduced:boolean,reached=false) {
  const {x,y,width:w}=p;const h=92+(index%3)*10;
  ctx.save();ctx.translate(x,y);
  if(p.kind==="bonus"||p.kind==="ferry"){
    const moving=p.kind==="ferry";
    const g=gradient(ctx,0,0,w,46,[[0,"#c5fff1"],[.32,"#6fc9d4"],[1,"#3a638d"]]);
    shape(ctx,`M0 0 H${w} L${w-7} 15 L${w*.7} 35 L${w*.5} 43 L${w*.22} 29 L8 16Z`,g,"#28516f",1.8);
    shape(ctx,`M1 -1 H${w-1} L${w-8} -7 H8Z`,"#e5fbcc","#60aaa9",1.3);
    line(ctx,`M6 0 H${w-6}`,"#fff9bb",3);
    shape(ctx,`M${w*.28} 14 l9 13 l12 -16 l-4 14 l-14 11Z`,"#8be0d2","#356f90",1);
    if(moving){
      line(ctx,`M${w*.28} 9 l-8 7 l8 7 M${w*.72} 9 l8 7 l-8 7`,"#eaffb6",2.5);
    }else{
      line(ctx,`M${w*.27} -1 l4 -8 l6 5 M${w*.76} -2 l-4 -10 l-6 6`,"#79c7bb",2);
    }
    ctx.restore();return;
  }
  // Layered sculpted island, with a bevel giving the exact flat top a
  // visible, unmistakable collision edge. Decorations sit behind the runner.
  const rock=gradient(ctx,0,0,w,h,[[0,"#a49a80"],[.45,"#796e79"],[1,"#39465f"]]);
  const ridge=`M0 1 L${w} 1 L${w-9} 21 L${w-24} 48 L${w*.74} ${h*.82} L${w*.58} ${h+8} L${w*.43} ${h-3} L${w*.29} ${h*.74} L18 32 Z`;
  shape(ctx,ridge,rock,"#536070",1.6);
  shape(ctx,`M4 10 L${w*.22} 8 L${w*.27} 35 L${w*.43} ${h-3} L${w*.29} ${h*.74} L18 32 Z`,"#a29980");
  shape(ctx,`M${w*.46} 8 L${w*.6} 10 L${w*.58} ${h+8} L${w*.43} ${h-3} L${w*.38} 41 Z`,"#626476");
  shape(ctx,`M${w*.78} 8 L${w-4} 8 L${w-24} 48 L${w*.74} ${h*.82} L${w*.67} 53 Z`,"#535c73");
  for(let j=0;j<5;j++){
    const ox=12+rnd(index+1,j)*Math.max(10,w-32),oy=18+rnd(index+3,j)*38;
    line(ctx,`M${ox} ${oy} l 9 12 l -2 10`,"rgba(39,60,67,.2)",1.3);
  }
  // Grass and the upper ridge. The greenery is drawn as a hand-built
  // vector silhouette instead of a repetitive sprite/texture.
  let d=`M0 1 H${w} V13`;
  for(let j=Math.floor(w/12);j>=0;j--){const ox=Math.min(w,j*12),oy=12+rnd(index+19,j)*9;d+=` L${ox+4} ${oy} L${ox} 12`;}
  d+=" L0 8Z";
  const grass=gradient(ctx,0,0,0,25,[[0,"#c3df86"],[.35,"#7aaf63"],[1,"#478764"]]);
  shape(ctx,d,grass);
  line(ctx,`M2 1 H${w-2}`,"#eff3bc",2.6);
  shape(ctx,`M2 2 L${w-2} 2 L${w-9} -6 L12 -6 Z`,"#a9ce78");
  // Moss, grasses, leaf vines and accent flowers.
  for(let j=0;j<Math.floor(w/26);j++){
    const ox=11+j*26+rnd(index,j)*7;
    ellipse(ctx,ox,6,9,3,"rgba(54,123,78,.23)");
    if(j%3===0){
      line(ctx,`M${ox} 0 q -3 -5 -6 -7 M${ox} 0 q 1 -5 4 -8`,"#527d4c",1.6);
    }
  }
  for(let j=0;j<Math.floor(w/100)+1;j++){
    const ox=7+j*84+rnd(index+4,j)*13;
    if(ox>w-15)continue;
    line(ctx,`M${ox} 19 Q ${ox+5} 33 ${ox-3} 50`,"#628957",2.4);
    for(let k=0;k<4;k++){
      const oy=25+k*7;ellipse(ctx,ox+(k%2?3:-4),oy,5,2.7,"#749e5d",k%2?-1:1);
    }
    if(index%3===0) {
      line(ctx,`M${ox+19} -2 l -2 -11`,"#52834b",1.8);
      for(let k=0;k<5;k++) {
        const a=k*Math.PI*2/5;ellipse(ctx,ox+17+Math.cos(a)*3,-15+Math.sin(a)*3,3,2.6,"#f4a1a0",a);
      }
      ellipse(ctx,ox+17,-15,2,2,"#ffe8a5");
    }
  }
  if(p.kind==="spring"){
    const mx=w*.52;
    shape(ctx,`M${mx-18} -1 H${mx+18} L${mx+15} -8 H${mx-15}Z`,"#466b79","#d0f6ee",1);
    line(ctx,`M${mx-9} -9 l18 -4 l-18 -4 l18 -4 l-18 -4`,"#e9b86c",3);
    shape(ctx,`M${mx-22} -26 H${mx+22} L${mx+18} -31 H${mx-18} Z`,"#f3d07b","#9f6949",1.5);
    shape(ctx,`M${mx-6} -38 l6 -7 l6 7 Z`,"#fff9b7");
  }
  if(p.kind==="wind"){
    for(let j=0;j<3;j++) {
      const sh=reduced?0:Math.sin(t*.05+j)*14;
      const ox=w*.25+j*24+sh,oy=-63-j*15;
      line(ctx,`M${ox-22} ${oy} Q${ox-1} ${oy-8} ${ox+20} ${oy} M${ox+15} ${oy-5} l6 5 l-6 5`,"rgba(200,248,242,.8)",2);
    }
  }
  if(p.checkpoint){
    const px=36;
    line(ctx,`M${px} 0 V-77`,"#4a5a5d",4);
    line(ctx,`M${px+1} -5 V-75`,"#f2d49b",1);
    ellipse(ctx,px,-79,4,4,"#ffd77e");
    const sway=reduced?0:Math.sin(t*.12+index)*3;
    shape(ctx,`M${px+1} -74 Q${px+20} ${-80+sway} ${px+42} -69 L${px+34} -55 Q${px+19} ${-60+sway} ${px+1} -55 Z`,reached?"#b4e574":"#ed9a52",reached?"#4f9665":"#a65f46",1);
    shape(ctx,`M${px+10} -69 l8 1 l1 -7 l6 7 l8 0 l-6 5 l1 7 l-6 -4 l-6 3 l1 -6Z`,"#fff1b7");
  }
  if(p.kind==="start"){
    shape(ctx,"M24 -1 L25 -40 H28 L31 -1 Z","#91724f");
    shape(ctx,"M6 -45 L52 -45 L65 -34 L52 -24 L6 -24 Z","#f0c887","#8d694e",1.8);
    ctx.font="800 10px system-ui";ctx.fillStyle="#5e533f";ctx.fillText("GO",20,-31);
    line(ctx,"M40 -34 H53 M48 -39 l5 5 l-5 5","#5e533f",1.5);
  }
  if(p.kind==="finish"){
    // A distinct goal silhouette, lit with the same warm star palette.
    const fx=190;
    const g=gradient(ctx,fx-49,-110,fx+49,0,[[0,"#e1b56c"],[.5,"#fff2ac"],[1,"#ae8254"]]);
    shape(ctx,`M${fx-52} 0 V-63 Q${fx-52} -112 ${fx} -112 Q${fx+52} -112 ${fx+52} -63 V0 H${fx+34} V-62 Q${fx+34} -93 ${fx} -93 Q${fx-34} -93 ${fx-34} -62 V0Z`,g,"#7f6b58",2.2);
    shape(ctx,`M${fx-33} -73 Q${fx} -101 ${fx+33} -73 L${fx+27} -51 L${fx-27} -51 Z`,"#2f6579","#d3d8a0",1.5);
    ctx.font="800 10px system-ui";ctx.fillStyle="#fff1b2";ctx.textAlign="center";ctx.fillText("SUMMIT",fx,-62);ctx.textAlign="left";
    star(ctx,fx,-119,12,t,!reduced);
  }
  ctx.restore();
}

// Cache every terrain tile, including the previously expensive wind/flag/
// finish/ferry paths. The ferry still moves according to authoritative tick;
// checkpoint flags use a second cached color state. Static vector geometry
// is never reconstructed on the hot animation path.
const terrainCache=new WeakMap<HopPlatform,Map<boolean,Sprite>>();
function terrainSprite(p:HopPlatform,index:number,reached:boolean){
  const state=p.checkpoint&&reached;
  let variants=terrainCache.get(p);
  if(!variants){variants=new Map();terrainCache.set(p,variants);}
  let cached=variants.get(state);
  if(!cached){
    const pad=16,above=p.kind==="finish"?155:86,h=p.kind==="finish"?310:232;
    cached=makeSprite(p.x-pad,p.y-above,p.width+pad*2,h,Math.min(1.65,spriteRatio()),
      q=>drawPlatform(q,p,index,0,true,state))??undefined;
    if(cached)variants.set(state,cached);
  }
  return cached;
}
function drawIsland(ctx:Ctx,p:HopPlatform,index:number,t:number,reduced:boolean,tick:number,reached:boolean) {
  const tile=terrainSprite(p,index,reached);
  if(!tile){drawPlatform(ctx,p.drift?{...p,x:platformXAt(p,tick)}:p,index,t,reduced,reached);return;}
  const offset=platformXAt(p,tick)-p.x;
  ctx.drawImage(tile.canvas,tile.x+offset,tile.y,tile.width,tile.height);
}
function drawRunnerVector(ctx:Ctx, s:HopRunner, facing:number, skin:string, animationTick:number, reduced:boolean, ghost=false,landAge=100) {
  const p=HOP_SKINS[skin]?.palette??HOP_SKINS.russet.palette;
  ctx.save();ctx.translate(s.x,s.y);
  if(ghost)ctx.globalAlpha=.28;
  if(s.ground){
    ellipse(ctx,1,1,27,5,"rgba(30,61,66,.24)");
  }
  const squash=!reduced&&landAge>=0&&landAge<8?Math.sin((8-landAge)*Math.PI/16)*.14:0;
  ctx.scale(facing*(1+squash),1-squash);
  const walk=s.ground&&Math.abs(s.vx)>1&&!reduced;
  const gait=walk?Math.sin(animationTick*.38):0;
  const bob=walk?-Math.abs(gait)*4:(!s.ground?-1:0);
  const jumpPose=!s.ground;
  if(s.dash&&!reduced){
    for(let i=0;i<3;i++) line(ctx,`M${-31-i*9} ${-24+i*8} L${-54-i*12} ${-24+i*8}`,"rgba(255,245,194,.85)",2.1);
  }
  ctx.translate(0,bob);
  ctx.rotate(s.dash?.15:jumpPose?-.08:walk?.05:0);
  // Tail follows the motion with a rounded tip and pale stripe.
  const sway=reduced?0:Math.sin(animationTick*.17)*5;
  const bodyG=gradient(ctx,-12,-47,20,-7,[[0,p.light],[.18,p.body],[1,p.shade]]);
  shape(ctx,`M-9 -16 C-27 -9 -41 ${-23+sway} -36 ${-43+sway} C-19 ${-38+sway} -12 -29 -7 -22 Z`,bodyG,"#604f58",1.6);
  shape(ctx,`M-36 ${-43+sway} C-40 ${-31+sway} -35 ${-26+sway} -29 ${-25+sway} C-25 ${-30+sway} -24 ${-34+sway} -25 ${-37+sway} Z`,p.light);
  // Boots and limbs animate independently rather than cycling a bitmap.
  const back=jumpPose?3:gait*7, front=jumpPose?-3:-gait*8;
  shape(ctx,`M-13 -16 Q-12 -9 ${-13+back} -3 L${-20+back} -1 Q${-24+back} 1 ${-10+back} 2 L${-5+back} -5 L-5 -16 Z`,"#445c69","#344958",1.2);
  shape(ctx,"M-14 -31 Q-4 -42 10 -30 Q19 -20 12 -8 Q-2 1 -15 -11 Z",bodyG,"#714f53",1.6);
  // Satchel shoulder strap and rounded pack.
  shape(ctx,"M-15 -35 Q-25 -35 -23 -20 L-20 -13 Q-13 -10 -11 -17 L-9 -31Z","#4a8491","#315e70",1.5);
  line(ctx,"M-13 -33 L3 -13","#c7ae72",3.4);
  shape(ctx,"M-11 -12 Q-6 -14 -2 -12 L3 -6 Q4 -2 -2 0 H-13 Q-17 -2 -11 -6Z","#d8a960","#795e54",1.3);
  shape(ctx,`M4 -17 Q5 -10 ${4+front} -4 L${13+front} -2 Q${17+front} 1 ${11+front} 3 L${1+front} 3 L${-1+front} -6 L-2 -16 Z`,"#556e78","#344958",1.4);
  line(ctx,`M${4+front} -3 h7`,"#9cb2ad",1);
  // Head silhouette: a compact, original sky-fox with expressive ears,
  // cream muzzle, star-shaped cheek accents and a flowing travel scarf.
  shape(ctx,"M-16 -44 Q-25 -59 -18 -72 Q-5 -69 1 -57 Q9 -65 22 -66 Q24 -51 17 -45 Q23 -35 10 -30 Q-5 -29 -15 -37 Z",bodyG,"#624950",1.65);
  shape(ctx,"M-17 -67 Q-9 -64 -5 -56 L-16 -56Z","#e8a9a2");
  shape(ctx,"M12 -57 L20 -63 L19 -52Z","#edb3a0");
  shape(ctx,"M-14 -40 Q-3 -46 2 -38 Q12 -45 20 -37 Q14 -28 2 -30 Q-10 -31 -14 -40Z",p.light);
  ellipse(ctx,9,-46,4.1,6.7,"#fcf4d7",.06);
  const blink=!reduced&&animationTick%187>179;
  ellipse(ctx,10,-44,2.7,blink?.9:4.1,"#354454");
  if(!blink)ellipse(ctx,10.8,-46.3,.9,1.4,"#fffdf3");
  ellipse(ctx,20,-36,4,2.6,"#6d4752");
  line(ctx,"M17 -33 q -3 4 -8 3","#805a58",1.15);
  ellipse(ctx,-2,-37,3.2,1.9,"#e3a396",-.2);
  // Scarf flutters with velocity; no motion preference still has a pose.
  shape(ctx,`M-13 -33 Q-22 -35 -34 ${-32+sway} L-40 ${-24+sway} Q-26 -20 -12 -27 Z`,p.scarf,"#345967",1.4);
  shape(ctx,"M-13 -34 Q-1 -30 13 -33 L11 -26 Q-2 -22 -15 -27Z",p.scarf,"#3a5964",1.4);
  line(ctx,"M-10 -29 Q1 -26 10 -29","rgba(255,255,255,.35)",1);
  // Near arm. Hand swings opposite the nearest foot.
  const arm=jumpPose?5:gait*7;
  shape(ctx,`M7 -26 Q${15+arm} -26 ${13+arm} -15 Q${10+arm} -10 ${7+arm} -16 L2 -23Z`,p.body,"#805254",1.2);
  ctx.restore();
}

// A small runtime pose atlas preserves the original animated fox rather
// than allocating dozens of SVG path strings/gradients each animation frame.
// Keep only the selected skin's atlas and prewarm in short idle chunks.
type RunnerPose="idle"|"walk"|"air"|"dash";
let atlasSkin="";
const runnerSprites=new Map<string,Sprite>();
const poseCount:Record<RunnerPose,number>={idle:8,walk:12,air:6,dash:6};
function runnerSprite(skin:string,mode:RunnerPose,phase:number,reduced:boolean){
  if(atlasSkin!==skin){runnerSprites.clear();atlasSkin=skin;}
  const key=mode+":"+phase+":"+Number(reduced);
  let sprite=runnerSprites.get(key);
  if(!sprite){
    const ground=mode==="idle"||mode==="walk",vx=mode==="walk"?6:0;
    const t=mode==="walk"?phase*Math.PI*2/(.38*poseCount.walk):phase*Math.PI*2/(.17*poseCount[mode]);
    const model={x:0,y:0,ground,vx,dash:mode==="dash"?1:0} as HopRunner;
    sprite=makeSprite(-96,-84,136,96,spriteRatio(),q=>drawRunnerVector(q,model,1,skin,t,reduced,false,100))??undefined;
    if(sprite)runnerSprites.set(key,sprite);
  }
  return sprite;
}
function drawRunner(ctx:Ctx,s:HopRunner,facing:number,skin:string,t:number,reduced:boolean,ghost=false,landAge=100,x=s.x,y=s.y){
  const mode:RunnerPose=s.dash?"dash":!s.ground?"air":Math.abs(s.vx)>1?"walk":"idle";
  const phase=reduced?0:Math.floor(t*(mode==="walk"?.38:.17)*poseCount[mode]/(Math.PI*2))%poseCount[mode];
  const sprite=runnerSprite(skin,mode,phase,reduced);
  if(!sprite){drawRunnerVector(ctx,s,facing,skin,t,reduced,ghost,landAge);return;}
  ctx.save();ctx.translate(x,y);
  if(ghost)ctx.globalAlpha=.28;
  const squash=!reduced&&landAge>=0&&landAge<8?Math.sin((8-landAge)*Math.PI/16)*.14:0;
  ctx.scale(facing*(1+squash),1-squash);blit(ctx,sprite);ctx.restore();
}
// Call from the ready screen. Idle tasks avoid per-platform compilation
// spikes in the middle of a live run; all caches stay bounded by one course
// and one character skin. The fallback works outside Chromium too.
export function prepareHopArt(course:HopCourse,skin:string,reduced:boolean){
  const jobs:(()=>unknown)[]=[()=>collectibleSprite("coin"),()=>collectibleSprite("gem"),
    ()=>{cloudSprite??=makeSprite(-103,-49,203,87,1.4,q=>drawCloudVector(q,0,0,1,1));}];
  course.platforms.forEach((p,i)=>{jobs.push(()=>terrainSprite(p,i,false));if(p.checkpoint)jobs.push(()=>terrainSprite(p,i,true));});
  (Object.keys(poseCount) as RunnerPose[]).forEach(mode=>{
    for(let phase=0;phase<(reduced?1:poseCount[mode]);phase++)jobs.push(()=>runnerSprite(skin,mode,phase,reduced));
  });
  let handle=0,cancelled=false;
  const run=(deadline?:IdleDeadline)=>{
    let count=0;
    while(!cancelled&&jobs.length&&count<3&&(count===0||!deadline||deadline.timeRemaining()>3)){jobs.shift()?.();count++;}
    if(!cancelled&&jobs.length)schedule();
  };
  const schedule=()=>{
    if(typeof window.requestIdleCallback==="function")handle=window.requestIdleCallback(run,{timeout:1000});
    else handle=window.setTimeout(()=>run(),16);
  };
  schedule();
  return()=>{cancelled=true;if(typeof window.cancelIdleCallback==="function")window.cancelIdleCallback(handle);else window.clearTimeout(handle);};
}
export interface HopDrawOptions {
  image: HTMLImageElement | null;
  viewport: {width:number;height:number};
  camera: number; cameraY:number; facing: number; skin: string; reducedMotion: boolean;
  ghost?:HopRunner; animTick:number;
  transparentSky?:boolean; renderPose?:{x:number;y:number};
}
export function drawHop(ctx:Ctx, c:HopCourse, s:HopRunner, opt:HopDrawOptions) {
  const W=opt.viewport.width,H=opt.viewport.height;
  const t=opt.reducedMotion?0:opt.animTick;
  ctx.clearRect(0,0,W,H);
  if(!opt.transparentSky){
  ctx.fillStyle=gradient(ctx,0,0,0,H,[[0,"#70adc8"],[.68,"#d2d4d3"],[1,"#e8c3a7"]]);ctx.fillRect(0,0,W,H);
  if(opt.image?.complete && opt.image.naturalWidth>0) {
    const img=opt.image;
    // Cover crop with bounded parallax, no image seams while travelling.
    const ratio=Math.max(W/img.naturalWidth,H/img.naturalHeight);
    const sampleW=W/ratio*.93,sampleH=H/ratio*.93;
    const excess=Math.max(0,img.naturalWidth-sampleW);
    const sx=excess*clamp(opt.camera/Math.max(c.length-W,1),0,1);
    const sy=(img.naturalHeight-sampleH)*.5;
    ctx.drawImage(img,sx,sy,sampleW,sampleH,0,0,W,H);
  }
  if(c.theme==="twilight") {
    ctx.fillStyle="rgba(74,63,122,.08)";ctx.fillRect(0,0,W,H);
  } else if(c.theme==="daylight") {
    ctx.fillStyle="rgba(153,209,216,.03)";ctx.fillRect(0,0,W,H);
  }
  ctx.fillStyle=gradient(ctx,0,120,0,H,[[0,"rgba(225,234,222,0)"],[.7,"rgba(207,218,219,.08)"],[1,"rgba(152,164,190,.55)"]]);
  ctx.fillRect(0,0,W,H);
  }
  for(let i=0;i<4;i++) {
    const x=((i*330+180-opt.camera*.17+t*.14)%(W+360)+(W+360))%(W+360)-130;
    cloud(ctx,x,H*.85+i%2*60,.9+i%2*.3,.25);
  }
  ctx.save();ctx.translate(-opt.camera,-opt.cameraY);
  c.platforms.forEach((p,i)=>{
    const px=platformXAt(p,s.tick);
    if(px+p.width>=opt.camera-70&&px<=opt.camera+W+70)drawIsland(ctx,p,i,t,opt.reducedMotion,s.tick,(p.gate??99)<=s.checkpointCount);
  });
  c.stars.forEach((a,i)=>{
    const x=collectibleXAt(c,a,s.tick);
    if(!(s.stars&(1<<i))&&x>=opt.camera-45&&x<opt.camera+W+45)collectible(ctx,x,a.y,a.kind,t,opt.reducedMotion);
  });
  if(opt.ghost&&Math.abs(opt.ghost.x-s.x)<W*.8)drawRunner(ctx,opt.ghost,opt.ghost.vx<0?-1:1,opt.skin,t,opt.reducedMotion,true);
  const visual=feedback(c,s,opt.animTick);
  drawRunner(ctx,s,opt.facing,opt.skin,t,opt.reducedMotion,false,opt.animTick-visual.land,opt.renderPose?.x,opt.renderPose?.y);
  drawFeedback(ctx,visual,opt.animTick,opt.reducedMotion);
  ctx.restore();
}
