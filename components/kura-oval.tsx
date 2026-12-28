"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { Volume2, VolumeX } from "lucide-react"
import { Bilet, CSS, Dugme, Konfeti, poster, Tema, useTercih, type Film } from "@/components/kura"
import { sesAc, tik, zafer } from "@/lib/kura-ses"

const YAN = 6 // posters kept on each side of the winner, so the next draw starts from what is on screen
const TUR = 44 // posters that pass by in one draw
const SURE = 6500 // ms

type Bicim = "oval" | "kemer"

/** Where a poster stands on the oval; t is its angle from the middle (rad), en the stage width, w the poster width. */
function yer(bicim: Bicim, t: number, en: number, w: number) {
  const s = Math.sin(t), c = Math.cos(t)
  // both fade out before they reach the ends of the oval
  if (bicim === "oval") {
    // an oval lying flat: the front one is the biggest, the others go round to the back
    const a = Math.max(en * 0.46, w * 1.15), k = 0.42 + 0.58 * c
    return { x: a * s, y: -w * 0.9 * (1 - c), k, don: 0, gor: Math.min(1, Math.max(0, (c - 0.06) / 0.5)) }
  }
  // an oval standing up: posters go over its top and lean with it
  const a = Math.max(en * 0.52, w * 1.85), b = a * 0.52
  return { x: a * s, y: b * (1 - c), k: 1, don: Math.atan2(b * s, a * c), gor: Math.min(1, Math.max(0, (c - 0.42) / 0.36)) }
}
const ADIM: Record<Bicim, (en: number, w: number) => number> = {
  oval: () => 0.44,
  kemer: (en, w) => (w * 1.13) / Math.max(en * 0.52, w * 1.85),
}

export function KuraOval({ filmler }: { filmler: Film[] }) {
  const [havuz, setHavuz] = useState<Film[] | null>(null) // films not watched yet
  const [serit, setSerit] = useState<Film[]>([])
  const [donuyor, setDonuyor] = useState(false)
  const [kazanan, setKazanan] = useState<number | null>(null) // index in serit
  const [bicim, setBicim] = useState<Bicim>("oval")
  const [sessiz, setSessiz] = useTercih("kura-sessiz")
  const cikan = useRef(new Set<string>())
  const konum = useRef(YAN) // which poster is in the middle; fractional while moving
  const kare = useRef(0)
  const sahne = useRef<HTMLDivElement>(null)
  const pencere = useRef<HTMLDialogElement>(null)
  const sessizRef = useRef(false)
  sessizRef.current = sessiz

  // Whatever is on /filmler has been watched, so it never comes up.
  useEffect(() => {
    const basla = (izlenen: Set<string>) => {
      const l = filmler.filter((f) => !izlenen.has(f.id))
      setHavuz(l)
      setSerit(Array.from({ length: YAN * 2 + 1 }, () => rastgele(l)))
    }
    fetch("/api/filmler", { signal: AbortSignal.timeout(6000) })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.statusText))))
      .then((l: Film[]) => basla(new Set(l.map((f) => f.id))))
      .catch(() => basla(new Set()))
    return () => cancelAnimationFrame(kare.current)
  }, [filmler])

  const diz = useCallback(() => {
    const el = sahne.current
    if (!el) return
    const en = el.clientWidth, afisler = [...el.querySelectorAll<HTMLElement>(".oval-afis")], w = afisler[0]?.offsetWidth ?? 0
    const adim = ADIM[bicim](en, w)
    afisler.forEach((a, i) => {
      const t = (i - konum.current) * adim
      const { x, y, k, don, gor } = Math.abs(t) < 1.52 ? yer(bicim, t, en, w) : { x: 0, y: 0, k: 1, don: 0, gor: 0 }
      a.style.visibility = gor > 0 ? "visible" : "hidden"
      a.style.opacity = String(gor)
      a.style.zIndex = String(Math.round(100 * Math.cos(t)))
      a.style.transform = `translate(-50%, 0) translate(${x}px, ${y}px) rotate(${don}rad) scale(${k})`
    })
  }, [bicim])

  useLayoutEffect(() => {
    diz()
    addEventListener("resize", diz)
    return () => removeEventListener("resize", diz)
  }, [diz, serit])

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
    const m = Math.round(konum.current)
    const yeni = [...serit.slice(m - YAN, m + YAN + 1), ...Array.from({ length: TUR + YAN }, () => rastgele(havuz))]
    yeni[yeni.length - 1 - YAN] = film
    if (film.image) new Image().src = poster(film.image, 400)
    konum.current = YAN
    setKazanan(null)
    setSerit(yeni)
    setDonuyor(true)
  }

  // Runs once the new posters are on the page.
  useEffect(() => {
    if (!donuyor) return
    const hedef = serit.length - 1 - YAN, sure = matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : SURE
    let t0 = 0, gecen = YAN, son = 0
    const adim = (t: number) => {
      t0 ||= t
      const u = Math.min(1, (t - t0) / sure)
      konum.current = YAN + (hedef - YAN) * (1 - (1 - u) ** 3.6)
      const simdi = Math.floor(konum.current + 0.5)
      if (simdi !== gecen) {
        gecen = simdi
        if (!sessizRef.current && t - son > 45) {
          son = t
          tik(u)
        }
      }
      if (u === 1) konum.current = hedef
      diz()
      if (u < 1) return void (kare.current = requestAnimationFrame(adim))
      setKazanan(hedef)
      setDonuyor(false)
    }
    kare.current = requestAnimationFrame(adim)
    return () => cancelAnimationFrame(kare.current)
  }, [donuyor, serit, diz])

  const film = kazanan === null ? null : serit[kazanan]
  useEffect(() => {
    if (!film) return
    const z = setTimeout(() => {
      if (!sessizRef.current) zafer()
      pencere.current?.showModal()
    }, 900)
    return () => clearTimeout(z)
  }, [film])

  return (
    <>
      <style>{CSS + OVAL_CSS}</style>
      <div className="flex items-start justify-between gap-4 px-5 sm:px-8 lg:px-12">
        <div className="min-w-0">
          <h1 className="text-[34px] leading-none font-semibold tracking-[-0.035em] sm:text-[44px]">Film Kurası</h1>
          <p className="mt-3 text-body">{havuz ? `Kurada izlemediğiniz ${havuz.length} film var.` : "Filmler hazırlanıyor…"}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Dugme ad={sessiz ? "Sesi aç" : "Sesi kapat"} onClick={() => setSessiz(!sessiz)}>
            {sessiz ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </Dugme>
          <Tema />
        </div>
      </div>

      <div className="mt-6 flex justify-center gap-1" role="group" aria-label="Deneme biçimi">
        {(["oval", "kemer"] as const).map((b, i) => (
          <button
            key={b}
            onClick={() => setBicim(b)}
            aria-pressed={bicim === b}
            className={`min-h-10 rounded-md border px-4 text-sm ${bicim === b ? "border-ink font-medium text-ink" : "border-line text-body hover:text-ink"}`}
          >
            {i + 1}. {b === "oval" ? "Oval" : "Kemer"}
          </button>
        ))}
      </div>

      <div className="flex flex-1 flex-col items-center justify-center">
        <div ref={sahne} className={`oval-sahne ${bicim === "kemer" ? "oval-kemer" : ""}`}>
          {serit.map((f, i) => (
            <div key={i} className={`oval-afis ${kazanan === i ? "oval-kazanan" : ""}`}>
              <div className={kazanan !== null && kazanan !== i ? "opacity-30" : ""}>
                {f.image ? <img src={poster(f.image, 400)} alt="" /> : <span>{f.title}</span>}
              </div>
            </div>
          ))}
          <span aria-hidden className="oval-ok" />
        </div>
        <button onClick={cek} disabled={donuyor || !havuz?.length} className="oval-dugme">
          {donuyor ? "Çekiliyor…" : film ? "Tekrar Çek" : "Film Çek"}
        </button>
        <p aria-live="polite" className="mt-4 min-h-6 px-5 text-center text-body">
          {film && (
            <>
              Çıkan film: <span className="font-medium text-ink">{film.title}</span>, IMDb {film.imdb?.toFixed(1) ?? "puanı yok"}
            </>
          )}
        </p>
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

const rastgele = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)]

