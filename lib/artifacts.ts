/**
 * Artifacts: the pages, drawings, apps, programs and documents the assistant writes in a chat.
 * They are the reply's own fenced code blocks, so any model works and old chats have them too.
 * A block becomes an artifact when it can run or be shown, or is long enough to want its own space.
 * Files with a path (```tsx tip-splitter/src/App.tsx) that share a folder make one project across the whole chat: gather().
 * lib/project.ts runs a project and packs it.
 */
export type ArtifactView = "html" | "svg" | "react" | "script" | "python" | "markdown" | "table" | "slides" | "project"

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
  /** its place in a project, and the project's folder; no folder = the reply didn't name one */
  path?: string
  folder?: string
  /** worth showing only as part of a project */
  loose?: boolean
  /** a project's files, newest version of each, and the path written last */
  files?: ProjectFile[]
  last?: string
  /** a project that a browser can run */
  runs?: boolean
  /** the line of the reply it starts on, from 1 */
  line?: number
}

export interface ProjectFile {
  path: string
  lang: string
  code: string
  complete: boolean
  /** names this version of the file, for the person's own edits */
  key: string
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

// ── Paths ───────────────────────────────────────────────────────────────────────

const NAMED = /^(Dockerfile|Makefile|Procfile|LICENSE|\.(gitignore|env\.example|dockerignore|npmrc|nvmrc|prettierrc|eslintrc))$/
const STEP = "[\\w@.()\\[\\]$+-]+"
const PATH = new RegExp(`^(?:\\./)?(${STEP}(?:/${STEP})*)$`)
const asPath = (t: string | undefined) => {
  const p = t && PATH.exec(t)?.[1]
  if (!p || p.split("/").includes("..")) return undefined
  const name = p.split("/").pop()!
  return NAMED.test(name) || /\.[A-Za-z]\w{0,9}$/.test(name) ? p : undefined
}

/** The path a block names: after its language, joined to it, as title= or filename=, or in a comment on its first line. */
export function pathOf(label: string, meta: string, code: string): string | undefined {
  const joined = /^[\w+#-]*:(.+)$/.exec(label)?.[1]
  const named = /(?:title|filename|file|path)=["']?([^"'\s}]+)/.exec(meta)?.[1]
  const comment = /^\s*(?:\/\/|\/\*|<!--)\s*([^\s*]+\/[^\s*]+)\s*(?:\*\/|-->)?\s*(?:\n|$)/.exec(code)?.[1]
  return asPath(joined) ?? asPath(named) ?? asPath(meta.trim().split(/\s+/)[0]?.replace(/^:/, "")) ?? (label.includes("/") ? asPath(label) : undefined) ?? asPath(comment)
}

/** Folders a project has inside it, so a path that starts with one doesn't name the project. */
const INSIDE = new Set(["src", "app", "components", "public", "lib", "styles", "pages", "hooks", "utils", "assets", "server", "client", "frontend", "backend", "api", "tests", "test"])

/** Which project and place each path of one reply means. "" = a project the reply didn't name. Bare names join the files beside them. */
export function placesOf(raw: string[]): Map<string, { folder: string; path: string }> {
  const out = new Map<string, { folder: string; path: string }>()
  const split = (p: string) => {
    const [first, ...rest] = p.split("/")
    const own = rest.length > 0 && (!INSIDE.has(first) || (first === "app" && (INSIDE.has(rest[0]) || /^(package\.json|index\.html)$/.test(rest[0]))))
    return own ? { folder: first, path: rest.join("/") } : { folder: "", path: p }
  }
  const deep = raw.filter((p) => p.includes("/"))
  if (!deep.length) return out
  const folders = [...new Set(deep.map((p) => split(p).folder).filter(Boolean))]
  for (const p of raw) {
    const at = split(p)
    out.set(p, !at.folder && folders.length === 1 ? { folder: folders[0], path: p } : at)
  }
  return out
}

const BY_EXT: Record<string, string> = { mjs: "js", cjs: "js", htm: "html", yml: "yaml", toml: "toml", txt: "text" }
const langOf = (lang: string, path?: string) => {
  const ext = path && /\.(\w+)$/.exec(path)?.[1].toLowerCase()
  return ext ? (BY_EXT[ext] ?? ext) : lang
}

/** One code block as an artifact, or null when it belongs in the reply as it is. */
export function artifactOf(label: string, meta: string, code: string, complete = true): Omit<Artifact, "id" | "messageId"> | null {
  let lang = /^[\w+#.-]*/.exec(label)![0].toLowerCase()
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
  const raw = new Map<Artifact, string>()
  const parts: Part[] = []
  const lines = text.split("\n")
  for (let i = 0; i < lines.length; i++) {
    const open = /^ {0,3}(`{3,}|~{3,})\s*(\S*)(.*)$/.exec(lines[i])
    if (!open) continue
    const line = i + 1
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
    // a fence with ` in its info is a line of text
    if (open[2].includes("`") || open[3].includes("`")) continue
    const lang = /^[\w+#.-]*/.exec(open[2])![0].toLowerCase()
    if (["css", "js", "javascript"].includes(lang)) parts.push({ lang, code: body.join("\n") })
    const code = body.join("\n")
    const a = artifactOf(open[2], open[3], code, closed)
    const path = lang === "prompt" ? undefined : pathOf(open[2], open[3], code)
    if (!a && !path) continue
    const made = a ?? { lang: langOf(lang, path), title: path!.split("/").pop()!, code, complete: closed, ext: langOf(lang, path), loose: true }
    const one = { ...made, id: `${messageId}:${out.length}`, messageId, line }
    if (path) raw.set(one, path)
    out.push(one)
  }
  const places = placesOf([...raw.values()])
  for (const [a, p] of raw) Object.assign(a, places.get(p))
  for (let i = out.length - 1; i >= 0; i--) if (out[i].loose && !out[i].path) out.splice(i, 1)
  // A page that asks for its own files gets them, and its script doesn't run without the page.
  const linked = out.filter((a) => !a.path && a.view === "html" && (a.code.match(LOCAL_LINK) || a.code.match(LOCAL_SCRIPT)))
  if (linked.length) {
    for (const a of linked) a.parts = parts
    for (const a of out) if (!a.path && a.view === "script") a.view = undefined
  }
  return out
}

// ── Projects ────────────────────────────────────────────────────────────────────

/** Where a browser starts a project: a page, a script, or a component to put on an empty page. `root` is the folder that holds it. */
export interface Entry {
  root: string
  html?: string
  script?: string
  component?: string
}

const depth = (p: string) => p.split("/").length
export function entryOf(files: Record<string, string>): Entry | null {
  const first = (re: RegExp, ok: (code: string) => boolean = () => true) =>
    Object.keys(files)
      .filter((p) => re.test(p) && ok(files[p]))
      .sort((a, b) => depth(a) - depth(b) || a.length - b.length)[0]
  const all = Object.keys(files)
  if (all.some((p) => /(^|\/)package\.json$/.test(p) && /"(next|expo|react-native)"\s*:/.test(files[p]))) return null
  const at = (p: string) => p.replace(/(?:src\/)?[^/]*$/, "")
  const pages = /^(?!(?:.*\/)?(?:public|templates|node_modules|dist)\/).*?/.source
  const html = first(new RegExp(`${pages}(^|/)index\\.html$`)) ?? first(new RegExp(`${pages}\\.html$`))
  const script = first(/(^|\/)(?:src\/)?(?:main|index)\.(tsx|jsx|ts|js|mjs)$/, (c) => /createRoot|\bdocument\b|ReactDOM/.test(c))
  const component = first(/(^|\/)(?:src\/)?App\.(tsx|jsx|js)$/, (c) => !/["'](react-native|expo)/.test(c))
  if (html) return { root: html.replace(/[^/]*$/, ""), html, script, component }
  if (script) return { root: at(script), script }
  if (component) return { root: at(component), component }
  return null
}

export const projectId = (folder: string) => `project.${folder}`

/** Enough of one to be a project: something that runs, a package, or files in a folder the reply named. */
export function isProject(own: Artifact[]) {
  if (own.some((a) => a.path === "package.json" || (a.folder && a.path!.includes("/")))) return true
  if (own[0]?.folder && new Set(own.map((a) => a.path)).size > 1) return true
  return entryOf(Object.fromEntries(own.map((a) => [a.path!, a.code]))) !== null
}

export const plain = (folder: string) => {
  const words = folder.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[-_.]+/g, " ").trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/**
 * Everything built in a chat, in the order it was last worked on. A file or page is named by its place, so edits survive a
 * reload; files of one project become one artifact with the newest version of each. `live` is the reply still being written.
 */
export function gather(list: Artifact[], live?: string): Artifact[] {
  const groups = new Map<string, Artifact[]>()
  const groupOf = new Map<Artifact, string>()
  let latest = "app"
  for (const a of list) {
    if (!a.path) continue
    const folder = a.folder || latest
    if (a.folder) latest = a.folder
    groups.set(folder, [...(groups.get(folder) ?? []), a])
    groupOf.set(a, folder)
  }
  const projects = new Map<string, Artifact>()
  for (const [folder, own] of groups) {
    const versions = new Map<string, Artifact[]>()
    for (const a of own) versions.set(a.path!, [...(versions.get(a.path!) ?? []), a])
    if (!isProject(own)) continue
    const code = Object.fromEntries([...versions].map(([p, v]) => [p, v[v.length - 1].code]))
    const entry = entryOf(code)
    const named = own.some((a) => a.folder)
    const id = projectId(folder)
    const end = own[own.length - 1]
    let title = plain(folder)
    if (!named) title = plain(/"name"\s*:\s*"([^"]+)"/.exec(code["package.json"] ?? "")?.[1] ?? "") || /<title>([^<]{1,80})<\/title>/i.exec(code["index.html"] ?? "")?.[1]?.trim() || title
    projects.set(folder, {
      id,
      messageId: end.messageId,
      lang: "project",
      title,
      code: "",
      complete: end.messageId !== live,
      view: "project",
      ext: "zip",
      folder,
      last: end.path,
      runs: entry !== null,
      files: [...versions]
        .map(([path, v]) => {
          const a = v[v.length - 1]
          return { path, lang: langOf(a.lang, path), code: a.code, complete: a.complete, key: `${id}/${path}${v.length > 1 ? `@${v.length}` : ""}` }
        })
        .sort((a, b) => byTree(a.path, b.path)),
    })
  }
  const out: Artifact[] = []
  let n = 0
  for (const a of list) {
    const id = `${a.loose ? "" : n++}.${a.lang}`
    const project = projects.get(groupOf.get(a) ?? "")
    if (project) {
      const groupEnd = groups.get(project.folder!)!
      if (groupEnd[groupEnd.length - 1] === a) out.push(project)
    } else if (!a.loose) out.push({ ...a, id, complete: a.complete && !(a.parts && a.messageId === live) })
  }
  return out
}

/** Folders after the files beside them. */
function byTree(a: string, b: string) {
  const x = a.split("/")
  const y = b.split("/")
  for (let i = 0; ; i++) {
    const endX = i === x.length - 1
    const endY = i === y.length - 1
    if (endX !== endY) return endX ? -1 : 1
    if (x[i] !== y[i] || endX) return x[i].localeCompare(y[i])
  }
}

/** "source" is the file as it was written. */
export type Format = "zip" | "pdf" | "docx" | "xlsx" | "pptx" | "source"

/** What an artifact can be saved as, the likeliest first. */
export function formatsOf(a: Pick<Artifact, "view" | "runs">): Format[] {
  switch (a.view) {
    case "project": return a.runs ? ["zip", "source", "pdf"] : ["zip", "source"]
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

/**
 * What every preview starts with. It reports errors to the panel, which checks they came from its own frame, and prints when
 * the panel asks. An empty origin has no storage and can't change its address, so apps get storage that lasts while they run,
 * and a link inside the page scrolls or asks the panel for the other page instead of loading the studio in the frame.
 */
export const REPORT = `<style>@media print{*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style><script>(function(){addEventListener("message",function(e){if(e.source===parent&&e.data==="jabrodPrint")print()});var opened=[];addEventListener("beforeprint",function(){var open=function(e){if(e.dataset.jabrodOpen)return;e.dataset.jabrodOpen="1";opened.push([e,e.getAttribute("style")]);["height:auto","max-height:none","overflow:visible"].forEach(function(s){s=s.split(":");e.style.setProperty(s[0],s[1],"important")})};var d=document.documentElement,b=document.body;if(!b)return;b.querySelectorAll("*").forEach(function(e){if(e.scrollHeight>e.clientHeight+4&&e.clientHeight>100&&/auto|scroll/.test(getComputedStyle(e).overflowY))for(var x=e;x&&x!==d;x=x.parentElement)open(x)});if(d.scrollHeight>innerHeight+4||opened.length||b.scrollHeight>b.clientHeight+4){open(d);open(b)}});addEventListener("afterprint",function(){opened.forEach(function(o){delete o[0].dataset.jabrodOpen;if(o[1]===null)o[0].removeAttribute("style");else o[0].setAttribute("style",o[1])});opened=[]});var send=function(t){try{parent.postMessage({jabrodArtifact:"error",text:String(t).slice(0,600)},"*")}catch(e){}};
["localStorage","sessionStorage"].forEach(function(k){try{window[k].length}catch(_){var m=new Map(),s={};var add=function(n,f){Object.defineProperty(s,n,{value:f})};add("getItem",function(i){return m.has(String(i))?m.get(String(i)):null});add("setItem",function(i,v){m.set(String(i),String(v))});add("removeItem",function(i){m.delete(String(i))});add("clear",function(){m.clear()});add("key",function(i){return Array.from(m.keys())[i]||null});Object.defineProperty(s,"length",{get:function(){return m.size}});Object.defineProperty(window,k,{value:s,configurable:true})}});
["pushState","replaceState"].forEach(function(k){var f=history[k];history[k]=function(){try{return f.apply(history,arguments)}catch(_){}}});
addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href]");if(!a||e.defaultPrevented)return;var h=a.getAttribute("href");if(/^(https?:|\\/\\/)/i.test(h)){e.preventDefault();parent.postMessage({jabrodArtifact:"web",href:a.href},"*");return}if(/^[a-z][a-z0-9+.-]*:/i.test(h))return;e.preventDefault();if(h[0]==="#"){var t=h.length>1&&document.getElementById(decodeURIComponent(h.slice(1)));if(t)t.scrollIntoView({behavior:"smooth"});else if(h==="#")scrollTo(0,0)}else parent.postMessage({jabrodArtifact:"page",path:h},"*")});
addEventListener("load",function(){var n=0,look=function(){n++;var b=document.body;if(b&&(b.innerText.trim()||b.querySelector("canvas,svg,img,video,input,button"))){parent.postMessage({jabrodArtifact:"drawn"},"*");setTimeout(function(){parent.postMessage({jabrodArtifact:"up"},"*")},1200)}else if(n<100)setTimeout(look,300);else if(!document.getElementById("out"))send("Nothing appeared on the page.")};setTimeout(look,300)});
var where=function(x){var m=/app:\\/([^\\s:()]+):(\\d+)/.exec(x&&x.stack||"");return m?m[1]+":"+m[2]+" ":""};
addEventListener("error",function(e){send(where(e.error)+(e.message||"A file this needs didn't load."))});addEventListener("unhandledrejection",function(e){send(where(e.reason)+(e.reason&&e.reason.message||e.reason))});})();</script>`

/**
 * A page made to be printed, sheet by sheet: it tells the panel how many sheets it has and which one is in view, and goes to
 * the one the panel asks for. Sheets are what its own styles end a page after, or make as tall as paper.
 */
const PAPER_CSS = /@page\b|29[67](\.\d+)?mm|\b11in\b/i
const SHEETS = `<script>(function(){var list=[],last="";
var find=function(){var sel=[];var walk=function(rules){Array.from(rules||[]).forEach(function(r){if(r.cssRules&&r.cssRules.length)walk(r.cssRules);var s=r.style;if(!s||!r.selectorText)return;var b=s.breakAfter+" "+s.breakBefore+" "+s.getPropertyValue("page-break-after")+" "+s.getPropertyValue("page-break-before");if(/page|always|left|right/.test(b.replace(/avoid-page/g,""))||/^(29[67](\\.\\d+)?mm|11in|112[23]px|1056px)$/.test(s.height)||/^(29[67](\\.\\d+)?mm|11in|112[23]px|1056px)$/.test(s.minHeight))sel.push(r.selectorText)})};
Array.from(document.styleSheets).forEach(function(s){try{walk(s.cssRules)}catch(_){}});var all=new Set();sel.forEach(function(q){try{document.querySelectorAll(q).forEach(function(e){if(e!==document.body&&e!==document.documentElement&&e.offsetHeight>400&&e.offsetWidth>300)all.add(e)})}catch(_){}});
return Array.from(all).filter(function(e){return!Array.from(all).some(function(o){return o!==e&&o.contains(e)})}).sort(function(a,b){return a.getBoundingClientRect().top-b.getBoundingClientRect().top})};
var tell=function(){if(list.length<2)return;var y=innerHeight*.4,at=0;var d=document.scrollingElement;if(d.scrollTop>1)list.forEach(function(e,i){if(e.getBoundingClientRect().top<=y)at=i});if(d.scrollTop>0&&d.scrollTop+innerHeight>=d.scrollHeight-2)at=list.length-1;var m=list.length+"/"+at;if(m===last)return;last=m;parent.postMessage({jabrodArtifact:"pages",n:list.length,at:at},"*")};
var look=function(){list=find();if(list.length>1)list.forEach(function(e){if(!e.style.minHeight&&e.offsetWidth>780&&e.offsetWidth<830&&getComputedStyle(e).boxSizing==="border-box")e.style.minHeight=Math.round(e.offsetWidth*297/210)+"px"});tell()};addEventListener("load",function(){look();setTimeout(look,800)});addEventListener("scroll",tell,{passive:true,capture:true});addEventListener("resize",look);addEventListener("beforeprint",function(){list.forEach(function(e){e.style.minHeight=""})});addEventListener("afterprint",look);
addEventListener("message",function(e){var p=e.source===parent&&e.data&&e.data.jabrodGo;if(typeof p==="number"&&list[p])list[p].scrollIntoView({behavior:"smooth",block:"start"})})})();</script>`

export const safe = (js: string) => js.replace(/<\/(script)/gi, "<\\/$1")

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
  const ours = REPORT + (PAPER_CSS.test(page) ? SHEETS : "")
  return /<head[^>]*>/i.test(page) ? page.replace(/<head[^>]*>/i, (h) => h + ours) : /<!doctype[^>]*>/i.test(page) ? page.replace(/<!doctype[^>]*>/i, (d) => d + ours) : `<!doctype html>${ours}${page}`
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

export const REACT = "19.2.0"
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

export async function compile(code: string, jsx: boolean) {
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
