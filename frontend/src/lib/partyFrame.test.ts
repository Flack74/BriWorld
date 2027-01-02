import {projectPartyFrame,partyActionEpoch,renderedActionEpoch} from "./partyFrame";
import type {GameState} from "@/types/game";
import type {PartySnapshot} from "@/modes/party/types";
const snap=(epoch:number):GameState=>({round_id:epoch,scores:{bob:0},current_round:1,total_rounds:3} as unknown as GameState);
const state={round:2,total:3,phase:"playing",title:"Secret",instruction:"choose",scores:{bob:11},locked:[],data:{private:"old"}} as PartySnapshot;
test("old private frame never gets displayed or sent with a newer public epoch",()=>{
 const old={roundId:10,state};
 const view=projectPartyFrame(snap(11),old);
 expect(view?.party).toBeUndefined();
 expect(partyActionEpoch(view,old)).toBeNull();
 const newFrame={roundId:11,state:{...state,data:{private:"new"}}};
 const synced=projectPartyFrame(snap(11),newFrame);
 expect(synced?.party?.data.private).toBe("new");
 expect(synced?.scores.bob).toBe(11);
 expect(synced?.current_round).toBe(2);
 expect(partyActionEpoch(synced,newFrame)).toBe(11);
});
test("no action epoch until private state is admitted and aligned",()=>{
 expect(partyActionEpoch(projectPartyFrame(snap(5),null),null)).toBeNull();
 expect(projectPartyFrame(null,{roundId:5,state})).toBeNull();
 expect(projectPartyFrame(snap(4),{roundId:5,state})?.party).toBeUndefined();
});

test("a classic answer or map paint cannot acquire the epoch of a prompt not yet rendered",()=>{
 expect(renderedActionEpoch(snap(6),7)).toBeNull();
 expect(renderedActionEpoch(snap(7),7)).toBe(7);
 expect(renderedActionEpoch(null,7)).toBeNull();
});
