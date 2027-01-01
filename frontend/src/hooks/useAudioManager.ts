import { useEffect } from "react";
import AudioManager from "@/lib/audioManager";
/** Use the existing stored choice and retry after a real gesture if autoplay
 * was blocked. Lobby and arena share this single audio manager. */
export const useAudioManager = () => {
  useEffect(() => {
    const initAudio = () => {
      const audio=AudioManager.getInstance();
      audio.prepareEffects();
      audio.resumeSelectedMusic();
      document.removeEventListener("click",initAudio);
      document.removeEventListener("keydown",initAudio);
      document.removeEventListener("touchstart",initAudio);
    };
    document.addEventListener("click",initAudio,{once:true});
    document.addEventListener("keydown",initAudio,{once:true});
    document.addEventListener("touchstart",initAudio,{once:true});
    return()=>{
      document.removeEventListener("click",initAudio);
      document.removeEventListener("keydown",initAudio);
      document.removeEventListener("touchstart",initAudio);
    };
  },[]);
};
