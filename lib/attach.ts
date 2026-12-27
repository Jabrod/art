"use client"

/**
 * Files for a chat, read in the browser: the text of documents, sheets, slides, code and PDFs goes with the message, and
 * a picture (or a scanned page) is uploaded to the person's Library first. The readers load when a file needs them.
 */
import { ArtError, store, type ChatFile } from "@/lib/store"

export const FILE_LIMITS = { files: 10, chars: 150_000, bytes: 40 * 1024 * 1024, pages: 6 } as const

const PICTURE = /^image\/(png|jpe?g|webp|gif|avif|bmp|svg\+xml)$/
const WORD = /\.docx$/i
const EXCEL = /\.xlsx$/i
const SLIDES = /\.pptx$/i

const cantRead = (name: string, why = "isn't a file a chat can read") => new ArtError(`${name} ${why}.`, "file")

const textFile = (name: string, text: string): ChatFile => ({ kind: "text", name, text: text.slice(0, FILE_LIMITS.chars), ...(text.length > FILE_LIMITS.chars && { cut: true }) })

/** As a JPEG no longer than 2048 px on a side: every model takes it, and it costs less to look at. */
async function picture(from: CanvasImageSource, w: number, h: number, name: string): Promise<ChatFile> {
  const by = Math.min(1, 2048 / Math.max(w, h))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(w * by))
  canvas.height = Math.max(1, Math.round(h * by))
  const g = canvas.getContext("2d")!
  g.fillStyle = "#fff"
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.drawImage(from, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.9))
  if (!blob) throw cantRead(name)
  const file = new File([blob], `${name.replace(/\.[^.]+$/, "")}.jpg`, { type: "image/jpeg" })
  const asset = await store.upload(file, null, { kind: "image", width: canvas.width, height: canvas.height })
  return { kind: "image", name, assetId: asset.id, url: asset.url }
}

async function readPicture(file: File) {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode().catch(() => {
      throw cantRead(file.name, "isn't a picture this browser can open")
    })
    return [await picture(img, img.naturalWidth || 1024, img.naturalHeight || 1024, file.name)]
  } finally {
    URL.revokeObjectURL(url)
  }
}

async function readPdf(file: File): Promise<ChatFile[]> {
  const pdfjs = await import("pdfjs-dist")
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString()
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  // without this the worker waits for a password that nobody can type
  task.onPassword = () => void task.destroy()
  try {
    const doc = await task.promise.catch((e: Error) => {
      throw cantRead(file.name, /password|destroy/i.test(`${e.name} ${e.message}`) ? "has a password. Save a copy without it" : "couldn't be opened")
    })
    let text = ""
    for (let n = 1; n <= doc.numPages && text.length <= FILE_LIMITS.chars; n++) {
      const { items } = await (await doc.getPage(n)).getTextContent()
      const page = items.map((i) => ("str" in i ? i.str + (i.hasEOL ? "\n" : "") : "")).join("").trim()
      if (page) text += `${text ? "\n\n" : ""}[Page ${n}]\n${page}`
    }
    // hardly any text for its length: it was scanned, so the pages go as pictures
    if (text.replace(/\[Page \d+\]|\s/g, "").length >= 40 * Math.min(doc.numPages, 5)) return [textFile(file.name, text)]
    const pages: ChatFile[] = []
    for (let n = 1; n <= Math.min(doc.numPages, FILE_LIMITS.pages); n++) {
      const page = await doc.getPage(n)
      const box = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: Math.min(3, 1800 / Math.max(box.width, box.height)) })
      const canvas = document.createElement("canvas")
      canvas.width = viewport.width
      canvas.height = viewport.height
      await page.render({ canvas, viewport }).promise
      pages.push(await picture(canvas, canvas.width, canvas.height, `${file.name}, page ${n}${n === FILE_LIMITS.pages && doc.numPages > n ? ` of ${doc.numPages}` : ""}`))
    }
    return pages
  } finally {
    void task.destroy()
  }
}

/** The parts of an Office file that are wanted, as XML. */
async function parts(file: File, want: RegExp) {
  const { unzip, strFromU8 } = await import("fflate")
  const data = new Uint8Array(await file.arrayBuffer())
  let room = 60 * 1024 * 1024
  const out = await new Promise<Record<string, Uint8Array>>((ok, no) =>
    // a small file can unpack into an enormous one
    unzip(data, { filter: (f) => want.test(f.name) && (room -= f.originalSize) > 0 }, (e, d) => (e ? no(e) : ok(d))),
  ).catch(() => {
    throw cantRead(file.name, "couldn't be opened")
  })
  return new Map(Object.entries(out).map(([k, v]) => [k, new DOMParser().parseFromString(strFromU8(v), "application/xml")]))
}
const all = (from: Document | Element, tag: string) => [...from.getElementsByTagName(tag)]
const number = (path: string) => Number(/(\d+)\.xml$/.exec(path)?.[1] ?? 0)

export function wordText(doc: Document) {
  const paragraph = (p: Element) => {
    const text = all(p, "w:r").flatMap((r) => [...r.children]).map((c) => (c.tagName === "w:t" ? c.textContent : c.tagName === "w:tab" ? "\t" : c.tagName === "w:br" ? "\n" : "")).join("")
    const style = all(p, "w:pStyle")[0]?.getAttribute("w:val") ?? ""
    const level = /^(?:Heading|heading)\s?([1-6])$/.exec(style)?.[1]
    return text.trim() && (level ? `${"#".repeat(Number(level))} ${text}` : all(p, "w:numPr").length ? `- ${text}` : text)
  }
  const walk = (node: Element): string[] =>
    [...node.children].flatMap((c) =>
      c.tagName === "w:p" ? [paragraph(c)]
      : c.tagName === "w:tbl" ? [all(c, "w:tr").map((row) => all(row, "w:tc").map((cell) => all(cell, "w:p").map(paragraph).filter(Boolean).join(" ")).join(" | ")).join("\n")]
      : c.tagName === "w:sdt" ? all(c, "w:sdtContent").slice(0, 1).flatMap(walk)
      : [],
    )
  const body = all(doc, "w:body")[0]
  return body ? walk(body).filter(Boolean).join("\n\n") : ""
}

