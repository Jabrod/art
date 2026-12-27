/**
 * Artifacts: the pages, drawings, apps, programs and documents the assistant writes in a chat.
 * They are the reply's own fenced code blocks, so any model works and old chats have them too.
 * A block becomes an artifact when it can run or be shown, or is long enough to want its own space.
 */
export type ArtifactView = "html" | "svg" | "react" | "script" | "python" | "markdown" | "table" | "slides"

export interface Artifact {
  id: string
  messageId: string
  lang: string
  title: string
  code: string
  /** false while its block is still streaming */
  complete: boolean
  /** how it runs or shows; undefined = code only */
  view?: ArtifactView
  ext: string
  /** a page's styles and scripts, when the reply wrote them as separate blocks */
  parts?: Part[]
}

export type Part = Pick<Artifact, "lang" | "code">

const LANGS: Record<string, { ext: string; name: string; view?: ArtifactView }> = {
  html: { ext: "html", name: "Page", view: "html" },
  svg: { ext: "svg", name: "Drawing", view: "svg" },
  jsx: { ext: "jsx", name: "App", view: "react" },
  tsx: { ext: "tsx", name: "App", view: "react" },
  react: { ext: "jsx", name: "App", view: "react" },
  javascript: { ext: "js", name: "Script", view: "script" },
  js: { ext: "js", name: "Script", view: "script" },
  typescript: { ext: "ts", name: "Script", view: "script" },
  ts: { ext: "ts", name: "Script", view: "script" },
  python: { ext: "py", name: "Program", view: "python" },
  py: { ext: "py", name: "Program", view: "python" },
  markdown: { ext: "md", name: "Document", view: "markdown" },
  md: { ext: "md", name: "Document", view: "markdown" },
  slides: { ext: "md", name: "Slides", view: "slides" },
  marp: { ext: "md", name: "Slides", view: "slides" },
  csv: { ext: "csv", name: "Table", view: "table" },
  tsv: { ext: "tsv", name: "Table", view: "table" },
  css: { ext: "css", name: "Styles" },
  json: { ext: "json", name: "Data" },
  sql: { ext: "sql", name: "Query" },
  bash: { ext: "sh", name: "Commands" },
  sh: { ext: "sh", name: "Commands" },
  shell: { ext: "sh", name: "Commands" },
  yaml: { ext: "yaml", name: "Config" },
  java: { ext: "java", name: "Code" },
  go: { ext: "go", name: "Code" },
  rust: { ext: "rs", name: "Code" },
  c: { ext: "c", name: "Code" },
  cpp: { ext: "cpp", name: "Code" },
  csharp: { ext: "cs", name: "Code" },
  php: { ext: "php", name: "Code" },
  ruby: { ext: "rb", name: "Code" },
  swift: { ext: "swift", name: "Code" },
  kotlin: { ext: "kt", name: "Code" },
}

/** Lines from which a block with nothing to show still gets its own space. */
const LONG = 14
/** Short snippets of these stay in the reply. */
const MIN_LINES: Partial<Record<ArtifactView, number>> = { script: 6, python: 4, markdown: 10, html: 3, react: 4, table: 3, slides: 3 }

