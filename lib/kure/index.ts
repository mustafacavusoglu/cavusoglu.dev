// The lottery globe behind /kura: runs the physics (fizik.ts) and the drawing (cizim.ts) together. No React here.
import { Cizim } from "./cizim"
import { Fizik, rampaZ, type Sesler } from "./fizik"

export class Kure {
  private kare = 0
  private son = 0
  private bitti: (() => void) | null = null

  /** Rejects if the browser has no WebGL2. */
  static async kur(canvas: HTMLCanvasElement, nolar: number[], ses: Sesler) {
    return new Kure(await Cizim.kur(canvas, Math.max(...nolar)), nolar, ses)
  }

  private fizik: Fizik
  private constructor(private cizim: Cizim, nolar: number[], private ses: Sesler) {
    this.fizik = new Fizik(nolar, ses, () => this.bitti?.())
    this.ciz()
  }

  boyutla() {
    this.cizim.boyutla()
    this.ciz()
  }

  /** Mixes the balls and drops this one through the gate. hemen: no animation. */
  cek(no: number, bitti: () => void, hemen: boolean) {
    this.bitti = bitti
    this.fizik.cek(no, hemen)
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
    this.ses.ruzgar(false)
  }

  private ciz() {
    const { toplar, r, cikan } = this.fizik
    this.cizim.ciz(toplar, r, cikan, cikan ? rampaZ(cikan.x) + 0.012 : 0)
  }
}
