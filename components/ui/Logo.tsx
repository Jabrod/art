"use client"

import { pub } from "@/lib/app-state"
import { useWinter } from "@/lib/winter"

/** The hand-painted ART, as on jabrod.com/art. */
export function Painted({ className = "h-7" }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={pub("/brand/art-wordmark.png")} alt="" width={243} height={112} className={`w-auto ${className}`} />
}

/** The cap from jabrod.com's logo, on the A in the winter weeks. Nothing around it moves. */
function Cap() {
  return (
    <svg viewBox="0 0 44 36" aria-hidden className="pop absolute -top-[27%] left-[8%] w-[29%] -rotate-[10deg]">
      <path d="M5 26C6 13 13 3 23 3c9 0 14 6 15 15-4-4-7-4-8-1l1 9Z" fill="#D63C24" />
      <path d="M38 18c-4-4-7-4-8-1l1 9h-5c-1-7 0-13 4-14 4 0 7 2 8 6Z" fill="#A92C18" />
      <rect x="1.5" y="23" width="33" height="9.5" rx="4.75" fill="#fff" />
      <circle cx="38" cy="20.5" r="5" fill="#fff" />
    </svg>
  )
}

/** "jabrod" in cream beside the painted ART: the logo on jabrod.com/art. */
export function Logo({ large }: { large?: boolean }) {
  const winter = useWinter()
  return (
    <span className={`flex items-center font-medium lowercase tracking-[-0.03em] text-cream ${large ? "gap-3 text-[32px]" : "gap-2 text-[19px]"}`}>
      jabrod{" "}
      <span className={`relative ${large ? "-mt-1" : "-mt-0.5"}`}>
        <Painted className={large ? "h-12" : "h-7"} />
        {winter && <Cap />}
      </span>
    </span>
  )
}
