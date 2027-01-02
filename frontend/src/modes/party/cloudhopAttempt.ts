import {decodeHopReplay,encodeHopReplay,startHop,stepHop,hopPoints,MAX_HOP_TICKS,type HopCourse,type HopRunner} from "./cloudhopPhysics";

export interface HopAttempt {runner:HopRunner;masks:number[]}
export const HOP_RESUME_STORAGE="bw.cloudhop.resume.v1";
const TTL=3*60*1000;
type Stored={v:1;key:string;at:number;current:string[];best?:string[]};
export function betterHop(a:HopAttempt|null,b:HopAttempt|null){
  if(!a)return b;if(!b)return a;
  const ap=hopPoints(a.runner),bp=hopPoints(b.runner);
  if(ap!==bp)return bp>ap?b:a;
  if(a.runner.finish!==b.runner.finish)return b.runner.finish?b:a;
  if(a.runner.finish&&b.runner.finish)return b.runner.tick<a.runner.tick?b:a;
  // Equal partial scores: preserve the farther state, not a short attempt
  // that stopped earlier at the same score. It is only a local preference;
  // the authoritative server always replays the selected input.
  return b.runner.checkpointCount>a.runner.checkpointCount||
    (b.runner.checkpointCount===a.runner.checkpointCount&&b.runner.x>a.runner.x)?b:a;
}
export function replayAttempt(course:HopCourse,encoded:readonly string[]):HopAttempt|null{
  try{
    const masks=decodeHopReplay(encoded),runner=startHop(course);
    for(const mask of masks){
      if(runner.finish||runner.tick>=MAX_HOP_TICKS)return null;
      stepHop(course,runner,mask);
    }
    return {masks,runner};
  }catch{return null;}
}
export function readHopResume(storage:Pick<Storage,"getItem">,key:string,course:HopCourse,now=Date.now()){
  if(!key)return null;
  try{
    const raw=storage.getItem(HOP_RESUME_STORAGE);
    if(!raw||raw.length>5000)return null;
    const parsed=JSON.parse(raw) as Stored;
    if(parsed.v!==1||parsed.key!==key||typeof parsed.at!=="number"||parsed.at>now+1000||now-parsed.at>TTL||!Array.isArray(parsed.current))return null;
    const current=replayAttempt(course,parsed.current);
    if(!current)return null;
    const older=Array.isArray(parsed.best)?replayAttempt(course,parsed.best):null;
    return {current,best:betterHop(current,older)};
  }catch{return null;}
}
export function saveHopResume(storage:Pick<Storage,"setItem">,key:string,current:HopAttempt,best:HopAttempt|null,now=Date.now()){
  if(!key||!current.masks.length)return;
  try{
    const record:Stored={v:1,key,at:now,current:encodeHopReplay(current.masks,true)};
    if(best&&best.runner.tick&&best!==current)record.best=encodeHopReplay(best.masks,true);
    storage.setItem(HOP_RESUME_STORAGE,JSON.stringify(record));
  }catch{/* Storage can be unavailable; never block a race. */}
}
export function clearHopResume(storage:Pick<Storage,"getItem"|"removeItem">,key:string){
  if(!key)return;
  try{
    const raw=storage.getItem(HOP_RESUME_STORAGE);
    if(raw&&JSON.parse(raw).key===key)storage.removeItem(HOP_RESUME_STORAGE);
  }catch{/* Storage is optional. */}
}
