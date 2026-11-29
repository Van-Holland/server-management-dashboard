import { HuisView } from "@/components/huis-view"
import { getHuisSnapshot } from "@/lib/huis"

// Live data from Home Assistant on every request.
export const dynamic = "force-dynamic"

export default async function HuisPage() {
  const snapshot = await getHuisSnapshot()
  // Phone first (2026-11-29): the view brings its own app bar and bottom navigation, so there is no page header here.
  return <HuisView initial={snapshot} />
}
