const palette = {
  fox: {fur: '#db805d', accent:'#fff0d7', dark:'#643c44', inner:'#f6b0a1'},
  frog: {fur: '#99b976', accent:'#e9ecc0', dark:'#516a43', inner:'#d8a0a1'},
  raccoon: {fur: '#b1a9be', accent:'#ede4cf', dark:'#51495e', inner:'#d1a3bd'},
};
type Species = keyof typeof palette;
export function CritterPortrait({items}:{items:string[]}){
 const species=(items[0]||'fox') as Species,p=palette[species]||palette.fox;
 const hat=items[1],wear=items[2];
 return <svg viewBox="0 0 180 190" role="img" aria-label={`${species} with ${hat||'no hat'} and ${wear||'plain attire'}`}>
  <ellipse cx="90" cy="172" rx="62" ry="8" fill="#241a2b" opacity=".35"/>
  <ellipse cx="130" cy="131" rx="30" ry="15" fill={p.fur} transform="rotate(-35 130 131)"/>
  <ellipse cx="90" cy="136" rx="32" ry="40" fill={p.fur}/>
  <ellipse cx="90" cy="142" rx="21" ry="28" fill={p.accent}/>
  <path d="M56 121Q34 129 51 146M123 121Q146 129 129 146" stroke={p.fur} strokeWidth="22" strokeLinecap="round" fill="none"/>
  <ellipse cx="69" cy="169" rx="23" ry="12" fill={p.dark}/><ellipse cx="111" cy="169" rx="23" ry="12" fill={p.dark}/>
  {species==='fox'?<g><path d="M48 72L35 23Q35 16 42 20L75 55M132 72L145 23Q145 16 138 20L105 55" fill={p.fur}/><path d="M48 57L44 31L64 54M132 57L136 31L116 54" fill={p.inner}/></g>:<g><circle cx="49" cy="53" r="22" fill={p.fur}/><circle cx="131" cy="53" r="22" fill={p.fur}/><circle cx="49" cy="51" r="12" fill={p.inner}/><circle cx="131" cy="51" r="12" fill={p.inner}/></g>}
  <ellipse cx="90" cy="87" rx="58" ry="48" fill={p.fur}/>
  {species==='raccoon'&&<g fill={p.dark}><ellipse cx="65" cy="81" rx="23" ry="16"/><ellipse cx="115" cy="81" rx="23" ry="16"/></g>}
  <ellipse cx="90" cy="111" rx="36" ry="20" fill={p.accent}/>
  <g fill="#2c2434"><ellipse cx="66" cy="84" rx="9" ry="13"/><ellipse cx="114" cy="84" rx="9" ry="13"/><ellipse cx="90" cy="102" rx="7" ry="5"/></g>
  <g fill="#fff3db"><circle cx="63" cy="80" r="3"/><circle cx="111" cy="80" r="3"/></g>
  <path d="M80 112Q90 122 100 112" stroke={p.dark} strokeWidth="3" fill="none" strokeLinecap="round"/>
  <g fill="#f5a4ab" opacity=".8"><ellipse cx="50" cy="103" rx="9" ry="5"/><ellipse cx="130" cy="103" rx="9" ry="5"/></g>
  {hat==='beret'&&<g transform="rotate(-12 90 50)"><ellipse cx="90" cy="43" rx="46" ry="13" fill="#8c456d"/><path d="M89 31v-7" stroke="#a7557c" strokeWidth="5" strokeLinecap="round"/></g>}
  {hat==='sunhat'&&<g fill="#eec57b"><ellipse cx="90" cy="54" rx="56" ry="10"/><path d="M58 51Q55 18 90 22Q125 18 122 51Z"/><path d="M58 49h64" stroke="#d67391" strokeWidth="8"/></g>}
  {hat==='crown'&&<g fill="#efc269"><path d="M60 54L52 21L75 36L90 12L105 36L128 21L120 54Z"/><circle cx="90" cy="39" r="7" fill="#cf729c"/></g>}
  {hat==='antenna'&&<g stroke="#efce72" strokeWidth="4" fill="#f6dc86"><path d="M68 50L56 19M112 50L124 19"/><circle cx="55" cy="17" r="8"/><circle cx="125" cy="17" r="8"/></g>}
  {hat==='chef'&&<g fill="#fff1dc"><rect x="62" y="32" width="56" height="23" rx="5"/><circle cx="64" cy="29" r="16"/><circle cx="90" cy="21" r="22"/><circle cx="116" cy="29" r="16"/></g>}
  {wear==='scarf'&&<g fill="#d85b72"><rect x="60" y="119" width="60" height="13" rx="6"/><rect x="94" y="120" width="15" height="31" rx="6" transform="rotate(-12 94 120)"/></g>}
  {wear==='cape'&&<path d="M64 120L47 163L90 170L133 163L116 120L90 130Z" fill="#615078"/>}
  {wear==='floatie'&&<ellipse cx="90" cy="148" rx="38" ry="11" fill="none" stroke="#ef99b8" strokeWidth="13"/>}
  {wear==='tux'&&<g><path d="M59 127L90 141L121 127L115 162H65Z" fill="#30445c"/><path d="M77 130L90 156L103 130" fill="#f3e8d9"/><path d="M76 128L90 135L104 128L105 140L90 135L75 140Z" fill="#813e67"/></g>}
  {wear==='spacecoat'&&<g><path d="M62 126H118L115 161H65Z" fill="#7467bd"/><path d="M90 130v28" stroke="#bbafe3" strokeWidth="5"/><circle cx="107" cy="138" r="6" fill="#f2d27c"/></g>}
 </svg>;
}

