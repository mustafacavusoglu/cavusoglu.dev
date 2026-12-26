"use client"

import { useEffect, useRef, useState } from "react"
import { Moon, Sun } from "lucide-react"

export type Film = { id: string; title: string; year: number | null; image: string | null; imdb: number | null }

// IMDb serves any width from the same URL: ._V1_.jpg → ._V1_UX<w>_.jpg
const poster = (url: string, w: number) => url.replace(/\._V1_.*\.jpg$/, `._V1_UX${w}_.jpg`)

const YAN = 5 // posters kept on each side of the winner, so the next draw starts from what is on screen
const TUR = 42 // posters that fly by in one draw
const konum = (i: number) => `translateX(calc((var(--w) + 12px) * ${-i} - var(--w) / 2))`

export function Kura({ filmler }: { filmler: Film[] }) {
  // The first strip is not random: the server and the browser must render the same posters.
  const [serit, setSerit] = useState(() => Array.from({ length: YAN * 2 + 1 }, (_, i) => filmler[(i * 7) % filmler.length]))
  const [merkez, setMerkez] = useState(YAN)
  const [donuyor, setDonuyor] = useState(false)
  const [kazanan, setKazanan] = useState<Film | null>(null)
  const cikan = useRef(new Set<string>())
  const ray = useRef<HTMLDivElement>(null)

  const cek = () => {
    let havuz = filmler.filter((f) => !cikan.current.has(f.id))
    if (!havuz.length) {
      cikan.current.clear()
      havuz = filmler
    }
    const rastgele = (l: Film[]) => l[Math.floor(Math.random() * l.length)]
    const film = rastgele(havuz)
    cikan.current.add(film.id)
    const yeni = [...serit.slice(merkez - YAN, merkez + YAN + 1), ...Array.from({ length: TUR + YAN }, () => rastgele(filmler))]
    const hedef = yeni.length - 1 - YAN
    yeni[hedef] = film
    setKazanan(null)
    setSerit(yeni)
    setMerkez(YAN)
    setDonuyor(true)
    if (film.image) new Image().src = poster(film.image, 400)
  }

  // Runs once the new strip is on the page, so the animation never moves the old one.
  useEffect(() => {
    if (!donuyor) return
    const hedef = serit.length - 1 - YAN
    const azHareket = matchMedia("(prefers-reduced-motion: reduce)").matches
    const a = ray.current!.animate([{ transform: konum(YAN) }, { transform: konum(hedef) }], {
      duration: azHareket ? 1 : 5500,
      easing: "cubic-bezier(.15,.7,.1,1)",
      fill: "forwards",
    })
    a.onfinish = () => {
      setMerkez(hedef)
      setKazanan(serit[hedef])
      setDonuyor(false)
    }
    return () => a.cancel()
  }, [donuyor, serit])

  return (
    <>
      <style>{CSS}</style>
      <div className="flex items-start justify-between gap-4 px-5 sm:px-6">
        <div>
          <h1 className="font-mono text-[28px] font-semibold tracking-tight sm:text-[32px]">Film Kurası</h1>
          <p className="mt-2 text-body">Bu akşam ne izlesek? Kurada {filmler.length} film var.</p>
        </div>
        <Tema />
      </div>

      <div className="kura-sahne relative mt-10 overflow-hidden py-5">
        <div ref={ray} className="relative left-1/2 flex w-max gap-3" style={{ transform: konum(merkez) }}>
          {serit.map((f, i) => (
            <div
              key={i}
              className={`aspect-[2/3] w-[var(--w)] shrink-0 overflow-hidden rounded-md bg-code transition duration-500 ${kazanan && i !== merkez ? "opacity-25" : ""} ${kazanan && i === merkez ? "scale-[1.06]" : ""}`}
            >
              {f.image ? (
                <img src={poster(f.image, 300)} alt="" className="size-full object-cover" />
              ) : (
                <span className="grid size-full place-items-center p-2 text-center text-sm text-body">{f.title}</span>
              )}
            </div>
          ))}
        </div>
        <span aria-hidden className="kura-ok top-0" />
        <span aria-hidden className="kura-ok bottom-0 rotate-180" />
      </div>

      <div className="mt-6 flex flex-col items-center gap-8 px-5 sm:px-6">
        <button
          onClick={cek}
          disabled={donuyor}
          className="min-h-12 rounded-md bg-accent px-8 text-base font-medium text-white hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
        >
          {donuyor ? "Çekiliyor…" : kazanan ? "Tekrar Çek" : "Film Çek"}
        </button>
        <div aria-live="polite" className="w-full">
          {kazanan && <Bilet film={kazanan} />}
        </div>
      </div>
    </>
  )
}

