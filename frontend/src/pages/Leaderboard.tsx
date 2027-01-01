import { API_BASE } from "@/lib/apiBase";
import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { LeaderboardEntry } from "@/types/ranking";
import RankBadge from "@/components/RankBadge";
import { BriWorldNav } from "@/components/BriWorldNav";
import { ArrowLeft, Crown, Medal, Trophy, RefreshCw, UsersRound, ArrowUpRight } from "lucide-react";

function Avatar({entry}:{entry:LeaderboardEntry}){
  const [failed,setFailed] = useState(false);
  return <span className="bw-global-avatar">{entry.avatar_url&&!failed?<img src={entry.avatar_url} alt="" className="h-full w-full object-cover" loading="lazy" onError={()=>setFailed(true)}/>:<span>{entry.username.charAt(0).toUpperCase()}</span>}</span>;
}
export default function Leaderboard() {
  const [leaderboard,setLeaderboard]=useState<LeaderboardEntry[]>([]);
  const [currentUser,setCurrentUser]=useState<LeaderboardEntry|null>(null);
  const [loading,setLoading]=useState(true);
  const [refreshing,setRefreshing]=useState(false);
  const [error,setError]=useState(false);
  const navigate=useNavigate();

  const fetchLeaderboard=useCallback(async ()=>{
    setRefreshing(true);
    try{
      const token=localStorage.getItem('token');
      const res=await fetch(`${API_BASE}/leaderboard?limit=100`,{headers:token?{Authorization:`Bearer ${token}`}:{}});
      if(!res.ok) throw new Error("Leaderboard unavailable");
      const data=await res.json();
      setLeaderboard(Array.isArray(data.leaderboard)?data.leaderboard:[]);
      setCurrentUser(data.current_user||null);
      setError(false);
    }catch{setError(true);}
    finally{setLoading(false);setRefreshing(false);}
  },[]);
  useEffect(()=>{
    void fetchLeaderboard();
    const interval=setInterval(()=>{if(!document.hidden)void fetchLeaderboard();},15000);
    return ()=>clearInterval(interval);
  },[fetchLeaderboard]);
  const firstThree=leaderboard.slice(0,3);
  const ownOutside=currentUser && !leaderboard.some(entry=>entry.id===currentUser.id);
  const entries = ownOutside && currentUser ? [...leaderboard,currentUser]:leaderboard;
  return <div className="bw-app">
    <BriWorldNav loggedIn={!!localStorage.getItem('token')} username={localStorage.getItem('username')}/>
    <main className="bw-container bw-global-main">
      <div className="bw-page-heading"><div><span className="bw-eyebrow"><Trophy size={16}/> COMPETITIVE PLAY</span><h1>Leaderboard.</h1><p>See who's climbed the ranks across BriWorld.</p></div><button className="bw-secondary" type="button" onClick={()=>navigate('/lobby')}><ArrowLeft size={16}/>Back to games</button></div>
      {loading ? <div className="bw-panel bw-loading-panel" role="status"><RefreshCw className="animate-spin" size={23}/><p>Loading rankings…</p></div> :
        <>
          {error&&<div className="bw-flash bw-flash-error" role="alert">Couldn't refresh rankings. <button type="button" onClick={()=>void fetchLeaderboard()} className="underline">Try again</button></div>}
          {firstThree.length>0&&<section className="bw-podium" aria-label="Top ranked players">
            {firstThree.map((entry,index)=><div className={"bw-podium-player pos-"+(index+1)} key={entry.id}>
                <div className="bw-podium-place">{index===0?<Crown size={22}/>:<Medal size={21}/>}<span>{index===0?"1st":index===1?"2nd":"3rd"} PLACE</span></div>
                <Avatar entry={entry}/><strong title={entry.username}>{entry.username}</strong>
                <div className="bw-podium-rating">{entry.rating.toLocaleString()}<small> rating</small></div>
                <RankBadge rank={entry.rank} tier={entry.rank_tier} size="sm"/>
              </div>)}
          </section>}
          {currentUser&&<section className="bw-current-position"><div><small>YOUR RANK</small><strong>#{currentUser.position??"—"}</strong></div><Avatar entry={currentUser}/><div className="min-w-0 flex-1"><strong className="block truncate">{currentUser.username}</strong><small>{currentUser.rating.toLocaleString()} rating · {currentUser.total_wins??0} wins</small></div><button type="button" className="bw-secondary" onClick={()=>navigate("/profile")}><span>Profile</span><ArrowUpRight size={16}/></button></section>}
          <section className="bw-global-table bw-panel">
            <div className="bw-section-head"><div><span className="bw-eyebrow">GLOBAL RANKINGS</span><h2>All players</h2><p className="text-sm text-muted-foreground mt-1">Ranked by rating, then total points and wins.</p></div><button type="button" className="bw-icon-button" disabled={refreshing} aria-label="Refresh leaderboard" onClick={()=>void fetchLeaderboard()}><RefreshCw size={18} className={refreshing?"animate-spin":""}/></button></div>
            {entries.length ? <div className="bw-ranking-list" role="table" aria-label="Global leaderboard">
              <div className="bw-ranking-head" role="row"><span role="columnheader">Rank</span><span role="columnheader">Player</span><span role="columnheader">Rating</span><span role="columnheader">Tier</span></div>
              {entries.map((entry,index)=>{
                const you=entry.id===currentUser?.id;
                return <div className={"bw-ranking-row"+(you?" is-you":"")} key={entry.id} role="row">
                  <div className="bw-ranking-position" role="cell">#{entry.position ?? (you&&ownOutside?"—":index+1)}</div>
                  <div className="bw-ranking-player" role="cell"><Avatar entry={entry}/><div className="min-w-0"><strong className="block truncate" title={entry.username}>{entry.username}{you&&<small> (You)</small>}</strong><span>{entry.total_wins??0} wins · {(entry.total_games??0).toLocaleString()} games</span></div></div>
                  <div className="bw-ranking-rating" role="cell">{entry.rating.toLocaleString()}</div>
                  <div className="bw-ranking-tier" role="cell"><RankBadge rank={entry.rank} tier={entry.rank_tier} size="sm"/></div>
                </div>;
              })}
            </div>:<div className="bw-empty-room"><UsersRound size={32}/><strong>{error?"Rankings are temporarily unavailable":"No ranked players yet"}</strong><p>{error?"Try refreshing in a moment.":"Play a game to begin your journey."}</p></div>}
          </section>
        </>}
    </main>
  </div>;
}
