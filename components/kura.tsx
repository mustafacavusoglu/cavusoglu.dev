"use client"

import { useEffect, useRef, useState } from "react"
import { Moon, Sun, Volume2, VolumeX } from "lucide-react"
import { motor, sesAc, tikirti, tok, zafer } from "@/lib/kura-ses"
import { Kure } from "@/lib/kure"
import sahne from "@/lib/kure/sahne.json"

export type Film = { id: string; title: string; year: number | null; image: string | null; imdb: number | null }

// IMDb serves any width from the same URL: ._V1_.jpg → ._V1_UX<w>_.jpg
export const poster = (url: string, w: number) => url.replace(/\._V1_.*\.jpg$/, `._V1_UX${w}_.jpg`)

/** Every unwatched film is one numbered ball in the drum: ball n is havuz[n - 1]. */
export function Kura({ filmler }: { filmler: Film[] }) {
  const [havuz, setHavuz] = useState<Film[] | null>(null)
  const [uyari, setUyari] = useState(false)
  const [kalan, setKalan] = useState<number[]>([]) // balls still in the drum; a drawn ball does not go back
  const [hazir, setHazir] = useState(false)
  const [cekiliyor, setCekiliyor] = useState(false)
  const [cikan, setCikan] = useState<number | null>(null)
  const [sessiz, setSessiz] = useTercih("kura-sessiz")
  const tuval = useRef<HTMLCanvasElement>(null)
  const lambalar = useRef<HTMLDivElement>(null)
  const kure = useRef<Kure | null>(null)
  const pencere = useRef<HTMLDialogElement>(null)
  const sessizRef = useRef(false)
  sessizRef.current = sessiz

  // Whatever is on /filmler has been watched, so it never gets into the drum.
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
    if (!havuz?.length) return
    let kapandi = false
    let kapat = () => {}
    const t = tuval.current!
    const sesli = (f: () => void) => void (sessizRef.current || f())
    const sesler = { motor: (h: number) => motor(sessizRef.current ? 0 : h), tikirti: () => sesli(tikirti), tok: (g: number) => sesli(() => tok(g)) }
    const lamba = (i: number, acik: boolean) => lambalar.current?.children[i].classList.toggle("kura-yanik", acik)
    const kur = Kure.kur(t, havuz.map((_, i) => i + 1), sesler, lamba).then((k) => {
      if (kapandi) return k.kapat()
      kure.current = k
      const goz = new ResizeObserver(() => k.boyutla())
      goz.observe(t)
      kapat = () => {
        goz.disconnect()
        k.kapat()
        kure.current = null
      }
    })
    // Without WebGL2 the machine stays empty, but the draw still works.
    kur.catch((e) => console.warn("Makine çizilemiyor:", e)).then(() => kapandi || setHazir(true))
    return () => {
      kapandi = true
      kapat()
    }
  }, [havuz])

  const cek = () => {
    if (!kalan.length || cekiliyor) return
    pencere.current?.close()
    if (!sessiz) sesAc()
    setCikan(null)
    setCekiliyor(true)
    const secildi = (no: number) => {
      const afis = havuz![no - 1].image
      if (afis) new Image().src = poster(afis, 400)
    }
    const bitti = (no: number) => {
      setKalan((l) => l.filter((x) => x !== no))
      setCikan(no)
      setCekiliyor(false)
    }
    // the ball that falls out of the drum decides; without a drum (no WebGL2) a random one
    if (kure.current) kure.current.cek(secildi, bitti, matchMedia("(prefers-reduced-motion: reduce)").matches)
    else bitti(kalan[Math.floor(Math.random() * kalan.length)])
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
    if (!sessiz) motor(0)
    setSessiz(!sessiz)
  }

  return (
    <>
      <style>{CSS}</style>
      <div className="flex items-start justify-between gap-4 px-5 sm:px-8 lg:absolute lg:inset-x-0 lg:top-10 lg:px-12">
        <div className="min-w-0 lg:max-w-[260px]">
          <h1 className="text-[34px] leading-[1] font-semibold tracking-[-0.035em] sm:text-[44px] lg:text-[clamp(48px,4.6vw,76px)] lg:leading-[.94]">
            Film <br className="hidden lg:block" />
            Kurası
          </h1>
          <p className="mt-3 text-body lg:mt-5">{havuz ? `Fanusta izlemediğiniz ${kalan.length} film var. Her top bir film.` : "Filmler hazırlanıyor…"}</p>
          {uyari && <p className="mt-1 text-sm text-red-600">İzledikleriniz alınamadı, izlediğiniz bir film çıkabilir.</p>}
        </div>
        <div className="flex shrink-0 gap-2">
          <Dugme ad={sessiz ? "Sesi aç" : "Sesi kapat"} onClick={sesDegistir}>
            {sessiz ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </Dugme>
          <Tema />
        </div>
      </div>

      {/* the Blender render, the live balls and arms (with the front render drawn over them), the lamps, the button cap:
          see lib/kure and film-kura/sahne/sahne.py */}
      <div
        className={`kura-sahne relative mx-auto ${hazir ? "" : "kura-bos"} ${cekiliyor ? "kura-cekiliyor" : ""}`}
        style={{ aspectRatio: `${sahne.en} / ${sahne.boy}`, "--dx": `${sahne.dugme[0]}%`, "--dy": `${sahne.dugme[1]}%`, "--dw": `${sahne.dugme[2]}%`, "--dw-n": sahne.dugme[2], "--ox": `-${sahne.dugme[0]}%`, "--oy": `-${sahne.dugme[1]}%` } as React.CSSProperties}
      >
        <img src="/kura/arka.webp" alt="" className="kura-arka" />
        <canvas ref={tuval} aria-hidden />
        <div ref={lambalar} aria-hidden>
          {sahne.lambalar.map(([, x, y], i) => (
            <i key={i} className="kura-lamba" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * -0.11}s` }} />
          ))}
        </div>
        <button onClick={cek} disabled={cekiliyor || !hazir} className="kura-dugme">
          <img src="/kura/dugme.webp" alt="" />
          <span>{cekiliyor ? "···" : "ÇEK"}</span>
        </button>
      </div>

      <p aria-live="polite" className="min-h-12 px-5 text-center text-body lg:absolute lg:bottom-12 lg:left-12 lg:max-w-[250px] lg:px-0 lg:text-left">
        {film && (
          <>
            <span className="block text-sm">Son çıkan, {cikan} numara</span>
            <span className="font-medium text-ink">{film.title}</span>, IMDb {film.imdb?.toFixed(1) ?? "puanı yok"}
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
          <div key={film.id} className="relative w-full max-w-[680px]">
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
export function Bilet({ film, no }: { film: Film; no?: number }) {
  return (
    <div className="kura-bilet">
      <div className="kura-kagit flex flex-col sm:flex-row">
        <div className="flex min-w-0 flex-1 items-center gap-4 p-5 sm:gap-7 sm:p-7">
          {film.image && (
            <img src={poster(film.image, 400)} alt={`${film.title} afişi`} className="aspect-[2/3] w-[116px] shrink-0 rounded-[5px] object-cover shadow-[0_8px_22px_rgb(0_0_0/.35)] sm:w-[168px]" />
          )}
          <div className="min-w-0">
            {no && (
              <span aria-label={`${no} numaralı top`} className="kura-top">
                {no}
              </span>
            )}
            <h2 className="mt-3 text-2xl leading-[1.08] font-semibold tracking-tight text-balance break-words sm:text-[36px]">{film.title}</h2>
            {film.year && <p className="mt-2 text-lg text-body tabular-nums">{film.year}</p>}
            <a href={`https://www.imdb.com/title/${film.id}/`} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm text-body underline underline-offset-4 hover:text-ink">
              IMDb&apos;de aç
            </a>
          </div>
        </div>
        <div className="kura-kocan flex h-[92px] shrink-0 items-center justify-center gap-4 sm:h-auto sm:w-[168px] sm:flex-col sm:gap-1">
          <span className="text-sm font-semibold">IMDb puanı</span>
          <span className="text-5xl font-semibold tracking-tight tabular-nums sm:text-[64px] sm:leading-none">{film.imdb?.toFixed(1) ?? "–"}</span>
          {film.imdb === null && <span className="text-xs">Henüz puan yok</span>}
        </div>
      </div>
    </div>
  )
}

export function Konfeti() {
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
export function useTercih(anahtar: string) {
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
export function Tema() {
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

export function Dugme({ ad, onClick, children }: { ad: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-label={ad} title={ad} className="grid size-11 place-items-center rounded-md border border-line text-ink hover:bg-code">
      {children}
    </button>
  )
}

export const CSS = `
:root[data-tema="koyu"] {
  color-scheme: dark;
  --color-ink: #f2f2f5; --color-body: #b4b4be; --color-line: #33333c; --color-code: #1e1e25;
}
:root[data-tema="koyu"] body { background: #121217; }
body:has(.kura-sahne) { background: radial-gradient(120% 90% at 50% 38%, #fff 0%, #f1f3f7 45%, #d3d8e1 100%) fixed; }
:root[data-tema="koyu"] body:has(.kura-sahne) { background: radial-gradient(90% 80% at 50% 40%, #3a1a1e 0%, #1a0f14 48%, #0a080b 100%) fixed; }
.kura-sahne { container-type: inline-size; width: min(100vw, (100dvh - 190px) * .759, 820px); transition: opacity .7s, transform .7s cubic-bezier(.2,.8,.3,1); }
@media (min-width: 1024px) { .kura-sahne { width: min(100vw - 600px, (100dvh - 12px) * .759, 1000px); } }
.kura-bos { opacity: 0; transform: translateY(14px); }
.kura-sahne > img, .kura-sahne > canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; user-select: none; }
/* the floor shadow fades out before the edge of the picture */
.kura-arka { mask: linear-gradient(90deg, transparent, #000 6%, #000 94%, transparent), linear-gradient(0deg, transparent, #000 4%); mask-composite: intersect; }
/* a lit lamp: white-hot in the middle, orange glow around it */
.kura-lamba { position: absolute; width: 9%; aspect-ratio: 1; margin: -4.5% 0 0 -4.5%; border-radius: 50%; pointer-events: none; opacity: 0; transition: opacity .18s; background: radial-gradient(circle, #fffbe8 0%, #ffe08a 9%, #ff9a2e 15%, rgb(255 110 20 / .42) 24%, rgb(255 90 10 / .12) 45%, transparent 68%); }
.kura-cekiliyor .kura-lamba { animation: kura-kosu 1.43s linear infinite; }
.kura-cekiliyor .kura-lamba.kura-yanik, .kura-lamba.kura-yanik { opacity: 1; animation: none; }
.kura-dugme { position: absolute; left: var(--dx); top: var(--dy); width: var(--dw); aspect-ratio: 1; translate: -50% -50%; border-radius: 50%; cursor: pointer; }
/* the cap is rendered on a full-size transparent picture, so it lines up with the machine by itself */
.kura-dugme img { position: absolute; max-width: none; width: calc(10000% / var(--dw-n)); left: 50%; top: 50%; translate: var(--ox) var(--oy); pointer-events: none; transition: filter .12s; }
.kura-dugme span { position: absolute; inset: 0; display: grid; place-items: center; font-weight: 700; font-size: 3.1cqw; letter-spacing: .06em; color: #4a2500; text-shadow: 0 1px 0 rgb(255 235 170 / .75); }
.kura-dugme { transition: scale .12s; }
.kura-dugme::before { content: ""; position: absolute; inset: -22%; border-radius: 50%; }
.kura-dugme:hover:enabled img { filter: brightness(1.12); }
.kura-dugme:active:enabled, .kura-dugme:disabled { scale: .955; cursor: default; }
.kura-dugme:active img, .kura-dugme:disabled img { filter: brightness(.82); }
.kura-dugme:focus-visible { outline: 3px solid #fff; outline-offset: 3px; }
.kura-pencere[open] { display: grid; }
.kura-pencere::backdrop { background: rgb(10 10 14 / .72); }
.kura-bilet { filter: drop-shadow(0 24px 40px rgb(0 0 0 / .5)); animation: kura-gel .6s cubic-bezier(.2,.9,.3,1.2); }
/* punched notches where the stub tears off: left and right on a phone, top and bottom on a wide screen */
.kura-kagit {
  --k: 92px; border-radius: 12px; overflow: hidden; background: #fffdf8;
  mask: radial-gradient(circle 11px at 0 calc(100% - var(--k)), #0000 97%, #000), radial-gradient(circle 11px at 100% calc(100% - var(--k)), #0000 97%, #000);
  mask-composite: intersect;
}
.kura-kocan { background: #f5c518; color: #111113; border-top: 2px dashed rgb(0 0 0 / .3); }
@media (min-width: 640px) {
  .kura-kagit { --k: 168px; mask-image: radial-gradient(circle 13px at calc(100% - var(--k)) 0, #0000 97%, #000), radial-gradient(circle 13px at calc(100% - var(--k)) 100%, #0000 97%, #000); }
  .kura-kocan { border-top: 0; border-left: 2px dashed rgb(0 0 0 / .3); }
}
:root[data-tema="koyu"] .kura-kagit { background: #211a1f; }
.kura-top { display: inline-grid; place-items: center; width: 50px; aspect-ratio: 1; border-radius: 50%; color: #14110a; font: 700 18px/1 "Helvetica Neue", Arial, sans-serif; background: radial-gradient(circle at 36% 24%, rgb(255 255 255 / .9), transparent 22%), radial-gradient(circle at 42% 36%, #ffdf6b, #f0b51c 52%, #a86c05 105%); box-shadow: 0 4px 9px rgb(0 0 0 / .3); }
.kura-konfeti { position: absolute; width: 9px; height: 14px; opacity: 0; animation: kura-dus 2.2s cubic-bezier(.1,.7,.4,1) both; }
@keyframes kura-gel { from { opacity: 0; transform: translateY(24px) rotate(-3deg) scale(.85); } }
@keyframes kura-dus {
  0% { opacity: 1; transform: none; }
  55% { opacity: 1; }
  100% { opacity: 0; transform: translate(var(--x), calc(var(--y) + 320px)) rotate(var(--r)); }
}
@keyframes kura-kosu { 0% { opacity: .9; } 22% { opacity: 0; } 100% { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .kura-bilet { animation: none; } .kura-konfeti { display: none; } }
`
