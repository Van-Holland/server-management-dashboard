import { NextResponse } from "next/server"
import { readDayDetail, readStored } from "@/lib/huis-history"

export const dynamic = "force-dynamic"

const DATE = /^\d{4}-\d{2}-\d{2}$/

// One finished day for the Today screen: GET /api/huis/day?date=YYYY-MM-DD. Returns that day's chart points, the day before it (for the
// faint "yesterday" line) and the stored daily numbers up to that day. Read from the dashboard's own files (huis-data/days).
export async function GET(request: Request) {
  const date = new URL(request.url).searchParams.get("date") ?? ""
  if (!DATE.test(date) || Number.isNaN(Date.parse(date))) return NextResponse.json({ error: "Give a date like 2026-11-29." }, { status: 400 })
  const before = new Date(`${date}T12:00:00`)
  before.setDate(before.getDate() - 1)
  const prevDate = `${before.getFullYear()}-${String(before.getMonth() + 1).padStart(2, "0")}-${String(before.getDate()).padStart(2, "0")}`
  const [detail, prev, stats] = await Promise.all([readDayDetail(date), readDayDetail(prevDate), readStored()])
  if (!detail) return NextResponse.json({ error: "No saved detail for that day." }, { status: 404 })
  return NextResponse.json({ date, detail, prev, stats: stats.filter((d) => d.date <= date) })
}
