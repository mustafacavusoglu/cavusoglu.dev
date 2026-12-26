"use client"

import { useEffect, useRef, useState } from "react"
import { Moon, Sun, Volume2, VolumeX } from "lucide-react"
import { sesAc, tik, zafer } from "@/lib/kura-ses"

export type Film = { id: string; title: string; year: number | null; image: string | null; imdb: number | null }

// IMDb serves any width from the same URL: ._V1_.jpg → ._V1_UX<w>_.jpg
const poster = (url: string, w: number) => url.replace(/\._V1_.*\.jpg$/, `._V1_UX${w}_.jpg`)

const DILIM = 12 // slices on the wheel
const ACI = 360 / DILIM
const LAMBA = DILIM * 2 // bulbs on the rim; each one clicks past the pointer
const R = 262 // slice radius, in the wheel's 600x600 viewBox
const SURE = 7500 // ms of one spin
const kx = R * Math.sin((ACI / 2) * (Math.PI / 180))
const ky = -R * Math.cos((ACI / 2) * (Math.PI / 180))
const KAMA = `M0 0L${-kx} ${ky}A${R} ${R} 0 0 1 ${kx} ${ky}Z`

/** n different random films (repeats only if there are fewer than n). */
function sec(liste: Film[], n: number) {
  const k = [...liste]
  for (let i = 0; i < Math.min(n, k.length); i++) {
    const j = i + Math.floor(Math.random() * (k.length - i))
    ;[k[i], k[j]] = [k[j], k[i]]
  }
  return Array.from({ length: n }, (_, i) => k[i % k.length])
}

