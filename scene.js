// Сцена: сетка с запечённым светом, материалы, зеркала, отражения, вид за окном.
import * as THREE from 'three';
export const MM = .001;
const NR = 15;

async function bytes(url, len, size, tick) {
  const t = new Uint8Array(len); let n = 0;
  for (let p = 0; n < len; p++) { const u = url.replace('*', p), r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status);
    const put = v => { if (n + v.length > len) throw new Error(u + ' размер'); t.set(v, n); n += v.length; tick(v.length); };
    if (r.body) { const rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; put(value); } } else put(new Uint8Array(await r.arrayBuffer())); }
  // строка base64 в кавычках, внутри gzip
  const q = new Uint8Array(128); [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'].forEach((c, i) => { q[c.charCodeAt(0)] = i; });
  let e = t.length - 1, pad = 0; while (t[e - 1] === 61) { e--; pad++; } const z = new Uint8Array((e - 1 + pad) / 4 * 3 - pad); for (let i = 1, o = 0; i < e; i += 4) { const v = q[t[i]] << 18 | q[t[i + 1]] << 12 | (i + 2 < e ? q[t[i + 2]] : 0) << 6 | (i + 3 < e ? q[t[i + 3]] : 0); z[o++] = v >> 16; z[o++] = v >> 8 & 255; z[o++] = v & 255; }
  const out = await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); if (out.byteLength !== size) throw new Error(url + ' размер ' + out.byteLength); return out;
}
const picture = url => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(url)); i.src = url; });

export async function load(progress) {
  const D = await (await fetch('./scene.json')).json(), a = D.nv * 12 + Math.ceil(D.ni / 2) * 4, b = D.nv * 12, total = D.pk[0] + D.pk[1]; let got = 0;
  const tick = n => { got += n; progress(got / total * .97); }, pics = ['floor', 'art', 'surf', 'floor-day', 'floor-main', 'floor-acc', 'floor-day-empty', 'floor-main-empty', 'floor-acc-empty'];
  const [A, B, ...im] = await Promise.all([bytes('./mesh-a*.txt', D.pk[0], a, tick), bytes('./mesh-b*.txt', D.pk[1], b, tick), ...pics.map(p => picture(`./${p}.webp`))]);
  return { D, A, B, im: Object.fromEntries(pics.map((p, i) => [p, im[i]])) };
}

