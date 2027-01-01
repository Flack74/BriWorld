import { HopCourse, HopPlatform, HopRunner } from "./cloudhopPhysics";

type Ctx = CanvasRenderingContext2D;
type Palette = { body: string; shade: string; light: string; scarf: string };
export const HOP_SKINS: Record<string, {name:string; palette:Palette}> = {
  russet:{name:"Kip",palette:{body:"#ee9251",shade:"#b75441",light:"#fff2cf",scarf:"#2b8296"}},
  mint:{name:"Mochi",palette:{body:"#81c6b1",shade:"#368b87",light:"#eff9d9",scarf:"#d87562"}},
  lilac:{name:"Nova",palette:{body:"#b69bdc",shade:"#8065b5",light:"#fff2df",scarf:"#e7a83c"}},
};
const clamp=(v:number,min:number,max:number)=>Math.min(max,Math.max(min,v));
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

function cloud(ctx:Ctx,x:number,y:number,scale:number,alpha:number) {
  ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);ctx.globalAlpha=alpha;
  const g=gradient(ctx,0,-44,0,18,[[0,"#fff8e4"],[1,"#c6d9e4"]]);
  shape(ctx,"M-77 12 C-99 -4 -64 -26 -43 -16 C-39 -42 -8 -48 9 -29 C24 -38 45 -23 43 -10 C77 -16 92 10 67 21 C38 31 -40 29 -77 12Z",g);
  ctx.restore();
}

function drawPlatform(ctx:Ctx,p:HopPlatform,index:number,t:number,reduced:boolean) {
  const {x,y,width:w}=p;const h=92+(index%3)*10;
  ctx.save();ctx.translate(x,y);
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
    shape(ctx,`M${px+1} -74 Q${px+20} ${-80+sway} ${px+42} -69 L${px+34} -55 Q${px+19} ${-60+sway} ${px+1} -55 Z`,"#ed9a52","#a65f46",1);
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

// Keep stable terrain in an offscreen vector-rendered atlas. Animated
// wind/checkpoint/finish props still render at the native frame resolution.
// This makes the software renderer and mobile GPU paths far less allocation
// heavy without shipping a giant texture atlas or sacrificing crisp edges.
const terrainCache=new WeakMap<HopPlatform,HTMLCanvasElement>();
function drawIsland(ctx:Ctx,p:HopPlatform,index:number,t:number,reduced:boolean) {
  if(p.checkpoint||p.kind==="wind"||p.kind==="finish"){
    drawPlatform(ctx,p,index,t,reduced);return;
  }
  let tile=terrainCache.get(p);
  const pad=16,above=86,h=232,ratio=1.8;
  if(!tile && typeof document!=="undefined"){
    tile=document.createElement("canvas");
    tile.width=Math.ceil((p.width+pad*2)*ratio);tile.height=Math.ceil(h*ratio);
    const q=tile.getContext("2d");
    if(q){
      q.setTransform(ratio,0,0,ratio,ratio*(pad-p.x),ratio*(above-p.y));
      drawPlatform(q,p,index,0,true);terrainCache.set(p,tile);
    }else tile=undefined;
  }
  if(tile) ctx.drawImage(tile,p.x-pad,p.y-above,tile.width/ratio,tile.height/ratio);
  else drawPlatform(ctx,p,index,t,reduced);
}
function drawRunner(ctx:Ctx, s:HopRunner, facing:number, skin:string, animationTick:number, reduced:boolean, ghost=false) {
  const p=HOP_SKINS[skin]?.palette??HOP_SKINS.russet.palette;
  ctx.save();ctx.translate(s.x,s.y);
  if(ghost)ctx.globalAlpha=.28;
  if(s.ground){
    ellipse(ctx,1,1,27,5,"rgba(30,61,66,.24)");
  }
  ctx.scale(facing,1);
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

export interface HopDrawOptions {
  image: HTMLImageElement | null;
  viewport: {width:number;height:number};
  camera: number; facing: number; skin: string; reducedMotion: boolean;
  ghost?:HopRunner; animTick:number;
}
export function drawHop(ctx:Ctx, c:HopCourse, s:HopRunner, opt:HopDrawOptions) {
  const W=opt.viewport.width,H=opt.viewport.height;
  const t=opt.reducedMotion?0:opt.animTick;
  ctx.clearRect(0,0,W,H);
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
    ctx.fillStyle="rgba(74,63,122,.29)";ctx.fillRect(0,0,W,H);
  } else if(c.theme==="daylight") {
    ctx.fillStyle="rgba(153,209,216,.09)";ctx.fillRect(0,0,W,H);
  }
  ctx.fillStyle=gradient(ctx,0,120,0,H,[[0,"rgba(225,234,222,0)"],[.7,"rgba(207,218,219,.08)"],[1,"rgba(152,164,190,.55)"]]);
  ctx.fillRect(0,0,W,H);
  for(let i=0;i<4;i++) {
    const x=((i*330+180-opt.camera*.17+t*.14)%(W+360)+(W+360))%(W+360)-130;
    cloud(ctx,x,448+i%2*60,.9+i%2*.3,.45);
  }
  ctx.save();ctx.translate(-opt.camera,0);
  c.platforms.forEach((p,i)=>{if(p.x+p.width>=opt.camera-70&&p.x<=opt.camera+W+70)drawIsland(ctx,p,i,t,opt.reducedMotion);});
  c.stars.forEach((a,i)=>{
    if(!(s.stars&(1<<i)) && a.x>=opt.camera-30&&a.x<opt.camera+W+30)star(ctx,a.x,a.y+(opt.reducedMotion?0:Math.sin(t*.09+i)*2.5),10,t,!opt.reducedMotion);
  });
  if(opt.ghost && Math.abs(opt.ghost.x-s.x)<W*.8)drawRunner(ctx,opt.ghost,opt.ghost.vx<0?-1:1,opt.skin,t,opt.reducedMotion,true);
  drawRunner(ctx,s,opt.facing,opt.skin,t,opt.reducedMotion);
  ctx.restore();
}
