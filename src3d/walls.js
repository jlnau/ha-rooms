// Walls, windows, sliding doors, doors and roller blinds. Plan coordinates as in items.js; wall thickness grows outward from the room's edge.
import * as THREE from "three";
import { num, clamp, shadeHex } from "./util.js";
import { pbox, wallPlane } from "./items.js";

const THICK = 0.1;
export const SIDES = ["n", "e", "s", "w"];
const sideLen = (room, side) => (side === "n" || side === "s" ? room.W : room.D);
// ranges for a box set into a wall: t along the wall, d = distance in from the room's edge (negative is inside the wall thickness)
function wbox(room, side, t0, t1, z0, z1, d0, d1, mat, r = 0) {
  const { W, D } = room;
  const xr = { n: [t0, t1], s: [t0, t1], w: [d0, d1], e: [W - d1, W - d0] }[side], yr = { n: [d0, d1], s: [D - d1, D - d0], w: [t0, t1], e: [t0, t1] }[side];
  return pbox(xr, yr, [z0, z1], mat, r);
}

export function segsOf(room, side) {
  const s = room.sides && room.sides[side];
  return s && s.length ? s : [[0, sideLen(room, side), "wall"]];
}

const mats = {
  frame: new THREE.MeshStandardMaterial({ color: "#3b3f44", roughness: 0.45, metalness: 0.6 }),
  door: new THREE.MeshStandardMaterial({ color: "#A67C45", roughness: 0.6 }),
  handle: new THREE.MeshStandardMaterial({ color: "#444441", roughness: 0.3, metalness: 0.8 }),
};
const stencilWrite = { colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp };

