import type { Metadata } from "next"
import { Kura, type Film } from "@/components/kura"
import filmler from "@/data/kura.json"

// data/kura.json is written every evening by ~/workspace/uygulamalar/film-kura/kura.py (Mustafa's Mac), which pushes to
// main; the push rebuilds the site. Like /filmler: public, but not linked from the header.
export const metadata: Metadata = {
  title: "Film Kurası",
  description: "Bu akşam ne izlesek? Kaydedilen filmler arasından kura çeker.",
}

export default function KuraPage() {
  return (
    <main lang="tr" className="relative overflow-x-clip pt-8 pb-10 lg:pt-6 lg:pb-3">
      <Kura filmler={filmler as Film[]} />
    </main>
  )
}
