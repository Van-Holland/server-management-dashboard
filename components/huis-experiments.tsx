"use client"

import { useState } from "react"
import { CircleAlert, FlaskConical, Plus } from "lucide-react"
import { ACCENT, ACCENT_CONTAINER, ACCENT_CONTAINER_ON, ACCENT_ON, focusRing, hero, pad, pill, send } from "@/components/huis-shared"
import type { DayStat, Experiment, HuisSnapshot } from "@/lib/huis-types"

/**
 * Experiments (phone first, 2026-11-29). The valves and radiators are turned by hand, so nothing knows which setup ran: you tell the app
 * each evening, and every night cycle (22:00 to 22:00) is scored as gas per degree-day, so a cold night and a mild one compare fairly.
 * It says plainly when there are too few nights to call a winner.
 */

const NEEDED = 4
const euro = new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR" })

const PRESETS: { label: string; name: string; setups: string[] }[] = [
  { label: "Kitchen radiator at night", name: "Kitchen radiator at night", setups: ["Floor only", "Floor + radiator"] },
  { label: "Floor heating at night", name: "Floor heating at night", setups: ["Floor on", "Floor off"] },
]

/** The night cycle that is running now closes at 22:00: today's date before 22:00, tomorrow's after. */
function cycleEnd(now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (now.getHours() >= 22 ? 1 : 0))
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function previousDay(date: string): string {
  const d = new Date(`${date}T12:00:00`)
  d.setDate(d.getDate() - 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

type Result = { id: string; name: string; tagged: number; scored: number; settling: number; score: number | null; euroPerDd: number | null }

function resultsOf(exp: Experiment, days: DayStat[], gasPerM3: number | null): { rows: Result[]; useGas: boolean } {
  const useGas = days.some((d) => d.night?.scoreGas != null)
  const rows = exp.setups.map((s) => {
    const dates = Object.entries(exp.tags).filter(([, id]) => id === s.id).map(([date]) => date)
    // The floor stores heat, so the first night after a switch still carries the old setup: it settles and does not count.
    // Counts only when the night before had the same setup (a missing tag also means we cannot be sure).
    const settled = dates.filter((date) => exp.tags[previousDay(date)] === s.id)
    const scores = settled
      .map((date) => days.find((d) => d.date === date)?.night)
      .map((n) => (n ? (useGas ? n.scoreGas : n.scoreHours) : null))
      .filter((v): v is number => v !== null)
    const score = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null
    return { id: s.id, name: s.name, tagged: dates.length, scored: scores.length, settling: dates.length - settled.length, score, euroPerDd: useGas && score !== null && gasPerM3 !== null ? score * gasPerM3 : null }
  })
  return { rows, useGas }
}

function Verdict({ rows, useGas }: { rows: Result[]; useGas: boolean }) {
  const scored = rows.filter((r) => r.score !== null)
  const ready = rows.every((r) => r.scored >= NEEDED)
  if (ready && scored.length >= 2) {
    const sorted = [...scored].sort((a, b) => (a.score as number) - (b.score as number))
    const best = sorted[0]
    const worst = sorted[sorted.length - 1]
    const pct = Math.round((((worst.score as number) - (best.score as number)) / (worst.score as number)) * 100)
    return (
      <p className="text-sm leading-5 text-muted-foreground">
        <b className="font-medium text-foreground">{best.name} is cheaper</b> by about {pct}% per degree-day over {best.scored} and {worst.scored} nights. Sun, wind and visitors still play a part, so treat it as a good hint, not proof.
      </p>
    )
  }
  const least = Math.min(...rows.map((r) => r.scored))
  return (
    <p className="text-sm leading-5 text-muted-foreground">
      <b className="font-medium text-foreground">Too early to say.</b> Aim for {NEEDED} scored nights per setup (the lowest has {least}). Wind, visitors and sun also move the numbers.
      {useGas ? "" : " Until gas is measured per day, the score is boiler hours per degree-day."}
    </p>
  )
}

function Results({ exp, snapshot }: { exp: Experiment; snapshot: HuisSnapshot }) {
  const { rows, useGas } = resultsOf(exp, snapshot.days, snapshot.gasPerM3)
  const unit = useGas ? "m³ per degree-day" : "boiler hours per degree-day"
  return (
    <>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(rows.length, 2)}, minmax(0, 1fr))` }}>
        {rows.map((r) => (
          <div key={r.id} className="rounded-[20px] bg-card p-3.5">
            <p className="text-[13px] text-muted-foreground">{r.name}</p>
            <p className="mt-1 text-[28px] font-medium leading-8 text-foreground">{r.score !== null ? r.score.toFixed(2) : "—"}</p>
            <p className="text-xs text-muted-foreground">{unit}</p>
            {r.euroPerDd !== null ? <p className="mt-1 text-sm text-foreground">{euro.format(r.euroPerDd)} / degree-day</p> : null}
            <p className="mt-1 text-xs text-muted-foreground">
              {r.scored} scored night{r.scored === 1 ? "" : "s"}
              {r.settling > 0 ? `, ${r.settling} settling (skipped)` : ""}
              {r.tagged - r.settling > r.scored ? `, ${r.tagged - r.settling - r.scored} waiting` : ""}
            </p>
          </div>
        ))}
      </div>
      <div className="flex items-start gap-3 rounded-[20px] bg-card px-4 py-3.5">
        <CircleAlert className="mt-0.5 size-5 shrink-0" style={{ color: ACCENT }} aria-hidden="true" />
        <Verdict rows={rows} useGas={useGas} />
      </div>
    </>
  )
}

function Running({ exp, snapshot, refresh }: { exp: Experiment; snapshot: HuisSnapshot; refresh: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const date = cycleEnd()
  const current = exp.tags[date] ?? null
  const nights = Object.keys(exp.tags).length

  async function post(body: Record<string, unknown>) {
    setBusy(true)
    setError(null)
    const failed = await send("/api/huis/experiments", "POST", { experimentId: exp.id, ...body })
    setBusy(false)
    if (failed) return setError(failed)
    refresh()
  }

  return (
    <>
      <section className={hero} aria-label={exp.name}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium" style={{ color: ACCENT }}>RUNNING · NIGHTS</p>
            <h2 className="mt-0.5 text-lg font-medium text-foreground">{exp.name}</h2>
          </div>
          <span className="inline-flex h-7 shrink-0 items-center rounded-lg border border-[#4A4642] px-3 text-xs text-muted-foreground">{nights} tagged</span>
        </div>
        <p className="mt-3 text-[13px] text-muted-foreground">Which setup is running tonight? You turn the valves, so tell the app.</p>
        <div className="mt-2 flex flex-wrap overflow-hidden rounded-3xl border border-[#4A4642]" role="group" aria-label="Tonight's setup">
          {exp.setups.map((s, i) => (
            <button
              key={s.id}
              type="button"
              disabled={busy}
              aria-pressed={current === s.id}
              onClick={() => post({ action: "tag", date, setupId: s.id })}
              className={`h-12 min-w-[45%] flex-1 text-sm transition-colors ${focusRing} ${i > 0 ? "border-l border-[#4A4642]" : ""} ${current === s.id ? "font-medium" : "text-foreground"}`}
              style={current === s.id ? { background: ACCENT_CONTAINER, color: ACCENT_CONTAINER_ON } : undefined}
            >
              {s.name}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Counts for the night that ends at 22:00 on {new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}.{current ? "" : " Nothing chosen yet: untagged nights are ignored."}</p>
        {error ? <p role="alert" className="mt-2 text-sm text-red-300">{error}</p> : null}
        <p className="mt-3 rounded-2xl bg-secondary px-3 py-2.5 text-xs leading-5 text-muted-foreground">
          Run it in <b className="font-medium text-foreground">blocks of 3 nights</b>: the same setup 3 nights in a row, then switch at 22:00. The first night after a switch is skipped (the floor still holds the old heat), so each block gives 2 scored nights. {NEEDED} scored nights per setup are needed, that is 2 blocks each.
        </p>
      </section>
      <Results exp={exp} snapshot={snapshot} />
      <button type="button" disabled={busy} onClick={() => post({ action: "end" })} className={`self-center rounded-full px-4 py-2 text-[13px] text-muted-foreground hover:text-foreground ${focusRing}`}>
        End this experiment
      </button>
    </>
  )
}

function NewExperiment({ refresh }: { refresh: () => void }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [setups, setSetups] = useState(["", ""])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function create() {
    setBusy(true)
    setError(null)
    const failed = await send("/api/huis/experiments", "POST", { action: "create", name, setups: setups.filter((s) => s.trim()) })
    setBusy(false)
    if (failed) return setError(failed)
    setOpen(false)
    setName("")
    setSetups(["", ""])
    refresh()
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={`${pill} h-14 gap-2.5 self-end rounded-2xl pl-4 ${focusRing}`} style={{ background: ACCENT, color: ACCENT_ON }}>
        <Plus className="size-6" aria-hidden="true" />
        New experiment
      </button>
    )
  }
  const input = `w-full rounded-xl border border-[#4A4642] bg-background px-3 py-2.5 text-sm text-foreground ${focusRing}`
  return (
    <section className={hero} aria-label="New experiment">
      <h2 className="text-lg font-medium text-foreground">New experiment</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button key={p.label} type="button" onClick={() => { setName(p.name); setSetups(p.setups) }} className={`h-8 rounded-lg border border-[#4A4642] px-3 text-[13px] text-foreground ${focusRing}`}>
            {p.label}
          </button>
        ))}
      </div>
      <label className="mt-3 block text-xs text-muted-foreground">
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className={`${input} mt-1`} />
      </label>
      {setups.map((s, i) => (
        <label key={i} className="mt-3 block text-xs text-muted-foreground">
          Setup {i + 1}
          <input value={s} onChange={(e) => setSetups(setups.map((v, j) => (j === i ? e.target.value : v)))} maxLength={40} className={`${input} mt-1`} />
        </label>
      ))}
      {setups.length < 4 ? (
        <button type="button" onClick={() => setSetups([...setups, ""])} className={`mt-3 rounded text-[13px] font-medium ${focusRing}`} style={{ color: ACCENT }}>
          Add a third or fourth setup
        </button>
      ) : null}
      {error ? <p role="alert" className="mt-3 text-sm text-red-300">{error}</p> : null}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" onClick={() => setOpen(false)} className={`h-10 rounded-full px-4 text-sm text-muted-foreground hover:text-foreground ${focusRing}`}>
          Cancel
        </button>
        <button type="button" disabled={busy} onClick={create} className={`${pill} ${focusRing}`} style={{ background: ACCENT, color: ACCENT_ON }}>
          {busy ? "Saving…" : "Start"}
        </button>
      </div>
    </section>
  )
}

