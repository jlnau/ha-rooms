// Builds the 3D furniture and light fittings for one room item. Plan coordinates: x west-to-east, y north-to-south, z up.
// In the 3D scene x = plan x, y = up (plan z), z = plan y.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { num, ext, shadeHex, clamp } from "./util.js";
import { loadModel, modelNow, fitModel } from "./models.js";

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, ...o });
const shadow = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
export const V = (x, y, z) => new THREE.Vector3(x, z, y);

// A (rounded) box from plan ranges.
export function pbox(xr, yr, zr, mat, r = 0.025) {
  const [x0, x1] = ext(xr), [y0, y1] = ext(yr), [z0, z1] = ext(zr);
  const sx = Math.max(0.004, x1 - x0), sy = Math.max(0.004, y1 - y0), sz = Math.max(0.004, z1 - z0);
  const rr = Math.min(r, sx / 2.01, sy / 2.01, sz / 2.01);
  const g = rr > 0.002 ? new RoundedBoxGeometry(sx, sz, sy, 3, rr) : new THREE.BoxGeometry(sx, sz, sy);
  const m = shadow(new THREE.Mesh(g, mat));
  m.position.set((x0 + x1) / 2, (z0 + z1) / 2, (y0 + y1) / 2);
  return m;
}
const cyl = (r0, r1, h, mat, seg = 20) => shadow(new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, seg), mat));
const sph = (r, mat) => shadow(new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), mat));
const hit = (w, h, d, pos) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial()); m.visible = false; m.position.copy(pos); m.userData.hitProxy = true; return m; };

// A flat plane on a wall, facing into the room. t runs along the wall, z is height, off is the distance out from the wall.
export function wallPlane(room, side, t0, t1, z0, z1, off, mat) {
  const { W, D } = room;
  const g = new THREE.PlaneGeometry(Math.abs(t1 - t0), Math.abs(z1 - z0));
  const m = new THREE.Mesh(g, mat);
  const tm = (t0 + t1) / 2, zm = (z0 + z1) / 2;
  off += plBase(room, side);
  const f = { n: [tm, zm, off, 0], s: [tm, zm, D - off, Math.PI], w: [off, zm, tm, Math.PI / 2], e: [W - off, zm, tm, -Math.PI / 2] }[side];
  if (side === "n" || side === "s") m.position.set(f[0], f[1], f[2]); else m.position.set(f[0], f[1], f[2]);
  m.rotation.y = f[3];
  return m;
}
// A wall light or TV can be fitted to any wall, not just the room's outer ones: `pl` is the coordinate of that wall's surface (across it), set while an item is built.
const PL = { v: null };
const plBase = (room, side) => (PL.v == null ? 0 : { n: PL.v, s: room.D - PL.v, w: PL.v, e: room.W - PL.v }[side] || 0);
export const wallPoint = (room, side, t, z, off = 0) => (off += plBase(room, side), { n: V(t, off, z), s: V(t, room.D - off, z), w: V(off, t, z), e: V(room.W - off, t, z) }[side]);
export const inward = (side) => ({ n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] }[side]);
const nearestSide = (room, x, y) => { const d = { n: y, s: room.D - y, w: x, e: room.W - x }; return Object.keys(d).sort((a, b) => d[a] - d[b])[0]; };

// ---- the emissive look shared by lamps ----
function glowMat(base = "#E8E2D0") { return new THREE.MeshStandardMaterial({ color: base, roughness: 0.4, emissive: 0x000000, emissiveIntensity: 1 }); }
function setGlow(m, S, on, k = 1) { m.emissive.copy(on ? S.col : new THREE.Color(0)); m.emissiveIntensity = on ? (0.25 + 1.6 * S.bright) * k : 0; }

// ---- builders. Each returns { obj, lights?, update?(S, env), hit? } ----
export function buildItem(it, B) {
  const fn = BUILD[it.type];
  if (!fn) return null;
  PL.v = it.pl != null && it.side ? Number(it.pl) : null;
  let r = null;
  try { r = fn(it, B) || null; } finally { PL.v = null; }
  if (!r) return null;
  const outer = new THREE.Group();
  outer.add(r.obj);
  // Items with a footprint can be turned about its middle (plan rotation, degrees clockwise on the plan).
  const rot = num(it.rot, 0);
  if (rot && it.x && it.y) {
    const [x0, x1] = ext(it.x), [y0, y1] = ext(it.y), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    outer.position.set(cx, 0, cy); r.obj.position.set(-cx, 0, -cy); outer.rotation.y = (-rot * Math.PI) / 180;
  }
  r.root = outer;
  return r;
}

