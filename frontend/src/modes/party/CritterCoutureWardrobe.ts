// Item IDs carry an optional palette suffix. Keep the shapes shared so
// alternate colors add wardrobe depth without downloading more models.
const accents:Record<string,string>={mint:'#73b7a1',gold:'#d3a856',rose:'#d88ca6',ice:'#9dc8d8'};
export function wardrobeShape(id:string|undefined){return (id||'').split('-')[0]}
export function wardrobeColor(id:string|undefined,fallback:string){
 const suffix=(id||'').split('-')[1];
 return accents[suffix]||fallback;
}
export function hexLight(color:string,amount=.24){
 const n=parseInt(color.slice(1),16);
 const c=[n>>16,(n>>8)&255,n&255].map(v=>Math.round(v+(255-v)*amount).toString(16).padStart(2,'0'));
 return '#'+c.join('');
}