/** The winner, printed on a cinema ticket: the stub carries the IMDb score. */
function Bilet({ film }: { film: Film }) {
  return (
    <div className="relative mx-auto max-w-[600px]">
      <Konfeti />
      <div className="kura-bilet flex flex-col sm:flex-row">
        <div className="flex min-w-0 flex-1 items-center gap-4 p-5 sm:gap-5 sm:p-6">
          {film.image && <img src={poster(film.image, 400)} alt={`${film.title} afişi`} className="aspect-[2/3] w-[96px] shrink-0 rounded-md object-cover sm:w-[120px]" />}
          <div className="min-w-0">
            <p className="text-sm text-body">Kuradan çıkan film</p>
            <h2 className="mt-1 text-2xl leading-tight font-semibold text-balance break-words sm:text-[30px]">{film.title}</h2>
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
    </div>
  )
}

function Konfeti() {
  const [parcalar] = useState(() =>
    Array.from({ length: 48 }, (_, i) => {
      const aci = Math.random() * Math.PI * 2
      const hiz = 120 + Math.random() * 260
      return {
        "--x": `${Math.cos(aci) * hiz}px`,
        "--y": `${Math.sin(aci) * hiz * 0.6 - 120}px`,
        "--r": `${Math.random() * 900 - 450}deg`,
        background: ["#f5c518", "#1f4fd1", "#d6402b", "#8a8a93"][i % 4],
        animationDelay: `${Math.random() * 120}ms`,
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

/** Light by default whatever the OS says; the choice is remembered. Only this page has a dark mode. */
function Tema() {
  const [koyu, setKoyu] = useState(false)
  useEffect(() => {
    try {
      setKoyu(localStorage.getItem("kura-tema") === "koyu")
    } catch {}
    return () => void delete document.documentElement.dataset.tema
  }, [])
  useEffect(() => {
    document.documentElement.dataset.tema = koyu ? "koyu" : "acik"
  }, [koyu])
  const degistir = () => {
    setKoyu(!koyu)
    try {
      localStorage.setItem("kura-tema", koyu ? "acik" : "koyu")
    } catch {}
  }
  return (
    <button
      onClick={degistir}
      aria-label={koyu ? "Açık temaya geç" : "Koyu temaya geç"}
      title={koyu ? "Açık Tema" : "Koyu Tema"}
      className="grid size-11 shrink-0 place-items-center rounded-md border border-line text-ink hover:bg-code"
    >
      {koyu ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  )
}

const CSS = `
:root[data-tema="koyu"] {
  color-scheme: dark;
  --color-ink: #f2f2f5; --color-body: #b4b4be; --color-line: #33333c; --color-code: #1e1e25;
}
:root[data-tema="koyu"] body { background: #121217; }
.kura-sahne { --w: 128px; mask-image: linear-gradient(90deg, transparent, #000 14%, #000 86%, transparent); }
@media (min-width: 640px) { .kura-sahne { --w: 168px; } }
.kura-ok { position: absolute; left: 50%; margin-left: -9px; border: 9px solid transparent; border-top: 12px solid var(--color-ink); border-bottom: 0; }
.kura-bilet { border: 1px solid var(--color-line); border-radius: 10px; overflow: hidden; background: var(--color-code); animation: kura-gel .5s cubic-bezier(.2,.9,.3,1.2); }
.kura-kocan { border-top: 3px dotted var(--color-code); }
@media (min-width: 640px) { .kura-kocan { border-top: 0; border-left: 3px dotted var(--color-code); } }
.kura-konfeti { position: absolute; width: 8px; height: 13px; opacity: 0; animation: kura-dus 1.8s cubic-bezier(.1,.7,.4,1) both; }
@keyframes kura-gel { from { opacity: 0; transform: translateY(16px) scale(.96); } }
@keyframes kura-dus {
  0% { opacity: 1; transform: none; }
  55% { opacity: 1; }
  100% { opacity: 0; transform: translate(var(--x), calc(var(--y) + 260px)) rotate(var(--r)); }
}
@media (prefers-reduced-motion: reduce) { .kura-bilet { animation: none; } .kura-konfeti { display: none; } }
`