const BUILD = {
  // A piece from the furniture library (Kenney Furniture Kit, Household Goods): fitted into the footprint (x, y), standing `z0` off the floor, `h` tall,
  // its front turned to `facing`, with its named colours replaced by it.colors. A faint box shows while the model file loads.
  model(it, B) {
    const g = new THREE.Group(), [x0, x1] = ext(it.x), [y0, y1] = ext(it.y), z0 = num(it.z0, 0), w = Math.max(0.02, x1 - x0), d = Math.max(0.02, y1 - y0), h = Math.max(0.02, num(it.h, 0.8));
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const ghost = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: "#B4B2A9", transparent: true, opacity: 0.3, roughness: 1 }));
    ghost.position.set(cx, z0 + h / 2, cy);
    if (!it.model) { g.add(ghost); return { obj: g }; }
    const place = (obj) => {
      if (!obj) { g.add(ghost); return; }
      g.remove(ghost);
      const ang = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 }[it.facing || "s"] || 0, inner = new THREE.Group();
      inner.add(obj); inner.rotation.y = ang; inner.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(inner), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
      const fit = new THREE.Group(); fit.add(inner);
      const sx = w / Math.max(1e-4, size.x), sy = h / Math.max(1e-4, size.y), sz = d / Math.max(1e-4, size.z);
      fit.scale.set(sx, sy, sz); fit.position.set(cx - sx * c.x, z0 - sy * box.min.y, cy - sz * c.z);
      const cols = it.colors || {};
      obj.traverse((m) => {
        if (!m.isMesh) return;
        m.castShadow = true; m.receiveShadow = true;
        m.material = m.material.clone();
        const hex = cols[m.material.name] || (!Object.keys(cols).length && /^#[0-9a-f]{6}$/i.test(it.color || "") ? it.color : null);
        if (hex && /^#[0-9a-f]{6}$/i.test(hex)) m.material.color.set(hex);
        m.material.roughness = Math.max(0.55, m.material.roughness || 0); m.material.metalness = Math.min(0.15, m.material.metalness || 0);
      });
      g.add(fit);
      fit.traverse((o) => { Object.assign(o.userData, { ix: g.userData.ix, entity: g.userData.entity, es: g.userData.es, name: g.userData.name }); });
      if (B && B.request) B.request();
    };
    const cached = modelNow(it.model + ".glb");
    if (cached) place(cached); else loadModel(it.model + ".glb").then(place);
    return { obj: g };
  },
  box(it) {
    const mat = std(it.color || "#B4B2A9", { roughness: 0.7 });
    return { obj: pbox(it.x, it.y, it.z, mat, 0.02) };
  },
  rug(it) {
    const c = it.color || "#A8A39A", g = new THREE.Group();
    g.add(pbox(it.x, it.y, [0, 0.014], std(c, { roughness: 1 }), 0.006));
    const [x0, x1] = ext(it.x), [y0, y1] = ext(it.y), i = Math.min(0.12, (x1 - x0) / 5, (y1 - y0) / 5);
    g.add(pbox([x0 + i, x1 - i], [y0 + i, y1 - i], [0.012, 0.017], std(shadeHex(c, 0.9), { roughness: 1 }), 0.004));
    g.traverse((m) => { if (m.isMesh) m.castShadow = false; });
    return { obj: g };
  },
  // A glass display cabinet (the IKEA Detolf kind): dark top and base, clear glass on every side, glass shelves, and little coloured bricks on the shelves and on top.
  display(it) {
    const [x0, x1] = ext(it.x), [y0, y1] = ext(it.y), h = Math.max(0.4, num(it.h, 1.63)), g = new THREE.Group(), frame = std(it.color || "#1d1b19", { roughness: 0.5 });
    const shelves = Math.max(0, Math.min(8, Math.round(num(it.shelves, 4)))), glassM = new THREE.MeshStandardMaterial({ color: "#cfe3ea", roughness: 0.05, metalness: 0, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false });
    g.add(pbox([x0, x1], [y0, y1], [0.06, 0.1], frame, 0.004), pbox([x0, x1], [y0, y1], [h - 0.03, h], frame, 0.004));
    [[x0 + 0.02, y0 + 0.02], [x1 - 0.02, y0 + 0.02], [x0 + 0.02, y1 - 0.02], [x1 - 0.02, y1 - 0.02]].forEach(([px, py]) => g.add(pbox([px - 0.015, px + 0.015], [py - 0.015, py + 0.015], [0, 0.06], frame, 0.002)));
    const pane = (xr, yr, zr) => { const m = pbox(xr, yr, zr, glassM, 0); m.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.renderOrder = 3; } }); return m; };
    if (it.posts) { const pw = 0.018; [[x0, y0], [x1 - pw, y0], [x0, y1 - pw], [x1 - pw, y1 - pw]].forEach(([px, py]) => g.add(pbox([px, px + pw], [py, py + pw], [0.1, h - 0.03], frame, 0.002))); const my = (y0 + y1) / 2; g.add(pbox([x1 - 0.018, x1], [my - 0.012, my + 0.012], [0.1, h - 0.03], frame, 0.002)); }
    g.add(pane([x0, x1], [y0, y0 + 0.004], [0.1, h - 0.03]), pane([x0, x1], [y1 - 0.004, y1], [0.1, h - 0.03]), pane([x0, x0 + 0.004], [y0, y1], [0.1, h - 0.03]), pane([x1 - 0.004, x1], [y0, y1], [0.1, h - 0.03]));
    const pal = Array.isArray(it.fill) && it.fill.length ? it.fill : ["#c0392b", "#2e86c1", "#f4d03f", "#27ae60", "#f5f5f0", "#e67e22", "#8e44ad", "#7f8c8d"];
    let seed = Math.floor((x0 * 977 + y0 * 619 + h * 31) * 1000) % 2147483647 || 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const lo = 0.1, hi = h - 0.03, step = (hi - lo) / (shelves + 1), W = x1 - x0 - 0.06, D = y1 - y0 - 0.06;
    const fillShelf = (zb, free) => {
      let x = x0 + 0.03;
      while (x < x1 - 0.06) {
        const bw = 0.04 + rnd() * 0.09, bh = Math.min(free, 0.04 + rnd() * Math.min(0.2, free)), bd = Math.min(D, 0.05 + rnd() * 0.12), c = pal[Math.floor(rnd() * pal.length)];
        if (x + bw > x1 - 0.03) break;
        const dy = y0 + 0.03 + rnd() * Math.max(0, D - bd);
        g.add(pbox([x, x + bw], [dy, dy + bd], [zb, zb + bh], std(c, { roughness: 0.5 }), 0.003));
        x += bw + 0.01 + rnd() * 0.04;
      }
    };
    for (let k = 0; k <= shelves; k++) {
      const zb = k === 0 ? 0.1 : lo + step * k + 0.006;
      if (k > 0) g.add(pbox([x0 + 0.01, x1 - 0.01], [y0 + 0.01, y1 - 0.01], [lo + step * k - 0.004, lo + step * k + 0.004], new THREE.MeshStandardMaterial({ color: "#bcd3da", roughness: 0.1, transparent: true, opacity: 0.35, depthWrite: false }), 0));
      if (W > 0.1) fillShelf(zb, step - 0.03);
    }
    if (W > 0.1 && it.top !== false) fillShelf(h, 0.18);
    g.position.y = num(it.z0, 0);
    return { obj: g };
  },
  // A double bass standing on the floor: lower and upper bouts, waist, neck with fingerboard and scroll, bridge, tailpiece and endpin.
  // at [x, y], h overall height (1.8), facing the way the front looks (e, s, w, n), lean degrees back toward its back, color the varnish.
  bass(it) {
    const [x, y] = it.at, h = Math.max(0.6, num(it.h, 1.8)), k = h / 1.8, g = new THREE.Group(); g.position.set(x, num(it.at[2], 0), y);
    g.rotation.y = { e: 0, s: -Math.PI / 2, w: Math.PI, n: Math.PI / 2 }[it.facing || "e"] || 0;
    const inner = new THREE.Group(); inner.rotation.z = (num(it.lean, 8) * Math.PI) / 180; inner.scale.setScalar(k); g.add(inner);
    const wood = std(it.color || "#8a4a1c", { roughness: 0.32, metalness: 0.05 }), dark = std("#17140f", { roughness: 0.5 }), neckM = std(shadeHex(it.color || "#8a4a1c", 0.8), { roughness: 0.4 });
    const ell = (cx, cy, rx, ry, rz, m) => { const e = shadow(new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), m)); e.scale.set(rx, ry, rz); e.position.set(cx, cy, 0); inner.add(e); };
    ell(0, 0.48, 0.115, 0.34, 0.27, wood); ell(0, 0.78, 0.105, 0.2, 0.17, wood); ell(0, 0.97, 0.1, 0.2, 0.21, wood);
    const bx = (x0, x1, y0, y1, z0, z1, m) => { const b = shadow(new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), m)); b.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); inner.add(b); };
    bx(-0.02, 0.03, 1.1, 1.72, -0.028, 0.028, neckM); bx(0.03, 0.055, 0.62, 1.68, -0.032, 0.032, dark); bx(-0.03, 0.04, 1.66, 1.78, -0.04, 0.04, neckM);
    const sc = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), neckM)); sc.position.set(0.0, 1.8, 0); inner.add(sc);
    bx(0.105, 0.135, 0.5, 0.56, -0.075, 0.075, std("#c9a56a", { roughness: 0.6 })); bx(0.112, 0.125, 0.2, 0.46, -0.035, 0.035, dark);
    const pin = cyl(0.008, 0.008, 0.22, dark, 8); pin.position.set(0, 0.11, 0); inner.add(pin);
    g.add(hit(0.5, h, 0.6, new THREE.Vector3(0, h / 2, 0)));
    return { obj: g };
  },
  couch(it) {
    const col = it.color || "#888780", zs = num(it.seat, 0.42), back = it.back || "n", g = new THREE.Group();
    const [x0, x1] = ext(it.x), [y0, y1] = ext(it.y), bt = 0.22, at = 0.15;
    const body = std(col, { roughness: 0.95 }), bk = std(shadeHex(col, 0.92), { roughness: 0.95 });
    g.add(pbox([x0 + 0.02, x1 - 0.02], [y0 + 0.02, y1 - 0.02], [0.06, zs - 0.12], body, 0.03));
    const alongX = back === "n" || back === "s";
    const ax0 = alongX ? x0 + at : y0 + at, ax1 = alongX ? x1 - at : y1 - at;
    const sx0 = back === "w" ? x0 + bt : x0, sx1 = back === "e" ? x1 - bt : x1, sy0 = back === "n" ? y0 + bt : y0, sy1 = back === "s" ? y1 - bt : y1;
    const n = Math.max(1, Math.round((ax1 - ax0) / 0.62)), len = (ax1 - ax0) / n;
    for (let i = 0; i < n; i++) {
      const a0 = ax0 + i * len + 0.008, a1 = ax0 + (i + 1) * len - 0.008;
      if (alongX) { g.add(pbox([a0, a1], [sy0, sy1], [zs - 0.14, zs], body, 0.05)); } else { g.add(pbox([sx0, sx1], [a0, a1], [zs - 0.14, zs], body, 0.05)); }
      const bkz = [zs, 0.82];
      if (back === "n") g.add(pbox([a0, a1], [y0, y0 + bt], bkz, bk, 0.07));
      if (back === "s") g.add(pbox([a0, a1], [y1 - bt, y1], bkz, bk, 0.07));
      if (back === "w") g.add(pbox([x0, x0 + bt], [a0, a1], bkz, bk, 0.07));
      if (back === "e") g.add(pbox([x1 - bt, x1], [a0, a1], bkz, bk, 0.07));
    }
    if (alongX) { g.add(pbox([x0, x0 + at], [y0, y1], [0.06, 0.62], body, 0.06)); g.add(pbox([x1 - at, x1], [y0, y1], [0.06, 0.62], body, 0.06)); }
    else { g.add(pbox([x0, x1], [y0, y0 + at], [0.06, 0.62], body, 0.06)); g.add(pbox([x0, x1], [y1 - at, y1], [0.06, 0.62], body, 0.06)); }
    return { obj: g };
  },
  lcouch(it) {
    const col = it.color || "#888780", zs = num(it.seat, 0.42), cn = it.corner || "nw", d0 = num(it.arm, 0.9), g = new THREE.Group();
    const [x0, x1] = ext(it.x), [y0, y1] = ext(it.y), Wd = x1 - x0, Hd = y1 - y0, d = Math.min(d0, Wd - 0.2, Hd - 0.2), bt = 0.22, at = 0.15;
    const wx = cn[1] === "w", wy = cn[0] === "n";
    const X = (a, b) => (wx ? [x0 + a, x0 + b] : [x1 - b, x1 - a]), Y = (a, b) => (wy ? [y0 + a, y0 + b] : [y1 - b, y1 - a]);
    const body = std(col, { roughness: 0.95 }), bk = std(shadeHex(col, 0.92), { roughness: 0.95 });
    g.add(pbox(X(0.02, Wd - 0.02), Y(0.02, d - 0.02), [0.06, zs - 0.12], body, 0.03));
    g.add(pbox(X(0.02, d - 0.02), Y(d, Hd - 0.02), [0.06, zs - 0.12], body, 0.03));
    const nA = Math.max(1, Math.round((Wd - bt - at) / 0.62)), lA = (Wd - bt - at) / nA;
    for (let i = 0; i < nA; i++) g.add(pbox(X(bt + i * lA + 0.008, bt + (i + 1) * lA - 0.008), Y(bt, d), [zs - 0.14, zs], body, 0.05));
    g.add(pbox(X(0, bt), Y(bt, d), [zs - 0.14, zs], body, 0.05));
    const nB = Math.max(1, Math.round((Hd - d - at) / 0.62)), lB = (Hd - d - at) / nB;
    for (let i = 0; i < nB; i++) g.add(pbox(X(bt, d), Y(d + i * lB + 0.008, d + (i + 1) * lB - 0.008), [zs - 0.14, zs], body, 0.05));
    g.add(pbox(X(0, Wd), Y(0, bt), [zs, 0.85], bk, 0.07)); g.add(pbox(X(0, bt), Y(bt, Hd), [zs, 0.85], bk, 0.07));
    g.add(pbox(X(Wd - at, Wd), Y(bt, d), [0.06, 0.62], body, 0.06)); g.add(pbox(X(bt, d), Y(Hd - at, Hd), [0.06, 0.62], body, 0.06));
    return { obj: g };
  },
  // A table. With glass:true it is a glass top on a chunky timber base (crossed beams under the top, four legs), colour = timber.
  table(it) {
    const col = it.color || "#BA7517", h = num(it.h, 0.75), g = new THREE.Group();
    const [x0, x1] = ext(it.x), [y0, y1] = ext(it.y);
    if (it.glass) {
      const wood = std(it.base || "#a47a4a", { roughness: 0.6 }), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, W = x1 - x0, D = y1 - y0, t = num(it.glass_t, 0.012);
      const gm = new THREE.MeshPhysicalMaterial({ color: it.color || "#cfe6e0", roughness: 0.04, metalness: 0, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
      const top = pbox([x0, x1], [y0, y1], [h - t, h], gm, 0.006); top.castShadow = false; top.renderOrder = 2; g.add(top);
      // the base: four stout beams in two crossing pairs. Each runs from under the glass at one corner, through a hub about knee-high, to a foot on the floor at the opposite corner.
      const aa = Math.min(W, D) * 0.28, hz = h - t;
      [[1, 1], [1, -1]].forEach(([sx, sy]) => [1, -1].forEach((sgn) => {
        const p0 = new THREE.Vector3(cx + sgn * sx * aa, hz, cy + sgn * sy * aa), p1 = new THREE.Vector3(cx - sgn * sx * aa, 0.02, cy - sgn * sy * aa);
        const dir = p1.clone().sub(p0), len = dir.length() + 0.04;
        const b = shadow(new THREE.Mesh(new RoundedBoxGeometry(len, 0.085, 0.07, 2, 0.01), wood));
        b.position.copy(p0.clone().add(p1).multiplyScalar(0.5)); b.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir.normalize()); g.add(b);
      }));
      return { obj: g };
    }
    const i = 0.08, l = 0.07, leg = std(shadeHex(col, 0.7), { roughness: 0.7 });
    [[x0 + i, y0 + i], [x1 - i - l, y0 + i], [x0 + i, y1 - i - l], [x1 - i - l, y1 - i - l]].forEach(([a, b]) => g.add(pbox([a, a + l], [b, b + l], [0, h - 0.05], leg, 0.01)));
    g.add(pbox([x0, x1], [y0, y1], [h - 0.05, h], std(col, { roughness: 0.55 }), 0.012));
    return { obj: g };
  },
  // A dining chair: black leather seat and tall two-tier back on tapered timber legs. at = [x, y] of the seat centre, facing = the way the sitter looks (n/e/s/w), yaw = extra degrees.
  // A vanity with one or more basins, taps and a mirror. x and y give its footprint, "back" the wall it stands against.
  vanity(it) {
    const [x0, x1] = ext(it.x), [y0, y1] = ext(it.y), dx = x1 - x0, dy = y1 - y0, back = it.back || "w";
    const alongX = back === "n" || back === "s", L = alongX ? dx : dy, P = alongX ? dy : dx, n = Math.max(1, Math.min(4, Math.round(num(it.basins, 2))));
    const g = new THREE.Group(); g.position.set((x0 + x1) / 2, 0, (y0 + y1) / 2);
    g.rotation.y = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 }[back] || 0;
    const body = std(it.color || "#F1EFE8", { roughness: 0.55 }), top = std(it.top || "#C9C5BB", { roughness: 0.3 }), dark = std("#3A3A38", { roughness: 0.8 });
    const china = std("#FAFAF8", { roughness: 0.18 }), water = std("#C4CCD0", { roughness: 0.2 }), chrome = std("#C8CCD0", { roughness: 0.15, metalness: 0.9 });
    const h = num(it.h, 0.85), tt = 0.035, hb = h - tt;
    g.add(pbox([-L / 2 + 0.03, L / 2 - 0.03], [-P / 2, P / 2 - 0.07], [0, 0.09], dark, 0.004));
    g.add(pbox([-L / 2, L / 2], [-P / 2, P / 2], [0.09, hb], body, 0.012));
    g.add(pbox([-L / 2 - 0.005, L / 2 + 0.005], [-P / 2, P / 2 + 0.025], [hb, h], top, 0.01));
    const w = L / n;
    for (let i = 0; i < n; i++) {
      const c = -L / 2 + (i + 0.5) * w;
      // two drawers under each basin, with bar handles
      [[0.12, 0.38], [0.42, hb - 0.04]].forEach(([a, b], k) => {
        g.add(pbox([c - w / 2 + 0.02, c + w / 2 - 0.02], [P / 2 - 0.004, P / 2 + 0.012], [a, b], body, 0.006));
        g.add(pbox([c - 0.09, c + 0.09], [P / 2 + 0.012, P / 2 + 0.03], [b - 0.05 - (k ? 0 : 0.02), b - 0.035 - (k ? 0 : 0.02)], chrome, 0.004));
      });
      // oval basin sunk into the top, with a plug and a tap behind it
      const rx = Math.min(0.2, w / 2 - 0.06), rim = cyl(rx, rx, 0.018, china, 32); rim.scale.z = (P * 0.62) / (2 * rx) * 1; rim.position.set(c, h + 0.007, 0.02); g.add(rim);
      const bowl = cyl(rx * 0.86, rx * 0.86, 0.004, water, 32); bowl.scale.z = rim.scale.z; bowl.position.set(c, h + 0.0175, 0.02); bowl.castShadow = false; g.add(bowl);
      const plug = cyl(0.02, 0.02, 0.005, chrome, 12); plug.position.set(c, h + 0.02, 0.02); g.add(plug);
      const tap = cyl(0.012, 0.014, 0.1, chrome, 12); tap.position.set(c, h + 0.05, -P / 2 + 0.07); g.add(tap);
      const spout = cyl(0.008, 0.008, 0.1, chrome, 10); spout.rotation.x = Math.PI / 2; spout.position.set(c, h + 0.095, -P / 2 + 0.12); g.add(spout);
      const knob = cyl(0.014, 0.014, 0.02, chrome, 10); knob.position.set(c, h + 0.11, -P / 2 + 0.07); g.add(knob);
    }
    if (it.mirror !== false) {
      const mir = pbox([-L / 2 + 0.06, L / 2 - 0.06], [-P / 2, -P / 2 + 0.018], [h + 0.25, h + 1.2], std("#BFD0D8", { roughness: 0.12, metalness: 0.5 }), 0.004); g.add(mir);
      g.add(pbox([-L / 2 + 0.05, L / 2 - 0.05], [-P / 2, -P / 2 + 0.012], [h + 0.24, h + 1.21], chrome, 0.003));
    }
    return { obj: g };
  },
  // A toilet: cistern against the wall, bowl in front of it, lid down. "at" is the middle of its back; "facing" is the way it faces.
  toilet(it) {
    const [x, y] = it.at, g = new THREE.Group(); g.position.set(x, 0, y);
    g.rotation.y = ({ s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 }[it.facing || "s"] || 0) - (num(it.yaw, 0) * Math.PI) / 180;
    const china = std(it.color || "#FAFAF8", { roughness: 0.16 }), seat = std("#F3F3F0", { roughness: 0.3 }), chrome = std("#C8CCD0", { roughness: 0.15, metalness: 0.9 });
    const oval = (r0, r1, hh, mat, y0, zc, sz) => { const m = cyl(r0, r1, hh, mat, 32); m.scale.z = sz; m.position.set(0, y0 + hh / 2, zc); g.add(m); return m; };
    oval(0.1, 0.12, 0.2, china, 0, 0.3, 1.5);          // pedestal under the bowl
    oval(0.2, 0.12, 0.2, china, 0.2, 0.3, 1.5);        // the bowl, flaring up
    oval(0.205, 0.205, 0.03, seat, 0.405, 0.3, 1.5);   // seat and lid
    g.add(pbox([-0.19, 0.19], [0, 0.17], [0.4, 0.82], china, 0.025)); // cistern
    g.add(pbox([-0.2, 0.2], [0.0, 0.18], [0.82, 0.845], seat, 0.01));  // cistern lid
    const btn = cyl(0.03, 0.03, 0.012, chrome, 16); btn.position.set(0, 0.853, 0.09); g.add(btn);
    const hinge = pbox([-0.12, 0.12], [0.17, 0.2], [0.405, 0.43], chrome, 0.004); g.add(hinge);
    return { obj: g };
  },
  chair(it) {
    const [x, y] = it.at, g = new THREE.Group(); g.position.set(x, 0, y);
    g.rotation.y = ({ s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 }[it.facing || "s"] || 0) - (num(it.yaw, 0) * Math.PI) / 180;
    const k = num(it.scale, 1); g.scale.setScalar(k);
    const lea = std(it.color || "#23262b", { roughness: 0.34, metalness: 0.02 }), wood = std(it.leg || "#b8864f", { roughness: 0.7 });
    const sw = 0.46, sd = 0.46, sz = 0.47;
    // legs (tapered, square); back legs rake slightly
    [[-0.19, 0.19, 0], [0.19, 0.19, 0], [-0.19, -0.19, 0.07], [0.19, -0.19, 0.07]].forEach(([lx, lz, rake]) => {
      const m = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.019, 0.38, 4), wood)); m.rotation.y = Math.PI / 4;
      m.position.set(lx, 0.19, lz - rake * 0.3); m.rotation.x = -rake * 0.8; g.add(m);
    });
    // seat: padded block, wrapped in leather down to the top of the legs
    g.add(pbox([-sw / 2, sw / 2], [-sd / 2, sd / 2], [0.37, sz], lea, 0.035));
    g.add(pbox([-sw / 2 + 0.01, sw / 2 - 0.01], [-sd / 2 + 0.01, sd / 2 - 0.01], [sz - 0.012, sz + 0.012], lea, 0.03));
    // back: lower panel plus a separate head panel, leaning back
    const back = new THREE.Group(); back.position.set(0, sz, -sd / 2 + 0.04); back.rotation.x = -0.15;
    const lo = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.43, 0.4, 0.065, 3, 0.025), lea)); lo.position.set(0, 0.2, 0); back.add(lo);
    const hd = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.2, 0.085, 3, 0.03), lea)); hd.position.set(0, 0.5, 0.004); back.add(hd);
    const gap = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.012, 0.07), std("#0b0c0d", { roughness: 0.8 }))); gap.position.set(0, 0.405, 0); back.add(gap);
    g.add(back);
    return { obj: g };
  },
  ldesk(it) {
    const col = it.color || "#BA7517", h = num(it.h, 0.75), cn = it.corner || "nw", d0 = num(it.arm, 0.7), g = new THREE.Group();
    const [x0, x1] = ext(it.x), [y0, y1] = ext(it.y), Wd = x1 - x0, Hd = y1 - y0, d = Math.min(d0, Wd - 0.2, Hd - 0.2), wx = cn[1] === "w", wy = cn[0] === "n", i = 0.06, l = 0.07;
    const X = (a, b) => (wx ? [x0 + a, x0 + b] : [x1 - b, x1 - a]), Y = (a, b) => (wy ? [y0 + a, y0 + b] : [y1 - b, y1 - a]);
    const leg = std(shadeHex(col, 0.7), { roughness: 0.7 }), top = std(col, { roughness: 0.55 });
    [[0, 0], [Wd, 0], [Wd, d], [d, d], [d, Hd], [0, Hd]].forEach(([cu, cv]) => { const lu = cu === 0 ? i : cu - i - l, lv = cv === 0 ? i : cv - i - l; g.add(pbox(X(lu, lu + l), Y(lv, lv + l), [0, h - 0.05], leg, 0.01)); });
    g.add(pbox(X(0, Wd), Y(0, d), [h - 0.05, h], top, 0.004)); g.add(pbox(X(0, d), Y(d, Hd), [h - 0.05, h], top, 0.004));
    return { obj: g };
  },
  bed(it) {
    const col = it.color || "#888780", head = it.head || "n", g = new THREE.Group();
    const [x0, x1] = ext(it.x), [y0, y1] = ext(it.y), hb = 0.08, pw = 0.38;
    const frame = std(shadeHex(col, 0.85), { roughness: 0.7 }), lin = std("#F1EFE8", { roughness: 1 }), duv = std(shadeHex(col, 1.12), { roughness: 1 }), pil = std("#FFFFFF", { roughness: 1 });
    g.add(pbox([x0, x1], [y0, y1], [0.05, 0.35], std(col, { roughness: 0.7 }), 0.02));
    g.add(pbox([x0 + 0.03, x1 - 0.03], [y0 + 0.03, y1 - 0.03], [0.35, 0.52], lin, 0.06));
    const alongY = head === "n" || head === "s", sgn = head === "n" || head === "w" ? 1 : -1;
    const L = alongY ? y1 - y0 : x1 - x0, A0 = alongY ? y0 : x0, W0 = alongY ? x0 : y0, Wd = alongY ? x1 - x0 : y1 - y0;
    const place = (a0, a1, w0, w1, zr, mat, r) => (alongY ? pbox([W0 + w0, W0 + w1], sgn > 0 ? [A0 + a0, A0 + a1] : [A0 + L - a1, A0 + L - a0], zr, mat, r) : pbox(sgn > 0 ? [A0 + a0, A0 + a1] : [A0 + L - a1, A0 + L - a0], [W0 + w0, W0 + w1], zr, mat, r));
    g.add(place(0, hb, 0, Wd, [0.05, 1.0], std(shadeHex(col, 0.8), { roughness: 0.7 }), 0.03));
    g.add(place(0.5, L - 0.02, 0.02, Wd - 0.02, [0.5, 0.6], duv, 0.07));
    const np = Wd > 1.2 ? 2 : 1, pwid = (Wd - 0.2) / np;
    for (let i = 0; i < np; i++) g.add(place(hb + 0.04, hb + 0.04 + pw, 0.1 + i * pwid + 0.02, 0.1 + (i + 1) * pwid - 0.02, [0.52, 0.66], pil, 0.07));
    return { obj: g };
  },
  tv(it, B) {
    const g = new THREE.Group(), room = B.room, t0 = Math.min(it.from, it.to), t1 = Math.max(it.from, it.to);
    const frame = wallPlane(room, it.side, t0, t1, it.z[0], it.z[1], 0.045, std("#1d1d1f", { roughness: 0.4 }));
    const slab = new THREE.Mesh(new THREE.BoxGeometry(t1 - t0, it.z[1] - it.z[0], 0.04), std("#17181a", { roughness: 0.5 }));
    slab.castShadow = true;
    const ip = inward(it.side), mid = wallPoint(room, it.side, (t0 + t1) / 2, (it.z[0] + it.z[1]) / 2, 0.025);
    slab.position.copy(mid); slab.rotation.y = frame.rotation.y; frame.visible = false;
    const pad = 0.025;
    const scrMat = new THREE.MeshStandardMaterial({ color: "#050608", roughness: 0.18, metalness: 0.1, emissive: 0x000000 });
    const scr = wallPlane(room, it.side, t0 + pad, t1 - pad, it.z[0] + pad, it.z[1] - pad, 0.047, scrMat);
    g.add(slab, scr);
    const light = new THREE.RectAreaLight(0x9db8ff, 0, Math.abs(t1 - t0), Math.abs(it.z[1] - it.z[0]));
    light.position.copy(wallPoint(room, it.side, (t0 + t1) / 2, (it.z[0] + it.z[1]) / 2, 0.06));
    light.lookAt(light.position.clone().add(new THREE.Vector3(ip[0], 0, ip[1])));
    g.add(light);
    let curPic = null;
    return {
      obj: g, lights: [], areaLights: [light],
      update(S, env) {
        const m = S.media;
        if (!m) { scrMat.map = null; scrMat.emissive.set(0x000000); scrMat.needsUpdate = true; curPic = null; light.intensity = 0; return; }
        if (m.pic !== curPic) {
          curPic = m.pic;
          if (m.pic) { env.loadTexture(m.pic).then((t) => { if (curPic === m.pic) { scrMat.map = t; scrMat.emissiveMap = t; scrMat.needsUpdate = true; } }); } else { scrMat.map = null; scrMat.emissiveMap = null; scrMat.color.set("#26334d"); scrMat.needsUpdate = true; }
        }
        const k = m.state === "paused" ? 0.35 : 1;
        scrMat.color.set(m.pic ? "#000000" : "#26334d"); scrMat.emissive.set(m.pic ? 0xffffff : 0x26334d); scrMat.emissiveIntensity = 0.9 * k;
        light.intensity = (m.state === "playing" ? 2.2 : 0.4) * 1;
      },
    };
  },
  monitor(it) {
    const [aw, ah] = { "16:9": [16, 9], "21:9": [21, 9], "32:9": [32, 9], "16:10": [16, 10], "4:3": [4, 3] }[it.aspect] || [16, 9];
    const k = (num(it.size, 27) * 0.0254) / Math.hypot(aw, ah), portrait = it.orient === "portrait";
    const w = portrait ? ah * k : aw * k, h = portrait ? aw * k : ah * k, col = it.color || "#23272e";
    const [x, y] = it.at, z = num(it.at[2], 0), zb = portrait ? 0.13 : 0.07, yaw = (num(it.yaw, 0) * Math.PI) / 180, tilt = (num(it.tilt, 0) * Math.PI) / 180;
    const g = new THREE.Group(); g.position.set(x, z, y); g.rotation.y = -yaw;
    const panel = new THREE.Group();
    panel.add(shadow(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.025), std(col, { roughness: 0.4 }))));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.02, h - 0.02), new THREE.MeshStandardMaterial({ color: "#10161f", roughness: 0.15, emissive: 0x0b1424, emissiveIntensity: 0.6 }));
    scr.position.z = 0.0135; panel.add(scr);
    panel.position.set(0, zb + h / 2, 0); panel.rotation.x = tilt; g.add(panel);
    const bw = Math.min(0.34, Math.max(0.2, w * 0.32));
    const foot = pbox([-bw / 2, bw / 2], [-0.09, 0.1], [0, 0.012], std(shadeHex(col, 1.25), { roughness: 0.4 }), 0.004), neck = pbox([-0.03, 0.03], [-0.075, -0.03], [0, zb + h * 0.3], std(shadeHex(col, 1.45), { roughness: 0.4 }), 0.004);
    g.add(foot, neck);
    return { obj: g };
  },
  fridge(it) {
    const col = it.color || "#E8E6DE", h = num(it.h, 0.85), fr = it.front || "s", g = new THREE.Group();
    const [x0, x1] = ext(it.x), [y0, y1] = ext(it.y);
    g.add(pbox(it.x, it.y, [0, h], std(col, { roughness: 0.35, metalness: 0.1 }), 0.02));
    const e = 0.006, ay = fr === "n" || fr === "s", plane = fr === "s" ? y1 + e : fr === "n" ? y0 - e : fr === "e" ? x1 + e : x0 - e;
    const a0 = (ay ? x0 : y0) + 0.03, a1 = (ay ? x1 : y1) - 0.03, line = std("#6b6b66"), grip = std("#9a9a94", { metalness: 0.6, roughness: 0.3 }), fz = h - 0.24;
    const strip = (b0, b1, z0, z1, mat) => (ay ? pbox([b0, b1], [plane - 0.004, plane + 0.004], [z0, z1], mat, 0) : pbox([plane - 0.004, plane + 0.004], [b0, b1], [z0, z1], mat, 0));
    g.add(strip(a0, a1, fz - 0.01, fz + 0.01, line));
    const gx = ay ? (fr === "s" ? a1 - 0.06 : a0 + 0.06) : (fr === "e" ? a1 - 0.06 : a0 + 0.06);
    g.add(strip(gx - 0.012, gx + 0.012, 0.3, 0.62, grip), strip(gx - 0.012, gx + 0.012, fz + 0.04, fz + 0.16, grip));
    return { obj: g };
  },
  car(it) {
    const col = it.color || "#378ADD", g = new THREE.Group();
    const [x0, x1] = ext(it.x), [y0, y1] = ext(it.y), front = it.front || (y1 - y0 >= x1 - x0 ? "s" : "e");
    const alongY = front === "n" || front === "s", len = alongY ? y1 - y0 : x1 - x0, wid = alongY ? x1 - x0 : y1 - y0, sc = Math.min(1.4, len / 4.6);
    const car = new THREE.Group(); // built along +x (nose at +x), then turned to the chosen direction
    const zb = 0.25, top = [[0, 0.55], [0.02, 0.8], [0.24, 0.84], [0.36, 1.28], [0.62, 1.3], [0.76, 0.88], [0.97, 0.8], [1, 0.52]];
    const sh = new THREE.Shape(); sh.moveTo(0, zb * sc); sh.lineTo(len, zb * sc); top.slice().reverse().forEach(([u, z]) => sh.lineTo((1 - u) * len, z * sc)); // nose at 0 here
    const geo = new THREE.ExtrudeGeometry(sh, { depth: wid * 0.92, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 });
    const body = shadow(new THREE.Mesh(geo, std(col, { roughness: 0.25, metalness: 0.5 })));
    body.position.set(-len / 2, 0, -wid * 0.46); car.add(body);
    const glassM = std("#27323f", { roughness: 0.08, metalness: 0.2 });
    [-1, 1].forEach((sd) => {
      const w = new THREE.Shape(); [[0.26, 0.87], [0.37, 1.24], [0.61, 1.26], [0.74, 0.9]].forEach(([u, z], i) => (i ? w.lineTo((1 - u) * len, z * sc) : w.moveTo((1 - u) * len, z * sc)));
      const wm = new THREE.Mesh(new THREE.ShapeGeometry(w), glassM); wm.position.set(-len / 2, 0, sd * (wid * 0.46 + 0.034)); if (sd < 0) wm.rotation.y = Math.PI; if (sd < 0) wm.position.x = len / 2; car.add(wm);
    });
    const tyre = std("#1c1c1f", { roughness: 0.9 }), rim = std("#9a9a9a", { metalness: 0.7, roughness: 0.3 });
    [0.19, 0.8].forEach((u) => [-1, 1].forEach((sd) => { const wh = cyl(0.33 * sc, 0.33 * sc, 0.22, tyre, 20); wh.rotation.x = Math.PI / 2; wh.position.set(len / 2 - u * len, 0.33 * sc, sd * wid * 0.4); const r2 = cyl(0.17 * sc, 0.17 * sc, 0.225, rim, 16); r2.rotation.x = Math.PI / 2; r2.position.copy(wh.position); car.add(wh, r2); }));
    [-0.3, 0.3].forEach((v) => { const hl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1 * sc, 0.28 * sc), new THREE.MeshStandardMaterial({ color: "#FFF1B8", emissive: "#FFF1B8", emissiveIntensity: 0.4 })); hl.position.set(-len / 2 - 0.02, 0.45 * sc, v * wid); car.add(hl); const tl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1 * sc, 0.28 * sc), new THREE.MeshStandardMaterial({ color: "#D83A3A", emissive: "#D83A3A", emissiveIntensity: 0.3 })); tl.position.set(len / 2 + 0.02, 0.45 * sc, v * wid); car.add(tl); });
    // the car above has its nose at -x; turn it so the nose points the way `front` says
    car.rotation.y = { e: Math.PI, w: 0, s: -Math.PI / 2, n: Math.PI / 2 }[front] ?? 0;
    car.position.set((x0 + x1) / 2, 0, (y0 + y1) / 2); g.add(car);
    return { obj: g };
  },
  fountain(it) {
    const [x, y] = it.at, z = num(it.at[2], 0), g = new THREE.Group(); g.position.set(x, z, y);
    const bowl = cyl(0.09, 0.12, 0.07, std("#7C8A90", { roughness: 0.4 })); bowl.position.y = 0.035;
    const waterM = new THREE.MeshStandardMaterial({ color: "#5B6F7A", roughness: 0.05, metalness: 0.1, emissive: 0x000000 });
    const water = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.01, 24), waterM)); water.position.y = 0.068;
    const leaf = std("#639922"), l1 = shadow(new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.18, 8), leaf)), l2 = l1.clone(); l1.position.set(-0.03, 0.15, 0); l1.rotation.z = 0.3; l2.position.set(0.03, 0.15, 0.01); l2.rotation.z = -0.3;
    g.add(bowl, water, l1, l2, hit(0.28, 0.3, 0.28, new THREE.Vector3(0, 0.12, 0)));
    const pl = new THREE.PointLight(0x4fb7f5, 0, 1.6, 2); pl.position.set(0, 0.15, 0); g.add(pl);
    // Running water: a jet from the top of the bowl, droplets arcing out and falling back, and ripples spreading across the surface.
    const run = new THREE.Group(); run.visible = false; g.add(run);
    const dropM = new THREE.MeshStandardMaterial({ color: "#d8f1ff", transparent: true, opacity: 0.9, emissive: 0x5fc3ff, emissiveIntensity: 1, roughness: 0.1 });
    const jetM = new THREE.MeshStandardMaterial({ color: "#cdeeff", transparent: true, opacity: 0.55, emissive: 0x5fc3ff, emissiveIntensity: 0.9, roughness: 0.1, depthWrite: false });
    const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.012, 0.15, 10, 1, true), jetM); jet.position.y = 0.145; run.add(jet);
    const NDROP = 40, drops = [];
    for (let i = 0; i < NDROP; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.0085 + (i % 3) * 0.0015, 7, 5), dropM); run.add(d); drops.push(d); }
    const ringMs = [], rings = [];
    for (let k = 0; k < 3; k++) { const m = new THREE.MeshBasicMaterial({ color: "#e6f6ff", transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }); const r = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.028, 40), m); r.rotation.x = -Math.PI / 2; r.position.y = 0.0755; run.add(r); ringMs.push(m); rings.push(r); }
    const out = { obj: g, lights: [pl], active: false };
    out.tick = (t) => {
      for (let i = 0; i < NDROP; i++) {
        const ph = (t * 0.85 + i / NDROP) % 1, a = i * 2.39996, reach = 0.035 + (i % 5) * 0.012, hgt = 0.07 + (i % 4) * 0.02;
        drops[i].position.set(Math.cos(a) * reach * ph * 1.6, 0.215 + hgt * 4 * ph * (1 - ph) - 0.14 * ph * ph, Math.sin(a) * reach * ph * 1.6);
      }
      jet.scale.y = 0.85 + 0.15 * Math.sin(t * 9); jetM.opacity = 0.45 + 0.15 * Math.sin(t * 7 + 1);
      for (let k = 0; k < 3; k++) { const ph = (t * 0.6 + k / 3) % 1; rings[k].scale.setScalar(0.8 + ph * 3.6); ringMs[k].opacity = 0.55 * (1 - ph) * (1 - ph); }
      waterM.emissiveIntensity = 0.9 + 0.35 * Math.sin(t * 5);
    };
    out.update = (S) => { const on = S.on; out.active = !!on; run.visible = !!on; waterM.color.set(on ? "#4FB7F5" : "#5B6F7A"); waterM.emissive.set(on ? 0x2a8fd0 : 0x000000); waterM.emissiveIntensity = on ? 0.9 : 0; pl.intensity = on ? 0.35 : 0; if (on) out.tick(performance.now() / 1000); };
    return out;
  },
  plant(it, B) {
    const [x, y] = it.at, z = num(it.at[2], 0), g = new THREE.Group(); g.position.set(x, z, y);
    const PATH = "kenney-furniture-kit/pottedPlant.glb";
    // The plain stand-in (pot and leaf balls) is only used if the model file can't be loaded; it is never shown while waiting.
    const standIn = () => {
      const pot = cyl(0.1, 0.13, 0.2, std("#854F0B", { roughness: 0.9 })); pot.position.y = 0.1; g.add(pot);
      const lm = std("#639922", { roughness: 0.9 }), lm2 = std("#7DB92F", { roughness: 0.9 });
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2, c = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.16 + (i % 3) * 0.03, 12, 10), i % 2 ? lm : lm2)); c.scale.set(0.8, 1.5, 0.8); c.position.set(Math.cos(a) * 0.1, 0.55 + (i % 3) * 0.12, Math.sin(a) * 0.1); g.add(c); }
    };
    const use = (m) => { if (!m) { standIn(); } else { fitModel(m, { height: num(it.size, 1) * 0.95 }); g.add(m); } if (B && B.request) B.request(); };
    const now = modelNow(PATH);
    if (now) use(now); else loadModel(PATH).then(use);
    return { obj: g };
  },

};

