// Draws everything that moves, with WebGL2, on top of the Blender render arka.webp:
//   1. the drum's arms and paddles (kollar.bin, a mesh from the Blender scene)
//   2. the balls: each one is a quad shaded as a sphere
//   3. on.webp, the render of what stands in front of the balls (glass, front ring, neck)
//   4. the bolts and clamps that turn with the front ring
// Light and reflections come from three spheres rendered in the same scene (isik: matte white, parlama: glossy black,
// krom: chrome), so the moving parts match the machine. The camera is the Blender camera, from sahne.json.
import type { Top } from "./fizik"
import sahne from "./sahne.json"

const ALAN = 13 // floats per ball

const TOP_VS = `#version 300 es
layout(location=0) in vec2 kose; layout(location=1) in vec4 yer; layout(location=2) in vec4 q; layout(location=3) in vec4 ort; layout(location=4) in float no;
uniform mat4 V, P; uniform float px;
out vec2 uv; out vec3 goz; flat out vec4 fq, fort; flat out float fno, lod, fr;
void main() {
  uv = kose * 1.04; fq = q; fort = ort; fno = no; fr = yer.w;
  vec4 c = V * vec4(yer.xyz, 1.);
  c.xy += uv * yer.w;
  goz = c.xyz;
  gl_Position = P * c;
  lod = max(0., log2(px * -c.z / yer.w));
}`

const TOP_FS = `#version 300 es
precision highp float;
in vec2 uv; in vec3 goz; flat in vec4 fq, fort; flat in float fno, lod, fr;
uniform mat4 V, P; uniform sampler2D isik, parlama, yazi; uniform float izgara;
out vec4 o;
vec3 dogrusal(vec3 c) { return pow(c, vec3(2.2)); }
void main() {
  float d = length(uv), kenar = fwidth(d), a = 1. - smoothstep(1. - kenar, 1. + kenar * .5, d);
  if (a <= 0.) discard;
  vec3 n = d < 1. ? vec3(uv, sqrt(1. - d * d)) : vec3(uv / d, 0.);
  vec4 k = P * vec4(goz.xy, goz.z + n.z * fr, 1.);
  gl_FragDepth = k.z / k.w * .5 + .5;
  vec3 dunya = transpose(mat3(V)) * n;
  vec4 t = vec4(-fq.xyz, fq.w);
  vec3 y = dunya + 2. * cross(t.xyz, cross(t.xyz, dunya) + t.w * dunya); // in the ball's own axes

  // like real lottery balls: yellow, with the number printed on all six sides
  vec3 m = abs(y);
  vec2 p = m.z > m.x && m.z > m.y ? vec2(y.x * sign(y.z), y.y) : m.x > m.y ? vec2(y.y * sign(y.x), y.z) : vec2(y.z * sign(y.y), y.x);
  vec3 renk = vec3(1., .76, .085);
  p = p / .60 * .5 + .5;
  if (p.x > 0. && p.x < 1. && p.y > 0. && p.y < 1.) {
    vec2 hucre = vec2(mod(fno, izgara), izgara - 1. - floor(fno / izgara));
    renk = mix(renk, vec3(.008, .007, .006), textureLod(yazi, (hucre + p) / izgara, lod).r);
  }

  vec2 c2 = n.xy * .485 + .5;
  vec3 D = dogrusal(texture(isik, c2).rgb), S = dogrusal(texture(parlama, c2).rgb);
  // neighbours block light from their side; the crowd takes some from everywhere
  float golge = (1. - .22 * min(1., fort.w / 9.)) / (1. + .95 * max(0., dot(dunya, fort.xyz)));
  vec3 c = 1.22 * renk * D * mix(vec3(1.), vec3(1., .84, .62), 1. - golge) * golge + S * mix(.25, .85, golge);
  o = vec4(pow(c, vec3(1. / 2.2)) * a, a);
}`

const KOL_VS = `#version 300 es
layout(location=0) in vec4 yer; layout(location=1) in vec4 nor;
uniform mat4 V, P; uniform float aci, kz;
out vec3 n; flat out float pirinc;
void main() {
  float c = cos(aci), s = sin(aci);
  mat3 D = mat3(c, 0, -s, 0, 1, 0, s, 0, c); // clockwise, seen from the front
  gl_Position = P * V * vec4(D * (yer.xyz / 8000.) + vec3(0, 0, kz), 1.);
  n = mat3(V) * D * nor.xyz;
  pirinc = yer.w;
}`

