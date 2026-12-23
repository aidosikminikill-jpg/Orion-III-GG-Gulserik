// Управление прогулкой по квартире: вид сверху, ходьба, свет по комнатам, перестановка мебели, экскурсия.
import * as THREE from 'three';
import { load, build, inside, MM } from './scene.js';
import { layers } from './layers.js';
const $ = i => document.getElementById(i), show = (i, v) => { $(i).hidden = !v; };
const touch = matchMedia('(pointer:coarse)').matches, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const EYE = 1.62, P = (x, y, h = EYE) => new THREE.Vector3(x * MM, h, -y * MM);

// помещение: название, точка входа, куда смотреть, место подписи (координаты плана)
const ROOMS = [
  [1, 'Прихожая', [10900, 11420], [4200, 11300, 1.4], [6000, 11450]],
  [2, 'Кухня-столовая', [6250, 12850], [3500, 16300, 1.15], [4800, 15300]],
  [3, 'Лоджия', [2250, 17250], [500, 17450, 1.3], [1300, 17350]],
  [4, 'Гостиная', [7700, 12700], [10700, 16700, 1.15], [9200, 15400]],
  [5, 'Общий санузел', [6900, 10120], [7010, 8850, 1.3], [7000, 9550]],
  [6, 'Коридор', [11750, 11450], [15000, 11450, 1.45], [13300, 11500]],
  [7, 'Коридор у ванной', [12500, 10250], [12650, 6500, 1.45], [12500, 9300]],
  [8, 'Коридор с пианино', [14850, 7450], [12300, 6900, 1.25], [13900, 7200]],
  [9, 'Комната близнецов', [14600, 12800], [12500, 16300, 1.0], [13700, 15500]],
  [10, 'Мастер-спальня', [15750, 11350], [18300, 14300, 1.0], [17000, 13900]],
  [11, 'Мастер-санузел', [18230, 9900], [17000, 9300, 1.4], [18000, 9500]],
  [12, 'Ванная детей', [15000, 8560], [14250, 10250, 1.25], [14800, 9200]],
  [13, 'Комната сыновей', [16100, 7250], [18200, 3700, .95], [17300, 4900]],
  [14, 'Комната дочерей', [12500, 6150], [14800, 2400, 1.0], [13700, 3500]]].map(([id, n, at, look, lab]) => ({ id, n, at, look, lab }));
const byId = Object.fromEntries(ROOMS.map(r => [r.id, r]));

const EXP = [.66, .72]; let W, R, cam, mode = 'top', dirty = true, last = 0, fly = null, tour = null, sel = null, clip = 1.72;
const N = 15, on = new Array(N * 2).fill(1), onNow = on.slice(); const main = () => onNow.slice(0, N), acc = () => onNow.slice(N); let shot = ''; let day = 0, dayNow = 0, lit = false;
const orb = { t: new THREE.Vector3(9.6, 0, -9.6), d: 24, az: .5, po: .7 }, eye = { p: new THREE.Vector3(), yaw: 0, pit: 0 }, keys = {}, joy = { x: 0, y: 0 }; let goal = null, spin = !calm, Lr = null, saved = null;

