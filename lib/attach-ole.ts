/**
 * The words in Office files from before 2007 (.doc, .xls, .ppt) and Outlook messages (.msg). They are all one kind of
 * container, a small file system of streams, and each program has its own records inside. Made from Microsoft's published
 * formats: MS-CFB, MS-DOC, MS-XLS, MS-PPT, MS-OXMSG.
 */

/** The file needs a password. */
export class Locked extends Error {}

const CP1252 = new TextDecoder("windows-1252")
const UTF16 = new TextDecoder("utf-16le")
const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength)

export const isOle = (b: Uint8Array) => b.length > 512 && view(b).getUint32(0) === 0xd0cf11e0 && view(b).getUint32(4) === 0xa1b11ae1

const joined = (parts: Uint8Array[], size: number) => {
  const out = new Uint8Array(size)
  let at = 0
  for (const p of parts) {
    if (at >= size) break
    out.set(p.subarray(0, size - at), at)
    at += p.length
  }
  return out
}

/** The streams in the container, by name. Broken files give what can be reached. */
export function streams(b: Uint8Array) {
  const v = view(b)
  const size = 1 << v.getUint16(30, true)
  const small = 1 << v.getUint16(32, true)
  const cutoff = v.getUint32(56, true)
  if (size !== 512 && size !== 4096) throw new Error("not a compound file")
  const sector = (n: number) => b.subarray((n + 1) * size, (n + 2) * size)
  const real = (n: number) => n < 0xfffffffa && (n + 1) * size < b.length
  const numbers = (s: Uint8Array) => Array.from({ length: s.length >> 2 }, (_, i) => view(s).getUint32(i * 4, true))

  // the list of sectors that hold the table of chains: 109 in the header, the rest in their own chain
  const lists = Array.from({ length: 109 }, (_, i) => v.getUint32(76 + i * 4, true))
  for (let n = v.getUint32(68, true), i = 0; real(n) && i < 10_000; i++) {
    const s = numbers(sector(n))
    n = s.pop() ?? 0xffffffff
    lists.push(...s)
  }
  const next = lists.filter(real).flatMap((n) => numbers(sector(n)))
  const chain = (start: number, table: number[], max: number) => {
    const out: number[] = []
    for (let n = start; n < table.length && out.length < max; n = table[n]) out.push(n)
    return out
  }
  const most = Math.ceil(b.length / size)
  const read = (start: number, bytes: number) => {
    const parts = chain(start, next, Math.min(most, Math.ceil(bytes / size))).filter(real).map(sector)
    return joined(parts, Math.min(bytes, parts.length * size))
  }

  const dir = read(v.getUint32(48, true), b.length)
  const entries = Array.from({ length: dir.length >> 7 }, (_, i) => {
    const e = dir.subarray(i * 128, i * 128 + 128)
    const d = view(e)
    return { name: UTF16.decode(e.subarray(0, Math.max(0, Math.min(64, d.getUint16(64, true)) - 2))), type: e[66], left: d.getUint32(68, true), right: d.getUint32(72, true), child: d.getUint32(76, true), start: d.getUint32(116, true), size: d.getUint32(120, true) }
  })
  const root = entries.find((e) => e.type === 5)
  const mini = root ? read(root.start, root.size) : new Uint8Array()
  const miniNext = numbers(read(v.getUint32(60, true), b.length))
  const out = new Map<string, () => Uint8Array>()
  // only what is at the top: a sheet placed in a document has streams of its own, further in
  const top: typeof entries = []
  const seen = new Set<number>()
  const wait = root ? [root.child] : []
  while (wait.length) {
    const n = wait.pop()!
    if (n >= entries.length || seen.has(n)) continue
    seen.add(n)
    top.push(entries[n])
    wait.push(entries[n].left, entries[n].right)
  }
  for (const e of top.length ? top : entries) {
    if (e.type !== 2 || out.has(e.name)) continue
    out.set(e.name, () =>
      e.size >= cutoff
        ? read(e.start, e.size)
        : joined(chain(e.start, miniNext, Math.ceil(e.size / small)).map((n) => mini.subarray(n * small, (n + 1) * small)), e.size),
    )
  }
  return out
}