const VERT = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D;
in vec4 aP; in vec4 aN; in vec4 aDay; in vec4 aMain; in vec4 aAcc;
uniform vec3 uLo, uMx; uniform float uStep, uDay; uniform float uM[${NR}]; uniform float uA[${NR}]; uniform sampler2D tMat;
out vec3 vW, vN, vL, vH, vHN; out float vRoom; flat out ivec2 vMat;
void main() {
  vec3 h = uLo + aP.xyz * uStep; int id = int(aP.w + .5), r = int(aN.w + .5); vec4 w = modelMatrix * vec4(h, 1.);
  vW = w.xyz; vH = h; vHN = aN.xyz / 127.; vN = mat3(modelMatrix) * aN.xyz; vMat = ivec2(id, r); vRoom = float(r);
  vL = aDay.rgb * aDay.rgb * (uMx.x * uDay) + aMain.rgb * aMain.rgb * (uMx.y * uM[r]) + aAcc.rgb * aAcc.rgb * (uMx.z * 1.6 * uA[r]);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const COMMON = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray;
uniform vec3 uBox0, uBox1, uEnvAt; uniform vec4 uMP; uniform float uClip, uExp, uDay, uTop, uEnv, uRoom; uniform samplerCube tEnv; uniform vec2 uRes; uniform float uG, uGF;
out vec4 frag;
vec3 pale(vec3 c, float g) { float l = dot(c, vec3(.3, .59, .11)); return mix(c, vec3(.60, .595, .58) + l * vec3(.33, .33, .335), g); }
vec3 lin(vec3 c) { return c * c * (c * .305306011 + .682171111) + c * .012522878; }
vec3 tone(vec3 x) { x *= uExp; vec3 y = x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14); y = mix(y, x / (x + .8) * 1.1, .2); return pow(clamp(y, 0., 1.), vec3(1. / 2.2)); }
void cut(vec3 p) { if (p.y > uClip) discard; if (uMP.w < 90. && dot(uMP.xyz, p) < uMP.w + .004) discard; }
vec3 env(vec3 p, vec3 r, float lod) {
  vec3 a = (uBox1 - p) / r, b = (uBox0 - p) / r, m = max(a, b); float t = min(min(m.x, m.y), m.z); vec3 q = p + r * max(t, 0.) - uEnvAt;
  vec3 c = textureLod(tEnv, vec3(q.x, q.y, q.z), lod).rgb; return c * c * 4.;
}
float inRoom(vec3 p) { vec3 d = step(uBox0 - .06, p) * step(p, uBox1 + .06); return d.x * d.z * uEnv; }
`;

const FRAG = COMMON + /* glsl */`
in vec3 vW, vN, vL, vH, vHN; in float vRoom; flat in ivec2 vMat;
uniform sampler2D tMat, tArt; uniform sampler2DArray tSurf; uniform float uM[${NR}]; uniform float uA[${NR}];
float surf(float l, vec2 uv) { return texture(tSurf, vec3(uv, l)).r * 2. - 1.; }
void main() {
  cut(vW);
  vec4 m0 = texelFetch(tMat, ivec2(0, vMat.x), 0), m1 = texelFetch(tMat, ivec2(1, vMat.x), 0), m2 = texelFetch(tMat, ivec2(2, vMat.x), 0);
  int kind = int(m0.w + .5); vec3 alb = m0.rgb, N = normalize(vN), V = normalize(cameraPosition - vW), L = vL; float tex = m1.x, gloss = m1.y, sheen = m1.z, p = m1.w;
  bool back = dot(N, V) < 0.; if (back) N = -N;
  if (kind == 3) {
    float on = m2.x > .5 ? uA[vMat.y] : uM[vMat.y]; vec3 c = alb * (.10 + .42 * uDay) + alb * on * (m2.x > .5 ? 1.7 : 2.3);
    frag = vec4(pale(tone(c), uG), 1.); return;
  }
  vec3 n = abs(vHN); int ax = int(m2.x + .5); vec2 uv;
  if (n.y > .7) uv = ax == 1 ? vH.zx : vH.xz; else if (n.x > n.z) uv = ax == 2 ? vH.yz : vH.zy; else uv = ax == 1 ? vH.yx : vH.xy;
  if (tex > -.5) {
    vec2 q = uv / vec2(2.4, 3.) + vec2(fract(p * .37), 0.); float f = surf(tex, q), k = 1.;
    if (tex > 5.5 && tex < 6.5) { f = surf(tex, q * 1.7) * .8 + surf(tex, q * .31) * .25; } else if (tex > 1.5 && tex < 2.5) k = 1.1;
    alb *= 1. + f * .58 * k; if (sheen > 0.) { float e = 1. - abs(dot(N, V)); alb *= 1. + sheen * .55 * e * e; }
  }
  if (kind == 4) {
    vec4 b = texelFetch(tMat, ivec2(3, vMat.x), 0), r = texelFetch(tMat, ivec2(4, vMat.x), 0); float s = (m2.y > .5 ? vH.x : -vH.z); vec2 q = vec2((s - b.x) / (b.y - b.x), (vH.y - b.z) / (b.w - b.z));
    vec4 t = texture(tArt, vec2(mix(r.x, r.z, q.x), mix(r.y, r.w, 1. - q.y))); if (m2.z > .5 && t.a < .68) discard; alb = lin(t.rgb);
  }
  vec3 R = reflect(-V, N); float F = pow(1. - max(dot(N, V), 0.), 5.), ir = inRoom(vW + N * .05); vec3 c;
  if (kind == 2) {
    float l = dot(L, vec3(.33)); vec3 e = mix(vec3(l) * (.35 + .55 * smoothstep(-.4, .9, R.y)), env(vW, R, 3.), ir * .75); alb = mix(alb, vec3(.60, .42, .23), alb.r > alb.b * 1.5 ? .55 : 0.); c = alb * (e * 1.1 + L * .3);
  } else {
    c = alb * L; if (gloss > .01) { float f = gloss * (.10 + .9 * F); vec3 e = mix(L * .55, env(vW, R, mix(4.5, .8, gloss * 2.)), ir); c = c * (1. - f * .7) + e * f; }
  }
  if (uTop > 0.) { c += alb * uTop * (.45 + .4 * N.y + .15 * N.x); if (back) c *= .55; }
  frag = vec4(pale(tone(c), uG), 1.);
}`;

const MIRROR = COMMON + /* glsl */`
in vec3 vW, vN, vL, vH, vHN; in float vRoom; flat in ivec2 vMat;
uniform sampler2D tMirror; uniform float uHit; uniform vec4 uPl;
void main() {
  cut(vW); vec3 V = normalize(cameraPosition - vW), N = normalize(vN); if (dot(N, V) < 0.) N = -N; vec3 c;
  if (uHit > .5 && uMP.w > 90. && abs(dot(uPl.xyz, vW) - uPl.w) < .035) { c = texture(tMirror, gl_FragCoord.xy / uRes).rgb; frag = vec4(pale(c * vec3(.955, .965, .96), uG), 1.); return; }
  c = mix(vL * .45 + .02, env(vW, reflect(-V, N), 0.), inRoom(vW + N * .05)); frag = vec4(pale(tone(c * .92 + uTop * .3), uG), 1.);
}`;

const GLASS = COMMON + /* glsl */`
in vec3 vW, vN, vL, vH, vHN; in float vRoom; flat in ivec2 vMat; uniform sampler2D tMat;
void main() {
  cut(vW); vec4 m0 = texelFetch(tMat, ivec2(0, vMat.x), 0), m1 = texelFetch(tMat, ivec2(1, vMat.x), 0); vec3 V = normalize(cameraPosition - vW), N = normalize(vN); if (dot(N, V) < 0.) N = -N;
  bool sheer = m0.w > 6.5; float F = pow(1. - max(dot(N, V), 0.), 4.), a = m1.w; vec3 c;
  if (sheer) { a = min(.96, a + .3 * F); c = m0.rgb * (vL * 1.05 + vec3(.10, .11, .12) * uDay); }
  else { vec3 e = mix(vL * .6, env(vW, reflect(-V, N), .5), inRoom(vW + N * .05)); c = m0.rgb * vL * .5 + e * (.10 + F); a = clamp(a + F * .55, 0., .97); }
  if (uTop > 0.) c += m0.rgb * uTop * .6; frag = vec4(pale(tone(c), uG), a);
}`;

const FVERT = /* glsl */`precision highp float; in vec3 position; in vec2 uv; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec3 vW; out vec2 vU; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vU = uv; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FLOOR = COMMON + /* glsl */`
in vec3 vW; in vec2 vU; uniform vec3 cameraPosition; uniform sampler2D tFloor, tDay, tMain, tAcc, tRoom; uniform vec3 uMx; uniform float uFK; uniform float uM[${NR}]; uniform float uA[${NR}]; uniform vec4 uBlob[8]; uniform vec4 uBlobA[8];
vec3 sq(vec3 c) { c *= uFK; return c * c; }
void main() {
  cut(vW); vec2 ro = texture(tRoom, vU).rg; if (ro.g < .5) discard; int r = int(ro.r * 255. + .5); vec3 alb = lin(texture(tFloor, vU).rgb);
  vec3 L = sq(texture(tDay, vU).rgb) * uMx.x * uDay + sq(texture(tMain, vU).rgb) * uMx.y * uM[r] + sq(texture(tAcc, vU).rgb) * uMx.z * 1.6 * uA[r];
  for (int i = 0; i < 8; i++) { if (uBlobA[i].z <= 0.) continue; vec2 d = vW.xz - uBlob[i].xy; float c = uBlobA[i].x, s = uBlobA[i].y; d = abs(vec2(d.x * c - d.y * s, d.x * s + d.y * c)) - uBlob[i].zw; float q = length(max(d, 0.)) + min(max(d.x, d.y), 0.); L *= 1. - .62 * smoothstep(.22, -.12, q); }
  vec3 V = normalize(cameraPosition - vW), N = vec3(0., 1., 0.); float F = pow(1. - max(V.y, 0.), 5.), g = (r == 11 || r == 12 || r == 5 || r == 3) ? .34 : .26, f = g * (.12 + .88 * F);
  vec3 e = mix(L * .5, env(vW, reflect(-V, N), 2.6), inRoom(vW + N * .05)), c = alb * L * (1. - f * .6) + e * f;
  c += alb * uTop * .85; frag = vec4(pale(tone(c), uGF), 1.);
}`;

