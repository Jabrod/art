"use client"

/**
 * Files for a chat, read in the browser: the text of documents, sheets, slides, code, PDFs and anything else with words
 * goes with the message, and a picture (or a scanned page, or a moment of a clip) is uploaded to the person's Library
 * first. What a file is comes from what is in it, not from its name. The readers load when a file needs them.
 */
import { csvRows, excelDay, isDateFormat, isOle, Locked, oleText, plainNumber, xlsbText } from "@/lib/attach-ole"
import { anyText, htmlText, isTar, mailText, notebookText, pageText, plainText, rtfText, sizeOf, untar } from "@/lib/attach-text"
import { ArtError, store, type ChatFile } from "@/lib/store"

export const FILE_LIMITS = { files: 10, chars: 150_000, bytes: 40 * 1024 * 1024, pages: 6 } as const
/** The most a packed file may hold once it is opened. */
const UNPACKED = 60 * 1024 * 1024

const MEDIA = /\.(mp3|m4a|m4b|aac|wav|ogg|oga|opus|flac|wma|amr|aiff?|mp4|m4v|mov|webm|mkv|avi|wmv|mpe?g|3gp|flv)$/i
/** Pictures only some browsers open. */
const CAMERA = /\.(heic|heif|tiff?|psd|dng|cr[23]|nef|arw|raf|jxl|jp2|ico|cur)$/i

export const cantRead = (name: string, why: string) => new ArtError(`${name} ${why}.`, "file")

export const textFile = (name: string, text: string): ChatFile => ({ kind: "text", name, text: text.slice(0, FILE_LIMITS.chars), ...(text.length > FILE_LIMITS.chars && { cut: true }) })

/** As a JPEG no longer than 2048 px on a side: every model takes it, and it costs less to look at. */
export async function picture(from: CanvasImageSource, w: number, h: number, name: string): Promise<ChatFile> {
  const by = Math.min(1, 2048 / Math.max(w, h))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(w * by))
  canvas.height = Math.max(1, Math.round(h * by))
  const g = canvas.getContext("2d")!
  g.fillStyle = "#fff"
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.drawImage(from, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.9))
  if (!blob) throw cantRead(name, "couldn't be opened as a picture")
  const file = new File([blob], `${name.replace(/\.[^.]+$/, "")}.jpg`, { type: "image/jpeg" })
  const asset = await store.upload(file, null, { kind: "image", width: canvas.width, height: canvas.height })
  return { kind: "image", name, assetId: asset.id, url: asset.url }
}

/** What an image model takes as it is. */
const FINE = /^image\/(png|jpeg|webp)$/

async function readPicture(file: File, whole = false): Promise<ChatFile[]> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode().catch(() => {
      throw cantRead(file.name, "is a picture this browser can't open. Save it as a JPG")
    })
    const [w, h] = [img.naturalWidth || 1024, img.naturalHeight || 1024]
    // edits work on this file, so it goes up untouched where it can
    if (whole && FINE.test(file.type) && file.size <= 4 * 1024 * 1024 && Math.max(w, h) <= 2048) {
      const asset = await store.upload(file, null, { kind: "image", width: w, height: h })
      return [{ kind: "image", name: file.name, assetId: asset.id, url: asset.url }]
    }
    const [small, original] = await Promise.all([picture(img, w, h, file.name), whole && file.size <= KEPT ? store.attach?.(file) : undefined])
    return [original ? { ...small, original } : small]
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

const all = (from: Document | Element, tag: string) => [...from.getElementsByTagName(tag)]

