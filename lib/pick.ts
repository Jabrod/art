/**
 * Picking a part of a page as context for a message. pickIn runs in a preview's own frame (as text, see PICK) and, for
 * documents, tables and slides, in the studio itself; so it uses nothing from outside itself.
 */
export interface Part {
  /** what it is, in a few words: Button "Save" */
  name: string
  /** where it is, as a CSS selector */
  at: string
  text: string
  html: string
}

/** Outlines what is under the pointer until something is clicked, or picking is called off (null). Returns a way to stop. */
export function pickIn(root: HTMLElement, done: (part: Part | null) => void): () => void {
  const doc = root.ownerDocument
  const win = doc.defaultView!
  const box = doc.createElement("div")
  const tag = doc.createElement("div")
  box.style.cssText = "position:fixed;z-index:2147483647;pointer-events:none;border:2px solid #1f7fe8;background:rgba(90,169,255,.18);border-radius:4px;display:none;margin:0;padding:0;box-sizing:border-box"
  tag.style.cssText = "position:absolute;left:-2px;top:100%;margin-top:4px;padding:2px 7px;border-radius:5px;background:#1f7fe8;color:#fff;font:600 12px/18px system-ui,sans-serif;white-space:nowrap;max-width:260px;overflow:hidden;text-overflow:ellipsis"
  box.append(tag)
  doc.documentElement.append(box)
  const words: Record<string, string> = { a: "Link", button: "Button", img: "Picture", svg: "Drawing", canvas: "Canvas", video: "Video", input: "Field", textarea: "Field", select: "Menu", h1: "Heading", h2: "Heading", h3: "Heading", h4: "Heading", p: "Text", span: "Text", li: "List item", ul: "List", ol: "List", table: "Table", tr: "Row", td: "Cell", th: "Cell", nav: "Navigation", header: "Header", footer: "Footer", form: "Form", section: "Section", article: "Section", main: "Section", label: "Label" }
  const said = (el: Element) => (el.getAttribute("aria-label") || el.getAttribute("alt") || el.getAttribute("placeholder") || (el as HTMLElement).innerText || el.textContent || "").replace(/\s+/g, " ").trim()
  const nameOf = (el: Element) => {
    const t = said(el)
    return (words[el.tagName.toLowerCase()] || "Part") + (t ? ` “${t.length > 40 ? `${t.slice(0, 39)}…` : t}”` : "")
  }
  const place = (el: Element) => {
    const out: string[] = []
    for (let x: Element | null = el; x && x !== root && x !== doc.body && out.length < 6; x = x.parentElement) {
      if (x.id && /^[A-Za-z][\w-]*$/.test(x.id)) {
        out.unshift(`#${x.id}`)
        break
      }
      const name = x.tagName.toLowerCase()
      const same = x.parentElement ? Array.from(x.parentElement.children).filter((c) => c.tagName === x!.tagName) : []
      out.unshift(same.length > 1 ? `${name}:nth-of-type(${same.indexOf(x) + 1})` : name)
    }
    return out.join(" > ") || "body"
  }
  // the lines of a drawing count as the drawing
  const own = (t: EventTarget | null) => {
    const el = t instanceof win.Element ? (t.closest("svg") ?? t) : null
    return el && root.contains(el) && el !== doc.documentElement ? el : null
  }
  let at: Element | null = null
  const show = (el: Element | null) => {
    at = el
    if (!el) return void (box.style.display = "none")
    const r = el.getBoundingClientRect()
    box.style.display = "block"
    box.style.left = `${r.left}px`
    box.style.top = `${r.top}px`
    box.style.width = `${r.width}px`
    box.style.height = `${r.height}px`
    tag.style.top = r.bottom + 28 > win.innerHeight ? "auto" : "100%"
    tag.style.bottom = r.bottom + 28 > win.innerHeight ? "4px" : "auto"
    tag.textContent = nameOf(el)
  }
  const move = (e: PointerEvent) => show(own(e.target))
  const hold = (e: Event) => {
    if (!own(e.target)) return
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  const click = (e: MouseEvent) => {
    const el = own(e.target)
    if (!el) return
    e.preventDefault()
    e.stopImmediatePropagation()
    const html = el.outerHTML
    const part = { name: nameOf(el), at: place(el), text: said(el).slice(0, 2000), html: html.length > 6000 ? `${html.slice(0, 6000)}…` : html }
    stop()
    done(part)
  }
  const key = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return
    e.preventDefault()
    e.stopImmediatePropagation()
    stop()
    done(null)
  }
  const scroll = () => at && show(at)
  const held = ["pointerdown", "mousedown", "pointerup", "mouseup", "submit"]
  const was = root.style.cursor
  root.style.cursor = "crosshair"
  doc.addEventListener("pointermove", move, true)
  held.forEach((t) => doc.addEventListener(t, hold, true))
  doc.addEventListener("click", click, true)
  doc.addEventListener("keydown", key, true)
  win.addEventListener("scroll", scroll, true)
  function stop() {
    root.style.cursor = was
    box.remove()
    doc.removeEventListener("pointermove", move, true)
    held.forEach((t) => doc.removeEventListener(t, hold, true))
    doc.removeEventListener("click", click, true)
    doc.removeEventListener("keydown", key, true)
    win.removeEventListener("scroll", scroll, true)
  }
  return stop
}

/** pickIn for a frame: it starts and stops when the studio says so, and sends back what was picked. */
export const PICK = () =>
  `(function(){var pick=${pickIn.toString()},stop=null;addEventListener("message",function(e){if(e.source!==parent||(e.data!=="jabrodPick"&&e.data!=="jabrodPickOff"))return;if(stop){stop();stop=null}if(e.data==="jabrodPick"&&document.body)stop=pick(document.body,function(p){stop=null;parent.postMessage({jabrodArtifact:"pick",part:p},"*")})})})();`

const text = (v: unknown, n: number) => String(v ?? "").slice(0, n)

/** What came out of a frame, cut to size. */
export const partFrom = (v: unknown): Part | null => {
  const p = v as Partial<Part> | null
  return p && typeof p === "object" ? { name: text(p.name, 60) || "Part", at: text(p.at, 400), text: text(p.text, 2000), html: text(p.html, 6001) } : null
}

/** The part as the assistant reads it. `of` = the page, app or file it is in. */
export const partText = (p: Part, of: string) => `The person picked this part of ${of}. Their message is about it.\n\nPart: ${p.name}\nPlace: ${p.at}\n${p.text ? `Words: ${p.text}\n` : ""}\nHTML:\n${p.html}`