// ---------- lights ----------
const lightHit = (g, pos, r = 0.18) => g.add(hit(r * 2, r * 2.6, r * 2, pos));
BUILD.floor_lamp = (it) => {
  const [x, y] = it.at, h = num(it.h, 1.55), g = new THREE.Group(); g.position.set(x, 0, y);
  const dark = std("#444441", { roughness: 0.5, metalness: 0.4 });
  const base = cyl(0.13, 0.13, 0.025, dark); base.position.y = 0.0125; const pole = cyl(0.012, 0.012, h - 0.2, dark, 10); pole.position.y = (h - 0.2) / 2 + 0.02;
  const gm = glowMat("#EDE6D2"), bulb = sph(0.1, gm); bulb.position.y = h - 0.1; bulb.castShadow = false;
  g.add(base, pole, bulb); lightHit(g, new THREE.Vector3(0, h * 0.7, 0), 0.22);
  const pl = new THREE.PointLight(0xffe0b0, 0, 9, 1.6); pl.position.set(0, h - 0.05, 0); g.add(pl);
  return { obj: g, lights: [pl], base: 7, update: (S) => { setGlow(gm, S, S.on); } };
};
BUILD.table_lamp = (it) => {
  const [x, y] = it.at, z = num(it.at[2], 0.75), g = new THREE.Group(); g.position.set(x, z, y);
  const dark = std("#444441", { roughness: 0.5, metalness: 0.4 });
  const base = cyl(0.08, 0.08, 0.025, dark); base.position.y = 0.0125; const stem = cyl(0.012, 0.012, 0.24, dark, 8); stem.position.y = 0.14;
  const gm = new THREE.MeshStandardMaterial({ color: "#EDE6D2", roughness: 0.8, side: THREE.DoubleSide, emissive: 0x000000 });
  const shade = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.2, 20, 1, true), gm)); shade.position.y = 0.3; shade.castShadow = false;
  g.add(base, stem, shade); lightHit(g, new THREE.Vector3(0, 0.22, 0), 0.16);
  const pl = new THREE.PointLight(0xffe0b0, 0, 5.5, 1.8); pl.position.set(0, 0.3, 0); g.add(pl);
  return { obj: g, lights: [pl], base: 2.6, update: (S) => setGlow(gm, S, S.on, 0.9) };
};
// Which way a light is aimed (it.aim): down, up, or along a compass side. Returns false when no aim is set.
const AIMS = { down: [0, -1, 0], up: [0, 1, 0], n: [0, 0, -1], s: [0, 0, 1], w: [-1, 0, 0], e: [1, 0, 0] };
const aimSpot = (sp, aim) => { const d = AIMS[aim]; if (!d) return false; sp.target.position.copy(sp.position).add(new THREE.Vector3(d[0], d[1], d[2]).multiplyScalar(1.5)); sp.target.updateMatrixWorld(); return true; };
BUILD.ceiling = (it, B) => {
  const [x, y] = it.at, g = new THREE.Group(), H = B.H;
  const gm = glowMat("#EDE6D2"), disc = cyl(0.22, 0.22, 0.04, gm, 28); disc.position.set(x, H - 0.03, y); disc.castShadow = false; g.add(disc);
  g.add(hit(0.5, 0.2, 0.5, new THREE.Vector3(x, H - 0.1, y)));
  const spot = new THREE.SpotLight(0xffe0b0, 0, 12, Math.PI / 2.2, 0.8, 1.2); spot.position.set(x, H - 0.1, y); spot.target.position.set(x, 0, y); g.add(spot, spot.target); aimSpot(spot, it.aim);
  const pl = new THREE.PointLight(0xffe0b0, 0, 12, 1.6); pl.position.set(x, H - 0.3, y); g.add(pl);
  return { obj: g, lights: [spot, pl], base: [9, 3], lit: it.lit, spots: [spot], update: (S) => setGlow(gm, S, S.on) };
};
BUILD.downlights = (it, B) => {
  const g = new THREE.Group(), H = B.H, z = it.h != null && it.h !== "" && isFinite(Number(it.h)) ? clamp(Number(it.h), 0, H) : H - 0.02, sz = clamp(num(it.size, 1), 0.4, 5), spots = [], ms = [];
  (it.points || []).forEach((p) => {
    const gm = glowMat("#EDE6D2"), can = cyl(0.045 * sz, 0.05 * sz, 0.05 * sz, dkGrey(), 16); can.position.set(p[0], z - 0.025, p[1]); const lens = cyl(0.04 * sz, 0.04 * sz, 0.006, gm, 16); lens.position.set(p[0], z - 0.052 * sz, p[1]); lens.castShadow = false;
    g.add(can, lens, hit(0.2 * sz, 0.2 * sz, 0.2 * sz, new THREE.Vector3(p[0], z - 0.05, p[1])));
    const sp = new THREE.SpotLight(0xffe0b0, 0, 9, Math.PI / 3.2, 0.7, 1.5); sp.position.set(p[0], z - 0.06, p[1]); sp.target.position.set(p[0], 0, p[1]); g.add(sp, sp.target); aimSpot(sp, it.aim); spots.push(sp); ms.push(gm);
  });
  return { obj: g, lights: spots, spots, base: 5, lit: it.lit, update: (S) => ms.forEach((m) => setGlow(m, S, S.on)) };
};
const dkGrey = () => std("#8d8c86", { roughness: 0.4, metalness: 0.5 });
BUILD.pendant = (it, B) => {
  const g = new THREE.Group(), H = B.H, drop = num(it.drop, 1.6), ms = [], spots = [], pls = [];
  (it.points || []).forEach((p) => {
    const cord = cyl(0.004, 0.004, H - drop, std("#5F5E5A"), 6); cord.position.set(p[0], (H + drop) / 2, p[1]);
    const gm = new THREE.MeshStandardMaterial({ color: "#5F5E5A", roughness: 0.4, metalness: 0.3, emissive: 0x000000, side: THREE.DoubleSide });
    const dome = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.15, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), gm)); dome.position.set(p[0], drop, p[1]); dome.castShadow = false;
    const bm = glowMat("#FFF6D8"), bulb = sph(0.045, bm); bulb.position.set(p[0], drop - 0.02, p[1]); bulb.castShadow = false;
    g.add(cord, dome, bulb, hit(0.34, 0.3, 0.34, new THREE.Vector3(p[0], drop, p[1])));
    const sp = new THREE.SpotLight(0xffe0b0, 0, 9, Math.PI / 2.6, 0.9, 1.5); sp.position.set(p[0], drop - 0.05, p[1]); sp.target.position.set(p[0], 0, p[1]); g.add(sp, sp.target); aimSpot(sp, it.aim); spots.push(sp);
    const pl = new THREE.PointLight(0xffe0b0, 0, 6, 1.8); pl.position.set(p[0], drop - 0.1, p[1]); g.add(pl); pls.push(pl); ms.push(bm, gm);
  });
  return { obj: g, lights: spots.concat(pls), base: [5, 0.8], pend: [spots.length, pls.length], update: (S) => { ms.forEach((m) => setGlow(m, S, S.on, 0.8)); } };
};
BUILD.spot = (it) => {
  const [x, y, z] = [it.at[0], it.at[1], num(it.at[2], 2.2)], g = new THREE.Group();
  const gm = glowMat("#EDE6D2"), can = cyl(0.04, 0.05, 0.08, std("#444441", { roughness: 0.4, metalness: 0.5 }), 12); can.position.set(x, z, y);
  const lens = cyl(0.035, 0.035, 0.006, gm, 12); lens.position.set(x, z - 0.045, y); lens.castShadow = false;
  g.add(can, lens, hit(0.2, 0.2, 0.2, new THREE.Vector3(x, z, y)));
  const sp = new THREE.SpotLight(0xffe0b0, 0, 8, Math.PI / 5, 0.6, 1.5); sp.position.set(x, z - 0.05, y); sp.target.position.set(x, 0, y); g.add(sp, sp.target); aimSpot(sp, it.aim);
  return { obj: g, lights: [sp], spots: [sp], base: 8, update: (S) => setGlow(gm, S, S.on) };
};
// Tetris light: a black frame with brick side walls and a board of translucent blocks, each lit by its own LED (the real one plays its own colours).
BUILD.tetris = (it) => {
  const [x, y] = it.at, z = num(it.at[2], 0), g = new THREE.Group(); g.position.set(x, z, y);
  const sc = num(it.scale, 1), cell = 0.0125 * sc, COLS = 10, ROWS = 20, bw = cell * COLS, bh = cell * ROWS, wall = 0.016 * sc, deep = 0.026 * sc;
  const yaw = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 }[it.facing || "s"] || 0; g.rotation.y = yaw + (num(it.yaw, 0) * Math.PI) / 180;
  const frame = std("#232326", { roughness: 0.7 });
  const back = shadow(new THREE.Mesh(new THREE.BoxGeometry(bw + wall * 2, bh + 0.006, 0.012 * sc), frame)); back.position.set(0, (bh + 0.006) / 2, 0); g.add(back);
  [-1, 1].forEach((sd) => {
    const w = shadow(new THREE.Mesh(new THREE.BoxGeometry(wall, bh + 0.006, deep), frame)); w.position.set(sd * (bw / 2 + wall / 2), (bh + 0.006) / 2, (deep - 0.012 * sc) / 2); g.add(w);
    for (let r = 0; r < ROWS; r++) { const gr = new THREE.Mesh(new THREE.BoxGeometry(wall * 0.84, 0.0008, 0.0008), std("#0e0e10")); gr.position.set(sd * (bw / 2 + wall / 2), 0.003 + r * cell + cell * 0.5, deep - 0.012 * sc + 0.0004); g.add(gr); }
  });
  const PAT = [".G...P....", ".GG..PP...", "..G..P....", "....RR....", ".....RRBYY", "BBBB.P.BYY", ".RYYPP.BNN", "RRYYPPOBN.", "RNNRRPOONR", "ONRPPPYYRR", "ONRPPPYYR.", "OOOO.PBBBB", "BYYR.PNGNO", "BYYRRPNGGO", "BNNRRRNGGO", "NNORRRPPPN", "NNOOGRRPPN", "YYOGGRRRNN", "YYORGRRNNN", "BBBBRRR.NN"];
  const COL = { G: "#35a84a", P: "#b13cc0", R: "#e0443e", B: "#2e9be0", Y: "#f2d030", O: "#f08a24", N: "#2b2fa8" };
  const cells = {}; PAT.forEach((row, r) => row.padEnd(COLS, ".").slice(0, COLS).split("").forEach((c, i) => { if (COL[c]) (cells[c] = cells[c] || []).push([i, ROWS - 1 - r]); }));
  const mats = [], dm = new THREE.Matrix4(), bg = new THREE.BoxGeometry(cell * 0.94, cell * 0.94, cell * 0.5), dg = new THREE.SphereGeometry(cell * 0.22, 8, 6);
  Object.keys(cells).forEach((c) => {
    const bm = new THREE.MeshStandardMaterial({ color: COL[c], roughness: 0.35, transparent: false, emissive: 0x000000 }), dmat = new THREE.MeshStandardMaterial({ color: COL[c], roughness: 0.4, emissive: 0x000000 });
    mats.push([bm, dmat, c]);
    const bi = new THREE.InstancedMesh(bg, bm, cells[c].length), di = new THREE.InstancedMesh(dg, dmat, cells[c].length);
    cells[c].forEach((p, k) => { dm.makeTranslation(-bw / 2 + cell * (p[0] + 0.5), 0.003 + cell * (p[1] + 0.5), 0.006 * sc + cell * 0.25); bi.setMatrixAt(k, dm); dm.makeTranslation(-bw / 2 + cell * (p[0] + 0.5), 0.003 + cell * (p[1] + 0.5), 0.006 * sc + cell * 0.52); di.setMatrixAt(k, dm); });
    bi.castShadow = true; bi.receiveShadow = true; bi.raycast = () => {}; di.raycast = () => {}; g.add(bi, di);
  });
  g.add(hit(bw + wall * 2, bh, 0.05, new THREE.Vector3(0, bh / 2, 0.01)));
  const pl = new THREE.PointLight(0xffffff, 0, 2.2, 2); pl.position.set(0, bh * 0.45, 0.12 * sc); g.add(pl);
  return { obj: g, lights: [pl], base: 0.5, update: (S) => { mats.forEach(([bm, dmat, c]) => { bm.emissive.set(S.on ? COL[c] : "#000000"); bm.emissiveIntensity = S.on ? 0.55 + S.bright * 0.5 : 0; dmat.emissive.set(S.on ? "#ffffff" : "#000000"); dmat.emissiveIntensity = S.on ? 2 : 0; }); } };
};
// Lego bonsai tree light: wooden stand, black pot with pebbles, brown trunk and pink blossoms; lit it glows purple with a warm strip under the stand.
BUILD.tree = (it) => {
  const [x, y] = it.at, z = num(it.at[2], 0), g = new THREE.Group(); g.position.set(x, z, y);
  const sc = num(it.scale, 1); g.scale.setScalar(sc);
  const yaw = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 }[it.facing || "s"] || 0; g.rotation.y = yaw + (num(it.yaw, 0) * Math.PI) / 180;
  const wood = std("#5b3a22", { roughness: 0.7 }), dwood = std("#2c1c10"), pot = std("#1a1a1c", { roughness: 0.5 }), trunk = std("#5a3a25", { roughness: 0.6 });
  const add = (m, px, py, pz) => { m.position.set(px, py, pz); g.add(m); return m; };
  const box = (w, h, d, mat) => shadow(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat));
  [[-0.11, -0.075], [0.11, -0.075], [-0.11, 0.075], [0.11, 0.075]].forEach((p) => add(box(0.03, 0.014, 0.03, wood), p[0], 0.007, p[1]));
  add(box(0.26, 0.012, 0.02, wood), 0, 0.02, -0.07); add(box(0.26, 0.012, 0.02, wood), 0, 0.02, 0.07);
  for (let i = 0; i < 9; i++) add(box(0.022, 0.008, 0.19, i % 2 ? wood : std("#684428")), -0.1 + i * 0.025, 0.03, 0);
  const strip = glowMat("#d8c070"); add(box(0.23, 0.006, 0.004, strip), 0, 0.016, 0.097);
  add(box(0.19, 0.045, 0.13, pot), 0, 0.0575, 0);
  add(box(0.17, 0.004, 0.11, std("#6f7a40")), 0, 0.082, 0);
  const pcols = ["#8faa3d", "#e8d4b0", "#a4b85a", "#c9b98a"], pm = pcols.map((c) => glowMat(c)); let sd = 7; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) add(cyl(0.007, 0.007, 0.005, pm[i % 4], 8), -0.08 + rnd() * 0.16, 0.087, -0.05 + rnd() * 0.1);
  const tube = (pts, r) => shadow(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]))), 20, r, 8, false), trunk));
  g.add(tube([[-0.03, 0.085, 0], [-0.035, 0.11, 0], [-0.015, 0.14, 0], [0.015, 0.165, 0], [0.05, 0.172, 0], [0.085, 0.155, 0]], 0.012));
  g.add(tube([[-0.015, 0.14, 0], [-0.04, 0.17, 0], [-0.07, 0.19, 0]], 0.006));
  const white = std("#f2f0ea", { roughness: 0.45 }), bm = glowMat("#e6a8e3"), fm = glowMat("#d44cc5");
  [[-0.115, 0.205, 0.0], [-0.08, 0.207, 0.01], [-0.045, 0.2, -0.015], [-0.005, 0.2, 0.012], [0.035, 0.195, -0.01], [0.07, 0.195, 0.015], [0.1, 0.175, 0.0], [0.09, 0.15, -0.02], [0.115, 0.14, 0.02]].forEach((p, i) => {
    add(cyl(0.02, 0.02, 0.003, white, 10), p[0], p[1], p[2]);
    for (let k = 0; k < 3; k++) { const b = sph(0.0105, bm); b.scale.y = 1.2; add(b, p[0] + (k - 1) * 0.014, p[1] + 0.012, p[2] + ((k + i) % 2 ? 0.008 : -0.008)); }
    if (i % 2 === 0) add(cyl(0.006, 0.006, 0.003, fm, 8), p[0] + 0.008, p[1] + 0.003, p[2] + 0.02);
  });
  g.add(hit(0.3, 0.26, 0.22, new THREE.Vector3(0, 0.12, 0)));
  const pl = new THREE.PointLight(0xb070ff, 0, 2.4, 2); pl.position.set(0, 0.22, 0.1); g.add(pl);
  return { obj: g, lights: [pl], base: 0.7, update: (S) => {
    bm.emissive.set(S.on ? "#9a3cf0" : "#000000"); bm.emissiveIntensity = S.on ? 0.6 + S.bright : 0; fm.emissive.set(S.on ? "#c040e0" : "#000000"); fm.emissiveIntensity = S.on ? 1.5 : 0;
    strip.emissive.set(S.on ? "#ffc040" : "#000000"); strip.emissiveIntensity = S.on ? 3 : 0; pm.forEach((m) => { m.emissive.set(S.on ? "#ffb040" : "#000000"); m.emissiveIntensity = S.on ? 0.5 : 0; });
  } };
};
BUILD.projector = (it) => {
  const [x, y] = it.at, g = new THREE.Group(); g.position.set(x, 0, y);
  const gm = new THREE.MeshStandardMaterial({ color: "#5F5E5A", roughness: 0.5, emissive: 0x000000 }), dome = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.09, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), gm)); dome.scale.set(1, 0.8, 1);
  const eye = sph(0.02, glowMat("#CECBF6")); eye.position.y = 0.075; g.add(dome, eye, hit(0.3, 0.25, 0.3, new THREE.Vector3(0, 0.08, 0)));
  const pl = new THREE.PointLight(0x7f77dd, 0, 3, 2); pl.position.set(0, 0.3, 0); g.add(pl);
  return { obj: g, lights: [pl], base: 0.9, update: (S) => { gm.color.set(S.on ? "#7F77DD" : "#5F5E5A"); gm.emissive.set(S.on ? "#7F77DD" : "#000000"); gm.emissiveIntensity = S.on ? 0.8 : 0; eye.material.emissive.copy(S.on ? new THREE.Color("#CECBF6") : new THREE.Color(0)); eye.material.emissiveIntensity = S.on ? 2 : 0; } };
};

