// The lottery globe behind /kura: physics and drawing on one canvas, no React.
// All lengths are in stage units (EN x BOY); the canvas is scaled to whatever size CSS gives it.

export const EN = 600
export const BOY = 760
const CX = 300, CY = 285, RK = 275 // the glass globe
const KAPI = CY + RK // the gate at its bottom
const G = 1500
const DT = 1 / 120
const KARISMA = 4.2 // seconds of mixing
const RAMPA = { x1: 350, y1: 646, x2: 112, y2: 706 } // the caught ball rolls down this, to the left
const TEPSI = 148 // and stops here
const BUYUK = 31 // its radius once it is out
const RENK = ["#f5c518", "#1f4fd1", "#d6402b", "#1e8a5a", "#7b3fb5", "#e8792b"]

type Top = { no: number; x: number; y: number; vx: number; vy: number; px: number; py: number; aci: number }
type Cikan = { no: number; x: number; y: number; vx: number; vy: number; r: number; aci: number; t: number }
export type Sesler = { ruzgar: (acik: boolean) => void; tikirti: () => void; tok: (guc: number) => void }

const topRengi = (no: number) => RENK[no % RENK.length]

export class Kure {
  private ctx: CanvasRenderingContext2D
  private toplar: Top[]
  private r: number
  private resim = new Map<number, HTMLCanvasElement>()
  private olcek = 1
  private faz: "dur" | "karis" | "sec" | "dus" = "dur"
  private sure = 0
  private secilen: Top | null = null
  private cikan: Cikan | null = null
  private bitti: (() => void) | null = null
  private kare = 0
  private son = 0
  private artik = 0
  private sakin = 0
  private sonTikirti = 0

  constructor(private canvas: HTMLCanvasElement, nolar: number[], private ses: Sesler) {
    this.ctx = canvas.getContext("2d")!
    // Balls fill about half of the globe once they settle, however many films there are.
    this.r = Math.min(26, Math.sqrt((0.42 * RK * RK) / Math.max(1, nolar.length)))
    const sutun = Math.floor((RK * 1.3) / (2 * this.r))
    this.toplar = nolar
      .map((no) => ({ no, s: Math.random() }))
      .sort((a, b) => a.s - b.s)
      .map(({ no }, i) => {
        const x = CX + ((i % sutun) - (sutun - 1) / 2) * 2 * this.r + Math.random()
        const y = CY + RK * 0.7 - Math.floor(i / sutun) * 2 * this.r
        return { no, x, y, vx: 0, vy: 0, px: x, py: y, aci: Math.random() * 6 }
      })
    for (let i = 0; i < 360; i++) this.adim() // settled before anyone sees it
    this.boyutla()
  }

  boyutla() {
    const g = this.canvas.clientWidth * Math.min(2, devicePixelRatio || 1)
    this.canvas.width = Math.round(g)
    this.canvas.height = Math.round((g * BOY) / EN)
    this.olcek = g / EN
    this.resim.clear()
    this.ciz()
  }

  /** Mixes the balls, then drops this one through the gate. hemen: no animation (reduced motion). */
  cek(no: number, bitti: () => void, hemen = false) {
    this.cikan = null
    this.bitti = bitti
    this.secilen = this.toplar.find((t) => t.no === no) ?? null
    this.sure = 0
    if (hemen) {
      this.toplar = this.toplar.filter((t) => t.no !== no)
      this.cikan = { no, x: TEPSI, y: rampaY(TEPSI) - BUYUK, vx: 0, vy: 0, r: BUYUK, aci: 0, t: 0 }
      this.ciz()
      return bitti()
    }
    this.faz = "karis"
    this.ses.ruzgar(true)
    this.basla()
  }

  kapat() {
    cancelAnimationFrame(this.kare)
    this.ses.ruzgar(false)
  }

