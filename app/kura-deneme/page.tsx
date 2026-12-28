import type { Metadata } from "next"
import type { Film } from "@/components/kura"
import { KuraOval } from "@/components/kura-oval"
import filmler from "@/data/kura.json"

// Trial version of /kura: posters on an oval path. Not linked anywhere; either replaces /kura or gets deleted.
export const metadata: Metadata = { title: "Film Kurası (Deneme)", robots: { index: false, follow: false } }

export default function KuraDenemePage() {
  return (
    <main lang="tr" className="flex min-h-dvh flex-col overflow-x-clip py-7 lg:py-10">
      <KuraOval filmler={filmler as Film[]} />
    </main>
  )
}