const KOL_FS = `#version 300 es
precision highp float;
in vec3 n; flat in float pirinc; uniform sampler2D krom, isik; out vec4 o;
void main() {
  vec2 m = normalize(n).xy * .485 + .5;
  // some matte light on top of the reflection, or faces turned to the viewer would mirror only the dark room
  vec3 c = pow(texture(krom, m).rgb, vec3(2.2)) * 1.2 + pow(texture(isik, m).rgb, vec3(2.2)) * .34;
  o = vec4(pow(c * mix(vec3(1), vec3(1., .70, .27), pirinc), vec3(1. / 2.2)), 1.);
}`

const ON_VS = `#version 300 es
layout(location=0) in vec2 kose; out vec2 uv;
void main() { uv = kose * .5 + .5; gl_Position = vec4(kose, 0, 1); }`

const ON_FS = `#version 300 es
precision mediump float;
in vec2 uv; uniform sampler2D on; out vec4 o;
void main() { o = texture(on, uv); }`

type Program = { p: WebGLProgram; u: (ad: string) => WebGLUniformLocation | null }

export class Cizim {
  private top: Program
  private kol: Program
  private on: Program
  private topDizi: WebGLVertexArrayObject
  private kolDizi: WebGLVertexArrayObject
  private onDizi: WebGLVertexArrayObject
  private tampon: WebGLBuffer
  private veri = new Float32Array(0)
  private gorus = bakis(sahne.kamera.yer, sahne.kamera.hedef)
  private odak: number
  private hucre: number

