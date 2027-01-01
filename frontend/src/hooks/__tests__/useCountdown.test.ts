import {renderHook} from "@testing-library/react";
import {useGameState} from "../useGameState";
import type {GameConfig,GameState} from "@/types/game";
const playCountdown=jest.fn(),stopCountdown=jest.fn();
jest.mock("@/lib/audioManager",()=>({__esModule:true,default:{getInstance:()=>({playCountdown,stopCountdown,playCorrectAnswer:jest.fn()})}}));
const config:GameConfig={username:"Explorer",gameMode:"FLAG",roomType:"PRIVATE",rounds:5};
const state=(override:Partial<GameState>={}):GameState=>({status:"in_progress",round_id:1,round_active:true,current_round:1,total_rounds:5,scores:{Explorer:0},time_remaining:4,game_mode:"FLAG",room_type:"PRIVATE",...override});
beforeEach(()=>{jest.clearAllMocks()});
test("countdown starts at three seconds, not four, and only once per epoch",()=>{
 const {rerender,unmount}=renderHook(({g})=>useGameState({config,gameState:g,roomUpdate:null,ws:null}),{initialProps:{g:state()}});
 expect(playCountdown).not.toHaveBeenCalled();
 rerender({g:state({time_remaining:3})});expect(playCountdown).toHaveBeenCalledWith(3);
 rerender({g:state({time_remaining:2})});rerender({g:state({time_remaining:1})});expect(playCountdown).toHaveBeenCalledTimes(1);
 rerender({g:state({round_active:false,time_remaining:0})});expect(stopCountdown).toHaveBeenCalled();
 rerender({g:state({round_id:2,current_round:2,time_remaining:2})});expect(playCountdown).toHaveBeenLastCalledWith(2);
 unmount();expect(stopCountdown).toHaveBeenCalled();
});
test("answered quiz and untimed solo map do not play countdown",()=>{
 const {rerender}=renderHook(({g,c})=>useGameState({config:c,gameState:g,roomUpdate:null,ws:null}),{initialProps:{g:state({time_remaining:3,submitted:{Explorer:true}}),c:config}});
 expect(playCountdown).not.toHaveBeenCalled();
 rerender({g:state({time_remaining:3,game_mode:"WORLD_MAP",room_type:"SINGLE"}),c:{...config,gameMode:"WORLD_MAP",roomType:"SINGLE"}});
 expect(playCountdown).not.toHaveBeenCalled();
});
test("multiplayer world map and party timer use the same selectable countdown",()=>{
 renderHook(()=>useGameState({config:{...config,gameMode:"WORLD_MAP"},gameState:state({game_mode:"WORLD_MAP",time_remaining:3}),roomUpdate:null,ws:null}));
 expect(playCountdown).toHaveBeenCalledWith(3);
 renderHook(()=>useGameState({config:{...config,gameMode:"SIGNAL_GARDEN"},gameState:state({game_mode:"SIGNAL_GARDEN",time_remaining:2}),roomUpdate:null,ws:null}));
 expect(playCountdown).toHaveBeenLastCalledWith(2);
});
