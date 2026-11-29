"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { ArrowLeft, CalendarDays, ChevronRight, CircleAlert, FlaskConical, Menu, Moon, Settings2, SlidersHorizontal, Thermometer, TrendingUp, Zap } from "lucide-react"
import { ACCENT, ACCENT_CONTAINER, ACCENT_CONTAINER_ON, focusRing, m3Vars } from "@/components/huis-shared"
import { EnergyScreen } from "@/components/huis-energy"
import { ExperimentsScreen } from "@/components/huis-experiments"
import { NowScreen } from "@/components/huis-now"
import { PlanTab } from "@/components/huis-plan"
import { TestTab } from "@/components/huis-test"
import { DaysScreen } from "@/components/huis-days"
import { WeekTab } from "@/components/huis-week"
import type { HuisSnapshot } from "@/lib/huis-types"

/**
 * The Heating and energy page, phone first (redesigned 2026-11-29, Material 3 dark): an app bar, one screen at a time and a bottom
 * navigation with four places: Now, Today, Energy and More (Experiments, Week, Night test, Plan, Tariffs). It asks /api/huis every 10 seconds.
 * The look comes from theme variables set on the wrapper (m3Vars), so the older tabs inside More follow it without being rewritten.
 */

type Screen = "now" | "today" | "energy" | "more"
type Sub = "experiments" | "week" | "test" | "plan"
const SCREENS: Screen[] = ["now", "today", "energy", "more"]
const SUBS: Sub[] = ["experiments", "week", "test", "plan"]
const TITLES: Record<Screen | Sub, string> = { now: "Heating", today: "Today", energy: "Energy", more: "More", experiments: "Experiments", week: "Week", test: "Night test", plan: "Plan" }

const NAV: { id: Screen; label: string; Icon: typeof Thermometer }[] = [
  { id: "now", label: "Now", Icon: Thermometer },
  { id: "today", label: "Today", Icon: TrendingUp },
  { id: "energy", label: "Energy", Icon: Zap },
  { id: "more", label: "More", Icon: Menu },
]

const MORE_ROWS: { id: Sub; label: string; hint: string; Icon: typeof Thermometer }[] = [
  { id: "experiments", label: "Experiments", hint: "Compare setups on gas and cost", Icon: FlaskConical },
  { id: "week", label: "Week", hint: "Boiler time and score per day", Icon: CalendarDays },
  { id: "test", label: "Night test", hint: "Rotating night temperatures", Icon: Moon },
  { id: "plan", label: "Plan", hint: "Day and night temperatures", Icon: SlidersHorizontal },
]