/** The text of whichever program made it, or null when it is none of these. */
export function oleText(b: Uint8Array): { kind: "word" | "sheet" | "slides" | "mail"; text: string } | null {
  const all = streams(b)
  const get = (name: string) => all.get(name)?.()
  if (all.has("EncryptedPackage")) throw new Locked()
  const word = get("WordDocument")
  if (word) return { kind: "word", text: docText(word, get("1Table"), get("0Table")) }
  const book = get("Workbook") ?? get("Book")
  if (book) return { kind: "sheet", text: xlsText(book) }
  const deck = get("PowerPoint Document")
  if (deck) return { kind: "slides", text: pptText(deck, get("Current User")) }
  if (all.has("__properties_version1.0")) return { kind: "mail", text: msgText(get) }
  return null
}

function docText(doc: Uint8Array, one?: Uint8Array, zero?: Uint8Array) {
  const v = view(doc)
  if (v.getUint16(0, true) !== 0xa5ec) throw new Error("not a Word document")
  const flags = v.getUint16(10, true)
  if (flags & 0x100) throw new Locked()
  // the main text, then footnotes, which follow it
  const body = v.getUint32(0x4c, true)
  const notes = v.getUint32(0x50, true)
  const table = flags & 0x200 ? one : zero
  let text = ""
  // before Word 97, and simple files: the text in one run
  const plain = () => CP1252.decode(doc.subarray(v.getUint32(0x18, true), v.getUint32(0x1c, true)))
  if (v.getUint16(2, true) < 0xc1 || !table) text = plain()
  else {
    const clx = table.subarray(v.getUint32(0x1a2, true), v.getUint32(0x1a2, true) + v.getUint32(0x1a6, true))
    const c = view(clx)
    let at = 0
    while (clx[at] === 1) at += 3 + c.getUint16(at + 1, true)
    if (clx[at] !== 2) text = plain()
    else {
      const n = (c.getUint32(at + 1, true) - 4) / 12
      const cp = (i: number) => c.getUint32(at + 5 + i * 4, true)
      for (let i = 0; i < n && cp(i) < body + notes; i++) {
        const length = Math.min(cp(i + 1), body + notes) - cp(i)
        const fc = c.getUint32(at + 5 + (n + 1) * 4 + i * 8 + 2, true)
        const from = fc & 0x3fffffff
        text += fc & 0x40000000 ? CP1252.decode(doc.subarray(from / 2, from / 2 + length)) : UTF16.decode(doc.subarray(from, from + length * 2))
      }
    }
  }
  // fields keep what they show and lose their instructions, which can hold more fields
  let shown = ""
  const inside: boolean[] = []
  for (const ch of text) {
    if (ch === "\x13") inside.push(true)
    else if (ch === "\x14") inside[inside.length - 1] &&= false
    else if (ch === "\x15") inside.pop()
    else if (!inside.includes(true)) shown += ch
  }
  return shown
    .replace(/\x07\x07/g, "\n").replace(/\x07/g, " | ").replace(/ \| \n/g, "\n")
    .replace(/[\r\x0c]/g, "\n\n").replace(/\x0b/g, "\n").replace(/\x1e/g, "-").replace(/\x1f/g, "").replace(/[\x00-\x08\x0e-\x1f]/g, "")
    .replace(/\n{3,}/g, "\n\n").trim()
}

/** Excel's day 1 is 1 January 1900, and it counts a 29 February that year didn't have. Files from a Mac can start in 1904. */
export const excelDay = (n: number, from1904 = false) => {
  const days = from1904 ? n + 1462 : n
  if (!Number.isFinite(days) || days < 0 || days > 2958466) return String(n)
  const d = new Date(Math.round((days - 25569) * 86_400) * 1000).toISOString()
  return days % 1 === 0 ? d.slice(0, 10) : days < 1 ? d.slice(11, 16) : `${d.slice(0, 10)} ${d.slice(11, 16)}`
}
/** A number format, by its number or its own pattern, that shows a date or a time. */
export const isDateFormat = (id: number, code = "") => (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || /[ymdh]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, "").replace(/general/i, ""))
export const csvCell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)
/** A number as Excel shows it: 15 digits, so 0.07 isn't 0.07000000000000001. */
export const plainNumber = (n: number) => String(Number(n.toPrecision(15)))
/** Excel's short form of a number. */
const packed = (rk: number) => {
  let n = rk >> 2
  if (!(rk & 2)) {
    const f = new DataView(new ArrayBuffer(8))
    f.setInt32(4, rk & ~3, true)
    n = f.getFloat64(0, true)
  }
  return rk & 1 ? n / 100 : n
}
/** Rows of cells as CSV, without the empty ones at the ends. */
export const csvRows = (rows: string[][]) =>
  Array.from(rows, (r) => Array.from(r ?? [], (c) => csvCell(c ?? "")).join(",").replace(/,+$/, "")).join("\n").replace(/^\n+|\n+$/g, "").replace(/\n{3,}/g, "\n\n")

