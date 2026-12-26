// Ball physics of the lottery drum: position-based, 3D. Units and axes are the Blender scene's (x right, y away from
// the camera, z up); the measurements come from sahne.json, which the Blender script writes.
//
// It works like the old Sayısal Loto machine: the flat glass drum turns around its hub, three arms with paddles lift
// the balls and throw them over, the drum stops with a port at the bottom, and the ball lying nearest to the port
// falls out. Nobody picks that ball: which number sits on which ball is shuffled before the first frame.
import sahne from "./sahne.json"

const [KZ, R, YD] = sahne.fanus // drum: height of its axis, inner radius, half depth
const [RO, RZ, RX] = sahne.ray // curved rail: radius, height of the curve's centre, half width
const [KI, KD, KE] = sahne.kanat // paddle: inner and outer radius, how far its inner edge is bent forward
const KIRIK = 2.35 // radius where the paddle bends
const G = 38
const DT = 1 / 180
const HIZ = 2.95 // rad/s; faster than about 3.7 the balls would just stick to the wall
const KARISMA = 4.8 // seconds at speed
const UCTE = (2 * Math.PI) / 3 // the drum looks the same every third of a turn
const RAF = 6 // drawn balls that fit on the rail

export type Sesler = { motor: (hiz: number) => void; tikirti: () => void; tok: (guc: number) => void }
export type Top = {
  no: number
  x: number; y: number; z: number
  vx: number; vy: number; vz: number
  px: number; py: number; pz: number
  q: [number, number, number, number] // x y z w
  ort: [number, number, number, number] // where its neighbours are, and how crowded it is (for shading)
}

export class Fizik {
  toplar: Top[]
  raf: Top[] = [] // drawn balls on the rail; the last one may still be rolling
  aci = 0 // how far the drum has turned (rad, clockwise)
  faz: "dur" | "don" | "yavas" | "kapi" | "dus" = "dur"
  sakin = false // everything lies still
  readonly r: number
  secildi: (no: number) => void = () => {}
  bitti: (no: number) => void = () => {}
  private hiz = 0
  private sure = 0
  private fren = { aci: 0, hiz: 0, sure: 1 }
  private secilen: Top | null = null
  private degdi = false
  private sonTikirti = 0
  private durgun = 0
  private artik = 0
  private bas: Int32Array
  private sonraki: Int32Array
  private D: [number, number, number]

  constructor(nolar: number[], private ses: Sesler) {
    // Balls fill about a third of the drum once they settle, however many films there are.
    const hacim = Math.PI * R * R * 2 * YD
    this.r = Math.min(0.2, Math.cbrt((0.195 * hacim) / (4.19 * Math.max(1, nolar.length))))
    const h = 2 * this.r
    this.D = [Math.ceil((2 * R) / h) + 3, Math.ceil((2 * YD) / h) + 3, Math.ceil((2 * R) / h) + 3]
    this.bas = new Int32Array(this.D[0] * this.D[1] * this.D[2])
    this.sonraki = new Int32Array(nolar.length)
    this.toplar = nolar.map((no) => {
      const a = Math.random() * 6.283, u = R * 0.85 * Math.sqrt(Math.random())
      const x = u * Math.cos(a), y = (Math.random() - 0.5) * 2 * (YD - this.r), z = KZ + u * Math.sin(a)
      const q = [0, 0, 0, 0].map(() => Math.random() - 0.5) as Top["q"]
      return { no, x, y, z, vx: 0, vy: 0, vz: 0, px: x, py: y, pz: z, q: birim(q), ort: [0, 0, 0, 0] }
    })
    for (let i = 0; i < 540; i++) this.adim() // settled before anyone sees it
    this.golgele()
  }

  /** hemen: no animation (reduced motion). */
  cek(hemen: boolean) {
    if (this.raf.length >= RAF) this.raf = []
    this.sure = this.sonTikirti = 0
    this.sakin = false
    if (!hemen) return void (this.faz = "don")
    const c = this.toplar[Math.floor(Math.random() * this.toplar.length)]
    this.toplar = this.toplar.filter((t) => t !== c)
    const f = this.durak()
    this.raf.push(Object.assign(c, { x: -(RO + this.r) * Math.sin(f), y: 0, z: RZ + (RO + this.r) * Math.cos(f), vx: 0, vy: 0, vz: 0, q: DIK, ort: [0, 0, 0, 0] }))
    this.golgele()
    this.secildi(c.no)
    this.bitti(c.no)
  }

