/**
 * What people write in a chat, saved as the files they work with: documents as Word, tables as Excel and slides as
 * PowerPoint. PDF is the browser's own print (lib/print.ts), so every language comes out right.
 * The libraries for Word and PowerPoint load when a file is saved, never before.
 */
import type { PhrasingContent, RootContent, Table } from "mdast"
import remarkGfm from "remark-gfm"
import remarkParse from "remark-parse"
import { unified } from "unified"

export const parseMarkdown = (text: string) => unified().use(remarkParse).use(remarkGfm).parse(text).children

/** A stretch of text in one style. */
export interface Run { text: string; bold?: boolean; italic?: boolean; strike?: boolean; code?: boolean; link?: string; br?: boolean }

export function runsOf(nodes: PhrasingContent[], style: Omit<Run, "text"> = {}): Run[] {
  return nodes.flatMap((n): Run[] => {
    switch (n.type) {
      case "text": return [{ ...style, text: n.value.replace(/\n/g, " ") }]
      case "strong": return runsOf(n.children, { ...style, bold: true })
      case "emphasis": return runsOf(n.children, { ...style, italic: true })
      case "delete": return runsOf(n.children, { ...style, strike: true })
      case "inlineCode": return [{ ...style, text: n.value, code: true }]
      case "link": return runsOf(n.children, { ...style, link: /^(https?|mailto):/i.test(n.url) ? n.url : undefined })
      case "image": return n.alt ? [{ ...style, text: n.alt, link: /^https?:/i.test(n.url) ? n.url : undefined }] : []
      case "break": return [{ text: "", br: true }]
      case "html": return /^<br\s*\/?>$/i.test(n.value) ? [{ text: "", br: true }] : []
      default: return "children" in n ? runsOf(n.children as PhrasingContent[], style) : []
    }
  })
}
const plain = (runs: Run[]) => runs.map((r) => (r.br ? "\n" : r.text)).join("")

// ── Word ─────────────────────────────────────────────────────────────────────────
const INK = "1A1A1A"
const LINE = "BFBFBF"