boot().catch(e => { $('msg').textContent = 'Не получилось открыть 3D. Обновите страницу или откройте ссылку в Chrome или Safari.'; show('pr', false); console.error(e); });
async function boot() {
  R = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' });
  R.outputColorSpace = THREE.LinearSRGBColorSpace; R.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.6 : 2)); cam = new THREE.PerspectiveCamera(50, 1, .04, 160);
  const A = await load(v => { $('pr').value = v; }); W = build(A, R);
  resize(); addEventListener('resize', resize); W.relight(main(), acc(), 0); ui(); input(); sections(); home(); R.setAnimationLoop(tick);
  $('intro').classList.remove('wait'); $('msg').textContent = 'Пройдите по комнатам, включите свет, переставьте мебель. В «Разделах» размеры и спецификация для мастеров.'; show('pr', false); show('start', true);
}
function resize() { const w = innerWidth, h = innerHeight; R.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 68 : 56; cam.updateProjectionMatrix(); if (mode === 'top' && spin) home(); dirty = true; }
// кадр сверху: вся квартира между шапкой и кнопками; в разделах строгий план
function home() {
  const w = innerWidth, h = innerHeight, a = w / h, L = !!Lr?.on, m = a < .8, low = L ? 146 : 78, hi = L ? (m ? 128 : 14) : m ? 84 : 16, y0 = -1 + 2 * low / h, y1 = 1 - 2 * hi / h, xx = 1 - (m ? 10 : 30) / w * 2; orb.az = L ? 0 : a > 1 ? .42 : .2; orb.po = L ? .02 : a > 1 ? .55 : .42; orb.t.set(9.6, 0, -9.6); orb.d = 26;
  const C = W ? W.D.walls.flatMap(r => { const o = []; for (let i = 0; i < r.length; i += 2) o.push(r[i], r[i + 1]); return o; }) : [0, .5, 19.3, 18.5], c = new THREE.PerspectiveCamera(cam.fov, a, .1, 200), q = new THREE.Vector3(), r = new THREE.Vector3(), u = new THREE.Vector3(); let B; const k = L ? 1.5 : 0;
  for (let n = 0; n < 14; n++) {
    q.set(Math.sin(orb.po) * Math.sin(orb.az), Math.cos(orb.po), Math.sin(orb.po) * Math.cos(orb.az)); c.position.copy(orb.t).addScaledVector(q, orb.d); c.lookAt(orb.t); c.updateMatrixWorld(); B = [9, 9, -9, -9];
    for (let i = 0; i < C.length; i += 2) for (const z of [0, 1.7]) { u.set(C[i] + (C[i] > 9.6 ? k : -k), z, -C[i + 1] + (C[i + 1] > 9.6 ? -k : k)).project(c); B[0] = Math.min(B[0], u.x); B[1] = Math.min(B[1], u.y); B[2] = Math.max(B[2], u.x); B[3] = Math.max(B[3], u.y); }
    const T = Math.tan(cam.fov * Math.PI / 360) * orb.d; r.setFromMatrixColumn(c.matrixWorld, 0); u.setFromMatrixColumn(c.matrixWorld, 1); u.y = 0; u.normalize(); orb.t.addScaledVector(r, (B[0] + B[2]) / 2 * T * a); orb.t.addScaledVector(u, ((B[1] + B[3]) / 2 - (y0 + y1) / 2) * T / Math.max(.6, Math.cos(orb.po))); orb.d = Math.min(60, orb.d * Math.max((B[2] - B[0]) / (2 * xx), (B[3] - B[1]) / (y1 - y0)));
  }
  dirty = true;
}

// ---------- режимы
const ease = t => t * t * (3 - 2 * t), snap = () => ({ p: cam.position.clone(), q: cam.quaternion.clone(), c: clip });
function top() { stopTour(); closeSheets(); if (mode === 'top') { home(); return; } const a = snap(); mode = 'top'; home(); fly = { a, t: 0, d: 1.5 }; chrome(); }
function aim(v) { const d = v.clone().sub(eye.p); eye.yaw = Math.atan2(-d.x, -d.z); eye.pit = Math.atan2(d.y, Math.hypot(d.x, d.z)); }
function enter(id, now) {
  const r = byId[id], a = snap(), from = mode; closeSheets(); drop(); goal = null; spin = false;
  const put = () => { mode = 'walk'; eye.p.copy(P(...r.at)); aim(P(...r.look)); tag = { id, x: eye.p.x, z: eye.p.z }; chrome(); };
  if (now) { put(); fly = null; clip = 9; } else if (from === 'top') { put(); fly = { a, t: 0, d: 1.7 }; } else blink(put);
  dirty = true;
}
function blink(fn) { $('fade').style.opacity = 1; setTimeout(() => { fn(); clip = 9; fly = null; dirty = true; $('fade').style.opacity = 0; }, calm ? 0 : 290); }
function chrome() {
  const w = mode === 'walk'; $('bTop').setAttribute('aria-pressed', !w); $('bWalk').setAttribute('aria-pressed', w && !tour); $('bTour').setAttribute('aria-pressed', !!tour);
  show('map', w); show('joy', w && touch && !tour); show('labels', !w && !Lr.on); show('head', true); show('bar', true); name(true); dirty = true;
}
let cur = null, tag = null; function name(f) {
  const id = mode === 'walk' ? (tag && Math.hypot(tag.x - eye.p.x, tag.z - eye.p.z) < 1.2 ? tag.id : W.roomAt(eye.p.x, eye.p.z, true)) : -1; if (id === cur && !f) return; cur = id;
  $('where').textContent = id < 0 ? 'Квартира Orion III' : byId[id]?.n || ''; $('sub').textContent = id < 0 ? 'Нажмите на комнату, чтобы войти' : W.D.rooms[id].a.toLocaleString('ru') + ' м²';
}
let ht; function hint(t, ms = 6000) { clearTimeout(ht); $('hint').textContent = t; show('hint', true); $('hint').style.opacity = 1; ht = setTimeout(() => { $('hint').style.opacity = 0; ht = setTimeout(() => show('hint', false), 450); }, ms); }
let told = false; function walkHint() { if (told) return; told = true; hint(touch ? 'Ведите пальцем, чтобы осмотреться. Нажмите на пол, чтобы подойти.' : 'Ходите стрелками или WASD, смотрите мышью. Клик по полу, чтобы подойти.'); }

