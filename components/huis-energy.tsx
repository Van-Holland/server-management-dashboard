"use client"

import Link from "next/link"
import { Plug, Settings2 } from "lucide-react"
import { ACCENT, focusRing, hero, tile } from "@/components/huis-shared"
import type { CostBreakdown, HuisSnapshot } from "@/lib/huis-types"

/** The "Energy" screen (phone first, 2026-11-29): cost today and this month, gas and power today, power over 6 hours, gas per hour. */

const euro = new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR" })

function Waiting({ what }: { what: string }) {
  return (
    <p className="flex items-start gap-2 text-sm text-muted-foreground">
      <Plug className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{what} appears here as soon as Home Assistant has the meter.</span>
    </p>
  )
}

function CostHero({ costs }: { costs: HuisSnapshot["costs"] }) {
  if (costs.state === "ok") {
    const t: CostBreakdown = costs.today
    const total = Math.max(0.01, t.gas + t.electricity + t.fixed)
    return (
      <section className={hero} aria-label="Cost today">
        <div className="flex items-baseline justify-between">
          <p className="text-sm text-muted-foreground">Cost today</p>
          <p className="text-xs text-muted-foreground">
            since {new Date(costs.since).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} {euro.format(costs.month.total)}
          </p>
        </div>
        <p className="mt-1 text-[44px] font-normal leading-[48px] tracking-tight text-foreground">{euro.format(t.total)}</p>
        <div className="mt-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={`Today's cost: gas ${euro.format(t.gas)}, power ${euro.format(t.electricity)}, fixed ${euro.format(t.fixed)}`}>
          <div style={{ width: `${(t.gas / total) * 100}%`, background: ACCENT }} />
          <div style={{ width: `${(t.electricity / total) * 100}%`, background: "#C9A88F" }} />
          <div className="grow" style={{ background: "#6B645E" }} />
        </div>
        <p className="mt-2 flex gap-4 text-xs text-muted-foreground">
          <span>Gas {euro.format(t.gas)}</span>
          <span>Power {euro.format(t.electricity)}</span>
          <span>Fixed {euro.format(t.fixed)}</span>
        </p>
        <p className="mt-3 text-xs text-muted-foreground">An estimate from your prices. The yearly discount is settled on the annual bill and is not in here.</p>
      </section>
    )
  }
  return (
    <section className={hero} aria-label="Cost today">
      <p className="text-sm text-muted-foreground">Cost today</p>
      <p className="mt-2 text-sm text-muted-foreground">
        {costs.state === "not-started"
          ? `Costs start on ${new Date(costs.startsOn).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}, when the new contract begins.`
          : costs.state === "no-data"
            ? "The cost needs today's meter readings: it fills in after the first midnight with data."
            : "Add your prices on the Tariffs page to see the cost."}
      </p>
    </section>
  )
}

export function EnergyScreen({ snapshot }: { snapshot: HuisSnapshot }) {
  const e = snapshot.energy
  const hasPower = !!e && !e.missing.includes("power")
  const hasGas = !!e && !e.missing.includes("gas")
  const series = e?.powerSeries ?? []
  const maxW = Math.max(1000, ...series.map((p) => p.w))
  const powerPath = series.map((p, i) => `${i === 0 ? "M" : "L"}${(((360 - p.min) / 360) * 330).toFixed(1)},${(60 - (p.w / maxW) * 56).toFixed(1)}`).join(" ")
  const hours = e?.gasHours ?? []
  const maxM3 = Math.max(0.5, ...hours.map((h) => h.m3))
  const peak = hours.reduce((best, h) => (h.m3 > best.m3 ? h : best), { hour: 0, m3: 0 })

  return (
    <div className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:gap-4">
      <div className="lg:col-span-2">
        <CostHero costs={snapshot.costs} />
      </div>

      <section className="grid grid-cols-2 gap-2 lg:col-span-2 lg:gap-4" aria-label="Used today">
        <div className={tile}>
          <p className="text-xs text-muted-foreground">Gas today</p>
          <p className="mt-0.5 text-2xl font-medium text-foreground">{e && e.todayM3 !== null ? e.todayM3.toFixed(1) : "—"} <span className="text-[13px] font-normal text-muted-foreground">m³</span></p>
        </div>
        <div className={tile}>
          <p className="text-xs text-muted-foreground">Power today</p>
          <p className="mt-0.5 text-2xl font-medium text-foreground">{e && e.todayKwh !== null ? e.todayKwh.toFixed(1) : "—"} <span className="text-[13px] font-normal text-muted-foreground">kWh</span></p>
        </div>
      </section>
      {e && (e.todayM3 === null || e.todayKwh === null) && (hasGas || hasPower) ? (
        <p className="px-2 text-xs text-muted-foreground lg:col-span-2">Today's totals need a reading from midnight. The meter has been connected since 29 Nov at 21:16, so full days start on 30 Nov.</p>
      ) : null}

      <section className="rounded-[20px] bg-card px-3.5 pb-3 pt-3.5" aria-label="Power, last 6 hours">
        <div className="flex items-baseline justify-between">
          <p className="text-sm font-medium text-foreground">Power, last 6 hours</p>
          <p className="text-[13px] text-muted-foreground">{e && e.powerW !== null ? `now ${Math.round(e.powerW)} W` : ""}</p>
        </div>
        {hasPower ? (
          <svg viewBox="0 0 330 64" className="mt-2 h-auto w-full" role="img" aria-label="Power use over the last six hours">
            <line x1="0" x2="330" y1="62" y2="62" stroke="#3A3733" />
            {powerPath ? <path d={powerPath} fill="none" stroke="#E8E1DC" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" /> : null}
          </svg>
        ) : (
          <div className="mt-2"><Waiting what="Your electricity use" /></div>
        )}
      </section>

      <section className="rounded-[20px] bg-card px-3.5 pb-3 pt-3.5" aria-label="Gas per hour">
        <div className="flex items-baseline justify-between">
          <p className="text-sm font-medium text-foreground">Gas per hour</p>
          <p className="text-[13px] text-muted-foreground">{peak.m3 > 0 ? `peak ${peak.m3.toFixed(2)} m³ at ${String(peak.hour).padStart(2, "0")}:00` : ""}</p>
        </div>
        {hasGas ? (
          <svg viewBox="0 0 330 80" className="mt-2 h-auto w-full" role="img" aria-label="Gas use per hour, from midnight">
            <line x1="0" x2="330" y1="64" y2="64" stroke="#3A3733" />
            {hours.map((h) => {
              const bar = Math.max(2, (h.m3 / maxM3) * 58)
              return <rect key={h.hour} x={h.hour * 13.75 + 2} y={64 - bar} width={10} height={bar} rx={3} fill={ACCENT} />
            })}
            {[0, 6, 12, 18].map((h) => (
              <text key={h} x={h * 13.75 + 2} y={78} fontSize="11" fill="#CEC5BE">{String(h).padStart(2, "0")}</text>
            ))}
          </svg>
        ) : (
          <div className="mt-2"><Waiting what="Your gas use" /></div>
        )}
      </section>

      <Link href="/huis/tariffs" className={`flex items-center justify-between rounded-[20px] bg-card px-4 py-3 lg:col-span-2 ${focusRing}`}>
        <span className="text-sm font-medium text-foreground">Tariffs</span>
        <span className="flex items-center gap-1.5 text-[13px] font-medium" style={{ color: ACCENT }}>
          <Settings2 className="size-4" aria-hidden="true" />
          Edit prices
        </span>
      </Link>
    </div>
  )
}
