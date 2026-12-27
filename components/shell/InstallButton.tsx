"use client"

import { useState } from "react"
import { Download, Share, SquarePlus } from "lucide-react"
import { usePresence } from "@/lib/motion"
import { installNow, useInstall } from "@/lib/install"
import { Close } from "@/components/ui/Close"

/** "Install Art Studio": the browser's install dialog, or Add to Home Screen steps on iOS. Hidden once installed. */
export function InstallButton({ className = "btn-ghost", small }: { className?: string; /** only the icon */ small?: boolean }) {
  const { canOffer, ios } = useInstall()
  const [steps, setSteps] = useState(false)
  const sheet = usePresence(steps)
  if (!canOffer) return null
  return (
    <>
      <button
        className={className}
        aria-label={small ? "Install Art Studio" : undefined}
        title={small ? "Install Art Studio" : undefined}
        onClick={async () => {
          if (!(await installNow()) && ios) setSteps(true)
        }}
      >
        <Download className={small ? "size-4" : "size-3.5"} /> {!small && "Install Art Studio"}
      </button>
      {sheet.shown && (
        <div data-leaving={sheet.leaving} className="fade fixed inset-0 z-[95] grid place-items-end bg-black/65 p-4 sm:place-items-center" onMouseDown={(e) => e.target === e.currentTarget && setSteps(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="ios-install" className="sheet w-full max-w-sm rounded-2xl border border-[var(--line-strong)] bg-paper-2 p-5 shadow-[var(--lift-high)]">
            <div className="flex items-center justify-between">
              <p id="ios-install" className="text-[15px] font-medium text-ink">Install Art Studio</p>
              <Close onClick={() => setSteps(false)} />
            </div>
            <ol className="mt-4 space-y-3 text-[14px] leading-6 text-ink/85">
              <li className="flex gap-3">
                <Share className="mt-1 size-4 shrink-0 text-blue" /> Tap Share in Safari&apos;s toolbar.
              </li>
              <li className="flex gap-3">
                <SquarePlus className="mt-1 size-4 shrink-0 text-blue" /> Choose Add to Home Screen, then Add.
              </li>
            </ol>
          </div>
        </div>
      )}
    </>
  )
}
