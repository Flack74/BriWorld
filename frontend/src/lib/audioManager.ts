import { audioUrl, EFFECTS, EFFECT_SETTINGS, EffectKind, resolveMusicTrack, selectedEffect, selectedMusicTrack, volume } from "./audioCatalog";

type SoundSlot = { id: string; audio: HTMLAudioElement };
class AudioManager {
  private static instance: AudioManager;
  private background: SoundSlot | null = null;
  private effects = new Map<EffectKind, SoundSlot>();
  private preview: HTMLAudioElement | null = null;
  private resumeAfterPreview: SoundSlot | null = null;

  static getInstance(): AudioManager {
    return AudioManager.instance ??= new AudioManager();
  }
  private makeAudio(path:string,preload:"auto"|"none"="none"):HTMLAudioElement {
    const audio = new Audio();
    audio.preload=preload;
    audio.src=audioUrl(path);
    return audio;
  }
  private stop(audio:HTMLAudioElement) {
    audio.pause();
    try { audio.currentTime=0; } catch { /* metadata not loaded */ }
  }
  private tryPlay(audio:HTMLAudioElement) {
    // Autoplay can be denied until the next genuine user interaction.
    void audio.play().catch(()=>{});
  }
  setBackgroundMusic(value:string) {
    const track=resolveMusicTrack(value);
    localStorage.setItem("bgMusicTrack",track.id);
    if(this.isGlobalMuted() || localStorage.getItem("bgMusicEnabled")==="false") {
      this.stopBackgroundMusic();return;
    }
    if(this.background?.id!==track.id) {
      this.stopBackgroundMusic();
      const audio=this.makeAudio(track.path);
      audio.loop=true;
      this.background={id:track.id,audio};
    }
    const audio=this.background.audio;
    audio.volume=volume("bgMusicVolume",.3);
    if(audio.paused && !this.preview)this.tryPlay(audio);
  }
  resumeSelectedMusic() {
    if(!this.isGlobalMuted() && localStorage.getItem("bgMusicEnabled")!=="false")this.setBackgroundMusic(selectedMusicTrack().id);
  }
  pauseBackgroundMusic() {this.background?.audio.pause();}
  resumeBackgroundMusic() {this.resumeSelectedMusic();}
  stopBackgroundMusic() {
    if(this.background)this.stop(this.background.audio);
    this.background=null;
    this.resumeAfterPreview=null;
  }
  setBackgroundVolume(value:number) {
    localStorage.setItem("bgMusicVolume",String(Math.max(0,Math.min(1,value))));
    if(this.background)this.background.audio.volume=volume("bgMusicVolume",.3);
  }
  setSFXVolume(value:number) {
    localStorage.setItem("sfxVolume",String(Math.max(0,Math.min(1,value))));
    for(const slot of this.effects.values())slot.audio.volume=volume("sfxVolume",.5);
  }
  /** Only preload the chosen small effects, never every available track. */
  prepareEffects() {
    if(this.isGlobalMuted())return;
    for(const kind of Object.keys(EFFECTS) as EffectKind[]){
      if(localStorage.getItem(EFFECT_SETTINGS[kind].enabled)!=="false")this.effectSlot(kind);
    }
  }
  private effectSlot(kind:EffectKind) {
    const choice=selectedEffect(kind);
    let slot=this.effects.get(kind);
    if(slot?.id!==choice.id){
      if(slot)this.stop(slot.audio);
      slot={id:choice.id,audio:this.makeAudio(choice.path,"auto")};
      this.effects.set(kind,slot);
    }
    return slot.audio;
  }
  setEffectChoice(kind:EffectKind,id:string) {
    if(!EFFECTS[kind].some(c=>c.id===id))return;
    localStorage.setItem(EFFECT_SETTINGS[kind].choice,id);
    this.stopEffect(kind);
    this.effects.delete(kind);
  }
  setEffectEnabled(kind:EffectKind,enabled:boolean) {
    localStorage.setItem(EFFECT_SETTINGS[kind].enabled,String(enabled));
    if(!enabled)this.stopEffect(kind);
  }
  private playEffect(kind:EffectKind,offset=0) {
    if(this.isGlobalMuted()|| localStorage.getItem(EFFECT_SETTINGS[kind].enabled)==="false")return;
    const audio=this.effectSlot(kind);
    if(!audio.paused && !audio.ended)return;
    audio.volume=volume("sfxVolume",.5);
    try {audio.currentTime=offset;} catch { /* allow start from the beginning */ }
    this.tryPlay(audio);
  }
  playNotification(){this.playEffect("notification");}
  playCorrectAnswer(){this.playEffect("correct");}
  playGameComplete(){this.playEffect("complete");}
  playCountdown(secondsRemaining=3){this.playEffect("countdown",Math.max(0,3-Math.min(3,secondsRemaining)));}
  stopEffect(kind:EffectKind){const slot=this.effects.get(kind);if(slot)this.stop(slot.audio);}
  stopCountdown(){this.stopEffect("countdown");}
  /** Preview honours the master mute; it does not change the selection. */
  previewEffect(kind:EffectKind,id:string,onEnd?:()=>void){
    const choice=EFFECTS[kind].find(c=>c.id===id);
    if(!choice||this.isGlobalMuted())return false;
    this.stopPreview();
    const audio=this.makeAudio(choice.path);
    audio.volume=volume("sfxVolume",.5);
    if(this.background && !this.background.audio.paused){this.resumeAfterPreview=this.background;this.background.audio.pause();}
    this.preview=audio;
    const finish=()=>{if(this.preview===audio){this.stopPreview();onEnd?.();}};
    audio.onended=finish;audio.onerror=finish;
    void audio.play().catch(finish);
    return true;
  }
  stopPreview(){
    const old=this.preview;this.preview=null;
    if(old){old.onended=null;old.onerror=null;this.stop(old);}
    const resume=this.resumeAfterPreview;this.resumeAfterPreview=null;
    if(resume&&this.background===resume&&!this.isGlobalMuted()&&localStorage.getItem("bgMusicEnabled")!=="false")this.tryPlay(resume.audio);
  }
  setGlobalMute(muted:boolean) {
    localStorage.setItem("audioMuted",String(muted));
    if(muted){this.stopPreview();this.stopBackgroundMusic();for(const kind of this.effects.keys())this.stopEffect(kind);}
    else this.resumeSelectedMusic();
  }
  isGlobalMuted(){return localStorage.getItem("audioMuted")==="true";}
}
export default AudioManager;
