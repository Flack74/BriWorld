import { ArrowDown, ArrowRight, Compass, Globe2, Heart, UsersRound, Gamepad2, CalendarDays, Search, X, Github, Zap } from "lucide-react";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { getOrCreateGuestUsername } from "@/lib/guestUsername";
import { BriWorldNav } from "@/components/BriWorldNav";
import { GAME_MODES, MODE_VISIBILITY } from "@/constants/gameModes";
import { gameArtwork } from "@/constants/gameArtwork";
import { modeVisual } from "@/components/ModeBadge";
import "./home-editorial.css";

const modes = Object.values(GAME_MODES);
const supported = (mode: string, type: keyof typeof MODE_VISIBILITY) =>
  MODE_VISIBILITY[type].some(id => GAME_MODES[id]?.id === mode);
const filters = [
  { id: "all", label: "All games" },
  { id: "classic", label: "Geography" },
  { id: "party", label: "Strategy & social" },
  { id: "arcade", label: "Party & arcade" },
  { id: "daily", label: "Daily" },
] as const;
type Filter = typeof filters[number]["id"];
const playLink = (id: string) => `/lobby?mode=${encodeURIComponent(id)}`;

const Home = () => {
  const [isLoggedIn, setIsLoggedIn] = useState(() => !!localStorage.getItem("token"));
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const username = localStorage.getItem("username");
  useEffect(() => { if (!isLoggedIn) getOrCreateGuestUsername(); }, [isLoggedIn]);
  useEffect(() => {
    if (window.location.hash === "#games" || window.location.hash === "#how-to-play") {
      document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ block: "start" });
    }
  }, []);
  const handleLogout = () => {
    localStorage.removeItem("token"); localStorage.removeItem("refreshToken"); localStorage.removeItem("username");
    getOrCreateGuestUsername(); setIsLoggedIn(false);
  };
  const visible = modes.filter(mode => (filter === "all" || mode.family === filter) && mode.title.toLowerCase().includes(search.trim().toLowerCase()));
  const reset = () => { setFilter("all"); setSearch(""); };
  return (
    <div className="bw-app bw-editorial-home">
      <BriWorldNav loggedIn={isLoggedIn} username={username} onLogout={handleLogout}/>
      <main className="bw-editorial-main bw-container">
        <section className="bw-editorial-hero" aria-labelledby="hero-title">
          <div className="bw-editorial-hero-copy">
            <p className="bw-editorial-kicker"><span className="bw-editorial-dot"/> THE WORLD IS YOUR PLAYGROUND</p>
            <h1 id="hero-title">Choose your<br className="bw-hero-break"/> adventure<span>.</span></h1>
            <p>Explore solo, challenge friends, or meet new players in {modes.length} games.</p>
            <div className="bw-editorial-actions">
              <a className="bw-editorial-primary" href="#games">Explore games <ArrowDown size={18}/></a>
              <a className="bw-editorial-text" href="#how-to-play">How it works <ArrowRight size={17}/></a>
            </div>
            <div className="bw-editorial-meta"><span><Globe2 size={16}/> In your browser</span><span><UsersRound size={16}/> Solo & multiplayer</span></div>
          </div>
          <div className="bw-editorial-hero-art">
            <img src="/art/world-hero.svg" alt="" width="720" height="565" loading="eager"/>
            <div className="bw-editorial-art-caption"><span>BRIWORLD / FIELD NOTES</span><span>01 — {modes.length}</span></div>
            <Link to={playLink("DAILY_CIRCUIT")} className="bw-editorial-daily">
              <CalendarDays size={22} aria-hidden="true"/>
              <div><small>DAILY CHALLENGE</small><strong>Atlas Daily Circuit</strong><span>Three puzzles. A fresh circuit each day.</span></div>
              <ArrowRight size={20} aria-hidden="true"/>
            </Link>
          </div>
        </section>
        <section className="bw-arcade-discovery" aria-labelledby="arcade-collection"><div><p className="bw-editorial-kicker"><Gamepad2 size={17}/> NEW COLLECTION</p><h2 id="arcade-collection">Game night, reimagined.</h2><p>Original characters, cooperative chaos, hidden roles, creative challenges and playful miniature worlds.</p><button className="bw-editorial-primary" type="button" onClick={()=>{setSearch("");setFilter("arcade");document.getElementById("games")?.scrollIntoView({block:"start"});}}>Discover party & arcade <ArrowRight size={17}/></button></div><div className="bw-arcade-discovery-art">{["GHOSTLIGHT_HOTEL","CRITTER_COUTURE","CLOUDHOP_CREW"].map(id=><Link key={id} to={playLink(id)} aria-label={"Play "+GAME_MODES[id].title}><img src={gameArtwork(id)} alt="" loading="lazy" decoding="async"/><span>{GAME_MODES[id].title}</span></Link>)}</div></section>
        <section id="games" className="bw-editorial-discovery" aria-labelledby="games-heading">
          <header className="bw-editorial-section-head">
            <div><p className="bw-editorial-kicker">01 / THE COLLECTION</p><h2 id="games-heading">Find your next obsession.</h2><p>{modes.length} games. Different challenges. Find the one that fits your mood.</p></div>
            <label className="bw-editorial-search"><Search size={19} aria-hidden="true"/><input type="search" aria-label="Search games by name" placeholder="Search games" value={search} onChange={e=>setSearch(e.target.value)}/>{search && <button type="button" aria-label="Clear search" onClick={()=>setSearch("")}><X size={18}/></button>}</label>
          </header>
          <div className="bw-editorial-filterbar">
            <div role="group" aria-label="Game collection filters" className="bw-editorial-filters">{filters.map(f=><button type="button" key={f.id} aria-pressed={filter===f.id} onClick={()=>setFilter(f.id)}>{f.label}</button>)}</div>
            <p role="status">{visible.length} {visible.length === 1 ? "game" : "games"}</p>
          </div>
          <div className="bw-editorial-grid">
            {visible.map((mode,index)=>{
              const solo=supported(mode.id,"single"), multi=supported(mode.id,"private")||supported(mode.id,"public");
              return <article className="bw-editorial-game" key={mode.id}>
                <Link to={playLink(mode.id)} className="bw-editorial-game-link" aria-label={`Play ${mode.title}`}>
                  <div className="bw-editorial-game-art"><img src={gameArtwork(mode.id)} alt="" width="480" height="280" loading={index<4?"eager":"lazy"} decoding="async"/><span>{modeVisual(mode.id).label}</span></div>
                  <div className="bw-editorial-game-body">
                    <p className="bw-editorial-game-capability">{solo&&multi?"Solo / Multiplayer":solo?"Solo":"Multiplayer"}</p>
                    <h3>{mode.title}</h3><p>{mode.description}.</p>
                    <div className="bw-editorial-game-action"><span>Play now</span><ArrowRight size={18}/></div>
                  </div>
                </Link>
              </article>;
            })}
          </div>
          {!visible.length&&<div className="bw-editorial-empty"><Compass size={36}/><h3>No games on this map.</h3><p>Try a different search or collection.</p><button className="bw-editorial-primary" type="button" onClick={reset}>Show all games <ArrowRight size={16}/></button></div>}
        </section>
        <section id="how-to-play" className="bw-editorial-ways" aria-labelledby="ways-heading">
          <header><p className="bw-editorial-kicker">02 / PLAY YOUR WAY</p><h2 id="ways-heading">Your game.<br/>Your rules.</h2><p>Start with a game you love. Choose how you want to play, then jump in.</p><Link to="/lobby" className="bw-editorial-text">Set up a game <ArrowRight size={17}/></Link></header>
          <div className="bw-editorial-ways-list">
            <article><span>01</span><Compass size={30}/><div><h3>Find your own pace.</h3><p>Explore the world solo, sharpen your knowledge or take the daily challenge.</p></div></article>
            <article><span>02</span><UsersRound size={30}/><div><h3>Make it a game night.</h3><p>Create a private room and invite friends using a room code.</p></div></article>
            <article><span>03</span><Gamepad2 size={30}/><div><h3>Meet a new rival.</h3><p>Discover public matches and compete with other players in supported games.</p></div></article>
          </div>
        </section>
        <section className="bw-editorial-value" aria-labelledby="value-heading">
          <div><p className="bw-editorial-kicker">THE BRIWORLD DIFFERENCE</p><h2 id="value-heading">More than just games.</h2></div>
          <p><strong>Curiosity is the starting point.</strong> Geography, deduction, strategy and social play live in one browser experience. Discover a new challenge without downloading another app.</p>
        </section>
        <section className="bw-editorial-featured" aria-labelledby="featured-heading">
          <header className="bw-editorial-section-head"><div><p className="bw-editorial-kicker">03 / CURATED PICKS</p><h2 id="featured-heading">Worth another round.</h2><p>Two different kinds of adventure.</p></div></header>
          <div className="bw-editorial-feature-grid">
            {[{id:"WORLD_MAP",tag:"THE CLASSIC",title:"Make the map yours.",copy:"Name countries, claim territory and watch the world fill in."},{id:"CASEBOOK",tag:"THE MYSTERY",title:"Follow the evidence.",copy:"Investigate the clues and save your evidence tokens for the final deduction."}].map(f=><Link to={playLink(f.id)} key={f.id} className="bw-editorial-feature"><img src={gameArtwork(f.id)} alt="" width="480" height="280" loading="lazy" decoding="async"/><div><small>{f.tag}</small><h3>{f.title}</h3><p>{f.copy}</p><span>Play {modes.find(m=>m.id===f.id)?.title} <ArrowRight size={18}/></span></div></Link>)}
          </div>
        </section>
        <section className="bw-editorial-close">
          <div><p className="bw-editorial-kicker"><Zap size={16}/> THE NEXT MOVE IS YOURS</p><h2>Ready for your next adventure?</h2><p>Your next favorite game is just one click away.</p></div>
          <a href="#games" className="bw-editorial-primary">Explore the world <ArrowRight size={18}/></a>
        </section>
      </main>
      <footer className="bw-editorial-footer bw-container">
        <div><Link to="/" className="bw-editorial-footer-brand">Bri<span>World</span>.</Link><p>More than just games. One world of discovery.</p></div>
        <nav aria-label="Footer"><a href="#games">Games</a><Link to="/about">About</Link><Link to="/leaderboard">Leaderboard</Link><a href="https://github.com/Flack74/BriWorld" rel="noopener noreferrer" target="_blank"><Github size={16}/> Source</a></nav>
        <p className="bw-editorial-credit"><Heart size={14}/> Created with love and respect for Briella. <span>© {new Date().getFullYear()} BriWorld</span></p>
      </footer>
    </div>
  );
};
export default Home;
