"use client"

import { memo, useState } from "react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { AppWindow, Check, Copy, FileCode2, FileText, Presentation, Shapes, SquareTerminal, Table2 } from "lucide-react"
import { artifactOf, type ArtifactView } from "@/lib/artifacts"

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

const VIEW_ICON: Record<ArtifactView, typeof AppWindow> = { html: AppWindow, react: AppWindow, svg: Shapes, script: SquareTerminal, python: SquareTerminal, markdown: FileText, table: Table2, slides: Presentation }

/**
 * Chat Markdown. ```prompt blocks are generation prompts the assistant wrote; `renderPrompt` turns
 * them into cards with studio actions. Pages, apps, drawings, programs and long files become cards
 * that open beside the chat (`onOpen`, lib/artifacts.ts). Other code blocks get a copy button.
 */
export const Markdown = memo(function Markdown({ text, renderPrompt, onOpen, paper }: { text: string; /** on a white page: no buttons, lib/print.tsx has the look */ paper?: boolean; renderPrompt?: (prompt: string) => React.ReactNode; onOpen?: (code: string) => void }) {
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
          pre: ({ children }) => <>{children}</>,
          code: ({ className, children, node }) => {
            const lang = /language-([\w-]+)/.exec(className ?? "")?.[1]
            const raw = String(children ?? "")
            const block = Boolean(lang) || raw.includes("\n")
            if (!block) return <code>{children}</code>
            const content = raw.replace(/\n$/, "")
            if (paper) return <pre><code>{content}</code></pre>
            if (lang === "prompt" && renderPrompt) return <>{renderPrompt(content)}</>
            const artifact = onOpen && artifactOf(lang ?? "", (node?.data as { meta?: string } | undefined)?.meta ?? "", content)
            if (artifact) {
              const Icon = artifact.view ? VIEW_ICON[artifact.view] : FileCode2
              return (
                <button type="button" onClick={() => onOpen(content)} className="my-3 flex w-full max-w-md items-center gap-3 rounded-2xl border border-[var(--line-strong)] bg-paper-2 p-2.5 pr-4 text-left text-ink transition-[background-color,transform] hover:bg-paper-3 active:scale-[0.985]">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-blue/15 text-blue">
                    <Icon className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{artifact.title}</span>
                  <span className="text-[13px] font-medium text-blue">Open</span>
                </button>
              )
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