// ---------- экскурсия
function startTour() { closeSheets(); Lr.close(); drop(); tour = { i: 0, t: 0 }; spin = false; stop(0); }
function stop(i) { const r = byId[TOUR[i]]; tour.i = i; tour.t = 0; tour.busy = true; blink(() => { if (!tour) return; mode = 'walk'; spin = false; tour.p = P(...r.at); tour.l = P(...r.look); tour.busy = false; tag = { id: r.id, x: tour.p.x, z: tour.p.z }; pose(); chrome(); }); }
const TOUR = [1, 2, 3, 4, 5, 6, 10, 11, 9, 7, 12, 8, 13, 14];
function pose() { const k = ease(Math.min(1, tour.t / 7)), d = tour.l.clone().sub(tour.p); d.y = 0; const L = d.length(); d.normalize(); let s = Math.min(1.3, L * .28); while (s > .1 && solid(tour.p.x + d.x * s, tour.p.z + d.z * s)) s -= .1; eye.p.copy(tour.p).addScaledVector(d, s * k); aim(tour.l); eye.yaw += (.32 - .64 * k); }
function stopTour() { if (tour) { tour = null; chrome(); } }

// ---------- кнопки
function ui() {
  for (const r of ROOMS) {
    const b = document.createElement('button'); b.innerHTML = '<span></span><small></small>'; b.firstChild.textContent = r.n; b.lastChild.textContent = W.D.rooms[r.id].a.toLocaleString('ru') + ' м²'; b.onclick = () => { stopTour(); enter(r.id); walkHint(); }; $('rooms').append(b);
    const l = document.createElement('button'); l.textContent = r.n; l.onclick = () => { enter(r.id); walkHint(); }; $('labels').append(l); r.el = l; r.v = P(...r.lab, .9);
  }
  for (const { id, n } of ROOMS) {
    const d = document.createElement('div'), t = document.createElement('span'); t.textContent = n; d.append(t);
    for (const [k, name, has] of [[id, 'Основной', W.D.rooms[id].lm], [id + N, 'Подсветка', W.D.rooms[id].la]]) { const b = document.createElement('button'); b.textContent = name; b.setAttribute('role', 'switch'); b.setAttribute('aria-label', `${n}, ${name.toLowerCase()}`); if (has) { b.onclick = () => { on[k] = on[k] ? 0 : 1; sync(); }; b.k = k; } else b.style.visibility = 'hidden'; d.append(b); }
    $('lights').append(d);
  }
  const all = (m, a) => { on.fill(m, 0, N); on.fill(a, N); sync(); }; $('allOn').onclick = () => all(1, 1); $('allAcc').onclick = () => all(0, 1); $('allOff').onclick = () => all(0, 0);
  $('day').onclick = () => { day = 1; sync(); }; $('eve').onclick = () => { day = 0; sync(); };
  $('bTop').onclick = top; $('bWalk').onclick = () => { if (tour) { stopTour(); walkHint(); } else if (mode === 'top') { enter(1); walkHint(); } closeSheets(); };
  $('bRooms').onclick = () => sheet('sRooms'); $('bLight').onclick = () => sheet('sLight'); $('bTour').onclick = () => tour ? stopTour() : startTour();
  const begin = f => () => { $('intro').style.opacity = 0; $('start').hidden = true; setTimeout(() => show('intro', false), 500); spin = false; chrome(); f(); };
  $('go').onclick = begin(() => { enter(1); walkHint(); }); $('tour0').onclick = begin(startTour); $('top0').onclick = begin(() => hint('Крутите и приближайте модель. Мебель можно взять и передвинуть.'));
  $('rot').onclick = () => { const r = sel.rotation.y; sel.rotation.y += Math.PI / 4; if (!fits(sel, sel.position.x, sel.position.z)) { sel.rotation.y = r + Math.PI / 2; if (!fits(sel, sel.position.x, sel.position.z)) { sel.rotation.y = r; hint('Здесь не развернуть, отодвиньте от стены', 2500); } } mark(); };
  $('back').onclick = () => { const u = sel.userData; sel.position.set(u.x, 0, u.z); sel.rotation.y = u.r; mark(); }; $('ok').onclick = drop; sync(); lit = false; map();
}
function sync() { $('day').setAttribute('aria-pressed', !!day); $('eve').setAttribute('aria-pressed', !day); for (const b of $('lights').querySelectorAll('button')) b.setAttribute('aria-checked', !!on[b.k]); lit = false; dirty = true; }
function sheet(i) { const v = $(i).hidden; closeSheets(); drop(); show(i, v); show('hint', false); }
function closeSheets() { show('sRooms', false); show('sLight', false); show('sLay', false); }

