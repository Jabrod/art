/**
 * What people write in a chat, saved as the files they work with: documents as Word, tables as Excel and slides as
 * PowerPoint. PDF is the browser's own print (lib/print.tsx), so every language comes out right.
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
const LINE = "C9CED6"
/** The studio's blue and orange, dark enough to read on white. */
const BLUE = "1558B0"
const ORANGE = "E4552B"
const HEAD = "E8F1FC"

/** Widths for the columns of a table, by how much is in them, in shares that add up to 1. */
export function shares(rows: string[][]) {
  const cols = Math.max(1, ...rows.map((r) => r.length))
  const want = Array.from({ length: cols }, (_, x) => {
    const cells = rows.map((r) => r[x] ?? "")
    const word = Math.max(...cells.flatMap((c) => c.split(/\s+/).map((w) => w.length)))
    return Math.min(48, Math.max(3, Math.min(word, 20), ...cells.map((c) => Math.min(c.length, 45)))) + 3
  })
  const all = want.reduce((a, b) => a + b)
  return want.map((w) => w / all)
}
const cellsOf = (t: Table) => t.children.map((r) => r.children.map((c) => plain(runsOf(c.children))))
/** Letter paper where people use it, A4 everywhere else. */
export const letter = () => typeof navigator !== "undefined" && /-(US|CA|MX|PH)\b/i.test(navigator.language)