// A light on a wall: a glowing bar (glow) or a grid of tiles (panel) with a rectangular light washing the wall.
function wallLight(it, B, kind) {
  const room = B.room, t0 = Math.min(it.from, it.to), t1 = Math.max(it.from, it.to), z0 = Math.min(...it.z), z1 = Math.max(...it.z), g = new THREE.Group();
  const mats = [];
  if (kind === "glow") {
    const vert = z1 - z0 > t1 - t0, m = glowMat("#888780");
    const bar = vert ? wallPlane(room, it.side, (t0 + t1) / 2 - 0.015, (t0 + t1) / 2 + 0.015, z0 + 0.1, z1 - 0.1, 0.02, m) : wallPlane(room, it.side, t0 + 0.1, t1 - 0.1, (z0 + z1) / 2 - 0.015, (z0 + z1) / 2 + 0.015, 0.02, m);
    g.add(bar); mats.push(m);
    const hp = wallPlane(room, it.side, t0, t1, z0, z1, 0.03, new THREE.MeshBasicMaterial()); hp.visible = false; hp.userData.hitProxy = true; g.add(hp);
  } else {
    const cols = Math.max(1, Math.round((t1 - t0) / Math.max(0.16, (z1 - z0) / 2))), rows = Math.max(1, Math.round((z1 - z0) / Math.max(0.16, (t1 - t0) / 3))), gap = 0.014;
    const cw = (t1 - t0) / cols, ch = (z1 - z0) / rows;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const m = new THREE.MeshStandardMaterial({ color: "#E7E5DC", roughness: 0.5, emissive: 0x000000 }); mats.push(m); g.add(wallPlane(room, it.side, t0 + i * cw + gap, t0 + (i + 1) * cw - gap, z0 + j * ch + gap, z0 + (j + 1) * ch - gap, 0.022, m)); }
    const hp = wallPlane(room, it.side, t0, t1, z0, z1, 0.03, new THREE.MeshBasicMaterial()); hp.visible = false; hp.userData.hitProxy = true; g.add(hp);
  }
  // Which way the light shines from where it sits on the wall: out from the wall (default), down only, up only, or all round.
  const ip = inward(it.side), mode = it.dir || (it.lit ? "spot" : "out"), pos = wallPoint(room, it.side, (t0 + t1) / 2, (z0 + z1) / 2, 0.08);
  const inN = new THREE.Vector3(ip[0], 0, ip[1]), lights = [], spots = [], areas = [];
  if (mode === "out") {
    const area = new THREE.RectAreaLight(0xffffff, 0, Math.max(0.2, (t1 - t0) * (kind === "glow" ? 1.4 : 1)), Math.max(0.2, (z1 - z0) * (kind === "glow" ? 1.4 : 1)));
    area.position.copy(wallPoint(room, it.side, (t0 + t1) / 2, (z0 + z1) / 2, 0.06)); area.lookAt(area.position.clone().add(inN)); g.add(area); areas.push(area);
  } else if (mode === "all") {
    const pl = new THREE.PointLight(0xffe0b0, 0, 8, 1.6); pl.position.copy(pos).addScaledVector(inN, 0.1); g.add(pl); lights.push(pl);
  } else {
    const down = mode !== "up", sp = new THREE.SpotLight(0xffe0b0, 0, 9, mode === "spot" ? Math.PI / 4 : Math.PI / 2.3, 0.9, 1.4);
    sp.position.copy(pos).addScaledVector(inN, 0.04);
    sp.target.position.copy(pos).addScaledVector(inN, 0.25).add(new THREE.Vector3(0, down ? -1 : 1, 0));
    g.add(sp, sp.target); lights.push(sp); spots.push(sp);
  }
  const aw = Math.max(0.2, (t1 - t0) * (kind === "glow" ? 1.4 : 1)) * Math.max(0.2, (z1 - z0) * (kind === "glow" ? 1.4 : 1)); // a small light still lights its wall
  const pw = (kind === "glow" ? 1.0 : 1.6) * Math.min(8, Math.max(1, 0.35 / aw));
  const spotBase = mode === "all" ? 5 : 9;
  return { obj: g, areaLights: areas, lights, spots, base: spotBase, baseArea: pw, update: (S) => { mats.forEach((m, i) => { const c = S.pal ? new THREE.Color(...S.pal[i % S.pal.length].map((v) => v / 255)) : S.col; if (S.on) { m.emissive.copy(c); m.emissiveIntensity = 0.4 + 1.3 * S.bright; m.color.copy(kind === "panel" ? c.clone().lerp(new THREE.Color("#ffffff"), 0.5) : m.color); } else { m.emissive.set(0x000000); m.emissiveIntensity = 0; if (kind === "panel") m.color.set("#E7E5DC"); } }); } };
}
BUILD.glow = (it, B) => wallLight(it, B, "glow");
BUILD.panel = (it, B) => wallLight(it, B, "panel");

