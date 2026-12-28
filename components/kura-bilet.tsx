"use client"

import { useState } from "react"

export type Film = { id: string; title: string; year: number | null; image: string | null; imdb: number | null }

// IMDb serves any width from the same URL: ._V1_.jpg → ._V1_UX<w>_.jpg
export const poster = (url: string, w: number) => url.replace(/\._V1_.*\.jpg$/, `._V1_UX${w}_.jpg`)

/** The winner, printed on a cinema ticket: the stub carries the IMDb score. */
export function Bilet({ film }: { film: Film }) {
  return (
    <div className="kura-bilet">
      <div className="kura-kagit flex flex-col sm:flex-row">
        <div className="flex min-w-0 flex-1 items-center gap-4 p-5 sm:gap-7 sm:p-7">
          {film.image && (
            <img src={poster(film.image, 400)} alt={`${film.title} afişi`} className="aspect-[2/3] w-[116px] shrink-0 rounded-[5px] object-cover shadow-[0_8px_22px_rgb(0_0_0/.35)] sm:w-[168px]" />
          )}
          <div className="min-w-0">
            <h2 className="text-2xl leading-[1.08] font-semibold tracking-tight text-balance break-words sm:text-[36px]">{film.title}</h2>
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
