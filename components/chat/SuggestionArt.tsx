/**
 * Small drawings of what each suggestion makes, in the studio's own colours. Under the pointer one part moves
 * (.tile in app/globals.css); with reduced motion nothing does.
 */
const Art = ({ ground, children }: { ground: string; children: React.ReactNode }) => (
  <svg viewBox="0 0 160 104" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" style={{ background: ground }}>
    {children}
  </svg>
)
const bar = (x: number, y: number, w: number, fill: string, h = 5) => <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx={h / 2} fill={fill} />

export const AppArt = () => (
  <Art ground="#5aa9ff">
    <rect x="44" y="14" width="72" height="100" rx="13" fill="#050506" />
    <text x="80" y="47" textAnchor="middle" fill="#fff" fontSize="19" fontWeight="600" letterSpacing="-.8">$33</text>
    {bar(56, 60, 48, "#2c2c33")}
    <g className="tile-slide">
      {bar(56, 60, 26, "#ff6a3d")}
      <circle cx="82" cy="62.500" r="6" fill="#fff" />
    </g>
    <rect x="56" y="78" width="48" height="15" rx="7.500" fill="#fff" />
  </Art>
)
export const PageArt = () => (
  <Art ground="#ff6a3d">
    <rect x="22" y="16" width="116" height="100" rx="8" fill="#fff" />
    {[30, 37, 44].map((x) => <circle key={x} cx={x} cy="24" r="2" fill="#c9ced6" />)}
    {bar(32, 38, 44, "#050506", 8)}
    {bar(32, 52, 34, "#050506", 8)}
    <rect x="32" y="70" width="26" height="10" rx="5" fill="#ff6a3d" />
    <g className="tile-lift">
      <circle cx="108" cy="60" r="20" fill="#ffc9a8" />
      <path d="M92 64c0-12 7-18 16-18s16 6 16 18c0 3-2 4-4 4H96c-2 0-4-1-4-4Z" fill="#b3431e" />
      <path d="M101 53l3 7M109 51l3 8M117 54l2 6" stroke="#ffd9c2" strokeWidth="2" strokeLinecap="round" />
    </g>
  </Art>
)
export const DocArt = () => (
  <Art ground="#b5d5ff">
    <g className="tile-lift">
      <rect x="46" y="14" width="68" height="100" rx="5" fill="#fff" />
      {bar(56, 26, 36, "#050506", 6)}
      {[40, 48, 56].map((y, i) => bar(56, y, [48, 44, 28][i], "#c4cad4", 3.500))}
      {bar(56, 67, 22, "#050506", 4.500)}
      {[78, 86, 94].map((y, i) => bar(56, y, [46, 48, 38][i], "#c4cad4", 3.500))}
    </g>
  </Art>
)
export const SlidesArt = () => (
  <Art ground="#1c1c21">
    <rect x="44" y="20" width="92" height="52" rx="5" fill="#5aa9ff" opacity=".45" />
    <rect x="34" y="28" width="92" height="52" rx="5" fill="#5aa9ff" opacity=".8" />
    <g className="tile-lift">
      <rect x="22" y="36" width="96" height="54" rx="5" fill="#fff" />
      {bar(31, 46, 40, "#050506", 7)}
      {bar(31, 60, 30, "#c4cad4", 3.500)}
      {bar(31, 68, 34, "#c4cad4", 3.500)}
      <path d="M96 62m-15 0a15 15 0 1 0 30 0a15 15 0 1 0-30 0" fill="#ff6a3d" />
      <path d="M96 62V47a15 15 0 0 1 13 22.500Z" fill="#050506" />
    </g>
  </Art>
)
export const SheetArt = () => (
  <Art ground="#f7f7f7">
    <rect width="160" height="22" fill="#e3e7ee" />
    {[22, 43, 64, 85].map((y) => <path key={y} d={`M0 ${y}H160`} stroke="#d3d8e0" />)}
    {[52, 106].map((x) => <path key={x} d={`M${x} 0V104`} stroke="#d3d8e0" />)}
    {[14, 66, 120].map((x) => bar(x, 9, 24, "#050506", 4.500))}
    {[31, 52, 73, 94].map((y, i) => bar(14, y, [26, 20, 28, 18][i], "#9aa3b2", 4))}
    <g className="tile-grow">{[28, 49, 70, 91].map((y, i) => <rect key={y} x="58" y={y} width={[40, 24, 32, 14][i]} height="10" rx="2" fill={i ? "#5aa9ff" : "#ff6a3d"} />)}</g>
    {[31, 52, 73, 94].map((y, i) => bar(120, y, [24, 18, 22, 14][i], "#9aa3b2", 4))}
  </Art>
)
export const CodeArt = () => (
  <Art ground="#121216">
    {bar(20, 22, 20, "#ff6a3d")}{bar(45, 22, 44, "#fff")}
    {bar(32, 36, 28, "#5aa9ff")}{bar(65, 36, 50, "#7d8493")}
    {bar(32, 50, 16, "#ff6a3d")}{bar(53, 50, 34, "#b5d5ff")}{bar(92, 50, 22, "#7d8493")}
    {bar(44, 64, 40, "#fff")}{bar(89, 64, 18, "#5aa9ff")}
    {bar(20, 78, 32, "#7d8493")}
    <rect className="tile-blink" x="57" y="75.500" width="6" height="11" fill="#fff" />
  </Art>
)

