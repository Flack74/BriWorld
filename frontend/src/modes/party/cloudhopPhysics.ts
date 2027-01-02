// Keep integer operations exactly in step with backend/internal/party/cloudhop_crew.go.
// A player's result is authoritative only when the server validates the replay.
export const HOP_HZ = 60;
export const MAX_HOP_TICKS = 1800;
export const HOP_LEFT = 1, HOP_RIGHT = 2, HOP_JUMP = 4, HOP_DASH = 8;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
export interface HopPlatform { x:number;y:number;width:number;kind:string;checkpoint:boolean;gate?:number;drift?:number;period?:number;offset?:number }
export interface HopStar { x:number;y:number;value:number;kind:string;anchor?:number }
export interface HopCourse { name:string;theme:string;routes:string[];platforms:HopPlatform[];stars:HopStar[];length:number;finishX:number }
export interface HopRunner {
  x:number;y:number;vx:number;vy:number;tick:number;cp:number;checkpointCount:number;coyote:number;buffer:number;dash:number;
  deaths:number;prev:number;groundIndex:number;facing:number;jumpAge:number;dashDirection:number;
  rewardPoints:number;combo:number;bestCombo:number;lastCoinTick:number;gems:number;
  ground:boolean;canDash:boolean;finish:boolean;stars:number;
}
const clamp=(a:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,a));
export function platformXAt(p:HopPlatform,tick:number) {
  if(!p.drift||!p.period||p.period<2)return p.x;
  const half=Math.floor(p.period/2),t=(tick+(p.offset??0))%p.period;
  if(t<half)return p.x-p.drift+Math.floor(2*p.drift*t/half);
  return p.x+p.drift-Math.floor(2*p.drift*(t-half)/(p.period-half));
}
export function collectibleXAt(c:HopCourse,a:HopStar,tick:number) {
  if(a.anchor&&a.anchor<=c.platforms.length){
    const p=c.platforms[a.anchor-1];return a.x+platformXAt(p,tick)-p.x;
  }
  return a.x;
}
export function startHop(c:HopCourse):HopRunner {
  return {x:55,y:c.platforms[0].y,vx:0,vy:0,tick:0,cp:0,checkpointCount:0,coyote:12,buffer:0,dash:0,
    deaths:0,prev:0,groundIndex:0,facing:1,jumpAge:0,dashDirection:0,rewardPoints:0,combo:0,bestCombo:0,lastCoinTick:-1000,gems:0,
    ground:true,canDash:true,finish:false,stars:0};
}
export function stepHop(c:HopCourse,s:HopRunner,mask:number) {
  if(s.finish||s.tick>=MAX_HOP_TICKS)return;
  s.tick++;
  const jumpEdge=!!(mask&HOP_JUMP)&&!(s.prev&HOP_JUMP);
  const dashEdge=!!(mask&HOP_DASH)&&!(s.prev&HOP_DASH);
  s.prev=mask;
  let dir=0;
  if(mask&HOP_LEFT)dir--;
  if(mask&HOP_RIGHT)dir++;
  if(dir!==0)s.facing=dir;
  if(jumpEdge)s.buffer=12;else if(s.buffer>0)s.buffer--;
  const wasGround=s.ground;
  if(wasGround){
    s.coyote=12;s.canDash=true;
    if(s.groundIndex>=0){
      const p=c.platforms[s.groundIndex];
      s.x+=platformXAt(p,s.tick)-platformXAt(p,s.tick-1);
    }
  }else if(s.coyote>0)s.coyote--;
  if(s.buffer>0&&s.coyote>0){
    s.vy=-18;
    if(s.groundIndex>=0&&c.platforms[s.groundIndex].kind==="spring"&&wasGround)s.vy=-21;
    s.ground=false;s.coyote=0;s.buffer=0;s.jumpAge=0;
  }
  if(!s.ground)s.jumpAge++;
  if(!s.ground&&!(mask&HOP_JUMP)&&s.jumpAge>=5&&s.vy< -12)s.vy=-12;
  if(dashEdge&&!s.ground&&s.canDash){
    s.dash=9;s.canDash=false;s.dashDirection=s.facing;s.vx=s.dashDirection*12;
  }
  if(s.dash>0){
    s.dash--;s.vx=s.dashDirection*12;
    if(s.vy>3)s.vy=3;else if(s.vy<0)s.vy++;
  }else{
    const target=dir*6;
    if(s.vx<target)s.vx=Math.min(s.vx+3,target);
    if(s.vx>target)s.vx=Math.max(s.vx-3,target);
    if(!((mask&HOP_JUMP)&&!s.ground&&s.vy>=-3&&s.vy<=3&&s.tick%2===0))s.vy=clamp(s.vy+1,-24,18);
  }
  let gust=0;
  if(!s.ground&&dir!==0)for(const p of c.platforms){
    if(p.kind==="wind"&&s.x>=p.x-100&&s.x<p.x+p.width&&s.y>p.y-160){gust=1;break;}
  }
  const oldY=s.y;
  s.x=clamp(s.x+s.vx+gust,14,c.length-14);s.y+=s.vy;
  s.ground=false;s.groundIndex=-1;
  if(s.vy>=0){
    let landing=-1;
    for(let i=0;i<c.platforms.length;i++){
      const p=c.platforms[i],px=platformXAt(p,s.tick);
      if(s.x+12>px&&s.x-12<px+p.width&&oldY<=p.y&&s.y>=p.y&&(landing<0||p.y<c.platforms[landing].y))landing=i;
    }
    if(landing>=0){
      const p=c.platforms[landing];s.y=p.y;s.vy=0;s.ground=true;s.groundIndex=landing;s.canDash=true;s.dash=0;s.jumpAge=0;
      if(p.checkpoint&&(p.gate??0)>s.checkpointCount){s.cp=landing;s.checkpointCount=p.gate??0;}
    }
  }
  if(s.tick-s.lastCoinTick>95)s.combo=0;
  c.stars.forEach((star,i)=>{
    const x=collectibleXAt(c,star,s.tick);
    if(!(s.stars&(1<<i))&&Math.abs(s.x-x)<=32&&Math.abs(s.y-27-star.y)<=34){
      s.stars|=1<<i;s.combo++;s.bestCombo=Math.max(s.bestCombo,s.combo);s.lastCoinTick=s.tick;
      let points=star.value>0?star.value:5;if(star.kind==="gem")s.gems++;
      if(s.combo>=3)points+=2;
      s.rewardPoints+=points;
    }
  });
  if(s.y>620){
    s.deaths++;const p=c.platforms[s.cp];s.x=p.x+45;s.y=p.y;
    s.vx=0;s.vy=0;s.dash=0;s.buffer=0;s.jumpAge=0;
    s.ground=true;s.canDash=true;s.coyote=12;s.groundIndex=s.cp;s.combo=0;s.lastCoinTick=-1000;
  }
  if(s.x>=c.finishX&&s.ground&&s.groundIndex===c.platforms.length-1&&s.checkpointCount===3)s.finish=true;
}
export function starCount(bits:number){let n=0;while(bits!==0){n+=bits&1;bits>>>=1;}return n;}
export function hopPoints(s:HopRunner){
  return s.checkpointCount*25+s.rewardPoints+(s.finish?85+Math.floor((MAX_HOP_TICKS-s.tick)/24):0);
}
export function encodeHopReplay(masks: readonly number[], packedSupported=false): string[] {
  if (!masks.length||masks.length>MAX_HOP_TICKS) throw new Error("Empty or oversized movement replay");
  let encoded="";
  for(let i=0;i<masks.length;) {
    const mask=masks[i];
    if (!Number.isInteger(mask)||mask<0||mask>15) throw new Error("Invalid movement");
    let n=1;
    while(i+n<masks.length&&n<64&&masks[i+n]===mask) n++;
    encoded+=ALPHABET[mask]+ALPHABET[n-1];
    i+=n;
  }
  // Preserve compact legacy RLE for most runs. A newly deployed server
  // advertises support for the packed fallback; old servers still receive
  // only the previous wire format during rolling frontend/backend updates.
  if(encoded.length>12*160) {
    if(!packedSupported)throw new Error("Too many direction changes for this server version. Try a new run.");
    encoded="~"+ALPHABET[Math.floor(masks.length/64)]+ALPHABET[masks.length%64];
    for(let i=0;i<masks.length;i+=3){
      const block=masks[i]*256+(masks[i+1]??0)*16+(masks[i+2]??0);
      encoded+=ALPHABET[Math.floor(block/64)]+ALPHABET[block%64];
    }
  }
  return encoded.match(/.{1,160}/g)??[];
}
export function decodeHopReplay(segments: readonly string[]): number[] {
  if(!segments.length||segments.length>12) throw new Error("Invalid replay");
  if(segments.some(s=>!s.length||s.length>160))throw new Error("Invalid replay");
  const masks:number[]=[];
  if(segments[0].startsWith("~")){
    const packed=segments.join("");
    const a=ALPHABET.indexOf(packed[1]??""),
      b=ALPHABET.indexOf(packed[2]??"");
    const ticks=a*64+b;
    if(packed.length<5||a<0||b<0||ticks<1||ticks>MAX_HOP_TICKS||packed.length!==3+2*Math.ceil(ticks/3))throw new Error("Invalid packed replay length");
    for(let i=3;i<packed.length;i+=2){
      const hi=ALPHABET.indexOf(packed[i]),lo=ALPHABET.indexOf(packed[i+1]);
      if(hi<0||lo<0)throw new Error("Invalid packed replay alphabet");
      const block=hi*64+lo;
      for(const shift of [8,4,0]){
        const mask=(block>>shift)&15;
        if(masks.length<ticks)masks.push(mask);
        else if(mask!==0)throw new Error("Invalid packed replay padding");
      }
    }
    return masks;
  }
  for(const s of segments) {
    if(!s.length||s.length>160||s.length%2) throw new Error("Invalid replay");
    for(let i=0;i<s.length;i+=2){
      const mask=ALPHABET.indexOf(s[i]),n=ALPHABET.indexOf(s[i+1])+1;
      if(mask<0||mask>15||n<1||masks.length+n>MAX_HOP_TICKS) throw new Error("Invalid replay");
      for(let j=0;j<n;j++)masks.push(mask);
    }
  }
  return masks;
}
