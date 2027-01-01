import { Hash } from "lucide-react";

interface Props {
  value: string;
  onChange: (value: string) => void;
}

export function RoomCodeInput({value,onChange}: Props) {
  const invalid=!!value&&!/^[A-HJ-NP-Z2-9]{6}$/.test(value);
  return <div className="bw-room-code">
    <div><label htmlFor="room-code">Have an invite code?</label><p>Enter the room code, or leave empty to host your own room.</p></div>
    <div className="bw-code-field"><Hash size={17} aria-hidden="true"/><input id="room-code" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="ABC234" aria-invalid={invalid} aria-describedby={invalid?"room-code-help":undefined} value={value} onChange={e=>onChange(e.target.value)} maxLength={6}/></div>
    {invalid&&<p id="room-code-help" className="text-xs text-muted-foreground">Use the six-character code from your friend.</p>}
  </div>;
}
