"use client"

import { useState } from "react"
import { CircleAlert, Clock3, Minus, Plus } from "lucide-react"
import { ACCENT, ACCENT_CONTAINER, ACCENT_CONTAINER_ON, ACCENT_ON, focusRing, hero, pad, pill, send, tile } from "@/components/huis-shared"
import { TodayTab } from "@/components/huis-today"
import { TEMP_MAX, TEMP_MIN, TEMP_STEP } from "@/lib/huis-config"
import { AWAY_MODES, type AwayMode, type HeatingState, type HuisSnapshot } from "@/lib/huis-types"

/**
 * The "Now" screen (phone first, 2026-11-29): the room and its target, a banner when a hand-set number is holding the thermostat,
 * the away mode, three numbers for today, and a small chart of the day. Everything a thumb needs without scrolling.
 */

const euro = new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR" })
const AWAY_LABEL: Record<AwayMode, string> = { Thuis: "Home", "Kort weg": "Short away", "Lang weg": "Long away" }
const AWAY_HELP: Record<AwayMode, string> = {
  Thuis: "",
  "Kort weg": "Holds 16° until you are back.",
  "Lang weg": "Frost protection. The heating restarts 24 hours before you are back.",
}

function toInput(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
function defaultUntil(mode: AwayMode): string {
  const d = new Date()
  if (mode === "Kort weg") d.setHours(d.getHours() + 4, d.getMinutes() < 30 ? 30 : 60, 0, 0)
  else {
    d.setDate(d.getDate() + 3)
    d.setHours(18, 0, 0, 0)
  }
  return toInput(d)
}
function showTime(local: string) {
  return new Date(local.replace(" ", "T")).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
}
const clockOf = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })

function statusOf(h: HeatingState): string {
  if (h.hvacMode === "off") return "Frost protection"
  if (h.action === "heating") return "Heating"
  if (h.action === "idle") return "Idle"
  return "Unknown"
}
function modeText(h: HeatingState) {
  if (h.hvacMode === "off") return "Off (frost protection)"
  if (h.hvacMode === "heat") return "Manual"
  return h.preset ? `Clock program ${h.preset.replace("clock_program_", "")}` : "Automatic"
}

/** A hand-set number (or Manual mode) is holding the thermostat: say so, and offer the way back. */
function holdOf(h: HeatingState): string | null {
  if (h.awayMode !== "Thuis" && h.awayMode !== null) return null
  if (h.hvacMode === "heat") return "The thermostat is in Manual mode, so the program does not run."
  if (h.hvacMode !== "auto" || h.target === null || h.scheduleTarget === null) return null
  if (Math.abs(h.target - h.scheduleTarget) < 0.25) return null
  const next = h.nextAt ? `The program takes over at ${clockOf(h.nextAt)}${h.nextTarget !== null ? ` (${h.nextTarget}°)` : ""}.` : "The program takes over at its next switch."
  return `You set ${h.target.toFixed(1)}°, the program says ${h.scheduleTarget}°. ${next} The early warm-up may not run while this holds.`
}

