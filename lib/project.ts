/**
 * Projects: apps of several files that the assistant writes in a chat (lib/artifacts.ts puts their files together).
 * Here one runs in the browser with no server, as a single page for the artifact's frame, and is packed as a folder that
 * runs on a computer with `npm install` and `npm run dev`.
 */
import { artifactsIn, compile, entryOf, isProject, plain, projectId, REACT, REPORT, safe, type Artifact, type Entry } from "./artifacts"

export type Files = Record<string, string>

export interface WrittenFile {
  /** the artifact's id */
  project: string
  title: string
  path: string
  lines: number
  complete: boolean
  /** the line of the reply its block starts on */
  at: number
}

/** The project files one reply writes, in order. `known` = folders of the chat's projects, oldest first: a change to one can be a single file. */
export function filesIn(messageId: string, text: string, known: string[] = []): WrittenFile[] {
  if (!text.includes("```") && !text.includes("~~~")) return []
  const own = artifactsIn(messageId, text).filter((a) => a.path)
  const groups = new Map<string, Artifact[]>()
  let latest = known[known.length - 1] ?? "app"
  const at = own.map((a) => {
    const folder = a.folder || latest
    if (a.folder) latest = a.folder
    groups.set(folder, [...(groups.get(folder) ?? []), a])
    return folder
  })
  const real = new Set([...groups].filter(([f, g]) => known.includes(f) || isProject(g)).map(([f]) => f))
  return own.flatMap((a, i) => (real.has(at[i]) ? [{ project: projectId(at[i]), title: plain(at[i]), path: a.path!, lines: a.code.trimEnd().split("\n").length, complete: a.complete, at: a.line! }] : []))
}

// ── Modules ─────────────────────────────────────────────────────────────────────

const SCRIPT = /\.(tsx|ts|jsx|js|mjs|cjs)$/
const TRY = ["", ".tsx", ".ts", ".jsx", ".js", ".mjs", ".json", ".css", "/index.tsx", "/index.ts", "/index.jsx", "/index.js"]
const NODE = new Set(["fs", "path", "http", "https", "os", "crypto", "child_process", "net", "stream", "url", "util", "zlib", "events", "buffer", "express", "fastify", "koa", "pg", "mysql2", "mongoose", "dotenv", "cors"])
const isLocal = (s: string) => /^(\.|\/(?!\/)|@\/|~\/)/.test(s)

