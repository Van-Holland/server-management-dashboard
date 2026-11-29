import { NextResponse } from "next/server"
import { backToProgram } from "@/lib/huis"

export const dynamic = "force-dynamic"

// Hands the thermostat back to clock program 1: a number set by hand is dropped and the Remeha program runs again.
export async function POST() {
  try {
    await backToProgram()
    return NextResponse.json({ ok: true })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Home Assistant could not be reached." }, { status: 502 })
  }
}
