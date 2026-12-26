// The globe's sounds, made in the browser (Web Audio): no audio files. Browsers allow sound only after a click,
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

/** Balls knocking against each other while they are mixed. */
export function tikirti() {
  nota(1100 + Math.random() * 1500, Math.random() * 0.03, 0.03, 0.04 + Math.random() * 0.05, "triangle", 700)
}

/** The caught ball hitting something; guc 0-1. */
export function tok(guc: number) {
  nota(420, 0, 0.11, 0.1 + 0.3 * guc, "sine", 130)
  nota(1300, 0, 0.03, 0.05 + 0.1 * guc, "triangle", 500)
}

let hava: GainNode | null = null

/** The blower: a loop of filtered noise that fades in and out. */
export function ruzgar(acik: boolean) {
  if (!ctx) return
  if (!hava) {
    const tampon = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const v = tampon.getChannelData(0)
    for (let i = 0; i < v.length; i++) v[i] = Math.random() * 2 - 1
    const kaynak = ctx.createBufferSource()
    kaynak.buffer = tampon
    kaynak.loop = true
    const suzgec = ctx.createBiquadFilter()
    suzgec.type = "bandpass"
    suzgec.frequency.value = 480
    suzgec.Q.value = 0.6
    hava = ctx.createGain()
    hava.gain.value = 0
    kaynak.connect(suzgec).connect(hava).connect(ctx.destination)
    kaynak.start()
  }
  hava.gain.setTargetAtTime(acik ? 0.16 : 0, ctx.currentTime, acik ? 0.25 : 0.12)
}

/** Ta-ta-ta-taaa. */
export function zafer() {
  ;[523, 659, 784].forEach((f, i) => nota(f, i * 0.12, 0.2, 0.2, "triangle"))
  ;[523, 659, 784, 1047].forEach((f) => nota(f, 0.38, 1.3, 0.13, "triangle"))
  ;[2093, 2637, 3136, 4186].forEach((f, i) => nota(f, 0.5 + i * 0.09, 0.35, 0.05, "sine"))
}
