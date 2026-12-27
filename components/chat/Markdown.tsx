"use client"

import { memo, useMemo, useState } from "react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { AppWindow, Check, Copy, FileCode2, FileText, FolderCode, ImageIcon, Presentation, Shapes, SquareTerminal, Table2 } from "lucide-react"
import { artifactOf, type ArtifactView } from "@/lib/artifacts"
import { filesIn } from "@/lib/project"

export function CopyButton({ text, className = "" }: { text: string; className?: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      onClick={() => {
        navigator.clipboard.writeText(text).then(() => {
          setDone(true)
          setTimeout(() => setDone(false), 1400)
        })
      }}
      className={`icon-btn !size-7 ${className}`}
      aria-label="Copy"
      title="Copy"
    >
      {done ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
    </button>
  )
}

function Card({ icon: Icon, title, note, onClick }: { icon: typeof AppWindow; title: string; note?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="my-3 flex w-full max-w-md items-center gap-3 rounded-2xl border border-[var(--line-strong)] bg-paper-2 p-2.5 pr-4 text-left text-ink transition-[background-color,transform] hover:bg-paper-3 active:scale-[0.985]">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-blue/15 text-blue">
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold">{title}</span>
        {note && <span className="block text-[13px] text-[var(--muted)]">{note}</span>}
      </span>
      <span className="text-[13px] font-medium text-blue">Open</span>
    </button>
  )
}

/**
 * A picture from another site loads only when the person asks for it: its address could carry what a
 * connected app or an attached file said to whoever runs that site.
 */
function Picture({ src, alt }: { src?: string; alt?: string }) {
  const [shown, setShown] = useState(false)
  if (!src || !/^(https?:|data:image\/)/i.test(src)) return <>{alt}</>
  // eslint-disable-next-line @next/next/no-img-element
  if (shown || src.startsWith("data:")) return <img src={src} alt={alt ?? ""} referrerPolicy="no-referrer" className="my-3 max-h-[28rem] max-w-full rounded-xl" />
  return (
    <button type="button" className="btn-ghost !h-9 max-w-full" title={src} onClick={() => setShown(true)}>
      <ImageIcon className="size-4 shrink-0" /> <span className="truncate">Show picture from {new URL(src).hostname}</span>
    </button>
  )
}

const VIEW_ICON: Record<ArtifactView, typeof AppWindow> = { html: AppWindow, react: AppWindow, svg: Shapes, script: SquareTerminal, python: SquareTerminal, markdown: FileText, table: Table2, slides: Presentation, project: FolderCode }

/**
 * Chat Markdown. ```prompt blocks are generation prompts the assistant wrote; `renderPrompt` turns
 * them into cards with studio actions. Pages, apps, drawings, programs and long files become cards
 * that open beside the chat (`onOpen`, lib/artifacts.ts). The files of a project share one card, where the first of them is.
 * Other code blocks get a copy button. `folders`: the chat's projects, with spaces between.
 */
export const Markdown = memo(function Markdown({ text, renderPrompt, onOpen, folders = "", paper }: { text: string; folders?: string; /** on a white page: no buttons, lib/print.tsx has the look */ paper?: boolean; renderPrompt?: (prompt: string) => React.ReactNode; /** an artifact by its code, or a project by its id */ onOpen?: (code: string) => void }) {
  const files = useMemo(() => (paper || !onOpen ? [] : filesIn("", text, folders.split(" ").filter(Boolean))), [text, folders, paper, onOpen])
  return (
    <div className={paper ? "doc" : "prose-art"}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer noopener">
              {children}
            </a>
          ),
          img: ({ src, alt }) => <Picture src={typeof src === "string" ? src : undefined} alt={alt} />,
          pre: ({ children }) => <>{children}</>,
          code: ({ className, children, node }) => {
            const lang = /language-([\w-]+)/.exec(className ?? "")?.[1]
            const raw = String(children ?? "")
            const block = Boolean(lang) || raw.includes("\n")
            if (!block) return <code>{children}</code>
            const content = raw.replace(/\n$/, "")
            if (paper) return <pre><code>{content}</code></pre>
            if (lang === "prompt" && renderPrompt) return <>{renderPrompt(content)}</>
            const file = files.find((f) => f.at === node?.position?.start.line)
            if (file && onOpen) {
              const own = files.filter((f) => f.project === file.project)
              if (own[0] !== file) return null
              const count = new Set(own.map((f) => f.path)).size
              return <Card icon={FolderCode} title={file.title} note={`${count} ${count === 1 ? "file" : "files"}`} onClick={() => onOpen(file.project)} />
            }
            const artifact = onOpen && artifactOf(lang ?? "", (node?.data as { meta?: string } | undefined)?.meta ?? "", content)
            if (artifact) {
              const Icon = artifact.view ? VIEW_ICON[artifact.view] : FileCode2
              return <Card icon={Icon} title={artifact.title} onClick={() => onOpen(content)} />
            }
            return (
              <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-ink/[0.04]">
                <div className="flex items-center justify-between border-b border-[var(--line)] px-3 py-1">
                  <span className="label">{lang ?? "text"}</span>
                  <CopyButton text={content} />
                </div>
                <pre className="overflow-x-auto p-3 scroll-thin">
                  <code>{content}</code>
                </pre>
              </div>
            )
          },
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  )
})
