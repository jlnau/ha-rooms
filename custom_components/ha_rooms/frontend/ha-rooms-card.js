// Rooms: shared room renderer, live room store and the custom:room-cutaway-card.
// Rooms are kept by the ha_rooms integration and read over the websocket (ha_rooms/subscribe).
// Room coordinates are metres: x runs west to east, y runs north to south, from the room's north-west corner.
(function () {
  const HR = (window.haRooms = window.haRooms || {});
  if (HR._cardLoaded) return;
  HR._cardLoaded = true;

  const VIEWS = { nw: "North-west corner at back", ne: "North-east corner at back", se: "South-east corner at back", sw: "South-west corner at back" };
  const WARM = [250, 199, 117];
  HR.VIEWS = VIEWS;

  // ---------- Live room store ----------
  HR.rooms = HR.rooms || {};
  HR.order = HR.order || [];
  HR.loaded = false;
  HR.fire = () => window.dispatchEvent(new Event("room-cutaway-updated"));
  HR.ensure = (hass) => {
    if (!hass || !hass.connection || HR._sub) return;
    HR._sub = true;
    hass.connection
      .subscribeMessage((d) => {
        HR.rooms = d.rooms || {};
        HR.order = d.order || Object.keys(HR.rooms);
        HR.loaded = true;
        HR.fire();
      }, { type: "ha_rooms/subscribe" })
      .catch(() => { HR.failed = true; HR.fire(); });
  };
  HR.getRooms = () => {
    if (HR.loaded) return HR.rooms;
    return (window.roomCutaway && window.roomCutaway.rooms) || {};
  };
  HR.getOrder = () => {
    const rooms = HR.getRooms();
    const o = (HR.loaded ? HR.order : Object.keys(rooms)).filter((k) => rooms[k]);
    return o.concat(Object.keys(rooms).filter((k) => !o.includes(k)));
  };

  // ---------- Helpers ----------
  function shade(hex, f) {
    const n = parseInt(String(hex || "#B4B2A9").slice(1), 16);
    const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * f))));
    return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
  HR.esc = esc;
  HR.shade = shade;
  let clipSeq = 0;

  HR.LIGHT_TYPES = ["glow", "panel", "floor_lamp", "table_lamp", "downlights", "ceiling", "pendant", "spot", "strip", "tetris", "tree", "projector"];

  // ---------- Renderer ----------
  // ctx: { st(entityId) -> state object or null, view?: override }
  HR.renderRoom = function (room, ctx) {
    const st = ctx.st || (() => null);
    const isOn = (e) => { const s = e && st(e); return !!s && s.state === "on"; };
    const colOf = (e) => { const s = e && st(e); const rgb = (s && s.attributes && s.attributes.rgb_color) || WARM; return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`; };
    const alphaOf = (e, base) => { const s = e && st(e); const b = s && s.attributes && s.attributes.brightness != null ? s.attributes.brightness / 255 : 1; return (base * (0.35 + 0.65 * b)).toFixed(2); };

    const W = Number(room.size[0]), D = Number(room.size[1]), H = Number(room.height || 2.7);
    const view = ctx.view && VIEWS[ctx.view] ? ctx.view : VIEWS[room.view] ? room.view : "nw";
    const T = { nw: (x, y) => [x, y], ne: (x, y) => [y, W - x], se: (x, y) => [W - x, D - y], sw: (x, y) => [D - y, x] }[view];
    const U = view === "ne" || view === "sw" ? D : W, V = view === "ne" || view === "sw" ? W : D;
    const VW = 300, pad = 8;
    const s = (VW - 2 * pad) / ((U + V) * 0.866);
    const ox = pad + V * 0.866 * s, oy = pad + 6 + H * s;
    const VH = Math.ceil(oy + (U + V) * 0.5 * s + pad);
    const P = (x, y, z) => { const [u, v] = T(x, y); return [ox + (u - v) * 0.866 * s, oy + (u + v) * 0.5 * s - (z || 0) * s]; };
    const ps = (pts) => pts.map((p) => P(p[0], p[1], p[2] || 0).map((n) => n.toFixed(1)).join(",")).join(" ");
    const poly = (pts, fill, extra = "") => `<polygon points="${ps(pts)}" fill="${fill}" ${extra}/>`;
    const depth = (x, y) => { const [u, v] = T(x, y); return u + v; };
    const backSides = { nw: ["n", "w"], ne: ["e", "n"], se: ["s", "e"], sw: ["w", "s"] }[view];
    const sideLen = (side) => (side === "n" || side === "s" ? W : D);
    const sidePt = (side, t, z) => ({ n: [t, 0, z], s: [t, D, z], w: [0, t, z], e: [W, t, z] }[side]);
    const wallPt = (side, t, z, off = 0.02) => ({ n: [t, off, z], s: [t, D - off, z], w: [off, t, z], e: [W - off, t, z] }[side]);
    const wallFill = (side) => (backSides[0] === side ? "#F1EFE8" : "#D3D1C7");
    const segsOf = (side) => (room.sides && room.sides[side] && room.sides[side].length ? room.sides[side] : [[0, sideLen(side), "wall"]]);
    const clipId = "hrfl" + ++clipSeq;
    const items = (room.items || []).map((it, i) => ({ ...it, _i: i }));

    const lights = [...new Set(items.filter((i) => i.entity).map((i) => i.entity).concat(room.extra || []))].filter((e) => /^(light|switch)\./.test(e));
    const onCount = lights.filter(isOn).length;
    const sun = st("sun.sun");
    const dayMax = sun && sun.state === "above_horizon" ? 0.12 : 0.5;
    const dark = lights.length ? dayMax * (1 - onCount / lights.length) : 0;
    // Furniture and doors get the same dimming as the walls and floor, so they don't glow in a dark room.
    const dim = (hex) => {
      const n = parseInt(String(hex || "#B4B2A9").slice(1), 16), k = 0x2c;
      const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * (1 - dark) + k * dark));
      return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
    };
    const leaves = [];

    // Box with correct face order for the view
    const box = (x, y, z, col) => {
      col = dim(col);
      const x0 = Math.min(x[0], x[1]), x1 = Math.max(x[0], x[1]), y0 = Math.min(y[0], y[1]), y1 = Math.max(y[0], y[1]);
      const front = shade(col, 0.82), side = shade(col, 0.68);
      const faces = [
        { f: front, pts: [[x0, y1, z[0]], [x1, y1, z[0]], [x1, y1, z[1]], [x0, y1, z[1]]] },
        { f: front, pts: [[x0, y0, z[0]], [x1, y0, z[0]], [x1, y0, z[1]], [x0, y0, z[1]]] },
        { f: side, pts: [[x1, y0, z[0]], [x1, y1, z[0]], [x1, y1, z[1]], [x1, y0, z[1]]] },
        { f: side, pts: [[x0, y0, z[0]], [x0, y1, z[0]], [x0, y1, z[1]], [x0, y0, z[1]]] },
      ].map((fc) => ({ ...fc, d: fc.pts.reduce((a, p) => a + depth(p[0], p[1]), 0) }));
      faces.sort((a, b) => a.d - b.d);
      return faces.slice(2).map((fc) => poly(fc.pts, fc.f)).join("") + poly([[x0, y0, z[1]], [x1, y0, z[1]], [x1, y1, z[1]], [x0, y1, z[1]]], col);
    };
    const boxDepth = (b) => Math.max(depth(b.x[0], b.y[0]), depth(b.x[1], b.y[0]), depth(b.x[0], b.y[1]), depth(b.x[1], b.y[1]));
    const parts = (list) => list.map((b) => ({ ...b, d: boxDepth(b) + b.z[0] * 0.001 })).sort((a, b) => a.d - b.d).map((b) => box(b.x, b.y, b.z, b.col)).join("");

    // Doors and windows; an opening with a sensor shows whether it is open.
    const opOpen = (op) => {
      const s = op.entity && st(op.entity);
      if (!s || s.state === "unavailable" || s.state === "unknown") return null;
      if (op.entity.startsWith("cover.")) return ["open", "opening", "closing"].includes(s.state) || (s.attributes && s.attributes.current_position > 0);
      return s.state === "on";
    };
    const OPEN_COL = "#D85A30";
    function drawOpening(op, side, front) {
      const sill = Number(op.sill || 0), head = Number(op.head || 2.1);
      const a = Math.min(op.from, op.to), b = Math.max(op.from, op.to), L = b - a;
      const open = opOpen(op);
      const quad = (t0, t1, z0, z1, off = 0) => [wallPt(side, t0, z0, off), wallPt(side, t1, z0, off), wallPt(side, t1, z1, off), wallPt(side, t0, z1, off)];
      const line = (p0, p1, col, w, extra = "") => { const A = P(...p0), B = P(...p1); return `<line x1="${A[0].toFixed(1)}" y1="${A[1].toFixed(1)}" x2="${B[0].toFixed(1)}" y2="${B[1].toFixed(1)}" stroke="${col}" stroke-width="${w}" ${extra}/>`; };
      // Door leaf swung 60 degrees into the room. It hinges at the end nearer a corner, unless the
      // opening says otherwise (hinge: "start" or "end"). It is sorted with the furniture by depth,
      // so whatever is nearer the viewer is drawn in front.
      const leaf = () => {
        const len = Math.min(L, 1.0), ang = Math.PI / 3, ca = len * Math.cos(ang), off = 0.03 + len * Math.sin(ang);
        const sideLenNow = side === "n" || side === "s" ? W : D;
        const atStart = op.hinge === "start" ? true : op.hinge === "end" ? false : a <= sideLenNow - b;
        const h = atStart ? a : b, t = atStart ? a + ca : b - ca;
        const base = [wallPt(side, h, sill, 0.03), wallPt(side, t, sill, off)];
        const A = P(...base[0]), B = P(...base[1]);
        const svg = (op.entity ? `<g data-m="${esc(op.entity)}">` : "<g>") +
          `<line x1="${A[0].toFixed(1)}" y1="${A[1].toFixed(1)}" x2="${B[0].toFixed(1)}" y2="${B[1].toFixed(1)}" stroke="#2C2C2A" stroke-opacity=".35" stroke-width="3" stroke-linecap="round"/>` +
          poly([base[0], base[1], wallPt(side, t, head, off), wallPt(side, h, head, 0.03)], dim("#BA7517"), `stroke="${dim("#854F0B")}" stroke-width=".6"`) +
          poly([wallPt(side, h, head, 0.03), wallPt(side, t, head, off), wallPt(side, t, head + 0.04, off), wallPt(side, h, head + 0.04, 0.03)], dim("#D3D1C7")) + "</g>";
        leaves.push({ d: Math.max(depth(base[0][0], base[0][1]), depth(base[1][0], base[1][1])), svg, fp: [T(base[0][0], base[0][1]), T(base[1][0], base[1][1])] });
        return "";
      };
      const wrap = (inner) => (op.entity ? `<g data-m="${esc(op.entity)}" data-n="${esc(op.name || (st(op.entity) && st(op.entity).attributes.friendly_name) || op.entity)}">${inner}</g>` : inner);
      const swingsIn = op.kind === "door" && op.swing !== "out" && L <= 2.5;
      if (front) {
        let inner = line(wallPt(side, a, 0.13, 0), wallPt(side, b, 0.13, 0), open ? OPEN_COL : "#888780", 3, 'stroke-linecap="round"');
        if (open && swingsIn) inner += leaf();
        return wrap(inner);
      }
      const g = op.kind === "screen" ? "#9FE1CB" : op.kind === "door" ? "#BA7517" : "#B5D4F4";
      let inner = "";
      if (op.kind === "pocket") {
        // Cavity slider: the door slides into the wall at its start end.
        if (open) {
          inner += poly(quad(a, b, sill, head, 0.005), "#2C2C2A", 'fill-opacity=".45"');
          inner += poly(quad(a, a + 0.05, sill, head, 0.01), "#BA7517", 'fill-opacity=".8"');
        } else {
          inner += poly(quad(a, b, sill, head, 0.005), "#BA7517", 'fill-opacity=".7" stroke="#5F5E5A" stroke-width=".8"');
          inner += line(wallPt(side, b - 0.08, 0.9, 0.02), wallPt(side, b - 0.08, 1.15, 0.02), "#444441", 1.6, 'stroke-linecap="round"');
        }
      } else if (op.kind === "door") {
        if (open) {
          inner += poly(quad(a, b, sill, head, 0.005), "#2C2C2A", 'fill-opacity=".45"');
          if (L > 2.5) inner += poly(quad(a, b, head - 0.18, head, 0.02), "#888780", 'stroke="#5F5E5A" stroke-width=".6"');
          else if (swingsIn) leaf();
        } else {
          inner += poly(quad(a, b, sill, head, 0.005), g, 'fill-opacity=".7" stroke="#5F5E5A" stroke-width=".8"');
          if (L <= 2.5) { const k = P(...wallPt(side, b - 0.1, 1.0, 0.02)); inner += `<circle cx="${k[0].toFixed(1)}" cy="${k[1].toFixed(1)}" r="1.4" fill="#444441"/>`; }
        }
      } else {
        // Glass in equal panels (op.panels), or the older two-panel split. op.moving is the panel
        // (counted from the west or north end) that slides open; the sensor belongs to it.
        const sliding = op.kind === "slider" || op.kind === "screen";
        const n = Math.max(1, Math.round(Number(op.panels) || (sliding ? 2 : 1)));
        const edges = op.panels ? Array.from({ length: n + 1 }, (_, i) => a + (L * i) / n) : sliding ? [a, a + L * (op.split || 0.5), b] : [a, b];
        const np = edges.length - 1;
        const mv = Math.min(np, Math.max(1, Math.round(Number(op.moving) || 1))) - 1;
        inner += poly(quad(a, b, sill, head, 0.005), g, 'fill-opacity=".85" stroke="#5F5E5A" stroke-width=".8"');
        if (sliding && open) {
          const p0 = edges[mv], p1 = edges[mv + 1], pw = p1 - p0, dir = mv < np - 1 ? 1 : -1;
          inner += poly(quad(p0, p1, sill, head, 0.006), "#2C2C2A", 'fill-opacity=".45"');
          inner += line(wallPt(side, p0, sill + 0.01, 0.01), wallPt(side, p1, sill + 0.01, 0.01), OPEN_COL, 2.4);
          const q0 = p0 + dir * pw * 0.85, q1 = p1 + dir * pw * 0.85;
          edges.slice(1, -1).forEach((m) => { inner += line(wallPt(side, m, sill, 0.01), wallPt(side, m, head, 0.01), "#5F5E5A", 1.2); });
          inner += poly(quad(q0, q1, sill, head, 0.03), shade(g, 0.9), 'fill-opacity=".9" stroke="#2C2C2A" stroke-width="1.6"');
        } else {
          edges.slice(1, -1).forEach((m) => { inner += line(wallPt(side, m, sill, 0.01), wallPt(side, m, head, 0.01), "#5F5E5A", 1.2); });
          if (open && op.kind === "window") inner += line(wallPt(side, a, sill, 0.01), wallPt(side, b, sill, 0.01), OPEN_COL, 2.4);
        }
      }
      inner = wrap(inner);
      // Roller blinds over the opening, drawn in front of the glass. Each covers part of the opening
      // (from/to are fractions of its width from the west or north end); layer 1 is against the glass.
      (op.blinds || []).map((bl, i) => ({ ...bl, _l: Number(bl.layer) || i + 1 })).sort((x, y) => x._l - y._l).forEach((bl) => {
        const f0 = Math.max(0, Math.min(1, Number(bl.from) || 0)), f1 = Math.max(0, Math.min(1, bl.to == null ? 1 : Number(bl.to)));
        const t0 = a + L * Math.min(f0, f1) + 0.01, t1 = a + L * Math.max(f0, f1) - 0.01;
        if (t1 <= t0) return;
        const bs = bl.entity && st(bl.entity);
        let pos = 100;
        if (bs && bs.attributes && bs.attributes.current_position != null) pos = Number(bs.attributes.current_position);
        else if (bs) pos = bs.state === "closed" ? 0 : 100;
        const top = Math.min(H - 0.02, head + 0.08), drop = (top - sill) * (1 - pos / 100), bot = top - drop;
        const off = 0.04 + 0.04 * bl._l, sheer = bl.type === "sheer";
        const col = bl.color || (sheer ? "#F1EFE8" : "#5F5E5A");
        let gfx = "";
        if (drop > 0.02) gfx += poly(quad(t0, t1, bot, top, off), sheer ? col : dim(col), sheer ? 'fill-opacity=".5" stroke="#B4B2A9" stroke-width=".4"' : `fill-opacity=".95" stroke="${dim("#444441")}" stroke-width=".4"`);
        gfx += line(wallPt(side, t0, bot, off), wallPt(side, t1, bot, off), sheer ? "#B4B2A9" : dim("#2C2C2A"), 1.6, 'stroke-linecap="round"');
        gfx += poly(quad(t0 - 0.01, t1 + 0.01, top, top + 0.07, off), dim(sheer ? "#D3D1C7" : "#888780"), `stroke="${dim("#5F5E5A")}" stroke-width=".4"`);
        // An invisible band under the roll makes a rolled-up blind easy to tap.
        const hit = poly(quad(t0, t1, Math.max(sill, Math.min(bot, top - 0.35)), top + 0.07, off), "#000", 'fill-opacity="0"');
        inner += bl.entity ? `<g data-e="${esc(bl.entity)}" data-n="${esc(bl.name || (bs && bs.attributes.friendly_name) || bl.entity)}">${hit}${gfx}</g>` : gfx;
      });
      return inner;
    }

    let o = "";
    o += poly([[0, 0], [W, 0], [W, D], [0, D]], room.outdoor ? "#B4B2A9" : room.floor || "#D3C3A5");
    if (room.outdoor) for (let gx = 0.5; gx < W; gx += 0.5) o += `<polyline points="${ps([[gx, 0], [gx, D]])}" fill="none" stroke="#888780" stroke-width=".4"/>`;
    items.filter((it) => it.type === "rug").forEach((it) => {
      o += poly([[it.x[0], it.y[0], 0.005], [it.x[1], it.y[0], 0.005], [it.x[1], it.y[1], 0.005], [it.x[0], it.y[1], 0.005]], it.color || "#AFA9EC");
    });

    backSides.forEach((side) => {
      segsOf(side).forEach(([a, b, k]) => {
        if (k === "wall") o += poly([sidePt(side, a, 0), sidePt(side, b, 0), sidePt(side, b, H), sidePt(side, a, H)], wallFill(side), 'stroke="#888780" stroke-width=".5"');
        else o += `<polyline points="${ps([sidePt(side, a, 0), sidePt(side, b, 0)])}" fill="none" stroke="#5F5E5A" stroke-width="1" stroke-dasharray="3 3"/>`;
      });
      (room.openings || []).filter((op) => op.side === side).forEach((op) => { o += drawOpening(op, side, false); });
    });
    ["n", "e", "s", "w"].filter((x) => !backSides.includes(x)).forEach((side) => {
      segsOf(side).forEach(([a, b, k]) => {
        if (k === "wall") o += poly([sidePt(side, a, 0), sidePt(side, b, 0), sidePt(side, b, 0.12), sidePt(side, a, 0.12)], "#5F5E5A");
        else o += `<polyline points="${ps([sidePt(side, a, 0), sidePt(side, b, 0)])}" fill="none" stroke="#5F5E5A" stroke-width="1" stroke-dasharray="3 3"/>`;
      });
      (room.openings || []).filter((op) => op.side === side && op.entity).forEach((op) => { o += drawOpening(op, side, true); });
    });

    // Light washes
    let washes = "", floorW = "";
    items.forEach((it) => {
      if (!it.entity || !isOn(it.entity)) return;
      const c = colOf(it.entity);
      const pool = (x, y, r, a) => (floorW += poly([[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]], c, `fill-opacity="${alphaOf(it.entity, a)}"`));
      if ((it.type === "downlights" || it.type === "pendant") && it.points) it.points.forEach((p) => { pool(p[0], p[1], 0.9, 0.22); pool(p[0], p[1], 0.45, 0.25); });
      if (it.type === "ceiling") { pool(it.at[0], it.at[1], 1.6, 0.2); pool(it.at[0], it.at[1], 0.8, 0.25); }
      if (it.type === "floor_lamp") pool(it.at[0], it.at[1], 0.9, 0.25);
      if (it.type === "table_lamp") pool(it.at[0], it.at[1], 0.6, 0.18);
      if (it.type === "spot") pool(it.at[0], it.at[1], 0.3, 0.35);
      if (it.type === "glow" || it.type === "panel") {
        const p2 = it.type === "glow" ? 0.15 : 0.25;
        washes += poly([wallPt(it.side, it.from - p2, it.z[0] - p2, 0.01), wallPt(it.side, it.to + p2, it.z[0] - p2, 0.01), wallPt(it.side, it.to + p2, it.z[1] + p2, 0.01), wallPt(it.side, it.from - p2, it.z[1] + p2, 0.01)], c, `fill-opacity="${alphaOf(it.entity, 0.45)}"`);
      }
      if (it.type === "projector") {
        let seed = 7;
        const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
        for (let k = 0; k < 40; k++) {
          const side = backSides[k % 2];
          const p = P(...wallPt(side, rnd() * sideLen(side), 1.3 + rnd() * (H - 1.4), 0.01));
          washes += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${k % 3 ? 0.9 : 1.6}" fill="${k % 4 ? "#CECBF6" : "#9FE1CB"}"/>`;
        }
      }
      if (it.type === "strip") {
        const a = P(...it.from), b = P(...it.to);
        washes += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${c}" stroke-opacity="${alphaOf(it.entity, 0.35)}" stroke-width="9" stroke-linecap="round"/>`;
      }
    });
    o += poly([[0, 0], [W, 0], [W, D], [0, D]], "#2C2C2A", `fill-opacity="${dark.toFixed(2)}"`);
    backSides.forEach((side) => {
      o += poly([sidePt(side, 0, 0), sidePt(side, sideLen(side), 0), sidePt(side, sideLen(side), H), sidePt(side, 0, H)], "#2C2C2A", `fill-opacity="${dark.toFixed(2)}"`);
    });
    o += `<defs><clipPath id="${clipId}"><polygon points="${ps([[0, 0], [W, 0], [W, D], [0, D]])}"/></clipPath></defs><g clip-path="url(#${clipId})">${floorW}</g>` + washes;

    // Items far to near
    const refPt = (it) => {
      if (it.at) return it.at;
      if (it.x) return [(it.x[0] + it.x[1]) / 2, (it.y[0] + it.y[1]) / 2];
      if (it.points && it.points.length) return it.points[0];
      if (it.side) { const p = wallPt(it.side, (it.from + it.to) / 2, 0); return [p[0], p[1]]; }
      if (it.from) return it.from;
      return [0, 0];
    };
    const order = (it) => {
      if (it.type === "downlights" || it.type === "pendant" || it.type === "ceiling") return 1000;
      if (it.x && it.y) return boxDepth(it) - 0.01 + (it.z ? it.z[0] * 0.001 : 0);
      const r = refPt(it);
      return depth(r[0], r[1]) + (it.at && it.at[2] > 0 ? 20 : 0);
    };
    // Work out what is in front of what. Each thing gets a footprint on the floor (in view
    // coordinates); two footprints that a line can separate tell us which one is nearer the viewer.
    const footprint = (it) => {
      if (it.type === "downlights" || it.type === "pendant" || it.type === "ceiling") return null;
      if (it.x && it.y) return [[it.x[0], it.y[0]], [it.x[1], it.y[0]], [it.x[1], it.y[1]], [it.x[0], it.y[1]]].map((p) => T(p[0], p[1]));
      if (it.side && it.from != null) { const a = wallPt(it.side, it.from, 0, 0.02), b = wallPt(it.side, it.to, 0, 0.02); return [T(a[0], a[1]), T(b[0], b[1])]; }
      if (it.from && it.to) return [T(it.from[0], it.from[1]), T(it.to[0], it.to[1])];
      if (it.at) { const r = it.type === "plant" ? 0.2 : 0.15, [x, y] = it.at; return [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]].map((p) => T(p[0], p[1])); }
      return null;
    };
    const axesOf = (fp) => {
      const ax = [];
      for (let i = 0; i < fp.length; i++) {
        const p = fp[i], q = fp[(i + 1) % fp.length];
        const dx = q[0] - p[0], dy = q[1] - p[1];
        if (Math.abs(dx) + Math.abs(dy) < 1e-9) continue;
        ax.push([-dy, dx]);
        if (fp.length === 2) { ax.push([dx, dy]); break; }
      }
      return ax;
    };
    // -1: a is behind b, 1: a is in front of b, 0: they don't decide it (overlapping footprints).
    const compare = (a, b) => {
      for (const n of axesOf(a.fp).concat(axesOf(b.fp))) {
        const toward = n[0] + n[1];
        if (Math.abs(toward) < 1e-6) continue;
        const pa = a.fp.map((p) => p[0] * n[0] + p[1] * n[1]), pb = b.fp.map((p) => p[0] * n[0] + p[1] * n[1]);
        const aMin = Math.min(...pa), aMax = Math.max(...pa), bMin = Math.min(...pb), bMax = Math.max(...pb);
        if (aMax <= bMin + 1e-6) return toward > 0 ? -1 : 1;
        if (bMax <= aMin + 1e-6) return toward > 0 ? 1 : -1;
      }
      return 0;
    };
    const list = items.filter((it) => it.type !== "rug").map((it) => ({ d: order(it), svg: drawItem(it), fp: footprint(it) })).concat(leaves);
    const last = list.filter((x) => !x.fp).sort((a, b) => a.d - b.d);
    const nodes = list.filter((x) => x.fp);
    const behind = nodes.map(() => new Set());
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const c = compare(nodes[i], nodes[j]);
      if (c < 0) behind[j].add(i); else if (c > 0) behind[i].add(j);
    }
    const done = new Array(nodes.length).fill(false);
    for (let k = 0; k < nodes.length; k++) {
      let pick = -1;
      for (let i = 0; i < nodes.length; i++) {
        if (done[i] || [...behind[i]].some((j) => !done[j])) continue;
        if (pick < 0 || nodes[i].d < nodes[pick].d) pick = i;
      }
      if (pick < 0) for (let i = 0; i < nodes.length; i++) if (!done[i] && (pick < 0 || nodes[i].d < nodes[pick].d)) pick = i;
      done[pick] = true;
      o += nodes[pick].svg;
    }
    last.forEach((x) => { o += x.svg; });

    function drawItem(it) {
      const on = it.entity ? isOn(it.entity) : false;
      const c = it.entity ? colOf(it.entity) : "#FAC775";
      const off = "#B4B2A9";
      const pt = (x, y, z) => P(x, y, z).map((n) => n.toFixed(1));
      const wrap = (inner, hit) => (it.entity ? `<g data-e="${esc(it.entity)}" data-n="${esc(it.name || it.entity)}">${hit || ""}${inner}</g>` : inner);
      switch (it.type) {
        case "box": return box(it.x, it.y, it.z, it.color || "#B4B2A9");
        case "couch": {
          const col = it.color || "#888780", zs = Number(it.seat || 0.42), back = it.back || "n";
          const [x0, x1] = [Math.min(...it.x), Math.max(...it.x)], [y0, y1] = [Math.min(...it.y), Math.max(...it.y)];
          const bt = 0.22, at = 0.15;
          const list = [{ x: [x0, x1], y: [y0, y1], z: [0, zs], col }];
          if (back === "n") list.push({ x: [x0, x1], y: [y0, y0 + bt], z: [zs, 0.85], col: shade(col, 0.92) });
          if (back === "s") list.push({ x: [x0, x1], y: [y1 - bt, y1], z: [zs, 0.85], col: shade(col, 0.92) });
          if (back === "w") list.push({ x: [x0, x0 + bt], y: [y0, y1], z: [zs, 0.85], col: shade(col, 0.92) });
          if (back === "e") list.push({ x: [x1 - bt, x1], y: [y0, y1], z: [zs, 0.85], col: shade(col, 0.92) });
          if (back === "n" || back === "s") { list.push({ x: [x0, x0 + at], y: [y0, y1], z: [zs, 0.62], col }); list.push({ x: [x1 - at, x1], y: [y0, y1], z: [zs, 0.62], col }); }
          else { list.push({ x: [x0, x1], y: [y0, y0 + at], z: [zs, 0.62], col }); list.push({ x: [x0, x1], y: [y1 - at, y1], z: [zs, 0.62], col }); }
          return parts(list);
        }
        case "table": {
          const col = it.color || "#BA7517", h = Number(it.h || 0.75), leg = shade(col, 0.7);
          const [x0, x1] = [Math.min(...it.x), Math.max(...it.x)], [y0, y1] = [Math.min(...it.y), Math.max(...it.y)];
          const i = 0.08, l = 0.07;
          return parts([
            { x: [x0 + i, x0 + i + l], y: [y0 + i, y0 + i + l], z: [0, h - 0.05], col: leg },
            { x: [x1 - i - l, x1 - i], y: [y0 + i, y0 + i + l], z: [0, h - 0.05], col: leg },
            { x: [x0 + i, x0 + i + l], y: [y1 - i - l, y1 - i], z: [0, h - 0.05], col: leg },
            { x: [x1 - i - l, x1 - i], y: [y1 - i - l, y1 - i], z: [0, h - 0.05], col: leg },
          ]) + box([x0, x1], [y0, y1], [h - 0.05, h], col);
        }
        case "bed": {
          const col = it.color || "#888780", head = it.head || "n";
          const [x0, x1] = [Math.min(...it.x), Math.max(...it.x)], [y0, y1] = [Math.min(...it.y), Math.max(...it.y)];
          const list = [{ x: [x0, x1], y: [y0, y1], z: [0, 0.35], col }, { x: [x0 + 0.03, x1 - 0.03], y: [y0 + 0.03, y1 - 0.03], z: [0.35, 0.55], col: "#F1EFE8" }];
          const hb = 0.08, pw = 0.35;
          if (head === "n") { list.push({ x: [x0, x1], y: [y0, y0 + hb], z: [0, 1.0], col: shade(col, 0.85) }); list.push({ x: [x0 + 0.1, x1 - 0.1], y: [y0 + hb + 0.05, y0 + hb + 0.05 + pw], z: [0.55, 0.65], col: "#FFFFFF" }); }
          if (head === "s") { list.push({ x: [x0, x1], y: [y1 - hb, y1], z: [0, 1.0], col: shade(col, 0.85) }); list.push({ x: [x0 + 0.1, x1 - 0.1], y: [y1 - hb - 0.05 - pw, y1 - hb - 0.05], z: [0.55, 0.65], col: "#FFFFFF" }); }
          if (head === "w") { list.push({ x: [x0, x0 + hb], y: [y0, y1], z: [0, 1.0], col: shade(col, 0.85) }); list.push({ x: [x0 + hb + 0.05, x0 + hb + 0.05 + pw], y: [y0 + 0.1, y1 - 0.1], z: [0.55, 0.65], col: "#FFFFFF" }); }
          if (head === "e") { list.push({ x: [x1 - hb, x1], y: [y0, y1], z: [0, 1.0], col: shade(col, 0.85) }); list.push({ x: [x1 - hb - 0.05 - pw, x1 - hb - 0.05], y: [y0 + 0.1, y1 - 0.1], z: [0.55, 0.65], col: "#FFFFFF" }); }
          return parts(list);
        }
        case "tv": return poly([wallPt(it.side, it.from, it.z[0], 0.03), wallPt(it.side, it.to, it.z[0], 0.03), wallPt(it.side, it.to, it.z[1], 0.03), wallPt(it.side, it.from, it.z[1], 0.03)], "#2C2C2A");
        case "glow": {
          const hit = poly([wallPt(it.side, it.from, it.z[0]), wallPt(it.side, it.to, it.z[0]), wallPt(it.side, it.to, it.z[1]), wallPt(it.side, it.from, it.z[1])], "transparent");
          const mid = (it.from + it.to) / 2, zm = (it.z[0] + it.z[1]) / 2;
          const vert = it.z[1] - it.z[0] > it.to - it.from;
          const a = vert ? wallPt(it.side, mid, it.z[0] + 0.1, 0.025) : wallPt(it.side, it.from + 0.1, zm, 0.025);
          const b = vert ? wallPt(it.side, mid, it.z[1] - 0.1, 0.025) : wallPt(it.side, it.to - 0.1, zm, 0.025);
          const A = P(...a), B = P(...b);
          return wrap(`<line x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}" stroke="${on ? c : dim("#5F5E5A")}" stroke-width="3" stroke-linecap="round"/>`, hit);
        }
        case "panel": {
          const q = [wallPt(it.side, it.from, it.z[0]), wallPt(it.side, it.to, it.z[0]), wallPt(it.side, it.to, it.z[1]), wallPt(it.side, it.from, it.z[1])];
          const zm = (it.z[0] + it.z[1]) / 2;
          let inner = poly(q, on ? c : dim("#888780"), 'stroke="#5F5E5A" stroke-width=".6"');
          [(it.from * 2 + it.to) / 3, (it.from + it.to * 2) / 3].forEach((m) => { const A = P(...wallPt(it.side, m, it.z[0])), B = P(...wallPt(it.side, m, it.z[1])); inner += `<line x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}" stroke="#5F5E5A" stroke-width=".6"/>`; });
          const A = P(...wallPt(it.side, it.from, zm)), B = P(...wallPt(it.side, it.to, zm));
          inner += `<line x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}" stroke="#5F5E5A" stroke-width=".6"/>`;
          return wrap(inner);
        }
        case "floor_lamp": {
          const [x, y] = it.at, h = Number(it.h || 1.55);
          const b = pt(x, y, 0), t = pt(x, y, h);
          return wrap(`<rect x="${t[0] - 12}" y="${t[1] - 20}" width="24" height="${b[1] - t[1] + 26}" fill="transparent"/>
            <ellipse cx="${b[0]}" cy="${b[1]}" rx="6" ry="3" fill="#444441"/><line x1="${b[0]}" y1="${b[1]}" x2="${t[0]}" y2="${t[1]}" stroke="${dim("#444441")}" stroke-width="1.6"/>
            ${on ? `<circle cx="${t[0]}" cy="${t[1] - 7}" r="16" fill="${c}" fill-opacity="${alphaOf(it.entity, 0.35)}"/>` : ""}
            <circle cx="${t[0]}" cy="${t[1] - 7}" r="8" fill="${on ? "#FAEEDA" : dim("#D3D1C7")}" stroke="#888780" stroke-width=".6"/>`);
        }
        case "table_lamp": {
          const [x, y, z] = [it.at[0], it.at[1], Number(it.at[2] || 0.75)];
          const b = pt(x, y, z), t = pt(x, y, z + 0.25), top = pt(x, y, z + 0.42);
          return wrap(`<rect x="${b[0] - 10}" y="${top[1] - 6}" width="20" height="${b[1] - top[1] + 10}" fill="transparent"/>
            ${on ? `<circle cx="${t[0]}" cy="${(Number(t[1]) + Number(top[1])) / 2}" r="12" fill="${c}" fill-opacity="${alphaOf(it.entity, 0.4)}"/>` : ""}
            <ellipse cx="${b[0]}" cy="${b[1]}" rx="4" ry="2" fill="#444441"/><line x1="${b[0]}" y1="${b[1]}" x2="${t[0]}" y2="${t[1]}" stroke="#444441" stroke-width="1.4"/>
            <path d="M${t[0] - 7} ${t[1]} L${top[0] - 4} ${top[1]} L${Number(top[0]) + 4} ${top[1]} L${Number(t[0]) + 7} ${t[1]} Z" fill="${on ? "#FAEEDA" : dim("#D3D1C7")}" stroke="#888780" stroke-width=".6"/>`);
        }
        case "downlights": {
          let inner = "";
          (it.points || []).forEach((p) => {
            const q = pt(p[0], p[1], H - 0.02);
            inner += `<circle cx="${q[0]}" cy="${q[1]}" r="10" fill="transparent"/>${on ? `<circle cx="${q[0]}" cy="${q[1]}" r="7" fill="${c}" fill-opacity="${alphaOf(it.entity, 0.45)}"/>` : ""}<ellipse cx="${q[0]}" cy="${q[1]}" rx="4" ry="2.2" fill="${on ? "#FAEEDA" : dim("#888780")}" stroke="#5F5E5A" stroke-width=".5"/>`;
          });
          return wrap(inner);
        }
        case "ceiling": {
          const q = pt(it.at[0], it.at[1], H - 0.05);
          return wrap(`<circle cx="${q[0]}" cy="${q[1]}" r="16" fill="transparent"/>${on ? `<circle cx="${q[0]}" cy="${q[1]}" r="15" fill="${c}" fill-opacity="${alphaOf(it.entity, 0.4)}"/>` : ""}<ellipse cx="${q[0]}" cy="${q[1]}" rx="10" ry="5" fill="${on ? "#FAEEDA" : dim("#D3D1C7")}" stroke="#888780" stroke-width=".6"/>`);
        }
        case "pendant": {
          let inner = "";
          (it.points || []).forEach((p) => {
            const top = pt(p[0], p[1], H), bot = pt(p[0], p[1], Number(it.drop || 1.6));
            inner += `<rect x="${bot[0] - 10}" y="${top[1]}" width="20" height="${bot[1] - top[1] + 12}" fill="transparent"/><line x1="${top[0]}" y1="${top[1]}" x2="${bot[0]}" y2="${bot[1]}" stroke="#5F5E5A" stroke-width=".8"/>
              ${on ? `<circle cx="${bot[0]}" cy="${Number(bot[1]) + 3}" r="11" fill="${c}" fill-opacity="${alphaOf(it.entity, 0.4)}"/>` : ""}
              <path d="M${bot[0] - 7} ${Number(bot[1]) + 5} Q${bot[0]} ${bot[1] - 6} ${Number(bot[0]) + 7} ${Number(bot[1]) + 5} Z" fill="${on ? "#EF9F27" : dim("#5F5E5A")}"/>
              <ellipse cx="${bot[0]}" cy="${Number(bot[1]) + 5}" rx="7" ry="1.6" fill="${on ? "#FAEEDA" : dim("#888780")}"/>`;
          });
          return wrap(inner);
        }
        case "spot": {
          const a = pt(it.at[0], it.at[1], Number(it.at[2] || 2.2));
          return wrap(`<circle cx="${a[0]}" cy="${a[1]}" r="9" fill="transparent"/><circle cx="${a[0]}" cy="${a[1]}" r="2.6" fill="${on ? "#FAEEDA" : dim("#5F5E5A")}" stroke="${on ? c : dim("#444441")}" stroke-width="1"/>`);
        }
        case "strip": {
          const a = P(...it.from), b = P(...it.to);
          return wrap(`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="transparent" stroke-width="14"/><line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${on ? c : dim("#5F5E5A")}" stroke-width="2.2" stroke-linecap="round"/>`);
        }
        case "tetris": {
          const [x, y] = it.at, z = Number(it.at[2] || 0), u = 0.12;
          const cols = on ? ["#ED93B1", "#97C459", "#85B7EB"] : [off, off, off];
          const hp = pt(x + u, y, z + u);
          return wrap(`<circle cx="${hp[0]}" cy="${hp[1]}" r="10" fill="transparent"/>` +
            box([x, x + u], [y - 0.07, y + 0.07], [z, z + u], cols[0]) + box([x + u, x + 2 * u], [y - 0.07, y + 0.07], [z, z + u], cols[1]) + box([x + u * 0.5, x + u * 1.5], [y - 0.07, y + 0.07], [z + u, z + 2 * u], cols[2]));
        }
        case "tree": {
          const [x, y] = it.at, z = Number(it.at[2] || 0);
          const b1 = pt(x - 0.15, y, z), b2 = pt(x + 0.15, y, z), tp = pt(x, y, z + 0.5);
          return wrap(`<circle cx="${tp[0]}" cy="${Number(tp[1]) + 8}" r="11" fill="transparent"/><polygon points="${b1.join(",")} ${b2.join(",")} ${tp.join(",")}" fill="${on ? "#639922" : dim("#5F5E5A")}"/><circle cx="${tp[0]}" cy="${tp[1]}" r="2.4" fill="${on ? "#FAC775" : dim("#888780")}"/>`);
        }
        case "projector": {
          const b = pt(it.at[0], it.at[1], 0);
          return wrap(`<circle cx="${b[0]}" cy="${b[1] - 6}" r="12" fill="transparent"/><ellipse cx="${b[0]}" cy="${b[1] - 4}" rx="7" ry="5" fill="${on ? "#7F77DD" : dim("#5F5E5A")}"/><circle cx="${b[0]}" cy="${b[1] - 7}" r="2" fill="${on ? "#CECBF6" : dim("#888780")}"/>`);
        }
        case "plant": {
          const b = pt(it.at[0], it.at[1], 0);
          return `<rect x="${b[0] - 4}" y="${b[1] - 7}" width="8" height="7" fill="${dim("#854F0B")}"/><ellipse cx="${b[0]}" cy="${b[1] - 17}" rx="7" ry="11" fill="${dim("#639922")}"/>`;
        }
      }
      return "";
    }

    return { svg: o, VW, VH, lights, onCount };
  };

  // ---------- Card ----------
  class RoomCutawayCard extends HTMLElement {
    static getConfigElement() { return document.createElement("room-cutaway-card-editor"); }
    static getStubConfig() { return { room: HR.getOrder()[0] || "" }; }
    setConfig(c) { if (!c) throw new Error("Invalid config"); this._c = { ...c }; this._sig = null; this._render(); }
    getCardSize() { return 5; }
    getGridOptions() { return { columns: 12, min_columns: 6, rows: "auto" }; }
    connectedCallback() {
      this._onLib = () => { this._sig = null; this._render(); };
      window.addEventListener("room-cutaway-updated", this._onLib);
    }
    disconnectedCallback() { window.removeEventListener("room-cutaway-updated", this._onLib); }
    set hass(h) {
      this._hass = h;
      HR.ensure(h);
      const room = this._room();
      if (!room) { if (this._sig !== "none") { this._sig = "none"; this._render(); } return; }
      const ents = this._entities(room);
      const sig = ents.map((e) => { const s = h.states[e]; return s ? s.state + (s.attributes.brightness || "") + (s.attributes.rgb_color || "") : "x"; }).join("|") + (h.states["sun.sun"] ? h.states["sun.sun"].state : "");
      if (sig !== this._sig) { this._sig = sig; this._render(); }
    }
    _room() { return this._c && HR.getRooms()[this._c.room]; }
    _entities(room) {
      const s = new Set();
      (room.items || []).forEach((i) => i.entity && s.add(i.entity));
      (room.extra || []).forEach((e) => s.add(e));
      (room.openings || []).forEach((op) => op.entity && s.add(op.entity));
      return [...s];
    }
    _st(e) { return e && this._hass ? this._hass.states[e] : null; }
    _render() {
      if (!this.shadowRoot) this.attachShadow({ mode: "open" });
      const room = this._room();
      if (!room) {
        const waiting = !HR.loaded && !HR.failed && this._c && this._c.room;
        this.shadowRoot.innerHTML = `<ha-card><div style="padding:16px;color:var(--secondary-text-color)">${waiting ? "Loading room…" : this._c && this._c.room ? "Room not found: " + esc(this._c.room) + ". Open Rooms in the sidebar to check it." : "Choose a room in the card editor."}</div></ha-card>`;
        return;
      }
      const r = HR.renderRoom(room, { st: (e) => this._st(e), view: this._c.view });
      const title = this._c.title != null && this._c.title !== "" ? this._c.title : room.name;
      const chips = (room.extra || []).filter((e) => this._st(e) && this._st(e).state !== "unavailable").map((e) => {
        const st = this._st(e), on = st.state === "on";
        const rgb = (st.attributes.rgb_color || WARM);
        const n = st.attributes.friendly_name || e;
        return `<button class="chip ${on ? "on" : ""}" data-e="${esc(e)}" data-n="${esc(n)}"><span class="dot" style="background:${on ? `rgb(${rgb[0]},${rgb[1]},${rgb[2]})` : "var(--disabled-text-color,#999)"}"></span>${esc(n)}</button>`;
      }).join("");
      this.shadowRoot.innerHTML = `<style>
        ha-card{overflow:hidden}
        .hd{display:flex;justify-content:space-between;align-items:baseline;padding:12px 16px 0}
        .t{font-size:16px;font-weight:500;color:var(--primary-text-color)}
        .c{font-size:13px;color:var(--secondary-text-color)}
        svg{display:block;width:100%;height:auto;user-select:none;-webkit-user-select:none}
        [data-e],[data-m]{cursor:pointer;-webkit-tap-highlight-color:transparent}
        .chips{display:flex;flex-wrap:wrap;gap:6px;padding:0 12px 12px}
        .chip{display:flex;align-items:center;gap:6px;border:1px solid var(--divider-color);background:none;color:var(--primary-text-color);border-radius:16px;padding:5px 10px;font:inherit;font-size:12px}
        .chip.on{border-color:var(--state-light-active-color,#ffb300)}
        .dot{width:8px;height:8px;border-radius:50%}
        .msg{font-size:12px;color:var(--secondary-text-color);text-align:center;min-height:16px;padding:0 0 6px}
      </style><ha-card>${this._c.hide_title ? "" : `<div class="hd"><span class="t">${esc(title)}</span><span class="c">${r.onCount} of ${r.lights.length} on</span></div>`}
      <svg viewBox="0 0 ${r.VW} ${r.VH}">${r.svg}</svg><div class="msg" id="msg"></div>${chips ? `<div class="chips">${chips}</div>` : ""}</ha-card>`;
      this._bind();
    }
    _bind() {
      const msg = this.shadowRoot.getElementById("msg");
      this.shadowRoot.querySelectorAll("[data-m]").forEach((el) => {
        el.style.cursor = "pointer";
        el.addEventListener("click", (e) => { e.stopPropagation(); this._more(el.dataset.m); });
      });
      this.shadowRoot.querySelectorAll("[data-e]").forEach((el) => {
        let timer = null, held = false;
        const ent = el.dataset.e;
        el.addEventListener("pointerdown", () => { held = false; timer = setTimeout(() => { held = true; timer = null; this._more(ent); }, 500); });
        const cancel = () => { clearTimeout(timer); timer = null; };
        el.addEventListener("pointerleave", cancel);
        el.addEventListener("pointercancel", cancel);
        el.addEventListener("pointerup", (e) => {
          const wasTimer = !!timer;
          cancel();
          if (held || !wasTimer) return;
          e.stopPropagation();
          const st = this._st(ent);
          if (!st || st.state === "unavailable") { if (msg) msg.textContent = (el.dataset.n || ent) + " is unavailable"; return; }
          const dom = ent.split(".")[0];
          const nm = el.dataset.n || st.attributes.friendly_name || ent;
          if (dom === "cover") {
            // Blinds: stop if moving, otherwise close an open (or part-open) blind and open a closed one.
            const moving = st.state === "opening" || st.state === "closing";
            const isClosed = st.state === "closed" || st.attributes.current_position === 0;
            this._hass.callService("cover", moving ? "stop_cover" : isClosed ? "open_cover" : "close_cover", { entity_id: ent });
            if (msg) msg.textContent = nm + (moving ? " stopped" : isClosed ? " opening" : " closing");
            return;
          }
          this._hass.callService(dom === "light" || dom === "switch" ? dom : "homeassistant", "toggle", { entity_id: ent });
          if (msg) msg.textContent = nm + (st.state === "on" ? " off" : " on");
        });
        el.addEventListener("contextmenu", (e) => e.preventDefault());
      });
    }
    _more(entityId) { this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true })); }
  }

  class RoomCutawayCardEditor extends HTMLElement {
    setConfig(c) { this._c = { ...c }; this._render(); }
    set hass(h) { this._hass = h; HR.ensure(h); if (this._form) this._form.hass = h; }
    connectedCallback() { this._onLib = () => this._render(); window.addEventListener("room-cutaway-updated", this._onLib); }
    disconnectedCallback() { window.removeEventListener("room-cutaway-updated", this._onLib); }
    _render() {
      if (!this._c) return;
      const rooms = HR.getRooms();
      const schema = [
        { name: "room", required: true, selector: { select: { mode: "dropdown", options: HR.getOrder().map((k) => ({ value: k, label: rooms[k].name })) } } },
        { name: "title", selector: { text: {} } },
        { name: "view", selector: { select: { mode: "dropdown", options: [{ value: "", label: "Room default" }, ...Object.entries(VIEWS).map(([value, label]) => ({ value, label }))] } } },
        { name: "hide_title", selector: { boolean: {} } },
      ];
      if (!this._form) {
        this._form = document.createElement("ha-form");
        this._form.computeLabel = (s) => ({ room: "Room", title: "Title (optional)", view: "Viewing angle", hide_title: "Hide the title row" }[s.name] || s.name);
        this._form.addEventListener("value-changed", (e) => {
          const v = { ...e.detail.value };
          Object.keys(v).forEach((k) => { if (v[k] === "" || v[k] == null || v[k] === false) delete v[k]; });
          this._c = { type: this._c.type, ...v };
          this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: this._c }, bubbles: true, composed: true }));
        });
        this.appendChild(this._form);
      }
      this._form.hass = this._hass;
      this._form.schema = schema;
      this._form.data = this._c;
    }
  }

  if (!customElements.get("room-cutaway-card")) customElements.define("room-cutaway-card", RoomCutawayCard);
  if (!customElements.get("room-cutaway-card-editor")) customElements.define("room-cutaway-card-editor", RoomCutawayCardEditor);
  window.customCards = window.customCards || [];
  if (!window.customCards.find((c) => c.type === "room-cutaway-card"))
    window.customCards.push({ type: "room-cutaway-card", name: "Room cutaway", description: "A room from the Rooms page, drawn as a cutaway with tappable lights", preview: false });
})();
