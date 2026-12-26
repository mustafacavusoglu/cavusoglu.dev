"use client"

import { useEffect, useRef, useState } from "react"
import { Moon, Sun, Volume2, VolumeX } from "lucide-react"
import { ruzgar, sesAc, tikirti, tok, zafer } from "@/lib/kura-ses"
import { BOY, EN, Kure } from "@/lib/kure"

export type Film = { id: string; title: string; year: number | null; image: string | null; imdb: number | null }

// IMDb serves any width from the same URL: ._V1_.jpg → ._V1_UX<w>_.jpg
const poster = (url: string, w: number) => url.replace(/\._V1_.*\.jpg$/, `._V1_UX${w}_.jpg`)

/** Every unwatched film is one numbered ball in the globe: ball n is havuz[n - 1]. */
export function Kura({ filmler }: { filmler: Film[] }) {
  const [havuz, setHavuz] = useState<Film[] | null>(null)
  const [uyari, setUyari] = useState(false)
  const [kalan, setKalan] = useState<number[]>([]) // balls still in the globe; a drawn ball does not go back
  const [cekiliyor, setCekiliyor] = useState(false)
  const [cikan, setCikan] = useState<number | null>(null)
  const [sessiz, setSessiz] = useTercih("kura-sessiz")
  const tuval = useRef<HTMLCanvasElement>(null)
  const kure = useRef<Kure | null>(null)
  const pencere = useRef<HTMLDialogElement>(null)
  const sessizRef = useRef(false)
  sessizRef.current = sessiz

  // Whatever is on /filmler has been watched, so it never gets into the globe.
  useEffect(() => {
    const basla = (izlenen: Set<string>) => {
      const l = filmler.filter((f) => !izlenen.has(f.id))
      setHavuz(l)
      setKalan(l.map((_, i) => i + 1))
    }
    fetch("/api/filmler", { signal: AbortSignal.timeout(6000) })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.statusText))))
      .then((l: Film[]) => basla(new Set(l.map((f) => f.id))))
      .catch(() => (setUyari(true), basla(new Set())))
  }, [filmler])

  useEffect(() => {
    if (!havuz) return
    const sesli = (f: () => void) => void (sessizRef.current || f())
    const k = new Kure(tuval.current!, havuz.map((_, i) => i + 1), {
      ruzgar: (acik) => ruzgar(acik && !sessizRef.current),
      tikirti: () => sesli(tikirti),
      tok: (g) => sesli(() => tok(g)),
    })
    kure.current = k
    const goz = new ResizeObserver(() => k.boyutla())
    goz.observe(tuval.current!)
    return () => {
      goz.disconnect()
      k.kapat()
    }
  }, [havuz])

  const cek = () => {
    if (!kalan.length || cekiliyor) return
    pencere.current?.close()
    if (!sessiz) sesAc()
    const no = kalan[Math.floor(Math.random() * kalan.length)] // same chance for every ball left
    const afis = havuz![no - 1].image
    if (afis) new Image().src = poster(afis, 400)
    setCikan(null)
    setCekiliyor(true)
    const bitti = () => {
      setKalan((l) => l.filter((x) => x !== no))
      setCikan(no)
      setCekiliyor(false)
    }
    kure.current!.cek(no, bitti, matchMedia("(prefers-reduced-motion: reduce)").matches)
  }

  const film = cikan === null ? null : havuz![cikan - 1]
  useEffect(() => {
    if (!film) return
    // a beat to read the ball's number before the ticket covers it
    const z = setTimeout(() => {
      if (!sessizRef.current) zafer()
      pencere.current?.showModal()
    }, 700)
    return () => clearTimeout(z)
  }, [film])

  const sesDegistir = () => {
    if (!sessiz) ruzgar(false)
    setSessiz(!sessiz)
  }

  return (
    <>
      <style>{CSS}</style>
      <div className="flex items-start justify-between gap-4 px-5 sm:px-6 lg:absolute lg:inset-x-2 lg:top-8">
        <div className="min-w-0 lg:max-w-[230px]">
          <h1 className="font-mono text-[28px] font-semibold tracking-tight sm:text-[32px]">Film Kurası</h1>
          <p className="mt-2 text-body">{havuz ? `Kürede izlemediğiniz ${kalan.length} film var. Her top bir film.` : "Filmler hazırlanıyor…"}</p>
          {uyari && <p className="mt-1 text-sm text-red-600">İzledikleriniz alınamadı, izlediğiniz bir film çıkabilir.</p>}
        </div>
        <div className="flex shrink-0 gap-2">
          <Dugme ad={sessiz ? "Sesi aç" : "Sesi kapat"} onClick={sesDegistir}>
            {sessiz ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </Dugme>
          <Tema />
        </div>
      </div>

      <div className="kura-sahne relative mx-auto mt-5 lg:mt-0" style={{ aspectRatio: `${EN} / ${BOY}` }}>
        <canvas ref={tuval} aria-hidden className="block size-full" />
        <button onClick={cek} disabled={cekiliyor || !kalan.length} className="kura-dugme font-semibold">
          {cekiliyor ? "…" : film ? "Tekrar" : "Çek"}
        </button>
      </div>

      <p aria-live="polite" className="mt-3 min-h-6 px-5 text-center text-body">
        {film && (
          <>
            Çıkan film: <span className="font-medium text-ink">{film.title}</span>, IMDb puanı {film.imdb?.toFixed(1) ?? "yok"}
          </>
        )}
      </p>

      <dialog
        ref={pencere}
        aria-label="Kuradan çıkan film"
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className="kura-pencere m-0 h-dvh max-h-none w-screen max-w-none place-items-center overflow-hidden bg-transparent px-5 text-ink"
      >
        {film && (
          <div key={film.id} className="relative w-full max-w-[600px]">
            <Konfeti />
            <Bilet film={film} no={cikan!} />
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

/** The winner, printed on a cinema ticket: the stub carries the IMDb score. */
function Bilet({ film, no }: { film: Film; no: number }) {
  return (
    <div className="kura-bilet flex flex-col sm:flex-row">
      <div className="flex min-w-0 flex-1 items-center gap-4 p-5 sm:gap-6 sm:p-6">
        {film.image && <img src={poster(film.image, 400)} alt={`${film.title} afişi`} className="aspect-[2/3] w-[112px] shrink-0 rounded-md object-cover sm:w-[150px]" />}
        <div className="min-w-0">
          <p className="text-sm text-body">{no} numaralı toptan çıkan film</p>
          <h2 className="mt-1 text-2xl leading-tight font-semibold text-balance break-words sm:text-[32px]">{film.title}</h2>
          {film.year && <p className="mt-1 font-mono text-body">{film.year}</p>}
          <a href={`https://www.imdb.com/title/${film.id}/`} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm text-body underline underline-offset-4 hover:text-ink">
            IMDb&apos;de aç
          </a>
        </div>
      </div>
      <div className="kura-kocan flex items-center justify-center gap-3 bg-[#f5c518] p-5 text-black sm:w-[150px] sm:flex-col sm:gap-1">
        <span className="text-sm font-semibold">IMDb puanı</span>
        <span className="font-mono text-4xl font-medium tabular-nums sm:text-5xl">{film.imdb?.toFixed(1) ?? "–"}</span>
        {film.imdb === null && <span className="text-xs">Henüz puan yok</span>}
      </div>
    </div>
  )
}

function Konfeti() {
  const [parcalar] = useState(() =>
    Array.from({ length: 70 }, (_, i) => {
      const yon = Math.random() * Math.PI * 2
      const hiz = 140 + Math.random() * 340
      return {
        "--x": `${Math.cos(yon) * hiz}px`,
        "--y": `${Math.sin(yon) * hiz * 0.6 - 140}px`,
        "--r": `${Math.random() * 900 - 450}deg`,
        background: ["#f5c518", "#1f4fd1", "#d6402b", "#f7ecd0"][i % 4],
        animationDelay: `${Math.random() * 150}ms`,
      } as React.CSSProperties
    }),
  )
  return (
    <div aria-hidden className="pointer-events-none absolute top-1/3 left-1/2 z-10">
      {parcalar.map((p, i) => (
        <i key={i} className="kura-konfeti" style={p} />
      ))}
    </div>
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

const CSS = `
:root[data-tema="koyu"] {
  color-scheme: dark;
  --color-ink: #f2f2f5; --color-body: #b4b4be; --color-line: #33333c; --color-code: #1e1e25;
}
:root[data-tema="koyu"] body { background: #121217; }
.kura-sahne { width: min(100vw, (100dvh - 210px) * .79, 780px); }
@media (min-width: 1024px) { .kura-sahne { width: min(100vw - 540px, (100dvh - 72px) * .79, 900px); } }
/* sits on the red base, right of the window */
.kura-dugme {
  position: absolute; left: 77.5%; top: 86.5%; width: 17.5%; aspect-ratio: 1; transform: translate(-50%, -50%); border-radius: 50%;
  background: radial-gradient(circle at 38% 32%, #ffe27a, #f5c518 60%, #d9a90c); color: #111113; border: 4px solid #f7ecd0;
  font-size: clamp(14px, 3.6vw, 23px); box-shadow: 0 5px 0 #5e120d, 0 8px 16px rgb(0 0 0 / .35); cursor: pointer; transition: filter .15s, translate .1s, box-shadow .1s;
}
.kura-dugme:hover:enabled { filter: brightness(1.07); }
.kura-dugme:active:enabled, .kura-dugme:disabled { translate: 0 4px; box-shadow: 0 1px 0 #5e120d; cursor: default; }
.kura-dugme:focus-visible { outline: 3px solid var(--color-accent); outline-offset: 4px; }
.kura-pencere[open] { display: grid; }
.kura-pencere::backdrop { background: rgb(10 10 14 / .72); }
.kura-bilet { border-radius: 10px; overflow: hidden; background: #fff; animation: kura-gel .55s cubic-bezier(.2,.9,.3,1.25); }
:root[data-tema="koyu"] .kura-bilet { background: var(--color-code); }
.kura-kocan { border-top: 3px dotted #fff; }
:root[data-tema="koyu"] .kura-kocan { border-color: var(--color-code); }
@media (min-width: 640px) { .kura-kocan { border-top: 0; border-left: 3px dotted #fff; } }
.kura-konfeti { position: absolute; width: 9px; height: 14px; opacity: 0; animation: kura-dus 2.2s cubic-bezier(.1,.7,.4,1) both; }
@keyframes kura-gel { from { opacity: 0; transform: translateY(24px) rotate(-3deg) scale(.85); } }
@keyframes kura-dus {
  0% { opacity: 1; transform: none; }
  55% { opacity: 1; }
  100% { opacity: 0; transform: translate(var(--x), calc(var(--y) + 320px)) rotate(var(--r)); }
}
@media (prefers-reduced-motion: reduce) { .kura-bilet { animation: none; } .kura-konfeti { display: none; } }
`