export function wordText(doc: Document, notes?: Document) {
  // text boxes are there twice, once for older programs
  for (const old of all(doc, "mc:Fallback")) old.remove()
  const paragraph = (p: Element) => {
    const text = all(p, "w:r").flatMap((r) => [...r.children]).map((c) => (c.tagName === "w:t" ? c.textContent : c.tagName === "w:tab" ? "\t" : c.tagName === "w:br" ? "\n" : c.tagName === "w:noBreakHyphen" ? "-" : "")).join("")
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
  const foot = notes ? all(notes, "w:footnote").map((n) => all(n, "w:p").map(paragraph).filter(Boolean).join(" ").trim()).filter(Boolean) : []
  return [...(body ? walk(body).filter(Boolean) : []), ...(foot.length ? [`Notes:\n${foot.join("\n")}`] : [])].join("\n\n")
}

export function excelText(files: Map<string, Document>) {
  const shared = files.get("xl/sharedStrings.xml")
  const strings = shared ? all(shared, "si").map((s) => all(s, "t").filter((t) => t.parentElement?.tagName !== "rPh").map((t) => t.textContent).join("")) : []
  const styles = files.get("xl/styles.xml")
  const custom = new Map(styles ? all(styles, "numFmt").map((f) => [Number(f.getAttribute("numFmtId")), f.getAttribute("formatCode") ?? ""]) : [])
  const xfs = styles && all(styles, "cellXfs")[0]
  const dates = xfs ? all(xfs, "xf").map((x) => Number(x.getAttribute("numFmtId"))).map((id) => isDateFormat(id, custom.get(id))) : []
  const rels = files.get("xl/_rels/workbook.xml.rels")
  const targets = new Map(rels ? all(rels, "Relationship").map((r) => [r.getAttribute("Id"), `xl/${(r.getAttribute("Target") ?? "").replace(/^\/?xl\//, "").replace(/^\//, "")}`]) : [])
  const book = files.get("xl/workbook.xml")
  const from1904 = Boolean(book && all(book, "workbookPr").some((w) => /^(1|true)$/.test(w.getAttribute("date1904") ?? "")))
  let left: number = FILE_LIMITS.chars
  return (book ? all(book, "sheet") : [])
    .map((s) => {
      const doc = files.get(targets.get(s.getAttribute("r:id")) ?? "")
      if (!doc || left < 0) return ""
      const rows: string[][] = []
      for (const row of all(doc, "row")) {
        const cells: string[] = []
        for (const c of all(row, "c")) {
          const at = [...(/^[A-Z]+/.exec(c.getAttribute("r") ?? "")?.[0] ?? "")].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1
          const formula = all(c, "f")[0]?.textContent
          const raw = all(c, "v")[0]?.textContent ?? ""
          const type = c.getAttribute("t") ?? "n"
          // a workbook written by a program may have a formula and not its result
          const text = !raw && formula ? `=${formula}` : type === "s" ? (strings[Number(raw)] ?? "") : type === "inlineStr" ? all(c, "t").map((t) => t.textContent).join("") : type === "b" ? (raw === "1" ? "TRUE" : "FALSE") : type === "n" && raw && dates[Number(c.getAttribute("s"))] ? excelDay(Number(raw), from1904) : type === "n" && raw ? plainNumber(Number(raw)) : raw
          cells[at < 0 ? cells.length : at] = text
          left -= text.length + 1
        }
        rows.push(cells)
        if (left < 0) break
      }
      const text = csvRows(rows)
      return text && `[Sheet ${s.getAttribute("name")}]\n${text}`
    })
    .filter(Boolean)
    .join("\n\n")
}

/** Slides in the order they are shown, which is not the order of their file names. */
export function slidesText(files: Map<string, Document>) {
  const deck = files.get("ppt/presentation.xml")
  const rels = files.get("ppt/_rels/presentation.xml.rels")
  const targets = new Map(rels ? all(rels, "Relationship").map((r) => [r.getAttribute("Id"), `ppt/${(r.getAttribute("Target") ?? "").replace(/^\/?ppt\//, "")}`]) : [])
  const order = deck ? all(deck, "p:sldId").map((s) => targets.get(s.getAttribute("r:id")) ?? "") : []
  return order
    .map((path, i) => {
      const d = files.get(path)
      if (!d) return ""
      for (const old of all(d, "mc:Fallback")) old.remove()
      const text = all(d, "a:p").map((p) => all(p, "a:t").map((t) => t.textContent).join("")).filter((x) => x.trim()).join("\n")
      return text && `[Slide ${i + 1}]\n${text}`
    })
    .filter(Boolean)
    .join("\n\n")
}

/** LibreOffice's documents, sheets and slides. */
export function openText(doc: Document) {
  const times = (e: Element, name: string) => Math.max(1, Number(e.getAttribute(name) ?? 1) || 1)
  const words = (n: Node): string =>
    [...n.childNodes]
      .map((c) => {
        if (c.nodeType === 3) return c.textContent
        const e = c as Element
        switch (e.tagName) {
          case "text:s": return " ".repeat(Math.min(100, times(e, "text:c")))
          case "text:tab": return "\t"
          case "text:line-break": return "\n"
          case "text:note": return ` (${all(e, "text:note-body").map(words).join(" ").trim()})`
          case "office:annotation": return ""
          default: return e.tagName ? words(e) : ""
        }
      })
      .join("")
  const table = (t: Element, sheet: boolean) => {
    const rows: string[][] = []
    for (const r of all(t, "table:table-row")) {
      const cells: string[] = []
      for (const c of [...r.children].filter((x) => /^table:(covered-)?table-cell$/.test(x.tagName))) {
        const type = c.getAttribute("office:value-type")
        const said = all(c, "text:p").map(words).join("\n")
        const text = !sheet || !type || type === "string" ? said : type === "date" ? (c.getAttribute("office:date-value") ?? said).replace(/T00:00:00$/, "").replace("T", " ").replace(/:00$/, "") : type === "boolean" ? said : /^#/.test(said) ? said : c.getAttribute("office:value") ? plainNumber(Number(c.getAttribute("office:value"))) : said
        for (let k = Math.min(times(c, "table:number-columns-repeated"), text ? 1000 : 200); k > 0; k--) cells.push(text)
      }
      // the empty rest of a sheet is one row repeated a million times
      for (let k = Math.min(times(r, "table:number-rows-repeated"), cells.some(Boolean) ? 1000 : 1); k > 0; k--) rows.push(cells)
    }
    return sheet ? csvRows(rows) : rows.map((r) => r.join(" | ")).join("\n")
  }
  const blocks = (n: Element): string[] =>
    [...n.children].flatMap((c) => {
      switch (c.tagName) {
        case "text:h": return [`${"#".repeat(Math.min(6, times(c, "text:outline-level")))} ${words(c)}`]
        case "text:p": return [words(c)]
        case "text:list": return [all(c, "text:list-item").map((i) => [...i.children].filter((x) => x.tagName === "text:p" || x.tagName === "text:h").map(words).join(" ")).filter((x) => x.trim()).map((x) => `- ${x}`).join("\n")]
        case "table:table": return [table(c, false)]
        case "presentation:notes":
        case "text:sequence-decls":
        case "text:tracked-changes": return []
        default: return blocks(c)
      }
    })
  const body = all(doc, "office:body")[0]?.firstElementChild
  if (!body) return ""
  const join = (list: string[], gap: string) => list.filter((x) => x.trim()).join(gap)
  if (body.tagName === "office:spreadsheet") return join([...body.children].filter((t) => t.tagName === "table:table").map((t) => [t.getAttribute("table:name"), table(t, true)]).map(([name, text]) => (text ? `[Sheet ${name}]\n${text}` : "")), "\n\n")
  if (body.tagName === "office:presentation") return join(all(body, "draw:page").map((p) => join(blocks(p), "\n")).map((text, i) => (text ? `[Slide ${i + 1}]\n${text}` : "")), "\n\n")
  return join(blocks(body), "\n\n")
}

// ── Packed files ─────────────────────────────────────────────────────────────────

/** Folders of a project that other people wrote, and what programs keep for themselves. */
const JUNK = /(^|\/)(node_modules|\.git|\.next|\.venv|venv|__pycache__|__MACOSX|\.DS_Store|Thumbs\.db)(\/|$)/
const DULL = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|poetry\.lock|[^/]*\.min\.(js|css)|[^/]*\.map)$/i