export function buildShell(room, B) {
  const { W, D, H } = room, view = B.view;
  const back = { nw: ["n", "w"], ne: ["e", "n"], se: ["s", "e"], sw: ["w", "s"] }[view];
  const group = new THREE.Group(), ops = [], blinds = [], windowLights = [];
  const wallCol = (side) => (back[0] === side ? "#F1EFE8" : "#D8D6CC");
  const shadowMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); shadowMat.shadowSide = THREE.DoubleSide;
  const holeOf = (side) => (room.openings || []).map((op, i) => ({ op, i })).filter(({ op }) => op.side === side && Number.isFinite(Number(op.from)) && Number.isFinite(Number(op.to)));

  SIDES.forEach((side) => {
    const isBack = back.includes(side), holes = holeOf(side);
    segsOf(room, side).forEach(([a0, b0, kind]) => {
      const isOpen = kind === "open"; // an opening into the next room: not drawn, but it still keeps the sun out
      const a = Math.min(a0, b0), b = Math.max(a0, b0);
      const shape = new THREE.Shape(); shape.moveTo(a, 0); shape.lineTo(b, 0); shape.lineTo(b, H); shape.lineTo(a, H); shape.lineTo(a, 0);
      if (!isOpen) holes.forEach(({ op }) => {
        const t0 = Math.max(a, Math.min(op.from, op.to)), t1 = Math.min(b, Math.max(op.from, op.to));
        if (t1 - t0 < 0.05) return;
        const sill = num(op.sill, 0), head = Math.min(H - 0.01, num(op.head, 2.1));
        const h = new THREE.Path(); h.moveTo(t0, sill); h.lineTo(t0, head); h.lineTo(t1, head); h.lineTo(t1, sill); h.lineTo(t0, sill); shape.holes.push(h);
      });
      const geo = new THREE.ExtrudeGeometry(shape, { depth: THICK, bevelEnabled: false });
      // local x = t along the wall, local y = up, extrusion along local z. Orient so the extrusion points out of the room.
      const T = side === "n" || side === "s" ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1), up = new THREE.Vector3(0, 1, 0), zA = new THREE.Vector3().crossVectors(T, up);
      const N = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] }[side], inN = new THREE.Vector3(N[0], 0, N[1]);
      const m4 = new THREE.Matrix4().makeBasis(T, up, zA), edge = { n: new THREE.Vector3(0, 0, 0), s: new THREE.Vector3(0, 0, D), w: new THREE.Vector3(0, 0, 0), e: new THREE.Vector3(W, 0, 0) }[side];
      const pos = zA.dot(inN) > 0 ? edge.clone().addScaledVector(zA, -THICK) : edge.clone();
      const mesh = new THREE.Mesh(geo, isBack && !isOpen ? new THREE.MeshStandardMaterial({ color: wallCol(side), roughness: 0.95 }) : shadowMat);
      mesh.applyMatrix4(m4); mesh.position.add(pos);
      if (isBack && !isOpen) { mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.wall = side; } else { mesh.castShadow = true; mesh.userData.noPick = true; }
      group.add(mesh);
      if (!isBack && !isOpen) {
        // the near walls are only drawn as a low edge so the room can be seen into
        const low = wbox(room, side, a, b, 0, 0.12, -0.04, 0, new THREE.MeshStandardMaterial({ color: "#A9A79E", roughness: 0.9 }), 0);
        low.castShadow = false; low.receiveShadow = true; group.add(low);
        // where a window or door on this near wall has blinds, a pale tab on the edge opens their controls when tapped
        holes.forEach(({ op, i }) => {
          if (!(op.blinds || []).some((bl) => bl.entity)) return;
          const t0 = Math.max(a, Math.min(op.from, op.to)), t1 = Math.min(b, Math.max(op.from, op.to)); if (t1 - t0 < 0.05) return;
          const info = { ix: i, kind: "blind" };
          const tab = wbox(room, side, t0 + 0.02, t1 - 0.02, 0, 0.17, -0.07, 0, new THREE.MeshStandardMaterial({ color: "#8FB3D9", roughness: 0.6 }), 0);
          tab.castShadow = false; tab.userData.info = info; group.add(tab);
          const hp = wallPlane(room, side, t0, t1, 0, 0.35, -0.02, new THREE.MeshBasicMaterial()); hp.visible = false; hp.userData.info = info; group.add(hp);
        });
      }
    });
  });
  // The ceiling hides nothing on screen but stops the sun, so light only comes in through the glass.
  if (!room.outdoor) {
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.4, D + 0.4), shadowMat); ceil.rotation.x = Math.PI / 2; ceil.position.set(W / 2, H + 0.01, D / 2); ceil.castShadow = true; group.add(ceil);
  }

  // ---- openings ----
  (room.openings || []).forEach((op, ix) => {
    const side = op.side; if (!SIDES.includes(side)) return;
    const a = Math.min(op.from, op.to), b = Math.max(op.from, op.to), L = b - a; if (!(L > 0.05)) return;
    const sill = num(op.sill, 0), head = Math.min(H - 0.01, num(op.head, 2.1)), isBack = back.includes(side);
    const rec = { ix, op, side, a, b, L, sill, head, isBack, slide: null, leaf: null, parts: new THREE.Group(), glass: !["door", "pocket"].includes(op.kind) };
    ops.push(rec); group.add(rec.parts);
    const visible = isBack; // fittings on the near walls aren't drawn, but their glass still lets the sun and sky in
    const info = { ix, kind: "opening", entity: op.entity, name: op.name };
    // a stencil pane marks "you can see outside here" for the sky behind
    const pane = wallPlane(room, side, a, b, sill, head, -0.05, new THREE.MeshBasicMaterial(stencilWrite)); pane.renderOrder = 1;
    if (isBack) rec.parts.add(pane);
    if (!visible) { rec.parts.visible = true; }
    const sliding = op.kind === "slider" || op.kind === "screen";
    const n = Math.max(1, Math.round(num(op.panels, 0)) || (sliding ? 2 : 1));
    const edges = op.panels ? Array.from({ length: n + 1 }, (_, i) => a + (L * i) / n) : sliding ? [a, a + L * (op.split || 0.5), b] : [a, b];
    const np = edges.length - 1, mv = Math.min(np, Math.max(1, Math.round(num(op.moving, 1)))) - 1;
    rec.edges = edges; rec.mv = mv; rec.panels = [];
    // sky light through the glass: a soft panel facing into the room, dimmed by the blinds (the engine reads their states). Near walls get it too, even though nothing is drawn there.
    const skyLight = () => {
      const al = new THREE.RectAreaLight(0xdbe8ff, 0, Math.max(0.2, L), Math.max(0.2, head - sill)), ipv = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] }[side];
      al.position.copy(wallPtVec(room, side, (a + b) / 2, (sill + head) / 2, 0.05)); al.lookAt(al.position.clone().add(new THREE.Vector3(ipv[0], 0, ipv[1])));
      group.add(al); windowLights.push({ al, rec });
    };
    if (!isBack) { if (rec.glass) skyLight(); return; } // nothing to see on a near wall
    if (op.kind === "door" || op.kind === "pocket") {
      const hh = head - sill, sl = sideLen(room, side), hingeStart = op.hinge === "start" ? true : op.hinge === "end" ? false : a <= sl - b;
      const T = side === "n" || side === "s" ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1), up = new THREE.Vector3(0, 1, 0);
      const dirVec = T.clone().multiplyScalar(hingeStart ? 1 : -1), inN = new THREE.Vector3(...{ n: [0, 0, 1], s: [0, 0, -1], w: [1, 0, 0], e: [-1, 0, 0] }[side]);
      const zAx = new THREE.Vector3().crossVectors(dirVec, up), baseQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(dirVec, up, zAx));
      const swingSign = zAx.dot(inN) > 0 ? -1 : 1;
      const pivot = new THREE.Group(), slab = new THREE.Mesh(new THREE.BoxGeometry(L, hh, 0.04), mats.door); slab.castShadow = true; slab.receiveShadow = true; slab.position.set(L / 2, 0, 0);
      const hnd = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.07), mats.handle); hnd.position.set(L - 0.1, 1.0 - sill - hh / 2, 0.03); hnd.castShadow = true;
      pivot.add(slab, hnd);
      pivot.position.copy(wallPtVec(room, side, hingeStart ? a : b, sill + hh / 2, -0.03));
      pivot.traverse((o) => { if (o.isMesh) o.userData.info = info; });
      rec.parts.add(pivot); rec.pivot = pivot;
      const t = 0.045;
      rec.parts.add(wbox(room, side, a, a + t, 0, head, -0.06, 0.02, mats.frame), wbox(room, side, b - t, b, 0, head, -0.06, 0.02, mats.frame), wbox(room, side, a, b, head - t, head, -0.06, 0.02, mats.frame));
      rec.placeLeaf = (open) => {
        pivot.visible = true; pivot.quaternion.copy(baseQ);
        if (!open) return;
        if (op.kind === "pocket" || L > 2.5 || op.swing === "out") { pivot.visible = false; return; }
        pivot.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(up, swingSign * 1.22));
      };
      rec.placeLeaf(false);
      return;
    }
    // glass in panels with an aluminium frame
    const gm = new THREE.MeshStandardMaterial({ color: op.kind === "screen" ? "#9FE1CB" : "#B5D4F4", roughness: 0.04, metalness: 0, transparent: true, opacity: op.kind === "screen" ? 0.22 : 0.1, side: THREE.DoubleSide, depthWrite: false });
    const ft = 0.045;
    for (let k = 0; k < np; k++) {
      const p0 = edges[k], p1 = edges[k + 1], pg = new THREE.Group(), track = k === mv ? 0.03 : -0.02;
      const glass = wallPlane(room, side, p0 + ft, p1 - ft, sill + ft, head - ft, -0.05 + track, gm); glass.renderOrder = 3; pg.add(glass);
      pg.add(wbox(room, side, p0, p0 + ft, sill, head, -0.07 + track, -0.02 + track, mats.frame), wbox(room, side, p1 - ft, p1, sill, head, -0.07 + track, -0.02 + track, mats.frame), wbox(room, side, p0, p1, sill, sill + ft, -0.07 + track, -0.02 + track, mats.frame), wbox(room, side, p0, p1, head - ft, head, -0.07 + track, -0.02 + track, mats.frame));
      rec.panels.push(pg); rec.parts.add(pg);
    }
    rec.slideBy = (open) => {
      rec.panels.forEach((pg, k) => pg.position.set(0, 0, 0));
      if (!open || !sliding) return;
      const p0 = edges[mv], p1 = edges[mv + 1], pw = p1 - p0, dir = mv < np - 1 ? 1 : -1, off = pw * 0.85 * dir;
      rec.panels[mv].position.set(side === "n" || side === "s" ? off : 0, 0, side === "n" || side === "s" ? 0 : off);
    };
    rec.slideBy(false);
    // a window left open on a hinge just shows a gap along the sill
    skyLight();
    // blinds in front of the glass
    (op.blinds || []).map((bl, i) => ({ bl, layer: Number(bl.layer) || i + 1 })).sort((x, y) => x.layer - y.layer).forEach(({ bl, layer }) => {
      const f0 = clamp(Number(bl.from) || 0, 0, 1), f1 = clamp(bl.to == null ? 1 : Number(bl.to), 0, 1);
      const t0 = a + L * Math.min(f0, f1) + 0.01, t1 = a + L * Math.max(f0, f1) - 0.01; if (t1 <= t0) return;
      const sheer = bl.type === "sheer", top = Math.min(H - 0.02, head + 0.08), off = 0.04 + 0.04 * layer, col = bl.color || (sheer ? "#F1EFE8" : "#5F5E5A");
      const fm = new THREE.MeshStandardMaterial({ color: col, roughness: 1, side: THREE.DoubleSide, transparent: sheer, opacity: sheer ? 0.55 : 1, emissive: 0x000000, bumpMap: pleats(), bumpScale: sheer ? 1.2 : 2.5 });
      const fab = wallPlane(room, side, t0, t1, 0, 1, off, fm); fab.castShadow = true; fab.receiveShadow = true;
      if (sheer) { fab.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaHash: true, opacity: 0.5, transparent: true, side: THREE.DoubleSide }); }
      fab.userData.info = { ix, kind: "blind" }; fab.renderOrder = sheer ? 5 : 4;
      const roll = shadowCyl(room, side, t0, t1, top, off, sheer ? "#D3D1C7" : "#888780"); roll.userData.info = { ix, kind: "blind" };
      const hitm = wallPlane(room, side, t0, t1, sill, top + 0.07, off + 0.01, new THREE.MeshBasicMaterial()); hitm.visible = false; hitm.userData.info = { ix, kind: "blind" };
      group.add(fab, roll, hitm);
      blinds.push({ bl, op, rec, mesh: fab, mat: fm, sheer, top, sill, side, t0, t1, off, cur: -1, target: 1, f0: Math.min(f0, f1), f1: Math.max(f0, f1), layer });
    });
    // tapping the glass or frame opens the blind controls (if any) or more-info for the sensor
    rec.parts.traverse((o) => { if (o.isMesh) o.userData.info = info; });
  });
  return { group, ops, blinds, windowLights, back };
}

