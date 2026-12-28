// The lottery machine's sounds, made in the browser (Web Audio): no audio files. Browsers allow sound only after a click,
// so sesAc() must run inside the draw button's handler.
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

/** Balls knocking against each other and the arms while the drum turns. */
export function tikirti() {
  const kol = Math.random() < 0.12 // now and then a ball hits metal
  nota((kol ? 2100 : 850) + Math.random() * 900, Math.random() * 0.03, kol ? 0.05 : 0.028, 0.03 + Math.random() * 0.06, "triangle", kol ? 1700 : 480)
}

/** A poster passing the pointer; u (0-1) is how far the draw is: louder and deeper as it slows down. */
export function tik(u: number) {
  nota(1500 - 500 * u, 0, 0.045, 0.1 + 0.16 * u, "triangle", 420)
}

/** The caught ball hitting something; guc 0-1. */
export function tok(guc: number) {
  nota(420, 0, 0.11, 0.1 + 0.3 * guc, "sine", 130)
  nota(1300, 0, 0.03, 0.05 + 0.1 * guc, "triangle", 500)
}

let hiz: { ses: GainNode; suzgec: BiquadFilterNode } | null = null

/** The motor and the rolling pile: a loop of low noise that follows the drum's speed (0-1). */
export function motor(h: number) {
  if (!ctx) return
  if (!hiz) {
    if (h <= 0) return
    const tampon = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const v = tampon.getChannelData(0)
    for (let i = 0; i < v.length; i++) v[i] = Math.random() * 2 - 1
    const kaynak = ctx.createBufferSource()
    kaynak.buffer = tampon
    kaynak.loop = true
    const suzgec = ctx.createBiquadFilter()
    suzgec.type = "lowpass"
    const ses = ctx.createGain()
    ses.gain.value = 0
    kaynak.connect(suzgec).connect(ses).connect(ctx.destination)
    kaynak.start()
    hiz = { ses, suzgec }
  }
  hiz.ses.gain.setTargetAtTime(0.2 * h, ctx.currentTime, 0.08)
  hiz.suzgec.frequency.setTargetAtTime(90 + 260 * h, ctx.currentTime, 0.08)
}

/** Ta-ta-ta-taaa. */
export function zafer() {
  ;[523, 659, 784].forEach((f, i) => nota(f, i * 0.12, 0.2, 0.2, "triangle"))
  ;[523, 659, 784, 1047].forEach((f) => nota(f, 0.38, 1.3, 0.13, "triangle"))
  ;[2093, 2637, 3136, 4186].forEach((f, i) => nota(f, 0.5 + i * 0.09, 0.35, 0.05, "sine"))
}
