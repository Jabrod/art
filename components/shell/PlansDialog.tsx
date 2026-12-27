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

const PRICING = "https://jabrod.com/pricing"
/** `freeVideo`: Free accounts have AI video at the moment. Known only from a Free account's own answer. */
const plansFor = (freeVideo: boolean) => [
  { name: "Free", price: "$0", credits: 50, points: [freeVideo ? "Chat, images, voice and video" : "Chat, images and voice"], kind: "chat" },
  { name: "Plus", price: "$19", credits: 600, points: [freeVideo ? "Everything in Free" : "AI video"], kind: "video" },
  { name: "Pro", price: "$49", credits: 2000, points: ["Everything in Plus"], kind: "image" },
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
  const paid = isPaid(me?.credits)
  const mine = me?.credits?.plan ?? "Free"
  const list = plansFor(!paid && me?.credits?.video === true)

  return (
    <div className="fixed inset-0 z-[95] grid place-items-center overflow-y-auto bg-black/65 p-4" onMouseDown={(e) => e.target === e.currentTarget && closePlans()}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="plans-title" className="rise relative w-full max-w-3xl rounded-[28px] border border-[var(--line-strong)] bg-paper-2 p-6 shadow-[var(--lift)] sm:p-8">
        <button onClick={closePlans} className="icon-btn absolute right-4 top-4" aria-label="Close plans">
          <X className="size-4" />
        </button>
        <h2 id="plans-title" className="font-display pr-10 text-3xl sm:text-5xl">One plan for every Jabrod tool</h2>
        {plans.reason && <p className="mt-4 max-w-xl text-[16px] leading-7 text-ink/85">{plans.reason}</p>}

        <div className="mt-7 grid gap-3 md:grid-cols-3">
          {list.map((p) => (
            <div key={p.name} data-kind={p.kind} className="rounded-3xl bg-(--kind) p-6 text-on">
              <p className="flex items-center justify-between text-[17px] font-semibold">
                {p.name}
                {p.name === mine && <span className="rounded-full bg-on px-3 py-1 text-[13px] text-(--kind)">Your plan</span>}
              </p>
              <p className="mt-3 flex items-baseline gap-1.5">
                <span className="font-display text-5xl">{p.price}</span>
                <span className="text-[15px]">/month</span>
              </p>
              <ul className="mt-5 space-y-2 text-[15px] font-medium leading-6">
                {[`${(p.name === mine && me?.credits ? me.credits.limit : p.credits).toLocaleString("en-US")} credits a month`, ...p.points].map((x) => (
                  <li key={x} className="flex gap-2.5">
                    <Check className="mt-1 size-4 shrink-0" /> {x}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <a data-autofocus href={PRICING} target="_blank" rel="noopener" onClick={closePlans} className="mt-6 flex h-12 items-center justify-center rounded-full bg-ink text-[16px] font-semibold text-on transition-colors hover:bg-white focus-visible:outline-(--kind)">
          {paid ? "Change or manage your plan" : "Choose a plan"}
        </a>
      </div>
    </div>
  )
}