const ERRORS: Record<number, string> = { 0: "#NULL!", 7: "#DIV/0!", 15: "#VALUE!", 23: "#REF!", 29: "#NAME?", 36: "#NUM!", 42: "#N/A" }

function xlsText(b: Uint8Array) {
  const v = view(b)
  const records: { type: number; at: number; data: Uint8Array }[] = []
  for (let at = 0; at + 4 <= b.length; ) {
    const size = v.getUint16(at + 2, true)
    records.push({ type: v.getUint16(at, true), at, data: b.subarray(at + 4, at + 4 + size) })
    at += 4 + size
  }
  if (records[0]?.type !== 0x809) throw new Error("not a workbook")
  if (records.some((r) => r.type === 0x2f)) throw new Locked()
  // from Excel 97 on, strings say whether each letter is one byte or two
  const wide = view(records[0].data).getUint16(0, true) >= 0x600
  const string = (d: Uint8Array, at: number, lengthBytes: 1 | 2) => {
    const n = lengthBytes === 1 ? d[at] : view(d).getUint16(at, true)
    at += lengthBytes
    if (!wide) return CP1252.decode(d.subarray(at, at + n))
    const two = d[at] & 1
    return two ? UTF16.decode(d.subarray(at + 1, at + 1 + n * 2)) : CP1252.decode(d.subarray(at + 1, at + 1 + n))
  }

  const strings: string[] = []
  const formats = new Map<number, string>()
  const looks: number[] = []
  const sheets: { name: string; at: number }[] = []
  let from1904 = false
  records.forEach(({ type, data: d }, i) => {
    const w = view(d)
    if (type === 0x85) sheets.push({ at: w.getUint32(0, true), name: string(d, 6, 1) })
    else if (type === 0x22) from1904 = w.getUint16(0, true) === 1
    else if (type === 0x41e) formats.set(w.getUint16(0, true), string(d, 2, wide ? 2 : 1))
    else if (type === 0xe0) looks.push(w.getUint16(2, true))
    else if (type === 0xfc) {
      const parts = [d]
      for (let j = i + 1; records[j]?.type === 0x3c; j++) parts.push(records[j].data)
      strings.push(...sharedStrings(parts))
    }
  })
  const cell = (n: number, look: number) => {
    const id = looks[look] ?? 0
    return isDateFormat(id, formats.get(id)) ? excelDay(n, from1904) : plainNumber(n)
  }

  return sheets
    .map(({ name, at }) => {
      const first = records.findIndex((r) => r.at === at)
      // charts and macros have no cells
      if (first < 0 || view(records[first].data).getUint16(2, true) !== 0x10) return ""
      const rows: string[][] = []
      const put = (r: number, c: number, text: string) => ((rows[r] ??= [])[c] = text)
      let waiting: [number, number] | null = null
      // charts drawn on a sheet are inside it, with their own start and end
      for (let i = first + 1, depth = 0; i < records.length; i++) {
        const { type, data: d } = records[i]
        if (type === 0x809) depth++
        if (type === 0x0a && depth-- === 0) break
        if (depth > 0 || d.length < 6) continue
        const w = view(d)
        const [r, c, look] = [w.getUint16(0, true), w.getUint16(2, true), w.getUint16(4, true)]
        if (type === 0xfd) put(r, c, strings[w.getUint32(6, true)] ?? "")
        else if (type === 0x203) put(r, c, cell(w.getFloat64(6, true), look))
        else if (type === 0x27e) put(r, c, cell(packed(w.getInt32(6, true)), look))
        else if (type === 0xbd) for (let k = 0; 4 + k * 6 + 6 <= d.length - 2; k++) put(r, c + k, cell(packed(w.getInt32(6 + k * 6, true)), w.getUint16(4 + k * 6, true)))
        else if (type === 0x204 || type === 0xd6) put(r, c, string(d, 6, 2))
        else if (type === 0x205) put(r, c, d[7] ? (ERRORS[d[6]] ?? "#ERROR") : d[6] ? "TRUE" : "FALSE")
        else if (type === 0x06) {
          if (w.getUint16(12, true) !== 0xffff) put(r, c, cell(w.getFloat64(6, true), look))
          else if (d[6] === 1) put(r, c, d[8] ? "TRUE" : "FALSE")
          else if (d[6] === 2) put(r, c, ERRORS[d[8]] ?? "#ERROR")
          else if (d[6] === 0) waiting = [r, c]
        } else if (type === 0x207 && waiting) {
          put(...waiting, string(d, 0, 2))
          waiting = null
        }
      }
      return rows.length ? `[Sheet ${name}]\n${csvRows(rows)}` : ""
    })
    .filter(Boolean)
    .join("\n\n")
}