// Nanoleaf Canvas: square tiles laid out as in the room (`tiles`: [column, row] in tile steps, halves allowed), each tile showing four quarters. `size` is a tile's edge in metres,
// `from` the wall position of the left edge (t), `top` the height of the top edge, `flip` makes columns run towards smaller t.
BUILD.nanoleaf = (it, B) => {
  const room = B.room, sz = num(it.size, 0.15), tiles = Array.isArray(it.tiles) && it.tiles.length ? it.tiles : [[0, 0]], flip = it.flip !== false && it.flip !== 0, T0 = num(it.from2 != null ? it.from2 : it.tstart, num(Math.max(it.from, it.to), 1)), zTop = num(it.top, Math.max(...(it.z || [2]))), g = new THREE.Group(), mats = [], gap = 0.006;
  const minc = Math.min(...tiles.map((t) => t[0]));
  tiles.forEach(([c, r]) => {
    const m = new THREE.MeshStandardMaterial({ color: "#E7E5DC", roughness: 0.5, emissive: 0x000000 }); mats.push(m);
    const xl = (c - minc) * sz, ta = flip ? T0 - xl : T0 + xl, tb = flip ? ta - sz : ta + sz, za = zTop - r * sz, zb = za - sz, h = sz / 2;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const q0 = flip ? ta - (i + 1) * h : ta + i * h, q1 = flip ? ta - i * h : ta + (i + 1) * h, w0 = za - (j + 1) * h, w1 = za - j * h;
      g.add(wallPlane(room, it.side, Math.min(q0, q1) + gap / 2, Math.max(q0, q1) - gap / 2, w0 + gap / 2, w1 - gap / 2, 0.02, m));
    }
    void tb; void zb;
  });
  const t0 = Math.min(it.from, it.to), t1 = Math.max(it.from, it.to), z0 = Math.min(...it.z), z1 = Math.max(...it.z);
  const hp = wallPlane(room, it.side, t0, t1, z0, z1, 0.03, new THREE.MeshBasicMaterial()); hp.visible = false; hp.userData.hitProxy = true; g.add(hp);
  const ip = inward(it.side), inN = new THREE.Vector3(ip[0], 0, ip[1]), areas = [];
  const area = new THREE.RectAreaLight(0xffffff, 0, Math.max(0.3, (t1 - t0) * 0.7), Math.max(0.3, (z1 - z0) * 0.7));
  area.position.copy(wallPoint(room, it.side, (t0 + t1) / 2, (z0 + z1) / 2, 0.06)); area.lookAt(area.position.clone().add(inN)); g.add(area); areas.push(area);
  return { obj: g, areaLights: areas, lights: [], spots: [], base: 9, baseArea: 1.6, update: (S) => { mats.forEach((m, i) => { const c = S.pal ? new THREE.Color(...S.pal[i % S.pal.length].map((v) => v / 255)) : S.col; if (S.on) { m.emissive.copy(c); m.emissiveIntensity = 0.4 + 1.3 * S.bright; m.color.copy(c.clone().lerp(new THREE.Color("#ffffff"), 0.5)); } else { m.emissive.set(0x000000); m.emissiveIntensity = 0; m.color.set("#E7E5DC"); } }); } };
};

