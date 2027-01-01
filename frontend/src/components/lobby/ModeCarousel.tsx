import { Check, ArrowUpRight } from "lucide-react";
import { gameArtwork } from "@/constants/gameArtwork";
import { modeVisual } from "@/components/ModeBadge";
import { GameMode } from "../../types/lobby";

interface Props {
  modes: GameMode[];
  selectedMode: string | null;
  onSelect: (id: string) => void;
}

export function ModeCarousel({ modes, selectedMode, onSelect }: Props) {
  return (
    <section aria-label="Game modes">
      <div className="bw-section-head bw-mode-heading">
        <div><h2>Choose your game</h2></div>
        <span className="bw-count">{modes.length} available</span>
      </div>
      <div className="bw-mode-grid">
        {modes.map((mode) => {
          const selected = selectedMode === mode.id;
          return (
            <button type="button" key={mode.id} className={"bw-mode-card" + (selected ? " is-selected" : "")} style={{"--mode-hue":modeVisual(mode.id).hue} as React.CSSProperties} aria-pressed={selected} onClick={() => onSelect(mode.id)}>
              <span className="bw-mode-card-top"><img className="bw-lobby-art" src={gameArtwork(mode.id)} alt="" width="84" height="49" loading="lazy" decoding="async"/><span className="bw-mode-check">{selected ? <Check size={16}/> : <ArrowUpRight size={16}/>}</span></span>
              <small className="bw-mode-genre">{modeVisual(mode.id).label}</small><span className="bw-mode-title">{mode.title}</span>
              <span className="bw-mode-copy">{mode.description}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