/** A binary workbook of today's Excel (.xlsb): the parts of an .xlsx, written as records. */
export function xlsbText(files: Record<string, Uint8Array>, targets: Map<string, string>) {
  const records = (b: Uint8Array = new Uint8Array()) => {
    const out: { type: number; data: Uint8Array }[] = []
    let at = 0
    const number = (most: number) => {
      let n = 0
      for (let i = 0; i < most; i++) {
        const x = b[at++] ?? 0
        n += (x & 127) << (7 * i)
        if (!(x & 128)) break
      }
      return n
    }
    while (at < b.length) {
      const type = number(2)
      const size = number(4)
      out.push({ type, data: b.subarray(at, at + size) })
      at += size
    }
    return out
  }
  const string = (d: Uint8Array, at: number) => {
    const n = d.length >= at + 4 ? view(d).getUint32(at, true) : 0
    const end = n === 0xffffffff ? at + 4 : at + 4 + n * 2
    return { text: UTF16.decode(d.subarray(at + 4, end)), end }
  }
  const strings = records(files["xl/sharedStrings.bin"]).filter((r) => r.type === 19).map((r) => string(r.data, 1).text)
  const formats = new Map<number, string>()
  const looks: number[] = []
  let cells = false
  for (const { type, data: d } of records(files["xl/styles.bin"])) {
    if (type === 44) formats.set(view(d).getUint16(0, true), string(d, 2).text)
    else if (type === 617) cells = true
    else if (type === 618) cells = false
    else if (type === 47 && cells) looks.push(view(d).getUint16(2, true))
  }
  const book = records(files["xl/workbook.bin"])
  const from1904 = book.some((r) => r.type === 153 && r.data[0] & 1)
  return book
    .filter((r) => r.type === 156)
    .map(({ data }) => {
      const id = string(data, 8)
      const rows: string[][] = []
      let row = 0
      for (const { type, data: d } of records(files[targets.get(id.text) ?? ""])) {
        if (type === 0) row = view(d).getUint32(0, true)
        if (type < 2 || type > 11 || d.length < 9) continue
        const w = view(d)
        const number = (n: number) => {
          const look = looks[w.getUint32(4, true) & 0xffffff] ?? 0
          return isDateFormat(look, formats.get(look)) ? excelDay(n, from1904) : plainNumber(n)
        }
        ;(rows[row] ??= [])[w.getUint32(0, true)] =
          type === 2 ? number(packed(w.getInt32(8, true)))
          : type === 5 || type === 9 ? number(w.getFloat64(8, true))
          : type === 7 ? (strings[w.getUint32(8, true)] ?? "")
          : type === 6 || type === 8 ? string(d, 8).text
          : type === 4 || type === 10 ? (d[8] ? "TRUE" : "FALSE")
          : (ERRORS[d[8]] ?? "#ERROR")
      }
      return rows.length ? `[Sheet ${string(data, id.end).text}]\n${csvRows(rows)}` : ""
    })
    .filter(Boolean)
    .join("\n\n")
}

/** The workbook's list of strings. It runs over several records, and a string cut by one starts again with its own width. */
function sharedStrings(parts: Uint8Array[]) {
  let p = 0
  let at = 0
  const byte = () => {
    while (p < parts.length && at >= parts[p].length) {
      p++
      at = 0
    }
    return p < parts.length ? parts[p][at++] : 0
  }
  const number = (n: number) => Array.from({ length: n }, byte).reduce((sum, x, i) => sum + x * 256 ** i, 0)
  number(4)
  const count = number(4)
  const out: string[] = []
  while (out.length < count && p < parts.length) {
    const letters = number(2)
    const flags = byte()
    const runs = flags & 8 ? number(2) : 0
    const extra = flags & 4 ? number(4) : 0
    let two = flags & 1
    let text = ""
    for (let left = letters; left > 0 && p < parts.length; ) {
      if (at >= parts[p].length) {
        p++
        at = 0
        if (p >= parts.length) break
        two = parts[p][at++] & 1
      }
      const n = Math.min(left, (parts[p].length - at) >> two)
      if (n <= 0) break
      text += (two ? UTF16 : CP1252).decode(parts[p].subarray(at, at + (n << two)))
      at += n << two
      left -= n
    }
    out.push(text)
    for (let skip = runs * 4 + extra; skip > 0 && p < parts.length; skip--) byte()
  }
  return out
}

