"use client"

import { useEffect, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { ACCENT, ACCENT_CONTAINER, ACCENT_CONTAINER_ON, focusRing, hoursText, pad } from "@/components/huis-shared"
import { TodayTab } from "@/components/huis-today"
import type { DayDetail, DayStat, HuisSnapshot } from "@/lib/huis-types"

/**
 * The Today screen with history (2026-11-29): arrows to walk back through the days, and a "2 weeks" list with one bar per day.
 * Past days come from the dashboard's own files (/api/huis/day), so they stay after Home Assistant has forgotten them.
 */

const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const shift = (date: string, days: number) => {
  const d = new Date(`${date}T12:00:00`)
  d.setDate(d.getDate() + days)
  return key(d)
}
const nice = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })

type Past = { detail: DayDetail; prev: DayDetail | null; stats: DayStat[] }

export function DaysScreen({ snapshot }: { snapshot: HuisSnapshot }) {
  const today = key(new Date(snapshot.nowIso))
  const [mode, setMode] = useState<"day" | "range">("day")
  const [date, setDate] = useState(today)
  const [past, setPast] = useState<Past | null>(null)
  const [state, setState] = useState<"idle" | "loading" | "missing">("idle")
  const first = snapshot.days[0]?.date ?? today

  useEffect(() => {
    if (date === today) {
      setPast(null)
      setState("idle")
      return
    }
    let cancelled = false
    setState("loading")
    fetch(`/api/huis/day?date=${date}`, { cache: "no-store" })
      .then(async (response) => {
        if (cancelled) return
        if (!response.ok) {
          setPast(null)
          setState("missing")
          return
        }
        setPast((await response.json()) as Past)
        setState("idle")
      })
      .catch(() => {
        if (!cancelled) setState("missing")
      })
    return () => {
      cancelled = true
    }
  }, [date, today])

  const label = date === today ? "Today" : date === shift(today, -1) ? "Yesterday" : nice(date)
  const pseudo: HuisSnapshot | null = past ? { ...snapshot, day: past.detail, yesterday: past.prev, days: past.stats, outsideNow: null } : null

  return (
    <section className="rounded-[28px] bg-card p-4" aria-label="Days">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div role="group" aria-label="Day" className="flex items-center">
          <button type="button" onClick={() => setDate(shift(date, -1))} disabled={date <= first || mode === "range"} aria-label="Previous day" className={`flex size-10 items-center justify-center rounded-full disabled:opacity-30 ${focusRing}`}>
            <ChevronLeft className="size-6" aria-hidden="true" />
          </button>
          <div className="min-w-24 text-center">
            <p className="text-sm font-medium text-foreground">{mode === "range" ? "Last 2 weeks" : label}</p>
            {mode === "day" && date !== today && date !== shift(today, -1) ? null : mode === "day" ? <p className="text-xs text-muted-foreground">{nice(date)}</p> : null}
          </div>
          <button type="button" onClick={() => setDate(shift(date, 1))} disabled={date >= today || mode === "range"} aria-label="Next day" className={`flex size-10 items-center justify-center rounded-full disabled:opacity-30 ${focusRing}`}>
            <ChevronRight className="size-6" aria-hidden="true" />
          </button>
        </div>
        <div role="group" aria-label="View" className="flex h-9 overflow-hidden rounded-full border border-[#4A4642]">
          {(["day", "range"] as const).map((m, i) => (
            <button key={m} type="button" onClick={() => setMode(m)} aria-pressed={mode === m} className={`whitespace-nowrap px-3.5 text-[13px] ${focusRing} ${i > 0 ? "border-l border-[#4A4642]" : ""} ${mode === m ? "font-medium" : "text-foreground"}`} style={mode === m ? { background: ACCENT_CONTAINER, color: ACCENT_CONTAINER_ON } : undefined}>
              {m === "day" ? "Day" : "2 weeks"}
            </button>
          ))}
        </div>
      </div>

      {mode === "range" ? (
        <RangeList days={snapshot.days} today={today} pick={(d) => { setDate(d); setMode("day") }} />
      ) : date === today ? (
        <TodayTab snapshot={snapshot} />
      ) : pseudo ? (
        <TodayTab snapshot={pseudo} past />
      ) : (
        <p className="py-8 text-center text-sm text-muted-foreground">{state === "loading" ? "Loading…" : "No saved detail for this day. The dashboard only keeps the days it has watched from start to end."}</p>
      )}
    </section>
  )
}

/** One row per day, newest first: a bar for the gas (or boiler hours before gas was measured), and the outside temperature. */
function RangeList({ days, today, pick }: { days: DayStat[]; today: string; pick: (date: string) => void }) {
  const list = [...days].slice(-14).reverse()
  const useGas = list.some((d) => d.gasM3 !== null)
  const value = (d: DayStat) => (useGas ? d.gasM3 : d.boilerMin / 60)
  const max = Math.max(0.1, ...list.map((d) => value(d) ?? 0))
  if (list.length === 0) return <p className="py-8 text-center text-sm text-muted-foreground">No days yet.</p>
  return (
    <div>
      <p className="mb-2 px-1 text-xs text-muted-foreground">{useGas ? "Gas per day (m³)" : "Boiler time per day"} and the average outside temperature. Tap a day to open it.</p>
      <ul className="flex flex-col gap-1">
        {list.map((d) => {
          const v = value(d)
          return (
            <li key={d.date}>
              <button type="button" onClick={() => pick(d.date)} className={`grid w-full grid-cols-[5.5rem_1fr_4.5rem_2.75rem] items-center gap-2 rounded-xl px-1.5 py-2 text-left hover:bg-secondary ${focusRing}`}>
                <span className="whitespace-nowrap text-[13px] text-foreground">{d.date === today ? "Today" : nice(d.date)}</span>
                <span className="h-3 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                  <span className="block h-full rounded-full" style={{ width: `${v === null ? 0 : Math.max(2, (v / max) * 100)}%`, background: ACCENT, opacity: d.partial ? 0.55 : 1 }} />
                </span>
                <span className="text-right text-[13px] tabular-nums text-foreground">{v === null ? "—" : useGas ? `${v.toFixed(1)} m³` : hoursText(Math.round(v * 60))}</span>
                <span className="text-right text-xs tabular-nums text-muted-foreground">{d.outsideAvg !== null ? `${d.outsideAvg.toFixed(1)}°` : "—"}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
