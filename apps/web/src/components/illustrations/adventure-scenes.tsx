/**
 * Issue #135, round 3: scenes that carry the illustrated adventure into
 * Explore, Portfolio, Parent and onboarding. Original SVG drawn for Cresco:
 * no logos, no real brands, no people from real life. All decorative
 * (aria-hidden); every screen keeps its own text.
 */
import { A, Birds, Bush, Cloud, Flowers, GrassTufts, Pine, RoundTree, useUid } from "./adventure";

type SceneProps = { className?: string };

/** Shared ground: three gradient hills, crest highlights and a soft haze. */
function Ground({ u, y = 236 }: { u: string; y?: number }) {
  return (
    <g>
      <defs>
        <linearGradient id={`${u}-g1`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#a8e6bf"/><stop offset="1" stopColor="#5cba86"/></linearGradient>
        <linearGradient id={`${u}-g2`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#6cc792"/><stop offset="1" stopColor="#2f9467"/></linearGradient>
        <linearGradient id={`${u}-g3`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#3aa271"/><stop offset="1" stopColor="#147b56"/></linearGradient>
      </defs>
      <path d={`M-40 ${y} Q120 ${y - 30} 280 ${y - 6} T700 ${y - 14} V340 H-40 Z`} fill={`url(#${u}-g1)`}/>
      <path d={`M-40 ${y} Q120 ${y - 30} 280 ${y - 6} T700 ${y - 14}`} fill="none" stroke="#d6f5e1" strokeOpacity=".8" strokeWidth="2"/>
      <path d={`M-40 ${y + 38} Q180 ${y + 8} 360 ${y + 32} T700 ${y + 20} V340 H-40 Z`} fill={`url(#${u}-g2)`}/>
      <path d={`M-40 ${y + 64} Q220 ${y + 44} 440 ${y + 62} T700 ${y + 54} V340 H-40 Z`} fill={`url(#${u}-g3)`}/>
    </g>
  );
}

function Window({ x, y, w = 12, h = 12, lit = true }: { x: number; y: number; w?: number; h?: number; lit?: boolean }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="2" fill={lit ? "#ffe9a8" : "#cfe3f6"}/>
      <path d={`M${x + 1.5} ${y + 1.5} l${w * 0.45} 0 l-${w * 0.45} ${h * 0.45}z`} fill="#fff" opacity=".55"/>
    </g>
  );
}

/** Explore (story companies): a small high street of invented shops. */
export function MarketStreetScene({ className }: SceneProps) {
  const u = useUid();
  return (
    <svg viewBox="0 0 640 320" preserveAspectRatio="xMaxYMax slice" overflow="visible" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${u}-road`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#f6e3b8"/><stop offset="1" stopColor="#e9cf98"/></linearGradient>
      </defs>
      <circle cx="580" cy="60" r="70" fill="#ffe3a3" opacity=".25"/><circle cx="580" cy="60" r="24" fill="#ffe09a"/>
      <Cloud x={420} y={66} s={.8}/><Cloud x={250} y={40} s={.55} opacity={.7}/><Birds x={330} y={90}/>
      <Ground u={u} y={244}/>
      {/* bunting */}
      <path d="M230 120 Q420 156 640 118" stroke={A.woodDark} strokeWidth="1.5" fill="none"/>
      {Array.from({ length: 10 }, (_, i) => { const x = 246 + i * 40; const y = 124 + Math.sin(i / 9 * Math.PI) * 26; return <path key={i} d={`M${x} ${y} l12 0 l-6 15z`} fill={[A.coral, A.amber, A.violetMid, "#3fb57a"][i % 4]}/>; })}
      {/* bookshop */}
      <g transform="translate(250 150)">
        <rect width="96" height="100" rx="5" fill="#eef4fb"/><path d="M-8 4 L48 -30 L104 4 Z" fill="#5d7f9b"/><path d="M48 -30 L104 4 H74 Z" fill="#4a6884"/>
        <rect x="12" y="14" width="72" height="16" rx="4" fill="#fff" stroke="#cfe3f6"/>
        <g fill={A.violetMid}><rect x="22" y="18" width="4" height="9" rx="1"/><rect x="28" y="17" width="4" height="10" rx="1" fill={A.coral}/><rect x="34" y="18" width="4" height="9" rx="1" fill="#3fb57a"/></g>
        <Window x={12} y={42} w={30} h={24}/><Window x={54} y={42} w={30} h={24} lit={false}/>
        <rect x="36" y="72" width="24" height="28" rx="2" fill={A.woodDark}/><circle cx="55" cy="87" r="1.6" fill={A.amber}/>
      </g>
      {/* grocery with awning and fruit crates */}
      <g transform="translate(360 132)">
        <rect width="110" height="118" rx="5" fill="#fff6e4"/><rect x="-6" y="-12" width="122" height="16" rx="5" fill={A.forest}/>
        {Array.from({ length: 8 }, (_, i) => <path key={i} d={`M${-4 + i * 15} 18 h15 v12 q-7.5 7 -15 0z`} fill={i % 2 ? "#fff" : "#3fb57a"}/>)}
        <Window x={12} y={42} w={36} h={28}/><Window x={62} y={42} w={36} h={28}/>
        <rect x="42" y="78" width="26" height="40" rx="2" fill="#5d7f9b"/>
        <g transform="translate(-14 96)"><rect width="30" height="22" rx="3" fill={A.wood}/><circle cx="8" cy="-1" r="5" fill={A.coral}/><circle cx="18" cy="-2" r="5" fill="#f6c76a"/><circle cx="26" cy="0" r="4" fill="#3fb57a"/></g>
        <g transform="translate(94 96)"><rect width="30" height="22" rx="3" fill={A.wood}/><circle cx="7" cy="-1" r="5" fill="#3fb57a"/><circle cx="17" cy="-2" r="5" fill={A.coral}/><circle cx="25" cy="0" r="4" fill={A.amber}/></g>
      </g>
      {/* bakery */}
      <g transform="translate(500 158)">
        <rect width="92" height="92" rx="5" fill="#fff1e6"/><path d="M-8 4 L46 -28 L100 4 Z" fill="#cf6a3c"/><path d="M46 -28 L100 4 H72 Z" fill="#b3542b"/>
        {Array.from({ length: 6 }, (_, i) => <path key={i} d={`M${2 + i * 15} 10 h15 v11 q-7.5 6 -15 0z`} fill={i % 2 ? "#fff" : A.coral}/>)}
        <Window x={10} y={34} w={28} h={22}/><rect x="50" y="56" width="24" height="36" rx="2" fill={A.woodDark}/>
        <g transform="translate(24 45)"><ellipse rx="9" ry="5" fill={A.amberDeep}/><path d="M-6 -2 l3 3 M0 -3 l3 3 M5 -2 l2 2" stroke="#fff3c4" strokeWidth="1.2"/></g>
      </g>
      {/* lamp post, street, trees */}
      <g transform="translate(482 246)"><path d="M0 0 V-74" stroke={A.ink} strokeWidth="3.5"/><rect x="-7" y="-88" width="14" height="15" rx="3" fill={A.ink}/><rect x="-4.5" y="-85" width="9" height="9" rx="2" fill="#ffe3a3"/></g>
      <path d="M200 250 H660 V268 H200 Z" fill={`url(#${u}-road)`}/>
      <g fill="#d9bd85">{Array.from({ length: 18 }, (_, i) => <rect key={i} x={208 + i * 25} y={254 + (i % 2) * 6} width="17" height="4" rx="2"/>)}</g>
      <RoundTree x={226} y={262} s={1.15}/><Pine x={622} y={290} s={1.2} dark/><Pine x={600} y={300} s={.9}/>
      <Bush x={340} y={292} s={.9} berries/><Bush x={160} y={300} s={.8}/>
      <Flowers points={[[280, 300, "#fff"], [296, 306, A.amber], [440, 300, A.lavender], [560, 304, "#fff"], [190, 296, A.amber]]}/>
      <GrassTufts points={[[250, 312], [380, 310], [520, 312]]} color="#0d5c40"/>
    </svg>
  );
}

/** Real companies: a calm city skyline, a shop front, a warehouse and a delivery van. No logos. */
export function CityScene({ className }: SceneProps) {
  const u = useUid();
  return (
    <svg viewBox="0 0 640 320" preserveAspectRatio="xMaxYMax slice" overflow="visible" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${u}-tower`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#d6ccf9"/><stop offset="1" stopColor="#a796e6"/></linearGradient>
        <linearGradient id={`${u}-tower2`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#c3e0f7"/><stop offset="1" stopColor="#8fbfe6"/></linearGradient>
        <linearGradient id={`${u}-glass`} x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#e7f3fd"/><stop offset="1" stopColor="#a9cdf0"/></linearGradient>
      </defs>
      <circle cx="590" cy="56" r="66" fill="#ffe3a3" opacity=".25"/><circle cx="590" cy="56" r="22" fill="#ffe09a"/>
      <Cloud x={470} y={74} s={.75}/><Cloud x={300} y={50} s={.5} opacity={.7}/><Birds x={380} y={100}/>
      {/* skyline */}
      {[[250, 120, 40, "tower"], [296, 92, 46, "tower2"], [348, 132, 36, "tower"], [392, 74, 50, "tower2"], [448, 112, 42, "tower"], [496, 96, 48, "tower2"], [550, 134, 40, "tower"], [596, 100, 44, "tower2"]].map(([x, y, w, t], i) => (
        <g key={i}>
          <rect x={x as number} y={y as number} width={w as number} height={250 - (y as number)} rx="4" fill={`url(#${u}-${t})`}/>
          <rect x={(x as number) + (w as number) * 0.62} y={y as number} width={(w as number) * 0.38} height={250 - (y as number)} fill="#5a48ad" opacity=".14"/>
          {Array.from({ length: Math.floor((236 - (y as number)) / 18) }, (_, r) => (
            <g key={r} fill="#fff" opacity={(r + i) % 3 ? .55 : .9}>
              <rect x={(x as number) + 7} y={(y as number) + 10 + r * 18} width="8" height="8" rx="1.5"/>
              <rect x={(x as number) + (w as number) - 15} y={(y as number) + 10 + r * 18} width="8" height="8" rx="1.5"/>
            </g>
          ))}
        </g>
      ))}
      <Ground u={u} y={250}/>
      {/* shop front with a glass window */}
      <g transform="translate(300 186)">
        <rect width="120" height="72" rx="6" fill="#fffdf8"/><rect x="-6" y="-10" width="132" height="16" rx="5" fill={A.violet}/>
        <rect x="10" y="18" width="64" height="40" rx="4" fill={`url(#${u}-glass)`}/>
        <path d="M14 22 l22 0 l-22 22z" fill="#fff" opacity=".55"/>
        <g transform="translate(26 42)"><rect width="14" height="10" rx="2" fill={A.ink}/><rect x="20" y="-4" width="10" height="14" rx="2" fill={A.ink}/></g>
        <rect x="84" y="24" width="26" height="48" rx="2" fill="#5d7f9b"/><circle cx="105" cy="49" r="1.6" fill={A.amber}/>
      </g>
      {/* warehouse with a big door and a cart */}
      <g transform="translate(450 196)">
        <path d="M0 62 V14 L60 -6 L120 14 V62 Z" fill="#eef1f5"/><path d="M60 -6 L120 14 V62 H60 Z" fill="#dfe4ea"/>
        <path d="M-4 15 L60 -9 L124 15" stroke={A.coralDeep} strokeWidth="6" fill="none" strokeLinejoin="round"/>
        <rect x="36" y="26" width="48" height="36" rx="2" fill="#c7cfda"/>
        {[0, 1, 2, 3].map(i => <path key={i} d={`M36 ${32 + i * 8} h48`} stroke="#aab4c2" strokeWidth="1.5"/>)}
        <g transform="translate(-22 46)" stroke={A.ink} strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M0 0 h5 l5 12 h14 l3 -9 h-20"/><circle cx="12" cy="16" r="2" fill={A.ink}/><circle cx="22" cy="16" r="2" fill={A.ink}/>
        </g>
      </g>
      {/* delivery van on the street */}
      <path d="M180 266 H660 V284 H180 Z" fill="#e9dfcf"/>
      <g fill="#fff">{Array.from({ length: 12 }, (_, i) => <rect key={i} x={196 + i * 40} y={273} width="20" height="3" rx="1.5" opacity=".8"/>)}</g>
      <g transform="translate(236 236)">
        <rect width="64" height="34" rx="6" fill={A.amber}/><path d="M64 10 h14 l10 12 v12 h-24z" fill="#f2b84a"/>
        <rect x="68" y="13" width="12" height="9" rx="2" fill="#cfe3f6"/>
        <path d="M10 12 h26" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".7"/>
        <circle cx="16" cy="36" r="7" fill={A.ink}/><circle cx="16" cy="36" r="3" fill="#c7cfda"/>
        <circle cx="70" cy="36" r="7" fill={A.ink}/><circle cx="70" cy="36" r="3" fill="#c7cfda"/>
      </g>
      <RoundTree x={200} y={262} s={1.05}/><RoundTree x={610} y={296} s={.9} tone="autumn"/><Pine x={630} y={300} s={1.1} dark/>
      <Bush x={440} y={300} s={.8}/><Flowers points={[[360, 304, "#fff"], [376, 310, A.amber], [520, 306, A.lavender]]}/>
    </svg>
  );
}

/** Portfolio: patience, not profit. Coin stacks with sprouts, a watering can, a small jar. */
export function SavingsGardenScene({ className }: SceneProps) {
  const u = useUid();
  const stack = (x: number, n: number) => (
    <g transform={`translate(${x} 262)`}>
      {Array.from({ length: n }, (_, i) => (
        <g key={i} transform={`translate(0 ${-i * 9})`}>
          <ellipse rx="22" ry="7" fill="#c98b26"/><ellipse cy="-3" rx="22" ry="7" fill={`url(#${u}-coin)`}/>
          <ellipse cy="-3" rx="12" ry="3.4" fill="none" stroke="#c98b26" strokeWidth="1.2" opacity=".6"/>
        </g>
      ))}
      <g transform={`translate(0 ${-n * 9 - 2})`}>
        <path d="M0 0 V-22" stroke="#1f8a5c" strokeWidth="3" strokeLinecap="round"/>
        <path d="M0 -12 q-14 -2 -16 -14 q12 0 16 14z" fill="#3fb57a"/><path d="M0 -18 q12 -4 16 -16 q-14 2 -16 16z" fill="#6fcf94"/>
      </g>
    </g>
  );
  return (
    <svg viewBox="0 0 640 320" preserveAspectRatio="xMaxYMax slice" overflow="visible" className={className} aria-hidden>
      <defs>
        <radialGradient id={`${u}-coin`} cx=".4" cy=".3"><stop offset="0" stopColor="#fff0b8"/><stop offset=".6" stopColor="#f6c76a"/><stop offset="1" stopColor="#e2a73d"/></radialGradient>
        <linearGradient id={`${u}-can`} x1="0" x2="1"><stop offset="0" stopColor="#8fbfe6"/><stop offset="1" stopColor="#5d9bd0"/></linearGradient>
      </defs>
      <circle cx="580" cy="60" r="70" fill="#ffe3a3" opacity=".25"/><circle cx="580" cy="60" r="24" fill="#ffe09a"/>
      <Cloud x={440} y={70} s={.8}/><Cloud x={290} y={48} s={.5} opacity={.7}/><Birds x={360} y={96}/>
      <path d="M200 236 L300 140 L380 236 Z M330 236 L420 120 L520 236 Z" fill="#c9bdf6" opacity=".7"/>
      <path d="M420 120 L436 140 L426 138 L420 146 L412 136 Z M300 140 L314 156 L306 155 L300 162 L293 154 Z" fill="#fff"/>
      <Ground u={u} y={250}/>
      {/* garden bed */}
      <ellipse cx="450" cy="268" rx="170" ry="16" fill="#8a5a35" opacity=".35"/>
      {stack(360, 2)}{stack(420, 4)}{stack(480, 6)}{stack(540, 3)}
      {/* watering can */}
      <g transform="translate(250 230)">
        <path d="M0 10 h40 l-4 30 h-32z" fill={`url(#${u}-can)`}/><path d="M40 16 l26 -14" stroke="#5d9bd0" strokeWidth="6" strokeLinecap="round"/>
        <path d="M6 10 q14 -18 28 0" stroke="#5d9bd0" strokeWidth="4" fill="none"/><path d="M6 18 h28" stroke="#fff" strokeOpacity=".5" strokeWidth="2"/>
        <g fill="#a9cdf0"><circle cx="70" cy="8" r="2"/><circle cx="76" cy="14" r="1.6"/><circle cx="72" cy="20" r="1.4"/></g>
      </g>
      <RoundTree x={612} y={292} s={1.05}/><Pine x={200} y={292} s={1.1} dark/><Pine x={222} y={300} s={.85}/>
      <Bush x={590} y={304} s={.8} berries/>
      <Flowers points={[[330, 296, "#fff"], [350, 302, A.amber], [520, 298, A.lavender], [570, 300, "#fff"], [300, 304, A.lavender]]}/>
      <GrassTufts points={[[380, 300], [460, 304], [600, 312]]} color="#0d5c40"/>
    </svg>
  );
}

/** Parent: a calm conversation on a bench under a tree, mountains behind. Invented characters. */
export function FamilyBenchScene({ className }: SceneProps) {
  const u = useUid();
  return (
    <svg viewBox="0 0 640 320" preserveAspectRatio="xMaxYMax slice" overflow="visible" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${u}-mtn`} x1="1" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#dcd3fb"/><stop offset="1" stopColor="#b3a4ec"/></linearGradient>
        <radialGradient id={`${u}-skinA`} cx=".4" cy=".35"><stop offset="0" stopColor="#e9b48d"/><stop offset="1" stopColor="#c98a62"/></radialGradient>
        <radialGradient id={`${u}-skinC`} cx=".4" cy=".35"><stop offset="0" stopColor="#fbd6b6"/><stop offset="1" stopColor="#f3c6a0"/></radialGradient>
        <linearGradient id={`${u}-sweater`} x1="0" x2="1"><stop offset="0" stopColor="#2f9e6b"/><stop offset="1" stopColor="#147b56"/></linearGradient>
        <linearGradient id={`${u}-hoodie`} x1="0" x2="1"><stop offset="0" stopColor="#8a6ee6"/><stop offset="1" stopColor="#5936c7"/></linearGradient>
      </defs>
      <circle cx="586" cy="58" r="62" fill="#ffe3a3" opacity=".3"/><circle cx="586" cy="58" r="20" fill="#ffe09a"/>
      <Cloud x={430} y={60} s={.7}/><Birds x={330} y={86} color="#8a6ee6"/>
      <path d="M180 236 L300 128 L380 200 L460 116 L640 236 Z" fill={`url(#${u}-mtn)`}/>
      <path d="M300 128 L316 146 L306 144 L300 152 L292 142 Z M460 116 L478 136 L468 134 L460 142 L451 132 Z" fill="#fff"/>
      <Ground u={u} y={244}/>
      {/* big tree */}
      <g transform="translate(560 262)">
        <path d="M-6 0 V-90 M-6 -60 L-30 -86 M-4 -70 L22 -96" stroke="#7c5232" strokeWidth="10" strokeLinecap="round"/>
        <circle cx="-40" cy="-108" r="30" fill="#1b7f52"/><circle cx="22" cy="-110" r="32" fill="#1b7f52"/>
        <circle cx="-8" cy="-130" r="38" fill="#36a86e"/><circle cx="-30" cy="-112" r="22" fill="#36a86e"/>
        <circle cx="8" cy="-146" r="20" fill="#6fcf94"/><circle cx="34" cy="-124" r="12" fill="#6fcf94" opacity=".8"/>
      </g>
      {/* bench */}
      <g transform="translate(330 214)">
        <rect x="0" y="0" width="190" height="10" rx="4" fill={A.wood}/><rect x="0" y="14" width="190" height="10" rx="4" fill="#b98457"/>
        <rect x="-4" y="40" width="198" height="10" rx="4" fill={A.wood}/>
        <path d="M14 50 v26 M176 50 v26" stroke={A.woodDark} strokeWidth="6" strokeLinecap="round"/>
      </g>
      {/* parent, seated */}
      <g transform="translate(372 150)">
        <path d="M-6 112 h18 v34 h-18z M22 112 h18 v34 h-18z" fill="#2b4f5c"/>
        <path d="M-8 146 h22 v6 h-22z M20 146 h22 v6 h-22z" fill="#3a2391"/>
        <path d="M-12 112 q0 -14 14 -14 h34 q14 0 14 14 v6 h-62z" fill="#2b4f5c"/>
        <path d="M-14 60 q24 -16 52 0 l4 54 h-60z" fill={`url(#${u}-sweater)`}/>
        <path d="M38 70 q14 20 22 34" stroke={`url(#${u}-sweater)`} strokeWidth="12" strokeLinecap="round"/>
        <rect x="6" y="40" width="14" height="16" rx="6" fill="#b87a54"/>
        <ellipse cx="13" cy="26" rx="20" ry="22" fill={`url(#${u}-skinA)`}/>
        <path d="M-8 24 q-2 -26 22 -26 q22 0 21 22 q-6 -10 -22 -11 q-10 2 -21 15z" fill="#2e2018"/>
        <path d="M-8 22 q-4 12 0 24" stroke="#2e2018" strokeWidth="5" strokeLinecap="round"/>
        <circle cx="5" cy="27" r="6" fill="none" stroke={A.ink} strokeWidth="2"/><circle cx="22" cy="27" r="6" fill="none" stroke={A.ink} strokeWidth="2"/><path d="M11 27 h5" stroke={A.ink} strokeWidth="2"/>
        <circle cx="6" cy="27" r="1.8" fill={A.ink}/><circle cx="23" cy="27" r="1.8" fill={A.ink}/>
        <path d="M8 38 q6 5 12 0" stroke="#7a3d2a" strokeWidth="2" strokeLinecap="round" fill="none"/>
      </g>
      {/* child, seated, holding a notebook they share */}
      <g transform="translate(452 172)">
        <path d="M-2 92 h14 v28 h-14z M18 92 h14 v28 h-14z" fill="#16323c"/>
        <path d="M-4 120 h18 v6 h-18z M16 120 h18 v6 h-18z" fill={A.coral}/>
        <path d="M-8 92 q0 -10 10 -10 h26 q10 0 10 10 v4 h-46z" fill="#16323c"/>
        <path d="M-10 50 q20 -14 42 0 l3 44 h-48z" fill={`url(#${u}-hoodie)`}/>
        <path d="M-8 60 q-16 14 -22 28" stroke={`url(#${u}-hoodie)`} strokeWidth="10" strokeLinecap="round"/>
        <rect x="8" y="34" width="11" height="12" rx="5" fill="#e0a57e"/>
        <ellipse cx="13" cy="22" rx="16" ry="17" fill={`url(#${u}-skinC)`}/>
        <path d="M-3 22 q-2 -22 16 -21 q18 0 17 18 q-4 -7 -10 -9 q0 4 -5 6 q-1 -4 -5 -6 q-4 7 -13 12z" fill={A.hair}/>
        <ellipse cx="8" cy="24" rx="2.2" ry="2.8" fill={A.ink}/><ellipse cx="19" cy="24" rx="2.2" ry="2.8" fill={A.ink}/>
        <circle cx="8.8" cy="23" r=".9" fill="#fff"/><circle cx="19.8" cy="23" r=".9" fill="#fff"/>
        <circle cx="4" cy="30" r="3" fill={A.coral} opacity=".3"/><circle cx="23" cy="30" r="3" fill={A.coral} opacity=".3"/>
        <path d="M9 31 q4 4 8 0" stroke="#8a3d2a" strokeWidth="1.8" strokeLinecap="round" fill="none"/>
      </g>
      {/* the shared notebook between them */}
      <g transform="translate(424 230) rotate(-8)">
        <rect width="36" height="26" rx="3" fill="#fff" stroke={A.ink} strokeWidth="1.5"/><path d="M18 0 v26" stroke={A.ink} strokeWidth="1.2"/>
        <path d="M4 7 h10 M4 12 h8 M22 7 h9 M22 12 h7" stroke="#b9a8f0" strokeWidth="1.6" strokeLinecap="round"/>
        <path d="M22 18 l3 3 l6 -7" stroke={A.forest} strokeWidth="1.8" fill="none" strokeLinecap="round"/>
      </g>
      <Bush x={318} y={300} s={.9}/><Pine x={200} y={296} s={1.1} dark/><Pine x={224} y={304} s={.85}/>
      <Flowers points={[[280, 304, "#fff"], [540, 308, A.amber], [600, 304, A.lavender], [254, 300, A.amber]]}/>
      <GrassTufts points={[[360, 312], [500, 314], [620, 316]]} color="#0d5c40"/>
    </svg>
  );
}

/**
 * Logo-free business tiles for the four real companies: what the business
 * is about, not its brand. Apple: devices on a desk. Microsoft: cloud and a
 * laptop. Costco: a warehouse store with a cart. Shopify: an online shop.
 */
export function RealCompanyArt({ id, className }: { id: string; className?: string }) {
  const u = useUid();
  const bg = ({ apple: ["#eef1fb", "#dfe5f6"], microsoft: ["#e7f3fd", "#cfe3f6"], costco: ["#fff1e6", "#fbe0cc"], shopify: ["#e9f8ee", "#cdeed9"] } as Record<string, [string, string]>)[id] ?? ["#eef1fb", "#dfe5f6"];
  return (
    <svg viewBox="0 0 160 110" className={className} aria-hidden>
      <defs><linearGradient id={`${u}-bg`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={bg[0]}/><stop offset="1" stopColor={bg[1]}/></linearGradient></defs>
      <rect width="160" height="110" fill={`url(#${u}-bg)`}/>
      <circle cx="136" cy="20" r="10" fill="#ffe3a3" opacity=".8"/>
      <path d="M0 92 Q60 80 160 90 V110 H0 Z" fill="#b7e8c6" opacity=".7"/>
      {id === "apple" ? (
        <g>
          <rect x="18" y="78" width="124" height="6" rx="3" fill={A.wood}/>
          <rect x="30" y="38" width="62" height="38" rx="4" fill={A.ink}/><rect x="34" y="42" width="54" height="30" rx="2" fill="#8fbfe6"/>
          <path d="M36 44 l18 0 l-18 18z" fill="#fff" opacity=".45"/>
          <path d="M24 76 h74 l-6 3 h-62z" fill="#9aa6b5"/>
          <rect x="102" y="44" width="20" height="34" rx="4" fill={A.ink}/><rect x="104" y="47" width="16" height="27" rx="2" fill="#b9a8f0"/>
          <path d="M126 64 q8 -10 14 0 v10 h-4 v-8 q-3 -5 -6 0 v8 h-4z" fill="#c7cfda"/>
        </g>
      ) : id === "microsoft" ? (
        <g>
          <g fill="#fff"><ellipse cx="70" cy="34" rx="28" ry="16"/><ellipse cx="50" cy="40" rx="18" ry="12"/><ellipse cx="94" cy="40" rx="18" ry="12"/><rect x="40" y="38" width="66" height="14" rx="7"/></g>
          <path d="M70 52 v10 M56 52 v8 M86 52 v8" stroke="#8fbfe6" strokeWidth="2" strokeDasharray="3 3"/>
          <rect x="44" y="60" width="54" height="26" rx="3" fill={A.ink}/><rect x="47" y="63" width="48" height="20" rx="2" fill="#e7f3fd"/>
          <g fill={A.violetMid} opacity=".75"><rect x="50" y="66" width="18" height="6" rx="1"/><rect x="72" y="66" width="20" height="6" rx="1"/><rect x="50" y="75" width="42" height="5" rx="1"/></g>
          <path d="M38 86 h66 l-5 3 h-56z" fill="#9aa6b5"/>
          <g transform="translate(112 52)"><rect width="22" height="34" rx="3" fill="#5d7f9b"/>{[0, 1, 2, 3].map(i => <g key={i}><rect x="4" y={4 + i * 7} width="14" height="4" rx="1" fill="#8fbfe6"/><circle cx="16" cy={6 + i * 7} r="1" fill="#7fdcaa"/></g>)}</g>
        </g>
      ) : id === "costco" ? (
        <g>
          <path d="M22 86 V44 L80 26 L138 44 V86 Z" fill="#fff"/><path d="M80 26 L138 44 V86 H80 Z" fill="#eef1f5"/>
          <path d="M18 45 L80 23 L142 45" stroke={A.coralDeep} strokeWidth="5" fill="none" strokeLinejoin="round"/>
          <rect x="58" y="56" width="44" height="30" rx="2" fill="#c7cfda"/>{[0, 1, 2].map(i => <path key={i} d={`M58 ${62 + i * 8} h44`} stroke="#aab4c2" strokeWidth="1.5"/>)}
          <rect x="30" y="54" width="18" height="12" rx="2" fill="#cfe3f6"/><rect x="112" y="54" width="18" height="12" rx="2" fill="#cfe3f6"/>
          <g transform="translate(112 74)" stroke={A.ink} strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round"><path d="M0 0 h4 l4 10 h12 l3 -8 h-17"/><circle cx="10" cy="14" r="1.8" fill={A.ink}/><circle cx="19" cy="14" r="1.8" fill={A.ink}/></g>
          <g transform="translate(26 74)"><rect width="16" height="12" rx="1" fill={A.wood}/><rect x="18" y="4" width="12" height="8" rx="1" fill="#b98457"/></g>
        </g>
      ) : (
        <g>
          <rect x="34" y="22" width="40" height="70" rx="7" fill={A.ink}/><rect x="37" y="28" width="34" height="58" rx="3" fill="#fff"/>
          <rect x="40" y="31" width="28" height="8" rx="2" fill="#3fb57a"/>
          <g fill="#ddf5e8"><rect x="40" y="43" width="13" height="13" rx="2"/><rect x="55" y="43" width="13" height="13" rx="2"/><rect x="40" y="59" width="13" height="13" rx="2"/><rect x="55" y="59" width="13" height="13" rx="2"/></g>
          <rect x="40" y="76" width="28" height="7" rx="3.5" fill={A.violet}/>
          <path d="M92 50 h30 l4 38 h-38z" fill={A.amber}/><path d="M99 50 v-6 q8 -10 16 0 v6" stroke={A.amberDeep} strokeWidth="3" fill="none"/>
          <rect x="104" y="66" width="34" height="24" rx="2" fill={A.wood}/><path d="M104 74 h34 M121 66 v24" stroke="#7c5232" strokeWidth="2"/>
        </g>
      )}
    </svg>
  );
}

/** Story company card backdrop: a tinted meadow strip behind the existing company art. */
export function CardMeadow({ className }: SceneProps) {
  const u = useUid();
  return (
    <svg viewBox="0 0 320 120" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden>
      <defs><linearGradient id={`${u}-s`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#eee8fc"/><stop offset="1" stopColor="#fff9ec"/></linearGradient></defs>
      <rect width="320" height="120" fill={`url(#${u}-s)`}/>
      <circle cx="286" cy="22" r="10" fill="#ffe09a" opacity=".9"/>
      <Cloud x={70} y={26} s={.45} opacity={.8}/>
      <path d="M0 96 Q80 80 160 92 T320 88 V120 H0 Z" fill="#a8e6bf"/>
      <path d="M0 108 Q100 96 200 106 T320 104 V120 H0 Z" fill="#6cc792"/>
      <Pine x={18} y={104} s={.6} dark/><Pine x={300} y={104} s={.55}/><RoundTree x={270} y={104} s={.5}/>
    </svg>
  );
}