export const Clouds = () => (
  <Art ground="#22355c">
    <rect y="46" width="160" height="58" fill="#e8784f" />
    <rect y="46" width="160" height="16" fill="#8c5a78" />
    <circle cx="112" cy="62" r="13" fill="#ffd9a8" />
    <g className="tile-drift">
      <path d="M-20 84c10-16 28-14 34-4 8-14 30-12 36 2 10-8 24-4 28 6H-20Z" fill="#b9c6e4" />
      <path d="M70 92c8-14 26-14 32-3 8-12 28-9 34 4 12-7 30-2 34 11H70Z" fill="#dfe7f7" />
    </g>
    <path d="M-10 104c14-18 34-12 40-2 12-14 32-8 36 4Z" fill="#8fa3cd" />
  </Art>
)
export const Road = () => (
  <Art ground="#ff9a4d">
    <circle cx="80" cy="50" r="19" fill="#ffe1a8" />
    <path d="M0 56c28-14 50-6 74 0s56 2 86-8v56H0Z" fill="#c4442a" />
    <path d="M74 60h12l40 44H34Z" fill="#1b1113" />
    <path d="M80 66v6M80 78v8M80 93v11" stroke="#ffd9a8" strokeWidth="2" />
    <g className="tile-near">
      <path d="M85 76h16l3 7v8H82v-8Z" fill="#e01f1f" />
      <path d="M87 78h12l1.500 5h-15Z" fill="#ffd2c2" />
      <path d="M84 91h4v3h-4zM98 91h4v3h-4z" fill="#050506" />
    </g>
  </Art>
)
export const Rain = () => (
  <Art ground="#0d1626">
    {[[24, 40, 15, "#ff6a3d"], [58, 32, 10, "#ffc48a"], [92, 46, 17, "#5aa9ff"], [132, 36, 12, "#ff9a6d"], [76, 68, 9, "#ffd9a8"], [120, 72, 14, "#ff6a3d"], [34, 78, 11, "#5aa9ff"]].map(([x, y, r, c]) => <circle key={`${x}`} cx={x} cy={y} r={r} fill={c as string} opacity=".5" />)}
    <g className="tile-fall" stroke="#dbe9ff" strokeWidth="1.500" strokeLinecap="round" opacity=".8">
      {[[14, 12], [38, 58], [50, 8], [70, 40], [86, 82], [102, 14], [116, 52], [140, 20], [150, 76], [26, 88]].map(([x, y]) => <path key={x} d={`M${x} ${y}v12`} />)}
    </g>
    <path d="M80 0v104M0 58h160" stroke="#050506" strokeWidth="4" />
  </Art>
)
export const Boat = () => (
  <Art ground="#1f6f8f">
    <path d="M0 28c30-10 50 8 82 0s50-8 78 0V0H0Z" fill="#17566f" />
    <g className="tile-bob">
      <path d="M50 58h62l-13 20H63Z" fill="#fff" />
      <path d="M81 30 100 58H62Z" fill="#e6edf5" />
      <path d="M81 30v28h19Z" fill="#c5d2e0" />
    </g>
    <path d="M0 76c20-6 34 6 54 0s34-6 54 0 34 6 52 0v28H0Z" fill="#3fa1bf" />
    <path d="M18 90h26M70 94h34M122 88h20" stroke="#a7e0ee" strokeWidth="2.500" strokeLinecap="round" />
  </Art>
)
export const Voice = ({ of }: { of: number[] }) => (
  <Art ground="#121216">
    {of.map((h, i) => (
      <rect key={i} className="tile-voice" style={{ animationDelay: `${i * -90}ms` }} x={18 + i * 9.200} y={52 - h * 0.360} width="4.500" height={h * 0.720} rx="2.250" fill={i < 5 ? "#ff6a3d" : "#5aa9ff"} />
    ))}
  </Art>
)
