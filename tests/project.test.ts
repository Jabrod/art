import { describe, expect, it } from "vitest"
import { artifactsIn, entryOf, gather, pathOf, placesOf } from "@/lib/artifacts"
import { filesIn, projectFolder, projectPreview, resolve, usesTailwind } from "@/lib/project"

const block = (info: string, code: string) => `\`\`\`${info}\n${code}\n\`\`\`\n\n`
const APP = `import { useState } from "react"\nimport { Row } from "./components/Row"\nexport default function App() {\n  const [n] = useState(1)\n  return <main className="flex p-4"><Row n={n} /></main>\n}`
const ROW = `export function Row({ n }: { n: number }) {\n  return <p>{n}</p>\n}`
const reply = "Here it is.\n\n" + block("tsx tip-splitter/src/App.tsx", APP) + block("tsx tip-splitter/src/components/Row.tsx", ROW)
const decode = (page: string) => {
  const { imports } = JSON.parse(/<script type="importmap">([\s\S]*?)<\/script>/.exec(page)![1]) as { imports: Record<string, string> }
  return Object.fromEntries(Object.entries(imports).map(([k, v]) => [k, v.startsWith("data:") ? Buffer.from(v.split(",")[1], "base64").toString("utf8") : v]))
}

describe("paths", () => {
  it("are read wherever a model puts them", () => {
    for (const [label, meta, code] of [["tsx", " tip/src/A.tsx", ""], ["tsx:tip/src/A.tsx", "", ""], ["tsx", ' title="tip/src/A.tsx"', ""], ["tsx", " filename=tip/src/A.tsx", ""], ["tsx", "", "// tip/src/A.tsx\nx"], ["tip/src/A.tsx", "", ""], ["tsx", " ./tip/src/A.tsx {1,3}", ""]]) expect(pathOf(label, meta, code)).toBe("tip/src/A.tsx")
    for (const [label, meta, code] of [["js", " {1,3}", ""], ["bash", "", "# run\nls"], ["tsx", " ../../etc/x.ts", ""], ["js", " title=Counter", ""]]) expect(pathOf(label, meta, code)).toBeUndefined()
  })
  it("know the project from its own folders, and bare names join the files beside them", () => {
    expect(placesOf(["tip/src/A.tsx", "package.json"]).get("package.json")).toEqual({ folder: "tip", path: "package.json" })
    expect(placesOf(["src/A.tsx"]).get("src/A.tsx")).toEqual({ folder: "", path: "src/A.tsx" })
    expect(placesOf(["app.js", "style.css"]).size).toBe(0)
  })
})

describe("gather", () => {
  const first = artifactsIn("a", reply)
  it("makes one project of a chat's files, with the newest of each", () => {
    const next = artifactsIn("b", block("tsx src/components/Row.tsx", "export const Row = () => null"))
    const [p, ...rest] = gather([...first, ...next])
    expect(rest).toEqual([])
    expect(p).toMatchObject({ id: "project.tip-splitter", title: "Tip splitter", view: "project", runs: true, complete: true, messageId: "b", last: "src/components/Row.tsx" })
    expect(p.files!.map((f) => [f.path, f.key])).toEqual([["src/App.tsx", "project.tip-splitter/src/App.tsx"], ["src/components/Row.tsx", "project.tip-splitter/src/components/Row.tsx@2"]])
    expect(p.files![1].code).toBe("export const Row = () => null")
    expect(gather([...first, ...next], "b")[0].complete).toBe(false)
  })
  it("leaves other artifacts and their names alone", () => {
    const page = artifactsIn("p", block("html", "<!doctype html>\n<title>Hi</title>\n<p>one</p>"))
    expect(gather([...page, ...first]).map((a) => a.id)).toEqual(["0.html", "project.tip-splitter"])
    expect(gather([...first, ...page]).map((a) => a.id)).toEqual(["project.tip-splitter", "1.html"])
  })
  it("doesn't make a project of a piece of someone's code", () => {
    expect(gather(artifactsIn("m", block("ts lib/foo.ts", "const a = 1")))).toEqual([])
  })
  it("a server is a project that isn't run", () => {
    const [p] = gather(artifactsIn("m", block("json shop-api/package.json", `{"name":"shop-api","dependencies":{"express":"^5"}}`) + block("js shop-api/index.js", `import express from "express"\nexpress().listen(3000)`)))
    expect(p).toMatchObject({ id: "project.shop-api", runs: false })
  })
})

