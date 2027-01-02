import { wardrobeShape,wardrobeColor,hexLight } from './CritterCoutureWardrobe';
const palette = {
  fox: {fur: '#db805d', accent:'#fff0d7', dark:'#643c44', inner:'#f6b0a1'},
  frog: {fur: '#99b976', accent:'#e9ecc0', dark:'#516a43', inner:'#d8a0a1'},
  raccoon: {fur: '#b1a9be', accent:'#ede4cf', dark:'#51495e', inner:'#d1a3bd'},
};
type Species = keyof typeof palette;
export function CritterPortrait({items}:{items:string[]}){
 const species=(items[0]||'fox') as Species,p=palette[species]||palette.fox;
 const hat=wardrobeShape(items[1]),wear=wardrobeShape(items[2]),prop=wardrobeShape(items[3]);
 const hc=(c:string)=>wardrobeColor(items[1],c),wc=(c:string)=>wardrobeColor(items[2],c),pc=(c:string)=>wardrobeColor(items[3],c);
 return <svg viewBox="0 0 180 190" role="img" aria-label={`${species} with ${items.slice(1).filter(Boolean).join(", ")}`}>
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
  {hat==='beret'&&<g transform="rotate(-12 90 50)"><ellipse cx="90" cy="43" rx="46" ry="13" fill={hc("#8c456d")}/><path d="M89 31v-7" stroke={hexLight(hc("#a7557c"))} strokeWidth="5" strokeLinecap="round"/></g>}
  {hat==='sunhat'&&<g fill={hc("#eec57b")}><ellipse cx="90" cy="54" rx="56" ry="10"/><path d="M58 51Q55 18 90 22Q125 18 122 51Z"/><path d="M58 49h64" stroke="#d67391" strokeWidth="8"/></g>}
  {hat==='crown'&&<g fill={hc("#efc269")}><path d="M60 54L52 21L75 36L90 12L105 36L128 21L120 54Z"/><circle cx="90" cy="39" r="7" fill="#cf729c"/></g>}
  {hat==='antenna'&&<g stroke="#efce72" strokeWidth="4" fill="#f6dc86"><path d="M68 50L56 19M112 50L124 19"/><circle cx="55" cy="17" r="8"/><circle cx="125" cy="17" r="8"/></g>}
  {hat==='chef'&&<g fill="#fff1dc"><rect x="62" y="32" width="56" height="23" rx="5"/><circle cx="64" cy="29" r="16"/><circle cx="90" cy="21" r="22"/><circle cx="116" cy="29" r="16"/></g>}
  {hat==='beanie'&&<g fill="#ca774c"><path d="M51 49Q45 19 90 18Q135 19 129 49Z"/><rect x="50" y="43" width="80" height="12" rx="6" fill="#a85e45"/><circle cx="90" cy="13" r="10" fill="#f4c38a"/></g>}
  {hat==='flowerclip'&&<g transform="translate(124 45)" fill="#f6df96">{[0,1,2,3,4,5].map(i=><ellipse key={i} cx="0" cy="-9" rx="6" ry="8" transform={`rotate(${i*60})`}/>)}<circle r="6" fill="#df9f5e"/></g>}
  {hat==='visor'&&<g><path d="M44 49Q89 35 136 49L129 60H51Z" fill="#7bbcd4"/><ellipse cx="90" cy="60" rx="42" ry="8" fill="#4b829e"/><rect x="80" y="47" width="21" height="7" rx="3" fill="#f2ddb5"/></g>}
  {wear==='scarf' &&<g fill={wc("#d85b72")}><rect x="60" y="119" width="60" height="13" rx="6"/><rect x="94" y="120" width="15" height="31" rx="6" transform="rotate(-12 94 120)"/></g>}
  {wear==='cape'&&<path d="M64 120L47 163L90 170L133 163L116 120L90 130Z" fill={wc("#615078")}/>}
  {wear==='floatie'&&<ellipse cx="90" cy="148" rx="38" ry="11" fill="none" stroke="#ef99b8" strokeWidth="13"/>}
  {wear==='tux'&&<g><path d="M59 127L90 141L121 127L115 162H65Z" fill={wc("#30445c")}/><path d="M77 130L90 156L103 130" fill="#f3e8d9"/><path d="M76 128L90 135L104 128L105 140L90 135L75 140Z" fill="#813e67"/></g>}
  {wear==='spacecoat'&&<g><path d="M62 126H118L115 161H65Z" fill={wc("#7467bd")}/><path d="M90 130v28" stroke="#bbafe3" strokeWidth="5"/><circle cx="107" cy="138" r="6" fill="#f2d27c"/></g>}
  {wear==='apron'&&<g><path d="M67 126H113L119 162H61Z" fill="#be7a61"/><rect x="77" y="145" width="26" height="13" rx="3" fill="#f0d0ae"/><path d="M70 125L74 113M110 125L106 113" stroke="#f0d0ae" strokeWidth="4"/></g>}
  {wear==='vest'&&<g><path d="M62 125H118L115 161H65Z" fill="#7f9879"/><path d="M85 126L90 158L95 126" fill="#e2c8a5"/><rect x="69" y="145" width="14" height="12" rx="2" fill="#526f63"/><rect x="97" y="145" width="14" height="12" rx="2" fill="#526f63"/></g>}
  {wear==='hoodie'&&<g><path d="M61 125H119L115 161H65Z" fill="#8669b0"/><path d="M68 123Q90 138 112 123" stroke="#b8a4d0" strokeWidth="9" fill="none"/><rect x="78" y="147" width="24" height="11" rx="4" fill="#b8a4d0"/></g>}
  {prop==='bouquet'&&<g transform="translate(140 136)"><path d="M0 20L-11-12M0 20L11-12M0 20V-22" stroke="#709b65" strokeWidth="3"/><g fill={pc('#e99ab6')}><circle cx="-11" cy="-13" r="9"/><circle cy="-21" r="9"/><circle cx="11" cy="-13" r="9"/></g><g fill="#f7d27b"><circle cx="-11" cy="-13" r="3"/><circle cy="-21" r="3"/><circle cx="11" cy="-13" r="3"/></g></g>}
  {prop==='wand'&&<g><path d="M139 151L155 116" stroke="#d3a856" strokeWidth="5" strokeLinecap="round"/><path d="M154 99L159 110L171 110L162 118L165 130L154 123L144 130L147 118L138 110L150 110Z" fill={pc('#f4d15f')}/></g>}
  {prop==='umbrella'&&<g><path d="M146 155V113" stroke="#d8b5a1" strokeWidth="4"/><path d="M121 112Q145 77 169 112Z" fill={pc('#bc719e')}/><path d="M146 112V105" stroke="#f5d6d6" strokeWidth="2"/></g>}
  {prop==='camera'&&<g><rect x="128" y="129" width="29" height="20" rx="4" fill="#557884"/><circle cx="144" cy="139" r="7" fill="#40525f"/><circle cx="144" cy="139" r="4" fill="#a6d5cf"/></g>}
  {prop==='scepter'&&<g><path d="M141 152L150 112" stroke="#dfb96a" strokeWidth="5"/><circle cx="151" cy="112" r="10" fill="#ca729c"/></g>}
  {prop==='book'&&<g><rect x="127" y="125" width="29" height="30" rx="3" fill="#a66c83"/><rect x="131" y="129" width="22" height="22" rx="2" fill="#e8c6ac"/><path d="M131 136h20M131 141h16" stroke="#956579" strokeWidth="2"/></g>}
  {prop==='tea'&&<g><ellipse cx="143" cy="151" rx="20" ry="4" fill="#f7e3e0"/><path d="M132 131H154L151 149H135Z" fill="#d6a8bd"/><circle cx="157" cy="138" r="6" fill="none" stroke="#d6a8bd" strokeWidth="3"/></g>}
  {prop==='lantern'&&<g><rect x="133" y="126" width="20" height="26" rx="3" fill="#ffda83" stroke="#a67550" strokeWidth="3"/><path d="M133 126L143 117L153 126Z" fill="#a67550"/><circle cx="143" cy="116" r="4" fill="none" stroke="#a67550" strokeWidth="2"/></g>}
 </svg>;
}

