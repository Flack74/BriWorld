import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Compass, ExternalLink, Gamepad2, Github, Globe2, Heart, UsersRound } from "lucide-react";
import { BriWorldNav } from "@/components/BriWorldNav";
import { GAME_MODES } from "@/constants/gameModes";
import "@/components/briAccount.css";

const About = () => {
  const [loggedIn,setLoggedIn] = useState(() => !!localStorage.getItem("token"));
  const modes = Object.values(GAME_MODES);
  function logout() {localStorage.removeItem("token");localStorage.removeItem("refreshToken");localStorage.removeItem("username");setLoggedIn(false);}
  return <div className="bw-app">
    <BriWorldNav loggedIn={loggedIn} username={localStorage.getItem("username")} onLogout={logout}/>
    <main className="bw-account-main">
      <section className="bw-about-intro">
        <div>
          <span className="bw-eyebrow"><Compass size={17} aria-hidden/> ABOUT BRIWORLD</span>
          <h1>Made for curious players.</h1>
          <p>BriWorld brings the excitement of geography, strategy and friendly competition to your browser. Discover places, solve puzzles and play together, whether you're exploring solo or competing with friends.</p>
        </div>
        <Link to="/lobby" className="bw-primary"><Gamepad2 size={20} aria-hidden/> Find a game <ArrowRight size={17} aria-hidden/></Link>
      </section>
      <section className="bw-about-section" aria-labelledby="ways-to-play">
        <h2 id="ways-to-play" className="bw-about-section-title">Your game night, your way</h2>
        <div className="bw-about-grid">
          <article className="bw-about-tile"><Globe2 size={25} aria-hidden/><h3>Explore solo</h3><p>Build your knowledge with classic geography challenges or take on the daily circuit.</p></article>
          <article className="bw-about-tile"><UsersRound size={25} aria-hidden/><h3>Invite friends</h3><p>Join a private room using a code, or discover public matches for games that support them.</p></article>
          <article className="bw-about-tile"><Gamepad2 size={25} aria-hidden/><h3>Play your style</h3><p>Choose from quick quizzes, thoughtful puzzles, social prediction and cooperative challenges.</p></article>
        </div>
      </section>
      <section className="bw-about-section" aria-labelledby="game-collection">
        <span className="bw-eyebrow">THE COLLECTION</span><h2 id="game-collection" className="bw-about-section-title">{modes.length} ways to play</h2>
        <div className="bw-about-games">{modes.map(mode=><Link to="/lobby" state={{preferredMode:mode.id}} className="bw-about-game" key={mode.id}>
          <span className="bw-about-game-icon" aria-hidden>{mode.icon}</span><div className="min-w-0"><strong>{mode.title}</strong><p>{mode.description}</p></div><ArrowRight size={16} aria-hidden/>
        </Link>)}</div>
      </section>
      <section className="bw-about-section" aria-labelledby="built-title">
        <h2 id="built-title" className="bw-about-section-title">Built with care</h2>
        <div className="bw-about-tile">
          <p>BriWorld is a Go and React project with TypeScript, real-time WebSocket matches, PostgreSQL, Redis and responsive game interfaces. Multiplayer scores are managed by the server; no app download required.</p>
          <div className="bw-about-links" style={{marginTop:16}}>
            <a href="https://github.com/Flack74/BriWorld" target="_blank" rel="noopener noreferrer" className="bw-secondary"><Github size={18} aria-hidden/> Project source <ExternalLink size={15} aria-hidden/></a>
            <a href="https://github.com/Flack74" target="_blank" rel="noopener noreferrer" className="bw-secondary"><Github size={18} aria-hidden/> Developer <ExternalLink size={15} aria-hidden/></a>
            <a href="https://flack74.site" target="_blank" rel="noopener noreferrer" className="bw-secondary"><Globe2 size={18} aria-hidden/> Portfolio <ExternalLink size={15} aria-hidden/></a>
          </div>
        </div>
      </section>
      <footer className="bw-about-footer"><Heart size={16} aria-hidden/> Created with love and respect for Briella.</footer>
    </main>
  </div>;
};

export default About;
