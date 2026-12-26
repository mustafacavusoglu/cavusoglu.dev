// The wheel's sounds, made in the browser (Web Audio): no audio files. Browsers allow sound only after a click,
// so sesAc() must run inside the spin button's handler.
let ctx: AudioContext | null = null

export function sesAc() {
  ctx ??= new AudioContext()
  if (ctx.state === "suspended") void ctx.resume()
}

function nota(frek: number, bas: number, sure: number, guc: number, tip: OscillatorType, bitis = frek) {
  if (!ctx) return
  const t = ctx.currentTime + bas
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.type = tip
  o.frequency.setValueAtTime(frek, t)
  o.frequency.exponentialRampToValueAtTime(bitis, t + sure)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(guc, t + 0.004)
  g.gain.exponentialRampToValueAtTime(0.0001, t + sure)
  o.connect(g).connect(ctx.destination)
  o.start(t)
  o.stop(t + sure + 0.02)
}

/** The pointer hitting a pin; u (0-1) is how far the spin is: louder and deeper as the wheel slows down. */
export function tik(u: number) {
  nota(1500 - 500 * u, 0, 0.045, 0.12 + 0.16 * u, "triangle", 420)
}

/** Ta-ta-ta-taaa. */
export function zafer() {
  ;[523, 659, 784].forEach((f, i) => nota(f, i * 0.12, 0.2, 0.2, "triangle"))
  ;[523, 659, 784, 1047].forEach((f) => nota(f, 0.38, 1.3, 0.13, "triangle"))
  ;[2093, 2637, 3136, 4186].forEach((f, i) => nota(f, 0.5 + i * 0.09, 0.35, 0.05, "sine"))
}