  ilerle(saniye: number) {
    this.artik += Math.min(0.05, saniye)
    while (this.artik >= DT) {
      this.artik -= DT
      this.adim()
    }
    this.ses.motor(this.hiz / HIZ)
    this.golgele()
  }

  /** Turns the drum: speeds up, keeps going, then brakes so that a port ends up exactly at the bottom. */
  private dondur() {
    this.sure += DT
    if (this.faz === "don") {
      const u = Math.min(1, this.sure / 1.3)
      this.hiz = HIZ * u * u * (3 - 2 * u)
      this.aci += this.hiz * DT
      if (this.sure > KARISMA) {
        let yol = UCTE - (this.aci % UCTE)
        while (yol < this.hiz * 0.9) yol += UCTE
        this.fren = { aci: this.aci, hiz: this.hiz, sure: (2 * yol) / this.hiz }
        this.faz = "yavas"
        this.sure = 0
      }
    } else if (this.faz === "yavas") {
      const { aci, hiz, sure } = this.fren, t = Math.min(this.sure, sure)
      this.aci = aci + hiz * t - (hiz * t * t) / (2 * sure)
      this.hiz = hiz * (1 - t / sure)
      if (this.sure < sure) return
      this.aci = this.hiz = 0
      this.faz = "kapi"
      this.sure = 0
    } else if (this.faz === "kapi" && !this.secilen && this.sure > 0.55) {
      const uzak = (t: Top) => Math.hypot(t.x, t.y, t.z - (KZ - R + this.r))
      this.secilen = this.toplar.reduce((a, b) => (uzak(b) < uzak(a) ? b : a))
      this.secildi(this.secilen.no)
      this.ses.tok(0.25) // the port opens
    }
  }

  private adim() {
    this.dondur()
    const { toplar, r, hiz } = this
    for (const t of toplar) {
      if (t === this.secilen) {
        // rolls into the open port, pushing the others aside
        const dx = -t.x, dy = -t.y, dz = KZ - R + r - t.z, u = Math.hypot(dx, dy, dz)
        if (u < 0.03) {
          this.birak(t)
          break
        }
        const h = Math.min(2.6, 0.5 + u * 9) / u
        t.vx += (dx * h - t.vx) * 0.1
        t.vy += (dy * h - t.vy) * 0.1
        t.vz += (dz * h - t.vz) * 0.1
      } else {
        t.vz -= G * DT
        if (hiz > 0.5) t.vy += (Math.random() - 0.5) * 60 * DT
      }
      const h = Math.hypot(t.vx, t.vy, t.vz)
      if (h > 18) {
        t.vx *= 18 / h
        t.vy *= 18 / h
        t.vz *= 18 / h
      }
      t.px = t.x
      t.py = t.y
      t.pz = t.z
      t.x += t.vx * DT
      t.y += t.vy * DT
      t.z += t.vz * DT
    }

    this.carpis()

    let enHizli = 0
    const surtunme = hiz > 0.3 ? 0.9992 : 0.985
    for (const t of this.toplar) {
      t.vx = ((t.x - t.px) / DT) * surtunme
      t.vy = ((t.y - t.py) / DT) * surtunme
      t.vz = ((t.z - t.pz) / DT) * surtunme
      // the turning glass drags the balls that touch it along
      const x = t.x, z = t.z - KZ, u = Math.hypot(x, z)
      if (hiz > 0 && u > R - r - 0.01) {
        const tx = z / u, tz = -x / u, fark = hiz * R - (t.vx * tx + t.vz * tz), d = Math.max(-1, Math.min(1, fark / (0.7 * G * DT))) * 0.7 * G * DT
        t.vx += tx * d
        t.vz += tz * d
      }
      cevir(t, -(t.y - t.py) / r, (t.x - t.px) / r, hiz * (Math.random() - 0.3) * 0.004)
      enHizli = Math.max(enHizli, Math.abs(t.vx) + Math.abs(t.vy) + Math.abs(t.vz))
    }
    const ara = 0.035 / Math.max(0.15, hiz / HIZ)
    if (hiz > 0.2 && this.sure - this.sonTikirti > ara) {
      this.sonTikirti = this.sure
      this.ses.tikirti()
    }
    if (this.sure < this.sonTikirti) this.sonTikirti = 0
    if (this.faz === "dus") this.yuvarla(this.raf[this.raf.length - 1])
    this.durgun = enHizli < 0.6 ? this.durgun + 1 : 0
    this.sakin = this.faz === "dur" && (this.durgun > 60 || this.sure > 5)
  }