export async function wordFile(title: string, markdown: string): Promise<Blob> {
  const d = await import("docx")
  const CODE = { name: "Consolas" }
  const text = (runs: Run[], more: { bold?: boolean } = {}) =>
    runs.map((r) => {
      if (r.br) return new d.TextRun({ break: 1 })
      const run = new d.TextRun({ text: r.text, bold: r.bold || more.bold, italics: r.italic, strike: r.strike, ...(r.code && { font: CODE, size: 20 }), ...(r.link && { style: "Hyperlink" }) })
      return r.link ? new d.ExternalHyperlink({ link: r.link, children: [run] }) : run
    })
  /** a border the colour of the code's ground, for room around it */
  const pad = { style: d.BorderStyle.SINGLE, size: 4, color: "F5F6F8", space: 6 }
  const HEADING = [d.HeadingLevel.HEADING_1, d.HeadingLevel.HEADING_2, d.HeadingLevel.HEADING_3, d.HeadingLevel.HEADING_4, d.HeadingLevel.HEADING_5, d.HeadingLevel.HEADING_6]
  const paper = letter() ? { width: 12240, height: 15840 } : { width: 11906, height: 16838 }
  // the width between the margins, in twentieths of a point
  const wide = paper.width - 2880
  // each numbered list counts for itself
  let lists = 0
  // and starts where it was written to: a list that goes on after some code may start at 3
  const starts = new Set([1])

  const table = (t: Table) => {
    const cols = t.children[0]?.children.length || 1
    const widths = shares(cellsOf(t)).map((w) => Math.floor(w * wide))
    const edge = { style: d.BorderStyle.SINGLE, size: 4, color: LINE }
    return new d.Table({
      width: { size: widths.reduce((a, b) => a + b), type: d.WidthType.DXA },
      columnWidths: widths,
      borders: { top: edge, bottom: edge, left: edge, right: edge, insideHorizontal: edge, insideVertical: edge },
      rows: t.children.map((row, y) =>
        new d.TableRow({
          tableHeader: y === 0,
          cantSplit: true,
          children: Array.from({ length: cols }, (_, x) =>
            new d.TableCell({
              width: { size: widths[x] ?? widths[0], type: d.WidthType.DXA },
              margins: { top: 70, bottom: 70, left: 110, right: 110 },
              shading: y === 0 ? { type: d.ShadingType.CLEAR, color: "auto", fill: HEAD } : undefined,
              children: [new d.Paragraph({ alignment: ({ left: d.AlignmentType.LEFT, center: d.AlignmentType.CENTER, right: d.AlignmentType.RIGHT } as const)[t.align?.[x] ?? "left"], spacing: { after: 0, line: 259 }, children: text(runsOf(row.children[x]?.children ?? []), { bold: y === 0 }) })],
            }),
          ),
        }),
      ),
    })
  }

  const STEP = 400
  type Block = InstanceType<typeof d.Paragraph> | InstanceType<typeof d.Table>
  const blocks = (nodes: RootContent[], at: { level?: number; quote?: boolean } = {}): Block[] =>
    nodes.flatMap((n): Block[] => {
      const place = at.quote ? { indent: { left: 360 }, border: { left: { style: d.BorderStyle.SINGLE, size: 18, color: ORANGE, space: 10 } } } : at.level !== undefined ? { indent: { left: STEP * (at.level + 1) } } : {}
      switch (n.type) {
        case "heading": return [new d.Paragraph({ heading: HEADING[n.depth - 1], keepNext: true, children: text(runsOf(n.children)) })]
        case "paragraph": return [new d.Paragraph({ ...place, children: text(runsOf(n.children)) })]
        case "blockquote": return blocks(n.children, { quote: true })
        case "code": return n.value.split("\n").map((line, i, all) => new d.Paragraph({ shading: { type: d.ShadingType.CLEAR, color: "auto", fill: "F5F6F8" }, indent: { left: 140, right: 140 }, border: { top: pad, bottom: pad, left: pad, right: pad }, keepLines: true, keepNext: i < all.length - 1 && all.length < 30, spacing: { before: i ? 0 : 160, after: i === all.length - 1 ? 260 : 0, line: 252 }, children: [new d.TextRun({ text: line || " ", font: CODE, size: 19 })] }))
        case "thematicBreak": return [new d.Paragraph({ border: { bottom: { style: d.BorderStyle.SINGLE, size: 6, color: LINE, space: 1 } } })]
        case "table": return [table(n), new d.Paragraph({ spacing: { after: 0, line: 200, lineRule: d.LineRuleType.EXACT } })]
        case "list": {
          const level = Math.min(8, (at.level ?? -1) + 1)
          const instance = n.ordered ? ++lists : 0
          const start = n.start ?? 1
          if (n.ordered) starts.add(start)
          return n.children.flatMap((item) => {
            const [first, ...rest] = item.children
            const lead = first?.type === "paragraph" ? first.children : []
            const tick = typeof item.checked === "boolean" ? [new d.TextRun({ text: item.checked ? "\u2611 " : "\u2610 ", font: "Segoe UI Symbol", color: item.checked ? BLUE : INK })] : []
            const mark = tick.length ? { indent: { left: STEP * (level + 1), hanging: 320 } } : n.ordered ? { numbering: { reference: `from-${start}`, level, instance } } : { numbering: { reference: "dots", level } }
            return [new d.Paragraph({ ...mark, spacing: { after: 60 }, children: [...tick, ...text(runsOf(lead))] }), ...blocks(lead.length ? rest : item.children, { level })]
          })
        }
        default: return []
      }
    })

  const size = [44, 30, 25, 22, 22, 22]
  const heading = (i: number) => ({ run: { font: "Calibri", size: size[i], bold: true, color: i === 1 ? BLUE : INK }, paragraph: { spacing: { before: i ? 320 : 0, after: i ? 100 : 200, line: 252 } } })
  const children = blocks(parseMarkdown(markdown))
  const doc = new d.Document({
    title,
    creator: "",
    styles: {
      default: {
        document: { run: { font: "Calibri", size: 22, color: INK }, paragraph: { spacing: { after: 140, line: 288 } } },
        heading1: heading(0), heading2: heading(1), heading3: heading(2), heading4: heading(3), heading5: heading(4), heading6: heading(5),
      },
    },
    numbering: { config: [{ reference: "dots", levels: Array.from({ length: 9 }, (_, level) => ({ level, format: d.LevelFormat.BULLET, text: "\u2022", alignment: d.AlignmentType.LEFT, style: { run: { font: "Calibri", color: BLUE }, paragraph: { indent: { left: STEP * (level + 1), hanging: 320 } } } })) }, ...[...starts].map((start) => ({ reference: `from-${start}`, levels: Array.from({ length: 9 }, (_, level) => ({ level, start, format: [d.LevelFormat.DECIMAL, d.LevelFormat.LOWER_LETTER, d.LevelFormat.LOWER_ROMAN][level % 3], text: `%${level + 1}.`, alignment: d.AlignmentType.LEFT, style: { paragraph: { indent: { left: STEP * (level + 1), hanging: 320 } } } })) }))] },
    sections: [{ properties: { page: { size: paper, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } } }, footers: { default: new d.Footer({ children: [new d.Paragraph({ alignment: d.AlignmentType.CENTER, spacing: { after: 0 }, children: [new d.TextRun({ children: [d.PageNumber.CURRENT], size: 18, color: "6B7280" })] })] }) }, children }],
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

/** What a cell holds: a number, amount, share or date as a value Excel can add up and sort, with the look it was written in. */
export function valueOf(s: string): { value: number; format?: string } | null {
  if (isNumber(s)) return { value: Number(s) }
  const share = /^([+-]?\d{1,9}(?:\.(\d{1,6}))?) ?%$/.exec(s)
  if (share) return { value: Number((Number(share[1]) / 100).toPrecision(15)), format: `0${share[2] ? `.${"0".repeat(share[2].length)}` : ""}%` }
  const date = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s)
  if (date && Number(date[1]) >= 1901) {
    const at = new Date(`${s}T00:00:00Z`)
    // a day that exists; Excel counts them from the last of 1899
    return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(s) ? { value: at.getTime() / 86_400_000 + 25569, format: "yyyy-mm-dd" } : null
  }
  const money = /^(-)?([$€£₹¥])? ?(-)?(\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.(\d{1,4}))?$/.exec(s)
  if (!money || (money[1] && money[3]) || (!money[2] && !money[4].includes(","))) return null
  const digits = money[4].replace(/,/g, "")
  if (digits.length > 13 || (digits.length > 1 && digits[0] === "0")) return null
  const cents = money[5] ? `.${"0".repeat(money[5].length)}` : ""
  const sign = money[2] ? `"${money[2]}"` : ""
  const value = Number(`${money[1] ?? money[3] ?? ""}${digits}.${money[5] ?? 0}`)
  // lakhs and crores keep their commas
  const lakhs = /,\d\d,/.test(money[4]) || (money[2] === "₹" && digits.length > 5)
  return { value, format: !money[4].includes(",") ? `${sign}0${cents}` : lakhs ? `[>=10000000]${sign}##\\,##\\,##\\,##0${cents};[>=100000]${sign}##\\,##\\,##0${cents};${sign}#,##0${cents}` : `${sign}#,##0${cents}` }
}

/** The values of a table under its head, where null stays text. A column with codes in it (007, or a long account number) is text all the way down. */
export function valuesOf(rows: string[][]) {
  const codes = (rows[0] ?? []).map((_, x) => rows.slice(1).some((r) => /^(0\d+|\d{16,})$/.test(r[x])))
  return rows.map((r, y) => r.map((v, x) => (y && !codes[x] ? valueOf(v) : null)))
}
/** Columns whose head goes to the right, over their numbers. */
export const numeric = (values: ReturnType<typeof valuesOf>) => (values[0] ?? []).map((_, x) => values.some((r) => r[x]))

const xml = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
const column = (i: number): string => (i >= 26 ? column(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26))

export async function excelFile(title: string, csv: string): Promise<Blob> {
  const { strToU8, zipSync } = await import("fflate")
  const rows = parseTable(csv)
  const cols = rows[0]?.length ?? 0
  const head = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
  const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
  const values = valuesOf(rows)
  const right = numeric(values)
  const longest = (v: string) => Math.max(...v.split("\n").map((l) => l.length))
  // the head has a button to sort and filter by
  const widths = Array.from({ length: cols }, (_, x) => Math.min(60, Math.max(9, ...rows.slice(0, 500).map((r, y) => longest(r[x]) + (y ? 4 : 6)))))
  const name = xml(title.replace(/[[\]:*?/\\]/g, " ").replace(/\s+/g, " ").replace(/^[' ]+|[' ]+$/g, "").slice(0, 31).trim() || "Sheet1")
  // styles: 0 what an empty cell has, 1 head, 2 head over numbers, 3 a plain number, 4 text, then one for each format
  const formats = [...new Set(values.flat().flatMap((v) => (v?.format ? [v.format] : [])))]
  // every cell of text is stored as text, so one that starts with = is never run as a formula
  const cell = (v: string, x: number, y: number) => {
    const n = values[y][x]
    const at = `r="${column(x)}${y + 1}" s="${y === 0 ? (right[x] ? 2 : 1) : n ? (n.format ? 5 + formats.indexOf(n.format) : 3) : 4}"`
    return !v ? (y ? "" : `<c ${at}/>`) : n ? `<c ${at}><v>${n.value}</v></c>` : `<c ${at} t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`
  }
  const amount = (id: number) => `<xf numFmtId="${id}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>`
  /** how tall a row is with its longest cell on several lines, in points */
  const tall = (r: string[]) => 15 * Math.min(27, Math.max(1, ...r.map((v, x) => v.split("\n").reduce((k, l) => k + Math.max(1, Math.ceil((l.length + 2) / widths[x])), 0))))
  const last = `$${column(Math.max(0, cols - 1))}$${Math.max(1, rows.length)}`
  const sheet = `'${name.replace(/'/g, "''")}'`
  const names = rows.length > 1 ? `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">${sheet}!$A$1:${last}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="0">${sheet}!$1:$1</definedName></definedNames>` : ""
  const files: Record<string, string> = {
    "[Content_Types].xml": `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    "_rels/.rels": `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `${head}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets>${names}</workbook>`,
    "xl/_rels/workbook.xml.rels": `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": `${head}<styleSheet xmlns="${main}">${formats.length ? `<numFmts count="${formats.length}">${formats.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${xml(f)}"/>`).join("")}</numFmts>` : ""}<fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><color rgb="FF${INK}"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${HEAD}"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="medium"><color rgb="FF${BLUE}"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${5 + formats.length}">${[
      `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>`,
      ...["left", "right"].map((h) => `<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${h}"${h === "left" ? ' indent="1"' : ""} vertical="center" wrapText="1"/></xf>`),
      amount(0),
      `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1" indent="1"/></xf>`,
      ...formats.map((_, i) => amount(164 + i)),
    ].join("")}</cellXfs></styleSheet>`,
    "xl/worksheets/sheet1.xml": `${head}<worksheet xmlns="${main}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>${cols ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>` : ""}<sheetData>${rows.map((r, y) => `<row r="${y + 1}"${!y ? ' ht="21" customHeight="1"' : tall(r) > 15 ? ` ht="${tall(r)}"` : ""}>${r.map((v, x) => cell(v, x, y)).join("")}</row>`).join("")}</sheetData>${rows.length > 1 ? `<autoFilter ref="${`A1:${last}`.replace(/\$/g, "")}"/>` : ""}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup orientation="${widths.reduce((a, b) => a + b, 0) > 95 ? "landscape" : "portrait"}" fitToHeight="0"/></worksheet>`,
  }
  const zip = zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])))
  return new Blob([zip as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })
}