interface Inside { name: string; size: number; open: () => Promise<Uint8Array> }

async function unzipped(b: Uint8Array, name: string) {
  const { unzip } = await import("fflate")
  const get = (want: (f: { name: string; originalSize: number }) => boolean) =>
    new Promise<Record<string, Uint8Array>>((ok, no) => unzip(b, { filter: want }, (e, d) => (e ? no(e) : ok(d)))).catch(() => {
      throw cantRead(name, "couldn't be opened. It may be damaged or have a password")
    })
  const list: { name: string; size: number }[] = []
  await get((f) => {
    if (!f.name.endsWith("/")) list.push({ name: f.name, size: f.originalSize })
    return false
  })
  // a small file can unpack into an enormous one
  let room = UNPACKED
  const read = async (want: (name: string) => boolean, some = false) => {
    const files = await get((f) => want(f.name) && (room -= f.originalSize) > 0)
    if (room <= 0 && !some) throw cantRead(name, "is too big once it is opened")
    return files
  }
  return { list, read }
}

/** A folder of files as text: what is in it, then what they say, until the message is full. */
async function folderText(name: string, files: Inside[], depth: number) {
  const mine = files.filter((f) => !JUNK.test(f.name))
  const left = files.length - mine.length
  const list = mine.slice(0, 400).map((f) => `${f.name} (${sizeOf(f.size)})`)
  if (mine.length > 400) list.push(`and ${mine.length - 400} more`)
  let text = `[${name} has ${mine.length} ${mine.length === 1 ? "file" : "files"}${left ? `, besides ${left} in folders like node_modules and .git` : ""}]\n${list.join("\n")}`
  const rank = (f: Inside) => (/(^|\/)readme[^/]*$/i.test(f.name) ? 0 : /(^|\/)package\.json$/i.test(f.name) ? 1 : DULL.test(f.name) ? 3 : 2)
  for (const f of mine.toSorted((a, b) => rank(a) - rank(b) || a.name.split("/").length - b.name.split("/").length || a.name.localeCompare(b.name))) {
    if (text.length > FILE_LIMITS.chars) break
    if (!f.size || rank(f) === 3 || f.size > 5 * 1024 * 1024) continue
    const said = await f.open().then((b) => wordsIn(b, f.name, depth + 1)).catch(() => null)
    if (said?.trim()) text += `\n\n[File ${f.name}]\n${said}`
  }
  return text
}