  private basla() {
    cancelAnimationFrame(this.kare)
    this.son = performance.now()
    this.sakin = 0
    const dongu = (t: number) => {
      this.artik += Math.min(0.05, (t - this.son) / 1000)
      this.son = t
      while (this.artik >= DT) {
        this.artik -= DT
        this.adim()
      }
      this.ciz()
      if (this.faz === "dur" && this.sakin > 60) return // everything lies still: stop drawing
      this.kare = requestAnimationFrame(dongu)
    }
    this.kare = requestAnimationFrame(dongu)
  }

  private adim() {
    this.sure += DT
    if (this.faz === "karis" && this.sure > KARISMA) {
      this.faz = "sec"
      this.ses.ruzgar(false)
    }
    const hava = this.faz === "karis" ? Math.min(1, this.sure * 2.5) : 0
    const { toplar, r } = this
    let enHizli = 0

    for (const t of toplar) {
      if (this.faz === "sec" && t === this.secilen) {
        // the chosen ball sinks to the gate
        const dx = CX - t.x, dy = KAPI - r - t.y, u = Math.hypot(dx, dy)
        const h = Math.min(620, 90 + u * 5) / Math.max(u, 0.001)
        t.vx += (dx * h - t.vx) * 0.12
        t.vy += (dy * h - t.vy) * 0.12
        if (u < 5) return this.birak(t)
      } else {
        t.vy += G * DT
        if (hava) {
          // a jet from below lifts the middle, balls fall back along the glass
          const dx = (t.x - CX) / RK, derin = (t.y - CY + RK) / (2 * RK)
          t.vy -= hava * (7600 * Math.exp(-((dx / 0.34) ** 2)) * derin + 500) * DT
          t.vx += hava * (Math.sin(this.sure * 3.1) * 1100 - dx * 2600 * derin + (Math.random() - 0.5) * 9000) * DT
          t.vy += hava * (Math.random() - 0.5) * 9000 * DT
        }
      }
      const h = Math.hypot(t.vx, t.vy)
      if (h > 1250) {
        t.vx *= 1250 / h
        t.vy *= 1250 / h
      }
      t.px = t.x
      t.py = t.y
      t.x += t.vx * DT
      t.y += t.vy * DT
    }

    this.carpis()

    const surtunme = hava ? 0.999 : 0.985
    for (const t of toplar) {
      t.vx = ((t.x - t.px) / DT) * surtunme
      t.vy = ((t.y - t.py) / DT) * surtunme
      t.aci += ((t.x - t.px) / r) * 0.8
      enHizli = Math.max(enHizli, Math.abs(t.vx) + Math.abs(t.vy))
    }
    if (hava && this.sure - this.sonTikirti > 0.045) {
      this.sonTikirti = this.sure
      this.ses.tikirti()
    }
    if (this.sure < this.sonTikirti) this.sonTikirti = 0
    if (this.cikan) this.yuvarla(this.cikan)
    this.sakin = enHizli < 25 || this.sure > 14 ? this.sakin + 1 : 0
  }

  /** Pushes overlapping balls apart and keeps them inside the glass (grid cells of one ball width). */
  private carpis() {
    const { toplar, r } = this
    const h = 2 * r, en = Math.ceil(EN / h) + 2
    const bas = new Map<number, number[]>()
    const hucre = (t: Top) => Math.floor(t.y / h) * en + Math.floor(t.x / h)
    toplar.forEach((t, i) => {
      const k = hucre(t), l = bas.get(k)
      if (l) l.push(i)
      else bas.set(k, [i])
    })
    const serbest = this.faz === "sec" ? this.secilen : null
    for (let tur = 0; tur < 4; tur++) {
      for (let i = 0; i < toplar.length; i++) {
        const a = toplar[i]
        if (a !== serbest) {
          const k = hucre(a)
          for (const d of [k - en - 1, k - en, k - en + 1, k - 1, k, k + 1, k + en - 1, k + en, k + en + 1]) {
            for (const j of bas.get(d) ?? []) {
              const b = toplar[j]
              if (j <= i || b === serbest) continue
              const dx = b.x - a.x, dy = b.y - a.y, u2 = dx * dx + dy * dy
              if (u2 >= h * h || u2 === 0) continue
              const u = Math.sqrt(u2), it = (h - u) / 2 / u
              a.x -= dx * it
              a.y -= dy * it
              b.x += dx * it
              b.y += dy * it
            }
          }
        }
        const dx = a.x - CX, dy = a.y - CY, u = Math.hypot(dx, dy), sinir = RK - 5 - r
        if (u > sinir && a !== serbest) {
          a.x = CX + (dx / u) * sinir
          a.y = CY + (dy / u) * sinir
        }
      }
    }
  }

