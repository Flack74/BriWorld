import { RoomType } from "../../types/lobby";
import { UserRound, UsersRound, Globe2 } from "lucide-react";

interface Props {
  selected: RoomType;
  onChange: (type: RoomType) => void;
}

const options = [
  { value: "single" as const, label: "Solo", description: "At your pace", Icon: UserRound },
  { value: "private" as const, label: "With friends", description: "Invite by code", Icon: UsersRound },
  { value: "public" as const, label: "Public", description: "Meet players", Icon: Globe2 },
];

export function RoomTypeSelector({selected,onChange}: Props) {
  return <div className="bw-room-selector" role="group" aria-label="Play style">
    {options.map(({value, label, description, Icon}) => <button key={value} className={"bw-room-option" + (selected === value ? " is-selected" : "")} aria-pressed={selected === value} type="button" onClick={() => onChange(value)}>
      <Icon size={20} aria-hidden="true"/><span><strong>{label}</strong><small>{description}</small></span>
    </button>)}
  </div>;
}
