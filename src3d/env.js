// The world outside: sky dome, ground, sun disc, moon and stars. Drawn only where a window's glass is, using the stencil buffer,
// so the cutaway keeps a clean background but windows show the real time of day.
import * as THREE from "three";
import { clamp, lerp, smooth, hexToRgb } from "./util.js";

const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const css = (c) => `rgb(${c.map((v) => Math.round(clamp(v, 0, 255))).join(",")})`;

// Sky colours for a sun height (degrees) and cloud amount (0 clear .. 1 overcast).
export function skyPalette(el, cloud) {
  const night = { top: [6, 10, 26], hor: [18, 28, 56], g0: [10, 22, 16], g1: [20, 30, 36], sun: [255, 240, 210] };
  const dusk = { top: [52, 72, 128], hor: [244, 154, 96], g0: [60, 74, 56], g1: [150, 120, 110], sun: [255, 160, 90] };
  const day = { top: [124, 178, 236], hor: [226, 238, 252], g0: [128, 172, 108], g1: [206, 216, 214], sun: [255, 244, 224] };
  const grey = { top: [150, 158, 170], hor: [206, 210, 216], g0: [118, 140, 112], g1: [196, 200, 204], sun: [255, 255, 255] };
  const t1 = smooth(-10, -1, el), t2 = smooth(-1, 14, el);
  const pick = (k) => mix(mix(night[k], dusk[k], t1), day[k], t2);
  const o = { top: pick("top"), hor: pick("hor"), g0: pick("g0"), g1: pick("g1"), sun: pick("sun") };
  const cl = clamp(cloud, 0, 1) * (0.4 + 0.6 * smooth(-6, 6, el)); // cloud washes out the colour, but less at night
  const gk = mix(grey.top, night.top, 1 - smooth(-8, 8, el));
  o.top = mix(o.top, mix(gk, [30, 34, 44], 1 - smooth(-6, 8, el)), cl);
  o.hor = mix(o.hor, mix(grey.hor, night.hor, 1 - smooth(-6, 8, el)), cl);
  o.g0 = mix(o.g0, mix(grey.g0, night.g0, 1 - smooth(-6, 8, el)), cl * 0.7);
  o.g1 = mix(o.g1, mix(grey.g1, night.g1, 1 - smooth(-6, 8, el)), cl * 0.7);
  return o;
}

export class Outside {
  constructor(center) {
    this.group = new THREE.Group();
    this.group.position.copy(center);
    const stencil = { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp };
    const base = { vertexColors: true, toneMapped: false, depthWrite: false, fog: false, ...stencil };
    // sky dome
    const sg = new THREE.SphereGeometry(70, 32, 16);
    sg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(sg.attributes.position.count * 3), 3));
    this.sky = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ ...base, side: THREE.BackSide }));
    this.sky.renderOrder = 2;
    // ground, with a haze at the far edge
    const rings = [0, 6, 14, 28, 70], seg = 40, pos = [], idx = [];
    rings.forEach((r) => { for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); } });
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < seg; i++) { const a = k * seg + i, b = k * seg + ((i + 1) % seg), c = (k + 1) * seg + i, d = (k + 1) * seg + ((i + 1) % seg); idx.push(a, c, b, b, c, d); }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    gg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(pos.length), 3));
    gg.setIndex(idx);
    this.ground = new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ ...base, side: THREE.DoubleSide }));
    this.ground.position.y = -center.y - 0.05; this.ground.renderOrder = 2;
    this.rings = rings; this.seg = seg;
    // stars
    const sp = [];
    for (let i = 0; i < 260; i++) { const u = Math.random(), v = Math.random() * 0.9 + 0.05, th = u * Math.PI * 2, ph = Math.acos(v); sp.push(Math.sin(ph) * Math.cos(th) * 60, Math.cos(ph) * 60, Math.sin(ph) * Math.sin(th) * 60); }
    const stg = new THREE.BufferGeometry(); stg.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3));
    this.stars = new THREE.Points(stg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.3, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, ...stencil }));
    this.stars.renderOrder = 3;
    // sun and moon discs
    const disc = (r, col) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 32), new THREE.MeshBasicMaterial({ color: col, toneMapped: false, depthWrite: false, transparent: true, fog: false, ...stencil })); m.renderOrder = 4; return m; };
    this.sunDisc = disc(3.2, 0xfff2cc); this.sunGlow = disc(11, 0xffe6a8); this.sunGlow.material.opacity = 0.28;
    this.moon = disc(2.4, 0xe8ecff);
    this.group.add(this.sky, this.ground, this.stars, this.sunGlow, this.sunDisc, this.moon);
    
  }
  // Called whenever the time of day or the weather changes.
  update(el, cloud, sunDir, camPos) {
    const p = skyPalette(el, cloud);
    const lin = (v) => Math.pow(clamp(v, 0, 255) / 255, 2.2);
    const col = (arr, i, c) => { arr.setXYZ(i, lin(c[0]), lin(c[1]), lin(c[2])); };
    const pa = this.sky.geometry.attributes.position, ca = this.sky.geometry.attributes.color;
    for (let i = 0; i < pa.count; i++) {
      const h = pa.getY(i) / 70; // -1..1
      const c = h < -0.02 ? mix(p.g1, p.g0, clamp(-h * 2.5, 0, 1)) : mix(p.hor, p.top, Math.pow(clamp(h / 0.55, 0, 1), 0.7));
      col(ca, i, c);
    }
    ca.needsUpdate = true;
    const ga = this.ground.geometry.attributes.color;
    for (let k = 0; k < this.rings.length; k++) for (let i = 0; i < this.seg; i++) {
      const t = k / (this.rings.length - 1), c = k === 0 ? p.g0 : mix(p.g0, p.g1, Math.pow(t, 1.3));
      col(ga, k * this.seg + i, c);
    }
    ga.needsUpdate = true;
    const night = 1 - smooth(-9, 1, el);
    this.stars.material.opacity = night * (1 - clamp(cloud, 0, 1) * 0.9);
    const up = el > -2;
    this.sunDisc.visible = up; this.sunGlow.visible = up;
    const sd = sunDir.clone().multiplyScalar(60);
    this.sunDisc.position.copy(sd); this.sunGlow.position.copy(sd);
    this.sunDisc.lookAt(new THREE.Vector3(0, 0, 0)); this.sunGlow.lookAt(new THREE.Vector3(0, 0, 0));
    const sc = css(p.sun); this.sunDisc.material.color.set(sc); this.sunGlow.material.color.set(sc);
    this.sunDisc.material.opacity = 1 - clamp(cloud, 0, 1) * 0.85; this.sunGlow.material.opacity = 0.28 * (1 - clamp(cloud, 0, 1) * 0.6);
    // the moon sits opposite the sun, only at night
    this.moon.visible = el < -4;
    this.moon.position.copy(sd.clone().multiplyScalar(-1)); this.moon.position.y = Math.abs(this.moon.position.y) * 0.9 + 12;
    this.moon.lookAt(new THREE.Vector3(0, 0, 0));
    this.moon.material.opacity = (1 - clamp(cloud, 0, 1) * 0.8) * night;
    return p;
  }
}
