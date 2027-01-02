import type {GameState} from "@/types/game";
import type {PartySnapshot} from "@/modes/party/types";
export interface PartyFrame {roundId:number;state:PartySnapshot}

/** A public room snapshot and the viewer's private phase snapshot may arrive
 * in either order. Never render (or tag an action with) a new public epoch
 * while displaying an old private instruction. Private frame owns party score. */
export function projectPartyFrame(gameState:GameState|null,frame:PartyFrame|null):GameState|null{
 if(!gameState)return null;
 if(!frame||gameState.round_id!==frame.roundId)return {...gameState,party:undefined};
 return {...gameState,party:frame.state,scores:frame.state.scores,current_round:frame.state.round,total_rounds:frame.state.total};
}
export function partyActionEpoch(rendered:GameState|null,frame:PartyFrame|null):number|null{
 return rendered?.party&&frame&&rendered.round_id===frame.roundId?frame.roundId:null;
}

/** Capture the epoch of the visible prompt, not the latest socket event.
 * An event may advance the authoritative round before React paints it. */
export function renderedActionEpoch(rendered:GameState|null,latestEpoch:number):number|null{
 const epoch=rendered?.round_id;
 return epoch && epoch===latestEpoch?epoch:null;
}