interface Piece { type: number; instance: number; at: number; data: Uint8Array; inside: boolean }

function pptText(b: Uint8Array, user?: Uint8Array) {
  const v = view(b)
  const pieces = (from: number, to: number): Piece[] => {
    const out: Piece[] = []
    for (let at = from; at + 8 <= to; ) {
      const head = v.getUint16(at, true)
      const end = Math.min(to, at + 8 + v.getUint32(at + 4, true))
      out.push({ type: v.getUint16(at + 2, true), instance: head >> 4, at, data: b.subarray(at + 8, end), inside: (head & 15) === 15 })
      at = end
    }
    return out
  }
  const at = (p: Piece) => pieces(p.at + 8, p.at + 8 + p.data.length)
  const one = (n: number) => pieces(n, b.length)[0]
  const said = (p: Piece) => (p.type === 4000 ? UTF16.decode(p.data) : p.type === 4008 ? CP1252.decode(p.data) : null)
  const clean = (s: string) => s.replace(/[\r\x0b]/g, "\n").replace(/[\x00-\x08\x0e-\x1f]/g, "").trim()
  const walk = (p: Piece, see: (p: Piece) => void): void => {
    see(p)
    if (p.inside) for (const x of at(p)) walk(x, see)
  }

  // where each part is now: a file saved many times keeps its old parts too
  const places = new Map<number, number>()
  let main = 0
  if (user && user.length >= 20) {
    if (view(user).getUint32(12, true) === 0xf3d1c4df) throw new Locked()
    for (let edit = view(user).getUint32(16, true), i = 0; edit && edit + 28 <= b.length && i < 1000; i++) {
      const e = one(edit)
      if (e?.type !== 0xff5) break
      const d = view(e.data)
      main ||= d.getUint32(16, true)
      const list = one(d.getUint32(12, true))
      if (list?.type === 0x1772)
        for (let x = 0, l = view(list.data); x + 4 <= list.data.length; ) {
          const head = l.getUint32(x, true)
          x += 4
          for (let k = 0; k < head >>> 20 && x + 4 <= list.data.length; k++, x += 4) if (!places.has((head & 0xfffff) + k)) places.set((head & 0xfffff) + k, l.getUint32(x, true))
        }
      edit = d.getUint32(8, true)
    }
  }
  const book = places.has(main) ? one(places.get(main)!) : undefined
  const lists = book ? at(book).filter((p) => p.type === 0xff0 && p.instance === 0) : []
  const slides: { ref: number; outline: string[] }[] = []
  for (const list of lists)
    for (const p of at(list)) {
      if (p.type === 1011) slides.push({ ref: view(p.data).getUint32(0, true), outline: [] })
      else if (said(p) !== null) slides.at(-1)?.outline.push(said(p)!)
    }
  const texts = slides.map(({ ref, outline }) => {
    const found: string[] = []
    const slide = places.has(ref) ? one(places.get(ref)!) : undefined
    if (slide?.type === 1006) walk(slide, (p) => {
      const text = p.type === 3998 ? outline[view(p.data).getUint32(0, true)] : said(p)
      if (text) found.push(text)
    })
    return [...new Set([...found, ...outline])]
  })
  if (!texts.length)
    // no usable list: every slide in the order it is stored
    for (const p of pieces(0, b.length)) {
      if (p.type !== 1006) continue
      const found: string[] = []
      walk(p, (x) => said(x) && found.push(said(x)!))
      texts.push(found)
    }
  return texts.map((t, i) => ({ i, text: t.map(clean).filter((x) => x && x !== "*").join("\n") })).filter((s) => s.text).map((s) => `[Slide ${s.i + 1}]\n${s.text}`).join("\n\n")
}

function msgText(get: (name: string) => Uint8Array | undefined) {
  const field = (id: string) => {
    const wide = get(`__substg1.0_${id}001F`)
    const narrow = wide ? undefined : get(`__substg1.0_${id}001E`)
    return (wide ? UTF16.decode(wide) : narrow ? CP1252.decode(narrow) : "").replace(/\0/g, "").trim()
  }
  const head = [["From", field("0C1A")], ["To", field("0E04")], ["Cc", field("0E03")], ["Subject", field("0037")]].filter(([, x]) => x).map(([k, x]) => `${k}: ${x}`)
  return `${head.join("\n")}\n\n${field("1000").replace(/\r\n?/g, "\n")}`.trim()
}