  private birak(t: Top) {
    this.toplar = this.toplar.filter((x) => x !== t)
    this.secilen = null
    this.cikan = { no: t.no, x: CX, y: KAPI - this.r, vx: 0, vy: 60, r: this.r, aci: t.aci, t: 0 }
    this.faz = "dus"
    this.ses.tok(0.5)
  }

  /** The caught ball: falls out of the gate, bounces on the ramp, rolls to the tray. */
  private yuvarla(c: Cikan) {
    c.t += DT
    if (this.faz !== "dus") return
    c.vy += G * DT
    c.x += c.vx * DT
    c.y += c.vy * DT
    c.aci += (c.vx * DT) / c.r
    c.r += (BUYUK - c.r) * Math.min(1, DT * 9)
    const dx = RAMPA.x2 - RAMPA.x1, dy = RAMPA.y2 - RAMPA.y1, u = Math.hypot(dx, dy)
    const nx = -dy / u, ny = dx / u // points up, away from the ramp
    const uzak = (c.x - RAMPA.x1) * nx + (c.y - RAMPA.y1) * ny
    if (uzak < c.r) {
      c.x += nx * (c.r - uzak)
      c.y += ny * (c.r - uzak)
      const vn = c.vx * nx + c.vy * ny
      if (vn < 0) {
        const e = vn < -70 ? 0.42 : 0
        c.vx -= (1 + e) * vn * nx
        c.vy -= (1 + e) * vn * ny
        if (e) this.ses.tok(Math.min(1, -vn / 500))
      }
    }
    if (c.x < TEPSI) {
      c.x = TEPSI
      if (c.vx < -40) this.ses.tok(Math.min(0.7, -c.vx / 400))
      c.vx *= -0.3
    }
    if (c.t > 0.8 && c.x < TEPSI + 3 && Math.abs(c.vx) < 25) {
      this.faz = "dur"
      this.sure = 0
      this.bitti?.()
    }
  }

  // ---- drawing ----

