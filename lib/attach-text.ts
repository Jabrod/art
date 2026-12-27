/** Files that are text, or nearly: rich text, web pages, email, notebooks. And what can be said about any other file. */

const decoder = (label: string) => {
  try {
    return new TextDecoder(label)
  } catch {
    return new TextDecoder("windows-1252")
  }
}
const tidy = (s: string) => s.replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim()

/** Bytes as text, or null when they aren't text. */
export function plainText(b: Uint8Array): string | null {
  const utf16 = b[0] === 0xff && b[1] === 0xfe ? "utf-16le" : b[0] === 0xfe && b[1] === 0xff ? "utf-16be" : null
  if (utf16) return new TextDecoder(utf16).decode(b)
  const start = b.subarray(0, 65_536)
  if (start.includes(0)) return null
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(b)
  } catch {
    // old exports from Windows programs; anything with many control codes isn't text at all
    const odd = start.reduce((n, x) => n + Number(x < 9 || (x > 13 && x < 32)), 0)
    return odd > start.length / 200 ? null : new TextDecoder("windows-1252").decode(b)
  }
}

/** Groups in rich text that aren't the document's words. */
const HIDDEN = new Set("fonttbl colortbl stylesheet info pict object themedata colorschememapping datastore latentstyles listtable listoverridetable rsidtbl generator xmlnstbl header headerl headerr headerf footer footerl footerr footerf fldinst objdata mmathPr filetbl revtbl pgdsctbl".split(" "))
const WORDS: Record<string, string> = { par: "\n", sect: "\n\n", page: "\n\n", line: "\n", row: "\n", tab: "\t", cell: " | ", nestcell: " | ", nestrow: "\n", emdash: "\u2014", endash: "\u2013", bullet: "\u2022", lquote: "\u2018", rquote: "\u2019", ldblquote: "\u201c", rdblquote: "\u201d" }
const CHARSETS: Record<string, string> = { "128": "shift_jis", "129": "euc-kr", "134": "gbk", "136": "big5", "161": "windows-1253", "162": "windows-1254", "163": "windows-1258", "177": "windows-1255", "178": "windows-1256", "186": "windows-1257", "204": "windows-1251", "222": "windows-874", "238": "windows-1250" }

export function rtfText(b: Uint8Array) {
  const s = new TextDecoder("windows-1252").decode(b)
  let page = "windows-1252"
  let out = ""
  let bytes: number[] = []
  const fonts = new Map<string, string>()
  let state = { hide: false, skip: 1, font: "", table: false }
  const stack: (typeof state)[] = []
  let waiting = 0
  const flush = () => {
    if (bytes.length) out += decoder(fonts.get(state.font) ?? page).decode(new Uint8Array(bytes))
    bytes = []
  }
  const token = /\\([a-z]+)(-?\d+)? ?|\\'([0-9a-f]{2})|\\([^a-z])|([{}])|[\r\n]+|([^\\{}\r\n]+)/gi
  for (let m = token.exec(s); m; m = token.exec(s)) {
    const [, word, value, hex, sign, brace, text] = m
    if (hex) {
      if (waiting > 0) waiting--
      else if (!state.hide) bytes.push(parseInt(hex, 16))
      continue
    }
    flush()
    if (brace === "{") {
      stack.push({ ...state })
      waiting = 0
    } else if (brace === "}") {
      state = stack.pop() ?? state
      waiting = 0
    } else if (text) {
      const shown = text.slice(waiting)
      waiting = Math.max(0, waiting - text.length)
      if (!state.hide) out += shown
    } else if (sign) {
      if (sign === "*") state.hide = true
      else if (!state.hide) out += sign === "~" ? " " : sign === "_" ? "-" : sign === "-" ? "" : sign === "\n" || sign === "\r" ? "\n" : /[\\{}]/.test(sign) ? sign : ""
    } else if (word) {
      if (word === "bin") token.lastIndex += Number(value ?? 0)
      else if (word === "ansicpg") page = value === "65001" ? "utf-8" : value === "932" ? "shift_jis" : value === "936" ? "gbk" : value === "949" ? "euc-kr" : value === "950" ? "big5" : `windows-${value}`
      else if (word === "fonttbl") state = { ...state, hide: true, table: true }
      else if (word === "f") state.font = value ?? ""
      else if (word === "fcharset" && state.table && CHARSETS[value ?? ""]) fonts.set(state.font, CHARSETS[value ?? ""])
      else if (word === "uc") state.skip = Number(value ?? 1)
      else if (word === "u") {
        if (!state.hide) out += String.fromCharCode((Number(value) + 65536) % 65536)
        waiting = state.skip
      } else if (HIDDEN.has(word)) state.hide = true
      else if (!state.hide && WORDS[word]) out += WORDS[word]
    }
  }
  flush()
  return tidy(out.replace(/ \| \n/g, "\n").replace(/^[\u00b7\u2022]\t/gm, "- "))
}

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "\u2013", mdash: "\u2014", lsquo: "\u2018", rsquo: "\u2019", ldquo: "\u201c", rdquo: "\u201d", hellip: "\u2026", copy: "\u00a9", reg: "\u00ae", trade: "\u2122", euro: "\u20ac", pound: "\u00a3", bull: "\u2022", middot: "\u00b7", eacute: "\u00e9", egrave: "\u00e8", agrave: "\u00e0", ccedil: "\u00e7", uuml: "\u00fc", ouml: "\u00f6", auml: "\u00e4", szlig: "\u00df", ntilde: "\u00f1", zwnj: "", shy: "" }
const letter = (n: number) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "")

