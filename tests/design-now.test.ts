import { expect, test } from "vitest"
import { appsFor, logoOf, useApps } from "@/lib/apps"
import { asked, designOf } from "@/lib/design-now"
import type { Ask, Step } from "@/lib/store"

const step = (id: string, design: Step["design"], state: Step["state"] = "done"): Step => ({ id, tool: "app", text: "Canva: Edit design", detail: id, state, design })
const save = (state: Ask["state"]): Ask => ({ id: "a", app: "Canva", tool: "Edit Design", args: { transaction_id: "t1", finalize: "commit" }, state })

test("the design shown is the last one worked on, as a draft until it is saved", () => {
  expect(designOf([{ steps: [{ id: "x", tool: "app", text: "Canva: Search designs", state: "done" }] }])).toBeNull()
  // being made: nothing to show yet
  expect(designOf([{ steps: [step("1", {}, "run")] }])).toMatchObject({ key: "", doing: { id: "1" } })
  const edited = { steps: [step("1", { id: "DAone" }), step("2", { id: "DAone", draft: "t1" })] }
  expect(designOf([edited])).toMatchObject({ id: "DAone", draft: "t1", what: "2" })
  expect(designOf([{ ...edited, asks: [save("waiting")] }])?.key).toBe(designOf([edited])?.key)
  const saved = designOf([{ ...edited, asks: [save("done")] }])
  expect(saved).toMatchObject({ id: "DAone", draft: undefined })
  expect(saved?.key).not.toBe(designOf([edited])?.key)
  // a step that failed changes nothing
  expect(designOf([edited, { steps: [step("3", { id: "DAtwo" }, "failed")] }])).toMatchObject({ id: "DAone", doing: undefined })
})

test("an app has its own logo, by its address; others have none", () => {
  expect(logoOf("https://api.canva.com/connect/v1/mcp")).toBe("/apps/canva.webp")
  expect(logoOf("https://mcp.linear.app/mcp")).toBe("/apps/linear.webp")
  expect(logoOf("https://notcanva.com/mcp")).toBeUndefined()
  expect(logoOf("words")).toBeUndefined()
})

test("saving a Canva draft asks in words, and still shows what it would change", () => {
  expect(asked(save("waiting"))).toEqual({ name: "Save the changes", args: {} })
  expect(asked({ tool: "Edit Design", args: { transaction_id: "t", finalize: "commit", user_intent: "New hours", operations: [{ type: "x" }] } })).toEqual({ name: "Save the changes", args: { user_intent: "New hours", operations: [{ type: "x" }] } })
  const other = { tool: "Create issue", args: { finalize: "commit", title: "A" } }
  expect(asked(other)).toEqual({ name: "Create issue", args: other.args })
})

test("only apps that are on, and that the person let go ahead, go with a message as such", () => {
  expect(appsFor([])).toEqual({})
  expect(appsFor([{ id: "a" }])).toEqual({ apps: ["a"] })
  useApps.getState().setGo(["a", "off"], true)
  expect(appsFor([{ id: "a" }, { id: "b" }])).toEqual({ apps: ["a", "b"], goAhead: ["a"] })
  useApps.getState().setGo(["a"], false)
  expect(appsFor([{ id: "a" }])).toEqual({ apps: ["a"] })
})
