// Ball physics in the globe: position-based, 3D. Units and axes are the Blender scene's (z up, camera at -y);
// the measurements come from sahne.json, which the Blender script writes.
import sahne from "./sahne.json"

const [KX, KY, KZ, R] = sahne.kure
const [RX1, RZ1, RX2, RZ2] = sahne.rampa
const G = 15
const DT = 1 / 120
const KARISMA = 4.2 // seconds of mixing
const RAMPA_Y = sahne.on + 0.45 // depth of the ramp the drawn ball rolls on
const rampaBoyu = Math.hypot(RX2 - RX1, RZ2 - RZ1)
const NX = -(RZ1 - RZ2) / rampaBoyu, NZ = (RX1 - RX2) / rampaBoyu // up, away from the ramp

export type Sesler = { ruzgar: (acik: boolean) => void; tikirti: () => void; tok: (guc: number) => void }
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
  cikan: Top | null = null
  faz: "dur" | "karis" | "sec" | "dus" = "dur"
  sakin = false // everything lies still
  readonly r: number
  private secilen: Top | null = null
  private sure = 0
  private dusus = 0
  private sonTikirti = 0
  private durgun = 0
  private bas: Int32Array
  private sonraki: Int32Array
  private D: number

  constructor(nolar: number[], private ses: Sesler, private bitti: () => void) {
    // Balls fill a bit less than half of the globe once they settle, however many films there are.
    this.r = Math.min(0.3, R * Math.cbrt(0.26 / Math.max(1, nolar.length)))
    this.D = Math.ceil((2 * R) / (2 * this.r)) + 3
    this.bas = new Int32Array(this.D ** 3)
    this.sonraki = new Int32Array(nolar.length)
    this.toplar = nolar.map((no) => {
      const a = Math.random() * 6.283, u = R * 0.8 * Math.sqrt(Math.random())
      const [x, y, z] = [KX + u * Math.cos(a), KY + u * Math.sin(a), KZ - R * 0.5 + Math.random() * R * 0.9]
      const q = [0, 0, 0, 0].map(() => Math.random() - 0.5) as Top["q"]
      return { no, x, y, z, vx: 0, vy: 0, vz: 0, px: x, py: y, pz: z, q: birim(q), ort: [0, 0, 0, 0] }
    })
    for (let i = 0; i < 420; i++) this.adim() // settled before anyone sees it
    this.golgele()
  }

  /** hemen: no animation (reduced motion). */
  cek(no: number, hemen: boolean) {
    this.cikan = null
    this.secilen = this.toplar.find((t) => t.no === no) ?? null
    this.sure = this.sonTikirti = 0
    this.sakin = false
    if (!hemen || !this.secilen) {
      this.faz = "karis"
      return this.ses.ruzgar(true)
    }
    this.toplar = this.toplar.filter((t) => t !== this.secilen)
    this.cikan = Object.assign(this.secilen, { x: RX2 + this.r + 0.07, y: RAMPA_Y, vx: 0, vz: 0, q: DIK })
    this.cikan.z = rampaZ(this.cikan.x) + this.r / NZ
    this.secilen = null
    this.golgele()
    this.bitti()
  }

  private artik = 0
  ilerle(saniye: number) {
    this.artik += Math.min(0.05, saniye)
    while (this.artik >= DT) {
      this.artik -= DT
      this.adim()
    }
    this.golgele()
  }

  private adim() {
    this.sure += DT
    if (this.faz === "karis" && this.sure > KARISMA) {
      this.faz = "sec"
      this.ses.ruzgar(false)
    }
    const hava = this.faz === "karis" ? Math.min(1, this.sure * 2) : 0
    const { toplar, r } = this

    for (const t of toplar) {
      if (this.faz === "sec" && t === this.secilen) {
        // the chosen ball sinks to the gate
        const dx = KX - t.x, dy = KY - t.y, dz = KZ - R + r - t.z, u = Math.hypot(dx, dy, dz)
        if (u < 0.05) {
          this.birak(t)
          break
        }
        const h = Math.min(6.5, 0.9 + u * 5) / u
        t.vx += (dx * h - t.vx) * 0.12
        t.vy += (dy * h - t.vy) * 0.12
        t.vz += (dz * h - t.vz) * 0.12
      } else {
        t.vz -= G * DT
        if (hava) {
          // a jet from below lifts the middle, balls fall back along the glass while the whole pile slowly turns
          const x = (t.x - KX) / R, y = (t.y - KY) / R, rho = Math.hypot(x, y), alt = 1 - (t.z - KZ + R) / (2 * R)
          const don = 9 * Math.sin(this.sure * 1.7)
          t.vz += hava * (105 * Math.exp(-((rho / 0.42) ** 2)) * alt + 5 + (Math.random() - 0.5) * 80) * DT
          t.vx += hava * (-x * 30 * alt - y * don + (Math.random() - 0.5) * 80) * DT
          t.vy += hava * (-y * 30 * alt + x * don + (Math.random() - 0.5) * 80) * DT
        }
      }
      const h = Math.hypot(t.vx, t.vy, t.vz)
      if (h > 12) {
        t.vx *= 12 / h
        t.vy *= 12 / h
        t.vz *= 12 / h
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
    const surtunme = hava ? 0.999 : 0.982
    for (const t of this.toplar) {
      t.vx = ((t.x - t.px) / DT) * surtunme
      t.vy = ((t.y - t.py) / DT) * surtunme
      t.vz = ((t.z - t.pz) / DT) * surtunme
      cevir(t, -(t.y - t.py) / r, (t.x - t.px) / r, hava * 0.02)
      enHizli = Math.max(enHizli, Math.abs(t.vx) + Math.abs(t.vy) + Math.abs(t.vz))
    }
    if (hava && this.sure - this.sonTikirti > 0.045) {
      this.sonTikirti = this.sure
      this.ses.tikirti()
    }
    if (this.cikan && this.faz === "dus") this.yuvarla(this.cikan)
    this.durgun = enHizli < 0.35 ? this.durgun + 1 : 0
    this.sakin = this.faz === "dur" && (this.durgun > 40 || this.sure > 6)
  }

  private hucre(t: Top) {
    const { D, r } = this, h = 2 * r
    const s = (v: number) => Math.max(1, Math.min(D - 2, Math.floor((v + R) / h) + 1))
    return s(t.x - KX) + D * (s(t.y - KY) + D * s(t.z - KZ))
  }

  /** Calls f for every pair closer than u (at most one ball width apart, the size of a grid cell). */
  private ciftler(f: (a: Top, b: Top, i: number, j: number) => void) {
    const { toplar, bas, sonraki, D } = this
    for (let i = 0; i < toplar.length; i++) {
      const k = this.hucre(toplar[i])
      for (let dz = -1; dz <= 1; dz++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++)
            for (let j = bas[k + dx + D * (dy + D * dz)]; j >= 0; j = sonraki[j]) if (j > i) f(toplar[i], toplar[j], i, j)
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

  /** Pushes overlapping balls apart and keeps them inside the glass. */
  private carpis() {
    const serbest = this.faz === "sec" ? this.secilen : null, cap = 2 * this.r, sinir = R - 0.05 - this.r
    this.izgara()
    for (let tur = 0; tur < 4; tur++) {
      this.ciftler((a, b) => {
        if (a === serbest || b === serbest) return
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, u2 = dx * dx + dy * dy + dz * dz
        if (u2 >= cap * cap || u2 === 0) return
        const u = Math.sqrt(u2), it = (cap - u) / 2 / u
        a.x -= dx * it
        a.y -= dy * it
        a.z -= dz * it
        b.x += dx * it
        b.y += dy * it
        b.z += dz * it
      })
      for (const t of this.toplar) {
        const dx = t.x - KX, dy = t.y - KY, dz = t.z - KZ, u = Math.hypot(dx, dy, dz)
        if (u <= sinir || t === serbest) continue
        t.x = KX + (dx / u) * sinir
        t.y = KY + (dy / u) * sinir
        t.z = KZ + (dz / u) * sinir
      }
    }
  }

  private birak(t: Top) {
    this.toplar = this.toplar.filter((x) => x !== t)
    this.secilen = null
    this.cikan = Object.assign(t, { vx: 0, vy: 0, vz: -0.6, ort: [0, 0, 0, 0] })
    this.dusus = 0
    this.faz = "dus"
    this.ses.tok(0.5)
  }

  /** The drawn ball: falls through the base, bounces on the ramp, rolls to its end. */
  private yuvarla(c: Top) {
    const { r } = this, eskiX = c.x
    this.dusus += DT
    c.vz -= G * DT
    c.x += c.vx * DT
    c.y += (RAMPA_Y - c.y) * Math.min(1, DT * 14)
    c.z += c.vz * DT
    const uzak = (c.x - RX1) * NX + (c.z - RZ1) * NZ
    if (uzak < r) {
      c.x += NX * (r - uzak)
      c.z += NZ * (r - uzak)
      const vn = c.vx * NX + c.vz * NZ
      if (vn < 0) {
        const e = vn < -0.8 ? 0.4 : 0
        c.vx -= (1 + e) * vn * NX
        c.vz -= (1 + e) * vn * NZ
        if (e) this.ses.tok(Math.min(1, -vn / 6))
      }
    }
    const dur = RX2 + r + 0.07
    if (c.x < dur) {
      c.x = dur
      if (c.vx < -0.3) this.ses.tok(Math.min(0.7, -c.vx / 3))
      c.vx *= -0.28
    }
    cevir(c, 0, (c.x - eskiX) / r, 0)
    // near the end it also turns its number to the viewer
    if (c.x < dur + 0.5) c.q = birim(c.q.map((v, i) => v + (DIK[i] * (nokta(c.q, DIK) < 0 ? -1 : 1) - v) * 0.07) as Top["q"])
    if (this.dusus > 0.9 && c.x < dur + 0.03 && Math.abs(c.vx) < 0.2) {
      this.faz = "dur"
      this.sure = 0
      this.bitti()
    }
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

export const rampaZ = (x: number) => RZ1 + ((x - RX1) * (RZ2 - RZ1)) / (RX2 - RX1)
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
