// Draws the balls with WebGL2, between the two Blender renders (arka.webp behind, on.webp in front). Each ball is one
// quad shaded as a sphere: its light comes from two spheres rendered in the same Blender scene (isik: matte white,
// parlama: glossy black), so the balls match the machine. The camera is the Blender camera, from sahne.json.
import type { Top } from "./fizik"
import sahne from "./sahne.json"

// linear RGB
const RENK = [
  [0.93, 0.5, 0.01],
  [0.012, 0.1, 0.62],
  [0.66, 0.012, 0.015],
  [0.005, 0.3, 0.1],
  [0.22, 0.025, 0.46],
  [0.9, 0.17, 0.008],
]
const ALAN = 18 // floats per instance

const VS = `#version 300 es
layout(location=0) in vec2 kose; layout(location=1) in vec4 yer; layout(location=2) in vec4 q; layout(location=3) in vec4 ort;
layout(location=4) in vec4 renk; layout(location=5) in vec2 ek;
uniform mat4 V, P; uniform vec3 egim; uniform float px;
out vec2 uv; flat out vec4 fq, fort, frenk; flat out vec2 fek; flat out float lod;
void main() {
  uv = kose * 1.03; fq = q; fort = ort; frenk = renk; fek = ek;
  vec4 c = V * vec4(yer.xyz, 1.);
  if (ek.y > .5) c = V * vec4(yer.xyz + egim * kose.x * yer.w * 1.5 + vec3(0, 1, 0) * kose.y * yer.w * 1.1, 1.); // shadow on the ramp
  else c.xy += uv * yer.w;
  gl_Position = P * c;
  lod = max(0., log2(px * -c.z / yer.w));
}`

const FS = `#version 300 es
precision highp float;
in vec2 uv; flat in vec4 fq, fort, frenk; flat in vec2 fek; flat in float lod;
uniform mat4 V; uniform sampler2D isik, parlama, yazi; uniform float izgara;
out vec4 o;
vec3 dogrusal(vec3 c) { return pow(c, vec3(2.2)); }
void main() {
  float d = length(uv);
  if (fek.y > .5) { float a = .62 * smoothstep(1., .15, d); o = vec4(0, 0, 0, a); return; }
  float kenar = fwidth(d), a = 1. - smoothstep(1. - kenar, 1. + kenar * .5, d);
  if (a <= 0.) discard;
  vec3 n = vec3(uv, sqrt(max(0., 1. - d * d)));
  if (d > 1.) n = vec3(uv / d, 0.);
  vec3 dunya = transpose(mat3(V)) * n;
  vec4 t = vec4(-fq.xyz, fq.w);
  vec3 y = dunya + 2. * cross(t.xyz, cross(t.xyz, dunya) + t.w * dunya); // in the ball's own axes

  // number disc on both poles, with a thin ring around it
  float s = length(y.xy), e = max(fwidth(s), .004);
  vec3 renk = mix(vec3(.88), frenk.rgb, smoothstep(.60 - e, .60 + e, s));
  renk = mix(renk, vec3(.88), smoothstep(.70 - e, .70 + e, s) * (1. - smoothstep(.75 - e, .75 + e, s)));
  if (s < .58) {
    vec2 p = vec2(y.z < 0. ? -y.x : y.x, y.y) / .58 * .5 + .5;
    vec2 hucre = vec2(mod(fek.x, izgara), izgara - 1. - floor(fek.x / izgara));
    renk = mix(renk, vec3(.006), textureLod(yazi, (hucre + p) / izgara, lod).r);
  }

  vec2 m = n.xy * .485 + .5;
  vec3 D = dogrusal(texture(isik, m).rgb), S = dogrusal(texture(parlama, m).rgb);
  // neighbours block light from their side; the crowd takes some from everywhere
  float golge = (1. - .20 * min(1., fort.w / 9.)) / (1. + 1.1 * max(0., dot(dunya, fort.xyz)));
  golge *= frenk.a;
  vec3 c = renk * D * mix(vec3(1), vec3(1., .93, .9), 1. - golge) * golge + S * mix(.25, 1., golge);
  o = vec4(pow(c, vec3(1. / 2.2)) * a, a);
}`

export class Cizim {
  private gl: WebGL2RenderingContext
  private tampon: WebGLBuffer
  private veri = new Float32Array(0)
  private gorus: Float32Array
  private konum: Record<string, WebGLUniformLocation | null> = {}

  static async kur(canvas: HTMLCanvasElement, enBuyukNo: number) {
    const resim = (ad: string) => {
      const i = new Image()
      i.src = `/kura/${ad}.webp`
      return i.decode().then(() => i)
    }
    const [isik, parlama] = await Promise.all([resim("isik"), resim("parlama")])
    return new Cizim(canvas, isik, parlama, enBuyukNo)
  }

