import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"
import { describe, expect, it } from "vitest"
import { clock, cuts, lines, wavOf } from "@/lib/attach-media"
import { excelDay, isDateFormat, isOle, Locked, oleText } from "@/lib/attach-ole"
import { anyText, htmlText, isTar, mailText, notebookText, pageText, plainText, rtfText, untar } from "@/lib/attach-text"

/** Saved by Word, Excel and PowerPoint themselves; the message by Windows' own compound files. */
const file = (name: string) => new Uint8Array(gunzipSync(readFileSync(`tests/fixtures/attach/${name}.gz`)))
const bytes = (s: string) => new TextEncoder().encode(s)
const latin = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0))

describe("Office files from before 2007", () => {
  it("reads a Word document with its table, list, link and footnote", () => {
    const { kind, text } = oleText(file("w.doc"))!
    expect(kind).toBe("word")
    expect(text.startsWith("Launch plan\n\nCafé €20 and नमस्ते in one line.\n\nParagraph 1 of")).toBe(true)
    expect(text.match(/^Paragraph \d+ of the long part\.$/gm)).toHaveLength(400)
    expect(text).toContain("Bread\n\nMilk\n\na link here\n\ncell1 | cell2 | cell3\ncell4 | cell5 | cell6\nAfter the table.")
    expect(text).toContain("A note at the foot.")
    expect(text).not.toMatch(/HYPERLINK|[\x00-\x08]/)
  })
  it("says when a document has a password", () => expect(() => oleText(file("locked.doc"))).toThrow(Locked))
  it("reads every sheet of a workbook: dates, formulas, long lists of strings", () => {
    const [sales, two] = oleText(file("x.xls"))!.text.split("\n\n")
    expect(sales).toBe('[Sheet Sales]\nItem,Price,When,Total,Ok,Bad\n"Café €20, big",12.5,2026-12-27,37.5,TRUE,#DIV/0!\nनमस्ते,0.07,2026-12-27 18:00,total,1234567890123,0.5')
    const rows = two.split("\n")
    expect(rows[0]).toBe("[Sheet Two नमस्ते]")
    expect(rows.slice(1)).toEqual(Array.from({ length: 600 }, (_, i) => `Row ${i + 1} ${i % 2 ? "plain" : "नमस्ते"} some longer words to fill records`))
  })
  it("reads slides in the order they are shown", () => {
    expect(oleText(file("p.ppt"))!.text).toBe("[Slide 1]\nleft\nright\n\n[Slide 2]\nDeck नमस्ते\nCafé €20\n\n[Slide 3]\nSecond\nPoint one\nPoint two\nLoose box")
  })
  it("reads an Outlook message, not what is attached to it", () => {
    const { kind, text } = oleText(file("m.msg"))!
    expect(kind).toBe("mail")
    expect(text.startsWith("From: Asha\nTo: Ben\nSubject: Lunch न\n\nSee you at noon.")).toBe(true)
    expect(text).not.toContain("WRONG")
  })
  it("doesn't hang or run away on a broken file", () => {
    for (const name of ["w.doc", "x.xls", "p.ppt", "m.msg"]) {
      const whole = file(name)
      for (const cut of [600, 2000, whole.length >> 1]) try { oleText(whole.slice(0, cut)) } catch {}
      const b = whole.slice()
      for (let i = 512; i < b.length; i += 97) b[i] = 255
      try { oleText(b) } catch {}
    }
    expect(isOle(bytes("no"))).toBe(false)
  }, 10_000)
  it("counts days as Excel does", () => {
    expect([excelDay(46383), excelDay(46383.75), excelDay(0.5), excelDay(44921, true)]).toEqual(["2026-12-27", "2026-12-27 18:00", "12:00", "2026-12-27"])
    expect([isDateFormat(14), isDateFormat(0), isDateFormat(170, "dd/mm/yyyy"), isDateFormat(171, '0.0 "days"'), isDateFormat(172, "[Red]0")]).toEqual([true, false, true, false, false])
  })
})

