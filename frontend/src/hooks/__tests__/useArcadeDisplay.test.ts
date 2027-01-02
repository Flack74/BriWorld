import {act,renderHook} from "@testing-library/react";
import {useArcadeDisplay} from "../useArcadeDisplay";
import {useArcadeControls} from "../useArcadeControls";
describe("optional arcade fullscreen",()=>{
 let current:Element|null=null;
 const root=document.documentElement;
 let lock=jest.fn<Promise<void>,[string]>(),unlock=jest.fn();
 const remember=(target:object,key:PropertyKey)=>Object.getOwnPropertyDescriptor(target,key);
 const descriptors=[{target:document,key:"fullscreenElement"},{target:document,key:"exitFullscreen"},{target:root,key:"requestFullscreen"},{target:window.screen,key:"orientation"},{target:window,key:"matchMedia"}].map(x=>({...x,desc:remember(x.target,x.key)}));
 function event(){document.dispatchEvent(new Event("fullscreenchange"))}
 beforeEach(()=>{
  current=null;lock=jest.fn(async(_orientation:string)=>{});unlock=jest.fn();
  Object.defineProperty(document,"fullscreenElement",{configurable:true,get:()=>current});
  Object.defineProperty(root,"requestFullscreen",{configurable:true,value:jest.fn(async()=>{current=root;event()})});
  Object.defineProperty(document,"exitFullscreen",{configurable:true,value:jest.fn(async()=>{current=null;event()})});
  Object.defineProperty(window.screen,"orientation",{configurable:true,value:{lock,unlock}});
  Object.defineProperty(window,"matchMedia",{configurable:true,value:jest.fn((q:string)=>({matches:q==="(pointer:coarse)"}))});
 });
 afterEach(()=>{descriptors.forEach(x=>x.desc?Object.defineProperty(x.target,x.key,x.desc):Reflect.deleteProperty(x.target,x.key));});
 it("default landscape lock on touch, optional portrait, and exit restores orientation",async()=>{
  const {result,unmount}=renderHook(()=>({display:useArcadeDisplay(true),controls:useArcadeControls()}));
  act(()=>result.current.controls.resetSettings());
  await act(async()=>{await result.current.display.toggle()});
  expect(result.current.display.native).toBe(true);expect(lock).toHaveBeenCalledWith("landscape");
  await act(async()=>{result.current.controls.updateSettings({fullscreenOrientation:"portrait"});await Promise.resolve()});
  expect(lock).toHaveBeenCalledWith("portrait");
  await act(async()=>{await result.current.display.toggle()});
  expect(result.current.display.immersive).toBe(false);expect(unlock).toHaveBeenCalled();
  expect(current).toBeNull();
  act(()=>result.current.controls.resetSettings());unmount();
 });
 it("uses focus mode instead of pretending fullscreen on an unsupported browser",async()=>{
  Object.defineProperty(root,"requestFullscreen",{configurable:true,value:undefined});
  const {result}=renderHook(()=>useArcadeDisplay(true));
  await act(async()=>{await result.current.toggle()});
  expect(result.current.focus).toBe(true);expect(result.current.native).toBe(false);expect(result.current.notice).toMatch(/rotate/i);
  expect(lock).not.toHaveBeenCalled();
  await act(async()=>{await result.current.toggle()});expect(result.current.immersive).toBe(false);
 });
 it("keeps native fullscreen when a browser refuses orientation and handles Escape",async()=>{
  lock.mockRejectedValue(new Error("NotSupported"));
  const {result}=renderHook(()=>useArcadeDisplay(true));
  await act(async()=>{await result.current.toggle()});
  expect(result.current.native).toBe(true);expect(result.current.notice).toMatch(/rotate/i);
  act(()=>{current=null;event()});
  expect(result.current.immersive).toBe(false);expect(unlock).toHaveBeenCalled();
 });
 it("exits native fullscreen on unmount",async()=>{
  const {result,unmount}=renderHook(()=>useArcadeDisplay(true));
  await act(async()=>{await result.current.toggle()});
  unmount();expect(current).toBeNull();expect(unlock).toHaveBeenCalled();
 });
});