const OVAL_CSS = `
body:has(.oval-sahne) { background: radial-gradient(120% 90% at 50% 45%, #fff 0%, #f1f3f7 45%, #d3d8e1 100%) fixed; }
:root[data-tema="koyu"] body:has(.oval-sahne) { background: radial-gradient(90% 80% at 50% 45%, #3a1a1e 0%, #1a0f14 48%, #0a080b 100%) fixed; }
.oval-sahne { --w: min(40vw, 250px, 27dvh); position: relative; width: 100%; max-width: 1240px; height: calc(var(--w) * 1.5 + 46px); margin-top: calc(var(--w) * .3); }
.oval-kemer { --w: min(28vw, 200px, 23dvh); height: calc(var(--w) * 2.15 + 46px); margin-top: 0; }
.oval-afis { position: absolute; left: 50%; top: 30px; width: var(--w); aspect-ratio: 2 / 3; will-change: transform, opacity; visibility: hidden; }
.oval-afis > div { width: 100%; height: 100%; border-radius: 10px; overflow: hidden; background: #2b2b33; box-shadow: 0 14px 30px rgb(10 12 30 / .32); transition: opacity .45s, scale .45s cubic-bezier(.2,.9,.3,1.4), box-shadow .45s; }
.oval-afis img { width: 100%; height: 100%; object-fit: cover; }
.oval-afis span { display: grid; height: 100%; place-items: center; padding: 12px; text-align: center; color: #fff; }
.oval-kazanan > div { scale: 1.06; box-shadow: 0 0 0 4px #f5c518, 0 20px 44px rgb(10 12 30 / .42); }
.oval-ok { position: absolute; left: 50%; top: 0; margin-left: -11px; z-index: 200; border: 11px solid transparent; border-top: 15px solid var(--color-ink); border-bottom: 0; }
.oval-dugme { margin-top: 26px; min-height: 54px; border-radius: 8px; padding: 0 36px; background: #f5c518; color: #111113; font-size: 18px; font-weight: 600; }
.oval-dugme:hover:enabled { background: #ffd541; }
.oval-dugme:disabled { opacity: .6; }
.oval-dugme:focus-visible { outline: 3px solid var(--color-accent); outline-offset: 3px; }
`
