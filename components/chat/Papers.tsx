"use client"

/** How documents, tables and slides look beside the chat, and on paper. */
import { useMemo, useRef } from "react"
import { bodySize, DECK, letter, numeric, parseTable, slidesOf, titleSize, valuesOf } from "@/lib/office"
import { PAPER } from "@/lib/print"
import { Markdown } from "./Markdown"
import { PagesBar, usePageAt } from "./Pages"

/** The rows as a plain table, for paper. */
export function TablePaper({ title, code }: { title: string; code: string }) {
  const all = parseTable(code)
  const [head = [], ...rows] = all
  const values = valuesOf(all)
  const right = numeric(values)
  return (
    <div className="doc">
      {/* a wide table lies down */}
      {head.length > 6 && <style>{`@page{size:${letter() ? "letter" : "A4"} landscape}`}</style>}
      <h1>{title}</h1>
      <table>
        <thead><tr>{head.map((c, i) => <th key={i} style={right[i] ? { textAlign: "right" } : undefined}>{c}</th>)}</tr></thead>
        <tbody>{rows.map((r, y) => <tr key={y}>{r.map((c, x) => <td key={x} style={values[y + 1][x] ? { textAlign: "right", whiteSpace: "nowrap" } : { whiteSpace: "pre-line" }}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

/** More rows than this are in the file, not on screen. */
const SHOWN = 1000

export function TableView({ code }: { code: string }) {
  const rows = useMemo(() => parseTable(code), [code])
  const [head = [], ...body] = rows
  const values = useMemo(() => valuesOf(rows), [rows])
  const right = useMemo(() => numeric(values), [values])
  return (
    <div className="min-h-0 flex-1 overflow-auto bg-paper scroll-thin" tabIndex={0} role="region" aria-label="Table">
      <table className="min-w-full border-separate border-spacing-0 text-left text-[13.5px] leading-5 text-ink/90 tabular-nums">
        <thead>
          <tr>
            <th className="sticky left-0 top-0 z-[2] w-12 border-b border-r border-[var(--line)] bg-paper-3" />
            {head.map((c, i) => (
              <th key={i} scope="col" className={`sticky top-0 z-[1] whitespace-nowrap border-b border-r border-[var(--line)] bg-paper-3 px-3 py-2 font-semibold text-ink ${right[i] ? "text-right" : ""}`}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.slice(0, SHOWN).map((r, y) => (
            <tr key={y} className="hover:bg-ink/[0.05]">
              <td className="sticky left-0 border-b border-r border-[var(--line)] bg-paper-2 px-2 text-right text-[12px] text-[var(--faint)]">{y + 2}</td>
              {r.map((c, x) => (
                <td key={x} className={`max-w-[360px] whitespace-pre-line border-b border-r border-[var(--line)] px-3 py-1.5 ${values[y + 1][x] ? "text-right" : ""}`}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {body.length > SHOWN && <p className="p-3 text-[13px] text-[var(--muted)]">{(body.length - SHOWN).toLocaleString()} more rows in the file</p>}
    </div>
  )
}

/** Points on a 13.33 inch slide, as a share of its width: the same sizes as in the PowerPoint file. */
const pt = (n: number) => `${((n / 960) * 100).toFixed(3)}cqw`

export const SLIDE_CSS = `
.slide{container-type:inline-size;position:relative;aspect-ratio:16/9;width:100%;overflow:hidden;border-radius:10px;background:#fff;color:#${DECK.ink};font-family:Calibri,Carlito,system-ui,sans-serif}
.slide-in{position:absolute;inset:0;padding:${pt(40)} ${pt(65)};display:flex;flex-direction:column}
.slide h2{font-weight:700;line-height:1.15;margin:0 0 ${pt(20)};min-height:${pt(66)};display:flex;align-items:center}
.slide .doc{font-size:inherit;line-height:1.22;color:inherit;font-family:inherit}
.slide .doc>*+*,.slide .doc li+li,.slide .doc li>:is(ul,ol){margin-top:.4em}.slide .doc :is(h1,h2,h3,h4){font-size:1em;color:inherit;min-height:0;margin:0}.slide .doc table{font-size:min(.85em,${pt(20)});line-height:1.22}.slide .doc th,.slide .doc td{padding:${pt(5)} ${pt(8)}}.slide .doc pre{font-size:.9em;line-height:1.3;padding:${pt(10)}}
.slide-cover{background:#${DECK.ground};color:#fff}.slide-cover .slide-in{justify-content:center}.slide-cover .slide-in::before{content:"";width:${pt(65)};height:${pt(6.5)};margin-bottom:${pt(24)};background:#${DECK.accent};flex:none}.slide-cover h2{min-height:0;line-height:1.08;text-wrap:balance}.slide-cover .doc{color:#${DECK.soft}}
`

export function Slides({ code }: { code: string }) {
  const slides = useMemo(() => slidesOf(code), [code])
  return slides.map((s, i) => (
    <section key={i} data-page aria-label={`Slide ${i + 1}`} className={`slide ${s.cover ? "slide-cover" : ""}`}>
      <div className="slide-in">
        {s.title && <h2 style={{ fontSize: pt(titleSize(s.title, s.cover)) }}>{s.title}</h2>}
        {s.body && (
          <div style={{ fontSize: pt(s.cover ? 24 : bodySize(s.body)) }}>
            <Markdown text={s.body} paper />
          </div>
        )}
      </div>
    </section>
  ))
}

export function SlidesView({ code }: { code: string }) {
  const list = useRef<HTMLDivElement>(null)
  const n = useMemo(() => slidesOf(code).length, [code])
  const { at, go } = usePageAt(list, n)
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <style>{PAPER + SLIDE_CSS}</style>
      <div ref={list} tabIndex={0} role="region" aria-label="Slides" className="min-h-0 flex-1 overflow-y-auto bg-paper p-4 pb-16 scroll-thin sm:p-6 sm:pb-16">
        <div className="mx-auto grid max-w-4xl gap-4">
          <Slides code={code} />
        </div>
      </div>
      <PagesBar at={at} n={n} onGo={go} />
    </div>
  )
}
