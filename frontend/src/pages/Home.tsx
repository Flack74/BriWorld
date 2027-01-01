import { ArrowRight, Compass, Globe2, Heart, UsersRound, Gamepad2, CalendarDays, ChevronRight } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { getOrCreateGuestUsername } from "@/lib/guestUsername";
import { BriWorldNav } from "@/components/BriWorldNav";
import { GAME_MODES, MODE_VISIBILITY } from "@/constants/gameModes";
import { ModeBadge, modeVisual } from "@/components/ModeBadge";

const Home = () => {
  const navigate = useNavigate();
  const [isLoggedIn, setIsLoggedIn] = useState(() => !!localStorage.getItem("token"));
  const username = localStorage.getItem("username");
  useEffect(() => { if (!isLoggedIn) getOrCreateGuestUsername(); }, [isLoggedIn]);
  const handleLogout = () => {
    localStorage.removeItem("token"); localStorage.removeItem("refreshToken"); localStorage.removeItem("username");
    getOrCreateGuestUsername(); setIsLoggedIn(false);
  };
  const modes = Array.from(new Set([...MODE_VISIBILITY.single, ...MODE_VISIBILITY.private, ...MODE_VISIBILITY.public])).map(id => GAME_MODES[id]).filter(Boolean);
  const collections = [
    {title:"Explore the world",description:"Four geography classics",modes:modes.filter(m=>m.family==="classic")},
    {title:"Game night",description:"Strategy, deduction and social games",modes:modes.filter(m=>m.family==="party")},
  ];
  return (
    <div className="bw-app bw-home bw-atlas-home">
      <BriWorldNav loggedIn={isLoggedIn} username={username} onLogout={handleLogout}/>
      <main className="bw-container bw-home-main">
        <section className="bw-atlas-masthead">
          <div className="bw-atlas-copy">
            <p className="bw-atlas-kicker"><Compass size={15}/> THE WORLD IS YOUR PLAYGROUND</p>
            <h1>Choose your<br/>adventure<span>.</span></h1>
            <p className="bw-atlas-description">Explore solo, challenge friends, or meet new players in ten games.</p>
            <div className="bw-home-actions">
              <button className="bw-primary" onClick={()=>navigate("/lobby")}><Gamepad2 size={19}/> Play now <ArrowRight size={18}/></button>
              {isLoggedIn?<Link to="/friends" className="bw-atlas-secondary"><UsersRound size={17}/> Friends</Link>:<Link to="/register" className="bw-atlas-secondary">Create account <ChevronRight size={17}/></Link>}
            </div>
            <div className="bw-atlas-meta"><Globe2 size={15}/> <span>Free to play</span><i/> <span>1–6 players</span></div>
          </div>
          <div className="bw-atlas-map" aria-hidden="true"><span>BRIWORLD / ATLAS</span><div className="bw-atlas-compass"><Compass strokeWidth={1.2}/></div><span className="bw-atlas-coordinate">23° N · 18° E</span></div>
          <Link to="/lobby" state={{preferredMode:"DAILY_CIRCUIT"}} className="bw-daily-feature">
            <ModeBadge mode="DAILY_CIRCUIT" size="large"/><div><small>THE DAILY CHALLENGE</small><strong>Atlas Daily Circuit</strong><p>Three puzzles. A fresh circuit each day.</p></div><ArrowRight size={22}/>
          </Link>
        </section>
        <div className="bw-atlas-collections">
          {collections.map((category,index)=><section key={category.title} className="bw-atlas-collection" aria-labelledby={`collection-${index}`}>
            <header><div><h2 id={`collection-${index}`}>{category.title}</h2><p>{category.description}</p></div><span>{category.modes.length} games</span></header>
            <div className="bw-atlas-mode-list">
              {category.modes.map(mode=><Link to="/lobby" state={{preferredMode:mode.id}} className="bw-atlas-mode" key={mode.id}>
                <ModeBadge mode={mode.id}/><div className="min-w-0"><small>{modeVisual(mode.id).label}</small><strong>{mode.title}</strong><p>{mode.description}</p></div><ChevronRight size={18} aria-hidden="true"/>
              </Link>)}
            </div>
          </section>)}
        </div>
      </main>
      <footer className="bw-footer bw-container"><span><Heart size={15} aria-hidden="true"/> Created with love and respect for Briella.</span><Link to="/about">About BriWorld</Link></footer>
    </div>
  );
};
export default Home;