const xml = (files: Record<string, Uint8Array>) => new Map(Object.entries(files).map(([k, v]) => [k, new DOMParser().parseFromString(plainText(v) ?? "", "application/xml")]))

async function zipText(b: Uint8Array, name: string, depth: number): Promise<string | null> {
  const { list, read } = await unzipped(b, name)
  const has = (path: string) => list.some((f) => f.name === path)
  if (has("word/document.xml")) {
    const files = xml(await read((n) => n === "word/document.xml" || n === "word/footnotes.xml"))
    return wordText(files.get("word/document.xml")!, files.get("word/footnotes.xml"))
  }
  if (has("xl/workbook.xml")) return excelText(xml(await read((n) => /^xl\/(workbook|sharedStrings|styles)\.xml$|^xl\/_rels\/workbook\.xml\.rels$|^xl\/worksheets\/[^/]+\.xml$/.test(n))))
  if (has("xl/workbook.bin")) {
    const files = await read((n) => /^xl\/(workbook|sharedStrings|styles)\.bin$|^xl\/_rels\/workbook\.bin\.rels$|^xl\/worksheets\/[^/]+\.bin$/.test(n))
    const rels = xml({ rels: files["xl/_rels/workbook.bin.rels"] ?? new Uint8Array() }).get("rels")!
    return xlsbText(files, new Map(all(rels, "Relationship").map((r) => [r.getAttribute("Id") ?? "", `xl/${(r.getAttribute("Target") ?? "").replace(/^\/?xl\//, "")}`])))
  }
  if (has("ppt/presentation.xml")) return slidesText(xml(await read((n) => /^ppt\/(presentation\.xml|_rels\/presentation\.xml\.rels|slides\/slide\d+\.xml)$/.test(n))))
  if (has("content.xml") && has("mimetype")) return openText(xml(await read((n) => n === "content.xml")).get("content.xml")!)
  if (has("META-INF/container.xml")) {
    const pages = await read((n) => /\.(opf|x?html?|xml)$/i.test(n))
    const text = (n: string) => plainText(pages[n] ?? new Uint8Array()) ?? ""
    const book = /full-path="([^"]+)"/.exec(text("META-INF/container.xml"))?.[1] ?? ""
    const opf = text(book)
    const places = new Map([...opf.matchAll(/<(?:\w+:)?item\b[^>]*>/g)].map(([tag]) => [/\bid="([^"]+)"/.exec(tag)?.[1], /\bhref="([^"]+)"/.exec(tag)?.[1] ?? ""]))
    const order = [...opf.matchAll(/<(?:\w+:)?itemref\b[^>]*\bidref="([^"]+)"/g)].map((m) => book.replace(/[^/]*$/, "") + decodeURIComponent(places.get(m[1]) ?? ""))
    if (order.length) return order.map((p) => htmlText(text(p))).filter(Boolean).join("\n\n")
  }
  if (depth > 0) return null
  let opened: Promise<Record<string, Uint8Array>> | undefined
  const sizes = new Map(list.map((f) => [f.name, f.size]))
  const open = async (n: string) => (await (opened ??= read((x) => !JUNK.test(x) && !DULL.test(x) && (sizes.get(x) ?? 0) <= 5 * 1024 * 1024, true)))[n] ?? new Uint8Array()
  return folderText(name, list.map((f) => ({ ...f, open: () => open(f.name) })), depth)
}

