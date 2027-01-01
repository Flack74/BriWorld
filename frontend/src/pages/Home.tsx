import { ArrowRight, Compass, Flag, Globe2, Heart, Map, Users, Gamepad2, Sparkles } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { getOrCreateGuestUsername } from "@/lib/guestUsername";
import { BriWorldNav } from "@/components/BriWorldNav";
import { GAME_MODES, MODE_VISIBILITY } from "@/constants/gameModes";

const Home = () => {
  const navigate = useNavigate();
  const [isLoggedIn, setIsLoggedIn] = useState(() => !!localStorage.getItem("token"));
  const username = localStorage.getItem("username");
  useEffect(() => { if (!isLoggedIn) getOrCreateGuestUsername(); }, [isLoggedIn]);

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("refreshToken");
    localStorage.removeItem("username");
    getOrCreateGuestUsername();
    setIsLoggedIn(false);
  };

  const modes = Array.from(new Set([...MODE_VISIBILITY.single, ...MODE_VISIBILITY.private, ...MODE_VISIBILITY.public])).map(id => GAME_MODES[id]).filter(Boolean);

  return (
    <div className="bw-app bw-home">
      <BriWorldNav loggedIn={isLoggedIn} username={username} onLogout={handleLogout}/>
      <main className="bw-container bw-home-main">
        <section className="bw-home-hero">
          <div className="bw-hero-content">
            <span className="bw-eyebrow"><Compass size={16}/> Geography meets game night</span>
            <h1>The world<br/>is your <span>playground.</span></h1>
            <p>Explore, compete, and discover something new. Play at your own pace, or bring your friends for a game worth remembering.</p>
            <div className="bw-home-actions">
              <button className="bw-primary" onClick={() => navigate("/lobby")}><Gamepad2 size={20}/> Play now <ArrowRight size={18}/></button>
              {!isLoggedIn && <Link to="/register" className="bw-secondary">Create an account</Link>}
            </div>
            <div className="bw-home-metadata"><span><Globe2 size={15}/> Browser-based</span><span><Users size={15}/> 1–6 players</span><span><Sparkles size={15}/> Free to play</span></div>
          </div>
          <div className="bw-hero-art" aria-hidden="true">
            <div className="bw-hero-art-top"><span><Globe2 size={16}/> BRIWORLD ATLAS</span><span className="bw-live-tag"><i/> READY TO PLAY</span></div>
            <div className="bw-art-map"/>
            <div className="bw-art-bottom"><div><small>THE NEXT ADVENTURE</small><strong>One world. Countless ways to play.</strong></div><Compass size={42} strokeWidth={1.2}/></div>
          </div>
        </section>
        <section className="bw-home-modes" aria-labelledby="games-title">
          <div className="bw-section-head"><div><span className="bw-eyebrow">GAME COLLECTION</span><h2 id="games-title">Find your next challenge</h2></div><Link className="bw-text-link" to="/lobby">Explore games <ArrowRight size={16}/></Link></div>
          <div className="bw-home-game-grid">
            {modes.map((mode, index) => (
              <Link to="/lobby" state={{ preferredMode: mode.id }} className="bw-home-tile" key={mode.id}>
                <span className="bw-mode-symbol" data-color={index % 6}><span aria-hidden="true">{mode.icon}</span></span>
                <div className="min-w-0"><strong>{mode.title}</strong><p>{mode.description}</p></div>
                <ArrowRight size={17} aria-hidden="true" className="bw-tile-arrow"/>
              </Link>
            ))}
          </div>
          <div className="bw-home-note"><Flag size={16}/><span>Start solo, challenge a friend with a private room code, or meet players in a public room.</span></div>
        </section>
      </main>
      <footer className="bw-footer bw-container"><span><Heart size={15} aria-hidden="true"/> Created with love and respect for Briella.</span><Link to="/about">About BriWorld</Link></footer>
    </div>
  );
};

export default Home;
