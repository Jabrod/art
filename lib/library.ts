"use client"

/** What happens to the person's files, told to every screen that shows them. */
import { useEffect, useRef } from "react"
import { uploadProblem, type AssetRef } from "@/lib/board"
import { useApp } from "@/lib/app-state"
import { revise } from "@/lib/kept"
import { probeFile } from "@/lib/media"
import { store, type AssetChange, type LibraryAsset } from "@/lib/store"

export interface News {
  added?: LibraryAsset[]
  changed?: LibraryAsset[]
  gone?: string[]
}

const ears = new Set<(n: News) => void>()

/** A list of files after some news. `takes`: which new or changed files belong on it. */
export function after(list: LibraryAsset[], n: News, takes: (a: LibraryAsset) => boolean = () => true): LibraryAsset[] {
  const changed = new Map(n.changed?.map((a) => [a.id, a]))
  const gone = new Set(n.gone)
  const have = new Set(list.map((a) => a.id))
  const added = (n.added ?? []).filter((a) => !have.has(a.id) && takes(a))
  return [...added, ...list.map((a) => changed.get(a.id) ?? a).filter((a) => !gone.has(a.id) && takes(a))]
}

export function tell(n: News) {
  revise<LibraryAsset[]>("assets:", (list) => (Array.isArray(list) ? after(list, { ...n, added: undefined }, (a) => !a.deletedAt) : list))
  for (const ear of ears) ear(n)
}

export function useNews(on: (n: News) => void) {
  const last = useRef(on)
  last.current = on
  useEffect(() => {
    const ear = (n: News) => last.current(n)
    ears.add(ear)
    return () => void ears.delete(ear)
  }, [])
}

const say = (e: unknown, otherwise: string) => useApp.getState().toast(e instanceof Error ? e.message : otherwise, "error")

/** Changes files at once on screen, then on the server; puts them back if that fails. */
export async function change(assets: LibraryAsset[], what: AssetChange) {
  const { deleted, folder, favourite, ...rest } = what
  tell({
    changed: assets.map((a) => ({
      ...a,
      ...rest,
      ...(favourite !== undefined && { favourite: favourite || undefined }),
      ...(folder !== undefined && { folder: folder ?? undefined }),
      ...(deleted !== undefined && { deletedAt: deleted ? new Date().toISOString() : undefined }),
    })),
  })
  try {
    tell({ changed: await store.changeAssets(assets.map((a) => a.id), what) })
    return true
  } catch (e) {
    // back as they were; one that left a list returns to it
    tell({ changed: assets, added: assets })
    say(e, "That couldn't be saved. Try again.")
    return false
  }
}

export async function removeForGood(assets: LibraryAsset[]) {
  try {
    tell({ gone: await store.removeAssets(assets.map((a) => a.id)) })
  } catch (e) {
    say(e, "Those couldn't be deleted. Try again.")
  }
}

/** Uploads files, one after another, and says what couldn't go. */
export async function uploadAll(files: File[], onAt?: (done: number) => void): Promise<LibraryAsset[]> {
  const out: LibraryAsset[] = []
  for (const [i, file] of files.entries()) {
    onAt?.(i)
    const problem = uploadProblem(file)
    if (problem) {
      useApp.getState().toast(problem, "error")
      continue
    }
    try {
      const asset = asLibrary(await store.upload(file, null, await probeFile(file), (p) => onAt?.(i + p)))
      out.push(asset)
      tell({ added: [asset] })
    } catch (e) {
      say(e, `Couldn't upload ${file.name}. Try again.`)
    }
  }
  onAt?.(files.length)
  return out
}

/** An asset from anywhere, as the Library has it. */
export const asLibrary = (a: AssetRef & Partial<LibraryAsset>): LibraryAsset => ({ source: "upload", createdAt: new Date().toISOString(), ...a })
