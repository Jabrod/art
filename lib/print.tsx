"use client"

/**
 * Saves as PDF through the browser's print, so type stays type and every language comes out right.
 * The page is made in a hidden frame of its own, on white, with nothing of the studio on it.
 */
import type { ReactElement } from "react"

/** How a document looks, on screen and on paper. */
export const PAPER = `
.doc{color:#1a1a1a;font:11pt/1.6 "Calibri","Carlito",system-ui,sans-serif;overflow-wrap:break-word}
.doc>*+*{margin-top:.8em}
.doc h1,.doc h2,.doc h3,.doc h4,.doc h5,.doc h6{font-weight:700;line-height:1.25;margin-top:1.5em;break-after:avoid;color:#111}
.doc>:first-child{margin-top:0}
.doc h1{font-size:20pt}.doc h2{font-size:15pt}.doc h3{font-size:12.5pt}.doc h4,.doc h5,.doc h6{font-size:11pt}
.doc ul,.doc ol{padding-left:1.6em;margin-bottom:0}.doc ul{list-style:disc}.doc ol{list-style:decimal}.doc li+li{margin-top:.3em}.doc li>ul,.doc li>ol{margin-top:.3em}
.doc li:has(>input),.doc li:has(>p>input){list-style:none;margin-left:-1.3em}.doc input{margin-right:.4em}
.doc a{color:#0b57d0;text-decoration:underline}.doc strong{font-weight:700}.doc em{font-style:italic}
.doc code{font:.88em Consolas,ui-monospace,monospace;background:#f1f3f5;padding:.1em .35em;border-radius:4px}
.doc pre{background:#f5f6f8;padding:10pt 12pt;border-radius:6px;white-space:pre-wrap;break-inside:avoid}.doc pre code{background:none;padding:0}
.doc blockquote{border-left:3px solid #c9ced6;padding-left:1em;margin-left:0;color:#444}
.doc table{width:100%;border-collapse:collapse;font-size:10pt}.doc th,.doc td{border:1px solid #c9ced6;padding:5pt 7pt;text-align:left;vertical-align:top}.doc th{background:#f0f2f5;font-weight:700}.doc tr{break-inside:avoid}
.doc hr{border:0;border-top:1px solid #c9ced6;margin:1.4em 0}.doc img{max-width:100%}
`

const RESET = `*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}`
/** No page margin, so the browser adds no address or date; the empty head and foot repeat on every page instead. */
const SHEETS = `@page{margin:0}body{background:#fff}.page{width:100%;border-collapse:collapse}.page>thead>tr>td,.page>tfoot>tr>td{height:19mm}.page>tbody>tr>td{padding:0 20mm}`
/** 13.33 by 7.5 inches: a slide, as in the PowerPoint file. */
const SLIDES = `@page{size:13.333in 7.5in;margin:0}body{width:13.333in}.slide{width:13.333in!important;height:7.5in!important;border-radius:0!important;box-shadow:none!important;break-after:page;break-inside:avoid}.slide:last-child{break-after:auto}`

export async function printPages(title: string, content: ReactElement, kind: "doc" | "slides", css = "") {
  const [{ createRoot }, { flushSync }] = await Promise.all([import("react-dom/client"), import("react-dom")])
  const frame = document.createElement("iframe")
  frame.setAttribute("aria-hidden", "true")
  frame.tabIndex = -1
  frame.dataset.print = ""
  frame.style.cssText = "position:fixed;left:-10000px;top:0;width:1280px;height:900px;border:0"
  document.body.append(frame)
  const page = frame.contentDocument!
  const view = frame.contentWindow!
  page.title = title
  page.documentElement.lang = document.documentElement.lang
  const style = page.createElement("style")
  style.textContent = RESET + (kind === "doc" ? SHEETS : SLIDES) + PAPER + css
  page.head.append(style)
  const root = createRoot(page.body)
  flushSync(() =>
    root.render(
      kind === "doc" ? (
        <table className="page">
          <thead><tr><td /></tr></thead>
          <tbody><tr><td>{content}</td></tr></tbody>
          <tfoot><tr><td /></tr></tfoot>
        </table>
      ) : content,
    ),
  )
  const slow = new Promise((r) => setTimeout(r, 6000))
  await Promise.race([Promise.all([page.fonts?.ready, ...[...page.images].map((i) => i.decode().catch(() => undefined))]), slow])

  // the file is named after the page that prints
  const was = document.title
  document.title = title
  let gone = false
  const clear = () => {
    if (gone) return
    gone = true
    if (document.title === title) document.title = was
    // some browsers still read the frame while the dialog closes
    setTimeout(() => {
      root.unmount()
      frame.remove()
    }, 1000)
  }
  view.addEventListener("afterprint", clear)
  setTimeout(clear, 5 * 60_000)
  view.focus()
  view.print()
}
