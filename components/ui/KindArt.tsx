/**
 * Flat shapes for empty screens and boards with no picture: one drawing for each kind of work, in
 * white, orange and blue. They move on empty screens and rest (`still`) in lists; under reduced
 * motion they never move (globals.css).
 */
import type { Room } from "@/lib/kinds"

const WHITE = "var(--color-ink)"
const ORANGE = "var(--color-act)"
const BLUE = "var(--color-blue)"
const GREY = "#3a3a3a"

export function KindArt({ kind, still, className = "" }: { kind: Room; still?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 320 200" className={`${still ? "[&_.bob]:animate-none" : ""} ${className}`} aria-hidden preserveAspectRatio="xMidYMid slice">
      <rect width="320" height="200" fill="var(--color-paper-3)" />
      <Drawing kind={kind} />
    </svg>
  )
}

const later = (s: number) => ({ animationDelay: `${-s}s` })

function Drawing({ kind }: { kind: Room }) {
  if (kind === "image")
    return (
      <>
        <circle className="bob" cx="222" cy="76" r="34" fill={ORANGE} />
        <path d="M0 152Q70 96 150 142T320 122V200H0Z" fill={GREY} />
        <path d="M0 180Q90 142 190 174T320 164V200H0Z" fill={WHITE} />
      </>
    )
  if (kind === "video")
    return (
      <>
        <rect className="bob" x="44" y="58" width="68" height="84" rx="12" fill={GREY} />
        <rect className="bob" style={later(1.6)} x="208" y="58" width="68" height="84" rx="12" fill={GREY} />
        <rect x="102" y="46" width="116" height="108" rx="16" fill={BLUE} />
        <path d="M148 78l36 22-36 22z" fill="var(--color-on)" />
      </>
    )
  if (kind === "audio")
    return [34, 70, 112, 60, 136, 90, 48, 100, 66, 30].map((h, i) => (
      <rect key={i} className="bob" style={later(i * 0.5)} x={44 + i * 24} y={100 - h / 2} width="14" height={h} rx="7" fill={i === 4 ? ORANGE : i % 3 === 1 ? BLUE : WHITE} />
    ))
  if (kind === "edit")
    return (
      <>
        <rect x="30" y="48" width="120" height="28" rx="8" fill={WHITE} />
        <rect className="bob" x="158" y="48" width="86" height="28" rx="8" fill={ORANGE} />
        <rect x="60" y="86" width="160" height="28" rx="8" fill={BLUE} />
        <rect className="bob" style={later(2)} x="30" y="124" width="210" height="28" rx="8" fill={GREY} />
        <rect x="176" y="34" width="3" height="134" rx="1.5" fill={WHITE} />
      </>
    )
  if (kind === "chat")
    return (
      <>
        <rect className="bob" x="40" y="44" width="150" height="46" rx="23" fill={WHITE} />
        <rect className="bob" style={later(2.4)} x="130" y="106" width="150" height="46" rx="23" fill={ORANGE} />
      </>
    )
  return (
    <>
      <path d="M96 66C150 66 140 58 190 58M96 74C150 80 140 138 190 138" stroke="#6b6b6b" strokeWidth="2.5" fill="none" />
      <rect className="bob" x="30" y="42" width="72" height="54" rx="11" fill={WHITE} />
      <rect className="bob" style={later(1.6)} x="186" y="26" width="96" height="66" rx="11" fill={ORANGE} />
      <rect className="bob" style={later(3.1)} x="186" y="110" width="96" height="58" rx="11" fill={BLUE} />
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
