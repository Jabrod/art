/**
 * Flat, moving shapes for empty screens and boards with no picture: one drawing for each kind of
 * work, in the studio's pigments. Movement stops under reduced motion (globals.css).
 */
import type { Room } from "@/lib/kinds"

const c = (k: string) => `var(--color-${k})`

export function KindArt({ kind, className = "" }: { kind: Room; className?: string }) {
  return (
    <svg viewBox="0 0 320 200" className={className} aria-hidden preserveAspectRatio="xMidYMid slice">
      <Drawing kind={kind} />
    </svg>
  )
}

function Drawing({ kind }: { kind: Room }) {
  if (kind === "image")
    return (
      <>
        <rect width="320" height="200" fill={c("image")} />
        <circle className="bob" cx="222" cy="78" r="38" fill={c("chat")} />
        <path d="M0 150Q70 92 150 140T320 118V200H0Z" fill="#a83420" />
        <path d="M0 178Q90 136 190 172T320 160V200H0Z" fill="#4b150c" />
      </>
    )
  if (kind === "video")
    return (
      <>
        <rect width="320" height="200" fill={c("video")} />
        {[0, 1, 2].map((i) => (
          <rect key={i} className="bob" style={{ animationDelay: `${i * -1.2}s`, ["--bob" as string]: `${i % 2 ? 9 : -9}px` }} x={46 + i * 80} y="58" width="68" height="84" rx="10" fill={["#1c4a22", "#fbeecb", c("chat")][i]} />
        ))}
        <path d="M150 82l28 18-28 18z" fill={c("on")} />
      </>
    )
  if (kind === "audio")
    return (
      <>
        <rect width="320" height="200" fill={c("audio")} />
        {[34, 70, 112, 60, 136, 90, 48, 100, 66, 30].map((h, i) => (
          <rect key={i} className="level" style={{ animationDelay: `${i * -0.23}s`, ["--to" as string]: `${i % 3 ? 0.45 : 1.25}` }} x={44 + i * 24} y={100 - h / 2} width="14" height={h} rx="7" fill={i % 4 === 1 ? "#fbeecb" : "#6b1a37"} />
        ))}
      </>
    )
  if (kind === "edit")
    return (
      <>
        <rect width="320" height="200" fill={c("edit")} />
        <rect x="30" y="48" width="120" height="28" rx="6" fill="#4b5210" />
        <rect className="bob" x="156" y="48" width="86" height="28" rx="6" fill={c("image")} />
        <rect x="60" y="86" width="160" height="28" rx="6" fill={c("video")} />
        <rect className="bob" style={{ animationDelay: "-2s" }} x="30" y="124" width="210" height="28" rx="6" fill={c("audio")} />
        <rect x="150" y="34" width="4" height="134" fill={c("on")} />
      </>
    )
  if (kind === "chat")
    return (
      <>
        <rect width="320" height="200" fill={c("chat")} />
        <rect className="bob" x="40" y="44" width="150" height="46" rx="23" fill="#fbeecb" />
        <rect className="bob" style={{ animationDelay: "-2.4s" }} x="130" y="106" width="150" height="46" rx="23" fill="#7a4a00" />
      </>
    )
  return (
    <>
      <rect width="320" height="200" fill="#3a2c16" />
      <path d="M96 66C150 66 140 58 190 58M96 74C150 80 140 138 190 138" stroke="#fbeecb" strokeWidth="3" fill="none" />
      <rect className="bob" x="30" y="42" width="72" height="54" rx="9" fill={c("chat")} />
      <rect className="bob" style={{ animationDelay: "-1.6s" }} x="186" y="26" width="96" height="66" rx="9" fill={c("image")} />
      <rect className="bob" style={{ animationDelay: "-3.1s" }} x="186" y="110" width="96" height="58" rx="9" fill={c("video")} />
    </>
  )
}

/** An empty screen: its drawing and a few words. */
export function Empty({ kind, title, children }: { kind: Room; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center py-10 text-center">
      <KindArt kind={kind} className="aspect-[16/10] w-full max-w-[340px] rounded-3xl" />
      <p className="font-display mt-6 text-2xl">{title}</p>
      {children && <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  )
}
