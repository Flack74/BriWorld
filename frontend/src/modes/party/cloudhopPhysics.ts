// Keep integer operations exactly in step with backend/internal/party/cloudhop_crew.go.
// A player's result is authoritative only when the server validates the replay.
export const HOP_HZ = 60;
export const MAX_HOP_TICKS = 1800;
export const HOP_LEFT = 1, HOP_RIGHT = 2, HOP_JUMP = 4, HOP_DASH = 8;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
export interface HopPlatform { x: number; y: number; width: number; kind: string; checkpoint: boolean }
export interface HopStar { x: number; y: number }
export interface HopCourse { name: string; theme: string; platforms: HopPlatform[]; stars: HopStar[]; length: number; finishX: number }
export interface HopRunner {
  x: number; y: number; vx: number; vy: number; tick: number; cp: number;
  checkpointCount: number; coyote: number; buffer: number; dash: number;
  deaths: number; prev: number; groundIndex: number; ground: boolean;
  canDash: boolean; finish: boolean; stars: number;
}

const clamp = (a: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, a));
export function startHop(c: HopCourse): HopRunner {
  return {x:55,y:c.platforms[0].y,vx:0,vy:0,tick:0,cp:0,checkpointCount:0,coyote:5,buffer:0,dash:0,
    deaths:0,prev:0,groundIndex:0,ground:true,canDash:true,finish:false,stars:0};
}
export function stepHop(c: HopCourse, s: HopRunner, mask: number) {
  if (s.finish || s.tick >= MAX_HOP_TICKS) return;
  s.tick++;
  const jumpEdge = !!(mask & HOP_JUMP) && !(s.prev & HOP_JUMP);
  const dashEdge = !!(mask & HOP_DASH) && !(s.prev & HOP_DASH);
  s.prev = mask;
  let dir = 0;
  if (mask & HOP_LEFT) dir--;
  if (mask & HOP_RIGHT) dir++;
  if (jumpEdge) s.buffer=7; else if (s.buffer>0) s.buffer--;
  const wasGround=s.ground;
  if (wasGround) {s.coyote=5;s.canDash=true;} else if (s.coyote>0) s.coyote--;
  if (s.buffer>0 && s.coyote>0) {
    s.vy=-16;
    if (s.groundIndex>=0 && c.platforms[s.groundIndex].kind==="spring" && wasGround) s.vy=-20;
    s.ground=false; s.coyote=0; s.buffer=0;
  }
  if (dashEdge && !wasGround && s.canDash && dir!==0) {
    s.dash=11; s.canDash=false; s.vx=dir*11;
  }
  if (s.dash>0) {
    s.dash--; s.vx=(s.vx<0?-1:1)*11; s.vy=clamp(s.vy,-4,4);
  } else {
    const target=dir*6;
    if (s.vx<target) s.vx=Math.min(s.vx+2,target);
    if (s.vx>target) s.vx=Math.max(s.vx-2,target);
    s.vy=clamp(s.vy+1,-24,18);
  }
  let gust=0;
  if (!s.ground && dir!==0) {
    for (const p of c.platforms) {
      if (p.kind==="wind" && s.x>=p.x-100 && s.x<p.x+p.width && s.y>p.y-150) {gust=1;break;}
    }
  }
  const oldY=s.y;
  s.x=clamp(s.x+s.vx+gust,14,c.length-14);
  s.y+=s.vy;
  s.ground=false; s.groundIndex=-1;
  if (s.vy>=0) {
    for (let i=0;i<c.platforms.length;i++) {
      const p=c.platforms[i];
      if (s.x+9>p.x && s.x-9<p.x+p.width && oldY<=p.y && s.y>=p.y) {
        s.y=p.y; s.vy=0; s.ground=true; s.groundIndex=i; s.canDash=true; s.dash=0;
        if (p.checkpoint && i>s.cp) {s.cp=i;s.checkpointCount=Math.floor(i/4);}
        break;
      }
    }
  }
  c.stars.forEach((star,i)=>{
    if (!(s.stars&(1<<i))&&Math.abs(s.x-star.x)<25&&Math.abs(s.y-24-star.y)<28) s.stars|=1<<i;
  });
  if (s.y>590) {
    s.deaths++;
    const p=c.platforms[s.cp]; s.x=p.x+45;s.y=p.y;
    s.vx=0;s.vy=0;s.dash=0;s.buffer=0;s.ground=true;s.canDash=true;s.coyote=5;s.groundIndex=s.cp;
  }
  if (s.x>=c.finishX && s.ground && s.groundIndex===c.platforms.length-1 && s.checkpointCount===3) s.finish=true;
}
export function starCount(bits: number) {
  let n=0; while(bits!==0) {n+=bits&1;bits>>>=1;} return n;
}
export function hopPoints(s: HopRunner) {
  return s.checkpointCount*20+starCount(s.stars)*5+(s.finish?70+Math.floor((MAX_HOP_TICKS-s.tick)/24):0);
}
export function encodeHopReplay(masks: readonly number[]): string[] {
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
  // The generic socket protocol permits 12 entries of up to 160 chars.
  // Genuine runs usually encode to a few dozen pairs. If frantic inputs
  // produce a huge replay, let the player retry rather than send a bad one.
  if(encoded.length>12*160) throw new Error("Too many direction changes. Start another run.");
  return encoded.match(/.{1,160}/g)??[];
}
export function decodeHopReplay(segments: readonly string[]): number[] {
  if(!segments.length||segments.length>12) throw new Error("Invalid replay");
  const masks:number[]=[];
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