// ---------- разделы для мастеров
const LIST = [['mon', 'Перегородки и короба'], ['door', 'Двери'], ['el', 'Розетки и выводы'], ['li', 'Свет и выключатели'], ['ce', 'Потолок'], ['fl', 'Пол'], ['wa', 'Тёплый пол'], ['pl', 'Плинтус'], ['sa', 'Сантехника'], ['fu', 'Мебель'], ['wl', 'Отделка стен']];
function sections() {
  Lr = layers({ W, cam: () => cam, mode: () => mode, room: () => cur, fly: () => !!fly, rooms: byId, dirty: () => { dirty = true; }, sheets: closeSheets, go: look,
    enter(v) { document.body.classList.toggle('lay', v); if (v) { saved ??= { day, on: on.slice() }; day = 1; on.fill(1); } else if (saved) { day = saved.day; on.splice(0, on.length, ...saved.on); saved = null; } sync(); drop(); if (mode === 'top') home(); chrome(); } });
  for (const [id, n] of LIST) { const b = document.createElement('button'); b.textContent = n; b.onclick = () => { closeSheets(); stopTour(); spin = false; Lr.open(id).then(() => hint(mode === 'top' ? 'Нажмите на комнату, чтобы войти. Нажмите на марку, чтобы узнать подробности.' : 'Нажмите на марку, чтобы узнать подробности.')).catch(() => hint('Раздел не загрузился. Проверьте интернет и нажмите ещё раз.')); }; $('trades').append(b); }
  $('bLay').onclick = () => sheet('sLay'); $('inTour').onclick = startTour;
}
// встать в комнате напротив точки: свободное место, видно точку, около 2,3 м
function look(id, [x, y, z]) {
  const t = P(x, y, z * MM), b = W.D.rooms[id].p.flat(), xs = b.filter((_, i) => !(i % 2)), ys = b.filter((_, i) => i % 2); let best = null;
  for (let u = Math.min(...xs); u < Math.max(...xs); u += .2) for (let v = Math.min(...ys); v < Math.max(...ys); v += .2) { if (solid(u, -v) || W.roomAt(u, -v) !== id) continue; const d = Math.hypot(u - t.x, v + t.z); if (d < .5) continue; let see = 0; for (let k = .1; k < .92; k += .08) if (inWall(u + (t.x - u) * k, -v + (t.z + v) * k)) see++; const c = Math.abs(d - 2.3) + see * 3; if (!best || c < best[0]) best = [c, u, v]; }
  const r = byId[id]; drop(); goal = null; spin = false; const put = () => { mode = 'walk'; if (best) eye.p.set(best[1], EYE, -best[2]); else eye.p.copy(P(...r.at)); aim(t); tag = { id, x: eye.p.x, z: eye.p.z }; chrome(); }; if (mode === 'top') { const a = snap(); put(); fly = { a, t: 0, d: 1.5 }; } else blink(put); dirty = true;
}

