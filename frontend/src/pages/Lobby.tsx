import { useNavigate } from "react-router-dom";
import { useAudioManager } from "@/hooks/useAudioManager";
import { GameLobby } from "@/components/lobby";
import { getOrCreateGuestUsername } from "@/lib/guestUsername";
import { BriWorldNav } from "@/components/BriWorldNav";

const Lobby = () => {
  const navigate = useNavigate();
  const isLoggedIn = !!localStorage.getItem("token");

  useAudioManager();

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