/** What a page says, without its code. */
export function htmlText(html: string) {
  return tidy(
    html
      .replace(/<!--[\s\S]*?-->|<(script|style|head|template|svg|noscript)\b[\s\S]*?<\/\1\s*>/gi, "")
      .replace(/\s+/g, " ")
      .replace(/<h([1-6])\b[^>]*>/gi, (_, n) => `\n\n${"#".repeat(Number(n))} `)
      .replace(/<li\b[^>]*>/gi, "\n- ")
      .replace(/<\/t[dh]>\s*(?=<t[dh])/gi, " | ")
      .replace(/<(br|hr|\/tr|\/li|\/dt|\/dd)\b[^>]*>/gi, "\n")
      .replace(/<\/?(p|div|h[1-6]|section|article|header|footer|table|ul|ol|blockquote|pre|figure|main|nav|aside|title)\b[^>]*>/gi, "\n\n")
      .replace(/<[^>]*>/g, "")
      .replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (all, d, x, n) => (d ? letter(Number(d)) : x ? letter(parseInt(x, 16)) : (NAMED[n] ?? all)))
      .replace(/\n +/g, "\n"),
  )
}

/** A page's code when it fits, for people who build pages; what it says when the code is too long. Pictures inside it are left out. */
export function pageText(html: string, room: number) {
  const code = html.replace(/(data:[\w/+.-]+;base64,)[A-Za-z0-9+/=]{200,}/g, "$1...")
  return code.length <= room ? code : htmlText(html)
}

const base64 = (s: string) => {
  try {
    return Uint8Array.from(atob(s.replace(/[^A-Za-z0-9+/]/g, "")), (c) => c.charCodeAt(0))
  } catch {
    return new Uint8Array()
  }
}
const quoted = (s: string) => {
  const out: number[] = []
  for (const m of s.replace(/=[ \t]*\r?\n/g, "").matchAll(/=([0-9a-f]{2})|([\s\S])/gi)) out.push(m[1] ? parseInt(m[1], 16) : m[2].charCodeAt(0) & 255)
  return new Uint8Array(out)
}

export function mailText(b: Uint8Array) {
  // one letter for each byte, until a part says what they mean
  let raw = ""
  for (let i = 0; i < b.length; i += 32_768) raw += String.fromCharCode(...b.subarray(i, i + 32_768))
  const files: string[] = []

  const part = (s: string) => {
    const gap = /\r?\n\r?\n/.exec(s)
    const head = (gap ? s.slice(0, gap.index) : s).replace(/\r?\n[ \t]+/g, " ")
    const field = (name: string) => new RegExp(`^${name}:[ \\t]*(.*)$`, "im").exec(head)?.[1].trim() ?? ""
    return { field, body: gap ? s.slice(gap.index + gap[0].length) : "" }
  }
  const words = (s: string) =>
    /=\?/.test(s)
      ? s.replace(/\?=\s+=\?/g, "?==?").replace(/=\?([^?*]+)[^?]*\?([bq])\?([^?]*)\?=/gi, (_, set, how, x) => decoder(set).decode(/b/i.test(how) ? base64(x) : quoted(x.replace(/_/g, " "))))
      : decoder("utf-8").decode(Uint8Array.from(s, (c) => c.charCodeAt(0)))
  const option = (s: string, name: string) => new RegExp(`${name}\\*?=(?:"([^"]*)"|([^;\\s]+))`, "i").exec(s)?.slice(1).find(Boolean) ?? ""

  const read = (s: string, depth: number): { text: string; html: boolean } => {
    const { field, body } = part(s)
    const type = field("Content-Type") || "text/plain"
    const place = field("Content-Disposition")
    const name = option(place, "filename") || option(type, "name")
    if (/^multipart\//i.test(type) && depth < 10) {
      const edge = option(type, "boundary")
      const inside = body.split(new RegExp(`(?:^|\\r?\\n)--${edge.replace(/[^\w\s]/g, "\\$&")}(?:--)?[ \\t]*(?=\\r?\\n|$)`)).slice(1).map((x) => read(x.replace(/^\r?\n/, ""), depth + 1)).filter((x) => x.text)
      // the same words twice, plain and styled
      if (/alternative/i.test(type)) return inside.find((x) => !x.html) ?? inside[0] ?? { text: "", html: false }
      return { text: inside.map((x) => x.text).join("\n\n"), html: false }
    }
    if (/^attachment/i.test(place) || !/^text\/(plain|html)/i.test(type)) {
      if (name) files.push(words(name))
      return { text: "", html: false }
    }
    const how = field("Content-Transfer-Encoding").toLowerCase()
    const bytes = how === "base64" ? base64(body) : how === "quoted-printable" ? quoted(body) : Uint8Array.from(body, (c) => c.charCodeAt(0))
    const text = decoder(option(type, "charset") || "utf-8").decode(bytes)
    return /^text\/html/i.test(type) ? { text: htmlText(text), html: true } : { text: tidy(text), html: false }
  }

  const { field } = part(raw)
  const head = ["From", "To", "Cc", "Date", "Subject"].flatMap((k) => (field(k) ? [`${k}: ${words(field(k))}`] : []))
  const { text } = read(raw, 0)
  return tidy([head.join("\n"), text, files.length ? `Files with it: ${files.join(", ")}` : ""].filter(Boolean).join("\n\n"))
}