// ---------- мини-план
let mapBg; function map() {
  const c = $('map'), k = 9.2, m = 14, b = document.createElement('canvas'); b.width = 19.3 * k * 2 + m * 2; b.height = 18 * k * 2 + m * 2; c.width = b.width; c.height = b.height; const g = b.getContext('2d'), s = k * 2, X = x => m + x * s, Y = y => b.height - m - (y - .5) * s;
  const draw = (rs, f) => { g.fillStyle = f; g.beginPath(); for (const r of rs) { for (let i = 0; i < r.length; i += 2) g[i ? 'lineTo' : 'moveTo'](X(r[i]), Y(r[i + 1])); g.closePath(); } g.fill('evenodd'); };
  for (const r of Object.values(W.D.rooms)) draw(r.p, '#57524a'); draw(W.D.walls, '#e2dbce'); g.fillStyle = '#8a8071'; for (const o of W.D.movers) g.fillRect(X(o.lo[0]), Y(o.hi[1]), (o.hi[0] - o.lo[0]) * s, (o.hi[1] - o.lo[1]) * s); mapBg = { b, X, Y };
  c.onclick = e => { const r = c.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width * c.width - m) / s, y = (c.height - m - (e.clientY - r.top) / r.height * c.height) / s + .5; stopTour(); const q = free(x, -y); if (q) blink(() => { eye.p.set(q[0], EYE, q[1]); goal = null; }); };
}
function free(x, z) { for (let r = 0; r < 3; r += .15) for (let a = 0; a < 6.3; a += .5) { const u = x + r * Math.cos(a), v = z + r * Math.sin(a); if (!solid(u, v) && W.roomAt(u, v)) return [u, v]; } return null; }
function drawMap() { const c = $('map'), g = c.getContext('2d'), { b, X, Y } = mapBg; g.clearRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0); const x = X(eye.p.x), y = Y(-eye.p.z); g.translate(x, y); g.rotate(-eye.yaw); g.fillStyle = '#b7cf6b'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-15, -30); g.lineTo(15, -30); g.fill(); g.beginPath(); g.arc(0, 0, 7, 0, 7); g.fillStyle = '#fff'; g.fill(); g.setTransform(1, 0, 0, 1, 0, 0); }

// ---------- препятствия
const local = (h, x, z) => { const a = h.rotation.y, c = Math.cos(a), s = Math.sin(a), dx = x - h.position.x, dz = z - h.position.z; return [dx * c - dz * s, -(dx * s + dz * c)]; };
function hitMover(x, z, pad, skip) { for (const h of W.movers) { if (h === skip) continue; const [u, v] = local(h, x, z), b = h.userData.bb; if (u > b[0] - pad && u < b[1] + pad && v > b[2] - pad && v < b[3] + pad) return h; } return null; }
function solid(x, z) { const g = W.grid, r = .2; for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (g.blocked(x + a, z + b)) return true; return !!hitMover(x, z, .12); }
function fits(h, x, z) {
  const b = h.userData.bb, a = h.rotation.y, c = Math.cos(a), s = Math.sin(a), nx = Math.max(1, Math.ceil((b[1] - b[0]) / .1)), ny = Math.max(1, Math.ceil((b[3] - b[2]) / .1));
  let bad = 0; for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { const u = b[0] + .04 + (b[1] - b[0] - .08) * i / nx, v = -(b[2] + .04 + (b[3] - b[2] - .08) * j / ny); if (W.grid.blocked(x + u * c + v * s, z - u * s + v * c)) bad++; } return bad === 0;
}
function step(dx, dz) { const p = eye.p, stuck = solid(p.x, p.z), ok = (x, z) => stuck ? !W.grid.blocked(x, z) || W.grid.blocked(p.x, p.z) : !solid(x, z); if (ok(p.x + dx, p.z + dz)) { p.x += dx; p.z += dz; return true; } if (dx && ok(p.x + dx, p.z)) { p.x += dx; return Math.abs(dx) > .003; } if (dz && ok(p.x, p.z + dz)) { p.z += dz; return Math.abs(dz) > .003; } return false; }

// ---------- выбор мебели
const ray = new THREE.Raycaster(), nd = new THREE.Vector2(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let ringM; function mark() { if (!ringM) { ringM = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#b7cf6b', transparent: true, opacity: .95, depthWrite: false })); ringM.renderOrder = 4; W.scene.add(ringM); }
  ringM.visible = !!sel; dirty = true; W.relayFloor(); if (!sel) return; const b = sel.userData.bb, x0 = b[0] - .08, x1 = b[1] + .08, y0 = b[2] - .08, y1 = b[3] + .08, t = .05, v = [], q = (a, c, d, e) => v.push(a, 0, -d, c, 0, -d, c, 0, -e, a, 0, -d, c, 0, -e, a, 0, -e); q(x0 - t, x1 + t, y0 - t, y0); q(x0 - t, x1 + t, y1, y1 + t); q(x0 - t, x0, y0, y1); q(x1, x1 + t, y0, y1);
  ringM.geometry.dispose(); ringM.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); ringM.position.set(sel.position.x, .03, sel.position.z); ringM.rotation.y = sel.rotation.y; }
function pickUp(h) { closeSheets(); stopTour(); goal = null; sel = h; $('pn').textContent = h.userData.o.n; show('pick', true); show('hint', false); show('joy', false); mark(); }
function drop() { if (!sel) return; sel = null; show('pick', false); mark(); show('joy', mode === 'walk' && touch); }
function cast(x, y) { nd.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); ray.setFromCamera(nd, cam); return ray; }
function wallDist() { const o = ray.ray.origin, d = ray.ray.direction; for (let t = .1; t < 40; t += .05) { const y = o.y + d.y * t; if (y < 0) return t; if (y > 1.55 && mode === 'top') continue; const x = o.x + d.x * t, z = o.z + d.z * t; if (inWall(x, z)) return t; } return 40; }
const inWall = (x, z) => inside(W.D.walls, x, -z);
function thing(x, y) { cast(x, y); const h = ray.intersectObjects(W.movers.map(m => m.children[0]), false)[0]; if (!h) return null; if (mode === 'walk' && (h.distance > 9 || wallDist() < h.distance)) return null; return h.object.parent; }
const floorAt = (x, y) => cast(x, y).ray.intersectPlane(ground, new THREE.Vector3());