// ── Any file ─────────────────────────────────────────────────────────────────────

const starts = (b: Uint8Array, s: string) => [...s].every((c, i) => b[i] === c.charCodeAt(0))

/** The words in a file, from what it is inside. Null when there is no reader for it. */
async function wordsIn(b: Uint8Array, name: string, depth = 0): Promise<string | null> {
  if (isOle(b)) {
    try {
      return oleText(b)?.text ?? null
    } catch (e) {
      if (e instanceof Locked) throw cantRead(name, "has a password. Save a copy without it")
      return null
    }
  }
  if (starts(b, "PK\u0003\u0004")) return zipText(b, name, depth)
  if (starts(b, "{\\rtf")) return rtfText(b)
  if (b[0] === 0x1f && b[1] === 0x8b && depth === 0) {
    const { Gunzip } = await import("fflate")
    const parts: Uint8Array[] = []
    let size = 0
    try {
      const g = new Gunzip((d) => (size += d.length) <= UNPACKED && parts.push(d))
      for (let i = 0; i < b.length && size <= UNPACKED; i += 65_536) g.push(b.subarray(i, i + 65_536), i + 65_536 >= b.length)
    } catch {
      throw cantRead(name, "couldn't be opened. It may be damaged")
    }
    const whole = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
    parts.reduce((n, p) => (whole.set(p, n), n + p.length), 0)
    return wordsIn(whole, name.replace(/\.(gz|tgz)$/i, (_, x) => (/tgz/i.test(x) ? ".tar" : "")), depth)
  }
  if (isTar(b)) return depth > 0 ? null : folderText(name, untar(b).map((f) => ({ name: f.name, size: f.data.length, open: async () => f.data })), depth)
  const text = plainText(b)
  if (text === null) return null
  if (/\.(eml|mht|mhtml)$/i.test(name)) return mailText(b)
  if (/\.ipynb$/i.test(name)) return notebookText(text) ?? text
  if (/\.x?html?$/i.test(name)) return pageText(text, FILE_LIMITS.chars)
  // a web page or an email saved under an Office name, as banks and old programs do
  if (/\.(docx?|xlsx?)$/i.test(name)) return /^\s*(<!doctype html|<html|<table)/i.test(text) ? htmlText(text) : /^MIME-Version:/im.test(text.slice(0, 500)) ? mailText(b) : text
  return text
}