  private hucre(t: Top) {
    const [A, B, C] = this.D, h = 2 * this.r
    const s = (v: number, n: number) => Math.max(1, Math.min(n - 2, Math.floor(v / h) + 1))
    return s(t.x + R, A) + A * (s(t.y + YD, B) + B * s(t.z - KZ + R, C))
  }

  /** Calls f for every pair in neighbouring grid cells (a cell is one ball wide). */
  private ciftler(f: (a: Top, b: Top) => void) {
    const { toplar, bas, sonraki } = this, [A, B] = this.D
    for (let i = 0; i < toplar.length; i++) {
      const k = this.hucre(toplar[i])
      for (let dz = -1; dz <= 1; dz++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++)
            for (let j = bas[k + dx + A * (dy + B * dz)]; j >= 0; j = sonraki[j]) if (j > i) f(toplar[i], toplar[j])
    }
  }

  private izgara() {
    this.bas.fill(-1)
    this.toplar.forEach((t, i) => {
      const k = this.hucre(t)
      this.sonraki[i] = this.bas[k]
      this.bas[k] = i
    })
  }

  /** Pushes overlapping balls apart, off the arms and back inside the drum. */
  private carpis() {
    const { secilen, r } = this, cap = 2 * r
    // arm i points to this angle now (they start at 90, 210 and 330 degrees)
    const kollar = [0, 1, 2].map((i) => Math.PI / 2 + i * UCTE - this.aci).map((a) => [Math.cos(a), Math.sin(a)])
    this.izgara()
    for (let tur = 0; tur < 4; tur++) {
      this.ciftler((a, b) => {
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, u2 = dx * dx + dy * dy + dz * dz
        if (u2 >= cap * cap || u2 === 0) return
        const u = Math.sqrt(u2), it = (cap - u) / u
        const pa = a === secilen ? 0 : b === secilen ? it : it / 2, pb = it - pa // the others make way for the chosen ball
        a.x -= dx * pa
        a.y -= dy * pa
        a.z -= dz * pa
        b.x += dx * pb
        b.y += dy * pb
        b.z += dz * pb
      })
      for (const t of this.toplar) {
        if (t === secilen) continue
        let x = t.x, z = t.z - KZ
        for (const [c, s] of kollar) {
          let v = x * c + z * s, w = x * s - z * c // along the arm; sideways, forward positive
          const u = Math.hypot(w, t.y)
          if (v > 0 && v < KD && u < r + 0.05 && u > 0) {
            // the rod
            const it = (r + 0.05) / u
            w *= it
            t.y *= it
          }
          if (v > KI - r) {
            // the paddle: two flat pieces, across the whole depth
            for (const [w1, v1, w2, v2] of [[KE, KI, 0, KIRIK], [0, KIRIK, 0, KD]]) {
              const ew = w2 - w1, ev = v2 - v1, o = Math.max(0, Math.min(1, ((w - w1) * ew + (v - v1) * ev) / (ew * ew + ev * ev)))
              const dw = w - (w1 + ew * o), dv = v - (v1 + ev * o), m = Math.hypot(dw, dv)
              if (m < r + 0.02 && m > 0) {
                w += (dw / m) * (r + 0.02 - m)
                v += (dv / m) * (r + 0.02 - m)
              }
            }
          }
          x = v * c + w * s
          z = v * s - w * c
        }
        const u = Math.hypot(x, z)
        const k = u > R - r ? (R - r) / u : u < 0.17 + r && u > 0 ? (0.17 + r) / u : 1 // glass wall, hub
        t.x = x * k
        t.z = KZ + z * k
        t.y = Math.max(r - YD, Math.min(YD - r, t.y))
      }
    }
  }

