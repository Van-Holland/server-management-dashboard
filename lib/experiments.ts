import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import path from "node:path"
import type { Experiment } from "@/lib/huis-types"

/**
 * Experiments (added 2026-11-29): compare setups such as "floor only" against "floor plus kitchen radiator". The valves are turned by hand,
 * so nothing measures which setup ran: Matthijs tags each night cycle (22:00 to 22:00) with it, and the page scores the gas per degree-day.
 * One small JSON file next to the tariffs (HUIS_DATA_DIR; /huis-data in the container, mounted from /home/matt/huis-data).
 */

const dir = () => process.env.HUIS_DATA_DIR ?? (process.env.NODE_ENV === "production" ? "/huis-data" : path.join(process.cwd(), ".huis-data"))
const file = () => path.join(dir(), "experiments.json")

const DATE = /^\d{4}-\d{2}-\d{2}$/
const ID = /^[a-z0-9-]{1,40}$/
const cleanName = (v: unknown, max = 60) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "")
const slug = (v: string, taken: Set<string>) => {
  const base = v.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30) || "x"
  let id = base
  for (let i = 2; taken.has(id); i++) id = `${base}-${i}`
  return id
}

function parse(input: unknown): Experiment[] {
  if (!Array.isArray(input)) return []
  const out: Experiment[] = []
  for (const raw of input.slice(0, 40)) {
    const e = raw as Partial<Experiment>
    if (typeof e?.id !== "string" || !ID.test(e.id) || !Array.isArray(e.setups)) continue
    const setups = e.setups.filter((s) => typeof s?.id === "string" && ID.test(s.id) && typeof s?.name === "string").map((s) => ({ id: s.id, name: cleanName(s.name) }))
    if (setups.length < 2) continue
    const tags: Record<string, string> = {}
    for (const [date, setup] of Object.entries(e.tags ?? {})) if (DATE.test(date) && setups.some((s) => s.id === setup)) tags[date] = setup
    out.push({ id: e.id, name: cleanName(e.name), setups, startedAt: typeof e.startedAt === "string" ? e.startedAt : "", endedAt: typeof e.endedAt === "string" ? e.endedAt : null, tags })
  }
  return out
}

export async function readExperiments(): Promise<Experiment[]> {
  try {
    return parse(JSON.parse(await readFile(file(), "utf8")))
  } catch {
    return []
  }
}

async function write(list: Experiment[]): Promise<void> {
  await mkdir(dir(), { recursive: true })
  const tmp = `${file()}.tmp`
  await writeFile(tmp, JSON.stringify(list, null, 2) + "\n", "utf8")
  await rename(tmp, file()) // a half-written file never replaces the good one
}

export type ExperimentAction =
  | { action: "create"; name: unknown; setups: unknown }
  | { action: "tag"; experimentId: unknown; date: unknown; setupId: unknown }
  | { action: "end"; experimentId: unknown }

/** Applies one change and returns the new list, or an error message for the browser. */
export async function changeExperiments(change: ExperimentAction, now = new Date()): Promise<{ ok: true; experiments: Experiment[] } | { ok: false; error: string }> {
  const list = await readExperiments()
  if (change.action === "create") {
    const name = cleanName(change.name)
    const names = Array.isArray(change.setups) ? change.setups.map((s) => cleanName(s, 40)).filter(Boolean) : []
    if (!name) return { ok: false, error: "Give the experiment a name." }
    if (names.length < 2 || names.length > 4) return { ok: false, error: "Give 2 to 4 setups to compare." }
    if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) return { ok: false, error: "Two setups have the same name." }
    if (list.filter((e) => !e.endedAt).length >= 1) return { ok: false, error: "End the running experiment first: one at a time keeps the nights clean." }
    const taken = new Set<string>()
    const setups = names.map((n) => {
      const id = slug(n, taken)
      taken.add(id)
      return { id, name: n }
    })
    const id = slug(name, new Set(list.map((e) => e.id)))
    list.push({ id, name, setups, startedAt: now.toISOString(), endedAt: null, tags: {} })
  } else {
    const e = list.find((x) => x.id === change.experimentId)
    if (!e) return { ok: false, error: "That experiment does not exist." }
    if (change.action === "tag") {
      if (e.endedAt) return { ok: false, error: "That experiment has ended." }
      if (typeof change.date !== "string" || !DATE.test(change.date) || Number.isNaN(Date.parse(change.date))) return { ok: false, error: "That date is not valid." }
      if (!e.setups.some((s) => s.id === change.setupId)) return { ok: false, error: "That setup does not exist." }
      e.tags[change.date] = change.setupId as string
    } else if (change.action === "end") {
      e.endedAt = e.endedAt ?? now.toISOString()
    } else {
      return { ok: false, error: "Unknown action." }
    }
  }
  try {
    await write(list)
  } catch {
    return { ok: false, error: "The experiment could not be saved on the server." }
  }
  return { ok: true, experiments: list }
}

/** Made-up experiment for the demo page: a few tagged nights so the comparison has something to show. */
export function demoExperiments(now = new Date()): Experiment[] {
  const day = (back: number) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
  }
  return [
    {
      id: "kitchen-radiator",
      name: "Kitchen radiator at night",
      setups: [
        { id: "floor-only", name: "Floor only" },
        { id: "floor-radiator", name: "Floor + radiator" },
      ],
      startedAt: now.toISOString(),
      endedAt: null,
      tags: { [day(5)]: "floor-only", [day(4)]: "floor-radiator", [day(3)]: "floor-only", [day(2)]: "floor-radiator", [day(1)]: "floor-only" },
    },
  ]
}
