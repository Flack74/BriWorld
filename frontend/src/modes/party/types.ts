export interface PartyAction {
  kind: string;
  choice?: string;
  number?: number;
  choices?: string[];
  text?: string;
}
export interface PartySnapshot {
  round: number;
  total: number;
  phase: 'playing' | 'reveal' | 'done';
  title: string;
  instruction: string;
  scores: Record<string, number>;
  locked: string[];
  data: Record<string, unknown>;
}
export interface PartyModeProps {
  state: PartySnapshot;
  username: string;
  onAction: (action: PartyAction) => void;
  timeRemaining: number;
}