export function HuisView({ initial }: { initial: HuisSnapshot }) {
  const [snapshot, setSnapshot] = useState(initial)
  const [screen, setScreen] = useState<Screen>("now")
  const [sub, setSub] = useState<Sub | null>(null)

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/huis", { cache: "no-store" })
      if (response.ok) setSnapshot((await response.json()) as HuisSnapshot)
    } catch {
      // Keep showing the last picture; the next poll tries again.
    }
  }, [])

  useEffect(() => {
    const id = window.setInterval(refresh, 10_000)
    return () => window.clearInterval(id)
  }, [refresh])

  useEffect(() => {
    // Follows the address too (a bookmark, or the browser's back button), not only the buttons.
    const apply = () => {
      const hash = window.location.hash.replace("#", "")
      if (SCREENS.includes(hash as Screen)) {
        setScreen(hash as Screen)
        setSub(null)
      } else if (SUBS.includes(hash as Sub)) {
        setScreen("more")
        setSub(hash as Sub)
      } else if (hash === "gas") setScreen("energy") // the old Gas and cost tab
    }
    apply()
    window.addEventListener("hashchange", apply)
    return () => window.removeEventListener("hashchange", apply)
  }, [])

  const open = useCallback((next: Screen, nextSub: Sub | null = null) => {
    setScreen(next)
    setSub(nextSub)
    window.history.replaceState(null, "", `#${nextSub ?? next}`)
    window.scrollTo({ top: 0 })
  }, [])

  const live = snapshot.source === "live" || snapshot.source === "demo"
  const title = TITLES[sub ?? screen]
  const inSub = screen === "more" && sub !== null

  return (
    // relative + z-10: the page background (stars and glow) sits behind this wrapper instead of showing through the cards.
    <div style={m3Vars} className="relative z-10 min-h-screen bg-background text-foreground lg:pl-64">
      <Rail screen={screen} sub={sub} open={open} updated={snapshot.nowIso} />
      <div className="mx-auto flex min-h-screen w-full max-w-xl flex-col lg:max-w-6xl">
        <header className="flex h-16 shrink-0 items-center justify-between gap-3 px-4 lg:h-24 lg:px-8">
          <div className="flex min-w-0 items-center gap-1">
            {inSub ? (
              <button type="button" onClick={() => open("more")} aria-label="Back to More" className={`flex size-10 items-center justify-center rounded-full lg:hidden ${focusRing}`}>
                <ArrowLeft className="size-6" aria-hidden="true" />
              </button>
            ) : (
              <Link href="/" aria-label="Back to the dashboard" className={`flex size-10 items-center justify-center rounded-full lg:hidden ${focusRing}`}>
                <ArrowLeft className="size-6" aria-hidden="true" />
              </Link>
            )}
            <h1 className="truncate text-[22px] font-medium lg:text-[34px] lg:font-normal lg:tracking-tight">{title}</h1>
          </div>
          <p className="shrink-0 text-xs text-muted-foreground lg:hidden">Updated {new Date(snapshot.nowIso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</p>
        </header>

        <main className="flex-1 px-4 pb-32 lg:px-8 lg:pb-12">
          {snapshot.source === "demo" ? <p className="mb-3 rounded-2xl bg-secondary px-4 py-2 text-sm text-muted-foreground">Demo data: these numbers are made up.</p> : null}
          {snapshot.source === "unconfigured" || snapshot.source === "error" ? (
            <p role="alert" className="mb-3 flex items-start gap-2 rounded-2xl bg-card px-4 py-3 text-sm text-red-300">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {snapshot.message}
            </p>
          ) : null}

          {live ? (
            <>
              {screen === "now" ? <NowScreen snapshot={snapshot} refresh={refresh} go={(s) => open(s)} /> : null}
              {screen === "today" ? <DaysScreen snapshot={snapshot} /> : null}
              {screen === "energy" ? <EnergyScreen snapshot={snapshot} /> : null}
              {screen === "more" && !sub ? (
                <ul className="flex flex-col gap-2 lg:grid lg:grid-cols-2 lg:gap-3">
                  {MORE_ROWS.map(({ id, label, hint, Icon }) => (
                    <li key={id}>
                      <button type="button" onClick={() => open("more", id)} className={`flex w-full items-center gap-4 rounded-[20px] bg-card px-4 py-3.5 text-left ${focusRing}`}>
                        <Icon className="size-6 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-base text-foreground">{label}</span>
                          <span className="block text-[13px] text-muted-foreground">{hint}</span>
                        </span>
                        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                  <li>
                    <Link href="/huis/tariffs" className={`flex w-full items-center gap-4 rounded-[20px] bg-card px-4 py-3.5 ${focusRing}`}>
                      <Settings2 className="size-6 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-base text-foreground">Tariffs</span>
                        <span className="block text-[13px] text-muted-foreground">Electricity, gas and fixed prices</span>
                      </span>
                      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    </Link>
                  </li>
                </ul>
              ) : null}
              {screen === "more" && sub === "experiments" ? <div className="lg:max-w-3xl"><ExperimentsScreen snapshot={snapshot} refresh={refresh} /></div> : null}
              {screen === "more" && sub === "week" ? (
                <section className="rounded-[28px] bg-card p-4 lg:max-w-3xl lg:p-6"><WeekTab days={snapshot.days} /></section>
              ) : null}
              {screen === "more" && sub === "test" ? (
                <section className="rounded-[28px] bg-card p-4 lg:max-w-3xl lg:p-6"><TestTab plan={snapshot.plan} days={snapshot.days} refresh={refresh} /></section>
              ) : null}
              {screen === "more" && sub === "plan" ? (
                <section className="rounded-[28px] bg-card p-4 lg:max-w-3xl lg:p-6"><PlanTab plan={snapshot.plan} refresh={refresh} /></section>
              ) : null}
            </>
          ) : null}
        </main>
      </div>

      <nav aria-label="Heating and energy" className="fixed inset-x-0 bottom-0 z-30 bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
        <ul className="mx-auto flex h-20 max-w-xl items-start justify-around pt-3">
          {NAV.map(({ id, label, Icon }) => {
            const active = screen === id
            return (
              <li key={id}>
                <button type="button" onClick={() => open(id)} aria-current={active ? "page" : undefined} className={`flex w-20 flex-col items-center gap-1 rounded-xl ${focusRing}`}>
                  <span className="flex h-8 w-16 items-center justify-center rounded-full" style={active ? { background: ACCENT_CONTAINER, color: ACCENT_CONTAINER_ON } : { color: "#CEC5BE" }}>
                    <Icon className="size-6" aria-hidden="true" />
                  </span>
                  <span className={`text-xs ${active ? "font-medium text-foreground" : "text-muted-foreground"}`} style={active ? { color: ACCENT_CONTAINER_ON } : undefined}>
                    {label}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </nav>
    </div>
  )
}

/**
 * The navigation on wide screens (2026-11-29): a left rail that lists every screen, including the ones that hide under More on a phone.
 * Same destinations, same accent for the active one; the rail also holds the way back to the dashboard and when the numbers were read.
 */
function Rail({ screen, sub, open, updated }: { screen: Screen; sub: Sub | null; open: (s: Screen, sub?: Sub | null) => void; updated: string }) {
  const item = (active: boolean) => `flex h-12 w-full items-center gap-3 rounded-full px-4 text-left text-sm transition-colors ${focusRing} ${active ? "font-medium" : "text-foreground hover:bg-secondary"}`
  const activeStyle = (active: boolean) => (active ? { background: ACCENT_CONTAINER, color: ACCENT_CONTAINER_ON } : undefined)
  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col bg-card px-3 py-5 lg:flex" aria-label="Heating and energy">
      <Link href="/" className={`mb-6 flex h-10 items-center gap-2 rounded-full px-3 text-[13px] text-muted-foreground hover:text-foreground ${focusRing}`}>
        <ArrowLeft className="size-4" aria-hidden="true" />
        Dashboard
      </Link>
      <p className="mb-3 px-4 text-xl font-medium tracking-tight text-foreground">Heating</p>
      <nav className="flex flex-1 flex-col gap-1">
        {NAV.filter((n) => n.id !== "more").map(({ id, label, Icon }) => {
          const active = screen === id
          return (
            <button key={id} type="button" onClick={() => open(id)} aria-current={active ? "page" : undefined} className={item(active)} style={activeStyle(active)}>
              <Icon className="size-5" aria-hidden="true" />
              {label}
            </button>
          )
        })}
        <div className="my-3 h-px bg-border" role="separator" />
        {MORE_ROWS.map(({ id, label, Icon }) => {
          const active = screen === "more" && sub === id
          return (
            <button key={id} type="button" onClick={() => open("more", id)} aria-current={active ? "page" : undefined} className={item(active)} style={activeStyle(active)}>
              <Icon className="size-5" aria-hidden="true" />
              {label}
            </button>
          )
        })}
        <Link href="/huis/tariffs" className={item(false)}>
          <Settings2 className="size-5" aria-hidden="true" />
          Tariffs
        </Link>
      </nav>
      <p className="px-4 text-xs text-muted-foreground">Updated {new Date(updated).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</p>
    </aside>
  )
}