export async function wordFile(title: string, markdown: string): Promise<Blob> {
  const d = await import("docx")
  const CODE = { name: "Consolas" }
  const text = (runs: Run[], more: { bold?: boolean } = {}) =>
    runs.map((r) => {
      if (r.br) return new d.TextRun({ break: 1 })
      const run = new d.TextRun({ text: r.text, bold: r.bold || more.bold, italics: r.italic, strike: r.strike, ...(r.code && { font: CODE, size: 20 }), ...(r.link && { style: "Hyperlink" }) })
      return r.link ? new d.ExternalHyperlink({ link: r.link, children: [run] }) : run
    })
  const HEADING = [d.HeadingLevel.HEADING_1, d.HeadingLevel.HEADING_2, d.HeadingLevel.HEADING_3, d.HeadingLevel.HEADING_4, d.HeadingLevel.HEADING_5, d.HeadingLevel.HEADING_6]
  // each numbered list counts for itself
  let lists = 0

  const table = (t: Table) => {
    const cols = t.children[0]?.children.length || 1
    // 9360 twentieths of a point: the width between the margins
    const width = Math.floor(9360 / cols)
    const edge = { style: d.BorderStyle.SINGLE, size: 4, color: LINE }
    return new d.Table({
      width: { size: width * cols, type: d.WidthType.DXA },
      columnWidths: Array(cols).fill(width),
      borders: { top: edge, bottom: edge, left: edge, right: edge, insideHorizontal: edge, insideVertical: edge },
      rows: t.children.map((row, y) =>
        new d.TableRow({
          tableHeader: y === 0,
          cantSplit: true,
          children: Array.from({ length: cols }, (_, x) =>
            new d.TableCell({
              width: { size: width, type: d.WidthType.DXA },
              margins: { top: 70, bottom: 70, left: 110, right: 110 },
              shading: y === 0 ? { type: d.ShadingType.CLEAR, color: "auto", fill: "F0F2F5" } : undefined,
              children: [new d.Paragraph({ alignment: ({ left: d.AlignmentType.LEFT, center: d.AlignmentType.CENTER, right: d.AlignmentType.RIGHT } as const)[t.align?.[x] ?? "left"], spacing: { after: 0 }, children: text(runsOf(row.children[x]?.children ?? []), { bold: y === 0 }) })],
            }),
          ),
        }),
      ),
    })
  }

  type Block = InstanceType<typeof d.Paragraph> | InstanceType<typeof d.Table>
  const blocks = (nodes: RootContent[], at: { level?: number; quote?: boolean } = {}): Block[] =>
    nodes.flatMap((n): Block[] => {
      const place = at.quote ? { indent: { left: 360 }, border: { left: { style: d.BorderStyle.SINGLE, size: 12, color: LINE, space: 10 } } } : at.level !== undefined ? { indent: { left: 720 * (at.level + 1) } } : {}
      switch (n.type) {
        case "heading": return [new d.Paragraph({ heading: HEADING[n.depth - 1], keepNext: true, children: text(runsOf(n.children)) })]
        case "paragraph": return [new d.Paragraph({ ...place, children: text(runsOf(n.children)) })]
        case "blockquote": return blocks(n.children, { quote: true })
        case "code": return n.value.split("\n").map((line, i, all) => new d.Paragraph({ shading: { type: d.ShadingType.CLEAR, color: "auto", fill: "F5F6F8" }, spacing: { after: i === all.length - 1 ? 160 : 0, line: 260 }, children: [new d.TextRun({ text: line, font: CODE, size: 19 })] }))
        case "thematicBreak": return [new d.Paragraph({ border: { bottom: { style: d.BorderStyle.SINGLE, size: 6, color: LINE, space: 1 } } })]
        case "table": return [table(n), new d.Paragraph({ spacing: { after: 60 } })]
        case "list": {
          const level = Math.min(8, (at.level ?? -1) + 1)
          const instance = n.ordered ? ++lists : 0
          return n.children.flatMap((item) => {
            const [first, ...rest] = item.children
            const lead = first?.type === "paragraph" ? first.children : []
            const tick = typeof item.checked === "boolean" ? [new d.TextRun(item.checked ? "\u2612 " : "\u2610 ")] : []
            const mark = tick.length ? { indent: { left: 720 * (level + 1), hanging: 360 } } : n.ordered ? { numbering: { reference: "numbers", level, instance } } : { bullet: { level } }
            return [new d.Paragraph({ ...mark, spacing: { after: 60 }, children: [...tick, ...text(runsOf(lead))] }), ...blocks(lead.length ? rest : item.children, { level })]
          })
        }
        default: return []
      }
    })

  const size = [36, 28, 24, 22, 22, 22]
  const heading = (i: number) => ({ run: { font: "Calibri", size: size[i], bold: true, color: INK }, paragraph: { spacing: { before: i ? 280 : 120, after: 120 } } })
  const doc = new d.Document({
    title,
    creator: "",
    styles: {
      default: {
        document: { run: { font: "Calibri", size: 22, color: INK }, paragraph: { spacing: { after: 140, line: 288 } } },
        heading1: heading(0), heading2: heading(1), heading3: heading(2), heading4: heading(3), heading5: heading(4), heading6: heading(5),
      },
    },
    numbering: { config: [{ reference: "numbers", levels: Array.from({ length: 9 }, (_, level) => ({ level, format: [d.LevelFormat.DECIMAL, d.LevelFormat.LOWER_LETTER, d.LevelFormat.LOWER_ROMAN][level % 3], text: `%${level + 1}.`, alignment: d.AlignmentType.LEFT, style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } } })) }] },
    sections: [{ properties: { page: { margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } } }, children: blocks(parseMarkdown(markdown)) }],
  })
  return d.Packer.toBlob(doc)
}

// ── Tables ───────────────────────────────────────────────────────────────────────
/** Rows of a CSV, with quoted cells, whether it is split by commas, semicolons or tabs. */
export function parseTable(text: string): string[][] {
  const head = text.replace(/"[^"]*"/g, "").split("\n", 1)[0]
  const by = [",", ";", "\t"].sort((a, b) => head.split(b).length - head.split(a).length)[0]
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  const src = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n")
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (src[i + 1] === '"') { cell += c; i++ }
      else quoted = false
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = "" }
    else if (c === by) { row.push(cell); cell = "" }
    else if (c === "\n") { rows.push([...row, cell]); row = []; cell = "" }
    else cell += c
  }
  if (cell || row.length) rows.push([...row, cell])
  const full = rows.filter((r) => r.some((x) => x.trim()))
  const cols = Math.max(0, ...full.map((r) => r.length))
  return full.map((r) => Array.from({ length: cols }, (_, i) => (r[i] ?? "").trim()))
}

