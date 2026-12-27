import { strFromU8, unzipSync } from "fflate"
import { describe, expect, it } from "vitest"
import { bodySize, excelFile, isNumber, parseTable, powerpointFile, shares, slidesOf, titleSize, valueOf, valuesOf, wordFile } from "@/lib/office"

/** The parts of a saved file, as text. unzipSync throws when the zip is broken. */
const open = async (file: Blob) => Object.fromEntries(Object.entries(unzipSync(new Uint8Array(await file.arrayBuffer()))).map(([k, v]) => [k, strFromU8(v)]))
const count = (s: string, what: RegExp) => (s.match(what) ?? []).length

describe("parseTable", () => {
  it("reads quotes, commas and line breaks inside a cell", () => {
    expect(parseTable('a,b\n"x, y","say ""hi"""\n"one\ntwo",3\n')).toEqual([["a", "b"], ["x, y", 'say "hi"'], ["one\ntwo", "3"]])
  })
  it("finds the separator, and ignores one inside quotes", () => {
    expect(parseTable("a;b\n1,5;2")).toEqual([["a", "b"], ["1,5", "2"]])
    expect(parseTable("a\tb\n1\t2")).toEqual([["a", "b"], ["1", "2"]])
    expect(parseTable('"a;b;c",d\n1,2')).toEqual([["a;b;c", "d"], ["1", "2"]])
  })
  it("fills short rows, drops empty ones and takes Windows files", () => {
    expect(parseTable("\uFEFFa,b,c\r\n1\r\n\r\n,,\r\n1,2,3\r\n")).toEqual([["a", "b", "c"], ["1", "", ""], ["1", "2", "3"]])
    expect(parseTable("")).toEqual([])
  })
})

describe("numbers", () => {
  it("knows a number from a code", () => {
    for (const s of ["0", "12", "-3200", "39850.5", "0.5"]) expect(isNumber(s), s).toBe(true)
    for (const s of ["", "007", "1e5", "+5", ".5", "5.", "1,000", "4111111111111111111", "=1", "0x10"]) expect(isNumber(s), s).toBe(false)
  })
  it("keeps the look of shares, dates and money", () => {
    expect(valueOf("-5.1%")).toEqual({ value: -0.051, format: "0.0%" })
    expect(valueOf("2027-01-05")).toEqual({ value: 46392, format: "yyyy-mm-dd" })
    expect(valueOf("$1,250.00")).toEqual({ value: 1250, format: '"$"#,##0.00' })
    expect(valueOf("-1,250")).toEqual({ value: -1250, format: "#,##0" })
    expect(valueOf("₹5,75,000")?.value).toBe(575000)
  })
  it("leaves the rest as text", () => {
    for (const s of ["", "2027-02-30", "1899-01-01", "12-34", "1,00", "1,2,3", "$", "-$-5", "+91 98200 12345", "=SUM(A1:A2)", "-1+1", "@import", "$007", "50 %%"]) expect(valueOf(s), s).toBeNull()
  })
  it("keeps a column with a code in it as text, and the head too", () => {
    const v = valuesOf([["1", "2"], ["007", "5"], ["120", "6"]])
    expect(v.map((r) => r.map((c) => c?.value ?? null))).toEqual([[null, null], [null, 5], [null, 6]])
  })
})

describe("excelFile", () => {
  it("never makes a formula of a cell", async () => {
    const texts = ["=SUM(A1:A9)", "=HYPERLINK(\"\"http://x\"\")", "+1+1", "-1+1", "@SUM(1)", "=cmd|' /C calc'!A0", "\t=1+1"]
    const files = await open(await excelFile("Budget", "what,n\n" + texts.map((t) => `"${t}",1`).join("\n")))
    const sheet = files["xl/worksheets/sheet1.xml"]
    expect(sheet).not.toMatch(/<f[ >/]/)
    expect(count(sheet, /t="inlineStr"/g)).toBe(texts.length + 2)
    expect(count(sheet, /<v>1<\/v>/g)).toBe(texts.length)
    expect(sheet).toContain("=SUM(A1:A9)")
  })
  it("is a whole file, with a sheet name Excel takes and text that is escaped", async () => {
    const files = await open(await excelFile("Q1/2027: [Tom's] <budget> & a very long name", "a & b,c\n<x>,007\n"))
    expect(Object.keys(files)).toEqual(expect.arrayContaining(["[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/worksheets/sheet1.xml"]))
    const name = /<sheet name="([^"]*)"/.exec(files["xl/workbook.xml"])![1].replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
    expect(name.length).toBeLessThanOrEqual(31)
    expect(name).not.toMatch(/[[\]:*?/\\]/)
    expect(files["xl/worksheets/sheet1.xml"]).toContain("a &amp; b")
    expect(files["xl/worksheets/sheet1.xml"]).toContain("&lt;x&gt;")
  })
  it("points every cell at a style that exists", async () => {
    const files = await open(await excelFile("T", "a,b,c\n5%,2027-01-05,\"$1,250.00\"\n1,x,2\n"))
    const styles = Number(/<cellXfs count="(\d+)"/.exec(files["xl/styles.xml"])![1])
    const used = [...files["xl/worksheets/sheet1.xml"].matchAll(/ s="(\d+)"/g)].map((m) => Number(m[1]))
    expect(count(files["xl/styles.xml"].split("<cellXfs")[1].split("</cellXfs>")[0], /<xf /g)).toBe(styles)
    expect(Math.max(...used)).toBeLessThan(styles)
  })
  it("saves an empty table", async () => {
    expect((await open(await excelFile("", "")))["xl/workbook.xml"]).toContain('name="Sheet1"')
  })
})