export function NowScreen({ snapshot, refresh, go }: { snapshot: HuisSnapshot; refresh: () => void; go: (screen: "today" | "energy") => void }) {
  const heating = snapshot.heating
  const [pending, setPending] = useState<number | null>(null)
  const [choice, setChoice] = useState<AwayMode | null>(null)
  const [until, setUntil] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  if (!heating) return null

  const target = pending ?? heating.target
  const off = heating.hvacMode === "off"
  const active: AwayMode = heating.awayMode ?? "Thuis"
  const shown = choice ?? active
  const hold = holdOf(heating)

  async function step(delta: number) {
    if (target === null) return
    const next = Math.min(TEMP_MAX, Math.max(TEMP_MIN, Math.round((target + delta) / TEMP_STEP) * TEMP_STEP))
    setPending(next)
    setError(null)
    const failed = await send("/api/huis/temperature", "POST", { temperature: next })
    if (failed) setError(failed)
    // The thermostat answers through Remeha's cloud, so it takes a moment before the new target shows.
    window.setTimeout(() => {
      setPending(null)
      refresh()
    }, 2500)
  }
  async function backToProgram() {
    setBusy(true)
    setError(null)
    const failed = await send("/api/huis/program", "POST", {})
    setBusy(false)
    if (failed) return setError(failed)
    window.setTimeout(refresh, 2500)
  }
  async function apply(mode: AwayMode, when: string | null) {
    setBusy(true)
    setError(null)
    const failed = await send("/api/huis/away", "POST", { mode, until: when })
    setBusy(false)
    if (failed) return setError(failed)
    setChoice(null)
    window.setTimeout(refresh, 2000)
  }
  function pick(mode: AwayMode) {
    setError(null)
    if (mode === "Thuis") {
      setChoice(null)
      if (active !== "Thuis") void apply("Thuis", null)
      return
    }
    setChoice(mode)
    setUntil(defaultUntil(mode))
  }

  const e = snapshot.energy
  const costToday = snapshot.costs.state === "ok" ? euro.format(snapshot.costs.today.total) : "—"

  return (
    // Phone: one column. Wide screen: controls on the left, the day's curve on the right, as big as it can be.
    <div className="flex flex-col gap-3 lg:grid lg:grid-cols-12 lg:items-start lg:gap-4">
      <div className="flex flex-col gap-3 lg:col-span-5">
      <section className={hero} aria-label="Heating">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm text-muted-foreground">Room</p>
            <p className="text-[64px] font-normal leading-[68px] tracking-tight text-foreground lg:text-[88px] lg:leading-[92px]">{heating.roomTemp !== null ? `${heating.roomTemp.toFixed(1)}°` : "—"}</p>
          </div>
          <div className="flex flex-col items-end gap-1.5 pt-1">
            <span className={`inline-flex h-8 items-center rounded-lg border px-3.5 text-sm font-medium ${heating.action === "heating" ? "border-transparent text-[#4B2600]" : "border-[#4A4642] text-foreground"}`} style={heating.action === "heating" ? { background: ACCENT } : undefined}>
              {statusOf(heating)}
            </span>
            <span className="text-xs text-muted-foreground">{snapshot.outsideNow !== null ? `Outside ${snapshot.outsideNow.toFixed(1)}°` : modeText(heating)}</span>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between">
          <button type="button" onClick={() => step(-TEMP_STEP)} disabled={off || target === null} aria-label="Lower the target by half a degree" className={`flex size-14 items-center justify-center rounded-full bg-secondary text-foreground disabled:opacity-40 ${focusRing}`}>
            <Minus className="size-6" aria-hidden="true" />
          </button>
          <p className="text-center">
            <span className="block text-xs text-muted-foreground">Target · {modeText(heating)}</span>
            <span className="text-[32px] font-medium leading-9 text-foreground">{target !== null ? `${target.toFixed(1)}°` : "—"}</span>
          </p>
          <button type="button" onClick={() => step(TEMP_STEP)} disabled={off || target === null} aria-label="Raise the target by half a degree" className={`flex size-14 items-center justify-center rounded-full disabled:opacity-40 ${focusRing}`} style={{ background: ACCENT, color: ACCENT_ON }}>
            <Plus className="size-6" aria-hidden="true" />
          </button>
        </div>
        {heating.nextAt && heating.nextTarget !== null && !hold ? (
          <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
            <Clock3 className="size-3.5" aria-hidden="true" />
            Next: {clockOf(heating.nextAt)} → {heating.nextTarget}°
          </p>
        ) : null}
      </section>

      {hold ? (
        <section className="flex flex-col gap-2.5 rounded-[20px] p-4" style={{ background: ACCENT_CONTAINER }} aria-label="A hand-set number is holding the thermostat">
          <p className="flex items-start gap-3 text-sm leading-5" style={{ color: ACCENT_CONTAINER_ON }}>
            <Clock3 className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <span>{hold}</span>
          </p>
          <div className="flex justify-end">
            <button type="button" disabled={busy} onClick={backToProgram} className={`${pill} ${focusRing}`} style={{ background: ACCENT, color: ACCENT_ON }}>
              {busy ? "Sending…" : "Back to program"}
            </button>
          </div>
        </section>
      ) : null}

      <section aria-label="Away mode">
        <div className="flex h-12 overflow-hidden rounded-full border border-[#4A4642]" role="group" aria-label="Away mode">
          {AWAY_MODES.map((mode, i) => (
            <button
              key={mode}
              type="button"
              disabled={busy}
              onClick={() => pick(mode)}
              aria-pressed={shown === mode}
              className={`flex-1 text-sm transition-colors ${focusRing} ${i > 0 ? "border-l border-[#4A4642]" : ""} ${shown === mode ? "font-medium" : "text-foreground"}`}
              style={shown === mode ? { background: ACCENT_CONTAINER, color: ACCENT_CONTAINER_ON } : undefined}
            >
              {AWAY_LABEL[mode]}
            </button>
          ))}
        </div>
        {AWAY_HELP[shown] ? <p className="mt-2 px-2 text-xs text-muted-foreground">{AWAY_HELP[shown]}</p> : null}
        {active !== "Thuis" && !choice && heating.awayUntil ? <p className="mt-2 px-2 text-sm text-foreground">Back on {showTime(heating.awayUntil)}</p> : null}
        {choice ? (
          <div className="mt-3 flex flex-wrap items-end gap-2 px-1">
            <label className="text-xs text-muted-foreground">
              Back on
              <input type="datetime-local" value={until} onChange={(ev) => setUntil(ev.target.value)} className={`mt-1 block rounded-xl border border-[#4A4642] bg-background px-3 py-2 text-sm text-foreground ${focusRing}`} />
            </label>
            <button type="button" disabled={busy} onClick={() => apply(choice, until)} className={`${pill} ${focusRing}`} style={{ background: ACCENT, color: ACCENT_ON }}>
              {busy ? "Saving…" : "Set away mode"}
            </button>
            <button type="button" onClick={() => setChoice(null)} className={`h-10 rounded-full px-3 text-sm text-muted-foreground hover:text-foreground ${focusRing}`}>
              Cancel
            </button>
          </div>
        ) : null}
      </section>

      {error ? (
        <p role="alert" className="flex items-center gap-2 px-2 text-sm text-red-300">
          <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : null}

      <section className="grid grid-cols-3 gap-2" aria-label="Energy today">
        <button type="button" onClick={() => go("energy")} className={`${tile} text-left ${focusRing}`}>
          <p className="text-xs text-muted-foreground">Power</p>
          <p className="mt-0.5 text-[22px] font-medium text-foreground">{e && e.powerW !== null ? Math.round(e.powerW) : "—"} <span className="text-[13px] font-normal text-muted-foreground">W</span></p>
        </button>
        <button type="button" onClick={() => go("energy")} className={`${tile} text-left ${focusRing}`}>
          <p className="text-xs text-muted-foreground">Gas today</p>
          <p className="mt-0.5 text-[22px] font-medium text-foreground">{e && e.todayM3 !== null ? e.todayM3.toFixed(1) : "—"} <span className="text-[13px] font-normal text-muted-foreground">m³</span></p>
        </button>
        <button type="button" onClick={() => go("energy")} className={`${tile} text-left ${focusRing}`}>
          <p className="text-xs text-muted-foreground">Cost today</p>
          <p className="mt-0.5 text-[22px] font-medium text-foreground">{costToday}</p>
        </button>
      </section>

      </div>

      <div className="lg:col-span-7">
        <MiniDay snapshot={snapshot} go={go} />
        <section className="hidden rounded-[28px] bg-card p-5 lg:block" aria-label="Today in detail">
          <TodayTab snapshot={snapshot} />
        </section>
      </div>
    </div>
  )
}

function MiniDay({ snapshot, go }: { snapshot: HuisSnapshot; go: (s: "today") => void }) {
  const { day } = snapshot
  const rooms = day.points.map((p) => p.room).filter((v): v is number => v !== null)
  if (rooms.length < 2) return null
  const lo = Math.floor(Math.min(14, ...rooms) - 1)
  const hi = Math.ceil(Math.max(22, ...rooms) + 1)
  const W = 358
  const H = 64
  const x = (min: number) => (min / 1440) * W
  const y = (t: number) => 4 + (1 - (t - lo) / (hi - lo)) * (H - 8)
  const line = (key: "room" | "target", stepped = false) => {
    let d = ""
    let prev: number | null = null
    for (const p of day.points) {
      const v = p[key]
      if (v === null) continue
      const px = x(p.min).toFixed(1)
      if (!d) d = `M${px},${y(v).toFixed(1)}`
      else if (stepped && prev !== null) d += ` L${px},${y(prev).toFixed(1)} L${px},${y(v).toFixed(1)}`
      else d += ` L${px},${y(v).toFixed(1)}`
      prev = v
    }
    return d
  }
  return (
    <section className="rounded-[20px] bg-card px-3.5 pb-3 pt-3 lg:hidden" aria-label="Today at a glance">
      <div className="flex items-baseline justify-between">
        <p className="text-sm font-medium text-foreground">Today</p>
        <button type="button" onClick={() => go("today")} className={`rounded text-[13px] font-medium ${focusRing}`} style={{ color: ACCENT }}>
          Details
        </button>
      </div>
      <svg viewBox={`0 0 ${W} ${H + 12}`} className="mt-1 h-auto w-full" role="img" aria-label="Room temperature today, the target, and when the boiler ran">
        {day.boiler.map((b) => (
          <rect key={b.from} x={x(b.from)} y={H + 2} width={Math.max(2, x(b.to) - x(b.from))} height={7} rx={3.5} fill={ACCENT} />
        ))}
        <path d={line("target", true)} fill="none" stroke="#CEC5BE" strokeWidth={1.4} strokeDasharray="5 4" />
        <path d={line("room")} fill="none" stroke="#E8E1DC" strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />
        <line x1={x(day.nowMin)} x2={x(day.nowMin)} y1={2} y2={H + 9} stroke="#E8E1DC" strokeWidth={1} />
      </svg>
    </section>
  )
}