// LED strip between two 3D points. Mounted on a wall, on the floor, or hidden under furniture (only its glow shows).
BUILD.strip = (it, B) => {
  const mount = it.mount, room = B.room;
  let a = it.from.slice(), b = it.to.slice();
  if (mount === "floor" || mount === "under") { a = [a[0], a[1], 0.03]; b = [b[0], b[1], 0.03]; }
  const A = V(a[0], a[1], num(a[2], 1)), Bp = V(b[0], b[1], num(b[2], 1)), len = Math.max(0.05, A.distanceTo(Bp)), mid = A.clone().add(Bp).multiplyScalar(0.5), g = new THREE.Group();
  const gm = new THREE.MeshStandardMaterial({ color: "#5F5E5A", roughness: 0.5, emissive: 0x000000, vertexColors: false });
  const segs = Math.max(1, Math.min(40, Math.round(len / 0.12))), mats = [];
  const dir = Bp.clone().sub(A).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
  for (let i = 0; i < segs; i++) { const m = gm.clone(); mats.push(m); const piece = new THREE.Mesh(new THREE.BoxGeometry(len / segs, 0.016, 0.016), m); piece.position.copy(A.clone().lerp(Bp, (i + 0.5) / segs)); piece.quaternion.copy(q); if (mount !== "under") piece.castShadow = false; g.add(piece); }
  g.add(hit(len, 0.1, 0.1, mid)); g.children[g.children.length - 1].quaternion.copy(q);
  // which way the glow points
  let n;
  if (AIMS[it.aim]) n = new THREE.Vector3(...AIMS[it.aim]);
  else if (mount === "floor") n = new THREE.Vector3(0, 1, 0);
  else if (mount === "under") n = new THREE.Vector3(0, -1, 0);
  else { const s = nearestSide(room, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2), ip = inward(s); n = new THREE.Vector3(ip[0], 0, ip[1]); }
  const areas = [], nOld = Math.max(1, Math.min(3, Math.round(len / 1.2))), nA = 1; // one long light, so the strip glows as a single continuous line
  for (let i = 0; i < nA; i++) {
    const w = len / nA, al = new THREE.RectAreaLight(0xffffff, 0, w, 0.18), c = A.clone().lerp(Bp, (i + 0.5) / nA).add(n.clone().multiplyScalar(0.04));
    al.position.copy(c); al.lookAt(c.clone().add(n));
    // The light's width runs along the strip and its face points along n.
    const zA = n.clone().negate(); let xA = dir.clone().sub(zA.clone().multiplyScalar(dir.dot(zA))); if (xA.lengthSq() < 1e-4) xA.set(1, 0, 0); xA.normalize();
    al.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xA, zA.clone().cross(xA), zA));
    g.add(al); areas.push(al);
  }
  return { obj: g, areaLights: areas, baseArea: 2.2, update: (S) => { mats.forEach((m, i) => { const c = S.pal ? new THREE.Color(...S.pal[Math.floor((i / segs) * S.pal.length) % S.pal.length].map((v) => v / 255)) : S.col; if (S.on) { m.emissive.copy(c); m.emissiveIntensity = 0.5 + 2.2 * S.bright; m.color.copy(c); } else { m.emissive.set(0x000000); m.emissiveIntensity = 0; m.color.set("#5F5E5A"); } }); if (S.on && S.pal) areas.forEach((al, i) => al.color.copy(new THREE.Color(...S.pal[i % S.pal.length].map((v) => v / 255)))); } };
};

export const LIGHT_TYPES = ["glow", "panel", "nanoleaf", "floor_lamp", "table_lamp", "downlights", "ceiling", "pendant", "spot", "strip", "tetris", "tree", "projector"];