// ── Slides ───────────────────────────────────────────────────────────────────────
export interface Slide { title: string; /** what the speaker reads, not on the slide */ notes: string; /** the Markdown under the title */ body: string; /** a title and a line at most: set large on the dark ground */ cover: boolean }

/** Settings some tools write as comments. */
const SETTING = /^\s*_?(class|theme|paginate|header|footer|color|size|style|transition|background\w*|marp|fit)\s*:/i

/** A slide without its notes: comments, and a last part that says it is notes. */
function spoken(slide: string) {
  const notes: string[] = []
  const parts = slide.split(/(^ {0,3}(?:`{3,}|~{3,})[\s\S]*?^ {0,3}(?:`{3,}|~{3,})[ \t]*$)/m)
  const text = parts
    .map((p, i) => {
      if (i % 2) return p
      const seen = p.replace(/<!--([\s\S]*?)-->/g, (_, c: string) => {
        if (c.trim() && !SETTING.test(c)) notes.push(c.trim())
        return ""
      })
      // "Note: prices without tax" is for the people who watch, so it stays
      return i < parts.length - 1 ? seen : seen.replace(/\n[*_]{0,2}(?:speaker notes?|notes):[*_]{0,2}[ \t]*([\s\S]*)$/i, (_, n: string) => {
        notes.push(n.trim())
        return ""
      })
    })
    .join("")
  return { text: text.trim(), notes: notes.filter(Boolean).join("\n\n") }
}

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
  return parts.map(spoken).filter((p) => p.text).map(({ text: p, notes }, i) => {
    const m = /^#{1,6}\s+(.+?)\s*#*\s*$/m.exec(p)
    const top = m && !p.slice(0, m.index).trim() ? m : null
    const body = top ? p.slice(top.index + top[0].length).trim() : p
    const title = top ? plain(runsOf((parseMarkdown(top[1])[0] as { children?: PhrasingContent[] })?.children ?? [])) || top[1] : ""
    return { title, body, notes, cover: Boolean(title) && (body === "" || (i === 0 && body.length < 160 && !/^\s*([-*+]|\d+[.)])\s|\|/m.test(body))) }
  })
}