/** Excel's day 1 is 1 January 1900, and it counts a 29 February that year didn't have. */
const day = (n: number) => {
  const d = new Date(Math.round((n - 25569) * 86_400) * 1000).toISOString()
  return n % 1 === 0 ? d.slice(0, 10) : n < 1 ? d.slice(11, 16) : `${d.slice(0, 10)} ${d.slice(11, 16)}`
}
const quoted = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)

export function excelText(files: Map<string, Document>) {
  const shared = files.get("xl/sharedStrings.xml")
  const strings = shared ? all(shared, "si").map((s) => all(s, "t").filter((t) => t.parentElement?.tagName !== "rPh").map((t) => t.textContent).join("")) : []
  const styles = files.get("xl/styles.xml")
  const custom = new Map(styles ? all(styles, "numFmt").map((f) => [Number(f.getAttribute("numFmtId")), f.getAttribute("formatCode") ?? ""]) : [])
  const xfs = styles && all(styles, "cellXfs")[0]
  const dates = xfs ? all(xfs, "xf").map((x) => {
    const id = Number(x.getAttribute("numFmtId"))
    return (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || /[ymdh]/i.test((custom.get(id) ?? "").replace(/"[^"]*"|\[[^\]]*\]|\\./g, ""))
  }) : []
  const rels = files.get("xl/_rels/workbook.xml.rels")
  const targets = new Map(rels ? all(rels, "Relationship").map((r) => [r.getAttribute("Id"), `xl/${(r.getAttribute("Target") ?? "").replace(/^\/?xl\//, "").replace(/^\//, "")}`]) : [])
  const book = files.get("xl/workbook.xml")
  const sheets = book ? all(book, "sheet") : []
  return sheets
    .map((s) => {
      const doc = files.get(targets.get(s.getAttribute("r:id")) ?? "")
      if (!doc) return ""
      const rows = all(doc, "row").map((row) => {
        const cells: string[] = []
        for (const c of all(row, "c")) {
          const at = [...(/^[A-Z]+/.exec(c.getAttribute("r") ?? "")?.[0] ?? "")].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1
          const raw = all(c, "v")[0]?.textContent ?? ""
          const type = c.getAttribute("t")
          const text = type === "s" ? (strings[Number(raw)] ?? "") : type === "inlineStr" ? all(c, "t").map((t) => t.textContent).join("") : type === "b" ? (raw === "1" ? "TRUE" : "FALSE") : !type && raw && dates[Number(c.getAttribute("s"))] ? day(Number(raw)) : raw
          cells[at < 0 ? cells.length : at] = quoted(text)
        }
        return Array.from(cells, (x) => x ?? "").join(",")
      })
      return `[Sheet ${s.getAttribute("name")}]\n${rows.join("\n")}`
    })
    .filter(Boolean)
    .join("\n\n")
}

export const slidesText = (files: Map<string, Document>) =>
  [...files].sort(([a], [b]) => number(a) - number(b)).map(([, d], i) => `[Slide ${i + 1}]\n${all(d, "a:p").map((p) => all(p, "a:t").map((t) => t.textContent).join("")).filter((x) => x.trim()).join("\n")}`).join("\n\n")

/** What the chat can use from a file, or an error in plain words. */
export async function readFile(file: File): Promise<ChatFile[]> {
  const { name } = file
  if (file.size > FILE_LIMITS.bytes) throw cantRead(name, "is bigger than 40 MB")
  if (PICTURE.test(file.type)) return readPicture(file)
  if (/\.pdf$/i.test(name) || file.type === "application/pdf") return readPdf(file)
  const text = WORD.test(name)
    ? wordText((await parts(file, /^word\/document\.xml$/)).get("word/document.xml") ?? new Document())
    : EXCEL.test(name)
      ? excelText(await parts(file, /^xl\/(workbook|sharedStrings|styles)\.xml$|^xl\/_rels\/workbook\.xml\.rels$|^xl\/worksheets\/[^/]+\.xml$/))
      : SLIDES.test(name)
        ? slidesText(await parts(file, /^ppt\/slides\/slide\d+\.xml$/))
        : null
  if (text !== null) {
    if (!text.trim()) throw cantRead(name, "has no text in it")
    return [textFile(name, text)]
  }
  if (/^(video|audio)\//.test(file.type)) throw cantRead(name, "is a clip, and a chat reads text and pictures")
  if (/\.(doc|xls|ppt)$/i.test(name)) throw cantRead(name, "is in the old Office format. Save it as .docx, .xlsx or .pptx")
  const bytes = new Uint8Array(await file.arrayBuffer())
  const utf16 = (bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff)
  if (!utf16 && bytes.subarray(0, 8000).includes(0)) throw cantRead(name)
  let plain: string
  try {
    plain = new TextDecoder(utf16 ? (bytes[0] === 0xff ? "utf-16le" : "utf-16be") : "utf-8", { fatal: true }).decode(bytes)
  } catch {
    // old exports from Windows programs
    plain = new TextDecoder("windows-1252").decode(bytes)
  }
  if (!plain.trim()) throw cantRead(name, "is empty")
  return [textFile(name, plain)]
}