  private ciz() {
    const { ctx } = this
    ctx.setTransform(this.olcek, 0, 0, this.olcek, 0, 0)
    ctx.clearRect(0, 0, EN, BOY)
    this.cizKaide()

    const ic = ctx.createRadialGradient(CX - 60, CY - 90, 30, CX, CY, RK)
    ic.addColorStop(0, "rgba(150,178,225,.10)")
    ic.addColorStop(1, "rgba(110,140,195,.36)")
    daire(ctx, CX, CY, RK, ic)

    for (const t of this.toplar) if (t !== this.secilen) this.cizTop(t.no, t.x, t.y, t.aci)
    if (this.secilen) this.cizTop(this.secilen.no, this.secilen.x, this.secilen.y, this.secilen.aci)

    // the glass in front of the balls
    const cam = ctx.createRadialGradient(CX - 105, CY - 125, 8, CX - 80, CY - 95, 190)
    cam.addColorStop(0, "rgba(255,255,255,.55)")
    cam.addColorStop(1, "rgba(255,255,255,0)")
    daire(ctx, CX, CY, RK, cam)
    ctx.lineWidth = 5
    ctx.strokeStyle = "rgba(96,118,160,.75)"
    ctx.beginPath()
    ctx.arc(CX, CY, RK - 2, 0, 7)
    ctx.stroke()

    // the gate
    ctx.fillStyle = "#c99a0c"
    ctx.beginPath()
    ctx.roundRect(CX - 46, KAPI - 14, 92, 42, 8)
    ctx.fill()
    ctx.fillStyle = "#f5c518"
    ctx.beginPath()
    ctx.roundRect(CX - 46, KAPI - 14, 92, 20, 8)
    ctx.fill()

    const c = this.cikan
    if (c) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, KAPI + 28, EN, BOY) // hidden until it comes out from under the gate
      ctx.clip()
      cizBuyuk(ctx, c.no, c.x, c.y, c.r, c.aci)
      ctx.restore()
    }
  }

  private cizKaide() {
    const { ctx } = this
    const g = ctx.createLinearGradient(0, 560, 0, BOY)
    g.addColorStop(0, "#c4301f")
    g.addColorStop(1, "#8f1d16")
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(172, 566)
    ctx.lineTo(428, 566)
    ctx.quadraticCurveTo(548, 592, 562, 734)
    ctx.quadraticCurveTo(563, 754, 545, 754)
    ctx.lineTo(55, 754)
    ctx.quadraticCurveTo(37, 754, 38, 734)
    ctx.quadraticCurveTo(52, 592, 172, 566)
    ctx.fill()
    // the window the ball rolls through
    ctx.fillStyle = "#17171d"
    ctx.strokeStyle = "#f7ecd0"
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.roundRect(98, 592, 276, 130, 16)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = "#f7ecd0"
    ctx.beginPath()
    ctx.moveTo(RAMPA.x1 + 22, rampaY(RAMPA.x1 + 22))
    ctx.lineTo(100, rampaY(100))
    ctx.lineTo(100, 721)
    ctx.lineTo(RAMPA.x1 + 22, 721)
    ctx.fill()
    // bulbs, chasing each other while the balls are mixed
    for (let i = 0; i < 15; i++) {
      const sonuk = this.faz === "karis" && (i + Math.floor(this.sure * 9)) % 3 === 0
      daire(ctx, 70 + (i * 460) / 14, 739, 5, sonuk ? "#6b1710" : "#ffe9a8")
    }
  }

  private cizTop(no: number, x: number, y: number, aci: number) {
    let img = this.resim.get(no)
    if (!img) {
      img = document.createElement("canvas")
      img.width = img.height = Math.ceil(this.r * 2 * this.olcek) + 2
      const c = img.getContext("2d")!
      c.scale(this.olcek, this.olcek)
      const m = img.width / 2 / this.olcek
      cizBuyuk(c, no, m, m, this.r, 0)
      this.resim.set(no, img)
    }
    const { ctx } = this, b = img.width / this.olcek
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(aci)
    ctx.drawImage(img, -b / 2, -b / 2, b, b)
    ctx.restore()
  }
}

const rampaY = (x: number) => RAMPA.y1 + ((x - RAMPA.x1) * (RAMPA.y2 - RAMPA.y1)) / (RAMPA.x2 - RAMPA.x1)

function daire(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, dolgu: string | CanvasGradient) {
  ctx.fillStyle = dolgu
  ctx.beginPath()
  ctx.arc(x, y, r, 0, 7)
  ctx.fill()
}

/** One numbered ball. */
function cizBuyuk(ctx: CanvasRenderingContext2D, no: number, x: number, y: number, r: number, aci: number) {
  ctx.save()
  ctx.translate(x, y)
  daire(ctx, 0, 0, r, topRengi(no))
  const golge = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r)
  golge.addColorStop(0, "rgba(255,255,255,.5)")
  golge.addColorStop(0.45, "rgba(255,255,255,0)")
  golge.addColorStop(1, "rgba(0,0,0,.38)")
  daire(ctx, 0, 0, r, golge)
  ctx.rotate(aci)
  daire(ctx, 0, 0, r * 0.64, "#fff")
  ctx.fillStyle = "#111113"
  ctx.font = `700 ${r * (no > 99 ? 0.66 : 0.84)}px system-ui, sans-serif`
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.fillText(String(no), 0, r * 0.05)
  ctx.restore()
}
