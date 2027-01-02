import {chatBytes,nextChatBudget} from "./chatBudget";
test("size budget counts UTF8 emoji, Hindi and ASCII accurately",()=>{
 expect(chatBytes("a😀ह")).toBe(8);expect(chatBytes("😀".repeat(125))).toBe(500)
});
test("rapid sends refill at server rate",()=>{
 let b={tokens:6,last:100};
 for(let i=0;i<6;i++){const x=nextChatBudget(b,100);expect(x.allowed).toBe(true);b=x.budget}
 const denied=nextChatBudget(b,100);expect(denied.allowed).toBe(false);
 expect(nextChatBudget(denied.budget,600).allowed).toBe(true);
});
