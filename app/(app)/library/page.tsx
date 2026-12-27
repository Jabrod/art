"use client"

import { useEffect, useState } from "react"
import type { MediaKind } from "@/lib/board"
import { useApp } from "@/lib/app-state"
import { assetsKey, firstAssets, useKept } from "@/lib/kept"
import { store, type LibraryAsset } from "@/lib/store"
import { Empty } from "@/components/ui/KindArt"
import { Lightbox, MediaCard, type CardAsset } from "@/components/studio/MediaCard"
import { Waiting } from "@/components/studio/StudioPage"
import { Segmented } from "@/components/ui/Segmented"

const TABS: { value: MediaKind | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "image", label: "Images" },
  { value: "video", label: "Videos" },
  { value: "audio", label: "Voice" },
]

export default function LibraryPage() {
  const toast = useApp((s) => s.toast)
  const [tab, setTab] = useState<MediaKind | "all">("all")
  const kind = tab === "all" ? undefined : tab
  const failed = (e: unknown) => {
    setAssets((cur) => cur ?? [])
    toast(e instanceof Error ? e.message : "Couldn't load your Library.", "error")
  }
  const [assets, setAssets] = useKept<LibraryAsset[]>(assetsKey(kind), () => store.listAssets(kind), failed, firstAssets(kind))
  // a page is 60; a last page that came back short means there is no more
  const [end, setEnd] = useState(false)
  const more = !end && assets !== null && assets.length > 0 && assets.length % 60 === 0
  const [view, setView] = useState<CardAsset | null>(null)

  useEffect(() => setEnd(false), [tab])

  const loadMore = async () => {
    try {
      const page = await store.listAssets(kind, assets?.[assets.length - 1]?.createdAt)
      setAssets((cur) => [...(cur ?? []), ...page])
      setEnd(page.length < 60)
    } catch (e) {
      failed(e)
    }
  }

  return (
    <div className="h-full overflow-y-auto scroll-thin">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <h1 className="font-display text-5xl sm:text-6xl">Library</h1>

        <Segmented label="Show" value={tab} onChange={setTab} items={TABS} className="mt-8" />

        {assets === null ? (
          <Waiting />
        ) : assets.length === 0 ? (
          <Empty kind={tab === "all" ? "library" : tab} title="Nothing here yet" />
        ) : (
          <div key={tab} className="fade mt-8 columns-2 gap-3 md:columns-3 lg:columns-4 [&>*]:mb-3 [&>*]:break-inside-avoid">
            {assets.map((a) => (
              <MediaCard key={a.id} asset={a} onOpen={() => setView(a)} />
            ))}
          </div>
        )}
        {more && (
          <div className="mt-6 text-center">
            <button className="btn-ghost" onClick={loadMore}>
              Load more
            </button>
          </div>
        )}
      </div>
      <Lightbox asset={view} onClose={() => setView(null)} />
    </div>
  )
}
