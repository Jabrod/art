"use client"

/**
 * The plans, opened from the sidebar or when something needs more credits or a higher plan. One Jabrod plan covers every
 * product, so this shows what each means in the studio and sends people to jabrod.com/pricing to choose, pay or manage.
 */
import { useEffect, useRef } from "react"
import { Check, X } from "lucide-react"
import { useApp } from "@/lib/app-state"

const PRICING = "https://jabrod.com/pricing"
const PLANS = [
  { name: "Free", price: "$0", points: ["50 credits a month", "Chat, images and voice"] },
  { name: "Plus", price: "$19", points: ["600 credits a month", "AI video"] },
  { name: "Pro", price: "$49", points: ["2,000 credits a month", "Everything in Plus"] },
]

export function PlansDialog() {
  const { plans, closePlans, me } = useApp()
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!plans.open) return
    const esc = (e: KeyboardEvent) => e.key === "Escape" && closePlans()
    document.addEventListener("keydown", esc)
    setTimeout(() => dialogRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus(), 30)
    return () => document.removeEventListener("keydown", esc)
  }, [plans.open, closePlans])

  if (!plans.open) return null
  const mine = me?.credits?.plan ?? "Free"

  return (
    <div className="fixed inset-0 z-[95] grid place-items-center overflow-y-auto bg-ink/25 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && closePlans()}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="plans-title" className="rise relative w-full max-w-3xl rounded-[28px] border border-[var(--line-strong)] bg-paper-2 p-6 shadow-[var(--lift)] sm:p-8">
        <button onClick={closePlans} className="icon-btn absolute right-4 top-4" aria-label="Close plans">
          <X className="size-4" />
        </button>
        <h2 id="plans-title" className="font-display pr-10 text-4xl sm:text-5xl">One plan for every Jabrod tool</h2>
        {plans.reason && <p className="mt-4 max-w-xl text-[16px] leading-7 text-ink/85">{plans.reason}</p>}

        <div className="mt-7 grid gap-3 md:grid-cols-3">
          {PLANS.map((p) => (
            <div key={p.name} className="rounded-3xl bg-ink/[0.05] p-6">
              <p className="flex items-baseline justify-between text-[17px] font-medium text-ink">
                {p.name}
                {p.name === mine && <span className="text-[14px] font-normal text-ink/65">Your plan</span>}
              </p>
              <p className="mt-3 flex items-baseline gap-1.5">
                <span className="font-display text-4xl">{p.price}</span>
                <span className="text-[15px] text-ink/65">/month</span>
              </p>
              <ul className="mt-5 space-y-2.5 text-[15px] leading-6 text-ink/85">
                {p.points.map((x) => (
                  <li key={x} className="flex gap-2.5">
                    <Check className="mt-1 size-4 shrink-0 text-ink/60" /> {x}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <a data-autofocus href={PRICING} target="_blank" rel="noopener" onClick={closePlans} className="mt-6 flex h-12 items-center justify-center rounded-full bg-ink text-[16px] font-medium text-paper transition-colors hover:bg-white">
          {me?.credits?.pro ? "Change or manage your plan" : "Choose a plan"}
        </a>
      </div>
    </div>
  )
}