export function build({ D, A, B, im }, R) {
  const scene = new THREE.Scene(), gl3 = THREE.GLSL3, nv = D.nv, U = {
    uLo: { value: new THREE.Vector3(...D.lo) }, uStep: { value: D.step }, uMx: { value: new THREE.Vector3(D.max.day, D.max.main, D.max.acc) }, uDay: { value: 0 }, uM: { value: new Array(NR).fill(1) }, uA: { value: new Array(NR).fill(1) },
    uClip: { value: 9 }, uG: { value: 0 }, uGF: { value: 0 }, uExp: { value: 1 }, uTop: { value: 0 }, uEnv: { value: 0 }, uRoom: { value: 0 }, uBox0: { value: new THREE.Vector3() }, uBox1: { value: new THREE.Vector3(1, 1, 1) }, uEnvAt: { value: new THREE.Vector3() }, uMP: { value: new THREE.Vector4(0, 0, 0, 99) }, uRes: { value: new THREE.Vector2(1, 1) },
    uHit: { value: 0 }, uPl: { value: new THREE.Vector4(0, 0, 0, 99) }, uFK: { value: D.floorK }, uBlob: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uBlobA: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) } };
  // текстуры
  const pic = (i, o = {}) => { const t = new THREE.Texture(i); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = o.mip !== false; t.minFilter = o.mip === false ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter; t.anisotropy = o.an || 1; t.flipY = !!o.flip; if (o.pre) t.premultiplyAlpha = false; t.needsUpdate = true; return t; };
  const an = Math.min(8, R.capabilities.getMaxAnisotropy()); U.tFloor = { value: pic(im.floor, { an }) }; U.tArt = { value: pic(im.art, { an: 4, pre: 1 }) };
  { const w = 640, h = 800, n = im.surf.naturalHeight / h, c = document.createElement('canvas'); c.width = w; c.height = h * n; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im.surf, 0, 0); const d = g.getImageData(0, 0, w, h * n).data, o = new Uint8Array(w * h * n); for (let i = 0; i < o.length; i++) o[i] = d[i * 4];
    const t = new THREE.DataArrayTexture(o, w, h, n); t.format = THREE.RedFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = an; t.unpackAlignment = 1; t.needsUpdate = true; U.tSurf = { value: t }; }
  { const n = D.mats.length, o = new Float32Array(n * 5 * 4), c = new THREE.Color(), KI = 5; D.mats.forEach((m, i) => { const k = i * KI * 4; c.setStyle(m[0]); o.set([c.r, c.g, c.b, m[1], m[2], m[3], m[4], m[5], m[6], m[15] || 0, m[16] || 0, 0], k); if (m[1] === 4) o.set(m.slice(7, 15), k + 12); });
    const t = new THREE.DataTexture(o, KI, n, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; U.tMat = { value: t }; }
  // карты света пола: при перестановке мебели тень под ней снимается
  const FW = im['floor-day'].naturalWidth, FH = im['floor-day'].naturalHeight, F = D.floor, fpx = (x, z) => [(x * 1000 - F.x0) / (F.x1 - F.x0) * FW, (F.y1 + z * 1000) / (F.y1 - F.y0) * FH], lightMaps = {};
  for (const [k, u] of [['day', 'tDay'], ['main', 'tMain'], ['acc', 'tAcc']]) { const c = document.createElement('canvas'); c.width = FW; c.height = FH; const t = pic(c, { mip: false }); lightMaps[k] = { c, t }; U[u] = { value: t }; }
  const roomPoly = (g, s) => { for (const [id, r] of Object.entries(D.rooms)) { g.fillStyle = s(+id); g.beginPath(); for (const p of r.p) { for (let i = 0; i < p.length; i += 2) { const [x, y] = fpx(p[i], -p[i + 1]); g[i ? 'lineTo' : 'moveTo'](x, y); } g.closePath(); } g.fill('evenodd'); } };
  // помещение каждой точки пола
  { const w = 480, h = Math.round(w * FH / FW), o = new Uint8Array(w * h * 4), ids = Object.keys(D.rooms).map(Number); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = (F.x0 + (i + .5) / w * (F.x1 - F.x0)) / 1000, y = (F.y1 - (j + .5) / h * (F.y1 - F.y0)) / 1000; let best = 0, bd = .55; for (const id of ids) { const b = D.rooms[id].b, d = Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3])); if (d > bd) continue; if (inside(D.rooms[id].p, x, y)) { best = id; bd = -1; break; } if (d < bd) { bd = d; best = id; } } const k = (j * w + i) * 4; o[k] = best; o[k + 1] = best ? 255 : 0; }
    const t = new THREE.DataTexture(o, w, h, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; U.tRoom = { value: t }; }

  const mk = (f, o) => new THREE.ShaderMaterial({ glslVersion: gl3, vertexShader: VERT, fragmentShader: f, uniforms: U, side: THREE.DoubleSide, ...o });
  const rt = new THREE.WebGLRenderTarget(4, 4, { samples: 2, generateMipmaps: false }); rt.texture.colorSpace = THREE.NoColorSpace; U.tMirror = { value: rt.texture };
  const envT = new THREE.WebGLCubeRenderTarget(256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); U.tEnv = { value: envT.texture };
  const solid = mk(FRAG), glass = mk(GLASS, { transparent: true, depthWrite: false }), sheer = mk(GLASS, { transparent: true, depthWrite: true });
  const mirM = mk(MIRROR);
  const u16 = new Uint16Array(A, 0, nv * 4), nb = new Int8Array(A, nv * 8, nv * 4), ix = new Uint16Array(A, nv * 12, D.ni), rm = new Uint8Array(A, nv * 8, nv * 4), L = [0, 1, 2].map(i => new Uint8Array(B, nv * 4 * i, nv * 4));
  const movers = [], byTag = {}; for (const m of D.movers) { const g = new THREE.Group(), cx = (m.lo[0] + m.hi[0]) / 2, cy = (m.lo[1] + m.hi[1]) / 2, w = m.hi[0] - m.lo[0], d = m.hi[1] - m.lo[1], h = m.hi[2]; g.position.set(cx, 0, -cy); const hb = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial()); hb.position.y = h / 2; hb.visible = false; g.add(hb);
    g.userData = { o: m, x: cx, z: -cy, r: 0, bb: [-w / 2, w / 2, -d / 2, d / 2], blob: -1 }; scene.add(g); movers.push(g); byTag[m.t] = g; }
  const mirrors = D.mirrors.map(m => ({ ...m, N: new THREE.Vector3(...m.n) })), mats = [solid, sheer, glass];
  for (const [cl, tag, room, vo, vn, io, inn, x0, y0, z0, x1, y1, z1] of D.chunks) {
    const g = new THREE.BufferGeometry(), at = (a, s) => a.subarray(vo * s, (vo + vn) * s); g.setAttribute('aP', new THREE.BufferAttribute(at(u16, 4), 4));
    const no = new THREE.BufferAttribute(normals(at(nb, 4), at(rm, 4)), 4); g.setAttribute('aN', no); g.setAttribute('aDay', new THREE.BufferAttribute(at(L[0], 4), 4, true)); g.setAttribute('aMain', new THREE.BufferAttribute(at(L[1], 4), 4, true)); g.setAttribute('aAcc', new THREE.BufferAttribute(at(L[2], 4), 4, true)); g.setIndex(new THREE.BufferAttribute(ix.subarray(io, io + inn), 1));
    const c = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); g.boundingSphere = new THREE.Sphere(c, Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + .05); g.boundingBox = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
    const M = new THREE.Mesh(g, cl === 3 ? mirM : mats[cl]); M.renderOrder = cl === 1 ? 2 : cl === 2 ? 3 : 0; M.raycast = () => {}; M.userData.room = room;
    if (tag) { const q = byTag[tag]; M.position.set(-q.userData.x, 0, -q.userData.z); q.add(M); } else scene.add(M);
  }
  function normals(n, r) { const o = new Int8Array(n.length); o.set(n); for (let i = 3; i < o.length; i += 4) o[i] = r[i]; return o; }

  // пол
  const fg = new THREE.PlaneGeometry(1, 1); { const x0 = F.x0 / 1000, x1 = F.x1 / 1000, z0 = -F.y1 / 1000, z1 = -F.y0 / 1000; fg.setAttribute('position', new THREE.Float32BufferAttribute([x0, 0, z0, x1, 0, z0, x0, 0, z1, x1, 0, z1], 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); fg.deleteAttribute('normal'); fg.computeBoundingSphere(); }
  const floor = new THREE.Mesh(fg, new THREE.RawShaderMaterial({ glslVersion: gl3, vertexShader: FVERT, fragmentShader: FLOOR, uniforms: U, side: THREE.DoubleSide })); floor.raycast = () => {}; scene.add(floor);
  // срез стен
  const cap = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#2f3036', side: THREE.DoubleSide })); { const v = []; for (let i = 0; i < D.cap.length; i += 2) v.push(D.cap[i], 0, -D.cap[i + 1]); cap.geometry.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); cap.raycast = () => {}; scene.add(cap); }

  { const v = [], c = [], k = new THREE.Color(); for (const [x0, y0, x1, y1, h] of D.capf || []) { k.set(h).convertLinearToSRGB(); for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y0], [x1, y1], [x0, y1]]) { v.push(x, -.0005, -y); c.push(k.r, k.g, k.b); } }
    const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.geometry.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); m.geometry.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); m.raycast = () => {}; cap.add(m); cap.userData.f = m; }

  // наружная сторона стен для вида сверху, высота растёт вместе со срезом
  const skin = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); { const v = [], c = [], q = (x0, y0, x1, y1, a, b, k, t) => { for (const [x, y, z] of [[x0, y0, a], [x1, y1, a], [x1, y1, b], [x0, y0, a], [x1, y1, b], [x0, y0, b]]) { v.push(x, z, -y); const e = z < .02 ? .8 : 1; c.push(t[0] * k * e, t[1] * k * e, t[2] * k * e); } };
    for (const r of D.skin) for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length, dx = r[j] - r[i], dy = r[j + 1] - r[i + 1], l = Math.hypot(dx, dy) || 1; q(r[i], r[i + 1], r[j], r[j + 1], 0, 1, .74 + .16 * Math.abs(dx) / l, [.86, .82, .75]); }
    for (const w of D.win) { const y = w[4] === 'N' ? w[3] + .02 : w[1] - .02; q(w[0], y, w[2], y, .24, 1, 1, [.55, .66, .72]); }
    skin.geometry.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); skin.geometry.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); skin.raycast = () => {}; scene.add(skin); }

  // подложка внутри стен и над потолком: в стыках граней не просвечивает улица
  const back = new THREE.Group(); { const m = new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.DoubleSide }), v = []; for (const r of D.back || []) for (let i = 0; i < r.length; i += 2) { const n = (i + 2) % r.length, a = [r[i], 0, -r[i + 1]], b = [r[n], 0, -r[n + 1]], c = [b[0], 2.985, b[2]], d = [a[0], 2.985, a[2]]; v.push(...a, ...b, ...c, ...a, ...c, ...d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); const r = D.skin[0], sh = new THREE.Shape(); for (let i = 0; i < r.length; i += 2) sh[i ? 'lineTo' : 'moveTo'](r[i], r[i + 1]); const t = new THREE.ShapeGeometry(sh); t.rotateX(-Math.PI / 2); t.translate(0, 2.985, 0);
    for (const q of [g, t]) { const o = new THREE.Mesh(q, m); o.raycast = () => {}; back.add(o); } back.userData.m = m; scene.add(back); }

  // вид за окном: небо, горы, город
  const sky = [0, 1].map(day => { const c = document.createElement('canvas'); c.width = 2048; c.height = 512; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 512); (day ? [[0, '#7fb0dc'], [.45, '#c3dcee'], [.62, '#eaf1f3'], [1, '#c9cfcc']] : [[0, '#0b1226'], [.4, '#1d2a4a'], [.6, '#5a4a5e'], [.66, '#8a6458'], [1, '#14161f']]).forEach(([p, k]) => gr.addColorStop(p, k)); g.fillStyle = gr; g.fillRect(0, 0, 2048, 512);
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, ridge = (y, a, col, snow) => { const p = []; for (let x = 0; x <= 2048; x += 8) p.push(y - a * (.5 + .28 * Math.sin(x * .0092 + y) + .16 * Math.sin(x * .0245 + y * 2) + .08 * Math.sin(x * .061) + .05 * rnd())); g.fillStyle = col; g.beginPath(); g.moveTo(0, 512); p.forEach((v, i) => g.lineTo(i * 8, v)); g.lineTo(2048, 512); g.fill(); if (snow) { g.fillStyle = snow; g.beginPath(); p.forEach((v, i) => g[i ? 'lineTo' : 'moveTo'](i * 8, v)); for (let i = p.length - 1; i >= 0; i--) g.lineTo(i * 8, p[i] + 10 + 16 * rnd()); g.fill(); } };
    ridge(330, 120, day ? '#9db3c6' : '#262f4a', day ? '#f4f8fb' : '#4c587a'); ridge(345, 50, day ? '#8ba08f' : '#1a2135');
    for (let k = 0; k < 2; k++) for (let x = -20; x < 2048;) { const w = 24 + rnd() * 50, h = (k ? 30 : 55) + rnd() * (k ? 45 : 60), t = (k ? 400 : 385) - h; g.fillStyle = day ? (k ? ['#d9d3c8', '#cfd3d4', '#c8bfb2'] : ['#bcc6cc', '#c9cbc8', '#b6bdc4'])[rnd() * 3 | 0] : (k ? '#10131c' : '#171c2a'); g.fillRect(x, t, w, 512 - t); for (let y = t + 5; y < 420; y += 8) for (let i = 4; i < w - 5; i += 8) { if (day) { g.fillStyle = '#7e8b9640'; g.fillRect(x + i, y, 4, 4); } else if (rnd() < .3) { g.fillStyle = rnd() < .8 ? '#ffcf8a' : '#dfe9ff'; g.fillRect(x + i, y, 3, 4); } } x += w + 4 + rnd() * 30; }
    const f = g.createLinearGradient(0, 380, 0, 512); f.addColorStop(0, day ? '#8fa08400' : '#0c0f1700'); f.addColorStop(.4, day ? '#8fa084' : '#0c0f17'); g.fillStyle = f; g.fillRect(0, 380, 2048, 132);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; return t; });
  const skyM = new THREE.Mesh(new THREE.CylinderGeometry(60, 60, 52, 64, 1, true), new THREE.ShaderMaterial({ glslVersion: gl3, side: THREE.BackSide, depthWrite: false, uniforms: { a: { value: sky[0] }, b: { value: sky[1] }, uDay: U.uDay }, vertexShader: 'out vec2 u; void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'precision highp float;in vec2 u;out vec4 f;uniform sampler2D a,b;uniform float uDay;void main(){vec2 q=vec2(u.x*2.,u.y);f=vec4(mix(texture(a,q).rgb,texture(b,q).rgb,uDay),1.);}' })); skyM.position.set(9.6, 7, -9.5); skyM.raycast = () => {}; skyM.renderOrder = -1; scene.add(skyM);

  const bits = Uint8Array.from(atob(D.grid.b), c => c.charCodeAt(0)), G = D.grid, blocked = (x, z) => { const i = Math.floor((x - G.x) / G.s), j = Math.floor((-z - G.y) / G.s); if (i < 0 || j < 0 || i >= G.w || j >= G.h) return true; const k = j * G.w + i; return !!(bits[k >> 3] >> (7 - (k & 7)) & 1); };
  const roomAt = (x, z, near) => { let best = 0, bd = near ? .7 : .01; for (const [id, r] of Object.entries(D.rooms)) { if (inside(r.p, x, -z)) return +id; if (near) { const b = r.b, d = Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] + z, 0, -z - b[3])); if (d < bd) { bd = d; best = +id; } } } return best; };

  // тени и следы мебели
  function relayFloor() {
    const moved = movers.filter(m => Math.hypot(m.position.x - m.userData.x, m.position.z - m.userData.z) > .02 || Math.abs(m.rotation.y - m.userData.r) > .02);
    for (const k in lightMaps) { const { c, t } = lightMaps[k], g = c.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.drawImage(im['floor-' + k], 0, 0);
      for (const m of moved) { const o = m.userData.o, p = .35, [a, b] = fpx(o.lo[0] - p, -o.hi[1] - p), [e, f] = fpx(o.hi[0] + p, -o.lo[1] + p), w = Math.ceil(e - a), h = Math.ceil(f - b), q = document.createElement('canvas'); q.width = w; q.height = h; const s = q.getContext('2d'), z = 12; s.filter = 'none'; s.drawImage(im[`floor-${k}-empty`], a | 0, b | 0, w, h, 0, 0, w, h); s.globalCompositeOperation = 'destination-in'; const mask = document.createElement('canvas'); mask.width = w; mask.height = h; const y = mask.getContext('2d'); y.shadowColor = '#000'; y.shadowBlur = z; y.fillStyle = '#000'; y.fillRect(z, z, w - 2 * z, h - 2 * z); s.drawImage(mask, 0, 0); g.drawImage(q, a | 0, b | 0); }
      t.needsUpdate = true; }
    U.uBlobA.value.forEach(v => v.z = 0); moved.slice(-8).forEach((m, i) => { const b = m.userData.bb; U.uBlob.value[i].set(m.position.x, m.position.z, b[1], b[3]); U.uBlobA.value[i].set(Math.cos(m.rotation.y), Math.sin(m.rotation.y), 1, 0); });
  }
  relayFloor();

  // отражения: снимок комнаты вокруг точки
  const black = new THREE.WebGLCubeRenderTarget(4).texture, cube = new THREE.CubeCamera(.05, 80, envT); scene.add(cube);
  function capture(id, p) {
    const b = D.rooms[id].b; U.uBox0.value.set(b[0], 0, -b[3]); U.uBox1.value.set(b[2], 2.85, -b[1]); const c = p || new THREE.Vector3((b[0] + b[2]) / 2, 1.45, -(b[1] + b[3]) / 2); U.uEnvAt.value.copy(c); cube.position.copy(c); cube.updateMatrixWorld(true); U.uEnv.value = 0; U.uMP.value.w = 99; const tm = U.tEnv.value; U.tEnv.value = black; U.uHit.value = 0; cube.update(R, scene); U.tEnv.value = tm; U.uEnv.value = 1; U.uRoom.value = id;
  }
  // ближайшее зеркало в кадре: настоящее отражение
  const vc = new THREE.PerspectiveCamera(), fr = new THREE.Frustum(), pm = new THREE.Matrix4(), bx = new THREE.Box3(), rf = new THREE.Matrix4(), v = new THREE.Vector3(); vc.matrixAutoUpdate = false; vc.matrixWorldAutoUpdate = false;
  function mirror(cam, w, h, id) {
    cam.updateMatrixWorld(); pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm); let best = null, bs = 0; const e = cam.getWorldPosition(new THREE.Vector3());
    for (const m of mirrors) { const s = m.N.dot(e) - m.d; if (s < .02) continue; bx.min.set(...m.lo); bx.max.set(...m.hi); if (!fr.intersectsBox(bx)) continue; const d = bx.distanceToPoint(e); if (d > 9) continue; const k = m.a * (s / Math.max(.3, d)) / (d * d + .4) * (m.r === id ? 6 : 1); if (k > bs) { bs = k; best = m; } }
    U.uHit.value = 0; if (!best) { U.uMP.value.w = 99; return; }
    const n = best.N, d = best.d, q = Math.min(1, 1100 / Math.max(w, h)), rw = Math.round(w * q), rh = Math.round(h * q); if (rt.width !== rw || rt.height !== rh) rt.setSize(rw, rh);
    rf.set(1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.z, 2 * d * n.x, -2 * n.x * n.y, 1 - 2 * n.y * n.y, -2 * n.y * n.z, 2 * d * n.y, -2 * n.x * n.z, -2 * n.y * n.z, 1 - 2 * n.z * n.z, 2 * d * n.z, 0, 0, 0, 1);
    vc.projectionMatrix.copy(cam.projectionMatrix); vc.projectionMatrixInverse.copy(cam.projectionMatrixInverse); vc.matrixWorld.multiplyMatrices(rf, cam.matrixWorld); vc.matrixWorldInverse.copy(vc.matrixWorld).invert(); vc.near = cam.near; vc.far = cam.far;
    U.uMP.value.set(n.x, n.y, n.z, d); R.setRenderTarget(rt); R.clear(); R.render(scene, vc); R.setRenderTarget(null); U.uMP.value.w = 99; U.uRes.value.set(w, h);
    U.uPl.value.set(n.x, n.y, n.z, d); U.uHit.value = 1;
  }
  function relight(main, acc, day) { for (let i = 0; i < NR; i++) { U.uM.value[i] = main[i] || 0; U.uA.value[i] = acc[i] || 0; } U.uDay.value = day; }
  return { D, U, scene, cap, skin, back, movers, grid: { blocked }, inside, roomAt, relight, mirror, capture, relayFloor, sky: skyM, mirrors };
}
export function inside(P, x, y) { let c = false; for (const r of P) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const a = r[i + 1] > y, b = r[j + 1] > y; if (a !== b && x < (r[j] - r[i]) * (y - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; } return c; }
