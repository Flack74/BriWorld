import {backendOrigin} from "./apiBase";
import type { GameState } from "@/types/game";
export function flagImage(question: GameState["question"]):string|undefined {
 if(question?.flag_url){
  return new URL(question.flag_url,backendOrigin()).toString();
 }
 // During phased rollout only: older backends still provide a country code.
 return question?.flag_code ? `https://flagcdn.com/w640/${question.flag_code.toLowerCase()}.png` : undefined;
}
