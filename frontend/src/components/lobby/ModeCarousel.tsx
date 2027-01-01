import { useState } from "react";
import { Check, ArrowUpRight, Search } from "lucide-react";
import { GAME_MODES, isArcadeMode } from "@/constants/gameModes";
import { gameArtwork } from "@/constants/gameArtwork";
import { modeVisual } from "@/components/ModeBadge";
import { GameMode } from "../../types/lobby";

interface Props {
  modes: GameMode[];
  selectedMode: string | null;
  onSelect: (id: string) => void;
}

export function ModeCarousel({ modes, selectedMode, onSelect }: Props) {
  const [category,setCategory]=useState<"all"|"classic"|"party"|"arcade">("all");
  const [search,setSearch]=useState("");
  const filtered=modes.filter(mode=>(category==="all"||(category==="arcade"?isArcadeMode(mode.id):Object.values(GAME_MODES).find(m=>m.id===mode.id)?.family===category))&&mode.title.toLowerCase().includes(search.toLowerCase().trim()));
  return (
    <section aria-label="Game modes">
      <div className="bw-section-head bw-mode-heading">
        <div><h2>Choose your game</h2></div>
        <span className="bw-count">{filtered.length} available</span>
      </div>
      <div className="bw-lobby-filter"><div role="group" aria-label="Filter game modes">{(["all","classic","party","arcade"] as const).map(key=><button key={key} type="button" aria-pressed={category===key} onClick={()=>setCategory(key)}>{({all:"All games",classic:"Geography",party:"Strategy & social",arcade:"Party & arcade"})[key]}</button>)}</div><label><Search size={15}/><input type="search" value={search} onChange={e=>setSearch(e.target.value)} aria-label="Find game" placeholder="Find game"/></label></div>
      <div className="bw-mode-grid">
        {filtered.map((mode) => {
          const selected = selectedMode === mode.id;
          return (
            <button type="button" key={mode.id} className={"bw-mode-card" + (selected ? " is-selected" : "")} style={{"--mode-hue":modeVisual(mode.id).hue} as React.CSSProperties} aria-pressed={selected} onClick={() => onSelect(mode.id)}>
              <span className="bw-mode-card-top"><img className="bw-lobby-art" src={gameArtwork(mode.id)} alt="" width="84" height="49" loading="lazy" decoding="async"/><span className="bw-mode-check">{selected ? <Check size={16}/> : <ArrowUpRight size={16}/>}</span></span>
              <small className="bw-mode-genre">{modeVisual(mode.id).label}</small><span className="bw-mode-title">{mode.title}</span>
              <span className="bw-mode-copy">{mode.description}</span>
            </button>
          );
        })}
      </div>{filtered.length===0&&<p className="text-sm text-muted-foreground py-4">No games match this filter.</p>}
    </section>
  );
}