  private birak(t: Top) {
    this.toplar = this.toplar.filter((x) => x !== t)
    this.secilen = null
    this.raf.push(Object.assign(t, { vx: 0, vy: 0, vz: -0.8, ort: [0, 0, 0, 0] }))
    this.sure = 0
    this.degdi = false
    this.faz = "dus"
  }

  /** Angle on the curved rail (from its top, to the left) where the last ball comes to rest. */
  private durak() {
    const sirada = this.faz === "dus" ? this.raf.length - 1 : this.raf.length
    return Math.asin((RX - this.r) / (RO + this.r)) - (sirada * 2.02 * this.r) / (RO + this.r)
  }

  /** The drawn ball: falls through the neck, bounces on the rail, rolls down to the left end. */
  private yuvarla(c: Top) {
    const { r } = this, eskiX = c.x, M = RO + r
    c.vz -= G * DT
    c.x += c.vx * DT
    c.y *= 1 - Math.min(1, DT * 14)
    c.z += c.vz * DT
    const dx = c.x, dz = c.z - RZ, u = Math.hypot(dx, dz)
    if (u < M) {
      const nx = dx / u, nz = dz / u, vn = c.vx * nx + c.vz * nz
      c.x = nx * M
      c.z = RZ + nz * M
      if (vn < 0) {
        const e = vn < -1.2 ? 0.34 : 0
        c.vx -= (1 + e) * vn * nx
        c.vz -= (1 + e) * vn * nz
        if (e) this.ses.tok(Math.min(1, -vn / 8))
      }
      if (!this.degdi) {
        this.degdi = true
        c.vx -= 0.55 // the neck's lip sends it to the left
      }
      c.vx *= 0.9975
      c.vz *= 0.9975
    }
    const son = this.durak(), f = Math.atan2(-c.x, c.z - RZ)
    if (f > son) {
      c.x = -M * Math.sin(son)
      c.z = RZ + M * Math.cos(son)
      const v = -c.vx * Math.cos(son) - c.vz * Math.sin(son) // speed along the rail
      if (v > 0.5) this.ses.tok(Math.min(0.8, v / 6))
      const geri = v > 0.5 ? -0.22 * v : 0
      c.vx = -geri * Math.cos(son)
      c.vz = -geri * Math.sin(son)
      if (v <= 0.5 && this.sure > 0.8) {
        this.faz = "dur"
        this.sure = 0
        c.vx = c.vz = 0
        this.bitti(c.no)
      }
    }
    cevir(c, 0, (c.x - eskiX) / r, 0)
    // near the end it also turns its number to the viewer
    if (f > son - 0.09) c.q = birim(c.q.map((v, i) => v + (DIK[i] * (nokta(c.q, DIK) < 0 ? -1 : 1) - v) * 0.045) as Top["q"])
  }

  /** Where each ball's neighbours are: the drawing darkens that side. */
  private golgele() {
    for (const t of this.toplar) t.ort = [0, 0, 0, 0]
    this.izgara()
    const cap = 2 * this.r
    this.ciftler((a, b) => {
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, u = Math.hypot(dx, dy, dz)
      if (u > cap * 1.35 || u === 0) return
      const w = Math.min(1, (cap * 1.35 - u) / (cap * 0.35)) / u
      for (const [t, y] of [[a, w], [b, -w]] as const) {
        t.ort[0] += dx * y
        t.ort[1] += dy * y
        t.ort[2] += dz * y
        t.ort[3] += Math.abs(y) * u
      }
    })
  }
}

// A ball standing with its number upright, facing the camera (local +z turned to world -y).
const DIK: Top["q"] = [Math.SQRT1_2, 0, 0, Math.SQRT1_2]

const nokta = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0)

function birim(q: Top["q"]): Top["q"] {
  const u = Math.hypot(...q) || 1
  return [q[0] / u, q[1] / u, q[2] / u, q[3] / u]
}

/** Turns the ball by a small angle vector (world axes). */
function cevir(t: Top, ax: number, ay: number, az: number) {
  const [x, y, z, w] = t.q
  t.q = birim([
    x + (ax * w + ay * z - az * y) / 2,
    y + (ay * w + az * x - ax * z) / 2,
    z + (az * w + ax * y - ay * x) / 2,
    w + (-ax * x - ay * y - az * z) / 2,
  ])
}