export function Kura({ filmler }: { filmler: Film[] }) {
  const [havuz, setHavuz] = useState<Film[] | null>(null) // films not watched yet
  const [uyari, setUyari] = useState(false)
  const [dilimler, setDilimler] = useState<Film[]>([])
  const [donuyor, setDonuyor] = useState(false)
  const [kazanan, setKazanan] = useState<number | null>(null) // slice index
  const [sessiz, setSessiz] = useTercih("kura-sessiz")
  const cikan = useRef(new Set<string>())
  const aci = useRef(0)
  const kare = useRef(0)
  const cark = useRef<SVGSVGElement>(null)
  const ibre = useRef<HTMLSpanElement>(null)
  const pencere = useRef<HTMLDialogElement>(null)
  const sessizRef = useRef(false)
  sessizRef.current = sessiz

  // Whatever is on /filmler has been watched, so it never gets on the wheel.
  useEffect(() => {
    const basla = (izlenen: Set<string>) => {
      const kalan = filmler.filter((f) => !izlenen.has(f.id))
      setHavuz(kalan)
      if (kalan.length) setDilimler(sec(kalan, DILIM))
    }
    fetch("/api/filmler", { signal: AbortSignal.timeout(6000) })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.statusText))))
      .then((l: Film[]) => basla(new Set(l.map((f) => f.id))))
      .catch(() => (setUyari(true), basla(new Set())))
    return () => cancelAnimationFrame(kare.current)
  }, [filmler])

  const cevir = () => {
    if (!havuz?.length || donuyor) return
    pencere.current?.close()
    if (!sessiz) sesAc()
    if (kazanan !== null) {
      let aday = havuz.filter((f) => !cikan.current.has(f.id))
      if (aday.length < DILIM) {
        cikan.current.clear()
        aday = havuz
      }
      setDilimler(sec(aday, DILIM))
    }
    setKazanan(null)
    setDonuyor(true)

    // Every slice is a random film and the winning slice is random too, so each film has the same chance.
    const hedefDilim = Math.floor(Math.random() * DILIM)
    const ilk = aci.current
    const sapma = (Math.random() - 0.5) * (ACI - 5) // anywhere inside the slice, but never on its edge
    const yol = 360 * 6 + ((((-hedefDilim * ACI + sapma - ilk) % 360) + 360) % 360)
    const sure = matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : SURE
    const t0 = performance.now()
    let civi = Math.floor(ilk / (360 / LAMBA)), sonTik = 0, egim = 0

    const adim = (t: number) => {
      const u = Math.min(1, Math.max(0, (t - t0) / sure))
      aci.current = ilk + yol * (1 - (1 - u) ** 3.6)
      const simdi = Math.floor(aci.current / (360 / LAMBA))
      egim *= 0.82
      if (simdi !== civi) {
        civi = simdi
        egim = -24
        if (!sessizRef.current && t - sonTik > 45) {
          sonTik = t
          tik(u)
        }
      }
      cark.current!.style.transform = `rotate(${aci.current}deg)`
      ibre.current!.style.transform = `rotate(${egim}deg)`
      if (u < 1) return void (kare.current = requestAnimationFrame(adim))
      aci.current %= 360
      ibre.current!.style.transform = ""
      setKazanan(hedefDilim)
      setDonuyor(false)
    }
    kare.current = requestAnimationFrame(adim)
  }

  const film = kazanan === null ? null : dilimler[kazanan]
  useEffect(() => {
    if (!film) return
    cikan.current.add(film.id)
    // a beat to see where the wheel stopped before the ticket covers it
    const z = setTimeout(() => {
      if (!sessizRef.current) zafer()
      pencere.current?.showModal()
    }, 1000)
    return () => clearTimeout(z)
  }, [film])

  return (
    <>
      <style>{CSS}</style>
      <div className="flex items-start justify-between gap-4 px-5 sm:px-6">
        <div className="min-w-0">
          <h1 className="font-mono text-[28px] font-semibold tracking-tight sm:text-[32px]">Film Kurası</h1>
          <p className="mt-2 text-body">
            {havuz ? `Kurada izlemediğiniz ${havuz.length} film var. Her çevirişte ${DILIM} tanesi çarka rastgele dizilir.` : "Filmler hazırlanıyor…"}
          </p>
          {uyari && <p className="mt-1 text-sm text-red-600">İzledikleriniz alınamadı, izlediğiniz bir film çıkabilir.</p>}
        </div>
        <div className="flex shrink-0 gap-2">
          <Dugme ad={sessiz ? "Sesi aç" : "Sesi kapat"} onClick={() => setSessiz(!sessiz)}>
            {sessiz ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </Dugme>
          <Tema />
        </div>
      </div>

      <div className={`kura-sahne relative mx-auto mt-10 aspect-square ${donuyor ? "kura-donuyor" : ""}`}>
        <svg ref={cark} viewBox="-300 -300 600 600" aria-hidden className="size-full rounded-full will-change-transform">
          <defs>
            <clipPath id="kura-kama">
              <path d={KAMA} />
            </clipPath>
          </defs>
          <circle r="298" fill="#8f1d16" />
          <circle r="290" fill="#b8281e" />
          {Array.from({ length: DILIM }, (_, i) => {
            const f = dilimler[i]
            return (
              <g key={i} transform={`rotate(${i * ACI})`}>
                <path d={KAMA} fill={i % 2 ? "#2b2b35" : "#3b3b48"} />
                {f && (
                  <g key={f.id} className="kura-afis" clipPath="url(#kura-kama)" style={{ opacity: kazanan !== null && kazanan !== i ? 0.28 : undefined }}>
                    {f.image ? (
                      <image href={poster(f.image, 300)} x="-70" y={-R} width="140" height="212" preserveAspectRatio="xMidYMin slice" />
                    ) : (
                      <text transform="rotate(-90)" x={R - 14} dy="6" textAnchor="end" fill="#fff" fontSize="17">
                        {f.title.length > 18 ? f.title.slice(0, 17) + "…" : f.title}
                      </text>
                    )}
                  </g>
                )}
              </g>
            )
          })}
          {Array.from({ length: DILIM }, (_, i) => (
            <line key={i} y1={-R} transform={`rotate(${(i + 0.5) * ACI})`} stroke="#f7ecd0" strokeWidth="3" />
          ))}
          <circle r={R} fill="none" stroke="#f7ecd0" strokeWidth="4" />
          <g className="kura-lambalar">
            {Array.from({ length: LAMBA }, (_, i) => (
              <circle key={i} cy="-277" r="6.5" transform={`rotate(${(i * 360) / LAMBA})`} />
            ))}
          </g>
        </svg>

        <span ref={ibre} aria-hidden className="kura-ibre">
          <svg viewBox="0 -5 40 63" className="size-full">
            <path d="M20 57L4 20a17 17 0 1 1 32 0Z" fill="#f5c518" stroke="#111113" strokeWidth="2.5" strokeLinejoin="round" />
            <circle cx="20" cy="17" r="5" fill="#111113" />
          </svg>
        </span>

        <button onClick={cevir} disabled={donuyor || !havuz?.length} className="kura-gobek font-semibold">
          {donuyor ? "…" : film ? "Tekrar" : "Çevir"}
        </button>
      </div>

      <p aria-live="polite" className="mt-6 min-h-6 px-5 text-center text-body">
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
            <Bilet film={film} />
            <div className="relative z-20 mt-5 flex justify-center gap-3">
              <button autoFocus onClick={cevir} className="min-h-12 rounded-md bg-[#f5c518] px-6 font-semibold text-black hover:bg-[#ffd541]">
                Tekrar Çevir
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
function Bilet({ film }: { film: Film }) {
  return (
    <div className="kura-bilet flex flex-col sm:flex-row">
      <div className="flex min-w-0 flex-1 items-center gap-4 p-5 sm:gap-6 sm:p-6">
        {film.image && <img src={poster(film.image, 400)} alt={`${film.title} afişi`} className="aspect-[2/3] w-[112px] shrink-0 rounded-md object-cover sm:w-[150px]" />}
        <div className="min-w-0">
          <p className="text-sm text-body">Kuradan çıkan film</p>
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
.kura-sahne { width: min(560px, calc(100vw - 32px)); filter: drop-shadow(0 14px 28px rgb(0 0 0 / .22)); }
.kura-afis { transition: opacity .5s; animation: kura-belir .6s; }
.kura-lambalar circle { fill: #ffe9a8; }
.kura-donuyor .kura-lambalar circle { animation: kura-yan .36s steps(1) infinite; }
.kura-donuyor .kura-lambalar circle:nth-child(odd) { animation-delay: -.18s; }
.kura-ibre { position: absolute; top: -4.4%; left: 50%; width: 7.4%; margin-left: -3.7%; aspect-ratio: 40 / 63; transform-origin: 50% 35%; }
.kura-gobek {
  position: absolute; inset: 0; margin: auto; width: 23%; aspect-ratio: 1; border-radius: 50%;
  background: #f5c518; color: #111113; border: 4px solid #f7ecd0; font-size: clamp(16px, 4.4vw, 24px);
  box-shadow: 0 0 0 3px #8f1d16, 0 4px 14px rgb(0 0 0 / .45); cursor: pointer; transition: transform .15s, background .15s;
}
.kura-gobek:hover:enabled { background: #ffd541; transform: scale(1.05); }
.kura-gobek:active:enabled { transform: scale(.96); }
.kura-gobek:focus-visible { outline: 3px solid var(--color-accent); outline-offset: 5px; }
.kura-gobek:disabled { cursor: default; }
.kura-pencere[open] { display: grid; }
.kura-pencere::backdrop { background: rgb(10 10 14 / .72); }
.kura-bilet { border-radius: 10px; overflow: hidden; background: #fff; animation: kura-gel .55s cubic-bezier(.2,.9,.3,1.25); }
:root[data-tema="koyu"] .kura-bilet { background: var(--color-code); }
.kura-kocan { border-top: 3px dotted #fff; }
:root[data-tema="koyu"] .kura-kocan { border-color: var(--color-code); }
@media (min-width: 640px) { .kura-kocan { border-top: 0; border-left: 3px dotted #fff; } }
.kura-konfeti { position: absolute; width: 9px; height: 14px; opacity: 0; animation: kura-dus 2.2s cubic-bezier(.1,.7,.4,1) both; }
@keyframes kura-belir { from { opacity: 0; } }
@keyframes kura-yan { 50% { fill: #7a2a1c; } }
@keyframes kura-gel { from { opacity: 0; transform: translateY(24px) rotate(-3deg) scale(.85); } }
@keyframes kura-dus {
  0% { opacity: 1; transform: none; }
  55% { opacity: 1; }
  100% { opacity: 0; transform: translate(var(--x), calc(var(--y) + 320px)) rotate(var(--r)); }
}
@media (prefers-reduced-motion: reduce) { .kura-bilet, .kura-afis, .kura-lambalar circle { animation: none !important; } .kura-konfeti { display: none; } }
`