function titleOf(lang: string, meta: string, code: string) {
  const file = /(?:^|\s|title=|filename=)["']?([\w./-]+\.\w{1,5})["']?/.exec(meta)?.[1] ?? /^\s*(?:\/\/|#|<!--|\/\*)\s*([\w./-]+\.\w{1,5})\b/.exec(code)?.[1]
  if (lang === "html") {
    const t = /<title>([^<]{1,80})<\/title>/i.exec(code)?.[1]?.trim()
    if (t) return t
  }
  if (lang === "svg") {
    const t = /<title>([^<]{1,80})<\/title>/i.exec(code)?.[1]?.trim()
    if (t) return t
  }
  if (["markdown", "md", "slides", "marp"].includes(lang)) {
    const t = /^#\s+(.{1,80})$/m.exec(code)?.[1]?.trim()
    if (t) return t
  }
  if (file) return file.split("/").pop()!
  const component = /export\s+default\s+(?:async\s+)?(?:function|class)\s+([A-Z]\w*)/.exec(code)?.[1] ?? /export\s+default\s+([A-Z]\w*)/.exec(code)?.[1]
  if (component) return component.replace(/([a-z0-9])([A-Z])/g, "$1 $2")
  return LANGS[lang]?.name ?? "Code"
}

/** One code block as an artifact, or null when it belongs in the reply as it is. */
export function artifactOf(label: string, meta: string, code: string, complete = true): Omit<Artifact, "id" | "messageId"> | null {
  let lang = label.toLowerCase()
  if (lang === "prompt" || !code.trim()) return null
  // unlabelled or xml blocks that are plainly a page or a drawing
  if (["", "xml", "text"].includes(lang)) {
    if (/^\s*(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(code)) lang = "svg"
    else if (/^\s*<!doctype html|^\s*<html[\s>]/i.test(code)) lang = "html"
  }
  const known = LANGS[lang]
  const view = known?.view
  const lines = code.replace(/\n$/, "").split("\n").length
  if (view ? lines < (MIN_LINES[view] ?? 1) : lines < LONG) return null
  return { lang, title: titleOf(lang, meta, code), code, complete, view, ext: known?.ext ?? "txt" }
}

/** Every artifact in one reply, in order. */
export function artifactsIn(messageId: string, text: string): Artifact[] {
  const out: Artifact[] = []
  const parts: Part[] = []
  const lines = text.split("\n")
  for (let i = 0; i < lines.length; i++) {
    const open = /^ {0,3}(`{3,}|~{3,})\s*([\w+#.-]*)(.*)$/.exec(lines[i])
    if (!open) continue
    const fence = open[1]
    const body: string[] = []
    let closed = false
    for (i++; i < lines.length; i++) {
      const end = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(lines[i])
      if (end && end[1][0] === fence[0] && end[1].length >= fence.length) {
        closed = true
        break
      }
      body.push(lines[i])
    }
    const lang = open[2].toLowerCase()
    if (["css", "js", "javascript"].includes(lang)) parts.push({ lang, code: body.join("\n") })
    const a = artifactOf(open[2], open[3], body.join("\n"), closed)
    if (a) out.push({ ...a, id: `${messageId}:${out.length}`, messageId })
  }
  // A page that asks for its own files gets them, and its script doesn't run without the page.
  const linked = out.filter((a) => a.view === "html" && (a.code.match(LOCAL_LINK) || a.code.match(LOCAL_SCRIPT)))
  if (linked.length) {
    for (const a of linked) a.parts = parts
    for (const a of out) if (a.view === "script") a.view = undefined
  }
  return out
}

/** "source" is the file as it was written. */
export type Format = "pdf" | "docx" | "xlsx" | "pptx" | "source"

/** What an artifact can be saved as, the likeliest first. */
export function formatsOf(a: Pick<Artifact, "view">): Format[] {
  switch (a.view) {
    case "markdown": return ["pdf", "docx", "source"]
    case "slides": return ["pptx", "pdf", "source"]
    case "table": return ["xlsx", "pdf", "source"]
    case "html":
    case "svg":
    case "react": return ["source", "pdf"]
    default: return ["source"]
  }
}

const LOCAL_LINK = /<link\b[^>]*href=["'](?!https?:|\/\/|data:)[^"']+\.css["'][^>]*>/gi
const LOCAL_SCRIPT = /<script\b[^>]*src=["'](?!https?:|\/\/|data:)[^"']+\.js["'][^>]*>\s*<\/script>/gi

export const fileName = (a: Artifact) => {
  if (new RegExp(`\\.${a.ext}$`, "i").test(a.title)) return a.title
  const base = a.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "artifact"
  return `${base}.${a.ext}`
}

// ── Previews ─────────────────────────────────────────────────────────────────────
// A preview is a page for an <iframe sandbox="allow-scripts …"> with no allow-same-origin: it has
// its own empty origin, so it can't read the studio, its cookies or its storage.

/** Reports errors to the panel, which checks they came from its own frame, and prints when the panel asks. */
const REPORT = `<style>@media print{*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style><script>(function(){addEventListener("message",function(e){if(e.source===parent&&e.data==="jabrodPrint")print()});var send=function(t){try{parent.postMessage({jabrodArtifact:"error",text:String(t).slice(0,600)},"*")}catch(e){}};
addEventListener("error",function(e){send(e.message||"A file this needs didn't load.")});addEventListener("unhandledrejection",function(e){send(e.reason&&e.reason.message||e.reason)});})();</script>`

const safe = (js: string) => js.replace(/<\/(script)/gi, "<\\/$1")

/** A page. Styles and scripts the reply wrote as separate files go in where the page asks for them. */
export function htmlPreview(code: string, siblings: Part[] = []) {
  const css = siblings.filter((s) => s.lang === "css").map((s) => s.code).join("\n")
  const js = siblings.filter((s) => s.lang === "js" || s.lang === "javascript").map((s) => s.code).join("\n")
  let page = code
  if (css) {
    let used = false
    page = page.replace(LOCAL_LINK, () => (used ? "" : ((used = true), `<style>${css}</style>`)))
  }
  if (js) {
    let used = false
    page = page.replace(LOCAL_SCRIPT, () => (used ? "" : ((used = true), `<script>${safe(js)}</script>`)))
  }
  return /<head[^>]*>/i.test(page) ? page.replace(/<head[^>]*>/i, (h) => h + REPORT) : /<!doctype[^>]*>/i.test(page) ? page.replace(/<!doctype[^>]*>/i, (d) => d + REPORT) : `<!doctype html>${REPORT}${page}`
}

export const svgPreview = (code: string) =>
  `<!doctype html><style>html,body{height:100%;margin:0;background:#fff}body{display:grid;place-items:center}svg{max-width:100%;max-height:100vh;width:auto;height:auto;min-width:50%}</style>${REPORT}${code.replace(/<\?xml[^>]*>/i, "")}`

const IMPORT = /(?:^|[\n;])\s*(?:import|export)\s+(?:[\w*{}\s,$]+?\s+from\s+)?["']([^"']+)["']/g

/** Bare packages a module imports, and paths a preview can't have. */
export function importsOf(code: string) {
  const packages = new Set<string>()
  const missing = new Set<string>()
  for (const m of code.matchAll(IMPORT)) {
    const name = m[1]
    if (/^https?:/.test(name)) continue
    if (/^(\.|\/|@\/|~)/.test(name)) {
      if (!name.endsWith(".css")) missing.add(name)
    } else packages.add(name)
  }
  return { packages: [...packages], missing: [...missing] }
}

const REACT = "19.2.0"
function importMap(packages: string[]) {
  const imports: Record<string, string> = {
    react: `https://esm.sh/react@${REACT}`,
    "react/jsx-runtime": `https://esm.sh/react@${REACT}/jsx-runtime`,
    "react-dom": `https://esm.sh/react-dom@${REACT}`,
    "react-dom/client": `https://esm.sh/react-dom@${REACT}/client`,
  }
  for (const p of packages) imports[p] ??= `https://esm.sh/${p}?deps=react@${REACT},react-dom@${REACT}`
  return `<script type="importmap">${JSON.stringify({ imports })}</script>`
}

/** The component a module means to show, as a statement that names it __Main. */
export function withMain(js: string) {
  const code = js.replace(/(^|\n)\s*import\s+["'][^"']+\.css["'];?/g, "$1")
  if (/createRoot\s*\(/.test(code)) return { code: code.replace(/export\s+default\s+/, ""), mounts: true }
  const named = /export\s+default\s+(?:async\s+)?(?:function|class)\s+(\w+)/.exec(code)
  if (named) return { code: `${code.replace(/export\s+default\s+/, "")}\nconst __Main = ${named[1]};`, mounts: false }
  if (/export\s+default\s+/.test(code)) return { code: code.replace(/export\s+default\s+/, "const __Main = "), mounts: false }
  const names = [...code.matchAll(/(?:^|\n)(?:export\s+)?(?:function|const|class)\s+([A-Z]\w*)/g)].map((m) => m[1])
  const main = names.includes("App") ? "App" : names[names.length - 1]
  return { code: main ? `${code}\nconst __Main = ${main};` : code, mounts: !main }
}

async function compile(code: string, jsx: boolean) {
  const { transform } = await import("sucrase")
  return transform(code, { transforms: jsx ? ["typescript", "jsx"] : ["typescript"], jsxRuntime: "automatic", production: true }).code
}

export async function reactPreview(source: string) {
  const { missing } = importsOf(source)
  if (missing.length) throw new Error(`The preview doesn't have ${missing.join(", ")}.`)
  const main = withMain(await compile(source, true))
  const { packages } = importsOf(main.code)
  const mount = main.mounts ? "" : `\nimport { createRoot as __root } from "react-dom/client";\nimport { jsx as __jsx } from "react/jsx-runtime";\n__root(document.getElementById("root")).render(__jsx(__Main, {}));`
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${REPORT}${importMap(packages)}<script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script><style>body{margin:0;background:#fff;color:#111;font-family:system-ui,sans-serif}</style></head><body><div id="root"></div><script type="module">${safe(main.code + mount)}</script></body></html>`
}

const TERMINAL = `<meta charset="utf-8"><style>body{margin:0;padding:16px;background:#050506;color:#f7f7f7;font:13px/1.6 ui-monospace,monospace}#out{white-space:pre-wrap;word-break:break-word}.err{color:#ff9a55}</style>${REPORT}`
const PRINT = `const out=document.getElementById("out");const print=(t,err)=>{const d=document.createElement("div");d.textContent=t;if(err)d.className="err";out.append(d)};`

export async function scriptPreview(source: string) {
  const { missing } = importsOf(source)
  if (missing.length) throw new Error(`The preview doesn't have ${missing.join(", ")}.`)
  const js = (await compile(source, false)).replace(/(^|\n)(\s*)export\s+default\s+/g, "$1$2").replace(/(^|\n)(\s*)export\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)/g, "$1$2")
  const { packages } = importsOf(js)
  return `<!doctype html>${TERMINAL}${importMap(packages)}<div id="out"></div><div id="root"></div><canvas id="canvas" hidden></canvas><script>${PRINT}
const show=(v)=>typeof v==="string"?v:v instanceof Error?v.message:(()=>{try{return JSON.stringify(v,null,2)??String(v)}catch{return String(v)}})();
for(const k of ["log","info","warn","error"]){console[k]=(...a)=>print(a.map(show).join(" "),k==="error")}</script><script type="module">${safe(js)}</script>`
}

const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.28.3/full/"
export const pythonPreview = (source: string) =>
  `<!doctype html>${TERMINAL}<div id="wait">Starting Python</div><div id="out"></div><script src="${PYODIDE}pyodide.js"></script><script>${PRINT}
(async()=>{const wait=document.getElementById("wait");try{const py=await loadPyodide({indexURL:"${PYODIDE}"});py.setStdout({batched:(t)=>print(t)});py.setStderr({batched:(t)=>print(t,true)});
const src=${safe(JSON.stringify(source))};await py.loadPackagesFromImports(src,{messageCallback(){}});wait.remove();await py.runPythonAsync(src);if(!out.childNodes.length)print("Finished with no output.")}
catch(e){wait.remove();const t=String(e.message||e);print(t,true);parent.postMessage({jabrodArtifact:"error",text:t.trim().split("\\n").pop()},"*")}})();</script>`

/** The page that shows an artifact, or an Error whose message can be shown. */
export async function previewOf(a: Pick<Artifact, "view" | "code">, siblings: Part[] = []): Promise<string> {
  switch (a.view) {
    case "html": return htmlPreview(a.code, siblings)
    case "svg": return svgPreview(a.code)
    case "react": return reactPreview(a.code)
    case "script": return scriptPreview(a.code)
    case "python": return pythonPreview(a.code)
    default: return ""
  }
}
