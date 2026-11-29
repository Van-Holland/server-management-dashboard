import { NextResponse } from "next/server"
import { changeExperiments, readExperiments, type ExperimentAction } from "@/lib/experiments"

export const dynamic = "force-dynamic"

export async function GET() {
  return NextResponse.json({ experiments: await readExperiments() })
}

// One change at a time:
//   { action: "create", name, setups: ["Floor only", "Floor + radiator"] }
//   { action: "tag", experimentId, date: "YYYY-MM-DD" (the evening the 22:00 cycle closes), setupId }
//   { action: "end", experimentId }
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as ExperimentAction
  const result = await changeExperiments(body)
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 })
  return NextResponse.json({ ok: true, experiments: result.experiments })
}