it("filesIn lists what a reply writes, while it writes it", () => {
  const files = filesIn("m", reply.slice(0, reply.lastIndexOf("\n```")))
  expect(files.map(({ project, title, path, lines, complete }) => ({ project, title, path, lines, complete }))).toEqual([
    { project: "project.tip-splitter", title: "Tip splitter", path: "src/App.tsx", lines: 6, complete: true },
    { project: "project.tip-splitter", title: "Tip splitter", path: "src/components/Row.tsx", lines: 3, complete: false },
  ])
  expect(filesIn("m", block("tsx src/x.tsx", "x"))).toEqual([])
  expect(filesIn("m", block("tsx src/x.tsx", "x"), ["tip"])[0].project).toBe("project.tip")
})

describe("where a project starts", () => {
  it("finds the page, script or component, in a folder if need be", () => {
    expect(entryOf({ "index.html": "", "src/main.tsx": "createRoot(" })).toMatchObject({ root: "", html: "index.html", script: "src/main.tsx" })
    expect(entryOf({ "client/src/App.tsx": "", "server/index.js": "import express" })).toEqual({ root: "client/", component: "client/src/App.tsx" })
    expect(entryOf({ "templates/index.html": "{{ x }}", "app.py": "" })).toBeNull()
    expect(entryOf({ "package.json": `{"dependencies":{"next":"16"}}`, "app/index.html": "" })).toBeNull()
  })
  it("resolves imports the way a bundler does", () => {
    const f = { "src/lib/a.ts": "", "src/ui/index.tsx": "", "public/logo.svg": "" }
    expect(resolve("src/App.tsx", "./lib/a", f)).toBe("src/lib/a.ts")
    expect(resolve("src/App.tsx", "@/ui", f)).toBe("src/ui/index.tsx")
    expect(resolve("src/ui/index.tsx", "../lib/a.js", f)).toBe("src/lib/a.ts")
    expect(resolve("src/App.tsx", "/logo.svg?react", f)).toBe("public/logo.svg")
    expect(resolve("src/App.tsx", "./none", f)).toBeUndefined()
  })
})

