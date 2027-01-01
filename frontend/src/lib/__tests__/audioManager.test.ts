import AudioManager from "../audioManager";
import { MUSIC_TRACKS, EFFECTS, resolveMusicTrack } from "../audioCatalog";
jest.mock("../api",()=>({getMusicUrl:(path:string)=>"https://backend.example"+path}));
const created:FakeAudio[]=[];
class FakeAudio {
  src="";preload="";loop=false;paused=true;ended=false;currentTime=0;volume=1;
  onended:(()=>void)|null=null;onerror:(()=>void)|null=null;
  play=jest.fn(()=>{this.paused=false;return Promise.resolve();});
  pause=jest.fn(()=>{this.paused=true;});
  constructor(){created.push(this);}
}
const realAudio=global.Audio;
beforeEach(()=>{
  localStorage.clear();created.length=0;
  (global as unknown as {Audio:typeof FakeAudio}).Audio=FakeAudio;
  // Test each session with its own singleton.
  (AudioManager as unknown as {instance:AudioManager|undefined}).instance=undefined;
});
afterEach(()=>{global.Audio=realAudio;});
test("retains four legacy tracks and migrates saved paths to stable IDs",()=>{
  expect(MUSIC_TRACKS.filter(t=>t.id.startsWith("legacy-"))).toHaveLength(4);
  expect(resolveMusicTrack("https://old-server.example/Music/briworld-background-2.mp3").id).toBe("legacy-2");
  localStorage.setItem("bgMusicTrack","https://old-server.example/Music/briworld-background-2.mp3");
  AudioManager.getInstance().resumeSelectedMusic();
  expect(created[0].src).toBe("https://backend.example/Music/briworld-background-2.mp3");
  expect(localStorage.getItem("bgMusicTrack")).toBe("legacy-2");
});
test("loads only chosen music track and switches to a frontend CDN path",()=>{
  const manager=AudioManager.getInstance();
  manager.setBackgroundMusic("compass-cafe");
  expect(created).toHaveLength(1);
  expect(created[0].src).toBe("/audio/music/01-Compass-Cafe.mp3");
  expect(created[0].loop).toBe(true);
  manager.setBackgroundMusic("compass-cafe");expect(created).toHaveLength(1);
  manager.setBackgroundMusic("star-map");expect(created[0].pause).toHaveBeenCalled();
  expect(created[1].src).toContain("Star-Map");
});
test("retired countdown no longer exists; default stopwatch seeks on skipped timer",()=>{
  expect(EFFECTS.countdown.map(c=>c.id)).not.toContain("original");
  const manager=AudioManager.getInstance();
  manager.playCountdown(2);
  expect(created[0].src).toContain("24-Countdown-Stopwatch.mp3");
  expect(created[0].currentTime).toBe(1);
  manager.playCountdown(1);expect(created[0].play).toHaveBeenCalledTimes(1);
  manager.stopCountdown();expect(created[0].paused).toBe(true);
  manager.setEffectChoice("countdown","clockwork");manager.playCountdown();
  expect(created[1].src).toContain("13-Countdown-Clockwork.mp3");
});
test("correct options persist, global mute stops in-flight effects, and preview does not change preference",()=>{
  const manager=AudioManager.getInstance();
  manager.setEffectChoice("correct","glass-chime");
  manager.playCorrectAnswer();
  expect(created[0].src).toContain("11-Correct-Glass-Chime.mp3");
  manager.setEffectChoice("correct","coin-sparkle");expect(created[0].paused).toBe(true);
  manager.playCorrectAnswer();expect(created[1].src).toContain("17-Correct-Coin-Sparkle.mp3");
  manager.previewEffect("correct","glass-chime");
  expect(localStorage.getItem("correctAnswerSound")).toBe("coin-sparkle");
  manager.setGlobalMute(true);
  expect(created.every(a=>a.paused)).toBe(true);
  manager.playCorrectAnswer();expect(created).toHaveLength(3);
  expect(manager.previewEffect("correct","glass-chime")).toBe(false);
});
test("disabled countdown and malformed volume remain safe",()=>{
  const manager=AudioManager.getInstance();
  manager.setEffectEnabled("countdown",false);
  manager.playCountdown();expect(created).toHaveLength(0);
  localStorage.setItem("sfxVolume","invalid");
  manager.playCorrectAnswer();expect(created[0].volume).toBe(.5);
});
test("vocal choices preserve category, use frontend assets and stop the prior track",()=>{
  const manager=AudioManager.getInstance();
  const garden=resolveMusicTrack("holizna-garden-eyes");
  const eden=resolveMusicTrack("holizna-eden");
  expect(garden.category).toBe("vocal");
  expect(eden.category).toBe("vocal");
  manager.setBackgroundMusic(garden.id);
  expect(created[0].src).toBe("/audio/music/holizna-garden-eyes.mp3");
  manager.setBackgroundMusic(eden.id);
  expect(created[0].paused).toBe(true);
  expect(created[1].src).toBe("/audio/music/holizna-eden.mp3");
  expect(localStorage.getItem("bgMusicTrack")).toBe(eden.id);
  const rap=resolveMusicTrack("megafire-asre-novin");
  expect(rap.category).toBe("vocal");
  manager.setBackgroundMusic(rap.id);
  expect(created[1].paused).toBe(true);
  expect(created[2].src).toBe("/audio/music/megafire-asre-novin.mp3");
  const soul=resolveMusicTrack("tadz-good-ole-days");
  expect(soul.category).toBe("vocal");
  manager.setBackgroundMusic(soul.id);
  expect(created[2].paused).toBe(true);
  expect(created[3].src).toBe("/audio/music/tadz-good-ole-days.mp3");
  const spanish=resolveMusicTrack("zelie-la-paloma");
  expect(spanish.category).toBe("vocal");
  manager.setBackgroundMusic(spanish.id);
  expect(created[3].paused).toBe(true);
  expect(created[4].src).toBe("/audio/music/zelie-de-lussan-la-paloma.mp3");
});