  /** Rejects if the browser has no WebGL2. */
  static async kur(canvas: HTMLCanvasElement, enBuyukNo: number) {
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: true, depth: true })
    if (!gl) throw new Error("WebGL2 yok")
    const resim = (ad: string) => {
      const i = new Image()
      i.src = `/kura/${ad}.webp`
      return i.decode().then(() => i)
    }
    const [isik, parlama, krom, on, kollar] = await Promise.all([
      ...["isik", "parlama", "krom", "on"].map(resim),
      fetch("/kura/kollar.bin").then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error("kollar.bin yok")))),
    ])
    return new Cizim(canvas, gl, [isik, parlama, krom, on] as HTMLImageElement[], kollar as ArrayBuffer, enBuyukNo)
  }

  private constructor(private canvas: HTMLCanvasElement, private gl: WebGL2RenderingContext, resimler: HTMLImageElement[], kollar: ArrayBuffer, enBuyukNo: number) {
    this.top = this.program(TOP_VS, TOP_FS)
    this.kol = this.program(KOL_VS, KOL_FS)
    this.on = this.program(ON_VS, ON_FS)

    // a square, shared by the balls and the front picture
    const kose = gl.createBuffer()!
    const kare = () => {
      gl.bindBuffer(gl.ARRAY_BUFFER, kose)
      gl.enableVertexAttribArray(0)
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    }
    this.onDizi = gl.createVertexArray()!
    gl.bindVertexArray(this.onDizi)
    kare()
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)

    this.topDizi = gl.createVertexArray()!
    gl.bindVertexArray(this.topDizi)
    kare()
    this.tampon = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, this.tampon)
    let yer = 0
    ;[4, 4, 4, 1].forEach((n, i) => {
      gl.enableVertexAttribArray(i + 1)
      gl.vertexAttribPointer(i + 1, n, gl.FLOAT, false, ALAN * 4, yer * 4)
      gl.vertexAttribDivisor(i + 1, 1)
      yer += n
    })

    this.kolDizi = gl.createVertexArray()!
    gl.bindVertexArray(this.kolDizi)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, kollar, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 4, gl.SHORT, false, 12, 0)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1, 4, gl.BYTE, true, 12, 8)

    const izgara = Math.ceil(Math.sqrt(enBuyukNo + 1))
    this.hucre = 2048 / izgara
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    ;[...resimler, numaralar(izgara)].forEach((k, i) => {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, k)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    })

    const { yer: goz, hedef, dikey } = sahne.kamera
    this.odak = Math.hypot(hedef[0] - goz[0], hedef[1] - goz[1], hedef[2] - goz[2]) / (dikey / 2)
    const yakin = 10, son = 60, f = this.odak
    const izdusum = [(f * sahne.boy) / sahne.en, 0, 0, 0, 0, f, 0, 0, 0, 0, (son + yakin) / (yakin - son), -1, 0, 0, (2 * son * yakin) / (yakin - son), 0]
    for (const { p, u } of [this.top, this.kol]) {
      gl.useProgram(p)
      gl.uniformMatrix4fv(u("V"), false, this.gorus)
      gl.uniformMatrix4fv(u("P"), false, izdusum)
    }
    gl.useProgram(this.top.p)
    gl.uniform1i(this.top.u("isik"), 0)
    gl.uniform1i(this.top.u("parlama"), 1)
    gl.uniform1i(this.top.u("yazi"), 4)
    gl.uniform1f(this.top.u("izgara"), izgara)
    gl.useProgram(this.kol.p)
    gl.uniform1i(this.kol.u("krom"), 2)
    gl.uniform1i(this.kol.u("isik"), 0)
    gl.uniform1f(this.kol.u("kz"), sahne.fanus[0])
    gl.useProgram(this.on.p)
    gl.uniform1i(this.on.u("on"), 3)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    this.boyutla()
  }

  private program(vs: string, fs: string): Program {
    const { gl } = this, p = gl.createProgram()!
    for (const [tur, kod] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(tur)!
      gl.shaderSource(s, kod)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader")
      gl.attachShader(p, s)
    }
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link")
    const yerler = new Map<string, WebGLUniformLocation | null>()
    return { p, u: (ad) => (yerler.has(ad) ? yerler.get(ad)! : (yerler.set(ad, gl.getUniformLocation(p, ad)), yerler.get(ad)!)) }
  }

  boyutla() {
    const { gl, canvas } = this, g = canvas.clientWidth * Math.min(2, devicePixelRatio || 1)
    canvas.width = Math.round(g)
    canvas.height = Math.round((g * sahne.boy) / sahne.en)
    gl.viewport(0, 0, canvas.width, canvas.height)
    // texels per screen pixel = px * depth / radius: picks the sharp enough mipmap for the numbers
    gl.useProgram(this.top.p)
    gl.uniform1f(this.top.u("px"), this.hucre / (0.6 * this.odak * canvas.height))
  }

  ciz(toplar: Top[], r: number, aci: number) {
    const { gl, gorus: V } = this, [ic, onde] = sahne.kollar
    const derin = (t: Top) => V[2] * t.x + V[6] * t.y + V[10] * t.z
    if (this.veri.length < toplar.length * ALAN) this.veri = new Float32Array(toplar.length * ALAN)
    ;[...toplar].sort((a, b) => derin(a) - derin(b)).forEach((t, i) => this.veri.set([t.x, t.y, t.z, r, ...t.q, ...t.ort, t.no], i * ALAN)) // far ones first

    gl.clearColor(0, 0, 0, 0)
    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true)
    gl.disable(gl.BLEND)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.useProgram(this.kol.p)
    gl.uniform1f(this.kol.u("aci"), aci)
    gl.bindVertexArray(this.kolDizi)
    gl.drawArrays(gl.TRIANGLES, 0, ic)

    gl.enable(gl.BLEND)
    gl.depthMask(false)
    gl.useProgram(this.top.p)
    gl.bindVertexArray(this.topDizi)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.tampon)
    gl.bufferData(gl.ARRAY_BUFFER, this.veri, gl.DYNAMIC_DRAW)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, toplar.length)

    gl.disable(gl.DEPTH_TEST)
    gl.useProgram(this.on.p)
    gl.bindVertexArray(this.onDizi)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.useProgram(this.kol.p)
    gl.bindVertexArray(this.kolDizi)
    gl.drawArrays(gl.TRIANGLES, ic, onde)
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
    const yazi = String(no), boy = h * (yazi.length > 2 ? 0.52 : 0.68)
    x.font = `700 ${boy}px "Helvetica Neue", Arial, sans-serif`
    const m = x.measureText(yazi), cx = ((no % izgara) + 0.5) * h, cy = (Math.floor(no / izgara) + 0.5) * h
    x.fillText(yazi, cx, cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2)
    if (/^[0689]*[69][0689]*$/.test(yazi)) x.fillRect(cx - m.width / 2, cy + boy * 0.46, m.width, Math.max(2, boy * 0.09)) // 6 or 9, 86 or 98?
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
