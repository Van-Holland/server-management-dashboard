import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { HuisTariffs } from "@/components/huis-tariffs"
import { focusRing, m3Vars } from "@/components/huis-shared"
import { readTariffs } from "@/lib/tariffs"

// Reads the saved prices from disk on every request.
export const dynamic = "force-dynamic"

// Same look as the rest of the Heating page (Material 3 dark): an app bar with a back arrow, one column that widens on a computer.
export default async function TariffsPage() {
  const periods = await readTariffs()
  return (
    <div style={m3Vars} className="relative z-10 min-h-screen bg-background text-foreground">
      <div className="mx-auto flex min-h-screen w-full max-w-xl flex-col lg:max-w-3xl">
        <header className="flex h-16 shrink-0 items-center gap-1 px-4 lg:h-24 lg:px-8">
          <Link href="/huis#energy" aria-label="Back to Energy" className={`flex size-10 items-center justify-center rounded-full ${focusRing}`}>
            <ArrowLeft className="size-6" aria-hidden="true" />
          </Link>
          <h1 className="text-[22px] font-medium lg:text-[34px] lg:font-normal lg:tracking-tight">Tariffs</h1>
        </header>
        <main className="flex-1 px-4 pb-12 lg:px-8">
          <p className="mb-4 px-1 text-sm text-muted-foreground">Your energy prices. The cost on the page is use times these prices, plus the fixed monthly amount.</p>
          <HuisTariffs initial={periods} />
        </main>
      </div>
    </div>
  )
}
