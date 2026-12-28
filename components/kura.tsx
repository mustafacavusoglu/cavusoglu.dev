"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { Moon, Sun, Volume2, VolumeX } from "lucide-react"
import { Bilet, Konfeti, poster, type Film } from "@/components/kura-bilet"
import { sesAc, tik, zafer } from "@/lib/kura-ses"

const YAN = 6 // posters kept on each side of the middle one; more than fit on the arch
const TUR = 46 // posters that pass by in one draw
const SURE = 7000 // ms
const AKIS = 0.24 // posters per second while waiting for the first draw

type Afis = { film: Film; k: number } // k: React key, so a poster keeps its element while the strip moves on
let sayac = 0
const rastgele = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)]
const afis = (film: Film): Afis => ({ film, k: sayac++ })
const azHareket = () => matchMedia("(prefers-reduced-motion: reduce)").matches

export function Kura({ filmler }: { filmler: Film[] }) {
  const [havuz, setHavuz] = useState<Film[] | null>(null) // films not watched yet
  const [uyari, setUyari] = useState(false)
  const [serit, setSerit] = useState<Afis[]>([])
  const [donuyor, setDonuyor] = useState(false)
  const [kazanan, setKazanan] = useState<number | null>(null) // index in serit
  const [sessiz, setSessiz] = useTercih("kura-sessiz")
  const cikan = useRef(new Set<string>()) // drawn since the page was opened; these do not come up again
  const konum = useRef(YAN) // which poster is in the middle; fractional while moving
  const kayacak = useRef(false) // the strip is about to lose its first poster
  const kare = useRef(0)
  const sahne = useRef<HTMLDivElement>(null)
  const ibre = useRef<SVGSVGElement>(null)
  const pencere = useRef<HTMLDialogElement>(null)
  const sessizRef = useRef(false)
  sessizRef.current = sessiz

  // Whatever is on /filmler has been watched, so it never comes up.
  useEffect(() => {
    const basla = (izlenen: Set<string>) => {
      const l = filmler.filter((f) => !izlenen.has(f.id))
      setHavuz(l)
      if (l.length) setSerit(Array.from({ length: YAN * 2 + 2 }, () => afis(rastgele(l))))
    }
    fetch("/api/filmler", { signal: AbortSignal.timeout(6000) })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.statusText))))
      .then((l: Film[]) => basla(new Set(l.map((f) => f.id))))
      .catch(() => (setUyari(true), basla(new Set())))
  }, [filmler])

  /** Puts every poster on the arch: the top of an oval. They lean with it and fade out before its ends. */
  const diz = useCallback(() => {
    const el = sahne.current
    if (!el) return
    const afisler = el.querySelectorAll<HTMLElement>(".kura-afis"), w = afisler[0]?.offsetWidth ?? 0
    const a = Math.max(el.clientWidth * 0.5, w * 1.7), b = a * 0.5, adim = (w * 1.16) / a
    afisler.forEach((e, i) => {
      const t = (i - konum.current) * adim, c = Math.cos(t), s = Math.sin(t)
      const gor = Math.abs(t) < 1.5 ? Math.min(1, Math.max(0, (c - 0.4) / 0.34)) : 0
      const buyu = 1 + 0.12 * Math.exp(-(((i - konum.current) / 0.55) ** 2)) // the one in the middle comes forward
      e.style.visibility = gor > 0 ? "visible" : "hidden"
      e.style.opacity = String(gor)
      e.style.zIndex = String(Math.round(100 * c))
      e.style.transform = `translate(-50%, 0) translate(${a * s}px, ${b * (1 - c)}px) rotate(${Math.atan2(b * s, a * c)}rad) scale(${buyu})`
    })
  }, [])

  useLayoutEffect(() => {
    if (kayacak.current) konum.current -= 1
    kayacak.current = false
    diz()
  }, [diz, serit])
  useEffect(() => {
    addEventListener("resize", diz)
    return () => removeEventListener("resize", diz)
  }, [diz])

  // Before the first draw the posters drift by slowly.
  useEffect(() => {
    if (!havuz?.length || donuyor || kazanan !== null || azHareket()) return
    let son = 0
    const akis = (t: number) => {
      if (!kayacak.current) {
        konum.current += Math.min(0.05, son ? (t - son) / 1000 : 0) * AKIS
        diz()
        if (konum.current >= YAN + 1) {
          kayacak.current = true
          setSerit((l) => [...l.slice(1), afis(rastgele(havuz))])
        }
      }
      son = t
      kare.current = requestAnimationFrame(akis)
    }
    kare.current = requestAnimationFrame(akis)
    return () => cancelAnimationFrame(kare.current)
  }, [havuz, donuyor, kazanan, diz])

  const cek = () => {
    if (!havuz?.length || donuyor) return
    pencere.current?.close()
    if (!sessiz) sesAc()
    let aday = havuz.filter((f) => !cikan.current.has(f.id))
    if (!aday.length) {
      cikan.current.clear()
      aday = havuz
    }
    const film = rastgele(aday) // same chance for every film left
    cikan.current.add(film.id)
    if (film.image) new Image().src = poster(film.image, 400)
    const bas = Math.floor(konum.current) - YAN // keep what is on screen, drop what has gone by
    konum.current -= bas
    kayacak.current = false
    setKazanan(null)
    setSerit([...serit.slice(bas, bas + YAN * 2 + 2), ...Array.from({ length: TUR }, () => afis(rastgele(havuz))), afis(film), ...Array.from({ length: YAN + 1 }, () => afis(rastgele(havuz)))])
    setDonuyor(true)
  }

  // Runs once the new posters are on the page.
  useEffect(() => {
    if (!donuyor) return
    const bas = konum.current, hedef = serit.length - YAN - 2, sure = azHareket() ? 1 : SURE
    let t0 = 0, gecen = Math.round(bas), son = 0, egim = 0
    const adim = (t: number) => {
      t0 ||= t
      const u = Math.min(1, (t - t0) / sure)
      konum.current = u < 1 ? bas + (hedef - bas) * (1 - (1 - u) ** 3.7) : hedef
      egim *= 0.84
      const simdi = Math.round(konum.current)
      if (simdi !== gecen) {
        gecen = simdi
        egim = 26 // the pointer is flicked by every poster that passes
        if (!sessizRef.current && t - son > 45) {
          son = t
          tik(u)
        }
      }
      diz()
      if (ibre.current) ibre.current.style.transform = `rotate(${u < 1 ? egim : 0}deg)`
      if (u < 1) return void (kare.current = requestAnimationFrame(adim))
      setKazanan(hedef)
      setDonuyor(false)
    }
    kare.current = requestAnimationFrame(adim)
    return () => cancelAnimationFrame(kare.current)
  }, [donuyor, serit, diz])

  const film = kazanan === null ? null : serit[kazanan].film
  useEffect(() => {
    if (!film) return
    // a beat to see which poster it stopped on before the ticket covers it
    const z = setTimeout(() => {
      if (!sessizRef.current) zafer()
      pencere.current?.showModal()
    }, 1000)
    return () => clearTimeout(z)
  }, [film])

  return (
    <>
      <div className="flex items-start justify-between gap-4 px-5 sm:px-8 lg:px-12">
        <div className="min-w-0">
          <h1 className="text-[34px] leading-none font-semibold tracking-[-0.035em] sm:text-[44px] lg:text-[52px]">Film Kurası</h1>
          <p className="mt-3 text-body">{havuz ? `İzlemediğiniz ${havuz.length} film var, hangisi çıkacak?` : "Filmler hazırlanıyor…"}</p>
          {uyari && <p className="mt-1 text-sm text-red-600">İzledikleriniz alınamadı, izlediğiniz bir film çıkabilir.</p>}
        </div>
        <div className="flex shrink-0 gap-2">
          <Dugme ad={sessiz ? "Sesi aç" : "Sesi kapat"} onClick={() => setSessiz(!sessiz)}>
            {sessiz ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </Dugme>
          <Tema />
        </div>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center py-6">
        <div ref={sahne} className={`kura-sahne ${film ? "kura-bitti" : ""}`}>
          {serit.map(({ film: f, k }, i) => (
            <div key={k} className={`kura-afis ${kazanan === i ? "kura-kazanan" : ""}`}>
              <div>{f.image ? <img src={poster(f.image, 400)} alt="" /> : <span>{f.title}</span>}</div>
            </div>
          ))}
          <svg ref={ibre} aria-hidden viewBox="0 -4 40 63" className="kura-ibre">
            <path d="M20 57L4 20a17 17 0 1 1 32 0Z" fill="#f5c518" stroke="#111113" strokeWidth="2.5" strokeLinejoin="round" />
            <circle cx="20" cy="15" r="5" fill="#111113" />
          </svg>
        </div>
        <div className="kura-alt">
          <button onClick={cek} disabled={donuyor || !havuz?.length} className="kura-dugme">
            {donuyor ? "Çekiliyor…" : film ? "Tekrar Çek" : "Film Çek"}
          </button>
          <p aria-live="polite" className="mt-5 min-h-12 max-w-[340px] px-5 text-center text-body">
            {film && (
              <>
                Çıkan film: <span className="font-medium text-ink">{film.title}</span>, IMDb {film.imdb?.toFixed(1) ?? "puanı yok"}
              </>
            )}
          </p>
        </div>
      </div>

      <dialog
        ref={pencere}
        aria-label="Kuradan çıkan film"
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className="kura-pencere m-0 h-dvh max-h-none w-screen max-w-none place-items-center overflow-hidden bg-transparent px-5 text-ink"
      >
        {film && (
          <div key={film.id} className="relative w-full max-w-[680px]">
            <Konfeti />
            <Bilet film={film} />
            <div className="relative z-20 mt-5 flex justify-center gap-3">
              <button autoFocus onClick={cek} className="min-h-12 rounded-md bg-[#f5c518] px-6 font-semibold text-black hover:bg-[#ffd541]">
                Tekrar Çek
              </button>
              <button onClick={() => pencere.current?.close()} className="min-h-12 rounded-md bg-white px-6 font-medium text-black hover:bg-[#ececef]">
                Kapat
              </button>
            </div>
          </div>
        )}
      </dialog>
    </>
  )
}

/** A yes/no choice remembered in this browser. */
function useTercih(anahtar: string) {
  const [acik, setAcik] = useState(false)
  useEffect(() => {
    try {
      setAcik(localStorage.getItem(anahtar) === "1")
    } catch {}
  }, [anahtar])
  return [
    acik,
    (v: boolean) => {
      setAcik(v)
      try {
        localStorage.setItem(anahtar, v ? "1" : "0")
      } catch {}
    },
  ] as const
}

/** Light by default whatever the OS says. Only this page has a dark mode. */
function Tema() {
  const [koyu, setKoyu] = useTercih("kura-koyu")
  useEffect(() => {
    document.documentElement.dataset.tema = koyu ? "koyu" : "acik"
    return () => void delete document.documentElement.dataset.tema
  }, [koyu])
  return (
    <Dugme ad={koyu ? "Açık temaya geç" : "Koyu temaya geç"} onClick={() => setKoyu(!koyu)}>
      {koyu ? <Sun size={18} /> : <Moon size={18} />}
    </Dugme>
  )
}

function Dugme({ ad, onClick, children }: { ad: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-label={ad} title={ad} className="grid size-11 place-items-center rounded-md border border-line text-ink hover:bg-code">
      {children}
    </button>
  )
}

