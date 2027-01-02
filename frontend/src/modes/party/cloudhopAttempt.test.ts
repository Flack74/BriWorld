import {clearHopResume,HOP_RESUME_STORAGE,readHopResume,replayAttempt,saveHopResume} from "./cloudhopAttempt";
import {encodeHopReplay,HOP_RIGHT,startHop,stepHop, type HopCourse} from "./cloudhopPhysics";

const course:HopCourse={name:"test",theme:"sunrise",routes:[],platforms:[
 {x:0,y:390,width:300,kind:"start",checkpoint:false},
 {x:355,y:390,width:240,kind:"checkpoint",checkpoint:true,gate:1},
 {x:645,y:390,width:240,kind:"finish",checkpoint:false},
],stars:[{x:440,y:358,value:5,kind:"coin"}],length:885,finishX:810};
const memory=()=>{const values=new Map<string,string>();
 return {getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>{values.set(k,v);},removeItem:(k:string)=>{values.delete(k);}};
};
test("resume reconstructs input, never trusts saved score, and is scoped to room + identity",()=>{
 const store=memory(), masks=Array.from({length:65},(_,i)=>i<34?HOP_RIGHT:HOP_RIGHT|4), runner=startHop(course);
 for(const mask of masks)stepHop(course,runner,mask);
 const attempt={runner,masks};
 saveHopResume(store,"room1:1:player",attempt,null,500);
 const parsed=JSON.parse(store.getItem(HOP_RESUME_STORAGE)!);
 parsed.points=999999;parsed.runner={x:99999};
 store.setItem(HOP_RESUME_STORAGE,JSON.stringify(parsed));
 const replay=readHopResume(store,"room1:1:player",course,600);
 expect(replay?.current).toEqual(attempt);
 expect(readHopResume(store,"room2:1:player",course,600)).toBeNull();
 expect(readHopResume(store,"room1:1:other",course,600)).toBeNull();
 expect(readHopResume(store,"room1:1:player",course,500+180001)).toBeNull();
 clearHopResume(store,"room2:1:player");expect(store.getItem(HOP_RESUME_STORAGE)).not.toBeNull();
 clearHopResume(store,"room1:1:player");expect(store.getItem(HOP_RESUME_STORAGE)).toBeNull();
});
test("resume preserves earlier best alongside a new shorter attempt and rejects malformed records",()=>{
 const store=memory(), current=replayAttempt(course,encodeHopReplay([0,0,0]))!;
 const best=replayAttempt(course,encodeHopReplay(Array.from({length:85},(_,i)=>i<36?HOP_RIGHT:i<55?HOP_RIGHT|4:HOP_RIGHT)))!;
 saveHopResume(store,"r:1:p",current,best,1);
 const restored=readHopResume(store,"r:1:p",course,2);
 expect(restored?.current).toEqual(current);
 expect(restored?.best).not.toBeNull();
 store.setItem(HOP_RESUME_STORAGE,JSON.stringify({v:1,key:"r:1:p",at:2,current:["~ABAA","~"]}));
 expect(readHopResume(store,"r:1:p",course,2)).toBeNull();
});
test("storage exceptions are harmless",()=>{
 const store={getItem:()=>{throw new Error()},setItem:()=>{throw new Error()},removeItem:()=>{throw new Error()}};
 expect(readHopResume(store,"r",course)).toBeNull();
 expect(()=>saveHopResume(store,"r",replayAttempt(course,["CA"])!,null)).not.toThrow();
 expect(()=>clearHopResume(store,"r")).not.toThrow();
});
test("equal partial rewards keep the farther exploration rather than shorter time",()=>{
 const earlier=replayAttempt(course,encodeHopReplay([HOP_RIGHT]))!;
 const farther=replayAttempt(course,encodeHopReplay(Array(12).fill(HOP_RIGHT)))!;
 expect(earlier.runner.rewardPoints).toBe(farther.runner.rewardPoints);
 const store=memory();saveHopResume(store,"r:1:p",earlier,farther,10);
 expect(readHopResume(store,"r:1:p",course,11)?.best).toEqual(farther);
});