/** A notebook's cells and what they printed. Null when it isn't one. */
export function notebookText(json: string) {
  let book: { cells?: { cell_type?: string; source?: unknown; outputs?: { text?: unknown; data?: Record<string, unknown>; ename?: string; evalue?: string }[] }[]; metadata?: { kernelspec?: { language?: string } } }
  try {
    book = JSON.parse(json)
  } catch {
    return null
  }
  if (!Array.isArray(book?.cells)) return null
  const all = (x: unknown) => (Array.isArray(x) ? x.join("") : typeof x === "string" ? x : "")
  return book.cells
    .map((c) => {
      const source = all(c.source)
      if (c.cell_type !== "code") return source
      const out = (c.outputs ?? []).map((o) => all(o.text) || all(o.data?.["text/plain"]) || (o.ename ? `${o.ename}: ${o.evalue}` : "")).filter(Boolean).join("\n").trim()
      return `\`\`\`${book.metadata?.kernelspec?.language ?? "python"}\n${source}\n\`\`\`${out ? `\n\nOutput:\n\n\`\`\`\n${out.slice(0, 5000)}\n\`\`\`` : ""}`
    })
    .filter((x) => x.trim())
    .join("\n\n")
}

export const sizeOf = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} bytes`)

/** For a file no reader knows: what it is, and the words found among its bytes. */
export function anyText(b: Uint8Array, type: string, most = 20_000) {
  const found: string[] = []
  let length = 0
  let run = ""
  const end = () => {
    const s = run.trim()
    // a word or more, not letters that happened to meet
    if (s.length >= 6 && /[A-Za-z][a-z]{3}|[A-Z]{4}/.test(s)) {
      found.push(s)
      length += s.length + 1
    }
    run = ""
  }
  const letters = (x: number) => (x >= 32 && x < 127) || x === 9
  for (let i = 0; i < b.length && length < most; ) {
    // the last letter of a word that ends in a zero, not the first of a wide one
    if (run.length < 3 && letters(b[i]) && b[i + 1] === 0 && letters(b[i + 2] ?? 0) && b[i + 3] === 0) {
      end()
      for (; i + 1 < b.length && letters(b[i]) && b[i + 1] === 0; i += 2) run += String.fromCharCode(b[i])
      end()
    } else {
      if (letters(b[i])) run += String.fromCharCode(b[i])
      else end()
      i++
    }
  }
  end()
  const words = [...new Set(found)].join("\n").slice(0, most)
  return `[This file is not text (${type || "unknown type"}, ${sizeOf(b.length)}), so it can't be read whole. ${words ? "These are the readable words found inside it:]\n" : "No readable words were found inside it.]"}${words}`
}

/** The files in a .tar. */
export function untar(b: Uint8Array) {
  const out: { name: string; data: Uint8Array }[] = []
  const text = (from: number, to: number) => new TextDecoder().decode(b.subarray(from, to)).replace(/\0[\s\S]*$/, "")
  for (let at = 0; at + 512 <= b.length && b[at]; ) {
    const size = parseInt(text(at + 124, at + 136).trim(), 8) || 0
    const kind = String.fromCharCode(b[at + 156])
    const folder = text(at + 257, at + 262) === "ustar" ? text(at + 345, at + 500) : ""
    if (kind === "0" || kind === "\0") out.push({ name: `${folder ? `${folder}/` : ""}${text(at, at + 100)}`, data: b.subarray(at + 512, at + 512 + size) })
    at += 512 + Math.ceil(size / 512) * 512
  }
  return out
}
export const isTar = (b: Uint8Array) => b.length > 512 && String.fromCharCode(...b.subarray(257, 262)) === "ustar"