  private constructor(private canvas: HTMLCanvasElement, isik: HTMLImageElement, parlama: HTMLImageElement, enBuyukNo: number) {
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false })
    if (!gl) throw new Error("WebGL2 yok")
    this.gl = gl
    const p = gl.createProgram()
    for (const [tur, kod] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as const) {
      const s = gl.createShader(tur)!
      gl.shaderSource(s, kod)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader")
      gl.attachShader(p, s)
    }
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link")
    gl.useProgram(p)
    for (const ad of ["V", "P", "egim", "px", "isik", "parlama", "yazi", "izgara"]) this.konum[ad] = gl.getUniformLocation(p, ad)

    const kose = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, kose)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    this.tampon = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, this.tampon)
    let yer = 0
    ;[4, 4, 4, 4, 2].forEach((n, i) => {
      gl.enableVertexAttribArray(i + 1)
      gl.vertexAttribPointer(i + 1, n, gl.FLOAT, false, ALAN * 4, yer * 4)
      gl.vertexAttribDivisor(i + 1, 1)
      yer += n
    })
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

    const izgara = Math.ceil(Math.sqrt(enBuyukNo + 1))
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    ;[isik, parlama, numaralar(izgara)].forEach((k, i) => {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, k)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    })
    gl.uniform1i(this.konum.isik, 0)
    gl.uniform1i(this.konum.parlama, 1)
    gl.uniform1i(this.konum.yazi, 2)
    gl.uniform1f(this.konum.izgara, izgara)
    this.hucre = 2048 / izgara

    const { yer: goz, hedef, dikey } = sahne.kamera
    const uzak = Math.hypot(hedef[0] - goz[0], hedef[1] - goz[1], hedef[2] - goz[2])
    this.gorus = bakis(goz, hedef)
    const f = uzak / (dikey / 2), yakin = 1, son = 100
    gl.uniformMatrix4fv(this.konum.V, false, this.gorus)
    gl.uniformMatrix4fv(this.konum.P, false, [(f * sahne.boy) / sahne.en, 0, 0, 0, 0, f, 0, 0, 0, 0, (son + yakin) / (yakin - son), -1, 0, 0, (2 * son * yakin) / (yakin - son), 0])
    this.odak = f
    const [x1, z1, x2, z2] = sahne.rampa, u = Math.hypot(x2 - x1, z2 - z1)
    gl.uniform3f(this.konum.egim, (x2 - x1) / u, 0, (z2 - z1) / u)
    this.boyutla()
  }

  private hucre: number
  private odak: number

  boyutla() {
    const g = this.canvas.clientWidth * Math.min(2, devicePixelRatio || 1)
    this.canvas.width = Math.round(g)
    this.canvas.height = Math.round((g * sahne.boy) / sahne.en)
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    // texels per screen pixel = px * depth / radius: picks the sharp enough mipmap for the numbers
    this.gl.uniform1f(this.konum.px, this.hucre / (0.58 * this.odak * this.canvas.height))
  }

  ciz(toplar: Top[], r: number, cikan: Top | null, golgeZ: number) {
    const { gl, gorus: V } = this
    const derin = (t: Top) => V[2] * t.x + V[6] * t.y + V[10] * t.z
    const sira = [...toplar].sort((a, b) => derin(a) - derin(b)) // far ones first
    const n = sira.length + (cikan ? 2 : 0)
    if (this.veri.length < n * ALAN) this.veri = new Float32Array(n * ALAN)
    let k = 0
    const koy = (t: Top, z: number, isik: number, golge: number) => {
      const c = RENK[t.no % RENK.length]
      this.veri.set([t.x, t.y, z, r, ...t.q, ...t.ort, c[0], c[1], c[2], isik, t.no, golge], k)
      k += ALAN
    }
    if (cikan) {
      koy(cikan, golgeZ, 1, 1)
      koy(cikan, cikan.z, 0.92, 0)
    }
    for (const t of sira) koy(t, t.z, 1, 0)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.bufferData(gl.ARRAY_BUFFER, this.veri.subarray(0, k), gl.DYNAMIC_DRAW)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n)
  }
}

/** Every ball's number, white on black, on one 2048x2048 sheet. */
function numaralar(izgara: number) {
  const c = document.createElement("canvas")
  c.width = c.height = 2048
  const x = c.getContext("2d")!, h = 2048 / izgara
  x.fillStyle = "#000"
  x.fillRect(0, 0, 2048, 2048)
  x.fillStyle = "#fff"
  x.textAlign = "center"
  x.textBaseline = "alphabetic"
  for (let no = 0; no < izgara * izgara; no++) {
    const yazi = String(no), boy = h * (yazi.length > 2 ? 0.46 : 0.6)
    x.font = `700 ${boy}px "Helvetica Neue", Arial, sans-serif`
    const m = x.measureText(yazi), cx = ((no % izgara) + 0.5) * h, cy = (Math.floor(no / izgara) + 0.5) * h
    x.fillText(yazi, cx, cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2)
    if (/^[69]+$/.test(yazi)) x.fillRect(cx - m.width / 2, cy + boy * 0.46, m.width, Math.max(2, boy * 0.09)) // 6 or 9?
  }
  return c
}

/** Look-at view matrix (column-major), z up. */
function bakis(goz: number[], hedef: number[]) {
  const cikar = (a: number[], b: number[]) => a.map((v, i) => v - b[i])
  const capraz = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const birim = (a: number[]) => a.map((v) => v / Math.hypot(...a))
  const ic = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const z = birim(cikar(goz, hedef)), x = birim(capraz([0, 0, 1], z)), y = capraz(z, x)
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -ic(x, goz), -ic(y, goz), -ic(z, goz), 1])
}