// ---------- ввод
function input() {
  const c = $('c'), pt = new Map(); let mv = 0, drag = null, pinch = null, t0 = 0;
  c.addEventListener('contextmenu', e => e.preventDefault());
  c.addEventListener('pointerdown', e => {
    c.focus({ preventScroll: true }); try { c.setPointerCapture(e.pointerId); } catch {} pt.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button }); spin = false;
    if (pt.size === 1) { mv = 0; t0 = e.timeStamp; drag = null; if (sel && thing(e.clientX, e.clientY) === sel) { const f = floorAt(e.clientX, e.clientY); if (f) drag = { dx: sel.position.x - f.x, dz: sel.position.z - f.z }; } }
    else { drag = null; pinch = two(pt); mv = 99; } if (!$('sRooms').hidden || !$('sLight').hidden || !$('sLay').hidden) { closeSheets(); mv = 99; }
  });
  c.addEventListener('pointermove', e => {
    const p = pt.get(e.pointerId); if (!p) { return; } const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; mv += Math.abs(dx) + Math.abs(dy); if (mv < 6 && !drag) return; dirty = true;
    if (drag) { const f = floorAt(p.x, p.y); if (f && f.distanceTo(cam.position) < 90) { const x = f.x + drag.dx, z = f.z + drag.dz; if (fits(sel, x, z)) sel.position.set(x, 0, z); else if (fits(sel, x, sel.position.z)) sel.position.x = x; else if (fits(sel, sel.position.x, z)) sel.position.z = z; mark(); } return; }
    if (tour) stopTour();
    if (pt.size >= 2) { const n = two(pt); if (mode === 'top' && pinch) { orb.d = clampD(orb.d * pinch.d / n.d); pan(n.x - pinch.x, n.y - pinch.y); let a = n.a - pinch.a; if (Math.abs(a) < 1) orb.az += a; } pinch = n; return; }
    if (mode === 'top') { if (p.b === 2 || p.b === 1 || e.shiftKey) pan(dx, dy); else { orb.az -= dx * .0055; orb.po = Math.min(1.4, Math.max(.05, orb.po - dy * .005)); } }
    else { const k = .0042 * (touch ? 1.25 : 1); eye.yaw += dx * k; eye.pit = Math.min(1.3, Math.max(-1.3, eye.pit + dy * k)); }
  });
  const up = e => {
    const p = pt.get(e.pointerId); pt.delete(e.pointerId); pinch = pt.size > 1 ? two(pt) : null; if (!p || e.type !== 'pointerup') return; if (drag) { drag = null; return; } if (mv > 8 || e.timeStamp - t0 > 600 || pt.size) return;
    if (tour) { stopTour(); return; } if (Lr.hit(p.x, p.y)) return; const h = !Lr.on && thing(p.x, p.y); if (h) { pickUp(h); return; } if (sel) { drop(); return; }
    if (mode === 'walk') { const f = floorAt(p.x, p.y); if (f && f.distanceTo(cam.position) < 20 && cam.position.distanceTo(f) <= wallDist() + .3) { goal = f; goal.n = 0; } } else { const f = floorAt(p.x, p.y), id = f && W.roomAt(f.x, f.z); if (id && byId[id]) { enter(id); walkHint(); } }
    dirty = true;
  };
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  c.addEventListener('wheel', e => { e.preventDefault(); spin = false; if (mode === 'top') orb.d = clampD(orb.d * Math.exp(e.deltaY * .0011)); else if (!tour) { const s = -Math.sign(e.deltaY) * .35; step(-Math.sin(eye.yaw) * s, -Math.cos(eye.yaw) * s); } dirty = true; }, { passive: false });
  addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === 'Escape') { if (sel || tour || !$('sRooms').hidden || !$('sLight').hidden || !$('sLay').hidden) ; else Lr.close(); drop(); closeSheets(); stopTour(); return; } if (/^(Arrow|Key[WASDQE]$)/.test(e.code) && !/BUTTON/.test(e.target.tagName) || /^Key[WASDQE]$/.test(e.code)) { keys[e.code] = 1; goal = null; spin = false; if (tour) stopTour(); dirty = true; e.preventDefault(); } if (e.code === 'KeyR' && sel) $('rot').click(); });
  addEventListener('keyup', e => { delete keys[e.code]; }); addEventListener('blur', () => { for (const k in keys) delete keys[k]; });
  const j = $('joy'), k = j.firstElementChild, jm = e => { const r = j.getBoundingClientRect(), m = r.width / 2; let x = (e.clientX - r.left - m) / m, y = (e.clientY - r.top - m) / m; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } joy.x = x; joy.y = y; k.style.transform = `translate(${x * 34}px,${y * 34}px)`; goal = null; dirty = true; };
  j.addEventListener('pointerdown', e => { j.setPointerCapture(e.pointerId); joy.on = 1; jm(e); }); j.addEventListener('pointermove', e => joy.on && jm(e)); for (const t of ['pointerup', 'pointercancel']) j.addEventListener(t, () => { joy.on = joy.x = joy.y = 0; k.style.transform = ''; });
  function two(m) { const [a, b] = [...m.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1, a: Math.atan2(b.y - a.y, b.x - a.x) }; }
}
const clampD = d => Math.min(60, Math.max(3, d));
function pan(dx, dy) { const k = orb.d * .00115, s = Math.sin(orb.az), c = Math.cos(orb.az); orb.t.x = Math.min(20, Math.max(-1, orb.t.x - (dx * c + dy * s) * k)); orb.t.z = Math.min(0, Math.max(-19, orb.t.z + (dx * s - dy * c) * k)); }

