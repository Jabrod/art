import { logoOf } from "@/lib/apps"
import { pub } from "@/lib/app-state"

/** An app's own logo, or its first letter. */
export function AppMark({ name, url, className = "size-10 rounded-xl text-[17px]" }: { name: string; url?: string; className?: string }) {
  const logo = url && logoOf(url)
  // eslint-disable-next-line @next/next/no-img-element
  if (logo) return <img src={pub(logo)} alt="" width={40} height={40} className={`shrink-0 ${className}`} />
  return <span aria-hidden className={`grid shrink-0 place-items-center bg-blue/15 font-semibold text-blue ${className}`}>{(name[0] ?? "A").toUpperCase()}</span>
}
