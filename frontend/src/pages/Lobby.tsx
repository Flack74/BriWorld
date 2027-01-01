import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import AudioManager from "@/lib/audioManager";
import { GameLobby } from "@/components/lobby";
import { getOrCreateGuestUsername } from "@/lib/guestUsername";
import { BriWorldNav } from "@/components/BriWorldNav";

const Lobby = () => {
  const navigate = useNavigate();
  const isLoggedIn = !!localStorage.getItem("token");

  useEffect(() => {
    const initAudio = () => {
      const bgMusicEnabled = localStorage.getItem('bgMusicEnabled') !== 'false';
      const audioMuted = localStorage.getItem('audioMuted') === 'true';
      if (bgMusicEnabled && !audioMuted) {
        const bgTrack = localStorage.getItem('bgMusicTrack') || '/Music/briworld-background-1.mp3';
        AudioManager.getInstance().setBackgroundMusic(bgTrack);
      }
      document.removeEventListener('click', initAudio);
      document.removeEventListener('keydown', initAudio);
    };
    document.addEventListener('click', initAudio);
    document.addEventListener('keydown', initAudio);
    return () => {
      document.removeEventListener('click', initAudio);
      document.removeEventListener('keydown', initAudio);
    };
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("refreshToken");
    localStorage.removeItem("username");
    getOrCreateGuestUsername();
    navigate("/");
  };

  return (
    <div className="bw-app">
      <BriWorldNav loggedIn={isLoggedIn} username={localStorage.getItem("username")} onLogout={handleLogout}/>
      <main className="bw-container bw-lobby-main"><GameLobby /></main>
    </div>
  );
};

export default Lobby;