/** A slide's body between its margins, in points on a 13.33 inch slide. */
const AREA = { w: 828, h: 382 }
/** Roughly how tall a part of a slide is at a type size. */
function height(n: RootContent, size: number, w = AREA.w): number {
  const rowsOf = (t: string, em = 0.5, at = size, room = w) => t.split("\n").reduce((k, l) => k + Math.max(1, Math.ceil((l.length * at * em) / room)), 0)
  switch (n.type) {
    case "code": return rowsOf(n.value, 0.56, size * 0.8, w - 28) * size * 0.8 * 1.3 + 30
    case "table": {
      const at = tableSize(size)
      const rows = cellsOf(n)
      const wide = shares(rows)
      return rows.reduce((k, r) => k + Math.max(...r.map((c, x) => rowsOf(c, 0.52, at, wide[x] * w - 16))) * at * 1.22 + 11, 0) + 12
    }
    case "list": return n.children.reduce((k, item) => k + item.children.reduce((j, c) => j + height(c, size, w - size * 1.3), 0), 0)
    case "blockquote": return n.children.reduce((k, c) => k + height(c, size, w - 20), 0)
    case "paragraph":
    case "heading": return rowsOf(plain(runsOf(n.children))) * size * 1.22 + size * 0.4
    default: return 0
  }
}
const tableSize = (size: number) => Math.min(20, Math.round(size * 0.85))

