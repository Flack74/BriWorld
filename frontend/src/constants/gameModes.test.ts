import {ARCADE_MODES, GAME_MODES, MODE_VISIBILITY,modeMinimum,modeMaximum,isPartyMode} from "./gameModes";
describe("arcade collection",()=>{
 it("has nine distinct registered mode ids, multiplayer routing and correct defaults",()=>{
  expect(ARCADE_MODES.size).toBe(9);
  for(const mode of ARCADE_MODES){
   expect(GAME_MODES[mode]?.family).toBe("arcade");
   expect(isPartyMode(mode)).toBe(true);
   expect(MODE_VISIBILITY.private).toContain(mode);
   expect(MODE_VISIBILITY.public).toContain(mode);
  }
  expect(MODE_VISIBILITY.single.filter(m=>ARCADE_MODES.has(m)).sort()).toEqual(["CLOUDHOP_CREW","CRITTER_COUTURE","TUMBLEWOOD"]);
  expect(modeMinimum("MIDNIGHT_MUSEUM")).toBe(4);
  expect(modeMinimum("GHOSTLIGHT_HOTEL")).toBe(4);
  expect(modeMinimum("COURT_OF_NONSENSE")).toBe(3);
  expect(modeMaximum("TUMBLEWOOD")).toBe(4);
  expect(modeMaximum("SKETCH_RELAY")).toBe(6);
 });
});
