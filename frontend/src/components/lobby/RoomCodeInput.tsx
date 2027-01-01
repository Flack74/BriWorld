import { Hash } from "lucide-react";

interface Props {
  value: string;
  onChange: (value: string) => void;
}

export function RoomCodeInput({value,onChange}: Props) {
  return <div className="bw-room-code">
    <div><label htmlFor="room-code">Have an invite code?</label><p>Enter the room code, or leave empty to host your own room.</p></div>
    <div className="bw-code-field"><Hash size={17} aria-hidden="true"/><input id="room-code" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="ABC123" value={value} onChange={e=>onChange(e.target.value)} maxLength={6}/></div>
  </div>;
}