describe("the preview", () => {
  it("maps every file and package", async () => {
    const page = await projectPreview({
      "package.json": `{"dependencies":{"react":"^19.1.0","react-router-dom":"^7.1.0","leaflet":"1.9.4"}}`,
      "src/App.tsx": `import { BrowserRouter as Router, Link } from "react-router-dom"\nimport "leaflet/dist/leaflet.css"\nimport s from "./a.module.css"\nimport data from "./d.json"\nimport logo from "/logo.svg"\nimport "./index.css"\nconst x = import.meta.env.VITE_X\nexport default () => <Router><Link to="/" className={s.a}>{data.n}é{x}<img src={logo} /><img src="/logo.svg" /></Link></Router>`,
      "src/a.module.css": ".a { color: red }",
      "src/index.css": `@import url("https://fonts.example/x.css");\n@import "./more.css";\n.b { top: 0 }`,
      "src/more.css": ".c { left: 0 }",
      "src/d.json": `{"n":1}`,
      "public/logo.svg": "<svg/>",
    })
    const map = decode(page)
    expect(map["app:/src/App.tsx"]).toContain(`MemoryRouter as Router`)
    expect(map["app:/src/App.tsx"]).toContain(`from "app:/src/d.json"`)
    expect(map["app:/src/App.tsx"]).toContain("é")
    expect(map["app:/src/App.tsx"]).not.toContain(`"/logo.svg"`)
    expect(map["react-router-dom"]).toBe("https://esm.sh/react-router-dom@^7.1.0?deps=react@^19.1.0,react-dom@^19.1.0")
    expect(page).toContain(`href="https://esm.sh/leaflet@1.9.4/dist/leaflet.css"`)
    expect(page).toContain(`href="https://fonts.example/x.css"`)
    expect(page).toMatch(/<style>.a \{ color: red \}[\s\S]*\.c \{ left: 0 \}[\s\S]*\.b \{ top: 0 \}/)
  })
  it("takes files that import each other", async () => {
    const map = decode(await projectPreview({ "src/main.ts": `import { a } from "./a"\ndocument.title = a`, "src/a.ts": `import { b } from "./b"\nexport const a = b`, "src/b.ts": `import "./a"\nexport const b = "1"` }))
    expect(map["app:/src/b.ts"]).toContain(`import "app:/src/a.ts"`)
  })
  it("puts a plain site's own files in its pages", async () => {
    const files = { "index.html": `<!doctype html><html><head><link rel="stylesheet" href="css/style.css"></head><body><a href="about.html">About</a><script src="js/app.js"></script></body></html>`, "about.html": "<h1>About</h1>", "css/style.css": "h1 { color: red }", "js/app.js": `console.log("$&")` }
    const page = await projectPreview(files)
    expect(page).toContain("<style>h1 { color: red }</style>")
    expect(page).toContain(`console.log("$&")`)
    expect(page).not.toContain("tailwindcss")
    expect(await projectPreview(files, "about.html")).toContain("<h1>About</h1>")
  })
  it("says which file or package is missing", async () => {
    await expect(projectPreview({ "src/App.tsx": `import x from "./gone"\nexport default x` })).rejects.toThrow("src/App.tsx needs ./gone, which isn't in the project.")
    await expect(projectPreview({ "src/App.tsx": `import x from "node:fs"\nexport default x` })).rejects.toThrow("node:fs needs a server")
    await expect(projectPreview({ "src/App.tsx": `export default () => <p>` })).rejects.toThrow(/^src\/App\.tsx: /)
  })
})

it("every script a preview carries is one a browser can read", async () => {
  const page = await projectPreview({ "src/App.tsx": APP, "src/components/Row.tsx": ROW })
  const scripts = [...page.matchAll(/<script(?![^>]*(?:src|importmap))[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1])
  expect(scripts.length).toBeGreaterThan(2)
  for (const s of scripts) expect(() => new Function(s)).not.toThrow()
})

describe("the folder", () => {
  it("gets what it needs to start", () => {
    const f = projectFolder({ "src/App.tsx": `import { X } from "lucide-react"\nimport { a } from "@/a"\n${APP}`, "src/a.ts": "export const a = 1" }, "Tip splitter")
    const pkg = JSON.parse(f["package.json"])
    expect(pkg).toMatchObject({ name: "tip-splitter", scripts: { dev: "vite" }, dependencies: { react: "^19.3.1", "react-dom": "^19.3.1", "lucide-react": "latest" }, devDependencies: { vite: "^8.4.6", tailwindcss: "^4.3.5" } })
    expect(f["vite.config.js"]).toContain("plugins: [react(), tailwindcss()]")
    expect(f["vite.config.js"]).toContain("fileURLToPath")
    expect(f["src/main.jsx"]).toMatch(/^import "\.\/tailwind\.css"/)
    expect(f["index.html"]).toContain(`src="/src/main.jsx"`)
  })
  it("keeps what they wrote, and leaves servers and plain pages alone", () => {
    const own = { "package.json": `{"name":"x","scripts":{"dev":"vite --open"},"dependencies":{"react":"^18.0.0"}}`, "src/App.jsx": `export default () => <p className="hero" />` }
    const pkg = JSON.parse(projectFolder(own, "X")["package.json"])
    expect(pkg.scripts.dev).toBe("vite --open")
    expect(pkg.dependencies.react).toBe("^18.0.0")
    const site = { "index.html": "<h1>Hi</h1>", "css/a.css": "" }
    expect(projectFolder(site, "X")).toEqual(site)
    expect(usesTailwind(own)).toBe(false)
  })
})