/** A number Excel can hold as it is written. Codes such as 007 and long card or phone numbers stay text. */
export const isNumber = (s: string) => /^-?(0|[1-9]\d*)(\.\d+)?$/.test(s) && s.replace(/\D/g, "").length <= 15

const xml = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
const column = (i: number): string => (i >= 26 ? column(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26))

export async function excelFile(title: string, csv: string): Promise<Blob> {
  const { strToU8, zipSync } = await import("fflate")
  const rows = parseTable(csv)
  const cols = rows[0]?.length ?? 0
  const head = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
  const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
  const widths = Array.from({ length: cols }, (_, x) => Math.min(60, Math.max(9, ...rows.slice(0, 500).map((r) => r[x].length + 3))))
  const name = xml(title.replace(/[[\]:*?/\\]/g, " ").replace(/^'+|'+$/g, "").trim().slice(0, 31) || "Sheet1")
  // every cell of text is stored as text, so one that starts with = is never run as a formula
  const cell = (v: string, x: number, y: number) => {
    const at = `r="${column(x)}${y + 1}"${y === 0 ? ' s="1"' : ""}`
    return !v ? "" : y > 0 && isNumber(v) ? `<c ${at}><v>${v}</v></c>` : `<c ${at} t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`
  }
  const files: Record<string, string> = {
    "[Content_Types].xml": `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    "_rels/.rels": `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `${head}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": `${head}<styleSheet xmlns="${main}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0" fillId="0" borderId="0" xfId="0"/><xf fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>`,
    "xl/worksheets/sheet1.xml": `${head}<worksheet xmlns="${main}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>` : ""}<sheetData>${rows.map((r, y) => `<row r="${y + 1}">${r.map((v, x) => cell(v, x, y)).join("")}</row>`).join("")}</sheetData></worksheet>`,
  }
  const zip = zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])))
  return new Blob([zip as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })
}

// ── Slides ───────────────────────────────────────────────────────────────────────
export interface Slide { title: string; /** the Markdown under the title */ body: string; /** a title and a line at most: set large on the dark ground */ cover: boolean }

/** Slides are Markdown with a line of --- between one and the next. A deck without any starts a slide at each heading. */
export function slidesOf(code: string): Slide[] {
  let text = code.replace(/\r\n?/g, "\n").trim()
  // the settings some tools put first
  text = text.replace(/^---\n(?:[\w-]+:.*\n)+---\n?/, "")
  const parts: string[] = [""]
  let fence = ""
  const ruled = /^ {0,3}-{3,}\s*$/m.test(text)
  for (const line of text.split("\n")) {
    const f = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1]
    if (f && !fence) fence = f
    else if (f && f[0] === fence[0] && f.length >= fence.length) fence = ""
    if (!fence && (ruled ? /^ {0,3}-{3,}\s*$/.test(line) : /^#{1,2}\s/.test(line))) parts.push(ruled ? "" : `${line}\n`)
    else parts[parts.length - 1] += `${line}\n`
  }
  return parts.map((p) => p.trim()).filter(Boolean).map((p, i) => {
    const m = /^#{1,6}\s+(.+?)\s*#*\s*$/m.exec(p)
    const top = m && !p.slice(0, m.index).trim() ? m : null
    const body = top ? p.slice(top.index + top[0].length).trim() : p
    const title = top ? plain(runsOf((parseMarkdown(top[1])[0] as { children?: PhrasingContent[] })?.children ?? [])) || top[1] : ""
    return { title, body, cover: Boolean(title) && (body === "" || (i === 0 && body.length < 160 && !/^\s*([-*+]|\d+[.)])\s|\|/m.test(body))) }
  })
}

/** Type size for a slide's body, in points on a 13.33 inch slide: smaller the more there is, so it fits. */
export function bodySize(body: string) {
  const lines = body.split("\n").filter((l) => l.trim() && !/^\s*\|?[\s:|-]+\|?\s*$/.test(l)).reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 70)), 0)
  return lines <= 5 ? 24 : lines <= 8 ? 20 : lines <= 11 ? 17 : lines <= 15 ? 14 : 11
}

export const DECK = { ground: "0D1422", white: "FFFFFF", soft: "C9D3E3", ink: "14181F", line: "C9CED6" }

