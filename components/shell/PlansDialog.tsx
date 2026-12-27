"use client"

/**
 * The plans, opened from the sidebar or when something needs more credits or a higher plan. One Jabrod plan covers every
 * product, so this shows what each means in the studio and sends people to jabrod.com/pricing to choose, pay or manage.
 * What Free includes follows the server: an account on Free that /api/art/me says has video shows it.
 */
import { useEffect, useRef } from "react"
import { Check, X } from "lucide-react"
import { useApp } from "@/lib/app-state"
import { isPaid } from "@/lib/maker"
import { usePresence } from "@/lib/motion"

const PRICING = "https://jabrod.com/pricing"
/** `freeVideo`: Free accounts have AI video at the moment. Known only from a Free account's own answer. */
const plansFor = (freeVideo: boolean) => [
  { name: "Free", price: "$0", credits: 50, points: [freeVideo ? "Chat, images, voice and video" : "Chat, images and voice"] },
  { name: "Plus", price: "$19", credits: 600, points: [freeVideo ? "Everything in Free" : "AI video"] },
  { name: "Pro", price: "$49", credits: 2000, points: ["Everything in Plus"] },
]

export function PlansDialog() {
  const plans = useApp((s) => s.plans)
  const me = useApp((s) => s.me)
  const closePlans = useApp((s) => s.closePlans)
  const { shown, leaving } = usePresence(plans.open && plans)
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!plans.open) return
    const esc = (e: KeyboardEvent) => e.key === "Escape" && closePlans()
    document.addEventListener("keydown", esc)
    setTimeout(() => dialogRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus(), 30)
    return () => document.removeEventListener("keydown", esc)
  }, [plans.open, closePlans])

  if (!shown) return null
  const paid = isPaid(me?.credits)
  const mine = me?.credits?.plan ?? "Free"
  const list = plansFor(!paid && me?.credits?.video === true)

  return (
    <div data-leaving={leaving} className="fade fixed inset-0 z-[95] grid place-items-center overflow-y-auto bg-black/65 p-4" onMouseDown={(e) => e.target === e.currentTarget && closePlans()}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="plans-title" className="sheet relative w-full max-w-3xl rounded-[28px] border border-[var(--line-strong)] bg-paper-2 p-6 shadow-[var(--lift)] sm:p-8">
        <button onClick={closePlans} className="icon-btn absolute right-4 top-4" aria-label="Close plans">
          <X className="size-4" />
        </button>
        <h2 id="plans-title" className="font-display pr-10 text-3xl sm:text-5xl">One plan for every Jabrod tool</h2>
        {shown.reason && <p className="mt-4 max-w-xl text-[16px] leading-7 text-ink/85">{shown.reason}</p>}

        <div className="mt-7 grid gap-3 md:grid-cols-3">
          {list.map((p) => (
            <div key={p.name} className={`rounded-3xl p-6 ${p.name === mine ? "bg-paper-3 shadow-[inset_0_0_0_1.5px_var(--color-blue)]" : "bg-paper-3"}`}>
              <p className="flex items-center justify-between text-[17px] font-semibold">
                {p.name}
                {p.name === mine && <span className="rounded-full bg-blue/15 px-3 py-1 text-[13px] text-blue">Your plan</span>}
              </p>
              <p className="mt-3 flex items-baseline gap-1.5">
                <span className="font-display text-5xl">{p.price}</span>
                <span className="text-[15px]">/month</span>
              </p>
              <ul className="mt-5 space-y-2 text-[15px] leading-6 text-ink/90">
                {[`${(p.name === mine && me?.credits ? me.credits.limit : p.credits).toLocaleString("en-US")} credits a month`, ...p.points].map((x) => (
                  <li key={x} className="flex gap-2.5">
                    <Check className="mt-1 size-4 shrink-0 text-blue" /> {x}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <a data-autofocus href={PRICING} target="_blank" rel="noopener" onClick={closePlans} className="btn-primary mt-6 !flex !h-12 !text-[16px]">
          {paid ? "Change or manage your plan" : "Choose a plan"}
        </a>
      </div>
    </div>
  )
}
