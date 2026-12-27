import { useEffect, useState } from "react"
import { useSettings } from "./settings"

/**
 * The winter look (falling snow, snow on the titles, a cap on the logo): 15 December to 10 January by the
 * visitor's own clock, every year, unless the person switches snow off in Settings. The same dates as lib/winter.ts in the jabrod.com repo.
 */
export const isWinter = (d: Date) => (d.getMonth() === 11 && d.getDate() >= 15) || (d.getMonth() === 0 && d.getDate() <= 10)

/** False on the server and the first render, because pages are built ahead of time. */
export function useWinter() {
  const [winter, setWinter] = useState(false)
  useEffect(() => setWinter(isWinter(new Date())), [])
  return useSettings((s) => s.snow) && winter
}