export async function powerpointFile(title: string, code: string): Promise<Blob> {
  const Pptx = (await import("pptxgenjs")).default
  const deck = new Pptx()
  deck.layout = "LAYOUT_WIDE"
  deck.title = title
  const FONT = "Calibri"
  type Text = { text: string; options: Record<string, unknown> }
  const styled = (runs: Run[], more: Record<string, unknown> = {}): Text[] =>
    runs.map((r) => ({ text: r.text, options: { ...more, bold: r.bold, italic: r.italic, ...(r.strike && { strike: "sngStrike" }), ...(r.code && { fontFace: "Consolas" }), ...(r.link && { hyperlink: { url: r.link } }), ...(r.br && { breakLine: true }) } }))
  /** One paragraph: its look goes on its first piece, and the last one ends the line. */
  const line = (runs: Run[], look: Record<string, unknown> = {}): Text[] => {
    const all = styled(runs.length ? runs : [{ text: "" }])
    Object.assign(all[0].options, look)
    all[all.length - 1].options.breakLine = true
    return all
  }
  const lines = (nodes: RootContent[], level = 0): Text[] =>
    nodes.flatMap((n): Text[] => {
      switch (n.type) {
        case "heading": return line(runsOf(n.children).map((r) => ({ ...r, bold: true })), { paraSpaceBefore: 6 })
        case "paragraph": return line(runsOf(n.children), level ? { indentLevel: level } : {})
        case "blockquote": return n.children.flatMap((c) => (c.type === "paragraph" ? line(runsOf(c.children).map((r) => ({ ...r, italic: true }))) : lines([c], level)))
        case "code": return n.value.split("\n").flatMap((l) => line([{ text: l, code: true }]))
        case "list":
          return n.children.flatMap((item) =>
            item.children.flatMap((c, i) => {
              if (i || c.type !== "paragraph") return lines([c], level + 1)
              return line(runsOf(c.children), { bullet: n.ordered ? { type: "number" } : true, indentLevel: level })
            }),
          )
        default: return []
      }
    })

  for (const s of slidesOf(code)) {
    const slide = deck.addSlide()
    if (s.cover) {
      slide.background = { color: DECK.ground }
      slide.addText(s.title, { x: 0.9, y: 1.9, w: 11.5, h: 2.2, fontFace: FONT, fontSize: s.title.length > 48 ? 40 : 54, bold: true, color: DECK.white, valign: "bottom", margin: 0 })
      if (s.body) slide.addText(lines(parseMarkdown(s.body)) as never, { x: 0.9, y: 4.35, w: 11.5, h: 1.4, fontFace: FONT, fontSize: 24, color: DECK.soft, valign: "top", margin: 0 })
      continue
    }
    slide.background = { color: DECK.white }
    if (s.title) slide.addText(s.title, { x: 0.9, y: 0.55, w: 11.5, h: 1, fontFace: FONT, fontSize: s.title.length > 55 ? 28 : 36, bold: true, color: DECK.ink, valign: "middle", margin: 0 })
    const nodes = parseMarkdown(s.body)
    const tables = nodes.filter((n): n is Table => n.type === "table")
    const text = lines(nodes.filter((n) => n.type !== "table"))
    const size = bodySize(s.body)
    const top = s.title ? 1.75 : 0.7
    const room = 7.5 - 0.6 - top
    // text and tables share the height by how much of each there is
    const rows = tables.reduce((n, t) => n + t.children.length, 0)
    const paragraphs = text.filter((t) => t.options.breakLine).length
    const textRoom = !tables.length ? room : text.length ? (room * (paragraphs + 1)) / (paragraphs + rows + 2) : 0
    if (text.length) slide.addText(text as never, { x: 0.9, y: top, w: 11.5, h: textRoom, fontFace: FONT, fontSize: size, color: DECK.ink, valign: "top", margin: 0, paraSpaceAfter: 8, fit: "shrink" })
    let y = top + textRoom + (text.length && tables.length ? 0.15 : 0)
    for (const t of tables) {
      const cells = t.children.map((r, i) => r.children.map((c, x) => ({ text: styled(runsOf(c.children), i === 0 ? { bold: true } : {}), options: { align: t.align?.[x] ?? "left", ...(i === 0 && { fill: { color: "F0F2F5" } }) } })))
      const h = Math.min(0.5, (room - textRoom) / Math.max(1, rows))
      slide.addTable(cells as never, { x: 0.9, y, w: 11.5, rowH: h, fontFace: FONT, fontSize: Math.min(18, size), color: DECK.ink, border: { type: "solid", pt: 0.75, color: DECK.line }, valign: "middle" })
      y += h * t.children.length + 0.25
    }
  }
  return (await deck.write({ outputType: "blob" })) as Blob
}