/** The words of a file, for showing a workbook. */
export const fileWords = (b: Uint8Array, name: string) => wordsIn(b, name)

/** What the chat can use from a file, or an error in plain words. */
/** The most of a file that is kept as it is. */
const KEPT = 100 * 1024 * 1024
const isPicture = (f: File) => /^image\//.test(f.type) || CAMERA.test(f.name)

/**
 * What goes with a message. With `whole` the file itself goes too, for an assistant that can work on it: then a file
 * this browser can't read is still worth sending.
 */
export async function readFile(file: File, whole = false): Promise<ChatFile[]> {
  if (!whole || !store.attach || !file.size || file.size > KEPT) return wordsOf(file)
  if (isPicture(file) && (await readable(file))) return readPicture(file, true)
  const [read, original] = await Promise.all([
    wordsOf(file).catch((e: unknown) => {
      if (e instanceof ArtError && e.code === "file") return null
      throw e
    }),
    store.attach(file),
  ])
  if (!read) return [{ ...textFile(file.name, "[This browser couldn't read it. The file itself comes with the message.]"), original }]
  const at = read.findIndex((f) => f.kind === "text")
  if (at < 0) return [{ ...textFile(file.name, `[Its ${read.length === 1 ? "page comes as a picture" : `first ${read.length} pages come as pictures`}.]`), original }, ...read]
  return read.map((f, i) => (i === at ? { ...f, original } : f))
}

/** Whether this browser can show the picture. */
async function readable(file: File) {
  const pic = await createImageBitmap(file).catch(() => null)
  pic?.close()
  // drawings have no pixels of their own, but show well
  return Boolean(pic) || /svg/.test(file.type)
}

async function wordsOf(file: File): Promise<ChatFile[]> {
  const { name, type } = file
  if (!file.size) throw cantRead(name, "is empty")
  const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer())
  // some systems call TypeScript a video, so what looks like text is text
  if ((/^(video|audio)\//.test(type) || MEDIA.test(name)) && plainText(head) === null) return (await import("@/lib/attach-media")).readMedia(file)
  if (file.size > FILE_LIMITS.bytes) throw cantRead(name, "is bigger than 40 MB")
  if (isPicture(file)) return readPicture(file)
  if (starts(head, "%PDF")) return readPdf(file)

  const b = new Uint8Array(await file.arrayBuffer())
  // Pages, Numbers and Keynote write their own format, and keep a picture of the first page for others
  if (/\.(pages|numbers|key)$/i.test(name) && starts(b, "PK")) {
    const { read } = await unzipped(b, name)
    const look = (await read((n) => n === "preview.jpg"))["preview.jpg"]
    if (!look) throw cantRead(name, "is an Apple document. Save it as PDF")
    return readPicture(new File([look as BlobPart], `${name}, first page.jpg`, { type: "image/jpeg" }))
  }
  const text = await wordsIn(b, name)
  if (text === null) return [textFile(name, anyText(b, type))]
  if (!text.trim()) throw cantRead(name, "has no text in it")
  return [textFile(name, text)]
}