export function ExperimentsScreen({ snapshot, refresh }: { snapshot: HuisSnapshot; refresh: () => void }) {
  const running = snapshot.experiments.filter((e) => !e.endedAt)
  const finished = snapshot.experiments.filter((e) => e.endedAt)
  return (
    <div className="flex flex-col gap-3">
      {running.length === 0 ? (
        <section className={hero}>
          <p className="flex items-start gap-3 text-sm leading-5 text-muted-foreground">
            <FlaskConical className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <span>No experiment is running. Start one to compare what two ways of heating cost, corrected for the outside temperature.</span>
          </p>
        </section>
      ) : (
        running.map((e) => <Running key={e.id} exp={e} snapshot={snapshot} refresh={refresh} />)
      )}
      {running.length === 0 ? <NewExperiment refresh={refresh} /> : null}
      {finished.length > 0 ? (
        <>
          <h2 className="mt-2 px-2 text-sm font-medium text-muted-foreground">Finished</h2>
          {finished.map((e) => (
            <section key={e.id} className="flex flex-col gap-2" aria-label={e.name}>
              <p className="px-2 text-sm font-medium text-foreground">{e.name}</p>
              <Results exp={e} snapshot={snapshot} />
            </section>
          ))}
        </>
      ) : null}
    </div>
  )
}
