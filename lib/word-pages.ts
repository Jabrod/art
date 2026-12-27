/**
 * Cuts a Word document into its pages. The file says where a page must end only sometimes; the rest is up to whoever shows
 * it, so a section longer than its paper is cut between paragraphs and table rows.
 */
interface Unit { el: HTMLElement; /** the table it is a row of */ table?: HTMLTableElement; top: number; bottom: number; keep: boolean }

/** Which units start a page, when a page holds `room`. A heading goes with what follows it. */
export function breaks(units: { top: number; bottom: number; keep?: boolean }[], room: number): number[] {
  const at = [0]
  for (let i = 1; i < units.length; i++) {
    const start = at[at.length - 1]
    if (units[i].bottom - units[start].top <= room) continue
    let cut = i
    while (cut - 1 > start && units[cut - 1].keep) cut--
    at.push(cut)
    // what moved along with the heading may fill the new page too
    i = cut
  }
  return at
}

export function splitPages(body: HTMLElement): HTMLElement[] {
  for (const section of [...body.querySelectorAll<HTMLElement>(":scope > section")]) {
    const article = section.querySelector<HTMLElement>(":scope > article")
    const paper = parseFloat(getComputedStyle(section).minHeight)
    if (!article || !(paper > 100) || section.offsetHeight <= paper + 2 || getComputedStyle(article).columnCount !== "auto") continue
    const room = paper - (section.offsetHeight - article.offsetHeight)
    if (room < 100) continue
    const units: Unit[] = [...article.children].flatMap((c): Unit[] => {
      const el = c as HTMLElement
      const box = around(el)
      if (el instanceof HTMLTableElement && el.rows.length > 1) return [...el.rows].map((row) => ({ el: row, table: el, ...edges(row.getBoundingClientRect()), keep: false }))
      return [{ el, ...box, keep: /heading|title/i.test(el.className) || /^H[1-6]$/.test(el.tagName) }]
    })
    const starts = breaks(units, room)
    const pages = starts.map((from, i) => units.slice(from, starts[i + 1]))
    const empty = section.cloneNode(true) as HTMLElement
    empty.querySelector(":scope > article")!.replaceChildren()
    let last = section
    pages.forEach((page, i) => {
      if (!i) return
      const next = empty.cloneNode(true) as HTMLElement
      const into = next.querySelector(":scope > article")!
      let from: HTMLTableElement | undefined
      let table: HTMLElement | undefined
      for (const u of page) {
        if (!u.table) into.append(u.el)
        else {
          if (u.table !== from) {
            // whole when all of it is here
            from = u.table
            if (page.filter((x) => x.table === from).length === units.filter((x) => x.table === from).length) table = undefined
            else {
              table = from.cloneNode(false) as HTMLElement
              const cols = from.querySelector(":scope > colgroup")
              if (cols) table.append(cols.cloneNode(true))
            }
            into.append(table ?? from)
          }
          table?.append(u.el)
        }
      }
      last.after(next)
      last = next
    })
    // the shell of a table whose rows are all on later pages
    for (const t of body.querySelectorAll<HTMLTableElement>("section > article > table")) if (!t.rows.length) t.remove()
  }
  const pages = [...body.querySelectorAll<HTMLElement>(":scope > section")]
  pages.forEach((p, i) => {
    p.dataset.page = ""
    p.setAttribute("aria-label", `Page ${i + 1} of ${pages.length}`)
  })
  return pages
}
/** With the space before and after it, which it brings to the next page. */
const around = (el: HTMLElement) => {
  const { top, bottom } = el.getBoundingClientRect()
  const { marginTop, marginBottom } = getComputedStyle(el)
  return { top: top - (parseFloat(marginTop) || 0), bottom: bottom + (parseFloat(marginBottom) || 0) }
}
const edges = (r: DOMRect) => ({ top: r.top, bottom: r.bottom })

/** The sheets of a workbook read by lib/attach: "[Sheet name]", then its rows. */
export function sheetsIn(text: string) {
  const parts = text.split(/^\[Sheet (.+)\]\n/m)
  if (parts.length < 3) return text.trim() ? [{ name: "Sheet", csv: text }] : []
  return Array.from({ length: (parts.length - 1) / 2 }, (_, i) => ({ name: parts[2 * i + 1], csv: parts[2 * i + 2].trimEnd() }))
}
