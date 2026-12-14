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
  HR.settings = HR.settings || { weather: "", north: 12.6, quality: "medium", mode: "3d" };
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
        HR.settings = Object.assign({ weather: "", north: 12.6, quality: "medium", mode: "3d" }, d.settings || {});
        HR.loaded = true;
        HR.fire();
      }, { type: "ha_rooms/subscribe" })
      .catch(() => {
        // Usually Home Assistant is still starting and the command isn't registered yet: try again a few times before giving up.
        HR._sub = false; HR._subTries = (HR._subTries || 0) + 1;
        if (HR._subTries > 6) { HR.failed = true; HR.fire(); return; }
        setTimeout(() => HR.ensure(hass), 1500 * HR._subTries);
      });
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

  // What colour a light is actually showing. Bulbs report it in different ways: rgb, hs, xy, rgbw/rgbww, or only a
  // colour temperature, and while an effect (Ocean, Party...) runs most report no real colour at all, so the
  // effect's name is turned into the palette it normally shows.
  const hs2rgb = (h, sa) => { const c = sa / 100, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = 1 - c; const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]; return [r + m, g + m, b + m].map((v) => Math.round(v * 255)); };
  const xy2rgb = (x, y) => { if (!y) return null; const Y = 1, X = (Y / y) * x, Z = (Y / y) * (1 - x - y); let r = X * 1.656492 - Y * 0.354851 - Z * 0.255038, g = -X * 0.707196 + Y * 1.655397 + Z * 0.036152, b = X * 0.051713 - Y * 0.121364 + Z * 1.01153; const mx = Math.max(r, g, b); if (mx <= 0) return null; [r, g, b] = [r, g, b].map((v) => Math.max(0, v / mx)); return [r, g, b].map((v) => Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055))); };
  const k2rgb = (k) => { const t = Math.max(1000, Math.min(12000, k)) / 100; const r = t <= 66 ? 255 : 329.7 * Math.pow(t - 60, -0.1332), g = t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * Math.pow(t - 60, -0.0755), b = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04; return [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v)))); };
  const EFFECTS = [
    [/ocean|deep ?dive|sea|water|aqua|wave/, [[0, 110, 255], [0, 210, 215], [30, 70, 210]]],
    [/aurora|northern/, [[40, 230, 150], [110, 80, 255], [40, 160, 255]]],
    [/galaxy|space|night ?sky|nebula/, [[110, 70, 255], [40, 90, 255], [170, 70, 230]]],
    [/romance|love|valentine/, [[255, 40, 110], [210, 40, 170], [255, 90, 140]]],
    [/sunset|sunrise|dusk|dawn/, [[255, 90, 40], [255, 150, 60], [220, 50, 120]]],
    [/fire|flame|candle|cozy|cosy|fireplace|ember/, [[255, 125, 35], [255, 75, 20], [255, 170, 70]]],
    [/forest|jungle|plant|spring|grass|garden|nature/, [[40, 200, 90], [130, 220, 60], [20, 150, 80]]],
    [/christmas|xmas/, [[255, 30, 30], [30, 200, 60], [255, 255, 255]]],
    [/halloween/, [[255, 120, 20], [140, 40, 220], [60, 255, 60]]],
    [/summer|tropic|mojito/, [[255, 210, 60], [255, 150, 40], [60, 220, 160]]],
    [/fall|autumn|steampunk|copper/, [[255, 120, 30], [190, 50, 20], [255, 180, 60]]],
    [/pastel/, [[255, 170, 200], [170, 200, 255], [190, 255, 210]]],
    [/tv|movie|cinema|theat/, [[100, 120, 255], [200, 100, 255]]],
    [/lightning|storm|thunder/, [[120, 150, 255], [230, 235, 255]]],
    [/party|club|pulse|rainbow|disco|dance|carnival|jazz|rhythm|music|gradient|snowflake|dynamic/, [[255, 40, 160], [60, 120, 255], [255, 220, 40], [40, 230, 120]]],
    [/cool ?white|daylight|focus|read|energi|day ?light/, [[205, 225, 255]]],
    [/warm ?white|golden|relax|bed ?time|night ?light|wake|sleep|soft/, [[255, 185, 105]]],
  ];
  HR.lightColor = (s) => {
    const a = (s && s.attributes) || {};
    const ef = a.effect && !/^(none|off|no effect)$/i.test(String(a.effect)) ? String(a.effect).toLowerCase() : "";
    if (ef) {
      const hit = EFFECTS.find(([re]) => re.test(ef));
      const pal = hit ? hit[1] : (a.rgb_color && Math.max(...a.rgb_color) - Math.min(...a.rgb_color) > 60 ? [a.rgb_color] : EFFECTS.find(([re]) => re.test("party"))[1]);
      return { c: pal[0], pal: pal.length > 1 ? pal : null, sat: 1, effect: true };
    }
    let rgb = null, temp = false;
    const ok = (v) => Array.isArray(v) && v.length >= 3 && v.every((n) => typeof n === "number");
    if (ok(a.rgb_color)) rgb = a.rgb_color.slice(0, 3);
    else if (ok(a.hs_color) || (Array.isArray(a.hs_color) && a.hs_color.length === 2)) rgb = hs2rgb(a.hs_color[0], a.hs_color[1]);
    else if (Array.isArray(a.xy_color) && a.xy_color.length === 2) rgb = xy2rgb(a.xy_color[0], a.xy_color[1]);
    else if (ok(a.rgbw_color)) rgb = a.rgbw_color.slice(0, 3);
    else if (ok(a.rgbww_color)) rgb = a.rgbww_color.slice(0, 3);
    if (!rgb && a.color_temp_kelvin) { rgb = k2rgb(a.color_temp_kelvin); temp = true; }
    if (!rgb) return { c: WARM, pal: null, sat: 0, effect: false };
    if (a.color_mode && /color_temp/.test(a.color_mode)) temp = true;
    const mx = Math.max(...rgb), mn = Math.min(...rgb);
    return { c: rgb, pal: null, sat: temp || !mx ? 0 : (mx - mn) / mx, effect: false };
  };

  // The picture used for a light fitting. Pick one per light in the editor ("Icon design").
  HR.BULB_DESIGNS = [["bulb", "Classic bulb"], ["globe", "Round globe"], ["candle", "Candle"], ["edison", "Filament (Edison)"], ["spot", "Recessed spot"], ["tube", "Tube"]];
  HR.bulb = (x, y, k, id, on, design) => {
      const t = (v) => v.toFixed(2), w = on ? "#FFFBEA" : "#DAD8D0", w2 = on ? "#E4DDBF" : "#8D8B84";
      const defs = `<defs><radialGradient id="${id}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="${w}"/><stop offset="1" stop-color="${w2}"/></radialGradient>
        <linearGradient id="${id}b" x1="0" x2="1"><stop offset="0" stop-color="#55534E"/><stop offset=".4" stop-color="#CFCDC4"/><stop offset="1" stop-color="#55534E"/></linearGradient></defs>`;
      const screw = (y0) => `<rect x="-0.11" y="${y0}" width="0.22" height="0.065" rx="0.03" fill="url(#${id}b)"/><rect x="-0.1" y="${y0 + 0.08}" width="0.2" height="0.065" rx="0.03" fill="url(#${id}b)"/><rect x="-0.08" y="${y0 + 0.16}" width="0.16" height="0.06" rx="0.03" fill="url(#${id}b)"/><path d="M-0.04 ${y0 + 0.23}h0.08l-0.04 0.05Z" fill="#55534E"/>`;
      const shine = (d) => `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="0.04" stroke-linecap="round"/>`;
      const glass = (d) => `<path d="${d}" fill="url(#${id})" stroke="#5F5E5A" stroke-width="0.035" stroke-linejoin="round"/>`;
      if (String(design || "").startsWith("mdi:")) {
        // Any Material Design icon (the same picker Home Assistant uses), drawn as a glowing or dim glyph.
        const s = k * 1.05, S = 64, f = s / S;
        return `<g transform="translate(${t(x - s / 2)} ${t(y - s / 2)}) scale(${f.toFixed(5)})"><foreignObject x="0" y="0" width="${S}" height="${S}" style="overflow:visible"><div xmlns="http://www.w3.org/1999/xhtml" style="width:${S}px;height:${S}px;display:flex;align-items:center;justify-content:center;color:${on ? "#FFD27A" : "#CFCDC4"};filter:${on ? "drop-shadow(0 0 6px #FAC775)" : "drop-shadow(0 0 2px #3a3935)"}"><ha-icon icon="${String(design).replace(/"/g, "")}" style="--mdc-icon-size:${S}px;display:block;width:${S}px;height:${S}px"></ha-icon></div></foreignObject></g>`;
      }
      let art;
      switch (design) {
        case "globe":
          art = `<circle cx="0" cy="-0.08" r="0.36" fill="url(#${id})" stroke="#5F5E5A" stroke-width="0.035"/>${shine("M-0.22 -0.2C-0.2 -0.3-0.12 -0.36-0.04 -0.38")}<path d="M-0.14 0.25Q0 0.3 0.14 0.25L0.12 0.2H-0.12Z" fill="#CFCDC4" stroke="#5F5E5A" stroke-width="0.03"/>${screw(0.27).replace(/y="0\.27"/, 'y="0.27"')}`;
          break;
        case "candle":
          art = `${glass("M0-0.52C0.2-0.3 0.2-0.08 0.14 0.1C0.12 0.18 0.1 0.22 0.1 0.24H-0.1C-0.1 0.22-0.12 0.18-0.14 0.1C-0.2-0.08-0.2-0.3 0-0.52Z")}${shine("M-0.08-0.3C-0.1-0.18-0.08-0.06-0.05 0.04")}${screw(0.24)}`;
          break;
        case "edison":
          art = `${glass("M-0.1 0.22C-0.1 0.12-0.32 0.05-0.32-0.18A0.32 0.32 0 0 1 0.32-0.18C0.32 0.05 0.1 0.12 0.1 0.22Z")}<path d="M-0.05 0.2V-0.05L-0.12-0.12L-0.04-0.2L0.04-0.12L0.12-0.2L0.05-0.05V0.2" fill="none" stroke="${on ? "#FFB347" : "#8B6B3A"}" stroke-width="0.035" stroke-linejoin="round"/>${screw(0.235)}`;
          break;
        case "spot":
          art = `<ellipse cx="0" cy="0.05" rx="0.42" ry="0.17" fill="#55534E" stroke="#3b3a37" stroke-width="0.03"/><ellipse cx="0" cy="0.05" rx="0.3" ry="0.11" fill="url(#${id})"/><ellipse cx="0" cy="0.03" rx="0.12" ry="0.04" fill="#fff" fill-opacity=".6"/>`;
          break;
        case "tube":
          art = `<rect x="-0.46" y="-0.1" width="0.92" height="0.2" rx="0.1" fill="url(#${id})" stroke="#5F5E5A" stroke-width="0.035"/><rect x="-0.5" y="-0.12" width="0.08" height="0.24" rx="0.03" fill="#55534E"/><rect x="0.42" y="-0.12" width="0.08" height="0.24" rx="0.03" fill="#55534E"/>${shine("M-0.34-0.04H0.3")}`;
          break;
        default:
          art = `${glass("M-0.1 0.22C-0.1 0.12-0.32 0.05-0.32-0.18A0.32 0.32 0 0 1 0.32-0.18C0.32 0.05 0.1 0.12 0.1 0.22Z")}${shine("M-0.15-0.22C-0.2-0.05-0.1 0.03-0.05 0.1")}${screw(0.235)}`;
      }
      return `${defs}<g transform="translate(${t(x)} ${t(y)}) scale(${t(k)})">${art}</g>`;
    };
  HR.pickWeather = (h) => {
    if (HR.settings && HR.settings.weather && h && h.states && h.states[HR.settings.weather]) return HR.settings.weather;
    const ids = Object.keys((h && h.states) || {}).filter((i) => i.startsWith("weather."));
    return ids.includes("weather.holt") ? "weather.holt" : ids.find((i) => !/hourly/.test(i)) || "weather.holt";
  };

  // ---------- 3D loader ----------
  // The 3D engine is a separate file, fetched the first time a room needs it. Without WebGL (or if the file fails) rooms stay 2D.
  HR.webgl = () => {
    if (HR._gl !== true && Date.now() - (HR._glAt || 0) > 5000) { HR._glAt = Date.now(); try { const c = document.createElement("canvas"); HR._gl = !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (e) { HR._gl = false; } }
    return HR._gl === true;
  };
  HR.load3d = () => {
    if (HR.three) return Promise.resolve(true);
    if (HR._p3d) return HR._p3d;
    HR._p3d = new Promise((res) => {
      if (!HR.webgl()) return res(false);
      let v = "";
      try { const e = performance.getEntriesByType("resource").find((x) => /ha-rooms-card\.js/.test(x.name)); const m = e && /[?&]v=([0-9a-f]+)/.exec(e.name); if (m) v = "?v=" + m[1]; } catch (e) { /* no version */ }
      const sc = document.createElement("script");
      sc.src = "/ha_rooms_static/ha-rooms-3d.js" + v;
      sc.onload = () => { if (!HR.three) HR._p3d = null; res(!!HR.three); };
      sc.onerror = () => { HR._p3d = null; sc.remove(); res(false); };
      document.head.appendChild(sc);
    });
    return HR._p3d;
  };
  HR.use3d = (cfgMode) => {
    const m = cfgMode || (HR.settings && HR.settings.mode) || "3d";
    return m === "3d" && HR.webgl();
  };

  // Item icons for the 3D view: round tappable markers laid over the canvas where the light is.
  HR.iconMarks3d = (r3, room, st, host, showLines) => {
    let lay = host.querySelector(":scope > .icons3d");
    if (!lay) { lay = document.createElement("div"); lay.className = "icons3d"; lay.style.cssText = "position:absolute;left:0;top:0;right:0;bottom:0;pointer-events:none;overflow:hidden"; host.appendChild(lay); }
    let lines = "";
    // Draw again whenever the box changes size; never place anything while the canvas has no size (that put every icon in the top-left corner).
    host._imArgs = [r3, room, st, host, showLines];
    if (!host._imRO && typeof ResizeObserver !== "undefined") { host._imRO = new ResizeObserver(() => { if (host._imArgs) HR.iconMarks3d(...host._imArgs); }); host._imRO.observe(host); }
    const cvs = r3.canvas && r3.canvas.getBoundingClientRect ? r3.canvas.getBoundingClientRect() : host.getBoundingClientRect();
    if (!(cvs.width > 2 && cvs.height > 2)) { lay.innerHTML = ""; host._imTries = (host._imTries || 0) + 1; if (host._imTries < 60) requestAnimationFrame(() => host._imArgs && HR.iconMarks3d(...host._imArgs)); return; }
    host._imTries = 0;
    const W = Number(room.size[0]), D = Number(room.size[1]);
    let html = "", n = 0;
    (room.items || []).forEach((it, ix) => {
      if (!it.icon || it.icon === "none" || !it.entity || !HR.LIGHT_TYPES.includes(it.type)) return;
      const pts = [], pl = it.pl != null ? Number(it.pl) : null, wp = (side, t, z) => ({ n: [t, (pl == null ? 0 : pl) + 0.06, z], s: [t, (pl == null ? D : pl) - 0.06, z], w: [(pl == null ? 0 : pl) + 0.06, t, z], e: [(pl == null ? W : pl) - 0.06, t, z] }[side]);
      const RH = Number(room.height) || 2.7;
      if (it.type === "downlights") (it.points || []).forEach((q) => pts.push([q[0], q[1], it.h != null && it.h !== "" && isFinite(Number(it.h)) ? Number(it.h) : RH - 0.05]));
      else if (it.type === "ceiling" && it.at) pts.push([it.at[0], it.at[1], RH - 0.05]);
      else if (it.type === "floor_lamp" && it.at) pts.push([it.at[0], it.at[1], Number(it.h || 1.55)]);
      else if (it.type === "table_lamp" && it.at) pts.push([it.at[0], it.at[1], Number(it.at[2] || 0.75) + 0.42]);
      else if (it.type === "pendant") (it.points || []).forEach((q) => pts.push([q[0], q[1], Number(it.drop || 1.6)]));
      else if (it.at) pts.push([it.at[0], it.at[1], Number(it.at[2] || (it.type === "spot" ? 2 : 0)) + (it.type === "spot" ? 0 : 0.4)]);
      else if (it.side && it.from != null && it.z) pts.push(wp(it.side, (Number(it.from) + Number(it.to)) / 2, (Number(it.z[0]) + Number(it.z[1])) / 2));
      else if (Array.isArray(it.from) && Array.isArray(it.to)) pts.push([(it.from[0] + it.to[0]) / 2, (it.from[1] + it.to[1]) / 2, ((it.from[2] || 0) + (it.to[2] || 0)) / 2]);
      const es = [it.entity].concat(Array.isArray(it.entities) ? it.entities : []).filter(Boolean);
      const onE = es.find((x) => { const s = st(x); return s && s.state === "on"; }), on = !!onE;
      const rgb = on ? HR.lightColor(st(onE)).c : [5, 7, 15], col = /^#[0-9a-f]{6}$/i.test(it.tint || "") ? it.tint : `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
      const own = (it.side && it.from != null) || Array.isArray(it.from) || Array.isArray(it.iconAt) || it.type === "downlights" || it.type === "ceiling", isz = (Number(it.iconSize) > 0 ? Number(it.iconSize) : 1) * (own ? 1 : Number(it.scale) > 0 ? Number(it.scale) : 1), px = 30 * isz;
      // The icon can be moved away from its light (iconAt); a thin line then joins the two.
      const ia = Array.isArray(it.iconAt) && it.iconAt.length >= 2 ? [Number(it.iconAt[0]), Number(it.iconAt[1]), Number(it.iconAt[2] != null ? it.iconAt[2] : (pts[0] ? pts[0][2] : 1))] : null;
      if (showLines && ia && pts.length) { const a0 = r3.project(pts[0][0], pts[0][1], pts[0][2]), a1 = r3.project(ia[0], ia[1], ia[2]); lines += `<line x1="${a0[0].toFixed(1)}" y1="${a0[1].toFixed(1)}" x2="${a1[0].toFixed(1)}" y2="${a1[1].toFixed(1)}" stroke="rgba(239,159,39,.9)" stroke-width="1.6" stroke-dasharray="4 3"/><circle cx="${a0[0].toFixed(1)}" cy="${a0[1].toFixed(1)}" r="3" fill="rgba(239,159,39,.95)"/>`; }
      (ia ? [ia] : pts).forEach((q) => {
        const [x, y] = r3.project(q[0], q[1], q[2]);
        if (!isFinite(x) || !isFinite(y)) return;
        html += `<div data-ix="${ix}" data-icon="1" data-e="${esc(it.entity)}" data-es="${esc(es.join(","))}" data-n="${esc(it.name || it.entity)}" style="position:absolute;left:${(x - px / 2).toFixed(1)}px;top:${(y - px / 2).toFixed(1)}px;width:${px}px;height:${px}px;border-radius:50%;pointer-events:auto;cursor:pointer;background:${on ? "rgba(16,16,20,.66)" : "#05070f"};${on ? "" : "background:color-mix(in srgb, #05070f 55%, transparent);"}border:${on ? `2px solid ${col}` : "1px solid rgba(230,227,216,.6)"};${on ? `box-shadow:0 0 10px ${col};` : ""}box-sizing:border-box;touch-action:none"><svg viewBox="-20 -20 40 40" width="${px}" height="${px}" style="display:block;pointer-events:none">${HR.bulb(0, 0, 17, `i3${ix}x${n++}`, on, it.icon)}</svg></div>`;
      });
    });
    lay.innerHTML = (lines ? `<svg style="position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;pointer-events:none">${lines}</svg>` : "") + html;
  };
  HR.LIGHT_TYPES = ["glow", "panel", "nanoleaf", "floor_lamp", "table_lamp", "downlights", "ceiling", "pendant", "spot", "strip", "tetris", "tree", "projector"];

  // ---------- Renderer ----------
  // ctx: { st(entityId) -> state object or null, view?: override }
  HR.renderRoom = function (room, ctx) {
    const st = ctx.st || (() => null);
    const isOn = (e) => { const s = e && st(e); return !!s && s.state === "on"; };
    const lcache = {};
    const lc = (e) => lcache[e] || (lcache[e] = HR.lightColor(e && st(e)));
    const colOf = (e) => { const c = lc(e).c; return `rgb(${c[0]},${c[1]},${c[2]})`; };
    const alphaOf = (e, base) => { const s = e && st(e); const b = s && s.attributes && s.attributes.brightness != null ? s.attributes.brightness / 255 : 1; return (base * (0.35 + 0.65 * b)).toFixed(2); };

    const W = Number(room.size[0]), D = Number(room.size[1]), H = Number(room.height || 2.7);
    const view = ctx.view && VIEWS[ctx.view] ? ctx.view : VIEWS[room.view] ? room.view : "nw";
    const T = { nw: (x, y) => [x, y], ne: (x, y) => [y, W - x], se: (x, y) => [W - x, D - y], sw: (x, y) => [D - y, x] }[view];
    const U = view === "ne" || view === "sw" ? D : W, V = view === "ne" || view === "sw" ? W : D;
    const VW = 300, pad = 8;
    // Camera: elevation (how high we look from, 10-75 degrees; 28 default) and turn (how far round from the corner view; 45 = straight at the corner, lower/higher turns the room either way).
    const _n = (v, d) => (v === undefined || v === null || v === "" || !isFinite(Number(v)) ? d : Number(v));
    const EL = Math.min(75, Math.max(10, _n(ctx.elev, _n(room.elev, 28)))) * Math.PI / 180, AZ = Math.min(80, Math.max(10, _n(ctx.az, _n(room.az, 45)))) * Math.PI / 180;
    const K = 1.2247, YF = K * Math.sin(EL), ZF = K * Math.cos(EL), sA = Math.sin(AZ), cA = Math.cos(AZ);
    const wid = (U * sA + V * cA) * K;
    const s = (VW - 2 * pad) / wid;
    const ox = pad + V * cA * K * s, oy = pad + 6 + H * ZF * s;
    const VH = Math.ceil(oy + (U * cA + V * sA) * YF * s + pad);
    const P = (x, y, z) => { const [u, v] = T(x, y); return [ox + (u * sA - v * cA) * K * s, oy + (u * cA + v * sA) * YF * s - (z || 0) * ZF * s]; };
    const ps = (pts) => pts.map((p) => P(p[0], p[1], p[2] || 0).map((n) => n.toFixed(1)).join(",")).join(" ");
    const poly = (pts, fill, extra = "") => `<polygon points="${ps(pts)}" fill="${fill}" ${extra}/>`;
    const depth = (x, y) => { const [u, v] = T(x, y); return u * cA + v * sA; };
    const backSides = { nw: ["n", "w"], ne: ["e", "n"], se: ["s", "e"], sw: ["w", "s"] }[view];
    const sideLen = (side) => (side === "n" || side === "s" ? W : D);
    const sidePt = (side, t, z) => ({ n: [t, 0, z], s: [t, D, z], w: [0, t, z], e: [W, t, z] }[side]);
    const wallPt = (side, t, z, off = 0.02) => ({ n: [t, off, z], s: [t, D - off, z], w: [off, t, z], e: [W - off, t, z] }[side]);
    const wallFill = (side) => (backSides[0] === side ? "#F1EFE8" : "#D3D1C7");
    const segsOf = (side) => (room.sides && room.sides[side] && room.sides[side].length ? room.sides[side] : [[0, sideLen(side), "wall"]]);
    const clipId = "hrfl" + ++clipSeq;
    const items = (room.items || []).map((it, i) => ({ ...it, _i: i }));

    // A light can have more than one bulb: "entity" plus a list of "entities". It counts as on if any is on.
    const allEnts = (i) => [i.entity].concat(Array.isArray(i.entities) ? i.entities : []).filter(Boolean);
    const lights = [...new Set(items.flatMap(allEnts).concat(room.extra || []))].filter((e) => /^(light|switch)\./.test(e));
    const onCount = lights.filter(isOn).length;
    const sun = st("sun.sun");
    // The whole scene is darkened by one overlay; lights that are on cut soft holes in it (see the lighting block below).
    // Daylight: how high the sun is, how much cloud is in the way (the room's weather entity), and then, per
    // window, how much the blinds let through (see the daylight block further down).
    const elev = sun && sun.attributes && sun.attributes.elevation != null ? Number(sun.attributes.elevation) : sun && sun.state === "above_horizon" ? 30 : -20;
    const azim = sun && sun.attributes && sun.attributes.azimuth != null ? Number(sun.attributes.azimuth) : 180;
    const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    const dayLevel = smooth(-3, 25, elev);
    const wxId = room.weather || ctx.weather || "weather.holt";
    const wxs = st(wxId);
    // [diffuse light, direct sun] left after the weather, 0 to 1 each.
    const wxk = (() => {
      if (!wxs || /^(unavailable|unknown)$/.test(wxs.state)) return [1, 1];
      const base = { sunny: [1, 1], "clear-night": [1, 1], windy: [0.95, 0.8], "windy-variant": [0.75, 0.5], partlycloudy: [0.8, 0.55], cloudy: [0.55, 0.1], fog: [0.45, 0.05], lightning: [0.4, 0], rainy: [0.4, 0], pouring: [0.3, 0], "lightning-rainy": [0.3, 0], hail: [0.35, 0], snowy: [0.5, 0], "snowy-rainy": [0.4, 0], exceptional: [0.5, 0.1] }[wxs.state] || [0.7, 0.4];
      const cov = Number(wxs.attributes && wxs.attributes.cloud_coverage);
      if (Number.isFinite(cov) && /^(sunny|partlycloudy|cloudy|windy|windy-variant)$/.test(wxs.state)) return [Math.max(0.4, 1 - 0.6 * cov / 100), Math.max(0, Math.min(1, (80 - cov) / 60))];
      return base;
    })();
    const dayOn = room.daylight !== false;
    const day = dayOn ? dayLevel : 0;
    let ambient = sun && !dayOn ? 0.92 : 0.92 - 0.34 * dayLevel * (0.35 + 0.65 * wxk[0]);
    const dark = 0;
    // Furniture and doors get the same dimming as the walls and floor, so they don't glow in a dark room.
    const dim = (hex) => {
      const n = parseInt(String(hex || "#B4B2A9").slice(1), 16), k = 0x2c;
      const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * (1 - dark) + k * dark));
      return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
    };
    const leaves = [];
    // Furniture can be turned by any angle (the editor offers 45 degree steps). While an item is drawn, RT holds its turn.
    let RT = null;
    const rotOf = (it) => { const a = Number(it.rot) || 0; if (!a || !it.x || !it.y) return null; const r = (a * Math.PI) / 180; return { c: Math.cos(r), s: Math.sin(r), cx: (it.x[0] + it.x[1]) / 2, cy: (it.y[0] + it.y[1]) / 2 }; };
    const rpWith = (R, x, y) => (R ? [R.cx + (x - R.cx) * R.c - (y - R.cy) * R.s, R.cy + (x - R.cx) * R.s + (y - R.cy) * R.c] : [x, y]);
    const rp = (x, y) => rpWith(RT, x, y);
    const baseOf = (it) => { const R = rotOf(it), x0 = Math.min(...it.x), x1 = Math.max(...it.x), y0 = Math.min(...it.y), y1 = Math.max(...it.y); return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => rpWith(R, x, y)); };

    // Box with correct face order for the view
    const box = (x, y, z, col) => {
      col = dim(col);
      const x0 = Math.min(x[0], x[1]), x1 = Math.max(x[0], x[1]), y0 = Math.min(y[0], y[1]), y1 = Math.max(y[0], y[1]);
      const front = shade(col, 0.82), side = shade(col, 0.68);
      if (RT) {
        const b = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([px, py]) => rp(px, py));
        const fs = b.map((p, i) => { const q = b[(i + 1) % 4], pts = [[p[0], p[1], z[0]], [q[0], q[1], z[0]], [q[0], q[1], z[1]], [p[0], p[1], z[1]]]; return { f: i % 2 === 0 ? front : side, pts, d: pts.reduce((a, r) => a + depth(r[0], r[1]), 0) }; });
        fs.sort((a, b2) => a.d - b2.d);
        return fs.slice(2).map((fc) => poly(fc.pts, fc.f)).join("") + poly(b.map((p) => [p[0], p[1], z[1]]), col);
      }
      const faces = [
        { f: front, pts: [[x0, y1, z[0]], [x1, y1, z[0]], [x1, y1, z[1]], [x0, y1, z[1]]] },
        { f: front, pts: [[x0, y0, z[0]], [x1, y0, z[0]], [x1, y0, z[1]], [x0, y0, z[1]]] },
        { f: side, pts: [[x1, y0, z[0]], [x1, y1, z[0]], [x1, y1, z[1]], [x1, y0, z[1]]] },
        { f: side, pts: [[x0, y0, z[0]], [x0, y1, z[0]], [x0, y1, z[1]], [x0, y0, z[1]]] },
      ].map((fc) => ({ ...fc, d: fc.pts.reduce((a, p) => a + depth(p[0], p[1]), 0) }));
      faces.sort((a, b) => a.d - b.d);
      return faces.slice(2).map((fc) => poly(fc.pts, fc.f)).join("") + poly([[x0, y0, z[1]], [x1, y0, z[1]], [x1, y1, z[1]], [x0, y1, z[1]]], col);
    };
    // A prism: any flat outline (a list of [x, y] floor points) pulled up from z0 to z1. Only the sides that face the viewer are drawn, far ones first.
    const prism = (pts, z0, z1, col) => {
      col = dim(col);
      const w = pts.map(([x, y]) => rp(x, y));
      let A = 0;
      w.forEach((p, k) => { const q = w[(k + 1) % w.length]; A += p[0] * q[1] - q[0] * p[1]; });
      const sg = A > 0 ? 1 : -1, fs = [];
      w.forEach((p, k) => {
        const q = w[(k + 1) % w.length], dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1, n = [(dy * sg) / len, (-dx * sg) / len], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        if (depth(m[0] + n[0] * 0.05, m[1] + n[1] * 0.05) <= depth(m[0], m[1])) return;
        fs.push({ d: depth(m[0], m[1]), s: poly([[p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], [p[0], p[1], z1]], shade(col, Math.abs(n[0]) > Math.abs(n[1]) ? 0.68 : 0.82)) });
      });
      fs.sort((a, b) => a.d - b.d);
      return fs.map((f) => f.s).join("") + poly(w.map((p) => [p[0], p[1], z1]), col);
    };
    const boxDepth = (b) => Math.max(...[[b.x[0], b.y[0]], [b.x[1], b.y[0]], [b.x[0], b.y[1]], [b.x[1], b.y[1]]].map(([px, py]) => { const q = rp(px, py); return depth(q[0], q[1]); }));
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
        const bl0 = (op.blinds || []).some((bl) => bl.entity);
        return bl0 ? `<g data-b="${(room.openings || []).indexOf(op)}" data-n="Blinds">${inner}</g>` : wrap(inner);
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
        if (day > 0.02 && !room.outdoor) {
          // What you see outside by day: sky above, a bright hazy horizon, then garden below. Cloud greys it, the sun's height brightens it.
          const mixc = (h1, h2, t) => { const A = parseInt(h1.slice(1), 16), B = parseInt(h2.slice(1), 16); return "#" + [16, 8, 0].map((sh) => Math.round(((A >> sh) & 255) * (1 - t) + ((B >> sh) & 255) * t).toString(16).padStart(2, "0")).join(""); };
          const cl = 1 - wxk[0], zH = head - sill;
          const sky = mixc("#8FC0EE", "#D5DCE4", Math.min(1, cl * 1.4)), haze = mixc("#E4F0FF", "#EDEFF1", cl), ground = mixc("#A9C79A", "#B4BFAE", cl * 0.8);
          const vo = (0.55 + 0.4 * day).toFixed(2);
          inner += poly(quad(a, b, sill, sill + zH * 0.42, 0.006), ground, `fill-opacity="${vo}"`);
          inner += poly(quad(a, b, sill + zH * 0.42, sill + zH * 0.58, 0.006), haze, `fill-opacity="${vo}"`);
          inner += poly(quad(a, b, sill + zH * 0.58, head, 0.006), sky, `fill-opacity="${vo}"`);
          inner += poly(quad(a, b, sill, head, 0.007), "none", 'stroke="#5F5E5A" stroke-width=".8"');
        }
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
      const hasBlinds = (op.blinds || []).some((bl) => bl.entity);
      const bix = (room.openings || []).indexOf(op);
      inner = hasBlinds ? `<g data-b="${bix}" data-n="Blinds">${inner}` : wrap(inner);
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
        const top = Math.min(H - 0.02, head + 0.08), drop = (top - sill) * Math.max(0.05, 1 - pos / 100), bot = top - drop; // a fully open blind still hangs about 5% of the way down, like the real thing
        const off = 0.04 + 0.04 * bl._l, sheer = bl.type === "sheer";
        const col = bl.color || (sheer ? "#F1EFE8" : "#5F5E5A");
        let gfx = "";
        if (drop > 0.02) gfx += poly(quad(t0, t1, bot, top, off), sheer ? col : dim(col), sheer ? 'fill-opacity=".5" stroke="#B4B2A9" stroke-width=".4"' : `fill-opacity=".95" stroke="${dim("#444441")}" stroke-width=".4"`);
        gfx += line(wallPt(side, t0, bot, off), wallPt(side, t1, bot, off), sheer ? "#B4B2A9" : dim("#2C2C2A"), 1.6, 'stroke-linecap="round"');
        gfx += poly(quad(t0 - 0.01, t1 + 0.01, top, top + 0.07, off), dim(sheer ? "#D3D1C7" : "#888780"), `stroke="${dim("#5F5E5A")}" stroke-width=".4"`);
        // An invisible band under the roll makes a rolled-up blind easy to tap.
        const hit = poly(quad(t0, t1, Math.max(sill, Math.min(bot, top - 0.35)), top + 0.07, off), "#000", 'fill-opacity="0"');
        inner += hit + gfx;
      });
      return hasBlinds ? inner + "</g>" : inner;
    }

    let o = "";
    o += poly([[0, 0], [W, 0], [W, D], [0, D]], room.outdoor ? "#B4B2A9" : room.floor || "#D3C3A5");
    if (room.outdoor) for (let gx = 0.5; gx < W; gx += 0.5) o += `<polyline points="${ps([[gx, 0], [gx, D]])}" fill="none" stroke="#888780" stroke-width=".4"/>`;
    // In the editor every item is wrapped with its index, so it can be picked up and moved in the preview.
    const iconAnchors = {};
    // A monitor's real size: the diagonal in inches and the shape give its width and height in metres.
    const monDims = (it) => {
      const [aw, ah] = ({ "16:9": [16, 9], "21:9": [21, 9], "32:9": [32, 9], "16:10": [16, 10], "4:3": [4, 3] }[it.aspect] || [16, 9]);
      const k = ((Number(it.size) > 0 ? Number(it.size) : 27) * 0.0254) / Math.hypot(aw, ah);
      return it.orient === "portrait" ? { w: ah * k, h: aw * k } : { w: aw * k, h: ah * k };
    };
    const topZ = (it) => ((it.type === "table" || it.type === "ldesk") ? Number(it.h || 0.75) : it.type === "fridge" ? Number(it.h || 0.85) : it.type === "bed" ? 0.55 : it.type === "couch" || it.type === "lcouch" ? Number(it.seat || 0.42) : it.type === "car" ? 0.6 : it.type === "rug" ? 0 : it.z ? Math.max(...it.z) : 0.5);
    // Where an item sits on the screen: things are scaled about this point, and the editor puts its resize handle here.
    const anchorOf = (it) => {
      if (it.x && it.y) return P(Math.max(...it.x), Math.max(...it.y), topZ(it));
      if (it.points && it.points.length) { const n = it.points.length, cx = it.points.reduce((a, q) => a + q[0], 0) / n, cy = it.points.reduce((a, q) => a + q[1], 0) / n; return P(cx, cy, it.type === "pendant" ? H : it.type === "downlights" ? dlZ(it) : H); }
      if (it.at) return P(it.at[0], it.at[1], it.type === "floor_lamp" ? 0 : it.type === "ceiling" ? H - 0.05 : it.type === "spot" ? Number(it.at[2] || 2) : Number(it.at[2] || 0));
      if (it.side && it.from != null && it.z) return P(...wallPt(it.side, (Number(it.from) + Number(it.to)) / 2, (Number(it.z[0]) + Number(it.z[1])) / 2));
      if (it.side && it.from != null) return P(...wallPt(it.side, (Number(it.from) + Number(it.to)) / 2, 1));
      if (it.from && it.to) { const [a, b] = stripEnds(it); return P((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, ((a[2] || 0) + (b[2] || 0)) / 2); }
      return null;
    };
    const tagIx = (it, svg, noScale) => {
      if (!svg) return svg;
      const k = Number(it.scale);
      if (!noScale && !it.x && !it.from && !it.side && it.type !== "downlights" && it.type !== "monitor" && isFinite(k) && k > 0 && Math.abs(k - 1) > 0.001) {
        const a = anchorOf(it);
        if (a) svg = `<g transform="translate(${a[0].toFixed(1)} ${a[1].toFixed(1)}) scale(${k.toFixed(3)}) translate(${(-a[0]).toFixed(1)} ${(-a[1]).toFixed(1)})">${svg}</g>`;
      }
      return ctx && ctx.edit ? `<g data-ix="${it._i}">${svg}</g>` : svg;
    };
    items.filter((it) => it.type === "rug").forEach((it) => {
      o += tagIx(it, poly(baseOf(it).map((p) => [p[0], p[1], 0.005]), it.color || "#AFA9EC"));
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

    // Items far to near
    const refPt = (it) => {
      if (it.at) return it.at;
      if (it.x) return [(it.x[0] + it.x[1]) / 2, (it.y[0] + it.y[1]) / 2];
      if (it.points && it.points.length) return it.points[0];
      if (it.side) { const p = wallPt(it.side, (it.from + it.to) / 2, 0); return [p[0], p[1]]; }
      if (it.from) return it.from;
      return [0, 0];
    };
    // An LED strip can be mounted "wall", "floor" or "under" furniture. Floor and under strips lie on the floor.
    const stripEnds = (it) => (it.mount === "floor" || it.mount === "under" ? [[it.from[0], it.from[1], 0.03], [it.to[0], it.to[1], 0.03]] : [it.from, it.to]);
    // Downlights: "size" scales the fitting, "h" is how high it sits (default: the ceiling).
    const dlSize = (it) => Math.max(0.4, Math.min(5, Number(it.size) || 1));
    const dlZ = (it) => (it.h != null && it.h !== "" && isFinite(Number(it.h)) ? Math.max(0, Math.min(H, Number(it.h))) : H - 0.02);
    const underItems = items.filter((it) => it.type === "strip" && it.mount === "under");
    const order = (it) => {
      if (it.type === "downlights" || it.type === "pendant" || it.type === "ceiling") return 1000;
      if (it.x && it.y) { const prev = RT; RT = rotOf(it); const dd = boxDepth(it); RT = prev; return dd - 0.01 + (it.z ? it.z[0] * 0.001 : 0); }
      const r = refPt(it);
      return depth(r[0], r[1]) + (it.at && it.at[2] > 0 ? 20 : 0);
    };
    // Work out what is in front of what. Each thing gets a footprint on the floor (in view
    // coordinates); two footprints that a line can separate tell us which one is nearer the viewer.
    const footprint = (it) => {
      if (it.type === "downlights" || it.type === "pendant" || it.type === "ceiling") return null;
      if (it.x && it.y) return baseOf(it).map((p) => T(p[0], p[1]));
      if (it.side && it.from != null) { const a = wallPt(it.side, it.from, 0, 0.02), b = wallPt(it.side, it.to, 0, 0.02); return [T(a[0], a[1]), T(b[0], b[1])]; }
      if (it.from && it.to) return [T(it.from[0], it.from[1]), T(it.to[0], it.to[1])];
      if (it.at) { const r = it.type === "monitor" ? Math.max(0.15, monDims(it).w / 2) : it.type === "plant" || it.type === "fountain" ? 0.2 : 0.15, [x, y] = it.at; return [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]].map((p) => T(p[0], p[1])); }
      return null;
    };
    // A couch shaped like an L is two rectangles for ordering purposes.
    const footprints = (it) => {
      if (it.type !== "lcouch" && it.type !== "ldesk" || !it.x || !it.y) return null;
      const cn = it.corner || "nw", x0 = Math.min(...it.x), x1 = Math.max(...it.x), y0 = Math.min(...it.y), y1 = Math.max(...it.y), Wd = x1 - x0, Hd = y1 - y0, d = Math.min(Number(it.arm || 0.9), Wd - 0.2, Hd - 0.2);
      const wx = cn[1] === "w", wy = cn[0] === "n", R = rotOf(it);
      const q = (a, b) => { const p = rpWith(R, wx ? x0 + a : x1 - a, wy ? y0 + b : y1 - b); return T(p[0], p[1]); };
      return [[q(0, 0), q(Wd, 0), q(Wd, d), q(0, d)], [q(0, d), q(d, d), q(d, Hd), q(0, Hd)]];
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
    const compare1 = (a, b) => {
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
    const compare = (a, b) => {
      if (!a.fps && !b.fps) return compare1(a, b);
      const rs = [];
      for (const pa of a.fps || [a.fp]) for (const pb of b.fps || [b.fp]) rs.push(compare1({ fp: pa }, { fp: pb }));
      return rs.every((r) => r === rs[0]) ? rs[0] : 0;
    };
    const list = items.filter((it) => it.type !== "rug" && !underItems.includes(it)).map((it) => ({ d: order(it), svg: tagIx(it, drawItem(it)), fp: footprint(it), fps: footprints(it), it })).concat(leaves);
    const last = list.filter((x) => !x.fp).sort((a, b) => a.d - b.d);
    const nodes = list.filter((x) => x.fp);
    const behind = nodes.map(() => new Set());
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const c = compare(nodes[i], nodes[j]);
      if (c < 0) behind[j].add(i); else if (c > 0) behind[i].add(j);
    }
    underItems.forEach((it) => { o += tagIx(it, drawItem(it)); });
    const done = new Array(nodes.length).fill(false), seq = [];
    for (let k = 0; k < nodes.length; k++) {
      let pick = -1;
      for (let i = 0; i < nodes.length; i++) {
        if (done[i] || [...behind[i]].some((j) => !done[j])) continue;
        if (pick < 0 || nodes[i].d < nodes[pick].d) pick = i;
      }
      if (pick < 0) for (let i = 0; i < nodes.length; i++) if (!done[i] && (pick < 0 || nodes[i].d < nodes[pick].d)) pick = i;
      done[pick] = true;
      seq.push(nodes[pick]);
      o += nodes[pick].svg;
    }
    last.forEach((x) => { o += x.svg; });

    // ---- Lighting ----
    // One dark overlay covers the whole room. Each light that is on cuts a soft hole in it (a mask), so the
    // floor, walls and furniture near it show their real colours, and adds a tinted glow on top.
    const gid = clipId;
    let holes = "", glows = "", gdefs = "", stars = "";
    // Lights tucked under furniture: their light spills out from beneath it, and the furniture itself blocks it.
    let uHoles = "", uGlows = "", uOcc = "";
    const uSeen = new Set();
    const gradIds = {};
    // curPal: while an effect runs, the colours it cycles through; the glow slowly shifts between them.
    let curPal = null;
    const rgbs = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
    const cyc = (attr) => `<animate attributeName="${attr}" values="${curPal.concat([curPal[0]]).map(rgbs).join(";")}" dur="${Math.max(6, curPal.length * 3)}s" repeatCount="indefinite"/>`;
    const gradOf = (col) => {
      const key = curPal ? curPal.map(rgbs).join("|") : col;
      if (!gradIds[key]) {
        const id = gid + "c" + Object.keys(gradIds).length; gradIds[key] = id;
        const stop = (off, op) => `<stop offset="${off}" stop-color="${col}" stop-opacity="${op}">${curPal ? cyc("stop-color") : ""}</stop>`;
        gdefs += `<radialGradient id="${id}">${stop(0, 1)}${stop(0.4, 0.45)}${stop(1, 0)}</radialGradient>`;
      }
      return gradIds[key];
    };
    const f1 = (n) => Number(n).toFixed(1);
    // Coloured lights tint the room harder than plain warm white ones do.
    let gm = 1;
    const tintOf = (e) => { const l = lc(e); return l.effect ? 3.2 : 1 + 2.6 * l.sat; };
    let spillOff = false; // a light with its own lit area keeps only its small glow; the wide spill is replaced by that area
    const blob = (cx, cy, rx, ry, k, col, glow) => {
      if (spillOff && rx > 0.7 * s) return;
      holes += `<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(rx)}" ry="${f1(ry)}" fill="url(#${gid}h)" opacity="${k.toFixed(2)}"/>`;
      glows += `<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(rx)}" ry="${f1(ry)}" fill="url(#${gradOf(col)})" opacity="${Math.min(1, k * glow * gm).toFixed(2)}"/>`;
    };
    // A pool of light on the floor (or a surface at height z): a circle of radius R metres in plan.
    const pool = (x, y, z, R, k, col, glow = 0.25) => { const q = P(x, y, z); blob(q[0], q[1], R * s * 1.2247, R * s * 0.7071, k, col, glow); };
    // A glow around a point in the air, radius r metres on screen.
    const orb = (x, y, z, r, k, col, glow = 0.45) => { const q = P(x, y, z); blob(q[0], q[1], r * s, r * s, k, col, glow); };
    const bright = (e) => { const t = st(e); const b = t && t.attributes && t.attributes.brightness != null ? t.attributes.brightness / 255 : 1; return 0.4 + 0.6 * b; };
    const blurLine = (a, b, w, k, col, glow) => {
      const A = P(...a), B = P(...b);
      holes += `<line x1="${f1(A[0])}" y1="${f1(A[1])}" x2="${f1(B[0])}" y2="${f1(B[1])}" stroke="#000" stroke-width="${f1(w)}" stroke-linecap="round" opacity="${k.toFixed(2)}" filter="url(#${gid}f)"/>`;
      glows += `<line x1="${f1(A[0])}" y1="${f1(A[1])}" x2="${f1(B[0])}" y2="${f1(B[1])}" stroke="${col}" stroke-width="${f1(w)}" stroke-linecap="round" opacity="${Math.min(1, k * glow * gm).toFixed(2)}" filter="url(#${gid}f)">${curPal ? cyc("stroke") : ""}</line>`;
    };
    const blurWall = (it, pad, k, col, glow) => {
      const pts = [wallPt(it.side, it.from - pad, it.z[0] - pad, 0.01), wallPt(it.side, it.to + pad, it.z[0] - pad, 0.01), wallPt(it.side, it.to + pad, it.z[1] + pad, 0.01), wallPt(it.side, it.from - pad, it.z[1] + pad, 0.01)];
      holes += `<polygon points="${ps(pts)}" fill="#000" opacity="${k.toFixed(2)}" filter="url(#${gid}f)"/>`;
      glows += `<polygon points="${ps(pts)}" fill="${col}" opacity="${Math.min(1, k * glow * gm).toFixed(2)}" filter="url(#${gid}f)">${curPal ? cyc("fill") : ""}</polygon>`;
    };
    const roomMid = P(W / 2, D / 2, H * 0.45), roomW = wid * s, roomH = H * ZF * s + (U * cA + V * sA) * YF * s;
    // Any light that shines into the room can be given a "lit" rectangle [x0, y0, x1, y1]: it then brightens just that part of the room.
    const litRect = (it) => {
      const L = it.lit;
      if (!Array.isArray(L) || L.length < 4 || L.some((v) => typeof v !== "number")) return null;
      const x0 = Math.max(0, Math.min(L[0], L[2])), x1 = Math.min(W, Math.max(L[0], L[2])), y0 = Math.max(0, Math.min(L[1], L[3])), y1 = Math.min(D, Math.max(L[1], L[3]));
      return x1 - x0 > 0.05 && y1 - y0 > 0.05 ? [x0, y0, x1, y1] : null;
    };
    const convexHull = (pts) => {
      pts = pts.map((q) => [q[0], q[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const half = (arr) => { const h = []; arr.forEach((q) => { while (h.length >= 2 && cr(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); }); h.pop(); return h; };
      return half(pts).concat(half(pts.slice().reverse()));
    };
    const region = (r, k, col, glow) => {
      const [x0, y0, x1, y1] = r, hz = Math.min(H * 0.7, 1.8);
      const pts = convexHull([[x0, y0], [x1, y0], [x1, y1], [x0, y1]].flatMap(([x, y]) => [P(x, y, 0), P(x, y, hz)]));
      const draw = (poly) => {
        holes += `<polygon points="${poly}" fill="#000" opacity="${Math.min(1, k * 0.9).toFixed(2)}" filter="url(#${gid}f)"/>`;
        glows += `<polygon points="${poly}" fill="${col}" opacity="${Math.min(1, k * glow * gm).toFixed(2)}" filter="url(#${gid}f)">${curPal ? cyc("fill") : ""}</polygon>`;
      };
      draw(pts.map((q) => f1(q[0]) + "," + f1(q[1])).join(" "));
      // A back wall that the lit area touches is lit as well.
      backSides.forEach((side) => {
        const touches = side === "n" ? y0 < 0.35 : side === "s" ? y1 > D - 0.35 : side === "w" ? x0 < 0.35 : x1 > W - 0.35;
        if (!touches) return;
        const a = side === "n" || side === "s" ? x0 : y0, b = side === "n" || side === "s" ? x1 : y1;
        draw(ps([sidePt(side, a, 0), sidePt(side, b, 0), sidePt(side, b, H * 0.9), sidePt(side, a, H * 0.9)]));
      });
    };
    // One pass per bulb that is on, so a lamp with three bulbs glows in all three colours.
    const bulbItems = items.flatMap((it0) => {
      const es = allEnts(it0);
      if (es.length < 2) return [it0];
      const on = es.filter((e) => isOn(e)), n = Math.max(1, on.length);
      return on.map((e, j) => {
        const it = { ...it0, entity: e, _n: n };
        if (it0.at && n > 1) { const a = (j / n) * Math.PI * 2; it.at = [it0.at[0] + Math.cos(a) * 0.12, it0.at[1] + Math.sin(a) * 0.12].concat(it0.at.length > 2 ? [it0.at[2]] : []); }
        return it;
      });
    });
    bulbItems.forEach((it) => {
      if (!it.entity || !isOn(it.entity)) return;
      const manual = /^#[0-9a-f]{6}$/i.test(it.tint || "") ? it.tint : null;
      const col = manual || colOf(it.entity), k = bright(it.entity) * (it._n > 1 ? 0.75 : 1);
      gm = manual ? 2 : tintOf(it.entity);
      curPal = manual ? null : lc(it.entity).pal;
      const lr0 = ["pendant", "floor_lamp", "table_lamp", "spot", "tetris", "tree", "projector", "glow", "panel", "strip"].includes(it.type) ? litRect(it) : null;
      spillOff = !!lr0;
      if (lr0) region(lr0, k * 0.85, col, 0.13);
      switch (it.type) {
        case "ceiling": {
          const lr = litRect(it);
          if (lr) {
            region(lr, k * 0.9, col, 0.14);
            pool(it.at[0], it.at[1], 0, 1.2, k * 0.35, col, 0.15);
            orb(it.at[0], it.at[1], H - 0.05, 0.35, k, col, 0.6);
            break;
          }
          // A ceiling light brightens the whole room, most of all around the fitting.
          blob(roomMid[0], roomMid[1], roomW * 0.9, roomH * 0.9, k * 0.85, col, 0.1);
          blob(roomMid[0], roomMid[1], roomW * 0.55, roomH * 0.6, k * 0.6, col, 0.12);
          pool(it.at[0], it.at[1], 0, 1.8, k * 0.5, col, 0.2);
          orb(it.at[0], it.at[1], H - 0.05, 0.35, k, col, 0.6);
          break;
        }
        case "downlights":
          {
            const lr = litRect(it);
            if (lr) {
              region(lr, Math.min(0.9, 0.2 * (it.points || []).length) * k + 0.1, col, 0.12);
              (it.points || []).forEach((p) => orb(p[0], p[1], dlZ(it), 0.22 * dlSize(it), k, col, 0.6));
              break;
            }
          }
          // A bank of downlights lifts the whole room; the more of them, the more.
          blob(roomMid[0], roomMid[1], roomW * 0.8, roomH * 0.8, Math.min(0.75, 0.16 * (it.points || []).length) * k, col, 0.06);
          (it.points || []).forEach((p) => {
            pool(p[0], p[1], 0, 1.7, k * 0.7, col, 0.2);
            const m = P(p[0], p[1], H * 0.45); blob(m[0], m[1], 0.55 * s, H * 0.5 * s, k * 0.28, col, 0.12);
            orb(p[0], p[1], dlZ(it), 0.22 * dlSize(it), k, col, 0.6);
          });
          break;
        case "pendant":
          (it.points || []).forEach((p) => {
            const z = Number(it.drop || 1.6);
            orb(p[0], p[1], z, 1.35, k * 0.4, col, 0.1);
            orb(p[0], p[1], z, 0.5, k, col, 0.55);
            pool(p[0], p[1], 0, 1.5, k * 0.7, col, 0.22);
          });
          break;
        case "floor_lamp": {
          const h = Number(it.h || 1.55);
          orb(it.at[0], it.at[1], h * 0.75, 1.9, k * 0.38, col, 0.1);
          orb(it.at[0], it.at[1], h, 0.75, k, col, 0.5);
          pool(it.at[0], it.at[1], 0, 1.3, k * 0.6, col, 0.22);
          break;
        }
        case "table_lamp": {
          const z = Number(it.at[2] || 0.75);
          orb(it.at[0], it.at[1], z + 0.3, 1.2, k * 0.4, col, 0.1);
          orb(it.at[0], it.at[1], z + 0.3, 0.5, k, col, 0.55);
          pool(it.at[0], it.at[1], z, 0.9, k * 0.5, col, 0.2);
          break;
        }
        case "spot":
          pool(it.at[0], it.at[1], Number(it.to_z || 0), 0.65, k * 0.85, col, 0.3);
          orb(it.at[0], it.at[1], Number(it.at[2] || 2), 0.18, k, col, 0.6);
          break;
        case "tetris": case "tree":
          orb(it.at[0], it.at[1], Number(it.at[2] || 0) + 0.15, 0.6, k * 0.9, col, 0.5);
          pool(it.at[0], it.at[1], Number(it.at[2] || 0), 0.7, k * 0.4, col, 0.2);
          break;
        case "projector":
          orb(it.at[0], it.at[1], 0.2, 0.5, k * 0.55, "#7F77DD", 0.5);
          pool(it.at[0], it.at[1], 0, 0.9, k * 0.3, "#7F77DD", 0.2);
          {
            let seed = 7;
            const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
            for (let n = 0; n < 46; n++) {
              const side = backSides[n % 2];
              const q = P(...wallPt(side, rnd() * sideLen(side), 1.3 + rnd() * (H - 1.4), 0.01));
              stars += `<circle cx="${f1(q[0])}" cy="${f1(q[1])}" r="${n % 3 ? 0.9 : 1.6}" fill="${n % 4 ? "#CECBF6" : "#9FE1CB"}" opacity="${(0.55 + 0.4 * k).toFixed(2)}"/>`;
            }
          }
          break;
        case "glow": case "panel": {
          const pad = it.type === "glow" ? 0.3 : 0.5, pk = it.type === "glow" ? k * 0.85 : k * 0.95;
          blurWall(it, pad, pk, col, it.type === "glow" ? 0.4 : 0.3);
          const mid = (Number(it.from) + Number(it.to)) / 2, bp = wallPt(it.side, mid, 0, 0.7);
          pool(bp[0], bp[1], 0, 0.9, k * 0.35, col, 0.15);
          break;
        }
        case "strip": {
          const [a, b] = stripEnds(it), len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(3, Math.ceil(len / 0.5));
          const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
          const m0 = at(0.5);
          const occ = it.mount === "under" ? items.find((o2) => o2.x && o2.y && o2.type !== "rug" && Math.min(...o2.x) <= m0[0] && m0[0] <= Math.max(...o2.x) && Math.min(...o2.y) <= m0[1] && m0[1] <= Math.max(...o2.y)) : null;
          if (occ) {
            // The light spills out from all round the furniture on the floor; the furniture blocks it (see the masks below).
            const pad = 0.7, x0 = Math.max(0, Math.min(...occ.x) - pad), x1 = Math.min(W, Math.max(...occ.x) + pad), y0 = Math.max(0, Math.min(...occ.y) - pad), y1 = Math.min(D, Math.max(...occ.y) + pad);
            const poly = ps([[x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]]);
            uHoles += `<polygon points="${poly}" fill="#000" opacity="${Math.min(1, k * 0.9).toFixed(2)}" filter="url(#${gid}f)"/>`;
            uGlows += `<polygon points="${poly}" fill="${col}" opacity="${Math.min(1, k * 0.3 * gm).toFixed(2)}" filter="url(#${gid}f)">${curPal ? cyc("fill") : ""}</polygon>`;
            if (!uSeen.has(occ)) { uSeen.add(occ); uOcc += drawItem(occ); }
          } else if (it.mount === "under") {
            // Tucked under furniture: only a glow on the floor around it.
            blurLine(a, b, 0.9 * s, k * 0.8, col, 0.4);
            for (let i = 0; i <= n; i++) { const q = at(i / n); pool(q[0], q[1], 0, 0.9, k * 0.4, col, 0.14); }
          } else if (it.mount === "floor") {
            blurLine(a, b, 0.8 * s, k * 0.9, col, 0.45);
            for (let i = 0; i <= n; i++) { const q = at(i / n); pool(q[0], q[1], 0, 1.0, k * 0.35, col, 0.14); }
          } else if (it.mount === "wall") {
            // On a wall: washes the wall it is fixed to, and the floor beneath.
            const m = at(0.5), z = (a[2] + b[2]) / 2;
            const side = [["n", m[1]], ["s", D - m[1]], ["w", m[0]], ["e", W - m[0]]].sort((p, q) => p[1] - q[1])[0][0];
            const along = side === "n" || side === "s" ? [a[0], b[0]] : [a[1], b[1]];
            if (backSides.includes(side)) blurWall({ side, from: Math.min(...along), to: Math.max(...along), z: [Math.max(0, z - 0.6), Math.min(H, z + 0.6)] }, 0.2, k * 0.8, col, 0.3);
            blurLine(a, b, 0.6 * s, k * 0.6, col, 0.35);
            for (let i = 0; i <= n; i++) { const q = at(i / n); pool(q[0], q[1], 0, 0.8, k * 0.25, col, 0.1); }
          } else {
            blurLine(a, b, 1.1 * s, k * 0.9, col, 0.45);
            for (const t of [0.15, 0.5, 0.85]) pool(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0, 0.8, k * 0.3, col, 0.12);
          }
          break;
        }
      }
    });
    // Lights with no place in the room (the "other lights" list) lift the whole room a little.
    const extraOn = (room.extra || []).filter((e) => /^(light|switch)\./.test(e) && isOn(e)).length;
    if (extraOn) blob(roomMid[0], roomMid[1], roomW * 0.8, roomH * 0.8, Math.min(0.3, extraOn * 0.07), "#FAC775", 0.05);
    // What a TV is showing: its "media" list holds media players in priority order, and the first one that is
    // playing (or, failing that, paused) wins. Returns { state, pic } or null when nothing is on.
    function tvMedia(it) {
      const es = (Array.isArray(it.media) ? it.media : []).concat(it.entity ? [it.entity] : []).filter(Boolean);
      let best = null;
      for (const e of es) {
        const m = st(e);
        if (!m) continue;
        if (m.state === "playing") { best = m; break; }
        if (m.state === "paused" && !best) best = m;
      }
      if (!best) return null;
      const a = best.attributes || {};
      return { state: best.state, pic: a.entity_picture_local || a.entity_picture || "" };
    }
    // A playing TV lights its wall and the floor in front of it with a cool glow.
    items.filter((it) => it.type === "tv" && it.side && tvMedia(it) && tvMedia(it).state === "playing").forEach((it) => {
      gm = 1; curPal = null;
      const mid = (it.from + it.to) / 2, zc = (it.z[0] + it.z[1]) / 2;
      if (backSides.includes(it.side)) blurWall({ side: it.side, from: it.from - 0.4, to: it.to + 0.4, z: [it.z[0] - 0.3, it.z[1] + 0.3] }, 0.2, 0.55, "#9DB8FF", 0.22);
      const n = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] }[it.side], w0 = wallPt(it.side, mid, 0, 0);
      pool(w0[0] + n[0] * 1.3, w0[1] + n[1] * 1.3, 0, 1.6, 0.4, "#9DB8FF", 0.12);
    });
    // ---- Daylight through the windows ----
    // Each window or glass door lets in light in proportion to the weather, the sun's height and what its blinds
    // let through. A sheer blind passes about half, a blockout almost none. When the sun is on that side of the
    // house a patch of direct sunlight falls on the floor; otherwise the window just lifts the room a little.
    // Daylight is its own thing: nothing a lamp set (its lit area, its colour boost) may leak into it.
    spillOff = false; gm = 1; curPal = null;
    if (day > 0.02 && !room.outdoor) {
      const SUN = "#FFE7B0", SKY = "#E3EEFF";
      const facing = { n: 0, e: 90, s: 180, w: 270 };
      const inward = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] };
      let glass = 0;
      (room.openings || []).forEach((op) => {
        if (!["window", "slider", "screen"].includes(op.kind)) return;
        const side = op.side, a0 = Number(op.from), b0 = Number(op.to);
        if (!(side in facing) || !Number.isFinite(a0) || !Number.isFinite(b0)) return;
        const a = Math.min(a0, b0), b = Math.max(a0, b0), L = b - a;
        if (L < 0.2) return;
        const sl = Number(op.sill || 0), hd = Number(op.head || 2.1);
        const N = Math.max(3, Math.min(10, Math.round(L / 0.3)));
        const trans = (f) => {
          let t = 1;
          (op.blinds || []).forEach((bl) => {
            const f0 = Math.max(0, Math.min(1, Number(bl.from) || 0)), f1 = Math.max(0, Math.min(1, bl.to == null ? 1 : Number(bl.to)));
            if (f < Math.min(f0, f1) || f > Math.max(f0, f1)) return;
            const bs = bl.entity && st(bl.entity);
            let pos = 100;
            if (bs && bs.attributes && bs.attributes.current_position != null) pos = Number(bs.attributes.current_position);
            else if (bs) pos = bs.state === "closed" ? 0 : 100;
            // Only the part of the opening the roll has come down over is covered.
            const dropFrac = 1 - pos / 100;
            t *= 1 - dropFrac * (1 - (bl.type === "sheer" ? 0.5 : 0.02));
          });
          return t;
        };
        const segs = Array.from({ length: N }, (_, i) => ({ f: (i + 0.5) / N, t: trans((i + 0.5) / N) }));
        const avg = segs.reduce((x, q) => x + q.t, 0) / N;
        glass += L * Math.max(0.1, hd - sl) * avg;
        if (avg < 0.03) return;
        const n = inward[side], dirx = -Math.sin((azim * Math.PI) / 180), diry = Math.cos((azim * Math.PI) / 180);
        const cosI = dirx * n[0] + diry * n[1];
        const direct = cosI > 0.05 && elev > 2 ? day * wxk[1] * Math.min(1, cosI * 1.4) : 0;
        const tanE = Math.tan((Math.max(elev, 7) * Math.PI) / 180) * 0.6;
        const reach = (z) => Math.min(Math.max(0.3, Math.min(side === "n" || side === "s" ? D : W, 6)), z / tanE);
        const wp = (t, z) => wallPt(side, t, z, 0.02);
        segs.forEach((q) => {
          const t0 = a + L * (q.f - 0.5 / N), t1 = a + L * (q.f + 0.5 / N);
          if (q.t < 0.03) return;
          // Skylight: a soft wash on the floor under the window, always present in daylight.
          const sky = day * wxk[0] * q.t;
          // The glass itself shows the bright outdoors, so the room's darkness is lifted over it.
          if (backSides.includes(side)) holes += `<polygon points="${ps([wp(t0, sl), wp(t1, sl), wp(t1, hd), wp(t0, hd)])}" fill="#000" opacity="${Math.min(0.9, 0.35 + sky * 0.65).toFixed(2)}"/>`;
          const m = wp((t0 + t1) / 2, 0);
          const R = 1.0 + 1.6 * wxk[0];
          pool(m[0] + n[0] * R * 0.7, m[1] + n[1] * R * 0.7, 0, R, Math.min(0.55, sky * 0.22), SKY, 0.1);
          if (direct * q.t > 0.03) {
            const k = Math.min(1, direct * q.t);
            const proj = (t, z) => { const w = wp(t, z), r = reach(z); return [w[0] + dirx * r, w[1] + diry * r, 0]; };
            const pts = [proj(t0, sl), proj(t1, sl), proj(t1, hd), proj(t0, hd)].map((p) => [Math.max(0, Math.min(W, p[0])), Math.max(0, Math.min(D, p[1])), 0]);
            const pp = ps(pts);
            holes += `<polygon points="${pp}" fill="#000" opacity="${Math.min(1, k * 0.95).toFixed(2)}" filter="url(#${gid}f)"/>`;
            glows += `<polygon points="${pp}" fill="${SUN}" opacity="${Math.min(1, k * 0.8).toFixed(2)}" filter="url(#${gid}f)"/>`;
          }
        });
      });
      // The more open glass the room has, the lighter it is all over in the daytime.
      const open = Math.min(1, (glass * 5) / Math.max(1, W * D));
      ambient = Math.max(0.5, 0.92 - 0.4 * day * (0.3 + 0.7 * wxk[0]) * (0.15 + 0.85 * open));
    } else if (room.outdoor) {
      ambient = 0.92 - 0.36 * day * (0.35 + 0.65 * wxk[0]);
    } else if (!dayOn) {
      ambient = 0.92;
    }
    const hull = (() => {
      const pts = [[0, 0], [W, 0], [W, D], [0, D]].flatMap(([x, y]) => [P(x, y, 0), P(x, y, H)]).map((q) => [q[0], q[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const half = (arr) => { const h = []; arr.forEach((q) => { while (h.length >= 2 && cr(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); }); h.pop(); return h; };
      return half(pts).concat(half(pts.slice().reverse()));
    })();
    o += `<defs><radialGradient id="${gid}h"><stop offset="0" stop-color="#000" stop-opacity="1"/><stop offset=".35" stop-color="#000" stop-opacity=".72"/><stop offset=".7" stop-color="#000" stop-opacity=".25"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
      <filter id="${gid}f" filterUnits="userSpaceOnUse" x="0" y="0" width="${VW}" height="${VH}"><feGaussianBlur stdDeviation="${f1(0.3 * s)}"/></filter>${gdefs}
      <filter id="${gid}wh" filterUnits="userSpaceOnUse" x="0" y="0" width="${VW}" height="${VH}"><feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 1 0"/></filter>
      <filter id="${gid}bk" filterUnits="userSpaceOnUse" x="0" y="0" width="${VW}" height="${VH}"><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0"/></filter>
      <mask id="${gid}m" maskUnits="userSpaceOnUse" x="0" y="0" width="${VW}" height="${VH}"><rect x="0" y="0" width="${VW}" height="${VH}" fill="#fff"/>${uHoles}${uOcc ? `<g filter="url(#${gid}wh)">${uOcc}</g>` : ""}${holes}</mask>
      <mask id="${gid}u" maskUnits="userSpaceOnUse" x="0" y="0" width="${VW}" height="${VH}"><rect x="0" y="0" width="${VW}" height="${VH}" fill="#fff"/>${uOcc ? `<g filter="url(#${gid}bk)">${uOcc}</g>` : ""}</mask></defs>
      <polygon points="${hull.map((q) => f1(q[0]) + "," + f1(q[1])).join(" ")}" fill="#05070f" fill-opacity="${ambient}" mask="url(#${gid}m)" pointer-events="none"/>
      <g pointer-events="none" style="mix-blend-mode:screen">${glows}${uGlows ? `<g mask="url(#${gid}u)">${uGlows}</g>` : ""}</g><g pointer-events="none">${stars}</g>${offMarkers()}${underMarkers()}${iconMarkers()}`;

    // A strip tucked under furniture can't be seen or tapped, so it gets a small bulb to tap, drawn above everything.
    function underMarkers() {
      let m = "";
      items.forEach((it) => {
        if (it.type !== "strip" || it.mount !== "under" || !it.entity) return;
        const on = isOn(it.entity), [a, b] = stripEnds(it), q = P((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.03), x = q[0], y = q[1];
        const ink = on ? "#3a2a05" : "#E6E3D8";
        m += `<g data-e="${esc(it.entity)}" data-n="${esc(it.name || it.entity)}" style="cursor:pointer"><circle cx="${f1(x)}" cy="${f1(y)}" r="9" fill="${on ? "#FAC775" : "#05070f"}" fill-opacity="${on ? 0.95 : 0.6}" stroke="#E6E3D8" stroke-opacity=".85" stroke-width="1.2"/>
          <path d="M${f1(x - 2.6)} ${f1(y + 3.4)} h5.2 M${f1(x - 1.8)} ${f1(y + 5.4)} h3.6" stroke="${ink}" stroke-width="1" stroke-linecap="round" fill="none"/>
          <path d="M${f1(x - 2.2)} ${f1(y + 3.2)} C${f1(x - 5)} ${f1(y - 0.5)} ${f1(x - 3.2)} ${f1(y - 5.2)} ${f1(x)} ${f1(y - 5.2)} C${f1(x + 3.2)} ${f1(y - 5.2)} ${f1(x + 5)} ${f1(y - 0.5)} ${f1(x + 2.2)} ${f1(y + 3.2)} Z" fill="none" stroke="${ink}" stroke-width="1"/></g>`;
      });
      return m;
    }

    // Any light can have a clear icon drawn on it (wall panels, strips, lamps...) without moving it. Downlights and ceiling lights use their icon as the fitting itself.
    function iconMarkers() {
      let m = "", n = 0;
      items.forEach((it) => {
        if (!it.icon || it.icon === "none" || !it.entity || !HR.LIGHT_TYPES.includes(it.type)) return;
        const pts = [];
        if (it.type === "downlights") (it.points || []).forEach((q) => pts.push(P(q[0], q[1], dlZ(it))));
        else if (it.type === "ceiling" && it.at) pts.push(P(it.at[0], it.at[1], H - 0.05));
        else if (it.type === "floor_lamp" && it.at) pts.push(P(it.at[0], it.at[1], Number(it.h || 1.55)));
        else if (it.type === "table_lamp" && it.at) pts.push(P(it.at[0], it.at[1], Number(it.at[2] || 0.75) + 0.42));
        else if (it.type === "pendant") (it.points || []).forEach((q) => pts.push(P(q[0], q[1], Number(it.drop || 1.6))));
        else if (it.at) pts.push(P(it.at[0], it.at[1], Number(it.at[2] || (it.type === "spot" ? 2 : 0)) + (it.type === "spot" ? 0 : 0.4)));
        else if (it.side && it.from != null && it.z) pts.push(P(...wallPt(it.side, (Number(it.from) + Number(it.to)) / 2, (Number(it.z[0]) + Number(it.z[1])) / 2)));
        else if (it.from && it.to) { const [a, b] = stripEnds(it); pts.push(P((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, ((a[2] || 0) + (b[2] || 0)) / 2)); }
        const on = allEnts(it).some((e) => isOn(e)), col = /^#[0-9a-f]{6}$/i.test(it.tint || "") ? it.tint : on ? colOf(allEnts(it).find((e) => isOn(e))) : "#05070f";
        const isz = (Number(it.iconSize) > 0 ? Number(it.iconSize) : 1) * (it.type === "downlights" || it.type === "ceiling" ? 1 : Number(it.scale) > 0 ? Number(it.scale) : 1);
        if (pts[0]) iconAnchors[it._i] = [pts[0][0], pts[0][1], isz];
        pts.forEach((q) => {
          m += tagIx(it, `<g data-e="${esc(it.entity)}" data-n="${esc(it.name || it.entity)}" style="cursor:pointer"><circle cx="${f1(q[0])}" cy="${f1(q[1])}" r="${f1(14 * isz)}" fill="${on ? col : "#05070f"}" fill-opacity="${on ? 0.35 : 0.55}" stroke="#E6E3D8" stroke-opacity=".6" stroke-width="1"/>${HR.bulb(Number(q[0]), Number(q[1]), 17 * isz, `${clipId}ic${n++}`, on, it.icon)}</g>`, true);
        });
      });
      return m;
    }

    // A light that is off sits under the darkness, so its artwork is drawn again above it, where it can be seen and tapped.
    function offMarkers() {
      // Anything nearer the viewer than the light (a couch in front of a floor lamp) is cut out of the redraw, so it still hides the light.
      let n = 0;
      return items.filter((it) => HR.LIGHT_TYPES.includes(it.type) && it.entity && !allEnts(it).some((e) => isOn(e)) && it.mount !== "under").map((it) => {
        const art = tagIx(it, drawItem(it)), k = seq.findIndex((x) => x.it === it);
        const occ = k < 0 ? "" : seq.slice(k + 1).filter((x) => x.fp && !(x.it && HR.LIGHT_TYPES.includes(x.it.type))).map((x) => x.svg).join("");
        if (!occ) return art;
        const id = `${gid}o${n++}`;
        return `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${VW}" height="${VH}"><rect x="0" y="0" width="${VW}" height="${VH}" fill="#fff"/><g filter="url(#${gid}bk)">${occ}</g></mask><g mask="url(#${id})">${art}</g>`;
      }).join("");
    }

    function drawItem(it) { const prev = RT; RT = rotOf(it); try { return drawItemRaw(it); } finally { RT = prev; } }
    function drawItemRaw(it) {
      const es = allEnts(it), onEs = es.filter((e) => isOn(e)), on = onEs.length > 0;
      const c = /^#[0-9a-f]{6}$/i.test(it.tint || "") ? it.tint : onEs.length ? colOf(onEs[0]) : it.entity ? colOf(it.entity) : "#FAC775";
      const off = "#B4B2A9";
      const pt = (x, y, z) => P(x, y, z).map((n) => n.toFixed(1));
      const wrap = (inner, hit) => (it.entity ? `<g data-e="${esc(it.entity)}"${es.length > 1 ? ` data-es="${esc(es.join(","))}"` : ""} data-n="${esc(it.name || it.entity)}">${hit || ""}${inner}</g>` : inner);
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
        case "lcouch": {
          // L-shaped corner couch: one seat and one back, each an L-shaped solid, with an arm at each end. Legs are `arm` deep.
          const col = it.color || "#888780", zs = Number(it.seat || 0.42), cn = it.corner || "nw", d0 = Number(it.arm || 0.9);
          const [x0, x1] = [Math.min(...it.x), Math.max(...it.x)], [y0, y1] = [Math.min(...it.y), Math.max(...it.y)];
          const Wd = x1 - x0, Hd = y1 - y0, d = Math.min(d0, Wd - 0.2, Hd - 0.2), bt = 0.22, at = 0.15, bk = shade(col, 0.92);
          const wx = cn[1] === "w", wy = cn[0] === "n";
          const X = (a, b) => (wx ? [x0 + a, x0 + b] : [x1 - b, x1 - a]), Y = (a, b) => (wy ? [y0 + a, y0 + b] : [y1 - b, y1 - a]);
          const pt2 = ([a, b]) => [wx ? x0 + a : x1 - a, wy ? y0 + b : y1 - b];
          const L = (t) => [[0, 0], [Wd, 0], [Wd, t], [t, t], [t, Hd], [0, Hd]].map(pt2);
          const pieces = [
            { s: () => prism(L(bt), zs, 0.85, bk), c: pt2([(Wd + bt) / 2 * 0.5, (Hd + bt) / 2 * 0.5]) },
            { s: () => box(X(Wd - at, Wd), Y(bt, d), [zs, 0.62], col), c: pt2([Wd - at / 2, (bt + d) / 2]) },
            { s: () => box(X(bt, d), Y(Hd - at, Hd), [zs, 0.62], col), c: pt2([(bt + d) / 2, Hd - at / 2]) },
          ].map((p) => { const r = rp(p.c[0], p.c[1]); return { s: p.s, d: depth(r[0], r[1]) }; }).sort((a, b) => a.d - b.d);
          return prism(L(d), 0, zs, col) + pieces.map((p) => p.s()).join("");
        }
        case "monitor": {
          // A flat screen on a stand. `yaw` turns it about the stand, `tilt` leans the top back (or forward), `orient` is landscape or portrait.
          const col = it.color || "#23272e", { w, h } = monDims(it), hw = w / 2;
          const a = ((Number(it.yaw) || 0) * Math.PI) / 180, t = ((Number(it.tilt) || 0) * Math.PI) / 180;
          const fx = -Math.sin(a), fy = Math.cos(a), rx = Math.cos(a), ry = Math.sin(a);
          const x = Number(it.at[0]), y = Number(it.at[1]), z = Number(it.at[2] || 0), zb = it.orient === "portrait" ? 0.13 : 0.07;
          const vx = -Math.sin(t) * fx, vy = -Math.sin(t) * fy, vz = Math.cos(t), nx = Math.cos(t) * fx, ny = Math.cos(t) * fy, nz = Math.sin(t);
          const C = (u, v, n) => [x + rx * u + vx * v + nx * n, y + ry * u + vy * v + ny * n, z + zb + vz * v + nz * n];
          const th = 0.025, bz = Math.min(0.014, w * 0.03);
          const front = [C(-hw, 0, 0), C(hw, 0, 0), C(hw, h, 0), C(-hw, h, 0)], back = [C(-hw, 0, -th), C(hw, 0, -th), C(hw, h, -th), C(-hw, h, -th)];
          const scr = [C(-hw + bz, bz, 0.002), C(hw - bz, bz, 0.002), C(hw - bz, h - bz, 0.002), C(-hw + bz, h - bz, 0.002)];
          // Is the front of the screen turned towards the viewer? (the direction that keeps a point on the same spot of the screen as it rises)
          const A0 = P(0, 0, 0), A1 = P(1, 0, 0), A2 = P(0, 1, 0), A3 = P(0, 0, 1);
          const m11 = A1[0] - A0[0], m12 = A2[0] - A0[0], m21 = A1[1] - A0[1], m22 = A2[1] - A0[1], b1 = -(A3[0] - A0[0]), b2 = -(A3[1] - A0[1]), det = m11 * m22 - m12 * m21 || 1e-9;
          const seen = nx * ((b1 * m22 - m12 * b2) / det) + ny * ((m11 * b2 - m21 * b1) / det) + nz > 0;
          const R = (u0, u1, n0, n1) => [[u0, n0], [u1, n0], [u1, n1], [u0, n1]].map(([u, n]) => [x + rx * u + fx * n, y + ry * u + fy * n]);
          const bw = Math.min(0.34, Math.max(0.2, w * 0.32));
          const stand = prism(R(-bw / 2, bw / 2, -0.1, 0.09), z, z + 0.012, shade(col, 1.25)) + prism(R(-0.03, 0.03, -0.075, -0.03), z, z + zb + h * 0.3, shade(col, 1.45));
          const sides = [0, 1, 2, 3].map((i) => poly([front[i], front[(i + 1) % 4], back[(i + 1) % 4], back[i]], shade(col, 0.8), `stroke="${shade(col, 0.6)}" stroke-width=".3"`)).join("");
          const bezel = poly(front, col, `stroke="${shade(col, 0.6)}" stroke-width=".4"`) + poly(scr, "#16202e", "") + poly([scr[0], scr[1], C(hw - bz, h * 0.45, 0.002), C(-hw + bz, h * 0.62, 0.002)], "#7FA6D8", 'fill-opacity=".10"');
          const rear = poly(back, shade(col, 0.9), `stroke="${shade(col, 0.6)}" stroke-width=".4"`);
          return seen ? stand + rear + sides + bezel : bezel + sides + rear + stand;
        }
        case "ldesk": {
          // L-shaped desk: one L-shaped top on legs, `arm` deep, turning in the chosen corner.
          const col = it.color || "#BA7517", h = Number(it.h || 0.75), leg = shade(col, 0.7), cn = it.corner || "nw", d0 = Number(it.arm || 0.7);
          const [x0, x1] = [Math.min(...it.x), Math.max(...it.x)], [y0, y1] = [Math.min(...it.y), Math.max(...it.y)];
          const Wd = x1 - x0, Hd = y1 - y0, d = Math.min(d0, Wd - 0.2, Hd - 0.2), wx = cn[1] === "w", wy = cn[0] === "n", i = 0.06, l = 0.07;
          const X = (a, b) => (wx ? [x0 + a, x0 + b] : [x1 - b, x1 - a]), Y = (a, b) => (wy ? [y0 + a, y0 + b] : [y1 - b, y1 - a]);
          const pt2 = ([a, b]) => [wx ? x0 + a : x1 - a, wy ? y0 + b : y1 - b];
          const legs = [[0, 0], [Wd, 0], [Wd, d], [d, d], [d, Hd], [0, Hd]].map(([cu, cv]) => {
            const lu = cu === 0 ? i : cu - i - l, lv = cv === 0 ? i : cv - i - l;
            return { x: X(lu, lu + l), y: Y(lv, lv + l), z: [0, h - 0.05], col: leg };
          });
          return parts(legs) + prism([[0, 0], [Wd, 0], [Wd, d], [d, d], [d, Hd], [0, Hd]].map(pt2), h - 0.05, h, col);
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
        case "car": {
          // A parked car, built from a side profile (boot, rear window, roof, windscreen, bonnet) pushed across the car's width,
          // with side windows, wheels and lights. The nose points the way `front` says (default: along the long side).
          const col = it.color || "#378ADD";
          const [x0, x1] = [Math.min(...it.x), Math.max(...it.x)], [y0, y1] = [Math.min(...it.y), Math.max(...it.y)];
          const front = it.front || (y1 - y0 >= x1 - x0 ? "s" : "e");
          const alongY = front === "n" || front === "s", len = alongY ? y1 - y0 : x1 - x0, wid = alongY ? x1 - x0 : y1 - y0;
          const sc = Math.min(1.4, len / 4.6);                                   // a shorter car is a smaller car
          const Wd = (u, v, z) => {
            const L = front === "s" ? y0 + u * len : front === "n" ? y1 - u * len : front === "e" ? x0 + u * len : x1 - u * len, T = (alongY ? x0 : y0) + v * wid;
            const w = alongY ? rp(T, L) : rp(L, T);
            return [w[0], w[1], z * sc];
          };
          const cc = (p) => p.reduce((a, q) => a + depth(q[0], q[1]), 0) / p.length;
          const V0 = 0.04, V1 = 0.96, zb = 0.25;
          const top = [[0, 0.55], [0.02, 0.8], [0.24, 0.84], [0.36, 1.28], [0.62, 1.3], [0.76, 0.88], [0.97, 0.8], [1, 0.52]];
          const kinds = ["body", "body", "glass", "roof", "glass", "body", "body"];
          const body = dim(col), glass = dim("#3d526b"), roof = dim(shade(col, 1.08)), tyre = dim("#1c1c1f"), rim = dim("#9a9a9a");
          const side = (v) => {
            const prof = poly([...[[0, zb], [1, zb]].map(([u, z]) => Wd(u, v, z)), ...top.slice().reverse().map(([u, z]) => Wd(u, v, z))], shade(col, 0.74));
            const win = poly([[0.26, 0.87], [0.37, 1.24], [0.61, 1.26], [0.74, 0.9]].map(([u, z]) => Wd(u, v + (v < 0.5 ? -0.004 : 0.004), z)), glass);
            const wheel = (uc) => {
              const ring = (r) => Array.from({ length: 14 }, (_, k) => { const a = (k / 14) * 2 * Math.PI; return Wd(uc + (r * Math.cos(a)) / (len / sc), v + (v < 0.5 ? -0.01 : 0.01), 0.33 + r * Math.sin(a)); });
              return poly(ring(0.33), tyre) + poly(ring(0.17), rim);
            };
            return prof + win + wheel(0.19) + wheel(0.8);
          };
          const sideV = depth(...Wd(0.5, V0, 0.5)) >= depth(...Wd(0.5, V1, 0.5)) ? [V1, V0] : [V0, V1];     // far side first
          const quads = top.slice(0, -1).map((a, k) => {
            const b = top[k + 1], pts = [Wd(a[0], V0, a[1]), Wd(b[0], V0, b[1]), Wd(b[0], V1, b[1]), Wd(a[0], V1, a[1])];
            return { pts, d: cc(pts), f: kinds[k] === "glass" ? glass : kinds[k] === "roof" ? roof : body };
          }).sort((a, b) => a.d - b.d);
          const end = (u, z1) => poly([[V0, zb], [V1, zb], [V1, z1], [V0, z1]].map(([v, z]) => Wd(u, v, z)), shade(col, 0.6));
          const lamp = (u, v0, v1, f) => poly([[v0, 0.4], [v1, 0.4], [v1, 0.5], [v0, 0.5]].map(([v, z]) => Wd(u, v, z)), dim(f));
          return side(sideV[0]) + end(0, 0.55) + end(1, 0.52) + lamp(1, 0.1, 0.3, "#FFF1B8") + lamp(1, 0.7, 0.9, "#FFF1B8") + lamp(0, 0.1, 0.3, "#D83A3A") + lamp(0, 0.7, 0.9, "#D83A3A")
            + quads.map((q) => poly(q.pts, q.f)).join("") + side(sideV[1]);
        }
        case "fridge": {
          // A bar fridge: a white cabinet with a door (and a small freezer box) on the `front` side. Things can sit on top of it.
          const col = it.color || "#E8E6DE", h = Number(it.h || 0.85), fr = it.front || "s";
          const [x0, x1] = [Math.min(...it.x), Math.max(...it.x)], [y0, y1] = [Math.min(...it.y), Math.max(...it.y)];
          const body = box(it.x, it.y, [0, h], col);
          const e = 0.012, ay = fr === "n" || fr === "s";
          const a0 = (ay ? x0 : y0) + 0.03, a1 = (ay ? x1 : y1) - 0.03;
          const plane = fr === "s" ? y1 + e : fr === "n" ? y0 - e : fr === "e" ? x1 + e : x0 - e;
          const quad = (b0, b1, z0, z1) => (ay ? [[b0, plane, z0], [b1, plane, z0], [b1, plane, z1], [b0, plane, z1]] : [[plane, b0, z0], [plane, b1, z0], [plane, b1, z1], [plane, b0, z1]]).map(([px, py, pz]) => { const q = rp(px, py); return [q[0], q[1], pz]; });
          // visible when the door's side is nearer the viewer than the opposite side
          const fx = ay ? (x0 + x1) / 2 : plane, fy = ay ? plane : (y0 + y1) / 2, ox = ay ? (x0 + x1) / 2 : (x0 + x1) - plane, oy = ay ? (y0 + y1) - plane : (y0 + y1) / 2;
          const fW = rp(fx, fy), oW = rp(ox, oy), vis = depth(fW[0], fW[1]) > depth(oW[0], oW[1]);
          if (!vis) return body;
          const dc = dim(shade(col, 0.96)), line = dim("#6b6b66"), grip = dim("#9a9a94");
          const mk = (b0, b1, z0, z1, f) => poly(quad(b0, b1, z0, z1), f);
          const fz = h - 0.24;
          const gx = ay ? (fr === "s" ? a1 - 0.06 : a0 + 0.06) : (fr === "e" ? a1 - 0.06 : a0 + 0.06);
          return body + mk(a0, a1, 0.05, fz - 0.01, dc) + mk(a0, a1, fz + 0.01, h - 0.03, dim(shade(col, 0.9))) + mk(a0, a1, fz - 0.01, fz + 0.01, line)
            + mk(gx - 0.012, gx + 0.012, 0.3, 0.62, grip) + mk(gx - 0.012, gx + 0.012, fz + 0.04, fz + 0.16, grip);
        }
        case "fountain": {
          // A small tabletop plant water feature: a bowl with a plant and a little fountain. It runs when its switch is on.
          const [x, y] = it.at, z = Number(it.at[2] || 0), b = pt(x, y, z), bx = Number(b[0]), by = Number(b[1]);
          const water = on ? "#4FB7F5" : dim("#5B6F7A"), bowl = dim("#7C8A90"), rimc = dim("#A9B4B8"), leaf = dim("#639922"), leaf2 = dim("#7DB92F");
          const jets = on ? `<g fill="none" stroke="#B5E4FF" stroke-width="1.3" stroke-linecap="round" opacity=".9">
              <path d="M${bx} ${by - 12} q-5 -9 -9 -1"><animate attributeName="stroke-dasharray" values="0 30;12 30;0 30" dur="1.6s" repeatCount="indefinite"/></path>
              <path d="M${bx} ${by - 12} q5 -9 9 -1"><animate attributeName="stroke-dasharray" values="0 30;12 30;0 30" dur="1.6s" begin=".3s" repeatCount="indefinite"/></path>
              <path d="M${bx} ${by - 12} v-6"><animate attributeName="stroke-dasharray" values="0 20;7 20;0 20" dur="1.2s" repeatCount="indefinite"/></path></g>
            <ellipse cx="${bx}" cy="${by - 3}" rx="9" ry="3.6" fill="none" stroke="#DDF3FF" stroke-width=".7"><animate attributeName="rx" values="5;11" dur="1.8s" repeatCount="indefinite"/><animate attributeName="opacity" values=".8;0" dur="1.8s" repeatCount="indefinite"/></ellipse>
            <circle cx="${bx - 6}" cy="${by - 14}" r="1.1" fill="#CFEFFF"><animate attributeName="cy" values="${by - 18};${by - 4}" dur="1.1s" repeatCount="indefinite"/><animate attributeName="opacity" values="1;0" dur="1.1s" repeatCount="indefinite"/></circle>
            <circle cx="${bx + 6}" cy="${by - 14}" r="1.1" fill="#CFEFFF"><animate attributeName="cy" values="${by - 18};${by - 4}" dur="1.3s" repeatCount="indefinite"/><animate attributeName="opacity" values="1;0" dur="1.3s" repeatCount="indefinite"/></circle>` : "";
          const glow = on ? `<ellipse cx="${bx}" cy="${by - 3}" rx="20" ry="10" fill="#4FB7F5" opacity=".28"><animate attributeName="opacity" values=".18;.4;.18" dur="2s" repeatCount="indefinite"/></ellipse><ellipse cx="${bx}" cy="${by - 3}" rx="13" ry="6" fill="none" stroke="#7FD0FF" stroke-width="1.2" opacity=".9"/>` : "";
          return wrap(`<circle cx="${bx}" cy="${by - 8}" r="16" fill="transparent"/>${glow}
            <ellipse cx="${bx}" cy="${by}" rx="12" ry="5.6" fill="${bowl}"/><rect x="${bx - 12}" y="${by - 3}" width="24" height="3" fill="${bowl}"/>
            <ellipse cx="${bx}" cy="${by - 3}" rx="12" ry="5.2" fill="${rimc}"/><ellipse cx="${bx}" cy="${by - 3}" rx="9.6" ry="4" fill="${water}"/>
            <path d="M${bx - 2} ${by - 4} q-7 -4 -9 -12 q7 0 9 12 Z" fill="${leaf}"/><path d="M${bx + 2} ${by - 4} q7 -5 9 -13 q-8 1 -9 13 Z" fill="${leaf2}"/><path d="M${bx} ${by - 4} q-1 -8 2 -14 q2 7 -2 14 Z" fill="${leaf}"/>${jets}`);
        }
        case "tv": {
          const frame = poly([wallPt(it.side, it.from, it.z[0], 0.03), wallPt(it.side, it.to, it.z[0], 0.03), wallPt(it.side, it.to, it.z[1], 0.03), wallPt(it.side, it.from, it.z[1], 0.03)], "#2C2C2A");
          const m = tvMedia(it);
          if (!m) return frame;
          // The screen: the cover art or picture of what is playing, laid on the wall's plane (an affine map of the image).
          // Seen from inside the room, the south and west walls run right to left, so the picture is flipped there.
          const flip = it.side === "s" || it.side === "w", t0 = flip ? it.to : it.from, t1 = flip ? it.from : it.to;
          const pad = 0.025, z0 = it.z[0] + pad, z1 = it.z[1] - pad;
          const tl = P(...wallPt(it.side, t0, z1, 0.035)), tr = P(...wallPt(it.side, t1, z1, 0.035)), bl = P(...wallPt(it.side, t0, z0, 0.035));
          const mx = [tr[0] - tl[0], tr[1] - tl[1], bl[0] - tl[0], bl[1] - tl[1], tl[0], tl[1]].map((v) => v.toFixed(3)).join(" ");
          const dim = m.state === "paused" ? '<rect width="1" height="1" fill="#000" fill-opacity=".5"/>' : "";
          const pic = m.pic ? `<image href="${esc(m.pic)}" width="1" height="1" preserveAspectRatio="xMidYMid slice"/>` : `<rect width="1" height="1" fill="#26334d"/>`;
          return frame + `<g transform="matrix(${mx})">${pic}${dim}</g>`;
        }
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
          // Each fitting is a small grey, shaded light bulb standing upright.
          let inner = "";
          (it.points || []).forEach((p, pi) => {
            const q = pt(p[0], p[1], dlZ(it)), z1 = dlSize(it);
            inner += `<circle cx="${q[0]}" cy="${q[1]}" r="${10 * z1}" fill="transparent"/>${on ? `<circle cx="${q[0]}" cy="${Number(q[1]) - 2 * z1}" r="${11 * z1}" fill="${c}" fill-opacity="${alphaOf(it.entity, 0.4)}"/>` : ""}${HR.bulb(Number(q[0]), Number(q[1]), 13 * z1, `${clipId}dg${items.indexOf(it)}x${pi}`, on)}`;
          });
          return wrap(inner);
        }
        case "ceiling": {
          const q = pt(it.at[0], it.at[1], H - 0.05);
          if (false) return wrap(`<circle cx="${q[0]}" cy="${q[1]}" r="16" fill="transparent"/>${on ? `<circle cx="${q[0]}" cy="${q[1]}" r="15" fill="${c}" fill-opacity="${alphaOf(it.entity, 0.4)}"/>` : ""}${HR.bulb(Number(q[0]), Number(q[1]) + 2, 16, `${clipId}cl${items.indexOf(it)}`, on, it.icon)}`);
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
          const [f0, t0] = stripEnds(it);
          const a = P(...f0), b = P(...t0);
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
          const b = pt(it.at[0], it.at[1], Number(it.at[2] || 0));
          return `<rect x="${b[0] - 4}" y="${b[1] - 7}" width="8" height="7" fill="${dim("#854F0B")}"/><ellipse cx="${b[0]}" cy="${b[1] - 17}" rx="7" ry="11" fill="${dim("#639922")}"/>`;
        }
      }
      return "";
    }

    // Turns a point on the screen back into a spot on the floor plan, for a given height. The editor uses it to move things in the preview.
    const unP = (sx, sy, z) => { const a = P(0, 0, z), bx = P(1, 0, z), by = P(0, 1, z), m11 = bx[0] - a[0], m12 = by[0] - a[0], m21 = bx[1] - a[1], m22 = by[1] - a[1], det = m11 * m22 - m12 * m21 || 1e-9, dx = sx - a[0], dy = sy - a[1]; return [(dx * m22 - m12 * dy) / det, (m11 * dy - m21 * dx) / det]; };
    const anchors = {};
    items.forEach((it) => { const a = anchorOf(it); if (a) anchors[it._i] = [a[0], a[1]]; });
    return { svg: o, VW, VH, lights, onCount, unP, anchors, iconAnchors, zpx: P(0, 0, 0)[1] - P(0, 0, 1)[1] };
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
      // Home Assistant detaches and re-attaches cards (layout changes, switching views, edit mode). Detaching tears the 3D view down, so draw it again.
      if (this._c) { this._sig = null; this._render(); }
    }
    disconnectedCallback() { window.removeEventListener("room-cutaway-updated", this._onLib); this._closeBlinds(); this._drop3d(); }
    set hass(h) {
      this._hass = h;
      HR.ensure(h);
      if (this._pop && this._pop.card) this._pop.card.hass = h;
      const room = this._room();
      if (!room) { if (this._sig !== "none") { this._sig = "none"; this._render(); } return; }
      const ents = this._entities(room);
      const sig = ents.map((e) => { const s = h.states[e]; return s ? s.state + (s.attributes.brightness || "") + (s.attributes.rgb_color || "") + (s.attributes.hs_color || "") + (s.attributes.xy_color || "") + (s.attributes.effect || "") + (s.attributes.color_temp_kelvin || "") + (s.attributes.current_position != null ? "@" + s.attributes.current_position : "") + (s.attributes.entity_picture || "") : "x"; }).join("|") + (() => { const sn = h.states["sun.sun"], wx = h.states[room.weather || this._wxId(h)]; return (sn ? sn.state + Math.round((sn.attributes.elevation || 0) / 2) + "/" + Math.round((sn.attributes.azimuth || 0) / 4) : "") + (wx ? wx.state + (wx.attributes.cloud_coverage != null ? wx.attributes.cloud_coverage : "") : ""); })();
      if (sig !== this._sig) { this._sig = sig; this._render(); }
    }
    _room() { if (!HR.loaded && !HR.failed) return null; return this._c && HR.getRooms()[this._c.room]; }
    _is3d() { return HR.use3d(this._c && this._c.mode); }
    // The weather entity to use when the room doesn't name one: weather.holt, else the first plain (not hourly) forecast.
    _wxId(h) { return HR.pickWeather(h); }
    _entities(room) {
      const s = new Set();
      (room.items || []).forEach((i) => [i.entity].concat(Array.isArray(i.entities) ? i.entities : []).forEach((e) => e && s.add(e)));
      (room.extra || []).forEach((e) => s.add(e));
      (room.items || []).forEach((i) => (Array.isArray(i.media) ? i.media : []).forEach((e) => e && s.add(e)));
      (room.openings || []).forEach((op) => { if (op.entity) s.add(op.entity); (op.blinds || []).forEach((bl) => bl.entity && s.add(bl.entity)); });
      if (this._is3d()) { s.add("sun.sun"); s.add(this._wxId(this._hass)); }
      return [...s];
    }
    _st(e) { return e && this._hass ? this._hass.states[e] : null; }
    _render() {
      if (!this.shadowRoot) this.attachShadow({ mode: "open" });
      const room = this._room();
      if (!room) {
        const waiting = !HR.loaded && !HR.failed && this._c && this._c.room;
        this.shadowRoot.innerHTML = `<ha-card><div style="padding:16px;color:var(--secondary-text-color)">${waiting ? "&nbsp;" : this._c && this._c.room ? "Room not found: " + esc(this._c.room) + ". Open Rooms in the sidebar to check it." : "Choose a room in the card editor."}</div></ha-card>`;
        return;
      }
      const want3d = this._is3d() && this._c3dFailed !== true;
      if (want3d && !HR.three && !this._loading3d) {
        this._loading3d = true;
        HR.load3d().then((ok) => {
          this._loading3d = false;
          if (!ok) { this._try3d = (this._try3d || 0) + 1; if (this._try3d >= 3) this._c3dFailed = true; else { setTimeout(() => { this._sig = null; this._render(); }, 1200 * this._try3d); return; } }
          this._sig = null; this._render();
        });
      }
      const use3d = want3d; // while the 3D file is still loading, show an empty space instead of flashing the 2D drawing
      const r = use3d ? { svg: "", VW: 0, VH: 0, onCount: this._count3d(room), lights: this._lights3d(room) } : HR.renderRoom(room, { st: (e) => this._st(e), weather: this._c.weather_entity || this._wxId(this._hass) });
      const title = this._c.title != null && this._c.title !== "" ? this._c.title : room.name;
      const chips = (room.extra || []).filter((e) => this._st(e) && this._st(e).state !== "unavailable").map((e) => {
        const st = this._st(e), on = st.state === "on";
        const rgb = HR.lightColor(st).c;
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
      ${use3d ? `<div id="v3" style="aspect-ratio:3/2"></div>` : `<svg viewBox="0 0 ${r.VW} ${r.VH}">${r.svg}</svg>`}<div class="msg" id="msg"></div>${chips ? `<div class="chips">${chips}</div>` : ""}</ha-card>`;
      if (use3d) { if (HR.three) this._mount3d(room); } else this._drop3d();
      this._bind();
    }

    _lights3d(room) { return (room.items || []).filter((i) => HR.LIGHT_TYPES.includes(i.type) && i.entity); }
    _count3d(room) { return this._lights3d(room).filter((i) => { const s = this._st(i.entity); return s && s.state === "on"; }).length; }
    // The 3D view lives in its own element that survives re-draws of the card, so the canvas isn't rebuilt on every state change.
    _mount3d(room) {
      const slot = this.shadowRoot.getElementById("v3");
      if (!slot) return;
      if (!this._v3box) { this._v3box = document.createElement("div"); this._v3box.style.cssText = "position:relative;width:100%;touch-action:manipulation"; this._bind3d(this._v3box); }
      slot.style.aspectRatio = ""; slot.appendChild(this._v3box);
      if (!this._r3) {
        try { this._r3 = HR.three.create(this._v3box, {}); }
        catch (e) {
          // WebGL can refuse (too many canvases open, context lost): clean up and try again shortly; after a few tries fall back to 2D.
          this._drop3d(); this._mountTry = (this._mountTry || 0) + 1;
          if (this._mountTry >= 4) { this._c3dFailed = true; this._sig = null; this._render(); }
          else setTimeout(() => { if (this.isConnected) { this._sig = null; this._render(); } }, 800 * this._mountTry);
          return;
        }
      }
      this._mountTry = 0;
      this._push3d(room);
    }
    _push3d(room) {
      if (!this._r3) return;
      const s = HR.settings || {};
      this._r3.update({ room, st: (e) => this._st(e), states: this._hass ? this._hass.states : {}, settings: { north: s.north, weather: this._c.weather_entity || s.weather || "", quality: s.quality } });
      
      this._r3.onFit = () => { HR.iconMarks3d(this._r3, this._room() || room, (e) => this._st(e), this._v3box); };
      HR.iconMarks3d(this._r3, room, (e) => this._st(e), this._v3box);
    }
    _drop3d() { if (this._r3) { try { this._r3.dispose(); } catch (e) { /* gone */ } this._r3 = null; } if (this._v3box) { this._v3box.remove(); this._v3box = null; } }
    _bind3d(box) {
      let timer = null, held = false, down = null;
      const cancel = () => { clearTimeout(timer); timer = null; };
      box.addEventListener("pointerdown", (e) => {
        const ic = e.target.closest && e.target.closest("[data-e]");
        down = { x: e.clientX, y: e.clientY, hit: ic ? { kind: "item", entity: ic.dataset.e, es: ic.dataset.es ? ic.dataset.es.split(",") : null, name: ic.dataset.n } : this._r3 && this._r3.pick(e) }; held = false;
        const h = down.hit;
        timer = setTimeout(() => { held = true; timer = null; const ent = h && (h.entity || (h.kind === "blind" && this._blindEntity(h.opening))); if (ent) this._more(ent); }, 500);
      });
      box.addEventListener("pointermove", (e) => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) cancel(); });
      box.addEventListener("pointerleave", cancel); box.addEventListener("pointercancel", cancel);
      box.addEventListener("contextmenu", (e) => e.preventDefault());
      box.addEventListener("pointerup", (e) => {
        const wasTimer = !!timer; cancel();
        if (held || !wasTimer || !down) return;
        const h = down.hit; down = null;
        const msg = this.shadowRoot.getElementById("msg");
        if (!h) return;
        e.stopPropagation();
        if (h.kind === "blind") return this._blinds(h.opening);
        if (h.kind === "opening") {
          const op = (this._room().openings || [])[h.opening];
          if (op && (op.blinds || []).some((b) => b.entity)) return this._blinds(h.opening);
          if (h.entity) this._more(h.entity);
          return;
        }
        if (h.kind === "item" && h.entity) this._toggle(h.entity, h.es, h.name, msg);
      });
    }
    _blindEntity(ix) { const op = (this._room().openings || [])[ix]; const b = op && (op.blinds || []).find((x) => x.entity); return b && b.entity; }
    _toggle(ent, esList, nm0, msg) {
      const st = this._st(ent);
      if (!st || st.state === "unavailable") { if (msg) msg.textContent = (nm0 || ent) + " is unavailable"; return; }
      if (esList && esList.length > 1) {
        const all = esList, anyOn = all.some((e) => { const q = this._st(e); return q && q.state === "on"; });
        this._hass.callService("homeassistant", anyOn ? "turn_off" : "turn_on", { entity_id: all });
        if (msg) msg.textContent = (nm0 || ent) + (anyOn ? " off" : " on");
        return;
      }
      const dom = ent.split(".")[0], nm = nm0 || st.attributes.friendly_name || ent;
      if (dom === "cover") {
        const moving = st.state === "opening" || st.state === "closing";
        const isClosed = st.state === "closed" || st.attributes.current_position === 0;
        this._hass.callService("cover", moving ? "stop_cover" : isClosed ? "open_cover" : "close_cover", { entity_id: ent });
        if (msg) msg.textContent = nm + (moving ? " stopped" : isClosed ? " opening" : " closing");
        return;
      }
      this._hass.callService(dom === "light" || dom === "switch" ? dom : "homeassistant", "toggle", { entity_id: ent });
      if (msg) msg.textContent = nm + (st.state === "on" ? " off" : " on");
    }
    _bind() {
      const msg = this.shadowRoot.getElementById("msg");
      this.shadowRoot.querySelectorAll("[data-b]").forEach((el) => {
        el.style.cursor = "pointer";
        el.addEventListener("click", (e) => { e.stopPropagation(); this._blinds(Number(el.dataset.b)); });
      });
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
          if (el.dataset.es) {
            const all = el.dataset.es.split(","), anyOn = all.some((e) => { const q = this._st(e); return q && q.state === "on"; });
            this._hass.callService("homeassistant", anyOn ? "turn_off" : "turn_on", { entity_id: all });
            if (msg) msg.textContent = (el.dataset.n || ent) + (anyOn ? " off" : " on");
            return;
          }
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
    // Tapping a door or window with blinds opens the roller-blind card for it in a pop-up.
    _blinds(ix) {
      const room = this._room(), op = room && (room.openings || [])[ix];
      if (!op || !this._hass) return;
      const list = (op.blinds || []).filter((bl) => bl.entity);
      if (!list.length) return;
      const msg = this.shadowRoot.getElementById("msg");
      if (!customElements.get("roller-blind-card")) {
        if (msg) msg.textContent = "The roller blind card isn't installed, so I can't open the blind controls.";
        this._more(list[0].entity);
        return;
      }
      // Group blinds that cover the same stretch into one panel (sheer behind, blockout in front).
      const key = (bl) => (Math.round((Number(bl.from) || 0) * 1000) / 1000) + "-" + (Math.round((bl.to == null ? 1 : Number(bl.to)) * 1000) / 1000);
      const groups = new Map();
      list.slice().sort((x, y) => (Number(x.layer) || 1) - (Number(y.layer) || 1)).forEach((bl) => {
        const k = key(bl);
        if (!groups.has(k)) groups.set(k, { from: Number(bl.from) || 0, to: bl.to == null ? 1 : Number(bl.to), sheer: null, blockout: null });
        const g = groups.get(k);
        if (bl.type === "sheer") { if (!g.sheer) g.sheer = bl.entity; } else if (!g.blockout) g.blockout = bl.entity;
      });
      let panels = [...groups.values()].sort((x, y) => x.from - y.from);
      // Seen from inside the room, the west and south ends are on the right.
      if (op.side === "w" || op.side === "s") panels = panels.reverse();
      const cfgPanels = panels.map((g) => {
        const o = { width: Math.max(1, Math.round((g.to - g.from) * 100)) };
        if (g.sheer) o.sheer = g.sheer;
        if (g.blockout) o.blockout = g.blockout;
        return o;
      });
      const st = this._hass.states;
      const find = (re) => Object.keys(st).find((e) => re.test(e));
      const cfg = { type: "custom:roller-blind-card", panels: cfgPanels, facing: { n: 0, e: 90, s: 180, w: 270 }[op.side] || 0, fov: 140 };
      const wx = find(/^weather\.(?!.*hourly)/); if (wx) cfg.weather_entity = wx;
      const mAz = find(/^sensor\..*moon_azimuth$/), mAl = find(/^sensor\..*moon_altitude$/), mAg = find(/^sensor\..*moon_age$/);
      if (mAz && mAl) { cfg.moon_azimuth_entity = mAz; cfg.moon_altitude_entity = mAl; }
      if (mAg) cfg.moon_age_entity = mAg;
      if (st["input_boolean.night_time"]) cfg.night_entity = "input_boolean.night_time";
      this._closeBlinds();
      const wrap = document.createElement("div");
      wrap.style.cssText = "position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55);padding:12px;box-sizing:border-box";
      const box = document.createElement("div");
      box.style.cssText = "width:min(560px,100%);max-height:100%;overflow:auto;border-radius:16px;background:var(--card-background-color,#fff);box-shadow:0 10px 40px rgba(0,0,0,.5)";
      const bar = document.createElement("div");
      bar.style.cssText = "display:flex;align-items:center;justify-content:space-between;padding:10px 12px 0 18px;color:var(--primary-text-color,#222);font:500 16px sans-serif";
      bar.innerHTML = `<span></span><button style="all:unset;cursor:pointer;font-size:22px;line-height:1;padding:6px 10px;color:var(--secondary-text-color,#666)" aria-label="Close">✕</button>`;
      bar.firstChild.textContent = "Blinds";
      const card = document.createElement("roller-blind-card");
      try { card.setConfig(cfg); } catch (err) { if (msg) msg.textContent = "Couldn't open the blind controls: " + err.message; return; }
      card.hass = this._hass;
      box.append(bar, card); wrap.append(box); document.body.append(wrap);
      const onKey = (e) => { if (e.key === "Escape") this._closeBlinds(); };
      wrap.addEventListener("click", (e) => { if (e.target === wrap) this._closeBlinds(); });
      bar.querySelector("button").addEventListener("click", () => this._closeBlinds());
      document.addEventListener("keydown", onKey);
      this._pop = { wrap, card, onKey };
    }
    _closeBlinds() {
      if (!this._pop) return;
      document.removeEventListener("keydown", this._pop.onKey);
      this._pop.wrap.remove();
      this._pop = null;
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
        { name: "hide_title", selector: { boolean: {} } },
      ];
      if (!this._form) {
        this._form = document.createElement("ha-form");
        this._form.computeLabel = (s) => ({ room: "Room", title: "Title (optional)", hide_title: "Hide the title row" }[s.name] || s.name);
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