/** The project's own file an import means. */
export function resolve(from: string, spec: string, files: Files): string | undefined {
  const name = spec.replace(/[?#].*$/, "")
  const starts = name.startsWith("@/") || name.startsWith("~/") ? [`src/${name.slice(2)}`, name.slice(2)] : name.startsWith("/") ? [name.slice(1), `public${name}`] : [`${from.replace(/[^/]*$/, "")}${name}`]
  for (const start of starts) {
    const parts: string[] = []
    for (const s of start.split("/")) {
      if (s === "..") parts.pop()
      else if (s && s !== ".") parts.push(s)
    }
    const base = parts.join("/")
    const found = [...TRY.map((t) => base + t), ...(/\.m?jsx?$/.test(base) ? [base.replace(/\.m?js(x?)$/, ".ts$1"), base.replace(/\.m?jsx?$/, ".tsx")] : [])].find((p) => Object.hasOwn(files, p))
    if (found) return found
  }
}

const STATIC = /((?:^|[\n;}])\s*(?:import|export)\s*(?:[\w*{}\s,$]+?\s*from\s*)?)(["'])([^"'\n]+)\2(\s*(?:with|assert)\s*\{[^}]*\})?/g
const DYNAMIC = /(\bimport\s*\(\s*)(["'])([^"'\n]+)\2/g
const imports = (code: string) => [...code.matchAll(STATIC), ...code.matchAll(DYNAMIC)].map((m) => m[3])
const packageOf = (spec: string) => (spec[0] === "@" ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0])

const parse = (json: string | undefined) => {
  try {
    return JSON.parse(json ?? "{}") as { name?: string; dependencies?: Files; devDependencies?: Files; scripts?: Files }
  } catch {
    return {}
  }
}

const encode = (text: string) => {
  const bytes = new TextEncoder().encode(text)
  let s = ""
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
const data = (type: string, text: string) => `data:${type};base64,${encode(text)}`
const asModule = (code: string) => data("text/javascript", code)

/** The frame has no address of its own to change, so routes are kept in memory. */
const inMemory = (code: string) =>
  code.replace(/(import\s*(?:[\w$]+\s*,\s*)?\{)([^}]*)(\}\s*from\s*["']react-router(?:-dom)?["'])/g, (_, a: string, names: string, b: string) =>
    a + names.replace(/\b(BrowserRouter|HashRouter|createBrowserRouter|createHashRouter)\b(?:\s+as\s+([\w$]+))?/g, (_m, name: string, as?: string) => `${name.startsWith("create") ? "createMemoryRouter" : "MemoryRouter"} as ${as ?? name}`) + b)

// ── Styles ──────────────────────────────────────────────────────────────────────

const V3 = /@tailwind\s+[\w-]+\s*;?/g
const TAILWIND = /@import\s+(?:url\()?["']tailwindcss(?:\/[\w./-]+)?["']\)?[^;\n]*;?/g
const UTILITIES = /class(?:Name)?=[{"'`][^>]*?\b(?:flex|grid|(?:p|m)[xytblr]?-\d|gap-\d|text-(?:xs|sm|base|lg|\d?xl|center)|bg-[a-z]+-\d{2,3}|rounded-(?:md|lg|\d?xl|full)|min-h-screen)\b/

/** Tailwind, when the project says so or its markup is written in it. */
export function usesTailwind(files: Files) {
  const all = Object.entries(files)
  if (all.some(([p, c]) => (p.endsWith(".css") && (c.match(TAILWIND) || c.match(V3))) || /(^|\/)tailwind\.config\.\w+$/.test(p) || (p.endsWith("package.json") && /"(@tailwindcss\/[\w-]+|tailwindcss)"\s*:/.test(c)))) return true
  return !all.some(([p]) => p.endsWith("package.json")) && !all.some(([, c]) => c.includes("cdn.tailwindcss.com") || c.includes("@tailwindcss/browser")) && all.some(([p, c]) => /\.(tsx|jsx)$/.test(p) && UTILITIES.test(c))
}

interface Styles {
  css: string[]
  links: string[]
}
/** A stylesheet with the ones it imports, its pictures inside it. Packages' and other sites' come as links. */
function addStyles(path: string, files: Files, out: Styles, link: (spec: string) => string, seen = new Set<string>()) {
  if (seen.has(path)) return
  seen.add(path)
  const text = files[path]
    .replace(V3, "")
    .replace(TAILWIND, "")
    .replace(/@(?:plugin|config|source)\s[^;]*;/g, "")
    .replace(/@import\s+(?:url\()?\s*["']?([^"')\s;]+)["']?\s*\)?[^;]*;/g, (_, spec: string) => {
      if (/^(https?:)?\/\//.test(spec)) out.links.push(spec)
      else {
        const own = resolve(path, isLocal(spec) ? spec : `./${spec}`, files)
        if (own) addStyles(own, files, out, link, seen)
        else if (isLocal(spec)) throw new Error(`${path} needs ${spec}, which isn't in the project.`)
        else out.links.push(link(spec))
      }
      return ""
    })
    .replace(/url\(\s*["']?([^"')]+)["']?\s*\)/g, (whole, spec: string) => {
      const own = /^(data|https?|blob):|^(\/\/|#)/.test(spec) ? undefined : resolve(path, isLocal(spec) ? spec : `./${spec}`, files)
      return own?.endsWith(".svg") ? `url("${data("image/svg+xml", files[own])}")` : whole
    })
    .replace(/:global\(([^)]*)\)/g, "$1")
  if (text.trim()) out.css.push(text)
}

// ── Preview ─────────────────────────────────────────────────────────────────────

const attr = (tag: string, name: string) => new RegExp(`\\s${name}\\s*=\\s*["']?([^"'\\s>]+)`, "i").exec(tag)?.[1]
const within = (files: Files, entry: Entry) => Object.fromEntries(Object.entries(files).flatMap(([p, c]) => (p.startsWith(entry.root) ? [[p.slice(entry.root.length), c]] : [])))

/** A project as one page. `page` is another of its pages, when a link asked for it. */
export async function projectPreview(all: Files, page?: string): Promise<string> {
  const entry = entryOf(all)
  if (!entry) throw new Error("This project has nothing a browser can open.")
  const files = within(all, entry)
  const own = (p: string | undefined) => (p?.startsWith(entry.root) ? p.slice(entry.root.length) : undefined)
  const pkg = parse(files["package.json"])
  const versions: Files = { ...pkg.devDependencies, ...pkg.dependencies }
  const version = (name: string) => (/^[\^~]?\d[\w.+-]*$/.test(versions[name] ?? "") ? versions[name] : "")
  const react = version("react") || REACT
  const reactDom = version("react-dom") || react
  const remote = (spec: string) => {
    const name = packageOf(spec)
    if (spec.startsWith("node:") || NODE.has(name)) throw new Error(`${spec} needs a server. This preview runs in the browser.`)
    const v = name === "react" ? react : name === "react-dom" ? reactDom : version(name)
    const deps = name === "react" ? "" : `?deps=react@${react}${name === "react-dom" ? "" : `,react-dom@${reactDom}`}${versions.three && name !== "three" && version("three") ? `,three@${version("three")}` : ""}`
    return `https://esm.sh/${name}${v ? `@${v}` : ""}${spec.slice(name.length)}${deps}`
  }
  const styleLink = (spec: string) => remote(spec).replace(/\?.*$/, "")

  const map: Files = {}
  const styles: Styles = { css: [], links: [] }
  const styled = new Set<string>()
  const pictures = Object.keys(files).filter((p) => p.startsWith("public/") && p.endsWith(".svg"))
  const withPictures = (code: string) => pictures.reduce((c, p) => c.replaceAll(new RegExp(`(["'\`(])/${p.slice(7).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=["'\`)])`, "g"), `$1${data("image/svg+xml", files[p])}`), code)

  /** Points a script's imports at the map, and puts what they need in it. */
  const link = async (from: string, code: string) => {
    const to = new Map<string, string>()
    for (const spec of new Set(imports(code))) {
      if (/^(https?:|data:|blob:|app:)/.test(spec)) continue
      if (!isLocal(spec)) {
        map[spec] ??= /\.css$/.test(spec) ? asModule("") : remote(spec)
        if (/\.css$/.test(spec) && !styles.links.includes(styleLink(spec))) styles.links.push(styleLink(spec))
        continue
      }
      const path = resolve(from, spec, files)
      if (!path) throw new Error(`${from} needs ${spec}, which isn't in the project.`)
      const query = /\?(\w+)/.exec(spec)?.[1]
      const key = `app:/${path}${query ? `?${query}` : ""}`
      to.set(spec, key)
      await add(path, key, query)
    }
    const point = (_: string, a: string, q: string, spec: string) => a + q + (to.get(spec) ?? spec) + q
    return code.replace(STATIC, point).replace(DYNAMIC, point)
  }

  const add = async (path: string, key: string, query?: string) => {
    if (map[key] !== undefined) return
    map[key] = "" // now, so two files can import each other
    const text = files[path]
    if (query === "raw") map[key] = asModule(`export default ${JSON.stringify(text)}`)
    else if (path.endsWith(".css")) {
      addStyles(path, files, styles, styleLink, styled)
      map[key] = asModule(/\.module\.css$/.test(path) ? `export default new Proxy({}, { get: (_, k) => (typeof k === "string" ? k : undefined) })` : `export default ""`)
    } else if (path.endsWith(".json")) map[key] = asModule(`export default ${text.trim() || "{}"}`)
    else if (path.endsWith(".svg")) {
      const src = JSON.stringify(data("image/svg+xml", text))
      if (query === "react") {
        map["react/jsx-runtime"] ??= remote("react/jsx-runtime")
        map[key] = asModule(`import { jsx } from "react/jsx-runtime"\nexport default (p) => jsx("img", { alt: "", ...p, src: ${src} })`)
      } else map[key] = asModule(`export default ${src}`)
    } else if (SCRIPT.test(path)) {
      let js: string
      try {
        js = await compile(text, !/\.ts$/.test(path))
      } catch (e) {
        throw new Error(`${path}: ${(e instanceof Error ? e.message : String(e)).replace(/^Error transforming [^:]*:\s*/, "")}`)
      }
      js = withPictures(inMemory(js)).replace(/\bimport\.meta\.env\b/g, `({MODE:"production",DEV:false,PROD:true,SSR:false,BASE_URL:"/"})`)
      map[key] = asModule(`${await link(path, js)}\n//# sourceURL=${key}`)
    } else if (/\.(vue|svelte|astro)$/.test(path)) throw new Error(`The preview can't run ${/\.\w+$/.exec(path)![0]} files.`)
    else map[key] = asModule(`export default ${JSON.stringify(text)}`)
  }

  // the page: one the project has, or an empty one
  const asked = page && resolve(own(entry.html) ?? "index.html", page.replace(/^\//, "./"), files)
  const html = asked && /\.html?$/.test(asked) ? asked : own(entry.html)
  let body = html ? files[html] : ""
  const start: string[] = []
  const tail: string[] = []
  if (html) {
    const need = (src: string) => {
      const path = resolve(html, isLocal(src) ? src : `./${src}`, files)
      if (!path) throw new Error(`${html} needs ${src}, which isn't in the project.`)
      return path
    }
    const outside = (src: string) => /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(src)
    const scripts = [...body.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    for (const [tag, attrs, inside] of scripts) {
      const src = attr(attrs, "src")
      const type = attr(attrs, "type")
      const put = (s: string) => {
        body = body.replace(tag, () => s)
      }
      if (type === "importmap") {
        for (const [k, v] of Object.entries((JSON.parse(inside || "{}").imports ?? {}) as Files)) map[k] ??= v
        put("")
      } else if (src && !outside(src)) {
        const path = need(src)
        // compiled in the page, by the Babel it brought
        if (type === "text/babel") put(`<script type="text/babel">${safe(files[path])}</script>`)
        else if (type === "module" || /\.(tsx?|jsx|mjs)$/.test(path)) {
          put("")
          await add(path, `app:/${path}`)
          start.push(`app:/${path}`)
        } else put(`<script>${safe(withPictures(files[path]))}\n//# sourceURL=app:/${path}</script>`)
      } else if (!src && type === "module") put(`<script type="module">${safe(await link(html, inside))}</script>`)
    }
    for (const [tag] of body.matchAll(/<link\b[^>]*>/gi)) {
      const href = attr(tag, "href")
      if (!href || outside(href)) continue
      if (/stylesheet/i.test(attr(tag, "rel") ?? "")) addStyles(need(href), files, styles, styleLink, styled)
      body = body.replace(tag, "")
    }
    body = withPictures(body)
  }
  const script = own(entry.script)
  const component = own(entry.component)
  // a page that forgot its script still gets the app
  if (!start.length && !/<script\b/i.test(body)) {
    if (script) {
      await add(script, `app:/${script}`)
      start.push(`app:/${script}`)
    } else if (component) {
      await add(component, `app:/${component}`)
      map["react/jsx-runtime"] ??= remote("react/jsx-runtime")
      map["react-dom/client"] ??= remote("react-dom/client")
      map["app:/(start)"] = asModule(`import * as M from "app:/${component}"\nimport { createRoot } from "react-dom/client"\nimport { jsx } from "react/jsx-runtime"\nconst C = M.default ?? M.App ?? Object.values(M).find((x) => typeof x === "function")\ncreateRoot(document.getElementById("root")).render(jsx(C, {}))`)
      start.push("app:/(start)")
    }
  }
  if (!html) {
    const id = script && /getElementById\(\s*["'](\w[\w-]*)["']/.exec(files[script])?.[1]
    body = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="${id || "root"}"></div></body></html>`
  }
  // styles that nothing asked for are still the project's
  if (!styled.size && start.length) for (const p of Object.keys(files)) if (p.endsWith(".css") && !p.endsWith(".module.css")) addStyles(p, files, styles, styleLink, styled)

  const tailwind = usesTailwind(files)
  const css = styles.css.join("\n").replace(/<\/style/gi, "<\\/style")
  const packages = Object.entries(map).filter(([k, v]) => !k.startsWith("app:") && v.startsWith("http"))
  if (start.length)
    // a module that didn't load doesn't say which: ask for each package, and name the one that isn't there
    tail.push(`<script>(async()=>{for(const p of ${JSON.stringify(start)}){try{await import(p)}catch(e){let t=String(e&&e.message||e);if(/Failed to fetch|error loading|Importing a module/i.test(t)){t="Something this app needs didn't load.";for(const [n,u] of ${safe(JSON.stringify(packages))}){const ok=await fetch(u).then(r=>r.ok,()=>false);if(!ok){t=n+" didn't load. Check the package's name, or try again.";break}}}else{const m=/app:\\/([^\\s:()]+):(\\d+)/.exec(e&&e.stack||"");if(m)t=m[1]+":"+m[2]+" "+t}parent.postMessage({jabrodArtifact:"error",text:t.slice(0,600)},"*")}}})()</script>`)
  const head = [
    REPORT,
    `<script>window.process??={env:{NODE_ENV:"production"}}</script>`,
    `<script type="importmap">${safe(JSON.stringify({ imports: map }))}</script>`,
    ...styles.links.map((h) => `<link rel="stylesheet" href="${h.replace(/"/g, "&quot;")}">`),
    tailwind ? `<script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script><style type="text/tailwindcss">@import "tailwindcss";\n${css}</style>` : css && `<style>${css}</style>`,
  ].join("")
  body = /<head[^>]*>/i.test(body) ? body.replace(/<head[^>]*>/i, (h) => h + head) : /<!doctype[^>]*>/i.test(body) ? body.replace(/<!doctype[^>]*>/i, (d) => d + head) : `<!doctype html>${head}${body}`
  const last = tail.join("")
  return last ? (/<\/body>/i.test(body) ? body.replace(/<\/body>/i, () => `${last}</body>`) : body + last) : body
}

// ── The folder ──────────────────────────────────────────────────────────────────

const VERSION: Files = { react: "^19.3.1", "react-dom": "^19.3.1", vite: "^8.4.6", "@vitejs/plugin-react": "^6.4.0", tailwindcss: "^4.3.5", "@tailwindcss/vite": "^4.3.5" }

/** The project's files, with whatever it still needs to start on a computer. */
export function projectFolder(all: Files, name: string): Files {
  const out: Files = { ...all }
  const entry = entryOf(all)
  if (!entry) return out
  const files = within(all, entry)
  const local = (p: string | undefined) => p?.slice(entry.root.length)
  const put = (path: string, text: string) => {
    out[entry.root + path] ??= text
  }
  const packages = new Set<string>()
  for (const [path, code] of Object.entries(files)) {
    if (!SCRIPT.test(path) || /(^|\/)(server|api)\//.test(path) || /\.config\.\w+$/.test(path)) continue
    for (const spec of imports(code)) if (!isLocal(spec) && !/^([a-z]+:)/.test(spec) && !NODE.has(packageOf(spec))) packages.add(packageOf(spec))
  }
  const jsx = Object.keys(files).some((p) => /\.(tsx|jsx)$/.test(p))
  const html = local(entry.html)
  // plain pages open as they are
  if (html && !jsx && !packages.size && !files["package.json"] && !Object.keys(files).some((p) => p.endsWith(".ts"))) return out
  if (jsx) for (const p of ["react", "react-dom"]) packages.add(p)
  const tailwind = usesTailwind(files)
  const given = files["package.json"] !== undefined
  const theirs = given && /"tailwindcss"\s*:/.test(files["package.json"])
  const ourTailwind = tailwind && !theirs && !Object.keys(files).some((p) => /postcss\.config/.test(p))

  // a first script, when only a component was written
  let script = local(entry.script)
  const styles = Object.keys(files).filter((p) => p.endsWith(".css") && !p.endsWith(".module.css"))
  const used = Object.entries(files).some(([p, c]) => (SCRIPT.test(p) && /import\s+["'][^"']+\.css["']/.test(c)) || (p.endsWith(".html") && /\.css["']/.test(c)))
  const needsCss = ourTailwind && !styles.some((p) => files[p].match(TAILWIND) || files[p].match(V3))
  if (!script && entry.component && !(html && /<script\b/i.test(files[html]))) {
    const component = local(entry.component)!
    const code = files[component]
    script = component.startsWith("src/") ? "src/main.jsx" : "main.jsx"
    const from = `./${component.replace(/^src\//, "").replace(/\.\w+$/, "")}`
    const css = used ? [] : styles.map((p) => (p.startsWith("src/") && script!.startsWith("src/") ? `./${p.slice(4)}` : script!.startsWith("src/") ? `../${p}` : `./${p}`))
    put(script, `import { createRoot } from "react-dom/client"\nimport ${/export\s+default/.test(code) ? "App" : "{ App }"} from "${from}"\n${css.map((c) => `import "${c}"\n`).join("")}\ncreateRoot(document.getElementById("root")).render(<App />)\n`)
  }
  if (needsCss) {
    const main = script && entry.root + script
    if (main) {
      put(script!.replace(/[^/]*$/, "tailwind.css"), `@import "tailwindcss";\n`)
      out[main] = `import "./tailwind.css"\n${out[main]}`
    }
  }
  if (ourTailwind)
    for (const p of styles)
      if (files[p].match(V3)) out[entry.root + p] = `@import "tailwindcss";\n${files[p].replace(V3, "").trimStart()}`

  const id = /getElementById\(\s*["'](\w[\w-]*)["']/.exec(out[entry.root + script] ?? "")?.[1] ?? "root"
  if (!html) put("index.html", `<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="utf-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1" />\n    <title>${name.replace(/[<&]/g, "")}</title>\n  </head>\n  <body>\n    <div id="${id}"></div>\n    <script type="module" src="/${script}"></script>\n  </body>\n</html>\n`)
  else if (script && !/<script\b/i.test(files[html])) out[entry.root + html] = files[html].replace(/<\/body>|$/i, (end) => `  <script type="module" src="/${script}"></script>\n${end}`)

  const config = Object.keys(files).some((p) => /^vite\.config\.\w+$/.test(p))
  const alias = Object.values(files).some((c) => /["']@\/[^"']+["']/.test(c))
  const plugins = [...(jsx ? [["react", "@vitejs/plugin-react"]] : []), ...(ourTailwind ? [["tailwindcss", "@tailwindcss/vite"]] : [])]
  if (!config && (plugins.length || alias))
    put("vite.config.js", `${alias ? `import { fileURLToPath } from "node:url"\n` : ""}import { defineConfig } from "vite"\n${plugins.map(([n, p]) => `import ${n} from "${p}"\n`).join("")}\nexport default defineConfig({\n  plugins: [${plugins.map(([n]) => `${n}()`).join(", ")}],\n${alias ? `  resolve: { alias: { "@": fileURLToPath(new URL("./${Object.keys(files).some((p) => p.startsWith("src/")) ? "src" : ""}", import.meta.url)) } },\n` : ""}})\n`)

  // the package: what they wrote, and what is missing from it
  let pkg: ReturnType<typeof parse> & Record<string, unknown> = parse(files["package.json"])
  if (given && !Object.keys(pkg).length) return out
  if (!given) pkg = { name: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "app", private: true, version: "0.1.0", type: "module" }
  const listed: Files = { ...pkg.dependencies, ...pkg.devDependencies }
  const dev = ["vite", ...plugins.map(([, p]) => p), ...(ourTailwind ? ["tailwindcss"] : [])]
  const missing = (list: string[]) => Object.fromEntries(list.filter((p) => !listed[p]).sort().map((p) => [p, VERSION[p] ?? "latest"]))
  // their own setup builds with something else
  const vite = !given || config || listed.vite || !pkg.scripts?.dev
  pkg.scripts = { ...(vite && { dev: "vite", build: "vite build", preview: "vite preview" }), ...pkg.scripts }
  pkg.dependencies = { ...pkg.dependencies, ...missing([...packages].filter((p) => !dev.includes(p))) }
  if (vite) pkg.devDependencies = { ...pkg.devDependencies, ...missing(config && given ? dev.slice(0, 1) : dev) }
  out[`${entry.root}package.json`] = `${JSON.stringify(pkg, null, 2)}\n`
  put(".gitignore", "node_modules\ndist\n.env\n")
  return out
}

/** The project as a .zip with one folder in it. */
export async function projectZip(files: Files, name: string, folder: string): Promise<Blob> {
  const { zipSync, strToU8 } = await import("fflate")
  const packed = zipSync(Object.fromEntries(Object.entries(projectFolder(files, name)).map(([p, c]) => [`${folder}/${p}`, strToU8(c.endsWith("\n") ? c : `${c}\n`)])), { level: 6 })
  return new Blob([packed as Uint8Array<ArrayBuffer>], { type: "application/zip" })
}