// ---------- кадр
const v3 = new THREE.Vector3(), q0 = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ');
function tick(now) {
  const dt = Math.min(.06, (now - last) / 1000 || 0); last = now; let act = false;
  if (!lit) { let ch = false; for (let i = 0; i < on.length; i++) { const d = on[i] - onNow[i]; if (Math.abs(d) > .01) { onNow[i] += d * Math.min(1, dt * 9); ch = true; } else onNow[i] = on[i]; } const d = day - dayNow; if (Math.abs(d) > .01) { dayNow += d * Math.min(1, dt * 5); ch = true; } else dayNow = day; W.relight(main(), acc(), dayNow); lit = !ch; act = true; }
  if (mode === 'top') {
    if (spin) { orb.az += dt * .07; act = true; }
    const m = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0), n = (keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0); if (m || n) { pan(-m * 700 * dt, -n * 700 * dt); act = true; }
    v3.set(Math.sin(orb.po) * Math.sin(orb.az), Math.cos(orb.po), Math.sin(orb.po) * Math.cos(orb.az)); cam.position.copy(orb.t).addScaledVector(v3, orb.d); cam.up.set(0, 1, 0); cam.lookAt(orb.t);
  } else {
    if (tour && !tour.busy) { tour.t += dt; pose(); act = true; if (tour.t > 7.2) stop((tour.i + 1) % TOUR.length); }
    let f = (keys.ArrowUp || keys.KeyW ? 1 : 0) - (keys.ArrowDown || keys.KeyS ? 1 : 0) - joy.y, s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + joy.x; const tr = (keys.ArrowLeft || keys.KeyQ ? 1 : 0) - (keys.ArrowRight || keys.KeyE ? 1 : 0);
    if (tr) { eye.yaw += tr * dt * 1.9; act = true; }
    if (f || s) { const l = Math.max(1, Math.hypot(f, s)), k = 2.0 * dt / l, S = Math.sin(eye.yaw), C = Math.cos(eye.yaw); step((-S * f + C * s) * k, (-C * f - S * s) * k); act = true; }
    else if (goal) { const dx = goal.x - eye.p.x, dz = goal.z - eye.p.z, l = Math.hypot(dx, dz), k = Math.min(l, Math.min(3.2, 1.1 + l * 1.1) * dt); if (l < .12 || !step(dx / l * k, dz / l * k)) goal = null; act = true; }
    eye.p.y = EYE; cam.position.copy(eye.p); eu.set(eye.pit, eye.yaw, 0); cam.quaternion.setFromEuler(eu); name();
  }
  let want = mode === 'top' ? 1.72 : 9;
  if (fly) { fly.t += dt / (calm ? .01 : fly.d); const k = ease(Math.min(1, fly.t)); q0.copy(cam.quaternion); v3.copy(cam.position); cam.position.lerpVectors(fly.a.p, v3, k); cam.quaternion.copy(fly.a.q).slerp(q0, k); const c0 = Math.min(fly.a.c, 3.1); clip = c0 + (Math.min(want, 3.1) - c0) * ease(Math.min(1, Math.max(0, mode === 'walk' ? k * 2 - 1 : k * 1.6))); act = true; if (fly.t >= 1) { fly = null; clip = want; } } else clip = want;
  const cutaway = clip < 3; W.U.uClip.value = clip; W.cap.position.y = clip + .002; W.cap.visible = W.skin.visible = cutaway; W.skin.scale.y = clip; W.skin.material.color.setScalar(.42 + .53 * dayNow); W.sky.visible = !cutaway; W.U.uTop.value = cutaway ? (3 - clip) / 1.28 * (.05 + .30 * dayNow) : 0; W.U.uExp.value = EXP[0] + (EXP[1] - EXP[0]) * dayNow;
  W.cap.material.color.setRGB(.19 + .10 * dayNow, .185 + .095 * dayNow, .18 + .09 * dayNow);
  if (act) dirty = true; if (!dirty) return; dirty = false;
  W.back.visible = !cutaway; { const l = cur > 0 ? Math.max(.75 * dayNow, .72 * onNow[cur], .4 * onNow[cur + N]) : .5; W.back.userData.m.color.setRGB(.05 + l, .05 + l * .95, .05 + l * .87); }
  W.cap.userData.f.material.color.setScalar(.5 + .4 * dayNow);
  W.scene.background = (W.bg ??= new THREE.Color()).setRGB(.085 + .80 * dayNow, .08 + .77 * dayNow, .078 + .72 * dayNow);
  if (mode === 'walk' && !cutaway && cur > 0) { const k = cur + '|' + (lit ? on.join('') + day : ''); if (k !== shot && (lit || !shot.startsWith(cur + '|'))) { W.capture(cur); shot = k; } W.U.uEnv.value = 1; } else W.U.uEnv.value = 0;
  if (mode === 'walk' && !cutaway) { W.back.visible = false; W.mirror(cam, R.domElement.width, R.domElement.height, cur); W.back.visible = true; } else { W.U.uMP.value.w = 99; W.U.uHit.value = 0; }
  R.render(W.scene, cam); if (mode === 'walk') drawMap(); else if (!Lr.on) labels(); if (Lr.on) Lr.draw();
}
function labels() {
  const used = [], w = innerWidth, h = innerHeight, vis = !$('bar').hidden && !fly;
  for (const r of ROOMS) { v3.copy(r.v).project(cam); const x = (v3.x * .5 + .5) * w, y = (.5 - v3.y * .5) * h, L = r.el; r.w ??= 0; if (!r.w && vis) { L.style.visibility = 'visible'; r.w = L.offsetWidth; } const b = [x - r.w / 2 - 3, y - 17, x + r.w / 2 + 3, y + 17]; const ok = vis && v3.z < 1 && b[0] > 0 && b[2] < w && y > 20 && y < h - 90 && !used.some(u => b[0] < u[2] && b[2] > u[0] && b[1] < u[3] && b[3] > u[1]); L.style.visibility = ok ? 'visible' : 'hidden'; if (ok) { used.push(b); L.style.transform = `translate(${x - r.w / 2}px,${y - 16}px)`; } }
}

if (location.hash === '#check') self.walk = { get L() { return Lr; }, look, recap() { shot = ''; }, get W() { return W; }, get R() { return R; }, eye, orb, on, EXP, enter, top, startTour, tick, get cam() { return cam; }, set day(v) { day = v; }, get day() { return day; }, aim, P, sync, solid, free, pickUp, drop, step: n => { for (let i = 0; i < n; i++) { dirty = true; tick(last + 60); } }, get mode() { return mode; }, get cur() { return cur; } };
