// The lottery machine behind /kura: runs the physics (fizik.ts) and the drawing (cizim.ts) together. No React here.
import { Cizim } from "./cizim"
import { Fizik, type Sesler } from "./fizik"
import sahne from "./sahne.json"

export class Kure {
  private kare = 0
  private son = 0
  private yanan = ""

  /** lamba(i, on): a lamp under the rail switches. Rejects if the browser has no WebGL2. */
  static async kur(canvas: HTMLCanvasElement, nolar: number[], ses: Sesler, lamba: (i: number, acik: boolean) => void) {
    return new Kure(await Cizim.kur(canvas, Math.max(...nolar)), new Fizik(nolar, ses), ses, lamba)
  }

  private constructor(private cizim: Cizim, private fizik: Fizik, private ses: Sesler, private lamba: (i: number, acik: boolean) => void) {
    this.ciz()
  }

  boyutla() {
    this.cizim.boyutla()
    this.ciz()
  }

  /** Turns the drum until a ball falls. secildi: the ball enters the port; bitti: it lies on the rail. */
  cek(secildi: (no: number) => void, bitti: (no: number) => void, hemen: boolean) {
    this.fizik.secildi = secildi
    this.fizik.bitti = bitti
    this.fizik.cek(hemen)
    cancelAnimationFrame(this.kare)
    this.son = performance.now()
    const dongu = (t: number) => {
      this.fizik.ilerle((t - this.son) / 1000)
      this.son = t
      this.ciz()
      if (!this.fizik.sakin) this.kare = requestAnimationFrame(dongu) // stops once everything lies still
    }
    this.kare = requestAnimationFrame(dongu)
  }

  kapat() {
    cancelAnimationFrame(this.kare)
    this.ses.motor(0)
  }

  private ciz() {
    const { toplar, raf, r, aci } = this.fizik
    this.cizim.ciz([...toplar, ...raf], r, aci)
    // a lamp is lit while a ball is above it
    const yanan = sahne.lambalar.map(([x]) => (raf.some((t) => Math.abs(t.x - x) < 0.19 && t.z < 2.1) ? "1" : "0")).join("")
    if (yanan === this.yanan) return
    for (let i = 0; i < yanan.length; i++) if (yanan[i] !== (this.yanan[i] ?? "0")) this.lamba(i, yanan[i] === "1")
    this.yanan = yanan
  }
}
