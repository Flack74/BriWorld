import { Check, ArrowUpRight } from "lucide-react";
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
        <div><div className="bw-eyebrow">GAME COLLECTION</div><h2>Choose your game</h2></div>
        <span className="bw-count">{modes.length} available</span>
      </div>
      <div className="bw-mode-grid">
        {modes.map((mode, index) => {
          const selected = selectedMode === mode.id;
          return (
            <button type="button" key={mode.id} className={"bw-mode-card" + (selected ? " is-selected" : "")} aria-pressed={selected} onClick={() => onSelect(mode.id)}>
              <span className="bw-mode-card-top"><span className="bw-mode-symbol" data-color={index % 6} aria-hidden="true">{mode.icon}</span><span className="bw-mode-check">{selected ? <Check size={16}/> : <ArrowUpRight size={16}/>}</span></span>
              <span className="bw-mode-title">{mode.title}</span>
              <span className="bw-mode-copy">{mode.description}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
