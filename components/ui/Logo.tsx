import { pub } from "@/lib/app-state"

/** The hand-painted ART, as on jabrod.com/art. */
export function Painted({ className = "h-7" }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={pub("/brand/art-wordmark.png")} alt="" width={243} height={112} className={`w-auto ${className}`} />
}

/** "jabrod" in cream beside the painted ART: the logo on jabrod.com/art. */
export function Logo({ large }: { large?: boolean }) {
  return (
    <span className={`flex items-center font-medium lowercase tracking-[-0.03em] text-cream ${large ? "gap-3 text-[32px]" : "gap-2 text-[19px]"}`}>
      jabrod <Painted className={large ? "-mt-1 h-12" : "-mt-0.5 h-7"} />
    </span>
  )
}