describe("slidesOf", () => {
  it("splits at the lines between slides, not inside code or tables", () => {
    const s = slidesOf("# One\n\nhello\n\n---\n\n## Two\n\n```yaml\n---\na: 1\n```\n\n---\n\n## Three\n\n| a | b |\n|---|---|\n| 1 | 2 |\n")
    expect(s.map((x) => x.title)).toEqual(["One", "Two", "Three"])
    expect(s[1].body).toContain("---\na: 1")
    expect(s.map((x) => x.cover)).toEqual([true, false, false])
  })
  it("starts a slide at each heading when there are no lines, and drops the settings on top", () => {
    expect(slidesOf("# A\ntext\n## B\n- x").map((s) => s.title)).toEqual(["A", "B"])
    expect(slidesOf("---\nmarp: true\ntheme: x\n---\n# A\n\n---\n\n# B").map((s) => s.title)).toEqual(["A", "B"])
  })
  it("reads a title without its Markdown", () => {
    expect(slidesOf("## **Bold** and `code` ##\n\ntext")[0].title).toBe("Bold and code")
  })
  it("takes the notes off the slide", () => {
    const [a, b, c, d] = slidesOf("# A\n\n- x\n\nSpeaker notes: say this\nand this\n\n---\n\n## B\n\n<!-- quietly -->\n<!-- _class: lead -->\ntext\n\n---\n\n## C\n\nNote: prices without tax\n\n- y\n\n---\n\n## D\n\n```html\n<!-- in code -->\nNotes: in code\n```")
    expect([a.body, a.notes]).toEqual(["- x", "say this\nand this"])
    expect([b.body, b.notes]).toEqual(["text", "quietly"])
    expect([c.body, c.notes]).toEqual(["Note: prices without tax\n\n- y", ""])
    expect(d.body).toContain("<!-- in code -->\nNotes: in code")
    expect(d.notes).toBe("")
  })
})

describe("sizes", () => {
  const bullets = (n: number, long = 40) => Array.from({ length: n }, () => `- ${"word ".repeat(long / 5)}`).join("\n")
  it("gets smaller as a slide fills, and never under 9 points", () => {
    const sizes = [2, 6, 12, 20, 60].map((n) => bodySize(bullets(n)))
    expect([...sizes].sort((a, b) => b - a)).toEqual(sizes)
    expect(sizes[0]).toBe(28)
    expect(sizes.at(-1)).toBe(9)
    expect(bodySize(bullets(8, 200))).toBeLessThan(bodySize(bullets(8)))
  })
  it("makes a long title smaller", () => {
    expect(titleSize("Short", false)).toBe(36)
    expect(titleSize("x".repeat(80), false)).toBeLessThan(titleSize("x".repeat(40), false))
    expect(titleSize("Short", true)).toBe(54)
  })
  it("gives the columns with more in them more room", () => {
    const w = shares([["Phase", "What you get", "Price"], ["Design", "Screens for phone and desktop", "₹1,20,000"]])
    expect(w.reduce((a, b) => a + b)).toBeCloseTo(1)
    expect(w[1]).toBeGreaterThan(w[2])
    expect(Math.min(...w)).toBeGreaterThan(0.05)
  })
})

describe("wordFile", () => {
  it("is a whole file with headings, lists, links and tables", async () => {
    const files = await open(await wordFile("Plan", "# Plan\n\nसारांश & <b> 🎉 [site](https://example.com)\n\n1. a\n   - b\n\n```\ncode\n```\n\n3. c\n\n| a | b |\n|---|--:|\n| 1 | 2 |\n"))
    const body = files["word/document.xml"]
    expect(Object.keys(files)).toEqual(expect.arrayContaining(["[Content_Types].xml", "word/styles.xml", "word/numbering.xml", "word/_rels/document.xml.rels"]))
    expect(body).toContain('w:val="Heading1"')
    expect(body).toContain("सारांश &amp; ")
    expect(count(body, /<w:tbl>/g)).toBe(1)
    expect(files["word/_rels/document.xml.rels"]).toContain("https://example.com")
    expect(files["word/numbering.xml"]).toContain('<w:start w:val="3"/>')
  })
  it("does not link to anything but the web and mail", async () => {
    const files = await open(await wordFile("x", "[a](javascript:alert(1)) [b](file:///c:/x) [c](mailto:a@example.com)"))
    expect(files["word/_rels/document.xml.rels"]).not.toMatch(/javascript:|file:/)
    expect(files["word/_rels/document.xml.rels"]).toContain("mailto:a@example.com")
  })
})

describe("powerpointFile", () => {
  it("has a slide for each, with its notes", async () => {
    const files = await open(await powerpointFile("Deck", "# A\n\n---\n\n## B\n\n- x\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\nNotes: say it\n\n---\n\n## C\n\n```\ncode\n```"))
    expect(Object.keys(files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f))).toHaveLength(3)
    expect(files["ppt/slides/slide2.xml"]).toContain("<a:tbl>")
    expect(files["ppt/slides/slide2.xml"]).not.toContain("say it")
    expect(files["ppt/notesSlides/notesSlide2.xml"]).toContain("say it")
  })
})
