import type { Metadata } from "next"
import { Kura } from "@/components/kura"
import type { Film } from "@/components/kura-bilet"
import filmler from "@/data/kura.json"
import "./kura.css"

// data/kura.json is written every evening by ~/workspace/uygulamalar/film-kura/kura.py (Mustafa's Mac), which pushes to
// main; the push rebuilds the site. Like /filmler: public, but not linked from the header.
export const metadata: Metadata = {
  title: "Film Kurası",
  description: "Bu akşam ne izlesek? Kaydedilen filmler arasından kura çeker.",
}

export default function KuraPage() {
  return (
    <main lang="tr" className="flex min-h-dvh flex-col overflow-clip pt-7 lg:pt-10">
      <Kura filmler={filmler as Film[]} />
    </main>
  )
}
