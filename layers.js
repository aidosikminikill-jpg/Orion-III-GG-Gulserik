// Разделы для мастеров: выбранный раздел в цвете, остальное бледное; размеры, марки и спецификация из рабочих чертежей.
import * as THREE from 'three';
const $ = i => document.getElementById(i), FONT = 'Jost,"Century Gothic",Arial,sans-serif';
export function layers(X) {                      // X: W, cam(), mode(), room(), rooms, go(id, p), look(p), dirty()
  let D = null, L = null, sel = null, dimsOn = true, all = true, grp = null, hits = [], keep = 1, wait = null;
  const cv = $('ov'), g = cv.getContext('2d');
  const load = () => wait ??= fetch('./trades.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => { D = d; }).catch(e => { wait = null; throw e; });
  const size = () => { const k = Math.min(devicePixelRatio, 2); cv.width = innerWidth * k; cv.height = innerHeight * k; g.setTransform(k, 0, 0, k, 0, 0); };
  addEventListener('resize', size); size();

  // ---------- фигуры раздела
  function shapes(d) {
    const G = new THREE.Group(), by = {}; if (grp) { X.W.scene.remove(grp); grp.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); }
    for (const [rings, z0, z1, col, o] of d.sh) {
      const b = by[o] ??= { p: [], c: [] }, C = [1, 3, 5].map(i => parseInt(col.slice(i, i + 2), 16) / 255), a = z0 / 1000, h = z1 / 1000;
      const R = rings.map(r => { const v = []; for (let i = 0; i < r.length; i += 2) v.push(new THREE.Vector2(r[i] / 1000, r[i + 1] / 1000)); return v; }), flat = R.flat();
      const put = (x, z, y, k) => { b.p.push(x, y, -z); b.c.push(C[0] * k, C[1] * k, C[2] * k); };
      for (const f of THREE.ShapeUtils.triangulateShape(R[0], R.slice(1))) for (const i of f) put(flat[i].x, flat[i].y, h, 1);
      for (const f of THREE.ShapeUtils.triangulateShape(R[0], R.slice(1))) for (const i of f) put(flat[i].x, flat[i].y, a, .9);
      for (const r of R) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length], k = Math.abs(p.x - q.x) > Math.abs(p.y - q.y) ? .86 : .74; for (const [v, y] of [[p, a], [q, a], [q, h], [p, a], [q, h], [p, h]]) put(v.x, v.y, y, k); }
    }
    for (const o in by) {
      const q = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(by[o].p, 3)).setAttribute('color', new THREE.Float32BufferAttribute(by[o].c, 3)), k = +o;
      const M = new THREE.Mesh(q, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: k < 1, opacity: k, depthWrite: k >= 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); M.renderOrder = 5; M.raycast = () => {}; G.add(M);
      if (d.id !== 'ce') { const S = new THREE.Mesh(q, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: .3 * k, depthFunc: THREE.GreaterDepth, depthWrite: false })); S.renderOrder = 6; S.raycast = () => {}; S.userData.through = true; G.add(S); }
    }
    grp = G; X.W.scene.add(G);
  }
  async function open(id) {
    await load(); const d = D.find(q => q.id === id); L = d; sel = null; info(); shapes(d); X.W.U.uG.value = d.g; X.W.U.uGF.value = d.gf; $('lname').textContent = d.n; $('lay').hidden = false; all = X.mode() !== 'walk'; if (!$('spec').hidden) spec(); X.enter(true); X.dirty();
  }
  function close() { if (!L) return; L = null; sel = null; info(); X.W.scene.remove(grp); X.W.U.uG.value = X.W.U.uGF.value = 0; $('lay').hidden = $('spec').hidden = true; g.clearRect(0, 0, innerWidth, innerHeight); X.enter(false); X.dirty(); }

  // ---------- спецификация
  const roomsIn = v => (v.match(/\d+/g) || []).map(Number);
  function spec() {
    const B = $('sbody'); B.textContent = ''; $('sttl').textContent = L.n; const walk = X.mode() === 'walk', r = all ? 0 : keep; $('sAll').setAttribute('aria-pressed', all); $('sOne').setAttribute('aria-pressed', !all); $('sOne').textContent = X.rooms[keep]?.n || 'Комната'; let shown = 0;
    for (const t of L.tabs) {
      const pc = t.h.indexOf('Пом.'), rows = t.r.filter(q => !r || pc < 0 || (typeof q[pc] === 'string' && roomsIn(q[pc]).includes(r))); if (r && pc < 0 && L.marks.length) { const ks = new Set(L.marks.filter(m => m[5].includes(r)).map(m => m[0])); const f = t.r.filter(q => q.some(c => ks.has(c))); if (!f.length) continue; rows.length = 0; rows.push(...f); }
      if (!rows.length) continue; shown++; if (t.t) { const h = document.createElement('h3'); h.textContent = t.t; B.append(h); }
      const w = document.createElement('div'); w.className = 'tw'; const T = document.createElement('table'); w.append(T); if (t.h.length) { const tr = T.insertRow(); for (const c of t.h) { const th = document.createElement('th'); th.textContent = c === 'Знак' ? '' : c; tr.append(th); } }
      for (const q of rows) { const tr = T.insertRow(); q.forEach((c, i) => { const td = tr.insertCell(); if (typeof c === 'object') { const s = document.createElement('i'); s.style.background = c.c; td.append(s); } else td.textContent = i === pc && +c && X.rooms[+c] ? X.rooms[+c].n : c; });
        const M = find(q, pc, r); if (M.length) { tr.className = 'on'; tr.tabIndex = 0; let i = -1; const f = () => { i = (i + 1) % M.length; focus(M[i]); }; tr.onclick = f; tr.onkeydown = e => { if (e.key === 'Enter') f(); }; } }
      B.append(w);
    }
    if (!shown) { const p = document.createElement('p'); p.textContent = 'В этой комнате работ по разделу нет.'; B.append(p); }
    if (L.notes.length) { const h = document.createElement('h3'), o = document.createElement('ol'); h.textContent = 'Указания'; for (const n of L.notes) { const l = document.createElement('li'); l.textContent = n; o.append(l); } B.append(h, o); }
  }
  function find(q, pc, r) {
    const ks = q.filter(c => typeof c === 'string'), rs = pc >= 0 && typeof q[pc] === 'string' ? roomsIn(q[pc]) : []; if (r) rs.push(r);
    let M = L.marks.filter(m => ks.some((c, i) => i !== pc && c === m[0]) && (!rs.length || m[5].some(k => rs.includes(k)))); if (L.id === 'el' && pc >= 0) M = M.filter(m => m[7].some(s => ks.includes(s))); if (L.id === 'li' && ks.length === 3 && +ks[0]) M = L.marks.filter(m => m[7].some(s => s === 'Группа ' + ks[0]) || (m[0] === 'Выключатель' && roomsIn(m[7][1]).includes(+ks[0]))); return M;
  }
  function focus(m) { sel = m; info(); if (innerWidth < 760) $('spec').hidden = true; X.go(m[5][0], [m[2], m[3], m[4]]); X.dirty(); }
  function info() { const b = $('info'); b.hidden = !sel; if (!sel) return; b.textContent = ''; const x = document.createElement('button'); x.textContent = '×'; x.setAttribute('aria-label', 'Закрыть'); x.onclick = () => { sel = null; info(); X.dirty(); }; b.append(x); sel[7].forEach((s, i) => { const p = document.createElement(i ? 'p' : 'b'); p.textContent = s; b.append(p); }); const r = sel[5].map(k => X.rooms[k]?.n).filter(Boolean); if (r.length) { const p = document.createElement('p'); p.className = 'm'; p.textContent = r.join(', '); b.append(p); } }

  // ---------- рисование поверх кадра
  const VM = new THREE.Matrix4(), v = new THREE.Vector4();
  function draw() {
    if (!L) return; const cam = X.cam(), w = innerWidth, h = innerHeight, walk = X.mode() === 'walk'; const r = X.room(); if (r > 0 && r !== keep) { keep = r; if (!$('spec').hidden && !all) spec(); }
    for (const o of grp.children) if (o.userData.through) o.visible = !walk; g.clearRect(0, 0, w, h); if (X.fly()) return; hits = []; const used = []; for (const i of ['head', 'map', 'bar', 'lay', 'info', 'spec']) { const e = $(i); if (!e.hidden) { const q = e.getBoundingClientRect(); used.push([q.left, q.top, q.right, q.bottom]); } }
    cam.updateMatrixWorld(); VM.copy(cam.matrixWorldInverse); const P = cam.projectionMatrix.elements, near = -.12;
    const view = (x, y, z) => { v.set(x / 1000, z / 1000, -y / 1000, 1).applyMatrix4(VM); return [v.x, v.y, v.z]; }, scr = q => { const k = -q[2]; return [(q[0] * P[0] / k * .5 + .5) * w, (.5 - q[1] * P[5] / k * .5) * h]; };
    const seg = (a, b) => { if (a[2] > near && b[2] > near) return null; if (a[2] > near || b[2] > near) { const t = (near - a[2]) / (b[2] - a[2]), c = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, near]; if (a[2] > near) a = c; else b = c; } return [scr(a), scr(b)]; };
    const free = b => b[0] > 2 && b[2] < w - 2 && b[1] > 2 && b[3] < h - 2 && !used.some(u => b[0] < u[2] && b[2] > u[0] && b[1] < u[3] && b[3] > u[1]);
    const fs = w < 620 ? 12.5 : 14; g.lineJoin = 'round'; g.textBaseline = 'middle'; g.textAlign = 'center';
    if (walk) { g.strokeStyle = '#1d6b8f'; g.lineWidth = 1.5; g.beginPath(); for (const [p, k] of L.lines) { if (k !== keep) continue; for (let i = 0; i + 5 < p.length; i += 3) { const s = seg(view(p[i], p[i + 1], p[i + 2]), view(p[i + 3], p[i + 4], p[i + 5])); if (s) { g.moveTo(...s[0]); g.lineTo(...s[1]); } } } g.stroke(); }
    // марки
    const M = []; for (const m of L.marks) { if (walk && !m[5].includes(keep)) continue; const q = view(m[2], m[3], m[4]); if (q[2] > near) continue; const s = scr(q); if (s[0] < -40 || s[0] > w + 40 || s[1] < -40 || s[1] > h + 40) continue; M.push([m, s, -q[2]]); }
    M.sort((a, b) => (b[0] === sel) - (a[0] === sel) || a[2] - b[2]); g.font = `600 ${fs}px ${FONT}`; const pills = [];
    for (const [m, s] of M) { const t = m[1], tw = g.measureText(t).width + 12, hh = fs * .5 + 5; let ok = null; for (const [ox, oy] of m === sel ? [[0, -20]] : [[0, 0], [0, -22], [0, 22], [tw / 2 + 12, 0], [-tw / 2 - 12, 0]]) { const b = [s[0] + ox - tw / 2, s[1] + oy - hh, s[0] + ox + tw / 2, s[1] + oy + hh]; if (free(b) || m === sel) { ok = [b, ox, oy]; break; } } if (ok) { used.push([ok[0][0] - 1, ok[0][1] - 1, ok[0][2] + 1, ok[0][3] + 1]); hits.push([ok[0], m]); } else hits.push([[s[0] - 9, s[1] - 9, s[0] + 9, s[1] + 9], m]); pills.push([m, s, ok, t]); }
    // размеры
    if (dimsOn) {
      const Q = []; for (const d of L.dims) { if (walk ? d[8] === 2 || !d[7].includes(keep) : d[8] === 1) continue; const up = !walk && !d[7].length, s = seg(view(d[0], d[1], up ? 1720 : d[2]), view(d[3], d[4], up ? 1720 : d[5])); if (!s) continue; const l = Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]); if (l < 2 || l > 6000) continue; Q.push([d, s, l]); }
      g.strokeStyle = '#ffffffb0'; g.lineWidth = 3.4; const path = () => { g.beginPath(); for (const [, [a, b], l] of Q) { const x = (b[0] - a[0]) / l, y = (b[1] - a[1]) / l; g.moveTo(...a); g.lineTo(...b); if (l > 7) for (const p of [a, b]) { g.moveTo(p[0] - y * 5, p[1] + x * 5); g.lineTo(p[0] + y * 5, p[1] - x * 5); g.moveTo(p[0] - (x + y) * 3.6, p[1] + (x - y) * 3.6); g.lineTo(p[0] + (x + y) * 3.6, p[1] - (x - y) * 3.6); } } g.stroke(); }; path(); g.strokeStyle = '#16130f'; g.lineWidth = 1.1; path();
      Q.sort((a, b) => b[2] - a[2]); g.font = `600 ${fs}px ${FONT}`;
      for (const [d, [a, b], l] of Q) { const t = String(d[6]), tw = g.measureText(t).width; if (l < tw * .62) continue; let an = Math.atan2(b[1] - a[1], b[0] - a[0]); if (an > Math.PI / 2 + .01) an -= Math.PI; if (an < -Math.PI / 2 + .01) an += Math.PI; const nx = Math.sin(an), ny = -Math.cos(an), C = Math.abs(Math.cos(an)), S = Math.abs(Math.sin(an)), bw = (tw * C + fs * S) / 2, bh = (tw * S + fs * C) / 2;
        for (const f of [.5, .3, .7]) { const x = a[0] + (b[0] - a[0]) * f + nx * fs * .72, y = a[1] + (b[1] - a[1]) * f + ny * fs * .72, q = [x - bw, y - bh, x + bw, y + bh]; if (!free(q)) continue; used.push(q); g.save(); g.translate(x, y); g.rotate(an); g.fillStyle = '#ffffffd8'; g.fillRect(-tw / 2 - 2, -fs * .52, tw + 4, fs * 1.04); g.fillStyle = '#16130f'; g.fillText(t, 0, 1); g.restore(); break; } }
    }
    for (const [m, s, ok, t] of pills.reverse()) {
      g.fillStyle = m[6]; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(s[0], s[1], m === sel ? 8 : 4, 0, 7); g.fill(); g.stroke(); if (!ok) continue; const [b, ox, oy] = ok; if (ox || oy) { g.beginPath(); g.moveTo(...s); g.lineTo(s[0] + ox * .6, s[1] + oy * .6); g.strokeStyle = m[6]; g.stroke(); g.strokeStyle = '#fff'; }
      g.beginPath(); g.roundRect(b[0], b[1], b[2] - b[0], b[3] - b[1], 5); g.fill(); g.lineWidth = m === sel ? 3 : 1.2; g.stroke(); g.fillStyle = '#fff'; g.font = `600 ${fs}px ${FONT}`; g.fillText(t, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2 + 1);
    }
    if (!walk) { g.font = `500 ${fs}px ${FONT}`; for (const k in X.rooms) { const q = X.rooms[k], s = scr(view(q.lab[0], q.lab[1], 0)), tw = g.measureText(q.n).width / 2 + 3, b = [s[0] - tw, s[1] - 9, s[0] + tw, s[1] + 9]; if (!free(b)) continue; used.push(b); g.fillStyle = '#ffffffb8'; g.fillRect(b[0], b[1], tw * 2, 18); g.fillStyle = '#5b5348'; g.fillText(q.n, s[0], s[1] + 1); } }
  }
  function hit(x, y) { if (!L) return false; for (const [b, m] of hits) if (x > b[0] - 3 && x < b[2] + 3 && y > b[1] - 3 && y < b[3] + 3) { sel = m; info(); X.dirty(); return true; } if (sel) { sel = null; info(); X.dirty(); } return false; }
  $('lspec').onclick = () => { const s = $('spec'); s.hidden = !s.hidden; if (!s.hidden) { X.sheets(); keep = X.room() > 0 ? X.room() : keep; all = X.mode() !== 'walk'; spec(); } X.dirty(); };
  $('ldim').onclick = () => { dimsOn = !dimsOn; $('ldim').setAttribute('aria-pressed', dimsOn); X.dirty(); }; $('lx').onclick = close; $('sx').onclick = () => { $('spec').hidden = true; X.dirty(); }; $('sAll').onclick = () => { all = true; spec(); }; $('sOne').onclick = () => { all = false; spec(); };
  return { load, open, close, draw, hit, get on() { return L; }, get list() { return D; }, get hits() { return hits; } };
}
