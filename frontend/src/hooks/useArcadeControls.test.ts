import {normalizeArcadeControls,formatArcadeKey,ARCADE_ACTIONS} from "./useArcadeControls";
describe("arcade control preferences",()=>{
  it("sanitizes hostile or stale local preferences",()=>{
    const s=normalizeArcadeControls({touchScale:99,touchOpacity:-4,touchSpacing:Infinity,touchLayout:"bad",keys:{jump:"javascript:bad"}});
    expect(s.touchScale).toBe(1.3);expect(s.touchOpacity).toBe(.5);expect(s.touchSpacing).toBe(8);expect(s.touchLayout).toBe("left");expect(s.keys.jump).toBe("Space");
    expect(new Set(Object.values(s.keys)).size).toBe(ARCADE_ACTIONS.length);
  });
  it("prevents duplicate key assignments in restored data",()=>{
    const s=normalizeArcadeControls({keys:{jump:"ArrowLeft"}});
    expect(s.keys.jump).toBe("Space");expect(s.keys.moveLeft).toBe("ArrowLeft");
  });
  it("formats keyboard codes for human labels",()=>{
    expect(formatArcadeKey("KeyA")).toBe("A");expect(formatArcadeKey("ArrowLeft")).toBe("←");
  });
});

import {act,renderHook} from "@testing-library/react";
import {useArcadeControls} from "./useArcadeControls";
test("remapping swaps a conflicting binding, and touch settings persist",()=>{
  const {result}=renderHook(()=>useArcadeControls());
  act(()=>result.current.resetSettings());
  act(()=>{expect(result.current.bindKey("moveLeft","KeyJ")).toBe(true);});
  expect(result.current.matchesKey("moveLeft","KeyJ")).toBe(true);
  expect(result.current.matchesKey("moveLeft","ArrowLeft")).toBe(false);
  act(()=>{expect(result.current.bindKey("moveRight","KeyJ")).toBe(true);});
  expect(result.current.keyFor("moveRight")).toBe("KeyJ");
  expect(result.current.keyFor("moveLeft")).toBe("ArrowRight");
  act(()=>result.current.updateSettings({touchLayout:"right",touchScale:1.25,touchOpacity:.75,touchSpacing:12}));
  const saved=JSON.parse(localStorage.getItem("briworld.arcade.controls.v1")!);
  expect(saved.touchLayout).toBe("right");expect(saved.touchScale).toBe(1.25);
  expect(saved.touchOpacity).toBe(.75);expect(saved.touchSpacing).toBe(12);
  act(()=>result.current.resetSettings());
});