describe("files that are nearly text", () => {
  it("reads rich text from Word", () => {
    const text = rtfText(file("w.rtf"))
    expect(text.startsWith("Launch plan\nCafé €20 and नमस्ते in one line.\nParagraph 1 of")).toBe(true)
    expect(text).toContain("- Bread\n- Milk\na link here\ncell1 | cell2 | cell3\ncell4 | cell5 | cell6\nAfter the table.")
  })
  it("reads rich text in an old alphabet", () => {
    expect(rtfText(latin("{\\rtf1\\ansi\\ansicpg1252{\\fonttbl{\\f0 Arial;}{\\f1\\fcharset204 Arial;}}\\f0 A\\{b\\}\\par\\f1\\'cf\\'f0\\'e8\\par\\uc1\\u8364?x}"))).toBe("A{b}\nПри\n€x")
  })
  it("reads an email: names, subject, the plain part, and what came with it", () => {
    const mail = mailText(latin('From: =?UTF-8?B?Wm/DqQ==?= <a@example.com>\r\nSubject: =?UTF-8?Q?Caf=C3=A9_?=\r\n =?UTF-8?Q?time?=\r\nContent-Type: multipart/mixed; boundary="A"\r\n\r\n--A\r\nContent-Type: multipart/alternative; boundary="B"\r\n\r\n--B\r\nContent-Type: text/html\r\n\r\n<p>twin</p>\r\n--B\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n=E2=82=AC5 soft=\r\nbreak\r\n--B--\r\n--A\r\nContent-Type: application/pdf; name="bill.pdf"\r\nContent-Disposition: attachment\r\n\r\nJVBE\r\n--A--\r\n'))
    expect(mail).toBe("From: Zoé <a@example.com>\nSubject: Café time\n\n€5 soft" + "break\n\nFiles with it: bill.pdf")
  })
  it("reads a notebook without its pictures", () => {
    expect(notebookText(JSON.stringify({ cells: [{ cell_type: "markdown", source: ["# A\n", "b"] }, { cell_type: "code", source: "print(1)", outputs: [{ text: ["1\n"] }, { data: { "image/png": "AAAA" } }] }] }))).toBe("# A\nb\n\n```python\nprint(1)\n```\n\nOutput:\n\n```\n1\n```")
    expect(notebookText("{}")).toBeNull()
  })
  it("reads a page as words, or keeps its code when that fits", () => {
    const page = `<html><head><title>T</title><style>p{}</style></head><body><h2>Hi&nbsp;there</h2><p>a &amp; &#2344;</p><table><tr><td>1</td><td>2</td></tr></table><img src="data:image/png;base64,${"A".repeat(300)}"></body></html>`
    expect(htmlText(page)).toBe("## Hi there\n\na & न\n\n1 | 2")
    expect(pageText(page, 1000)).toContain('src="data:image/png;base64,..."')
    expect(pageText(page, 100)).toBe(htmlText(page))
  })
  it("tells text from anything else", () => {
    expect(plainText(latin("Se\xf1or"))).toBe("Señor")
    expect(plainText(new Uint8Array([0xff, 0xfe, 0x28, 0x09]))).toBe("न")
    expect(plainText(new Uint8Array([1, 2, 0, 4]))).toBeNull()
  })
  it("finds the words in a file it can't read, and says so", () => {
    const wide = (s: string) => [...s].flatMap((c) => [c.charCodeAt(0), 0])
    const text = anyText(new Uint8Array([200, 1, ...bytes("Hello words"), 0, ...wide("Wide words"), 0, 0, 250, ...bytes("Qz)(;9"), 0]), "application/x-thing")
    expect(text).toBe("[This file is not text (application/x-thing, 44 bytes), so it can't be read whole. These are the readable words found inside it:]\nHello words\nWide words")
    expect(anyText(new Uint8Array(9), "")).toContain("No readable words were found")
  })
  it("opens a .tar", () => {
    const b = new Uint8Array(2048)
    b.set(bytes("a/b.txt"), 0)
    b.set(bytes("00000000003"), 124)
    b.set(bytes("0"), 156)
    b.set(bytes("ustar"), 257)
    b.set(bytes("yes"), 512)
    expect(isTar(b)).toBe(true)
    expect(untar(b).map((f) => [f.name, new TextDecoder().decode(f.data)])).toEqual([["a/b.txt", "yes"]])
  })
})

describe("recordings", () => {
  const RATE = 16_000
  it("cuts where it is quiet, in pieces a request can hold, without losing a sample", () => {
    const sound = new Float32Array(RATE * 300).fill(0.5)
    sound.fill(0, RATE * 115, RATE * 115.2)
    const all = cuts(sound)
    expect(all[0][1] / RATE).toBeGreaterThan(114.9)
    expect(all[0][1] / RATE).toBeLessThan(115.3)
    expect(all[0][0]).toBe(0)
    expect(all.at(-1)![1]).toBe(sound.length)
    all.slice(1).forEach(([from], i) => expect(from).toBe(all[i][1]))
    for (const [from, to] of all) expect(44 + (to - from) * 2).toBeLessThan(4 * 1024 * 1024)
  })
  it("writes the WAV the server takes", async () => {
    const wav = wavOf(new Float32Array([0, 1, -1, 2]))
    const v = new DataView(await wav.arrayBuffer())
    expect([wav.type, wav.size, v.getUint32(24, true), v.getUint32(40, true)]).toEqual(["audio/wav", 52, RATE, 8])
    expect([44, 46, 48, 50].map((at) => v.getInt16(at, true))).toEqual([0, 32767, -32767, 32767])
  })
  it("gives a time to each half minute", () => {
    expect([clock(5), clock(65), clock(3700)]).toEqual(["0:05", "1:05", "1:01:40"])
    expect(lines([{ text: "a", start: 1, end: 2 }, { text: "b", start: 20, end: 21 }, { text: "c", start: 40, end: 41 }])).toBe("[0:01] a b\n[0:40] c")
  })
})
