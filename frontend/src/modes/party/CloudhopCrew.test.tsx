import '@testing-library/jest-dom';
import {act,fireEvent,render,screen} from '@testing-library/react';
import CloudhopCrew from './CloudhopCrew';
import type {PartySnapshot} from './types';
import {drawHop} from "./cloudhopArt";
import {decodeHopReplay} from './cloudhopPhysics';

jest.mock('./cloudhopArt',()=>({__esModule:true,drawHop:jest.fn(),prepareHopArt:()=>()=>{},HOP_SKINS:{
 russet:{name:"Kip",palette:{body:"#bbb",shade:"#666",light:"#eee",scarf:"#fff"}},
}}));
jest.mock('@/lib/audioManager',()=>({__esModule:true,default:{getInstance:()=>({playCorrectAnswer:jest.fn(),playNotification:jest.fn()})}}));
const fixture=():PartySnapshot=>({round:1,total:3,phase:"playing",title:"Cloudhop Crew",instruction:"",scores:{Pilot:0},locked:[],data:{
 resumeKey:"room1:1",replayPacking:1,maxTicks:1800,canPlay:true,course:{name:"Test sky",theme:"sunrise",routes:["Meadow trail"],platforms:[
  {x:0,y:390,width:290,kind:"start",checkpoint:false},{x:345,y:390,width:240,kind:"checkpoint",checkpoint:true,gate:1},
  {x:630,y:380,width:310,kind:"finish",checkpoint:false},
 ],stars:[],length:940,finishX:820}
}});
beforeEach(()=>{
 jest.useFakeTimers();sessionStorage.clear();localStorage.removeItem("bw.cloudhop.autoRun");
 jest.spyOn(HTMLCanvasElement.prototype,"getContext").mockReturnValue({setTransform:jest.fn()} as never);
});
afterEach(()=>{jest.useRealTimers();jest.restoreAllMocks();});
function playSome(){
 fireEvent.click(screen.getByRole("button",{name:"Start run"}));
 fireEvent.keyDown(window,{code:"KeyD"});
 act(()=>jest.advanceTimersByTime(150));
 fireEvent.keyUp(window,{code:"KeyD"});
}
test("a missing auto-lock acknowledgement retries the same replay exactly once before deadline",()=>{
 const s=fixture(),send=jest.fn();
 const {rerender}=render(<CloudhopCrew state={s} username="Pilot" onAction={send} timeRemaining={7}/>);
 playSome();
 expect(screen.getByText("Best run auto-locks in 3s")).toBeInTheDocument();
 rerender(<CloudhopCrew state={s} username="Pilot" onAction={send} timeRemaining={4}/>);
 expect(send).toHaveBeenCalledTimes(1);
 const first=send.mock.calls[0][0];expect(first.kind).toBe("run");
 expect(decodeHopReplay(first.choices).length).toBeGreaterThan(0);
 act(()=>jest.advanceTimersByTime(1850));
 rerender(<CloudhopCrew state={s} username="Pilot" onAction={send} timeRemaining={2}/>);
 expect(send).toHaveBeenCalledTimes(2);expect(send.mock.calls[1][0]).toEqual(first);
 act(()=>jest.advanceTimersByTime(1850));
 rerender(<CloudhopCrew state={s} username="Pilot" onAction={send} timeRemaining={1}/>);
 expect(send).toHaveBeenCalledTimes(2);
});
test("server lock cancels the retry and pending timeout",()=>{
 const s=fixture(),send=jest.fn();
 const {rerender}=render(<CloudhopCrew state={s} username="Pilot" onAction={send} timeRemaining={10}/>);
 playSome();
 rerender(<CloudhopCrew state={s} username="Pilot" onAction={send} timeRemaining={4}/>);
 expect(send).toHaveBeenCalledTimes(1);
 rerender(<CloudhopCrew state={{...s,locked:["Pilot"]}} username="Pilot" onAction={send} timeRemaining={3}/>);
 act(()=>jest.advanceTimersByTime(2000));
 expect(screen.getByText("Run locked!")).toBeInTheDocument();
 expect(send).toHaveBeenCalledTimes(1);
});
test("new room identity cannot reuse previous same-name course state",()=>{
 const s=fixture(),send=jest.fn();
 const {rerender}=render(<CloudhopCrew state={s} username="Pilot" onAction={send} timeRemaining={60}/>);
 playSome();
 fireEvent.click(screen.getByRole("button",{name:"Pause run"}));
 expect(screen.getByText("Run paused")).toBeInTheDocument();
 rerender(<CloudhopCrew state={{...s,data:{...s.data,resumeKey:"other:1"}}} username="Pilot" onAction={send} timeRemaining={70}/>);
 expect(screen.getByRole("button",{name:"Start run"})).toBeEnabled();
 expect(send).not.toHaveBeenCalled();
});

test("turn animation acknowledges reversed input before momentum reverses",()=>{
 render(<CloudhopCrew state={fixture()} username="Pilot" onAction={jest.fn()} timeRemaining={60}/>);
 playSome();
 fireEvent.keyDown(window,{code:"KeyA"});
 act(()=>jest.advanceTimersByTime(17));
 const frames=jest.mocked(drawHop).mock.calls;
 expect(frames[frames.length-1]?.[3].facing).toBe(-1);
 fireEvent.keyUp(window,{code:"KeyA"});
});
