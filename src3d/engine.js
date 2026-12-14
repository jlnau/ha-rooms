// The 3D room: builds the scene from a room's data and keeps it in step with Home Assistant (lights, blinds, sun, weather, TV).
import * as THREE from "three";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
import { num, clamp, smooth, lerp, ext, weatherFactors, pickWeather, hexToRgb } from "./util.js";
import { buildItem, LIGHT_TYPES, V } from "./items.js";
import { buildShell, setBlindDrop } from "./walls.js";
import { Outside, skyPalette } from "./env.js";

let libReady = false;
const texCache = new Map();
const texLoader = new THREE.TextureLoader();
function loadTexture(url) {
  if (!texCache.has(url)) texCache.set(url, new Promise((res, rej) => texLoader.load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; res(t); }, undefined, rej)).catch(() => null));
  return texCache.get(url);
}
const VIEWS = ["nw", "ne", "se", "sw"];
// plan-direction (x east, y south) of the camera for a given corner view and turn, as a vector from the room's middle towards the camera
function camDir(view, az) {
  const a = (az * Math.PI) / 180, u = Math.cos(a), v = Math.sin(a);
  return { nw: [u, v], ne: [-v, u], se: [-u, -v], sw: [v, -u] }[view];
}

export function createRoom3D(container, opts = {}) {
  if (!libReady) { RectAreaLightUniformsLib.init(); libReady = true; }
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, stencil: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1; renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement; canvas.style.display = "block"; canvas.style.width = "100%"; canvas.style.touchAction = "manipulation";
  container.appendChild(canvas);
  // A browser only keeps about 16 WebGL canvases alive; past that it takes the oldest back. Let it, and draw again when it is handed back.
  canvas.addEventListener("webglcontextlost", (ev) => ev.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => { if (!disposed) request(); });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(24, 1, 0.5, 400);
  const raycaster = new THREE.Raycaster();
  const self = { renderer, scene, camera, canvas };
  let itemSigs = [], room = null, rig = null, ctxNow = null, roomSig = "", dirty = true, animating = false, raf = 0, disposed = false, lastT = 0, size = [0, 0];
  const quality = () => (ctxNow && ctxNow.settings && ctxNow.settings.quality) || "medium";

  const request = () => { dirty = true; if (!raf && !disposed) raf = requestAnimationFrame(frame); };
  function frame(t) {
    raf = 0; if (disposed) return;
    const dt = Math.min(0.1, (t - lastT) / 1000 || 0.016); lastT = t;
    if (rig) {
      animating = false;
      rig.blinds.forEach((bd) => { if (bd.cur < 0) { bd.cur = bd.target; setBlindDrop(bd, bd.cur); } else if (Math.abs(bd.cur - bd.target) > 0.002) { const stp = (bd.live ? 0.2 : 0.025) * dt, dd = bd.target - bd.cur; bd.cur += Math.abs(dd) < stp ? dd : Math.sign(dd) * stp; setBlindDrop(bd, bd.cur); animating = true; } else if (bd.cur !== bd.target) { bd.cur = bd.target; setBlindDrop(bd, bd.cur); } });
      rig.items.forEach((b) => { if (b.tick && b.active) { b.tick(t / 1000); animating = true; } });
      rig.ops.forEach((o) => { if (o.anim != null) { /* reserved for door swing animation */ } });
    }
    if (dirty || animating) { dirty = false; if (selBox) selBox.update(); renderer.render(scene, camera); }
    if (animating) raf = requestAnimationFrame(frame);
  }

  function clearRig() {
    if (!rig) return;
    scene.remove(rig.root);
    rig.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    rig = null;
  }

  // ---------- building ----------
  function build(r, ctx) {
    clearRig();
    const W = Number(r.size[0]), D = Number(r.size[1]), H = Number(r.height || 2.7);
    const view = VIEWS.includes(ctx.view) ? ctx.view : VIEWS.includes(r.view) ? r.view : "nw";
    room = { ...r, W, D, H, view };
    const root = new THREE.Group(); scene.add(root);
    const B = { room, W, D, H, view, request };
    // floor
    const fl = floorTexture(room.floor || "#D3C3A5", W, D, !!r.outdoor);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: fl, roughness: r.outdoor ? 0.95 : 0.55, metalness: 0 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(W / 2, 0, D / 2); floor.receiveShadow = true; floor.userData.floor = true; root.add(floor);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.12, D + 0.3), new THREE.MeshStandardMaterial({ color: "#B9B6AC", roughness: 0.9 })); slab.position.set(W / 2, -0.065, D / 2); slab.receiveShadow = true; slab.userData.noPick = true; root.add(slab);
    const shell = buildShell(room, B); root.add(shell.group);
    shell.group.traverse((o) => { if (o.isMesh && (o.material && o.material.colorWrite === false && !o.userData.info)) o.userData.noPick = true; });
    // items
    const items = [];
    (r.items || []).forEach((it, ix) => { const b = makeItem(it, ix, B, root); if (b) items.push(b); });
    // sun, sky fill, outside
    const centre = new THREE.Vector3(W / 2, H * 0.4, D / 2);
    const sun = new THREE.DirectionalLight(0xfff0d8, 0); sun.castShadow = true;
    const rad = Math.hypot(W, D) / 2 + 1.5; Object.assign(sun.shadow.camera, { left: -rad, right: rad, top: rad, bottom: -rad, near: 1, far: 90 });
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.025; sun.shadow.radius = 3;
    sun.target.position.copy(centre); root.add(sun, sun.target);
    const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x8a7f70, 0.1); root.add(hemi);
    const outside = new Outside(centre); root.add(outside.group);
    rig = { root, floor, shell, items, sun, hemi, outside, blinds: shell.blinds, ops: shell.ops, windowLights: shell.windowLights, centre, W, D, H, view, sig: "" };
    applyShadowQuality();
    fitCamera(); request();
  }

  function makeItem(it, ix, B, root) {
    let b = null;
    try { b = buildItem(it, B); } catch (err) { console.warn("Rooms 3D: could not build", it.type, err); }
    if (!b) return null;
    b.it = it; b.ix = ix; root.add(b.root);
    const es = [it.entity].concat(Array.isArray(it.entities) ? it.entities : []).filter(Boolean);
    b.root.traverse((o) => { o.userData.ix = ix; if (es.length) { o.userData.entity = it.entity; o.userData.es = es; o.userData.name = it.name || it.entity; } });
    if (it.lit && !it.aim && b.spots && b.spots.length) { const [x0, y0, x1, y1] = it.lit, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rad = Math.hypot(x1 - x0, y1 - y0) / 2 + 0.4; b.spots.forEach((s) => { s.target.position.set(cx, 0, cy); const d = Math.max(0.5, s.position.y); s.angle = clamp(Math.atan2(rad, d), 0.25, 1.3); s.penumbra = 0.9; }); b.litRegion = true;
    }
    // Low drawn walls are full height in real life: an invisible floor-to-ceiling copy casts shadows (it stays even when the drawn wall is cut down to its footing) so the light stops at them (it never shows).
    if (it.type === "box" && Array.isArray(it.x) && Array.isArray(it.y) && Array.isArray(it.z)) {
      const x0 = Math.min(+it.x[0], +it.x[1]), x1 = Math.max(+it.x[0], +it.x[1]), y0 = Math.min(+it.y[0], +it.y[1]), y1 = Math.max(+it.y[0], +it.y[1]), z0 = +it.z[0], z1 = +it.z[1];
      if (Math.min(x1 - x0, y1 - y0) <= 0.2 && z1 >= 1 && z0 <= 0.05 && z1 < B.H - 0.05) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, B.H, y1 - y0), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
        m.position.set((x0 + x1) / 2, B.H / 2, (y0 + y1) / 2); m.castShadow = true;
        // Only the room's lights see this extension; the sun does not (it would throw odd straight shadows).
        const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.customDepthMaterial = dm;
        m.onBeforeShadow = (r, o, cam, shCam) => { dm.colorWrite = !(rig && rig.sun && shCam === rig.sun.shadow.camera); }; m.userData.noPick = true; m.raycast = () => {};
        root.add(m); b.wallExt = m;
      }
    }
    // Ceiling lights shine like real ones: from the fitting itself, straight down and out in a cone. A coverage box only widens the cone enough to reach its far corner. Walls and doorways shade it (up to about 10 shadow-casting lights a room, depending on the graphics card).
    if ((it.type === "downlights" || it.type === "ceiling") && !it.aim && b.spots && b.spots.length) {
      let n = 0; root.traverse((o) => { if (o.isSpotLight && o.castShadow) n++; });
      const [x0, y0, x1, y1] = Array.isArray(it.lit) ? it.lit : [0, 0, 0, 0];
      b.spots.forEach((s) => {
        const d = Math.max(0.5, s.position.y), far = Array.isArray(it.lit) ? Math.max(...[[x0, y0], [x0, y1], [x1, y0], [x1, y1]].map((c) => Math.hypot(c[0] - s.position.x, c[1] - s.position.z))) : 0;
        s.target.position.set(s.position.x, 0, s.position.z); s.target.updateMatrixWorld();
        s.angle = clamp(Math.max(1.15, Math.atan2(far + 0.2, d)), 0.3, 1.45); s.penumbra = 0.75;
        if (n < Math.max(4, Math.min(10, (renderer.capabilities.maxTextures || 16) - 7))) { s.castShadow = true; s.shadow.mapSize.set(512, 512); s.shadow.bias = -0.0008; s.shadow.normalBias = 0.03; s.shadow.camera.near = 0.15; s.shadow.camera.far = d + 3; n++; }
      });
    }
    return b;
  }
  function rebuildItem(i, it) {
    const k = rig.items.findIndex((b) => b.ix === i);
    if (k >= 0) { const old = rig.items[k]; rig.root.remove(old.root); if (old.wallExt) { rig.root.remove(old.wallExt); old.wallExt.geometry.dispose(); } old.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); rig.items.splice(k, 1); }
    const b = makeItem(it, i, { room, W: rig.W, D: rig.D, H: rig.H, view: rig.view, request }, rig.root);
    if (b) rig.items.push(b);
    applyWallCuts();
  }

  function floorTexture(color, W, D, outdoor) {
    const c = document.createElement("canvas"); c.width = 512; c.height = 512; const g = c.getContext("2d");
    const base = hexToRgb(color); g.fillStyle = `rgb(${base})`; g.fillRect(0, 0, 512, 512);
    if (outdoor) { g.strokeStyle = "rgba(0,0,0,.16)"; g.lineWidth = 2; for (let i = 0; i <= 512; i += 256) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); } }
    else {
      const rows = 12, h = 512 / rows; let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let r = 0; r < rows; r++) { let x = -rnd() * 300; while (x < 512) { const len = 220 + rnd() * 180, v = (rnd() - 0.5) * 0.09; g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`; g.fillRect(x, r * h, len, h); g.fillStyle = "rgba(0,0,0,.22)"; g.fillRect(x, r * h, 1.5, h); x += len; } g.fillStyle = "rgba(0,0,0,.2)"; g.fillRect(0, r * h, 512, 1.5); }
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(outdoor ? W / 2 : W / 1.8, outdoor ? D / 2 : D / 1.8); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }

  function applyShadowQuality() {
    if (!rig) return;
    const q = quality(), map = q === "low" ? 1024 : q === "high" ? 4096 : 2048;
    if (rig.sun.shadow.mapSize.x !== map) { rig.sun.shadow.mapSize.set(map, map); if (rig.sun.shadow.map) { rig.sun.shadow.map.dispose(); rig.sun.shadow.map = null; } }
    rig.sun.castShadow = q !== "off";
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q === "low" ? 1 : q === "high" ? 2 : 1.5));
  }


  // Internal walls that sit between the camera and the floor behind them are cut down to a thin footing, like the outer walls on the near sides.
  function applyWallCuts() {
    if (!rig) return;
    const rng = (a) => Array.isArray(a) && a.length === 2 && Number.isFinite(+a[0]) && Number.isFinite(+a[1]) ? [Math.min(+a[0], +a[1]), Math.max(+a[0], +a[1])] : null;
    const solids = [], walls = [];
    rig.items.forEach((b) => {
      const it = b.it, x = rng(it.x), y = rng(it.y); if (!x || !y) return;
      solids.push([x, y]);
      const z = rng(it.z) || [0, 0];
      if (it.type === "box" && Math.min(x[1] - x[0], y[1] - y[0]) <= 0.2 && z[1] >= 1 && z[0] <= 0.05) walls.push({ b, x, y, top: z[1] });
    });
    const cam = camera.position, pts = [], step = 0.35;
    for (let px = step / 2; px < rig.W; px += step) for (let py = step / 2; py < rig.D; py += step) if (!solids.some(([x, y]) => px >= x[0] - 0.1 && px <= x[1] + 0.1 && py >= y[0] - 0.1 && py <= y[1] + 0.1)) pts.push([px, py]);
    walls.forEach((w) => {
      let hits = 0;
      for (const [px, py] of pts) {
        // segment from the camera to the floor point, against the wall's box (x, height, y)
        const d = [px - cam.x, 0.05 - cam.y, py - cam.z], lo = [w.x[0], 0, w.y[0]], hi = [w.x[1], w.top, w.y[1]], o = [cam.x, cam.y, cam.z];
        let t0 = 0, t1 = 1, ok = true;
        for (let k = 0; k < 3 && ok; k++) {
          if (Math.abs(d[k]) < 1e-9) { if (o[k] < lo[k] || o[k] > hi[k]) ok = false; continue; }
          let a = (lo[k] - o[k]) / d[k], c = (hi[k] - o[k]) / d[k]; if (a > c) [a, c] = [c, a];
          t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) ok = false;
        }
        if (ok && t1 < 0.995) hits++;
        if (hits >= 2) break;
      }
      const cut = hits >= 2, want = cut ? Math.min(1, 0.05 / w.top) : 1;
      w.b.root.scale.y = want; w.b.cut = cut;
    });
  }

  // ---------- camera ----------
  function fitCamera() {
    if (!rig) return;
    const { W, D, H, view } = rig, az = clamp(num(ctxNow && ctxNow.az, num(room.az, 45)), 10, 80), el = clamp(num(ctxNow && ctxNow.elev, num(room.elev, 28)), 10, 75) * Math.PI / 180;
    const d2 = camDir(view, az), dir = new THREE.Vector3(d2[0] * Math.cos(el), Math.sin(el), d2[1] * Math.cos(el)).normalize();
    const back = rig.shell.back;
    const pts = [[0, 0, 0], [W, 0, 0], [W, 0, D], [0, 0, D]].map(([x, y, z]) => new THREE.Vector3(x, y, z));
    // the top edges of the two back walls
    const top = { n: [[0, H, 0], [W, H, 0]], s: [[0, H, D], [W, H, D]], w: [[0, H, 0], [0, H, D]], e: [[W, H, 0], [W, H, D]] };
    back.forEach((s) => top[s].forEach((p) => pts.push(new THREE.Vector3(...p))));
    const target = new THREE.Vector3(W / 2, H * 0.35, D / 2);
    // shape of the picture: how wide and tall the room looks from here, so the canvas fits it
    camera.up.set(0, 1, 0);
    const cw = container.clientWidth;
    if (!cw) return; // not laid out yet: the resize observer fits it as soon as it has a width
    const fixed = opts.height ? cw / opts.height : null;
    let aspect = fixed || 1.5;
    for (let pass = 0; pass < 2; pass++) {
      camera.aspect = aspect; camera.updateProjectionMatrix();
      let lo = 2, hi = 200, off = new THREE.Vector3(), margin = 0.06;
      const place = (dist) => { camera.position.copy(target).addScaledVector(dir, dist).add(off); camera.lookAt(target.clone().add(off)); camera.updateMatrixWorld(true); };
      for (let it = 0; it < 3; it++) {
        lo = 2; hi = 200;
        for (let k = 0; k < 22; k++) { const mid = (lo + hi) / 2; place(mid); let ok = true; for (const p of pts) { const n = p.clone().project(camera); if (Math.abs(n.x) > 1 - margin || Math.abs(n.y) > 1 - margin) { ok = false; break; } } if (ok) hi = mid; else lo = mid; }
        place(hi);
        let x0 = 9, x1 = -9, y0 = 9, y1 = -9; pts.forEach((p) => { const n = p.clone().project(camera); x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y); });
        const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), upv = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1), dist = hi, hh = Math.tan((camera.fov * Math.PI) / 360) * dist;
        off.addScaledVector(right, ((x0 + x1) / 2) * hh * camera.aspect).addScaledVector(upv, ((y0 + y1) / 2) * hh);
      }
      if (fixed) break;
      // set the canvas shape from the tight bounds, then fit once more
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9; pts.forEach((p) => { const n = p.clone().project(camera); x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y); });
      const wN = (x1 - x0) / 2 + margin, hN = (y1 - y0) / 2 + margin; // fraction of the view they use
      aspect = clamp(aspect * (wN / hN) * 1.0, 0.8, 2.4);
      if (pass === 1) break;
    }
    rig.aspect = aspect;
    size = [cw, Math.round(cw / aspect)];
    renderer.setSize(size[0], size[1], false); canvas.style.height = "auto"; canvas.style.aspectRatio = size[0] + " / " + size[1];
    camera.aspect = size[0] / size[1]; camera.updateProjectionMatrix();
    applyWallCuts();
    request();
    if (self.onFit) self.onFit();
  }

  // ---------- lighting and states ----------
  function update(ctx) {
    ctxNow = ctx;
    const r = ctx.room;
    const { items: _it, ...rest } = r, struct = JSON.stringify([rest, ctx.view, ctx.az, ctx.elev, (r.items || []).length]);
    const isigs = (r.items || []).map((i) => JSON.stringify(i));
    if (!rig || struct !== roomSig) { roomSig = struct; itemSigs = isigs; build(r, ctx); }
    else if (isigs.some((v, i) => v !== itemSigs[i])) {
      // only some items changed (the editor dragging one about): rebuild just those
      isigs.forEach((v, i) => { if (v !== itemSigs[i]) rebuildItem(i, r.items[i]); });
      itemSigs = isigs; room = { ...room, items: r.items };
    }
    if (!rig) return;
    const st = ctx.st || (() => null), S0 = ctx.settings || {};
    const isOn = (e) => { const s = e && st(e); return !!s && s.state === "on"; };
    const { W, D, H } = rig;
    const sunS = st("sun.sun"), el = sunS && sunS.attributes && sunS.attributes.elevation != null ? Number(sunS.attributes.elevation) : sunS && sunS.state === "above_horizon" ? 30 : -20;
    const az = sunS && sunS.attributes && sunS.attributes.azimuth != null ? Number(sunS.attributes.azimuth) : 180;
    const north = num(S0.north, 0), a = ((az - north) * Math.PI) / 180, e = (el * Math.PI) / 180;
    const sunDir = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).normalize();
    const wxId = r.weather || pickWeather(ctx.states || {}, S0.weather), wxs = wxId ? st(wxId) : null, wxk = weatherFactors(wxs);
    const dayOn = r.daylight !== false, dayLevel = smooth(-3, 25, el), day = dayOn ? dayLevel : 0, cloud = 1 - wxk[0] * 0.5 - wxk[1] * 0.5;
    const pal = skyPalette(el, cloud);
    // sun
    const sunUp = smooth(-0.5, 6, el), warm = 1 - smooth(4, 28, el);
    rig.sun.position.copy(rig.centre).addScaledVector(sunDir, 40); rig.sun.target.position.copy(rig.centre); rig.sun.target.updateMatrixWorld();
    rig.sun.color.setRGB(1, lerp(0.97, 0.7, warm), lerp(0.92, 0.45, warm));
    rig.sun.intensity = dayOn ? 4.2 * sunUp * wxk[1] * smooth(0, 14, el) ** 0.5 : 0;
    // windows: blinds decide how much sky gets in
    const transAt = (rec, f) => { let t = 1; (rec.op.blinds || []).forEach((bl) => { const f0 = clamp(Number(bl.from) || 0, 0, 1), f1 = clamp(bl.to == null ? 1 : Number(bl.to), 0, 1); if (f < Math.min(f0, f1) || f > Math.max(f0, f1)) return; const bs = bl.entity && st(bl.entity); let pos = 100; if (bs && bs.attributes && bs.attributes.current_position != null) pos = Number(bs.attributes.current_position); else if (bs) pos = bs.state === "closed" ? 0 : 100; const drop = 1 - pos / 100; t *= 1 - drop * (1 - (bl.type === "sheer" ? 0.5 : 0.02)); }); return t; };
    let glassOpen = 0;
    const skyCol = new THREE.Color().setRGB(pal.hor[0] / 255, pal.hor[1] / 255, pal.hor[2] / 255).lerp(new THREE.Color(0xdbe8ff), 0.5);
    rig.windowLights.forEach(({ al, rec }) => {
      let avg = 0; const N = 6; for (let i = 0; i < N; i++) avg += transAt(rec, (i + 0.5) / N); avg /= N;
      const opening = rec.op.kind === "screen" ? 0.8 : 1, area = rec.L * Math.max(0.2, rec.head - rec.sill);
      glassOpen += area * avg;
      al.color.copy(skyCol); al.intensity = r.outdoor ? 0 : 9 * day * wxk[0] * avg * opening * (rec.isBack ? 1 : 0.55);
    });
    const open = clamp((glassOpen * 5) / Math.max(1, W * D), 0, 1);
    const night = 1 - smooth(-6, 4, el);
    const extraOn = (r.extra || []).filter((q) => /^(light|switch)\./.test(q) && isOn(q)).length;
    rig.hemi.color.setRGB(lerp(0.75, 0.82, night), lerp(0.82, 0.88, night), 1); rig.hemi.groundColor.set("#8a7f70");
    rig.hemi.intensity = (r.outdoor ? 0.9 * day * (0.35 + 0.65 * wxk[0]) : 1.5 * day * wxk[0] * (0.2 + 0.6 * open)) + Math.max(0.22, 0.34 * night) * (r.outdoor ? 0.4 : 1) + Math.min(0.3, extraOn * 0.07);
    rig.outside.update(el, cloud, sunDir);
    rig.outside.group.visible = !r.outdoor || true;
    // blinds
    rig.blinds.forEach((bd) => {
      const bs = bd.bl.entity && st(bd.bl.entity); let pos = 100;
      if (bs && bs.attributes && bs.attributes.current_position != null) pos = Number(bs.attributes.current_position); else if (bs) pos = bs.state === "closed" ? 0 : 100;
      // While a blind is opening or closing, show it travelling. Some blinds report their position as they go (follow it); most report nothing until they stop,
      // so head for the far end at a steady pace and settle on the real position when it arrives.
      const mv = !!bs && (bs.state === "opening" || bs.state === "closing");
      if (mv && !bd.wasMoving) bd.startPos = pos;
      bd.wasMoving = mv; bd.live = mv && pos !== bd.startPos;
      // a fully open blind still hangs about 5% of the way down, like the real thing
      bd.target = mv && !bd.live ? (bs.state === "closing" ? 1 : 0.05) : Math.max(0.05, 1 - pos / 100);
      if (bd.sheer) { const sunHit = (() => { const side = bd.side, n = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] }[side]; const c = sunDir.x * n[0] + sunDir.z * n[1]; return Math.max(0, -c * -1); })(); bd.mat.emissive.setRGB(0.95, 0.95, 0.92); bd.mat.emissiveIntensity = 0.12 + 0.55 * day * wxk[0] + 0.5 * day * wxk[1] * Math.min(1, sunHit * 1.2); }
      else { bd.mat.emissive.setRGB(1, 1, 1); bd.mat.emissiveIntensity = 0.02 * day; }
    });
    // doors and sliding panels
    rig.ops.forEach((o) => {
      const op = o.op, s = op.entity && st(op.entity), open = !!s && (s.state === "on" || s.state === "open");
      if (o.placeLeaf) o.placeLeaf(open); if (o.slideBy) o.slideBy(open);
      o.parts.traverse((m) => { if (m.userData && m.userData.info) m.userData.info = { ...m.userData.info, open }; });
    });
    // items
    const lc = (en) => (en ? window.haRooms.lightColor(st(en)) : { c: [250, 199, 117], pal: null });
    const env = { loadTexture, day, wxk };
    rig.items.forEach((b) => {
      const it = b.it, es = [it.entity].concat(Array.isArray(it.entities) ? it.entities : []).filter(Boolean), onEs = es.filter(isOn), on = onEs.length > 0;
      const info = lc(onEs[0] || it.entity), rgb = /^#[0-9a-f]{6}$/i.test(it.tint || "") ? hexToRgb(it.tint) : info.c;
      const colors = onEs.map((q) => (st(q).attributes && st(q).attributes.brightness != null ? st(q).attributes.brightness / 255 : 1));
      const bright = on ? Math.max(...colors, 0.02) : 0;
      const S = { on, col: new THREE.Color(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255), pal: it.tint ? null : info.pal, bright: on ? bright : 0, media: null, es };
      if (it.type === "tv") S.media = tvMedia(it, st);
      const k = on ? 0.15 + 0.85 * bright : 0;
      (b.lights || []).forEach((l, i) => {
        const base = Array.isArray(b.base) ? (b.pend ? (i < b.pend[0] ? b.base[0] : b.base[1]) : b.base[Math.min(i, b.base.length - 1)]) : b.base;
        if (b.litRegion && l.isPointLight) { l.intensity = 0; return; }
        if (it.type === "fountain") return;
        l.color.copy(S.col); l.intensity = (base || 0) * k;
      });
      (b.areaLights || []).forEach((l, i) => { if (it.type === "tv") return; l.color.copy(S.pal ? new THREE.Color(...S.pal[i % S.pal.length].map((v) => v / 255)) : S.col); l.intensity = on ? (b.baseArea || 1) * k : 0; });
      if (b.update) b.update(S, env);
    });
    request();
    return { lights: rig.items.length };
  }

  function tvMedia(it, st) {
    const es = (Array.isArray(it.media) ? it.media : []).concat(it.entity ? [it.entity] : []).filter(Boolean);
    let best = null;
    for (const e of es) { const m = st(e); if (!m) continue; if (m.state === "playing") { best = m; break; } if (m.state === "paused" && !best) best = m; }
    if (!best) return null;
    const a = best.attributes || {};
    return { state: best.state, pic: a.entity_picture_local || a.entity_picture || "" };
  }

  // ---------- picking ----------
  function ndc(ev) { const r = canvas.getBoundingClientRect(); return new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1); }
  function pick(ev, skipIx) {
    if (!rig) return null;
    raycaster.setFromCamera(ndc(ev), camera);
    const hits = raycaster.intersectObjects(rig.root.children, true);
    for (const h of hits) {
      let o = h.object, skip = false;
      for (let p = o; p; p = p.parent) if (p.userData && p.userData.noPick) { skip = true; break; }
      if (skip || (h.object.material && h.object.material.colorWrite === false && !h.object.userData.hitProxy && !h.object.userData.info)) continue;
      const nrm = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : null;
      if (skipIx != null) { let skipThis = false; for (let p = o; p; p = p.parent) if (p.userData && p.userData.ix === skipIx) { skipThis = true; break; } if (skipThis) continue; }
      if (h.object.userData.floor) return { kind: "floor", point: h.point };
      let ix, entity, es, name, info;
      for (let p = o; p; p = p.parent) { const u = p.userData || {}; if (u.info && !info) info = u.info; if (u.ix != null && ix == null) { ix = u.ix; entity = u.entity; es = u.es; name = u.name; } }
      if (info && info.kind === "blind") return { kind: "blind", opening: info.ix, point: h.point };
      if (ix != null && entity == null && !es) {
        // A light fitted into or against furniture (an LED strip under a bulkhead): the click picks the light, not the cupboard in front of it.
        for (const h2 of hits) {
          if (h2.distance > h.distance + 0.5) break;
          if (h2 === h || !h2.object.userData.hitProxy && !h2.object.userData.ix) continue;
          let ix2, ent2, es2, nm2; for (let p = h2.object; p; p = p.parent) { const u = p.userData || {}; if (u.ix != null && ix2 == null) { ix2 = u.ix; ent2 = u.entity; es2 = u.es; nm2 = u.name; } }
          if (ix2 != null && (ent2 || es2) && ix2 !== skipIx) return { kind: "item", ix: ix2, entity: ent2, es: es2, name: nm2, point: h2.point, normal: nrm };
        }
      }
      if (ix != null) return { kind: "item", ix, entity, es, name, point: h.point, normal: nrm };
      if (info) return { kind: "opening", opening: info.ix, entity: info.entity, name: info.name, open: info.open, point: h.point };
      if (h.object.userData.wall) return { kind: "wall", side: h.object.userData.wall, point: h.point, normal: nrm };
    }
    return null;
  }
  // The spot on the floor plan under a screen position, at a given height (for dragging things about).
  function unproject(ev, z = 0) {
    raycaster.setFromCamera(ndc(ev), camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -z), p = new THREE.Vector3();
    return raycaster.ray.intersectPlane(plane, p) ? [p.x, p.z] : null;
  }
  // Free placement: the 3D point under the cursor on a plane that faces the camera and passes through ref [x,y,z] (so it follows the cursor like a sticker on the screen).
  function unprojectFree(ev, ref) {
    raycaster.setFromCamera(ndc(ev), camera);
    const n = new THREE.Vector3(); camera.getWorldDirection(n);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, V(ref[0], ref[1], ref[2])), p = new THREE.Vector3();
    return raycaster.ray.intersectPlane(plane, p) ? [p.x, p.z, p.y] : null;
  }
  // Where a plan point shows on the canvas (CSS pixels from its top-left corner).
  function project(x, y, z = 0) { camera.updateMatrixWorld(); camera.updateProjectionMatrix(); const v = V(x, y, z).project(camera), r = canvas.getBoundingClientRect(); return [((v.x + 1) / 2) * r.width, ((1 - v.y) / 2) * r.height]; }

  // Outline the item picked in the editor.
  let selBox = null, selIx = null;
  function select(ix) {
    selIx = ix == null ? null : ix;
    if (selBox) { scene.remove(selBox); selBox.geometry.dispose(); selBox = null; }
    if (selIx != null && rig) {
      const b = rig.items.find((x) => x.ix === selIx);
      if (b) { selBox = new THREE.BoxHelper(b.root, 0x03a9f4); selBox.material.depthTest = false; selBox.renderOrder = 999; selBox.userData.noPick = true; scene.add(selBox); }
    }
    request();
  }
  const ro = new ResizeObserver(() => { if (rig && Math.abs((container.clientWidth || 0) - size[0]) > 1) { fitCamera(); } });
  ro.observe(container);

  const update0 = update;
  Object.assign(self, {
    update: (ctx) => { update0(ctx); if (selIx != null) select(selIx); },
    pick, unproject, unprojectFree, project, request, select,
    get aspect() { return rig ? rig.aspect : 1.5; },
    get ready() { return !!rig; },
    snapshot() { renderer.render(scene, camera); return canvas.toDataURL("image/png"); },
    dispose() { disposed = true; if (raf) cancelAnimationFrame(raf); ro.disconnect(); clearRig(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove(); },
  });
  return self;
}