function wallPtVec(room, side, t, z = 0, off = 0) {
  const { W, D } = room;
  return { n: new THREE.Vector3(t, z, off), s: new THREE.Vector3(t, z, D - off), w: new THREE.Vector3(off, z, t), e: new THREE.Vector3(W - off, z, t) }[side];
}
let _pl = null;
function pleats() {
  if (_pl) return _pl;
  const c = document.createElement("canvas"); c.width = 128; c.height = 8; const g = c.getContext("2d");
  for (let x = 0; x < 128; x++) { const v = 128 + 100 * Math.sin((x / 128) * Math.PI * 2 * 14); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, 1, 8); }
  _pl = new THREE.CanvasTexture(c); _pl.wrapS = _pl.wrapT = THREE.RepeatWrapping; return _pl;
}
function shadowCyl(room, side, t0, t1, z, off, col) {
  const len = t1 - t0, m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, len, 14), new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 }));
  const p = wallPtVec(room, side, (t0 + t1) / 2, z, off);
  m.position.copy(p); if (side === "n" || side === "s") m.rotation.z = Math.PI / 2; else m.rotation.x = Math.PI / 2; m.castShadow = true;
  return m;
}
// Update a blind's drawn drop. `drop` is 0 (rolled up) to 1 (fully down).
export function setBlindDrop(bd, drop) {
  const full = bd.top - bd.sill, h = Math.max(0.001, full * drop), bot = bd.top - h, tmid = (bd.t0 + bd.t1) / 2;
  bd.mesh.scale.y = h; bd.mesh.position.y = bot + h / 2; bd.mesh.visible = h > 0.02;
  bd.mat.bumpMap && (bd.mat.bumpMap.repeat.set(Math.max(1, (bd.t1 - bd.t0) * 6) / 14, 1));
}