/** Type size for a slide's body, in points: the largest at which it all fits. */
export function bodySize(body: string) {
  const nodes = parseMarkdown(body)
  return [28, 26, 24, 22, 20, 18, 16, 15, 14, 13, 12, 11, 10].find((size) => nodes.reduce((h, n) => h + height(n, size), 0) <= AREA.h) ?? 9
}
/** And for its title: on one line if that leaves it large. */
export function titleSize(title: string, cover: boolean) {
  const sizes = cover ? [54, 48, 44, 40] : [36, 32]
  return sizes.find((n) => title.length * n * 0.47 <= AREA.w) ?? (cover ? (title.length > 90 ? 32 : 46) : title.length > 110 ? 22 : 28)
}

export const DECK = { ground: "0D1422", white: "FFFFFF", soft: "C9D3E3", ink: "14181F", line: LINE, accent: "FF6A3D", blue: BLUE, head: HEAD, code: "F5F6F8" }

export async function powerpointFile(title: string, code: string): Promise<Blob> {
  const Pptx = (await import("pptxgenjs")).default
  const deck = new Pptx()
  deck.layout = "LAYOUT_WIDE"
  deck.title = title
  const FONT = "Calibri"
  type Text = { text: string; options: Record<string, unknown> }
  const styled = (runs: Run[], more: Record<string, unknown> = {}): Text[] =>
    runs.map((r) => ({ text: r.text, options: { ...more, bold: r.bold || more.bold, italic: r.italic, ...(r.strike && { strike: "sngStrike" }), ...(r.code && { fontFace: "Consolas" }), ...(r.link && { hyperlink: { url: r.link }, color: DECK.blue, underline: { style: "sng" } }), ...(r.br && { breakLine: true }) } }))
  /** One paragraph: its look goes on its first piece, and the last one ends the line. */
  const line = (runs: Run[], look: Record<string, unknown> = {}): Text[] => {
    const all = styled(runs.length ? runs : [{ text: "" }])
    Object.assign(all[0].options, look)
    all[all.length - 1].options.breakLine = true
    return all
  }
  let size = 24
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
              return line(runsOf(c.children), { bullet: { ...(n.ordered && { type: "number", numberStartAt: n.start ?? 1 }), indent: Math.round(size * (n.ordered ? 1.3 : 0.9)) }, indentLevel: level })
            }),
          )
        default: return []
      }
    })

  for (const s of slidesOf(code)) {
    const slide = deck.addSlide()
    if (s.notes) slide.addNotes(s.notes)
    if (s.cover) {
      slide.background = { color: DECK.ground }
      const at = titleSize(s.title, true)
      // the title stands on 4.1 inches, so the mark goes over its first line
      const up = (Math.ceil((s.title.length * at * 0.47) / AREA.w) * at * 1.2) / 72
      slide.addShape("rect", { x: 0.9, y: Math.max(0.9, 4.1 - up - 0.35), w: 0.9, h: 0.09, fill: { color: DECK.accent }, line: { color: DECK.accent, width: 0 } })
      slide.addText(s.title, { x: 0.9, y: 1.9, w: 11.5, h: 2.2, fontFace: FONT, fontSize: at, bold: true, color: DECK.white, valign: "bottom", margin: 0 })
      if (s.body) slide.addText(lines(parseMarkdown(s.body)) as never, { x: 0.9, y: 4.35, w: 11.5, h: 1.4, fontFace: FONT, fontSize: 24, color: DECK.soft, valign: "top", margin: 0 })
      continue
    }
    slide.background = { color: DECK.white }
    if (s.title) slide.addText(s.title, { x: 0.9, y: 0.55, w: 11.5, h: 1, fontFace: FONT, fontSize: titleSize(s.title, false), bold: true, color: DECK.ink, valign: "middle", margin: 0 })
    const nodes = parseMarkdown(s.body)
    size = bodySize(s.body)
    let y = s.title ? 1.75 : 0.7
    // what follows each other in one box, tables and code in their own, all in the order they were written
    for (let i = 0; i < nodes.length; ) {
      const n = nodes[i]
      if (n.type === "table") {
        const rows = cellsOf(n)
        const at = tableSize(size)
        const cells = n.children.map((r, j) => rows[0].map((_, x) => ({ text: styled(runsOf(r.children[x]?.children ?? []), j === 0 ? { bold: true } : {}), options: { align: n.align?.[x] ?? "left", ...(j === 0 && { fill: { color: DECK.head } }) } })))
        slide.addTable(cells as never, { x: 0.9, y: y + 0.05, w: 11.5, colW: shares(rows).map((w) => w * 11.5), rowH: (at * 1.22 + 11) / 72, margin: [0.06, 0.11, 0.06, 0.11], fontFace: FONT, fontSize: at, color: DECK.ink, border: { type: "solid", pt: 0.75, color: DECK.line }, valign: "middle" })
        y += height(n, size) / 72 + 0.05
        i++
        continue
      }
      if (n.type === "code") {
        const h = height(n, size) / 72
        slide.addText(lines([n]) as never, { x: 0.9, y, w: 11.5, h: h - 0.15, fontFace: "Consolas", fontSize: Math.round(size * 0.8), color: DECK.ink, fill: { color: DECK.code }, valign: "middle", margin: 10 })
        y += h
        i++
        continue
      }
      let j = i
      while (j < nodes.length && nodes[j].type !== "table" && nodes[j].type !== "code") j++
      const some = nodes.slice(i, j)
      const text = lines(some)
      // the last one has the rest of the slide
      const h = j === nodes.length ? Math.max(0.4, 7 - y) : some.reduce((k, m) => k + height(m, size), 0) / 72
      if (text.length) slide.addText(text as never, { x: 0.9, y, w: 11.5, h, fontFace: FONT, fontSize: size, color: DECK.ink, valign: "top", margin: 0, paraSpaceAfter: size * 0.4 })
      y += h
      i = j
    }
  }
  return (await deck.write({ outputType: "blob" })) as Blob
}
