// Rooms sidebar panel: list of rooms, the room editor and "Add to dashboard".
(function () {
  if (customElements.get("ha-rooms-panel")) return;

  const SIDES = { n: "North", e: "East", s: "South", w: "West" };
  const SNAP = 0.05;
  const snap = (v) => Math.round(v / SNAP) * SNAP;
  const r2 = (v) => Math.round(v * 100) / 100;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const slug = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60) || "room";

  // Item catalogue: what can be added, and which fields its properties show.
  const XY = [["x.0", "West edge"], ["x.1", "East edge"], ["y.0", "North edge"], ["y.1", "South edge"]];
  const AT = [["at.0", "From west wall"], ["at.1", "From north wall"]];
  const WALL = [["side", "Wall", "side"], ["from", "Starts at"], ["to", "Ends at"], ["z.0", "Bottom height"], ["z.1", "Top height"]];
  const WALL_LIGHT = [...WALL, ["dir", "Light shines", "dir"]];
  const CATALOGUE = {
    floor_lamp: { label: "Floor lamp", icon: "mdi:floor-lamp", light: true, fields: [...AT, ["h", "Height"]], make: (W, D) => ({ at: [r2(W / 2), r2(D / 2)], h: 1.55 }) },
    table_lamp: { label: "Table lamp", icon: "mdi:lamp", light: true, fields: [...AT, ["at.2", "Sits at height"]], make: (W, D) => ({ at: [r2(W / 2), r2(D / 2), 0.75] }) },
    ceiling: { label: "Ceiling light", icon: "mdi:ceiling-light", light: true, fields: [...AT, ["icon", "Icon on the light (more visible)", "icon"], ["aim", "Light shines", "aim"]], make: (W, D) => ({ at: [r2(W / 2), r2(D / 2)] }) },
    downlights: { label: "Downlights", icon: "mdi:light-recessed", light: true, points: true, fields: [["size", "Size (1 = normal)", "plain"], ["h", "Height of the fitting, m (blank = ceiling)", "plain"], ["icon", "Icon on the light (more visible)", "icon"], ["aim", "Light shines", "aim"]], make: (W, D) => ({ points: [[r2(W / 2), r2(D / 2)]] }) },
    pendant: { label: "Pendant", icon: "mdi:ceiling-light-multiple", light: true, points: true, fields: [["drop", "Hangs down to"], ["aim", "Light shines", "aim"]], make: (W, D) => ({ points: [[r2(W / 2), r2(D / 2)]], drop: 1.6 }) },
    nanoleaf: { label: "Nanoleaf Canvas tiles", icon: "mdi:view-grid-plus-outline", light: true, wall: true, fields: WALL_LIGHT, make: (W) => ({ side: "n", from: r2(W / 2 - 0.225), to: r2(W / 2 + 0.225), z: [1.2, 1.65], top: 1.65, size: 0.15, flip: false, tiles: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]].slice(0, 3) }) },
    panel: { label: "Wall panel", icon: "mdi:artboard", light: true, wall: true, fields: WALL_LIGHT, make: (W) => ({ side: "n", from: r2(W / 2 - 0.4), to: r2(W / 2 + 0.4), z: [1.1, 1.8] }) },
    glow: { label: "Wall backlight", icon: "mdi:wall-sconce-flat", light: true, wall: true, fields: WALL_LIGHT, make: (W) => ({ side: "n", from: r2(W / 2 - 0.2), to: r2(W / 2 + 0.2), z: [0.8, 1.8] }) },
    strip: { label: "LED strip", icon: "mdi:led-strip-variant", light: true, fields: [["from.0", "Start: from west"], ["from.1", "Start: from north"], ["from.2", "Start: height"], ["to.0", "End: from west"], ["to.1", "End: from north"], ["to.2", "End: height"], ["mount", "Mounting", "mount"], ["aim", "Light shines", "aim"]], make: (W) => ({ from: [0.2, 0.05, 2.4], to: [r2(W - 0.2), 0.05, 2.4] }) },
    spot: { label: "Spotlight", icon: "mdi:spotlight-beam", light: true, fields: [...AT, ["at.2", "Height"], ["aim", "Light shines", "aim"]], make: (W, D) => ({ at: [r2(W / 2), r2(D / 2), 2.2] }) },
    projector: { label: "Star projector", icon: "mdi:star-four-points", light: true, fields: AT, make: (W, D) => ({ at: [r2(W / 2), r2(D / 2)] }) },
    tetris: { label: "Tetris light", icon: "mdi:toy-brick", light: true, fields: [...AT, ["at.2", "Sits at height"], ["facing", "Faces", "side"], ["yaw", "Turn (degrees)"]], make: (W, D) => ({ at: [r2(W / 2), r2(D / 2), 0.5], facing: "s" }) },
    tree: { label: "Lego bonsai light", icon: "mdi:flower-tulip", light: true, fields: [...AT, ["at.2", "Sits at height"], ["facing", "Faces", "side"], ["yaw", "Turn (degrees)"]], make: (W, D) => ({ at: [r2(W / 2), r2(D / 2), 0.5], facing: "s" }) },
    couch: { label: "Couch", icon: "mdi:sofa", xy: true, fields: [...XY, ["back", "Back against", "side"], ["color", "Colour", "color"]], make: (W, D) => ({ x: [r2(W / 2 - 1.1), r2(W / 2 + 1.1)], y: [r2(D / 2 - 0.45), r2(D / 2 + 0.45)], back: "n", color: "#888780" }) },
    table: { label: "Table", icon: "mdi:table-furniture", xy: true, fields: [...XY, ["h", "Height"], ["color", "Colour", "color"]], make: (W, D) => ({ x: [r2(W / 2 - 0.9), r2(W / 2 + 0.9)], y: [r2(D / 2 - 0.5), r2(D / 2 + 0.5)], h: 0.75, color: "#BA7517" }) },
    lcouch: { label: "L-shaped couch", icon: "mdi:sofa-outline", xy: true, fields: [...XY, ["arm", "Seat depth"], ["corner", "Backs meet in the", "corner"], ["color", "Colour", "color"]], make: (W, D) => ({ x: [r2(W / 2 - 1.3), r2(W / 2 + 1.3)], y: [r2(D / 2 - 1.1), r2(D / 2 + 1.1)], arm: 0.9, corner: "nw", color: "#888780" }) },
    ldesk: { label: "L-shaped desk", icon: "mdi:desk", xy: true, fields: [...XY, ["arm", "Desk depth"], ["corner", "Desk turns in the", "corner"], ["h", "Height"], ["color", "Colour", "color"]], make: (W, D) => ({ x: [r2(W / 2 - 1.2), r2(W / 2 + 1.2)], y: [r2(D / 2 - 1), r2(D / 2 + 1)], arm: 0.7, corner: "nw", h: 0.75, color: "#BA7517" }) },
    monitor: { label: "Monitor", icon: "mdi:monitor", fields: [...AT, ["at.2", "Sits at height"], ["size", "Screen size", "inches"], ["aspect", "Shape", "aspect"], ["orient", "Orientation", "orient"], ["yaw", "Turned (degrees, 45 = quarter-turn step)", "plain"], ["tilt", "Tilt back (+) or forward (-) (degrees)", "plain"], ["color", "Colour", "color"]], make: (W, D) => ({ at: [r2(W / 2), r2(D / 2)], size: 27, aspect: "16:9", yaw: 0, tilt: 0, color: "#23272e" }) },
    bed: { label: "Bed", icon: "mdi:bed", xy: true, fields: [...XY, ["head", "Head against", "side"], ["color", "Colour", "color"]], make: (W, D) => ({ x: [r2(W / 2 - 0.8), r2(W / 2 + 0.8)], y: [0.05, 2.1], head: "n", color: "#888780" }) },
    box: { label: "Cupboard or bench", icon: "mdi:cupboard", xy: true, fields: [...XY, ["z.0", "Bottom height"], ["z.1", "Top height"], ["color", "Colour", "color"]], make: (W) => ({ x: [r2(W / 2 - 0.6), r2(W / 2 + 0.6)], y: [0, 0.6], z: [0, 0.9], color: "#D3D1C7" }) },
    car: { label: "Car", icon: "mdi:car", xy: true, fields: [...XY, ["front", "Nose points to", "side"], ["color", "Colour", "color"]], make: (W, D) => ({ x: [r2(W / 2 - 0.95), r2(W / 2 + 0.95)], y: [r2(D / 2 - 2.3), r2(D / 2 + 2.3)], front: "s", color: "#378ADD" }) },
    fridge: { label: "Bar fridge", icon: "mdi:fridge-outline", xy: true, fields: [...XY, ["h", "Height (things can sit on top)"], ["front", "Door faces", "side"], ["color", "Colour", "color"]], make: (W, D) => ({ x: [r2(W / 2 - 0.25), r2(W / 2 + 0.25)], y: [r2(D / 2 - 0.27), r2(D / 2 + 0.28)], h: 0.85, front: "s", color: "#E8E6DE" }) },
    display: { label: "Glass display cabinet", icon: "mdi:cupboard-outline", xy: true, fields: [...XY, ["h", "Height"], ["shelves", "Glass shelves"], ["color", "Frame colour", "color"]], make: (W, D) => ({ x: [r2(W / 2 - 0.22), r2(W / 2 + 0.22)], y: [r2(D / 2 - 0.19), r2(D / 2 + 0.19)], h: 1.63, shelves: 4, color: "#1d1b19" }) },
    rug: { label: "Rug", icon: "mdi:rug", xy: true, fields: [...XY, ["color", "Colour", "color"]], make: (W, D) => ({ x: [r2(W / 2 - 1), r2(W / 2 + 1)], y: [r2(D / 2 - 0.7), r2(D / 2 + 0.7)], color: "#AFA9EC" }) },
    fountain: { label: "Plant water feature", icon: "mdi:fountain", device: true, fields: [...AT, ["at.2", "Sits at height"]], make: (W, D) => ({ at: [r2(W / 2), r2(D / 2)], name: "Plant water feature" }) },
    vanity: { label: "Vanity with basins", icon: "mdi:sink", xy: true, fields: [...XY, ["back", "Back against", "side"], ["basins", "Basins"], ["h", "Height"], ["color", "Cabinet colour", "color"]], make: (W, D) => ({ x: [r2(W / 2 - 0.3), r2(W / 2 + 0.3)], y: [r2(D / 2 - 0.9), r2(D / 2 + 0.9)], back: "w", basins: 2, h: 0.85, color: "#F1EFE8" }) },
    toilet: { label: "Toilet", icon: "mdi:toilet", fields: [...AT, ["yaw", "Turn (degrees)"]], make: (W, D) => ({ at: [r2(W / 2), r2(D / 2)], facing: "s" }) },
    chair: { label: "Dining chair", icon: "mdi:chair-rolling", fields: [...AT, ["yaw", "Turn (degrees)"], ["color", "Leather colour", "color"]], make: (W, D) => ({ at: [r2(W / 2), r2(D / 2)], facing: "s", color: "#17191c" }) },
    bass: { label: "Double bass", icon: "mdi:violin", fields: [...AT, ["h", "Height"], ["lean", "Lean (degrees)"], ["color", "Varnish colour", "color"]], make: (W, D) => ({ at: [r2(W / 2), r2(D / 2)], h: 1.8, facing: "e", lean: 8, color: "#8a4a1c" }) },
    plant: { label: "Plant", icon: "mdi:sprout", fields: [...AT, ["at.2", "Sits at height"]], make: (W, D) => ({ at: [r2(W / 2), r2(D / 2)] }) },
    model: { label: "Furniture piece", icon: "mdi:sofa-single", xy: true, fields: [...XY, ["z0", "Off the floor"], ["h", "Height"], ["facing", "Front faces", "side"]], make: (W, D) => ({ x: [r2(W / 2 - 0.5), r2(W / 2 + 0.5)], y: [r2(D / 2 - 0.5), r2(D / 2 + 0.5)], h: 0.8, z0: 0, facing: "s" }) },
    tv: { label: "TV", icon: "mdi:television", wall: true, fields: WALL, make: (W) => ({ side: "n", from: r2(W / 2 - 0.75), to: r2(W / 2 + 0.75), z: [0.9, 1.75] }) },
  };
  const LIGHT_KEYS = ["floor_lamp", "table_lamp", "ceiling", "downlights", "pendant", "panel", "nanoleaf", "glow", "strip", "spot", "projector", "tetris", "tree"];
  const FURN_KEYS = ["couch", "lcouch", "table", "ldesk", "monitor", "bed", "fridge", "display", "bass", "chair", "vanity", "toilet", "car", "box", "rug", "plant", "tv"];
  const SWITCH_KEYS = ["fountain", "projector"];
  const LIGHT_SHOW = LIGHT_KEYS.filter((k) => k !== "projector");
  const MON_SIZES = [15, 17, 19, 21.5, 22, 24, 27, 28, 32, 34, 38, 40, 43, 49, 50, 55, 65, 75];
  const monSnap = (v) => MON_SIZES.reduce((b, n) => (Math.abs(n - v) < Math.abs(b - v) ? n : b), MON_SIZES[0]);
  // Metres of screen width per inch of diagonal, for the monitor's shape and orientation.
  const monWPerInch = (it) => { const [aw, ah] = ({ "16:9": [16, 9], "21:9": [21, 9], "32:9": [32, 9], "16:10": [16, 10], "4:3": [4, 3] }[it.aspect] || [16, 9]); return ((it.orient === "portrait" ? ah : aw) / Math.hypot(aw, ah)) * 0.0254; };
  const SITS = ["monitor", "table_lamp", "tetris", "tree", "plant", "fountain"];

  const isLightIt = (it) => LIGHT_KEYS.includes(it.type) && it.type !== "downlights" && it.type !== "ceiling";
  const getPath = (o, p) => p.split(".").reduce((a, k) => (a == null ? a : a[k]), o);
  const setPath = (o, p, v) => {
    const ks = p.split(".");
    let a = o;
    ks.slice(0, -1).forEach((k, i) => { if (a[k] == null) a[k] = /^\d+$/.test(ks[i + 1]) ? [] : {}; a = a[k]; });
    a[ks[ks.length - 1]] = v;
  };

  class HaRoomsPanel extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._mode = "list";
      this._sel = null;
      this._selPt = null;
      this._dialog = null;
      this._onUpdate = () => { if (this._mode === "list") this._render(); else this._renderPreviewOnly(); };
      this.shadowRoot.addEventListener("click", (e) => this._click(e));
      this.shadowRoot.addEventListener("change", (e) => this._change(e));
      this.shadowRoot.addEventListener("input", (e) => { const t = e.target; if (t && t.dataset && t.dataset.pq != null) { this._pickQ = t.value; this._renderPickGrid(); } });
      this.shadowRoot.addEventListener("pointerdown", (e) => this._down(e));
      this.shadowRoot.addEventListener("pointermove", (e) => this._tip(e));
      this.shadowRoot.addEventListener("pointerleave", () => this._tipHide());
      this._move = (e) => this._dragMove(e);
      this._up = (e) => this._dragEnd(e);
    }
    connectedCallback() { window.addEventListener("room-cutaway-updated", this._onUpdate); }
    disconnectedCallback() { window.removeEventListener("room-cutaway-updated", this._onUpdate); }
    set panel(p) { this._panel = p; }
    set narrow(n) { this._narrow = n; const m = this.shadowRoot.querySelector("ha-menu-button"); if (m) m.narrow = n; }
    set route(r) { this._route = r; }
    set hass(h) {
      const first = !this._hass;
      this._hass = h;
      const m = this.shadowRoot.querySelector("ha-menu-button");
      if (m) m.hass = h;
      if (first) this._init();
      else if (this._ready) this._statesChanged();
    }

    async _init() {
      try {
        const url = this._panel && this._panel.config && this._panel.config.card_url;
        if (url && !(window.haRooms && window.haRooms.renderRoom)) await import(url);
      } catch (err) { console.error("Rooms: could not load the card", err); }
      this.HR = window.haRooms;
      this.HR.ensure(this._hass);
      if (this.HR.use3d()) this.HR.load3d().then(() => { if (this._mode === "edit") this._renderPreviewOnly(); });
      this._ready = true;
      this._render();
      this._findLegacy();
    }

    async _findLegacy() {
      try {
        if (!(window.roomCutaway && window.roomCutaway.rooms)) {
          const res = await this._hass.callWS({ type: "lovelace/resources" });
          for (const r of res) {
            if (typeof r.url === "string" && r.url.startsWith("data:") && decodeURIComponent(r.url).includes("window.roomCutaway = window.roomCutaway")) {
              await import(r.url);
            }
          }
        }
      } catch (err) { /* no legacy rooms */ }
      if (this._mode === "list") this._render();
    }
    _legacyRooms() {
      const L = (window.roomCutaway && window.roomCutaway.rooms) || {};
      const have = this.HR && this.HR.loaded ? this.HR.rooms : {};
      return Object.keys(L).filter((k) => !have[k]).map((k) => [k, L[k]]);
    }

    _statesChanged() {
      const sig = Object.values(this._hass.states).filter((s) => /^(light|switch)\./.test(s.entity_id) || s.entity_id === "sun.sun").map((s) => s.state + (s.attributes.brightness || "") + (s.attributes.rgb_color || "") + (s.attributes.hs_color || "") + (s.attributes.xy_color || "") + (s.attributes.effect || "") + (s.attributes.color_temp_kelvin || "")).join("|");
      if (sig === this._sig) return;
      this._sig = sig;
      if (this._mode === "list") this._renderTiles(); else this._renderPreviewOnly();
    }

    _st(e) { return this._hass && e ? this._hass.states[e] : null; }
    // In the editor's 3D preview the light being edited is shown switched on, so you can see where it shines as you drag it about.
    _stPrev(e) {
      const real = this._st(e), it = this._edit && this._sel != null ? this._edit.room.items[this._sel] : null;
      if (!it || !e || !this.HR.LIGHT_TYPES.includes(it.type)) return real;
      const es = [it.entity].concat(Array.isArray(it.entities) ? it.entities : []).filter(Boolean);
      if (!es.includes(e) || (real && real.state === "on")) return real;
      return { entity_id: e, state: "on", attributes: Object.assign({ brightness: 255 }, real ? real.attributes : {}, { brightness: 255 }) };
    }

    // ---------- Rendering ----------
    _css() {
      return `<style>
        :host{display:block;height:100%;background:var(--primary-background-color);color:var(--primary-text-color);font-family:var(--ha-font-family-body, var(--paper-font-body1_-_font-family, Roboto, sans-serif))}
        .bar{display:flex;align-items:center;gap:8px;height:56px;padding:0 12px;background:var(--app-header-background-color,var(--primary-color));color:var(--app-header-text-color,#fff);position:sticky;top:0;z-index:2}
        .bar .ttl{flex:1;font-size:20px;font-weight:400;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .bar button{color:inherit;background:transparent;border-color:rgba(255,255,255,.6)}
        .bar button.pri{background:rgba(255,255,255,.95);color:var(--primary-color);border-color:transparent}
        .wrap{padding:16px;max-width:1300px;margin:0 auto;box-sizing:border-box}
        button{font:inherit;font-size:14px;border:1px solid var(--divider-color);background:var(--card-background-color);color:var(--primary-text-color);border-radius:8px;padding:6px 12px;cursor:pointer}
        button.pri{background:var(--primary-color);border-color:var(--primary-color);color:var(--text-primary-color,#fff)}
        button.danger{color:var(--error-color)}
        button.icon{border:none;background:none;padding:6px;font-size:20px;line-height:1}
        .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px}
        .tile{background:var(--card-background-color);border-radius:var(--ha-card-border-radius,12px);border:1px solid var(--divider-color);overflow:hidden;display:flex;flex-direction:column}
        .tile svg{display:block;width:100%;height:auto}
        .tile .meta{padding:8px 12px 0;display:flex;justify-content:space-between;align-items:baseline;gap:8px}
        .tile .name{font-size:16px;font-weight:500}
        .tile .sub{font-size:12px;color:var(--secondary-text-color)}
        .tile .acts{display:flex;gap:8px;padding:10px 12px 12px;flex-wrap:wrap}
        .new{display:flex;align-items:center;justify-content:center;min-height:200px;border-style:dashed;font-size:16px;color:var(--secondary-text-color);cursor:pointer;background:none}
        .banner{background:var(--card-background-color);border:1px solid var(--primary-color);border-radius:12px;padding:12px 16px;margin-bottom:16px;display:flex;gap:12px;align-items:center;flex-wrap:wrap}
        .banner span{flex:1;min-width:200px}
        .ed{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:16px;align-items:start}
        .ed.narrow{grid-template-columns:minmax(0,1fr)}
        .card{background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:12px;padding:12px;margin-bottom:16px}
        .card h3{margin:0 0 10px;font-size:15px;font-weight:500}
        .addbtn{width:100%;font-size:15px;padding:10px 14px}
        .pal{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
        .drawer{position:fixed;top:0;right:0;bottom:0;width:min(400px,100%);z-index:60;background:var(--card-background-color,#fff);color:var(--primary-text-color);box-shadow:-6px 0 24px rgba(0,0,0,.35);display:flex;flex-direction:column}
        .dhead{display:flex;align-items:center;justify-content:space-between;padding:12px 12px 4px}.dhead h2{margin:0;font-size:18px;font-weight:500}
        .drawer .tabs{display:flex;gap:6px;padding:6px 12px}.drawer .tabs button{flex:1}
        .drawer *{box-sizing:border-box}.drawer .psearch{display:block;width:calc(100% - 24px);margin:4px 12px;padding:8px 10px;font-size:14px;border-radius:8px;border:1px solid var(--divider-color,#888);background:var(--secondary-background-color);color:inherit}
        .drawer .chips{display:flex;flex-wrap:wrap;gap:5px;padding:4px 12px}.drawer .chips button{font-size:12px;padding:3px 9px;border-radius:14px}
        .dbody{flex:1;overflow:auto;padding:6px 12px}
        .dgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px}
        .tile{display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px;font-size:12px;border-radius:10px;text-align:center;line-height:1.2;background:var(--secondary-background-color)}
        .tile img{width:84px;height:84px;object-fit:contain;pointer-events:none}
        #tip{position:fixed;z-index:99999;pointer-events:none;display:none;background:#1c1c1e;color:#fff;border:1px solid #555;border-radius:6px;padding:4px 9px;font-size:12px;line-height:1.35;box-shadow:0 2px 8px #0008;max-width:260px}
        #tip small{display:block;opacity:.65;font-size:10.5px}
        #prev [data-ix]{cursor:grab;touch-action:none}
        #prev [data-ph]{cursor:nwse-resize;touch-action:none}
        .pal button{font-size:13px;padding:5px 10px;display:flex;align-items:center;gap:4px}
        .pal ha-icon{--mdc-icon-size:18px}
        .lbl{font-size:12px;color:var(--secondary-text-color);margin:8px 0 4px}
        .plan{display:block;width:100%;height:auto;touch-action:none;user-select:none;background:var(--secondary-background-color);border-radius:8px}
        .plan [data-i]{cursor:grab}
        .hint{font-size:12px;color:var(--secondary-text-color);margin-top:6px}
        .fields{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px 10px}
        .f{display:flex;flex-direction:column;gap:3px;font-size:12px;color:var(--secondary-text-color)}
        .f.wide{grid-column:1/-1}
        input,select{font:inherit;font-size:14px;color:var(--primary-text-color);background:var(--input-fill-color,var(--secondary-background-color));border:1px solid var(--divider-color);border-radius:6px;padding:6px 8px;min-width:0;box-sizing:border-box;width:100%}
        input[type=color]{padding:2px;height:34px}
        input[type=checkbox]{width:auto}
        .row{display:flex;gap:6px;align-items:center;margin-bottom:6px;flex-wrap:wrap}
        .row > *{flex:1;min-width:70px}
        .row > button{flex:0 0 auto;min-width:0}
        .row.sub{margin-left:14px}
        .blind{margin:0 0 8px 14px;border-left:3px solid var(--divider-color);padding-left:8px}
        .blind .row{margin-bottom:4px}
        .hint.sub{margin-left:14px}
        .row .lbl{flex:0 0 auto;min-width:0;font-size:12px;color:var(--secondary-text-color)}
        .row .inl{display:flex;flex-direction:column;font-size:12px;color:var(--secondary-text-color);gap:2px}
        .ent{font-size:12px;color:var(--secondary-text-color);margin-top:2px}
        .prev svg{display:block;width:100%;height:auto}
        .prev{position:relative}#prev{position:relative}#prev .v3{position:relative;width:100%}#prev .v3 canvas{touch-action:none;cursor:grab}
        .prev svg.ov3{position:absolute;left:0;top:0;width:auto;height:auto}
        .acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
        .empty{color:var(--secondary-text-color);font-size:14px}
        .ov{position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:10;padding:16px}
        .dlg{background:var(--card-background-color);border-radius:16px;padding:20px;width:min(440px,100%);max-height:90vh;overflow:auto;box-sizing:border-box}
        .dlg h2{margin:0 0 12px;font-size:18px;font-weight:500}
        .dlg .f{margin-bottom:10px}
        .err{color:var(--error-color);font-size:13px;margin:6px 0}
        .ok{color:var(--success-color,#2e7d32);font-size:13px;margin:6px 0}
        details summary{cursor:pointer;font-size:15px;font-weight:500;margin-bottom:8px}
      </style>`;
    }

    _render() {
      if (!this._ready) { this.shadowRoot.innerHTML = this._css() + `<div class="bar"><ha-menu-button></ha-menu-button><div class="ttl">Rooms</div></div><div class="wrap empty">Loading…</div>`; this._menu(); return; }
      if (this._mode === "edit") return this._renderEditor();
      const HR = this.HR;
      const legacy = this._legacyRooms();
      const notLoaded = !HR.loaded;
      this.shadowRoot.innerHTML = this._css() + `
        <div class="bar"><ha-menu-button></ha-menu-button><div class="ttl">Rooms</div><button data-a="settings" title="Weather, north, 3D quality">⚙ Settings</button><button data-a="new">+ New room</button></div>
        <div class="wrap">
          ${HR.loaded && !(HR.settings && HR.settings.weather) ? `<div class="banner"><span>Pick your weather and which way north points first (Settings), so every room gets the same sky and sun.</span><button data-a="settings">Open settings</button></div>` : ""}
          ${notLoaded ? `<div class="banner"><span>${HR.failed ? "The Rooms integration isn't answering. Check it's set up under Settings → Devices and services." : "Loading your rooms…"}</span></div>` : ""}
          ${legacy.length && HR.loaded ? `<div class="banner"><span>Found ${legacy.length} room${legacy.length > 1 ? "s" : ""} from the earlier room card (${legacy.map(([, r]) => HR.esc(r.name)).join(", ")}).</span><button class="pri" data-a="import">Import</button></div>` : ""}
          <div class="grid" id="tiles"></div>
        </div>${this._dialogHtml()}`;
      this._menu();
      this._renderTiles();
    }
    _menu() { const m = this.shadowRoot.querySelector("ha-menu-button"); if (m) { m.hass = this._hass; m.narrow = this._narrow; } }

    _renderTiles() {
      const box = this.shadowRoot.getElementById("tiles");
      if (!box) return;
      const HR = this.HR, rooms = HR.getRooms();
      const order = HR.loaded ? HR.getOrder() : [];
      box.innerHTML = order.map((id) => {
        const room = rooms[id];
        let r;
        try { r = HR.renderRoom(room, { st: (e) => this._st(e) }); } catch (err) { r = { svg: "", VW: 300, VH: 40, lights: [], onCount: 0 }; }
        return `<div class="tile"><svg viewBox="0 0 ${r.VW} ${r.VH}">${r.svg}</svg>
          <div class="meta"><span class="name">${HR.esc(room.name)}</span><span class="sub">${r.lights.length} light${r.lights.length === 1 ? "" : "s"} · ${room.size[0]} × ${room.size[1]} m</span></div>
          <div class="acts"><button data-a="edit" data-id="${id}">Edit</button><button class="pri" data-a="add" data-id="${id}">Add to dashboard</button></div></div>`;
      }).join("") + `<button class="tile new" data-a="new">+ New room</button>`;
    }

    // ---------- Editor ----------
    _startEdit(id) {
      const HR = this.HR;
      if (id) {
        this._edit = { id, isNew: false, room: clone(HR.getRooms()[id]) };
      } else {
        this._edit = { id: null, isNew: true, room: { name: "New room", size: [4, 4], height: 2.7, view: "nw", sides: { n: [[0, 4, "wall"]], e: [[0, 4, "wall"]], s: [[0, 4, "wall"]], w: [[0, 4, "wall"]] }, openings: [], items: [], extra: [] } };
      }
      const rm = this._edit.room;
      rm.items = rm.items || []; rm.openings = rm.openings || []; rm.extra = rm.extra || []; rm.sides = rm.sides || {};
      ["n", "e", "s", "w"].forEach((s) => { if (!rm.sides[s] || !rm.sides[s].length) rm.sides[s] = [[0, this._len(s), "wall"]]; });
      this._dirty = false;
      this._sel = null; this._selPt = null;
      this._mode = "edit";
      this._render();
    }
    _len(side) { const rm = this._edit.room; return side === "n" || side === "s" ? Number(rm.size[0]) : Number(rm.size[1]); }

    // Re-drawing the editor must not fold the sections or throw the page back to the top: remember both and put them back.
    _captureUi() {
      const sr = this.shadowRoot, ui = { open: [...sr.querySelectorAll("details")].map((d) => d.open), outer: [], inner: {} };
      for (let n = this; n; n = n.parentNode || n.host) if (n.scrollTop) ui.outer.push([n, n.scrollTop, n.scrollLeft]);
      if (document.scrollingElement && document.scrollingElement.scrollTop) ui.outer.push([document.scrollingElement, document.scrollingElement.scrollTop, 0]);
      [".wrap", ".ed", "#props", "#plan"].forEach((q) => { const e = sr.querySelector(q); if (e && e.scrollTop) ui.inner[q] = e.scrollTop; });
      return ui;
    }
    _restoreUi(ui) {
      if (!ui) return;
      const sr = this.shadowRoot, ds = [...sr.querySelectorAll("details")];
      if (ui.open.length === ds.length) ds.forEach((d, i) => { d.open = ui.open[i]; });
      const put = () => {
        ui.outer.forEach(([n, t, l]) => { n.scrollTop = t; n.scrollLeft = l; });
        Object.entries(ui.inner).forEach(([q, t]) => { const e = sr.querySelector(q); if (e) e.scrollTop = t; });
      };
      put();
      requestAnimationFrame(put);
    }

    _renderEditor() {
      const ui = this.shadowRoot.querySelector(".ed") ? this._captureUi() : null;
      const HR = this.HR, rm = this._edit.room;
      const narrow = this._narrow || this.clientWidth < 820;
      this.shadowRoot.innerHTML = this._css() + `
        <div class="bar"><button class="icon" data-a="back" title="Back to rooms">←</button><div class="ttl">${HR.esc(rm.name || "Room")}</div>
          ${this._edit.isNew ? "" : `<button data-a="add" data-id="${this._edit.id}">Add to dashboard</button>`}<button class="pri" data-a="save">Save</button></div>
        <div class="wrap"><div class="ed ${narrow ? "narrow" : ""}">
          <div>
            <div class="card"><button class="pri addbtn" data-a="pick-open">＋ Add to the room</button></div>
            <div class="card"><h3>Floor plan (north at the top)</h3><div id="plan"></div>
              <div class="hint">Drag things to move them (in the Preview, wall lights also slide up and down their wall; hold Shift to move anything up or down). Drag the small square on furniture to resize it. Tap something to edit it.</div></div>
            <div class="card" id="props"></div>
          </div>
          <div>
            <div class="card prev"><h3>Preview</h3><div id="prev"></div></div>
            ${this._roomSettingsHtml()}
            ${this._edit.isNew ? "" : `<div class="card"><button class="danger" data-a="delroom">Delete this room</button></div>`}
          </div>
        </div></div>${this._dialogHtml()}${this._pickHtml()}`;
      this._datalist();
      this._renderPlan();
      this._renderPreviewOnly();
      this._renderProps();
      this._restoreUi(ui);
    }

    _datalist() {
      if (this.shadowRoot.getElementById("ents")) return;
      const dl = document.createElement("datalist");
      dl.id = "ents";
      dl.innerHTML = Object.values(this._hass.states).filter((s) => /^(light|switch)\./.test(s.entity_id))
        .sort((a, b) => a.entity_id.localeCompare(b.entity_id))
        .map((s) => `<option value="${s.entity_id}">${this.HR.esc(s.attributes.friendly_name || "")}</option>`).join("");
      this.shadowRoot.appendChild(dl);
      const dl2 = document.createElement("datalist");
      dl2.id = "sensors";
      dl2.innerHTML = Object.values(this._hass.states).filter((s) => /^(binary_sensor|cover)\./.test(s.entity_id) && (s.entity_id.startsWith("cover.") || ["door", "window", "opening", "garage_door"].includes(s.attributes.device_class) || /door|window|contact/.test(s.entity_id)))
        .sort((a, b) => a.entity_id.localeCompare(b.entity_id))
        .map((s) => `<option value="${s.entity_id}">${this.HR.esc(s.attributes.friendly_name || "")}</option>`).join("");
      this.shadowRoot.appendChild(dl2);
      const dl3 = document.createElement("datalist");
      dl3.id = "covers";
      dl3.innerHTML = Object.keys(this._hass.states).filter((id) => id.startsWith("cover.")).sort()
        .map((id) => `<option value="${id}">${this.HR.esc((this._hass.states[id].attributes || {}).friendly_name || "")}</option>`).join("");
      this.shadowRoot.appendChild(dl3);
      const dl4 = document.createElement("datalist");
      dl4.id = "weathers";
      dl4.innerHTML = Object.keys(this._hass.states).filter((id) => id.startsWith("weather.")).sort()
        .map((id) => `<option value="${id}">${this.HR.esc((this._hass.states[id].attributes || {}).friendly_name || "")}</option>`).join("");
      this.shadowRoot.appendChild(dl4);
      const dl5 = document.createElement("datalist");
      dl5.id = "mplayers";
      dl5.innerHTML = Object.keys(this._hass.states).filter((id) => id.startsWith("media_player.")).sort()
        .map((id) => `<option value="${id}">${this.HR.esc((this._hass.states[id].attributes || {}).friendly_name || "")}</option>`).join("");
      this.shadowRoot.appendChild(dl5);
    }

    // A small label that follows the mouse over the plan and the preview, so you know which thing you are about to move.
    _tip(e) {
      if (!this._edit || e.pointerType === "touch") return this._tipHide();
      if (this._is3d() && this._v3box && this._v3box.contains(e.target)) {
        const now = Date.now();
        if (this._tipT && now - this._tipT < 60) return;
        this._tipT = now;
        const hit = this._r3.pick(e), it = hit && hit.kind === "item" ? this._edit.room.items[hit.ix] : null;
        if (!it) return this._tipHide();
        const cat = CATALOGUE[it.type] || { label: it.type };
        let tip = this.shadowRoot.getElementById("tip");
        if (!tip) { tip = document.createElement("div"); tip.id = "tip"; this.shadowRoot.appendChild(tip); }
        tip.innerHTML = `${cat.label}${it.name && it.name !== cat.label ? `: ${this.HR.esc(it.name)}` : ""}${it.entity ? `<small>${this.HR.esc(it.entity)}</small>` : ""}`; tip.style.display = "block";
        tip.style.left = Math.min(e.clientX + 14, window.innerWidth - 270) + "px"; tip.style.top = e.clientY + 16 + "px";
        return;
      }
      const t = e.target && e.target.closest ? e.target.closest("[data-ix],[data-i],[data-ph]") : null;
      const inPane = t && ((this.shadowRoot.getElementById("prev") || { contains: () => false }).contains(t) || (this.shadowRoot.getElementById("plansvg") || { contains: () => false }).contains(t));
      if (!inPane) return this._tipHide();
      let idx = t.dataset.ix != null ? t.dataset.ix : t.dataset.i != null ? t.dataset.i : this._sel, text = "";
      const it = this._edit.room.items[Number(idx)];
      if (t.dataset.ph) text = { se: "Drag to resize", len: "Drag to resize", msize: "Drag to change the screen size", scale: "Drag to resize", size: "Drag to resize", icon: "Drag to resize the icon" }[t.dataset.ph] || "";
      if (t.dataset.h) text = t.dataset.h === "iconscale" ? "Drag to resize the icon" : t.dataset.h === "iconmove" ? "Drag to move the icon" : "Drag to resize";
      if (!text && it) { const cat = CATALOGUE[it.type] || { label: it.type }; text = `${cat.label}${it.name && it.name !== cat.label ? `: ${this.HR.esc(it.name)}` : ""}${it.entity ? `<small>${this.HR.esc(it.entity)}</small>` : ""}`; }
      if (!text) return this._tipHide();
      let tip = this.shadowRoot.getElementById("tip");
      if (!tip) { tip = document.createElement("div"); tip.id = "tip"; this.shadowRoot.appendChild(tip); }
      tip.innerHTML = text; tip.style.display = "block";
      tip.style.left = Math.min(e.clientX + 14, window.innerWidth - 270) + "px"; tip.style.top = e.clientY + 16 + "px";
    }
    _tipHide() { const tip = this.shadowRoot.getElementById("tip"); if (tip) tip.style.display = "none"; }
    _prevPt(e) {
      if (this._is3d() && this._v3box) { const r = this._r3.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
      const svg = this.shadowRoot.querySelector("#prev svg");
      if (!svg) return null;
      const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
      const q = p.matrixTransform(svg.getScreenCTM().inverse());
      return [q.x, q.y];
    }
    // Resize handles drawn on top of the preview for the selected item.
    _prevHandles(el, r) {
      const svg = el.querySelector("svg"), rm = this._edit && this._edit.room, it = rm && this._sel != null ? rm.items[this._sel] : null;
      if (!svg || !it) return;
      const a = r.anchors && r.anchors[this._sel];
      let h = "";
      const dot = (kind, x, y, ax, ay, col) => `<g data-ph="${kind}" data-ax="${ax.toFixed(1)}" data-ay="${ay.toFixed(1)}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" fill="${col}" stroke="#fff" stroke-width="1.5"/></g>`;
      if (a) {
        if (it.x && it.y) h += dot("se", a[0], a[1], a[0], a[1], "#03a9f4");
        else if (it.type === "downlights") h += dot("size", a[0] + 36 * (Number(it.size) || 1), a[1], a[0], a[1], "#03a9f4");
        else if (it.type === "monitor") h += dot("msize", a[0] + 36, a[1], a[0], a[1], "#03a9f4");
        else if (it.from || it.side) h += dot("len", a[0] + 36, a[1], a[0], a[1], "#03a9f4");
        else h += dot("scale", a[0] + 36 * (Number(it.scale) > 0 ? Number(it.scale) : 1), a[1], a[0], a[1], "#03a9f4");
      }
      const ia = r.iconAnchors && r.iconAnchors[this._sel];
      if (ia) h += dot("icon", ia[0], ia[1] - 24 * ia[2], ia[0], ia[1], "#EF9F27");
      svg.insertAdjacentHTML("beforeend", h);
    }
    _prevHandleDown(e, ph) {
      const rm = this._edit.room, i = this._sel, it = rm.items[i];
      if (!it) return;
      const kind = ph.dataset.ph;
      e.preventDefault();
      if (kind === "se") {
        const z = this._refZ(it), p0 = this._toRoomPrev(e, z);
        if (!p0) return;
        this._drag = { i, h: "se", pi: null, start: p0, orig: clone(it), moved: false, prevZ: z };
        window.addEventListener("pointermove", this._move); window.addEventListener("pointerup", this._up); window.addEventListener("pointercancel", this._up);
        return;
      }
      if (kind === "updown") {
        const q = this._prevPt(e); if (!q) return;
        this._drag = { i, h: null, pi: null, start: [0, 0], orig: clone(it), moved: false, prevZ: this._refZ(it), vert: q[1] };
        window.addEventListener("pointermove", this._move); window.addEventListener("pointerup", this._up); window.addEventListener("pointercancel", this._up);
        return;
      }
      const ax = Number(ph.dataset.ax), ay = Number(ph.dataset.ay), q0 = this._prevPt(e);
      if (!q0) return;
      const d0 = Math.max(10, Math.hypot(q0[0] - ax, q0[1] - ay));
      if (kind === "len") {
        // Strips and wall lights: the preview handle moves the same two ends the plan handles move.
        const o = clone(it), W = Number(rm.size[0]), D = Number(rm.size[1]);
        const d0l = Math.max(10, Math.hypot(q0[0] - ax, q0[1] - ay));
        const mvl = (ev) => {
          const q = this._prevPt(ev); if (!q) return;
          const f = clamp(Math.hypot(q[0] - ax, q[1] - ay) / d0l, 0.1, 6);
          delete it.scale;
          if (Array.isArray(o.from)) {
            const cx = (o.from[0] + o.to[0]) / 2, cy = (o.from[1] + o.to[1]) / 2;
            const sc = (pt) => [r2(clamp(cx + (pt[0] - cx) * f, 0, W)), r2(clamp(cy + (pt[1] - cy) * f, 0, D))].concat(pt.length > 2 ? [pt[2]] : []);
            it.from = sc(o.from); it.to = sc(o.to);
          } else {
            const len = o.side === "n" || o.side === "s" ? W : D, m = (Number(o.from) + Number(o.to)) / 2;
            it.from = r2(clamp(m + (Number(o.from) - m) * f, 0, len)); it.to = r2(clamp(m + (Number(o.to) - m) * f, 0, len));
          }
          this._dirty = true; this._renderPlan(); this._renderPreviewOnly();
        };
        const upl = () => { window.removeEventListener("pointermove", mvl); window.removeEventListener("pointerup", upl); window.removeEventListener("pointercancel", upl); this._renderProps(); };
        window.addEventListener("pointermove", mvl); window.addEventListener("pointerup", upl); window.addEventListener("pointercancel", upl);
        return;
      }
      const s0 = kind === "msize" ? Number(it.size) || 27 : kind === "size" ? Number(it.size) || 1 : kind === "icon" ? (Number(it.iconSize) > 0 ? Number(it.iconSize) : 1) : (Number(it.scale) > 0 ? Number(it.scale) : 1);
      const mv = (ev) => {
        const q = this._prevPt(ev); if (!q) return;
        const f = Math.hypot(q[0] - ax, q[1] - ay) / d0;
        if (kind === "msize") it.size = monSnap(s0 * f);
        else if (kind === "size") it.size = Math.round(clamp(s0 * f, 0.4, 5) * 10) / 10;
        else if (kind === "icon") it.iconSize = Math.round(clamp(s0 * f, 0.3, 6) * 20) / 20;
        else it.scale = Math.round(clamp(s0 * f, 0.3, 6) * 20) / 20;
        this._dirty = true; this._renderPlan(); this._renderPreviewOnly();
      };
      const up = () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); this._renderProps(); };
      window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
    }
    _is3d() { return this.HR.use3d() && !!this.HR.three; }
    _renderPreviewOnly() {
      const el = this.shadowRoot.getElementById("prev");
      if (!el || !this._edit) return;
      if (this._is3d()) return this._renderPreview3d(el);
      this._drop3d();
      let r;
      try { r = this.HR.renderRoom(this._edit.room, { st: (e) => this._st(e), edit: true }); this._unP = r.unP; this._zpx = r.zpx; } catch (err) { el.innerHTML = `<div class="err">${this.HR.esc(err.message)}</div>`; return; }
      el.innerHTML = `<svg viewBox="0 0 ${r.VW} ${r.VH}">${r.svg}</svg><div class="hint">${r.onCount} of ${r.lights.length} lights on right now</div>`;
      this._prevHandles(el, r);
    }
    // Re-light the 3D preview (the selected light shows on) without touching its handles.
    _relightPrev() {
      if (!this._r3 || !this._edit) return;
      const S = this.HR.settings || {};
      try { this._r3.update({ room: this._edit.room, st: (e) => this._stPrev(e), states: this._hass.states, settings: { north: S.north, weather: S.weather || "", quality: S.quality }, edit: true }); } catch (err) { /* keep the old picture */ }
    }
    _drop3d() { if (this._r3) { try { this._r3.dispose(); } catch (e) { /* gone */ } this._r3 = null; } this._v3box = null; }
    _renderPreview3d(el) {
      const HR = this.HR, rm = this._edit.room, S = HR.settings || {};
      if (!this._v3box || !el.contains(this._v3box)) {
        this._drop3d();
        el.innerHTML = `<div class="v3"></div><svg class="ov3" xmlns="http://www.w3.org/2000/svg"></svg><div class="hint" id="h3"></div>`;
        this._v3box = el.querySelector(".v3");
        this._r3 = HR.three.create(this._v3box, {});
      }
      try {
        this._r3.update({ room: rm, st: (e) => this._stPrev(e), states: this._hass.states, settings: { north: S.north, weather: S.weather || "", quality: S.quality }, edit: true });
        this._r3.select && this._r3.select(this._sel);
      } catch (err) { el.innerHTML = `<div class="err">${HR.esc(err.message)}</div>`; this._drop3d(); return; }
      const lights = (rm.items || []).filter((i) => HR.LIGHT_TYPES.includes(i.type) && i.entity), on = lights.filter((i) => { const q = this._st(i.entity); return q && q.state === "on"; }).length;
      el.querySelector("#h3").textContent = `${on} of ${lights.length} lights on right now`;
      this._zpx3();
      this._handles3d();
      this._r3.onFit = () => { this._zpx3(); this._handles3d(); this.HR.iconMarks3d(this._r3, this._edit.room, (e) => this._st(e), this._v3box, true); };
      this.HR.iconMarks3d(this._r3, rm, (e) => this._st(e), this._v3box, true);
    }
    // Pixels per metre going straight up, near the middle of the room (for Shift-dragging things up and down).
    _zpx3() {
      const rm = this._edit.room, cx = Number(rm.size[0]) / 2, cy = Number(rm.size[1]) / 2, a = this._r3.project(cx, cy, 0), b = this._r3.project(cx, cy, 1);
      this._zpx = Math.abs(a[1] - b[1]) || 1;
    }
    // Resize handles for the selected item, drawn over the 3D view.
    _handles3d() {
      const ov = this.shadowRoot.querySelector("#prev .ov3"), rm = this._edit && this._edit.room, it = rm && this._sel != null ? rm.items[this._sel] : null;
      if (!ov) return;
      const box = this._v3box.getBoundingClientRect();
      ov.setAttribute("viewBox", `0 0 ${box.width.toFixed(0)} ${box.height.toFixed(0)}`);
      ov.style.cssText = `position:absolute;left:0;top:0;width:${box.width}px;height:${box.height}px;pointer-events:none`;
      if (!it || this._litMode) { ov.innerHTML = ""; return; }
      const z = this._refZ(it), P = (x, y, zz) => this._r3.project(x, y, zz);
      let a = null;
      if (it.x && it.y) a = P(Math.max(...it.x), Math.max(...it.y), 0);
      else { const c = this._planCentre(it); if (c) a = P(c[0], c[1], z); }
      if (!a) { ov.innerHTML = ""; return; }
      const dot = (kind, x, y, ax, ay, col) => `<g data-ph="${kind}" data-ax="${ax.toFixed(1)}" data-ay="${ay.toFixed(1)}" style="pointer-events:all;cursor:nwse-resize;touch-action:none"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="8" fill="${col}" stroke="#fff" stroke-width="1.5"/></g>`;
      let h = "";
      if (it.x && it.y) h = dot("se", a[0], a[1], a[0], a[1], "#03a9f4");
      else if (it.type === "downlights") h = dot("size", a[0] + 36 * (Number(it.size) || 1), a[1], a[0], a[1], "#03a9f4");
      else if (it.type === "monitor") h = dot("msize", a[0] + 36, a[1], a[0], a[1], "#03a9f4");
      else if (it.from || it.side) h = dot("len", a[0] + 36, a[1], a[0], a[1], "#03a9f4");
      else h = dot("scale", a[0] + 36 * (Number(it.scale) > 0 ? Number(it.scale) : 1), a[1], a[0], a[1], "#03a9f4");
      // A green handle above the selected item: drag it to move the item straight up and down (no Shift needed).
      if (it.type !== "rug" && (Array.isArray(it.from) || it.at || it.points || it.z || (it.x && it.y))) h += `<g data-ph="updown" data-ax="${a[0].toFixed(1)}" data-ay="${a[1].toFixed(1)}" style="pointer-events:all;cursor:ns-resize;touch-action:none"><circle cx="${a[0].toFixed(1)}" cy="${(a[1] - 36).toFixed(1)}" r="9" fill="#4caf50" stroke="#fff" stroke-width="1.5"/><path d="M${a[0].toFixed(1)} ${(a[1] - 42).toFixed(1)}l-4 5h8zM${a[0].toFixed(1)} ${(a[1] - 30).toFixed(1)}l-4 -5h8z" fill="#fff"/></g>`;
      if (it.icon && it.icon !== "none" && LIGHT_KEYS.includes(it.type)) { const ipos = this._iconPos(it), q = P(ipos[0], ipos[1], ipos[2]), is = Number(it.iconSize) > 0 ? Number(it.iconSize) : 1; h += dot("icon", q[0] + 15 * is + 10, q[1], q[0], q[1], "#EF9F27"); }
      ov.innerHTML = h;
    }
    // ---------- Settings (one set for every room) ----------
    _openSettings() {
      const HR = this.HR, S = Object.assign({ weather: "", north: 12.6, quality: "medium", mode: "3d" }, HR.settings || {});
      const wx = Object.keys(this._hass.states).filter((e) => e.startsWith("weather."));
      const sel = (id, opts, v) => `<select id="${id}">${opts.map(([k, l]) => `<option value="${k}" ${String(v) === k ? "selected" : ""}>${l}</option>`).join("")}</select>`;
      const m = document.createElement("div");
      m.id = "setdlg";
      m.style.cssText = "position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55);padding:12px;box-sizing:border-box";
      m.innerHTML = `<div style="width:min(520px,100%);max-height:100%;overflow:auto;border-radius:16px;background:var(--card-background-color,#fff);color:var(--primary-text-color);padding:18px;box-shadow:0 10px 40px rgba(0,0,0,.5);font:14px sans-serif">
        <h3 style="margin:0 0 12px">Settings for every room</h3>
        <label class="f" style="display:flex;flex-direction:column;gap:4px;margin-bottom:12px">Weather
          <select id="s-wx"><option value="">Pick one automatically</option>${wx.map((e) => `<option value="${e}" ${S.weather === e ? "selected" : ""}>${HR.esc((this._hass.states[e].attributes || {}).friendly_name || e)} (${e})</option>`).join("")}</select></label>
        <label class="f" style="display:flex;flex-direction:column;gap:4px;margin-bottom:4px">Which way the top of the floor plan points (degrees east of true north)
          <input id="s-n" type="number" step="0.1" value="${S.north}"></label>
        <div style="font-size:12px;color:var(--secondary-text-color);margin-bottom:12px">Your house plan has north about 12.6° to the left of straight up, so the top of every room points about 12.6° east of north. The sun and its shadows use this.</div>
        <label class="f" style="display:flex;flex-direction:column;gap:4px;margin-bottom:12px">Rooms are drawn in
          ${sel("s-mode", [["3d", "3D (sun, shadows, real light)"], ["2d", "2D drawing"]], S.mode)}</label>
        <label class="f" style="display:flex;flex-direction:column;gap:4px;margin-bottom:16px">3D quality
          ${sel("s-q", [["low", "Low (older phones and tablets)"], ["medium", "Medium"], ["high", "High (sharper shadows)"]], S.quality)}</label>
        <div style="display:flex;gap:8px;justify-content:flex-end"><button data-x="cancel">Cancel</button><button data-x="ok" style="background:var(--primary-color);color:#fff;border:0;border-radius:8px;padding:6px 14px">Save</button></div></div>`;
      m.addEventListener("click", async (e) => {
        const x = e.target.dataset && e.target.dataset.x;
        if (e.target === m || x === "cancel") return m.remove();
        if (x !== "ok") return;
        const v = (id) => m.querySelector("#" + id).value;
        try {
          const res = await this._hass.callWS({ type: "ha_rooms/settings", settings: { weather: v("s-wx"), north: Number(v("s-n")) || 0, mode: v("s-mode"), quality: v("s-q") } });
          HR.settings = Object.assign({}, HR.settings, res);
          m.remove(); this._toast("Settings saved"); HR.fire();
        } catch (err) { this._toast(`Couldn't save settings: ${err.message || err.code || err}`); }
      });
      this.shadowRoot.appendChild(m);
    }

    _roomSettingsHtml() {
      const rm = this._edit.room, esc = this.HR.esc;
      const areas = this._hass.areas ? Object.values(this._hass.areas) : [];
      const sideRows = ["n", "e", "s", "w"].map((s) => `
        <div class="lbl">${SIDES[s]} side (${this._len(s)} m long)</div>
        ${rm.sides[s].map((seg, i) => `<div class="row">
          <input type="number" step="0.05" data-room="seg" data-s="${s}" data-k="${i}.0" value="${seg[0]}" title="From">
          <input type="number" step="0.05" data-room="seg" data-s="${s}" data-k="${i}.1" value="${seg[1]}" title="To">
          <select data-room="seg" data-s="${s}" data-k="${i}.2"><option value="wall" ${seg[2] === "wall" ? "selected" : ""}>Wall</option><option value="open" ${seg[2] === "open" ? "selected" : ""}>Open</option></select>
          <button data-a="delseg" data-s="${s}" data-k="${i}" title="Remove">✕</button></div>`).join("")}
        <button data-a="addseg" data-s="${s}">+ Split this side</button>`).join("");
      const openRows = rm.openings.map((op, i) => `<div class="row">
          <select data-room="open" data-k="${i}.side">${Object.entries(SIDES).map(([k, v]) => `<option value="${k}" ${op.side === k ? "selected" : ""}>${v}</option>`).join("")}</select>
          <select data-room="open" data-k="${i}.kind">${[["window", "Window"], ["slider", "Sliding door"], ["door", "Swinging door"], ["pocket", "Pocket door"], ["screen", "Screen"]].map(([k, v]) => `<option value="${k}" ${op.kind === k ? "selected" : ""}>${v}</option>`).join("")}</select>
          <input type="number" step="0.05" data-room="open" data-k="${i}.from" value="${op.from}" title="Starts at">
          <input type="number" step="0.05" data-room="open" data-k="${i}.to" value="${op.to}" title="Ends at">
          <input type="number" step="0.05" data-room="open" data-k="${i}.sill" value="${op.sill || 0}" title="Bottom height">
          <input type="number" step="0.05" data-room="open" data-k="${i}.head" value="${op.head || 2.1}" title="Top height">
          <button data-a="delopen" data-k="${i}" title="Remove">✕</button></div>
          <div class="row">${op.kind === "door" ? `<select data-room="open" data-k="${i}.hinge" title="Which end the door hinges on">${[["", "Hinge: nearest corner"], ["start", "Hinge: west or north end"], ["end", "Hinge: east or south end"]].map(([k, v]) => `<option value="${k}" ${(op.hinge || "") === k ? "selected" : ""}>${v}</option>`).join("")}</select><select data-room="open" data-k="${i}.swing" title="Which way the door opens">${[["", "Opens into this room"], ["out", "Opens away from this room"]].map(([k, v]) => `<option value="${k}" ${(op.swing || "") === k ? "selected" : ""}>${v}</option>`).join("")}</select>` : ""}<input list="sensors" data-room="open" data-k="${i}.entity" value="${esc(op.entity || "")}" placeholder="Door or window sensor (optional)" title="Sensor that says whether it's open"></div>${this._glassRows(op, i)}`).join("");
      const extra = rm.extra.map((e, i) => `<div class="row"><span>${esc((this._st(e) && this._st(e).attributes.friendly_name) || e)} <span class="ent">${esc(e)}</span></span><button data-a="delextra" data-k="${i}">✕</button></div>`).join("");
      return `<div class="card"><details open><summary>Room</summary>
        <div class="fields">
          <label class="f wide">Name<input data-room="name" value="${esc(rm.name)}"></label>
          <label class="f">Width, west to east (m)<input type="number" step="0.05" min="0.5" data-room="size.0" value="${rm.size[0]}"></label>
          <label class="f">Depth, north to south (m)<input type="number" step="0.05" min="0.5" data-room="size.1" value="${rm.size[1]}"></label>
          <label class="f">Ceiling height (m)<input type="number" step="0.05" min="1.5" data-room="height" value="${rm.height || 2.7}"></label>
          <label class="f">Direction (corner at the back)<select data-room="view">${Object.entries(this.HR.VIEWS).map(([k, v]) => `<option value="${k}" ${rm.view === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
          <label class="f">Turn<select data-room="az">${[[15, "Turn right 30° (nearly straight on)"], [25, "Turn right 20°"], [35, "Turn right 10°"], [45, "Corner view (no turn)"], [55, "Turn left 10°"], [65, "Turn left 20°"], [75, "Turn left 30° (nearly straight on)"]].map(([k, v]) => `<option value="${k}" ${Number(rm.az == null ? 45 : rm.az) === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
          <label class="f">Camera height<select data-room="elev">${[[15, "Very low (15°)"], [20, "Low (20°)"], [28, "Standard (28°)"], [35, "Classic isometric (35°)"], [45, "High (45°)"], [60, "Nearly top-down (60°)"]].map(([k, v]) => `<option value="${k}" ${Number(rm.elev == null ? 28 : rm.elev) === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
          ${areas.length ? `<label class="f">Area<select data-room="area"><option value="">None</option>${areas.map((a) => `<option value="${a.area_id}" ${rm.area === a.area_id ? "selected" : ""}>${esc(a.name)}</option>`).join("")}</select></label>` : ""}
          <label class="f">Floor colour<input type="color" data-room="floor" value="${rm.floor || "#D3C3A5"}"></label>
          <label class="f" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" data-room="outdoor" ${rm.outdoor ? "checked" : ""}>Outdoor area</label>
          <label class="f" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" data-room="daylight" ${rm.daylight === false ? "" : "checked"}>Daylight comes in through the windows</label>
          <div class="hint">Cloud and rain dim the daylight, and closed blinds (blockout most of all) block it. The weather, the way north points and the 3D quality are set once for every room under Settings on the rooms list.</div>
        </div></details></div>
        <div class="card"><details><summary>Walls</summary><div class="hint">Each side is a wall unless you split it and mark part of it open, for example where it opens into the next room.</div>${sideRows}</details></div>
        <div class="card"><details><summary>Windows and doors (${rm.openings.length})</summary><div class="hint">Side, type, starts at, ends at (metres along the side, from its west or north end), bottom height, top height. Add a door or window sensor and it shows open or closed.</div>${openRows}<button data-a="addopen">+ Add a window or door</button></details></div>
        <div class="card"><details><summary>Other lights in the room (${rm.extra.length})</summary><div class="hint">Lights that aren't drawn show as buttons under the room.</div>${extra}
          <div class="row"><input list="ents" id="newextra" placeholder="light.example"><button data-a="addextra">Add</button></div></details></div>`;
    }

    _renderProps() {
      const el = this.shadowRoot.getElementById("props");
      if (!el) return;
      const rm = this._edit.room, esc = this.HR.esc;
      const it = this._sel != null ? rm.items[this._sel] : null;
      if (!it) {
        this._litMode = false;
        el.innerHTML = `<h3>Things in this room (${rm.items.length})</h3>${rm.items.length ? rm.items.map((x, i) => `<div class="row"><span>${esc(x.name || (CATALOGUE[x.type] || {}).label || x.type)}${x.entity ? ` <span class="ent">${esc(x.entity)}</span>` : ""}</span><button data-a="sel" data-k="${i}">Edit</button></div>`).join("") : `<div class="empty">Nothing yet. Add lights and furniture above.</div>`}`;
        return;
      }
      const cat = CATALOGUE[it.type] || { label: it.type, fields: [] };
      const isLight = cat.light || HaRoomsPanel.lightTypes().includes(it.type);
      const hasIconMarker = isLight && it.icon && it.icon !== "none";
      const fieldList = (cat.fields || []).concat(isLight && !(cat.fields || []).some((f) => f[0] === "icon") ? [["icon", "Icon on the light (more visible)", "icon"]] : [], !it.x && !it.from && !it.side && it.type !== "downlights" && it.type !== "monitor" ? [["scale", "Size (1 = normal)", "plain"]] : [], hasIconMarker ? [["iconSize", "Icon size (1 = normal)", "plain"]] : []);
      const fieldHtml = fieldList.map(([path, label, kind]) => {
        const v = getPath(it, path);
        if (kind === "icon") {
          const base = "none", mdi = String(v || "").startsWith("mdi:"), opts = [["none", "No icon"]].concat(this.HR.BULB_DESIGNS, [["__mdi__", "Any icon (search)…"]]);
          return `<div class="f wide"><label class="f">${label}<select data-icon-sel>${opts.map(([k, n]) => `<option value="${k}" ${(mdi ? "__mdi__" : v || base) === k ? "selected" : ""}>${n}</option>`).join("")}</select></label>${mdi ? (customElements.get("ha-icon-picker") ? `<ha-icon-picker data-ip="1"></ha-icon-picker>` : `<input type="text" data-item="${path}" value="${esc(v)}" placeholder="mdi:lightbulb">`) : ""}</div>`;
        }
        if (kind === "corner") return `<label class="f">${label}<select data-item="${path}">${[["nw", "North-west corner"], ["ne", "North-east corner"], ["se", "South-east corner"], ["sw", "South-west corner"]].map(([k, n]) => `<option value="${k}" ${(v || "nw") === k ? "selected" : ""}>${n}</option>`).join("")}</select></label>`;
        if (kind === "side") return `<label class="f">${label}<select data-item="${path}">${Object.entries(SIDES).map(([k, n]) => `<option value="${k}" ${v === k ? "selected" : ""}>${n}</option>`).join("")}</select></label>`;
        if (kind === "dir") return `<label class="f wide">${label}<select data-item="${path}">${[["", it.lit ? "Towards the area chosen below" : "Out from the wall"], ["out", "Out from the wall"], ["down", "Downwards only (recessed stair light)"], ["up", "Upwards only"], ["all", "All round (360°)"]].map(([k, n]) => `<option value="${k}" ${(v || "") === k ? "selected" : ""}>${n}</option>`).join("")}</select></label><div class="hint wide">The light shines from where it sits on the wall. Drag it up or down its wall in the preview.</div>`;
        if (kind === "inches") return `<label class="f">${label}<select data-item="${path}">${MON_SIZES.map((n) => `<option value="${n}" ${Number(v || 27) === n ? "selected" : ""}>${n}"</option>`).join("")}</select></label>`;
        if (kind === "aspect") return `<label class="f">${label}<select data-item="${path}">${[["16:9", "16:9 (standard)"], ["16:10", "16:10"], ["21:9", "21:9 ultrawide"], ["32:9", "32:9 super ultrawide"], ["4:3", "4:3"]].map(([k, n]) => `<option value="${k}" ${(v || "16:9") === k ? "selected" : ""}>${n}</option>`).join("")}</select></label>`;
        if (kind === "orient") return `<label class="f">${label}<select data-item="${path}">${[["landscape", "Landscape"], ["portrait", "Portrait"]].map(([k, n]) => `<option value="${k}" ${(v || "landscape") === k ? "selected" : ""}>${n}</option>`).join("")}</select></label>`;
        if (kind === "aim") return `<label class="f wide">${label}<select data-item="${path}">${[["", "Default"], ["down", "Downwards"], ["up", "Upwards"], ["n", "Towards the north wall"], ["s", "Towards the south wall"], ["w", "Towards the west wall"], ["e", "Towards the east wall"]].map(([k, n]) => `<option value="${k}" ${(v || "") === k ? "selected" : ""}>${n}</option>`).join("")}</select></label>`;
        if (kind === "mount") return `<label class="f">How it is fitted<select data-item="${path}">${[["", "Free (as placed)"], ["wall", "Wall mounted"], ["floor", "On the floor"], ["under", "Under furniture (hidden)"]].map(([k, n]) => `<option value="${k}" ${(v || "") === k ? "selected" : ""}>${n}</option>`).join("")}</select></label>`;
        if (kind === "color") return `<label class="f">${label}<input type="color" data-item="${path}" value="${v || "#888780"}"></label>`;
        if (kind === "plain") return `<label class="f">${label}<input type="number" step="0.1" data-item="${path}" value="${v == null ? "" : v}"></label>`;
        return `<label class="f">${label} (m)<input type="number" step="0.05" data-item="${path}" value="${v == null ? "" : v}"></label>`;
      }).join("");
      const pts = cat.points ? `<div class="lbl">Positions (from west wall, from north wall)</div>${(it.points || []).map((p, i) => `<div class="row">
          <input type="number" step="0.05" data-item="points.${i}.0" value="${p[0]}"><input type="number" step="0.05" data-item="points.${i}.1" value="${p[1]}">
          <button data-a="delpt" data-k="${i}" title="Remove">✕</button></div>`).join("")}<button data-a="addpt">+ Add another</button>` : "";
      const st = it.entity && this._st(it.entity);
      let litHtml = "";
      if (["ceiling", "downlights", "pendant", "floor_lamp", "table_lamp", "spot", "tetris", "tree", "projector", "glow", "panel", "strip"].includes(it.type)) {
        const L = Array.isArray(it.lit) && it.lit.length === 4 ? it.lit : null;
        const mode = !!this._litMode;
        litHtml = `<div class="lbl">Area this light brightens</div>
          <div class="hint">${mode ? "Drag a box on the floor plan above." : L ? "Only this part of the room is lit by this light." : it.type === "ceiling" || it.type === "downlights" ? "The whole room." : "Its normal glow around the fitting."}</div>
          ${L ? `<div class="fields">${["From west wall", "From north wall", "To west wall", "To north wall"].map((n, i) => `<label class="f">${n} (m)<input type="number" step="0.05" data-lit="${i}" value="${L[i]}"></label>`).join("")}</div>` : ""}
          <div class="acts"><button data-a="litpick" class="${mode ? "pri" : ""}">${mode ? "Cancel selecting" : L ? "Select a different area" : "Select area on plan"}</button>${L ? `<button data-a="litclear">Whole room</button>` : ""}</div>`;
      }
      const iconHtml = hasIconMarker ? `<div class="lbl">Icon on the light</div><div class="hint">${it.iconAt ? "The icon is away from the light, joined by a dashed line." : "The icon sits on the light."} Select the light, then drag its icon in the preview or the orange dot on the floor plan (Shift moves it up and down). Its size is separate from the light's.</div>
        ${it.iconAt ? `<div class="fields">${["From west wall (m)", "From north wall (m)", "Height (m)"].map((n, k) => `<label class="f">${n}<input type="number" step="0.05" data-item="iconAt.${k}" value="${it.iconAt[k] != null ? it.iconAt[k] : ""}"></label>`).join("")}</div>` : ""}
        <div class="acts">${it.iconAt ? `<button data-a="iconreset">Put the icon back on the light</button>` : `<button data-a="icondetach">Move the icon away from the light</button>`}</div>` : "";
      el.innerHTML = `<h3>${esc(cat.label)}</h3>
        <div class="fields">
          <label class="f wide">Name<input data-item="name" value="${esc(it.name || "")}" placeholder="${esc(cat.label)}"></label>
          ${isLight || cat.device ? `<label class="f wide">${cat.device ? "Switch" : "Light or switch"}<input list="ents" data-item="entity" value="${esc(it.entity || "")}" placeholder="light.example"><span class="ent">${st ? esc(st.attributes.friendly_name || "") + " · " + esc(st.state) : it.entity ? "Not found in Home Assistant" : "Not linked yet"}</span></label>` : ""}
          ${it.type === "tv" ? `<div class="f wide"><div class="lbl">Show what is playing from these media players (the first one that is playing wins)</div>${(it.media || []).map((e, j) => `<div class="row"><input list="mplayers" data-item="media.${j}" value="${esc(e || "")}" placeholder="media_player.example"><button data-a="delmedia" data-k="${j}" title="Remove">✕</button></div>`).join("")}<button data-a="addmedia">+ Add a media player</button></div>` : ""}
          ${isLight && it.type !== "downlights" || isLight ? `<div class="f wide"><div class="lbl">More bulbs in this light (the room shines in all their colours)</div>${(it.entities || []).map((e, j) => `<div class="row"><input list="ents" data-item="entities.${j}" value="${esc(e || "")}" placeholder="light.example"><button data-a="delbulb" data-k="${j}" title="Remove">✕</button></div>`).join("")}<button data-a="addbulb">+ Add another bulb</button></div>` : ""}
          ${it.side && it.z && !Array.isArray(it.from) ? (() => { const tgs = this._wallTargets(rm, 0.2), cur = tgs.findIndex((x) => x.side === it.side && (x.pl == null ? it.pl == null : it.pl != null && Math.abs(x.pl - Number(it.pl)) < 0.005)); return `<label class="f wide">Fitted to<select data-fit>${tgs.map((x, k) => `<option value="${k}" ${k === cur ? "selected" : ""}>${esc(x.label)}</option>`).join("")}</select></label><div class="hint wide">Drag it in the preview and it snaps to any wall, including the faces of cupboards and nib walls.</div>`; })() : ""}
          ${fieldHtml}
        </div>${(() => { if (it.type !== "model") return ""; if (!this._models) { this._loadModels(); return ""; } const info = this._models.find((m) => m.id === it.model), mats = ((info && info.mats) || []).filter((m) => m.name && m.name !== "_defaultMat"); if (!mats.length) return `<div class="hint">This model has its own painted textures, so its colours can't be changed.</div>`; return `<div class="lbl">Colours</div><div class="fields">${mats.map((m) => `<label class="f">${esc(m.name)}<input type="color" data-item="colors.${esc(m.name)}" value="${(it.colors || {})[m.name] || m.color}"></label>`).join("")}</div><div class="acts"><button data-a="colreset">Original colours</button></div>`; })()}${pts}${iconHtml}${litHtml}${isLight ? `<div class="lbl">Colour of the light</div>${(() => { const man = /^#[0-9a-f]{6}$/i.test(it.tint || ""); return `<div class="acts"><select data-colmode><option value="auto" ${man ? "" : "selected"}>Automatic: what the light is actually set to</option><option value="manual" ${man ? "selected" : ""}>Manual: always this colour</option></select>${man ? `<input type="color" data-item="tint" value="${it.tint}" title="Pick a colour">` : ""}</div>`; })()}` : ""}
        <div class="acts"><button data-a="desel">Done</button>${it.x || it.side || it.type === "monitor" || (Array.isArray(it.from) && it.to) ? `<button data-a="rot">↻ Rotate 90°</button>` : ""}${it.x || it.type === "monitor" || (Array.isArray(it.from) && it.to) ? `<button data-a="rot45">↻ 45°</button>` : ""}<button data-a="dup">Duplicate</button><button class="danger" data-a="delitem">Remove</button></div>`;
      this._wireIconPicker(el, it);
      if (String(it.icon || "").startsWith("mdi:")) this._loadIconPicker();
    }
    // The same live-search icon picker Home Assistant uses; loaded on demand, with a plain text box if it can't be.
    _wireIconPicker(el, it) {
      const ip = el.querySelector("ha-icon-picker");
      if (!ip) return;
      ip.hass = this._hass; ip.label = "Icon"; ip.value = it.icon || "";
      ip.addEventListener("value-changed", (e) => {
        e.stopPropagation();
        const v = e.detail && e.detail.value;
        if (!v || v === it.icon) return;
        it.icon = v; this._dirty = true; this._renderPlan(); this._renderPreviewOnly();
      });
    }
    async _loadIconPicker() {
      if (customElements.get("ha-icon-picker") || this._ipTried) return;
      this._ipTried = true;
      try {
        const h = await window.loadCardHelpers();
        const c = await h.createCardElement({ type: "button", entity: "light.x" });
        const k = customElements.get("hui-button-card");
        if (k && k.getConfigElement) await k.getConfigElement();
        await Promise.race([customElements.whenDefined("ha-icon-picker"), new Promise((r) => setTimeout(r, 4000))]);
        if (customElements.get("ha-icon-picker") && this._edit && this._sel != null) this._renderProps();
      } catch (e) { /* the text box is used instead */ }
    }
    static lightTypes() { return LIGHT_KEYS; }
    // Turn the earlier card's plain boxes into couch and table items, so they edit as one piece.
    static upgrade(room) {
      const items = room.items || [];
      const seat = items.find((i) => i.type === "box" && /^couch$/i.test(i.name || ""));
      const back = items.find((i) => i.type === "box" && /^couch back$/i.test(i.name || ""));
      if (seat && back) {
        const side = back.y[0] <= seat.y[0] + 0.01 && back.y[1] < seat.y[1] ? "n" : back.y[1] >= seat.y[1] - 0.01 && back.y[0] > seat.y[0] ? "s" : back.x[0] <= seat.x[0] + 0.01 ? "w" : "e";
        items.splice(items.indexOf(back), 1);
        items[items.indexOf(seat)] = { type: "couch", name: "Couch", x: seat.x, y: seat.y, back: side, color: seat.color || "#888780" };
      }
      const top = items.find((i) => i.type === "box" && /^table$/i.test(i.name || ""));
      if (top) {
        const legs = items.filter((i) => i.type === "box" && /^table leg$/i.test(i.name || ""));
        legs.forEach((l) => items.splice(items.indexOf(l), 1));
        items[items.indexOf(top)] = { type: "table", name: "Table", x: top.x, y: top.y, h: top.z ? top.z[1] : 0.75, color: top.color || "#BA7517" };
      }
      room.items = items;
      return room;
    }

    // Plan view (top-down, metres)
    _renderPlan() {
      const el = this.shadowRoot.getElementById("plan");
      if (!el) return;
      const rm = this._edit.room, W = Number(rm.size[0]), D = Number(rm.size[1]), m = 0.45;
      const esc = this.HR.esc;
      let g = `<rect x="0" y="0" width="${W}" height="${D}" fill="${rm.floor || "#D3C3A5"}" opacity=".55"/>`;
      for (let x = 0.5; x < W; x += 0.5) g += `<line x1="${x}" y1="0" x2="${x}" y2="${D}" stroke="#888780" stroke-width=".008"/>`;
      for (let y = 0.5; y < D; y += 0.5) g += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="#888780" stroke-width=".008"/>`;
      const sp = (s, t) => ({ n: [t, 0], s: [t, D], w: [0, t], e: [W, t] }[s]);
      ["n", "e", "s", "w"].forEach((s) => (rm.sides[s] || []).forEach(([a, b, k]) => {
        const A = sp(s, a), B = sp(s, b);
        g += k === "wall" ? `<line x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}" stroke="#444441" stroke-width=".1" stroke-linecap="square"/>`
          : `<line x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}" stroke="#5F5E5A" stroke-width=".03" stroke-dasharray=".1 .08"/>`;
      }));
      rm.openings.forEach((op) => {
        const A = sp(op.side, op.from), B = sp(op.side, op.to);
        const ost = op.entity && this._st(op.entity);
        const isOpen = ost && (op.entity.startsWith("cover.") ? ["open", "opening", "closing"].includes(ost.state) : ost.state === "on");
        const col = isOpen ? "#D85A30" : op.kind === "door" || op.kind === "pocket" ? "#BA7517" : op.kind === "screen" ? "#1D9E75" : "#378ADD";
        g += `<line x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}" stroke="${col}" stroke-width=".1"/>`;
      });
      const selCol = "var(--primary-color)";
      const selIt = this._sel != null ? rm.items[this._sel] : null;
      if (selIt && Array.isArray(selIt.lit) && selIt.lit.length === 4) {
        const [a0, b0, a1, b1] = selIt.lit;
        g += `<rect x="${Math.min(a0, a1)}" y="${Math.min(b0, b1)}" width="${Math.abs(a1 - a0)}" height="${Math.abs(b1 - b0)}" fill="#FAC775" fill-opacity=".28" stroke="#EF9F27" stroke-width=".04" stroke-dasharray=".12 .08" pointer-events="none"/>`;
      }
      const order = rm.items.map((it, i) => [it, i]).sort((a, b) => this._planRank(a[0]) - this._planRank(b[0]));
      order.forEach(([it, i]) => {
        const sel = i === this._sel;
        const stroke = sel ? selCol : "#5F5E5A", sw = sel ? 0.05 : 0.02;
        const cat = CATALOGUE[it.type] || {};
        const lit = it.entity && this._st(it.entity) && this._st(it.entity).state === "on";
        const lightFill = lit ? "#FAC775" : "#F1EFE8";
        const label = esc(it.name || cat.label || it.type);
        if (it.x && it.y) {
          const x0 = Math.min(...it.x), x1 = Math.max(...it.x), y0 = Math.min(...it.y), y1 = Math.max(...it.y);
          let shape = `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="${it.color || "#B4B2A9"}" fill-opacity="${it.type === "rug" ? 0.5 : 0.85}" stroke="${stroke}" stroke-width="${sw}"/>`;
          if (it.type === "lcouch" || it.type === "ldesk") {
            const cn = it.corner || "nw", Wd = x1 - x0, Hd = y1 - y0, d = Math.min(Number(it.arm || (it.type === "ldesk" ? 0.7 : 0.9)), Wd - 0.2, Hd - 0.2), wx = cn[1] === "w", wy = cn[0] === "n";
            const px = (a) => (wx ? x0 + a : x1 - a), py = (a) => (wy ? y0 + a : y1 - a);
            const pts = [[0, 0], [Wd, 0], [Wd, d], [d, d], [d, Hd], [0, Hd]].map(([a, b]) => `${px(a)},${py(b)}`).join(" ");
            shape = `<rect x="${x0}" y="${y0}" width="${Wd}" height="${Hd}" fill="transparent" stroke="${stroke}" stroke-width="${sw}" stroke-dasharray=".05 .05" stroke-opacity=".45"/><polygon points="${pts}" fill="${it.color || "#888780"}" fill-opacity=".85" stroke="${stroke}" stroke-width="${sw}"/>`;
          }
          if (it.type === "model") {
            const f = it.facing || "s", cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, k = Math.min(0.14, (x1 - x0) / 3, (y1 - y0) / 3), P = { s: [cx, y1], n: [cx, y0], e: [x1, cy], w: [x0, cy] }[f] || [cx, y1], dx = f === "e" ? -1 : f === "w" ? 1 : 0, dy = f === "s" ? -1 : f === "n" ? 1 : 0;
            shape += `<polygon points="${P[0]},${P[1]} ${P[0] + dx * k + dy * k},${P[1] + dy * k + dx * k} ${P[0] + dx * k - dy * k},${P[1] + dy * k - dx * k}" fill="${stroke}" opacity=".7" pointer-events="none"/>`;
          }
          if (it.type === "car") {
            // Top-down car: drawn nose-down in its own space, then turned so the nose points to `front`.
            const fr = it.front || (y1 - y0 >= x1 - x0 ? "s" : "e"), ay = fr === "n" || fr === "s";
            const ln = ay ? y1 - y0 : x1 - x0, wd = ay ? x1 - x0 : y1 - y0, ang = { s: 0, n: 180, e: -90, w: 90 }[fr];
            const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, a = wd / 2, b = ln / 2, col = it.color || "#378ADD";
            shape = `<g transform="translate(${cx} ${cy}) rotate(${ang})" stroke="${stroke}" stroke-width="${sw}">
              <rect x="${-a * 1.02}" y="${-b * 0.78}" width="${a * 0.2}" height="${b * 0.26}" rx="${a * 0.06}" fill="#1c1c1f" stroke="none"/><rect x="${a * 0.82}" y="${-b * 0.78}" width="${a * 0.2}" height="${b * 0.26}" rx="${a * 0.06}" fill="#1c1c1f" stroke="none"/>
              <rect x="${-a * 1.02}" y="${b * 0.52}" width="${a * 0.2}" height="${b * 0.26}" rx="${a * 0.06}" fill="#1c1c1f" stroke="none"/><rect x="${a * 0.82}" y="${b * 0.52}" width="${a * 0.2}" height="${b * 0.26}" rx="${a * 0.06}" fill="#1c1c1f" stroke="none"/>
              <rect x="${-a * 0.92}" y="${-b * 0.98}" width="${a * 1.84}" height="${b * 1.96}" rx="${a * 0.4}" fill="${col}" fill-opacity=".92"/>
              <path d="M${-a * 0.7} ${b * 0.28} L${-a * 0.58} ${b * 0.08} H${a * 0.58} L${a * 0.7} ${b * 0.28} Z" fill="#33465c" stroke="none"/>
              <rect x="${-a * 0.62}" y="${-b * 0.42}" width="${a * 1.24}" height="${b * 0.5}" rx="${a * 0.12}" fill="${col}" stroke="none"/>
              <path d="M${-a * 0.66} ${-b * 0.5} L${-a * 0.56} ${-b * 0.68} H${a * 0.56} L${a * 0.66} ${-b * 0.5} Z" fill="#33465c" stroke="none"/>
              <rect x="${-a * 0.78}" y="${b * 0.9}" width="${a * 0.3}" height="${b * 0.05}" rx="${a * 0.02}" fill="#FFF1B8" stroke="none"/><rect x="${a * 0.48}" y="${b * 0.9}" width="${a * 0.3}" height="${b * 0.05}" rx="${a * 0.02}" fill="#FFF1B8" stroke="none"/></g>`;
          }
          const rotA = Number(it.rot) || 0, rcx = (x0 + x1) / 2, rcy = (y0 + y1) / 2, ra = (rotA * Math.PI) / 180;
          const corner = (x, y) => [rcx + (x - rcx) * Math.cos(ra) - (y - rcy) * Math.sin(ra), rcy + (x - rcx) * Math.sin(ra) + (y - rcy) * Math.cos(ra)];
          if (it.type === "fridge") {
            const fr = it.front || "s", f = 0.06, dx0 = fr === "w" ? x0 : fr === "e" ? x1 - f : x0, dx1 = fr === "e" ? x1 : fr === "w" ? x0 + f : x1, dy0 = fr === "n" ? y0 : fr === "s" ? y1 - f : y0, dy1 = fr === "s" ? y1 : fr === "n" ? y0 + f : y1;
            shape += `<rect x="${dx0}" y="${dy0}" width="${dx1 - dx0}" height="${dy1 - dy0}" fill="#5F5E5A" fill-opacity=".55" pointer-events="none"/>`;
          }
          g += `<g data-i="${i}"><g${rotA ? ` transform="rotate(${rotA} ${rcx} ${rcy})"` : ""}>${shape}</g>
            <text x="${(x0 + x1) / 2}" y="${(y0 + y1) / 2}" font-size=".16" text-anchor="middle" dominant-baseline="middle" fill="#2C2C2A" pointer-events="none">${label}</text></g>`;
          const hc = corner(x1, y1), rc = corner(x1, y0), r45 = corner(x0, y0);
          if (sel) g += `<rect data-i="${i}" data-h="se" x="${hc[0] - 0.09}" y="${hc[1] - 0.09}" width=".18" height=".18" fill="${selCol}" style="cursor:nwse-resize"/>`;
          if (sel) g += `<g data-a="rot45" style="cursor:pointer"><title>Rotate 45°</title><circle cx="${r45[0]}" cy="${r45[1]}" r=".14" fill="${selCol}"/><text x="${r45[0]}" y="${r45[1]}" font-size=".15" text-anchor="middle" dominant-baseline="central" fill="#fff" pointer-events="none">45</text></g>`;
          if (sel) g += `<g data-a="rot" style="cursor:pointer"><title>Rotate 90°</title><circle cx="${x1}" cy="${y0}" r=".16" fill="${selCol}"/><text x="${x1}" y="${y0}" font-size=".22" text-anchor="middle" dominant-baseline="central" fill="#fff" pointer-events="none">↻</text></g>`;
        } else if (it.side && it.from != null) {
          const off = it.pl != null ? 0.06 : 0.12, ref = it.pl != null ? Number(it.pl) : null;
          const A = { n: [it.from, (ref || 0) + off], s: [it.from, (ref == null ? D : ref) - off], w: [(ref || 0) + off, it.from], e: [(ref == null ? W : ref) - off, it.from] }[it.side];
          const B = { n: [it.to, (ref || 0) + off], s: [it.to, (ref == null ? D : ref) - off], w: [(ref || 0) + off, it.to], e: [(ref == null ? W : ref) - off, it.to] }[it.side];
          const col = it.type === "tv" ? "#2C2C2A" : lit ? "#EF9F27" : "#B4B2A9";
          g += `<g data-i="${i}"><title>${label}</title><line x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}" stroke="transparent" stroke-width=".3"/><line x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}" stroke="${sel ? selCol : col}" stroke-width=".1" stroke-linecap="round"/>
            ${sel ? `<text x="${(A[0] + B[0]) / 2 + (it.side === "w" ? 0.12 : it.side === "e" ? -0.12 : 0)}" y="${(A[1] + B[1]) / 2 + (it.side === "n" ? 0.2 : it.side === "s" ? -0.14 : 0)}" font-size=".14" text-anchor="${it.side === "w" ? "start" : it.side === "e" ? "end" : "middle"}" fill="#2C2C2A" pointer-events="none">${label}</text>` : ""}</g>`;
          // Drag either end along the wall to make it longer or shorter (the preview handle changes the same two numbers).
          if (sel) g += [["wfrom", A], ["wto", B]].map(([h, q]) => `<circle data-i="${i}" data-h="${h}" cx="${q[0]}" cy="${q[1]}" r=".1" fill="#fff" stroke="${selCol}" stroke-width=".04" style="cursor:ew-resize"><title>Drag to resize</title></circle>`).join("");
        } else if (it.points) {
          const isDl = it.type === "downlights", rr = 0.13 * (Math.max(0.4, Math.min(5, Number(it.size) || 1)));
          it.points.forEach((p, pi) => {
            const ps = sel && pi === this._selPt;
            if (isDl) {
              const sc = ps ? selCol : stroke;
              g += `<g data-i="${i}" data-p="${pi}"><title>${label}</title><circle cx="${p[0]}" cy="${p[1]}" r="${Math.max(0.22, rr * 1.5)}" fill="transparent"/>${ps ? `<circle cx="${p[0]}" cy="${p[1]}" r="${rr * 1.5}" fill="none" stroke="${sc}" stroke-width="0.03" stroke-dasharray=".06 .05"/>` : ""}${this.HR.bulb(Number(p[0]), Number(p[1]), rr * 3.2, `dlb${i}x${pi}`, lit)}</g>`;
              if (ps) g += `<rect data-i="${i}" data-p="${pi}" data-h="dl" x="${p[0] + rr * 0.7 - 0.05}" y="${p[1] + rr * 0.7 - 0.05}" width=".1" height=".1" fill="${selCol}" style="cursor:nwse-resize"><title>Drag to resize</title></rect>`;
              return;
            }
            g += `<g data-i="${i}" data-p="${pi}"><title>${label}</title><circle cx="${p[0]}" cy="${p[1]}" r=".22" fill="transparent"/><circle cx="${p[0]}" cy="${p[1]}" r=".11" fill="${lightFill}" stroke="${ps ? selCol : stroke}" stroke-width="${sel ? 0.04 : 0.02}"/>${it.type === "pendant" ? `<circle cx="${p[0]}" cy="${p[1]}" r=".04" fill="#5F5E5A"/>` : ""}</g>`;
          });
          const p0 = it.points[0];
          if (p0 && sel) g += `<text x="${p0[0]}" y="${p0[1] - 0.18}" font-size=".14" text-anchor="middle" fill="#2C2C2A" pointer-events="none">${label}</text>`;
        } else if (it.from && it.to) {
          g += `<g data-i="${i}"><line x1="${it.from[0]}" y1="${it.from[1]}" x2="${it.to[0]}" y2="${it.to[1]}" stroke="transparent" stroke-width=".3"/><line x1="${it.from[0]}" y1="${it.from[1]}" x2="${it.to[0]}" y2="${it.to[1]}" stroke="${sel ? selCol : lit ? "#EF9F27" : "#888780"}" stroke-width=".06" stroke-linecap="round"/></g>`;
          if (sel) g += `<text x="${(it.from[0] + it.to[0]) / 2}" y="${(it.from[1] + it.to[1]) / 2 + 0.2}" font-size=".14" text-anchor="middle" fill="#2C2C2A" pointer-events="none">${label}</text>`;
          // Drag either end to turn the strip to any angle or change its length.
          if (sel && Array.isArray(it.from)) g += [["sfrom", it.from], ["sto", it.to]].map(([h, q]) => `<circle data-i="${i}" data-h="${h}" cx="${q[0]}" cy="${q[1]}" r=".1" fill="#fff" stroke="${selCol}" stroke-width=".04" style="cursor:crosshair"><title>Drag to turn or lengthen</title></circle>`).join("");
        } else if (it.at && it.type === "monitor") {
          const mw = monWPerInch(it) * (Number(it.size) || 27), ya = Number(it.yaw) || 0;
          g += `<g data-i="${i}" transform="translate(${it.at[0]} ${it.at[1]}) rotate(${ya})"><title>${label}</title><rect x="${-Math.max(mw, 0.3) / 2}" y="-.2" width="${Math.max(mw, 0.3)}" height=".4" fill="transparent"/><rect x="${-mw / 2}" y="-.03" width="${mw}" height=".06" rx=".02" fill="#23272e" stroke="${stroke}" stroke-width="${sw}"/><path d="M-.06 .1 L0 .2 L.06 .1 Z" fill="${sel ? selCol : "#888780"}"/></g>`;
        } else if (it.at) {
          const isPlant = it.type === "plant";
          g += `<g data-i="${i}"><circle cx="${it.at[0]}" cy="${it.at[1]}" r=".25" fill="transparent"/><circle cx="${it.at[0]}" cy="${it.at[1]}" r=".16" fill="${isPlant ? "#97C459" : lightFill}" stroke="${stroke}" stroke-width="${sw}"/><title>${label}</title>
            ${sel ? `<text x="${it.at[0]}" y="${it.at[1] + 0.32}" font-size=".14" text-anchor="middle" fill="#2C2C2A" pointer-events="none">${label}</text>` : ""}</g>`;
        }
        // The icon of a light: an orange dot you can drag (with a dashed line back to the light once it has been moved), and a small handle to resize it.
        if (it.icon && it.icon !== "none" && !it.x && (sel || Array.isArray(it.iconAt))) {
          const cc = this._planCentre(it);
          if (cc) {
            const moved = Array.isArray(it.iconAt), ip = moved ? [Number(it.iconAt[0]), Number(it.iconAt[1])] : [cc[0], cc[1] - 0.3], is = Number(it.iconSize) > 0 ? Number(it.iconSize) : 1;
            if (moved) g += `<line x1="${cc[0]}" y1="${cc[1]}" x2="${ip[0]}" y2="${ip[1]}" stroke="#EF9F27" stroke-width=".025" stroke-dasharray=".07 .05" pointer-events="none"/><circle cx="${cc[0]}" cy="${cc[1]}" r=".04" fill="#EF9F27" pointer-events="none"/>`;
            if (sel) g += `<circle data-i="${i}" data-h="iconmove" cx="${ip[0]}" cy="${ip[1]}" r="${0.13 * is}" fill="#EF9F27" fill-opacity=".55" stroke="#EF9F27" stroke-width=".03" style="cursor:move"><title>Drag to move the icon</title></circle><text x="${ip[0]}" y="${ip[1]}" font-size="${0.14 * is}" text-anchor="middle" dominant-baseline="central" pointer-events="none">💡</text><circle data-i="${i}" data-h="iconscale" cx="${ip[0] + 0.13 * is + 0.04}" cy="${ip[1]}" r=".06" fill="#fff" stroke="#EF9F27" stroke-width=".03" style="cursor:ew-resize"><title>Drag to resize the icon</title></circle>`;
            else g += `<circle cx="${ip[0]}" cy="${ip[1]}" r=".06" fill="#EF9F27" pointer-events="none"/>`;
          }
        }
        // Resize handles for everything that is not a box: size (blue square) and the icon on it (orange dot).
        if (sel && !it.x && it.type !== "downlights") {
          const cc = this._planCentre(it);
          if (cc) {
            const k = Number(it.scale) > 0 ? Number(it.scale) : 1, hasIcon = it.icon && it.icon !== "none" && it.type !== "ceiling";
            if (it.type === "monitor") { const mw = monWPerInch(it) * (Number(it.size) || 27), ya = ((Number(it.yaw) || 0) * Math.PI) / 180; g += `<rect data-i="${i}" data-h="msize" x="${cc[0] + Math.cos(ya) * mw / 2 - 0.06}" y="${cc[1] + Math.sin(ya) * mw / 2 - 0.06}" width=".12" height=".12" fill="${selCol}" style="cursor:ew-resize"><title>Drag to change the screen size</title></rect>`; }
            else if (!it.from && !it.side) g += `<rect data-i="${i}" data-h="scale" x="${cc[0] + 0.3 * k - 0.06}" y="${cc[1] - 0.06}" width=".12" height=".12" fill="${selCol}" style="cursor:ew-resize"><title>Drag to resize</title></rect>`;
          }
        }
      });
      g += `<text x="${W / 2}" y="${-0.2}" font-size=".16" text-anchor="middle" fill="var(--secondary-text-color)">North · ${W} m</text>`;
      g += `<text x="${-0.2}" y="${D / 2}" font-size=".16" text-anchor="middle" fill="var(--secondary-text-color)" transform="rotate(-90 ${-0.2} ${D / 2})">${D} m</text>`;
      el.innerHTML = `<svg class="plan" id="plansvg" viewBox="${-m} ${-m} ${W + 2 * m} ${D + 2 * m}">${g}</svg>`;
    }
    _planCentre(it) {
      if (it.points && it.points.length) return [it.points.reduce((a, q) => a + q[0], 0) / it.points.length, it.points.reduce((a, q) => a + q[1], 0) / it.points.length];
      if (it.at) return [Number(it.at[0]), Number(it.at[1])];
      const W = Number(this._edit.room.size[0]), D = Number(this._edit.room.size[1]);
      if (it.side && it.from != null) { const t = (Number(it.from) + Number(it.to)) / 2, r = it.pl != null ? Number(it.pl) : null; return { n: [t, (r || 0) + 0.12], s: [t, (r == null ? D : r) - 0.12], w: [(r || 0) + 0.12, t], e: [(r == null ? W : r) - 0.12, t] }[it.side]; }
      if (it.from && it.to && Array.isArray(it.from)) return [(it.from[0] + it.to[0]) / 2, (it.from[1] + it.to[1]) / 2];
      return null;
    }
    _planRank(it) {
      if (it.type === "rug") return 0;
      if (it.x && it.y) return 1;
      if (it.side) return 2;
      return 3;
    }

    // ---------- Dragging on the plan ----------
    // A spot in the preview, turned back into room coordinates at the given height.
    // Where an item's icon sits: iconAt if it has been moved off the light, otherwise on the light.
    _iconPos(it) {
      const c = this._planCentre(it) || [0, 0], z = this._refZ(it);
      if (Array.isArray(it.iconAt) && it.iconAt.length >= 2) return [Number(it.iconAt[0]), Number(it.iconAt[1]), Number(it.iconAt[2] != null ? it.iconAt[2] : z)];
      return [c[0], c[1], z];
    }
    _toRoomPrev(e, z) {
      if (this._is3d() && this._r3) return this._r3.unproject(e, z);
      const svg = this.shadowRoot.querySelector("#prev svg");
      if (!svg || !this._unP) return null;
      const p = svg.createSVGPoint();
      p.x = e.clientX; p.y = e.clientY;
      const q = p.matrixTransform(svg.getScreenCTM().inverse());
      return this._unP(q.x, q.y, z);
    }
    // The wall an item is fixed to, if any: a wall light, or a strip whose two ends lie on one wall.
    _wallPlane(it, W, D) {
      if (it.side && it.from != null && !Array.isArray(it.from) && it.z) return { n: { ax: "y", v: it.pl != null ? Number(it.pl) : 0 }, s: { ax: "y", v: it.pl != null ? Number(it.pl) : D }, w: { ax: "x", v: it.pl != null ? Number(it.pl) : 0 }, e: { ax: "x", v: it.pl != null ? Number(it.pl) : W } }[it.side] || null;
      if (Array.isArray(it.from) && Array.isArray(it.to)) {
        if (Math.abs(it.from[0] - it.to[0]) < 0.03 && (it.from[0] < 0.2 || it.from[0] > W - 0.2)) return { ax: "x", v: it.from[0] };
        if (Math.abs(it.from[1] - it.to[1]) < 0.03 && (it.from[1] < 0.2 || it.from[1] > D - 0.2)) return { ax: "y", v: it.from[1] };
      }
      return null;
    }
    // Every wall a wall light can be fitted to: the room's four walls, and each face of a box (a nib wall, a bench, the fridge).
    _wallTargets(rm, minTop) {
      const W = Number(rm.size[0]), D = Number(rm.size[1]), out = [];
      const nm = { n: "north", s: "south", e: "east", w: "west" };
      ["n", "e", "s", "w"].forEach((sd) => out.push({ side: sd, pl: null, t0: 0, t1: sd === "n" || sd === "s" ? W : D, label: `Room wall: ${nm[sd]}` }));
      rm.items.forEach((b, i) => {
        if (b.type !== "box" || !b.x || !b.y || !b.z || Math.max(...b.z) < (minTop || 0.3)) return;
        const x0 = Math.min(...b.x), x1 = Math.max(...b.x), y0 = Math.min(...b.y), y1 = Math.max(...b.y), nme = b.name || "Box";
        out.push({ side: "n", pl: y1, t0: x0, t1: x1, top: Math.max(...b.z), ix: i, label: `${nme}: face looking south` }, { side: "s", pl: y0, t0: x0, t1: x1, top: Math.max(...b.z), ix: i, label: `${nme}: face looking north` },
          { side: "w", pl: x1, t0: y0, t1: y1, top: Math.max(...b.z), ix: i, label: `${nme}: face looking east` }, { side: "e", pl: x0, t0: y0, t1: y1, top: Math.max(...b.z), ix: i, label: `${nme}: face looking west` });
      });
      return out;
    }
    // Put a wall light on a target wall, keeping its size, centred at `t` along it.
    _fitWall(it, tg, t) {
      const L = Math.min(Math.abs(Number(it.to) - Number(it.from)), tg.t1 - tg.t0), c = t == null ? (Number(it.from) + Number(it.to)) / 2 : t;
      const from = r2(clamp(Math.round((c - L / 2) * 20) / 20, tg.t0, tg.t1 - L));
      it.side = tg.side; it.from = from; it.to = r2(from + L);
      if (tg.pl == null) delete it.pl; else it.pl = r2(tg.pl);
      if (tg.top != null && it.z) { const hz = Math.abs(it.z[1] - it.z[0]); if (Math.min(...it.z) + hz > tg.top) it.z = [r2(Math.max(0, tg.top - hz)), r2(tg.top)]; }
    }
    // Where the mouse is on a wall: [distance along the wall, height], by crossing the view ray with the wall's plane.
    _wallHit(e, pl) {
      const a = this._toRoomPrev(e, 0), b = this._toRoomPrev(e, 1);
      if (!a || !b) return null;
      const i = pl.ax === "x" ? 0 : 1, j = 1 - i, den = b[i] - a[i];
      if (Math.abs(den) < 1e-6) return null;
      const z = (pl.v - a[i]) / den;
      return [a[j] + z * (b[j] - a[j]), z];
    }
    _refZ(it) {
      if (it.x && it.y) return (it.type === "table" || it.type === "ldesk") ? Number(it.h || 0.75) : it.type === "fridge" ? Number(it.h || 0.85) : it.type === "bed" ? 0.55 : it.type === "couch" || it.type === "lcouch" ? Number(it.seat || 0.42) : it.type === "car" ? 0.6 : it.type === "rug" ? 0 : it.z ? Math.max(...it.z) : 0.5;
      if (it.points) return it.type === "pendant" ? Number(it.drop || 1.6) : it.h != null && it.h !== "" ? Number(it.h) : 2.6;
      if (it.at) return it.type === "floor_lamp" ? Number(it.h || 1.55) * 0.5 : Number(it.at[2] || (it.type === "ceiling" ? 2.6 : 0));
      if (it.z) return (Number(it.z[0]) + Number(it.z[1])) / 2;
      if (it.from && it.from.length > 2) return Number(it.from[2]);
      return 0;
    }
    _toRoom(e) {
      if (this._drag && this._drag.prevZ != null) return this._toRoomPrev(e, this._drag.prevZ);
      const svg = this.shadowRoot.getElementById("plansvg");
      if (!svg) return null;
      const p = svg.createSVGPoint();
      p.x = e.clientX; p.y = e.clientY;
      const q = p.matrixTransform(svg.getScreenCTM().inverse());
      return [q.x, q.y];
    }
    _down(e) {
      if (this._mode !== "edit") return;
      // While choosing the area a light brightens, nothing else can be picked up or dragged until that is finished.
      if (this._litMode && this._sel != null) { const ps = this.shadowRoot.getElementById("plansvg"); if (!(ps && ps.contains(e.target))) { if (!(e.target.closest && e.target.closest("button,select,input,textarea,label"))) e.preventDefault(); return; } }
      if (this._litMode && this._sel != null && this.shadowRoot.getElementById("plansvg") && this.shadowRoot.getElementById("plansvg").contains(e.target)) {
        const p0 = this._toRoom(e);
        if (!p0) return;
        e.preventDefault();
        this._litDrag = { start: p0 };
        const mv = (ev) => {
          const q = this._toRoom(ev), d = this._litDrag, rm = this._edit.room;
          if (!q || !d) return;
          const W = Number(rm.size[0]), D = Number(rm.size[1]), cl = (v, m) => Math.max(0, Math.min(m, v));
          const a = [cl(snap(d.start[0]), W), cl(snap(d.start[1]), D)], b = [cl(snap(q[0]), W), cl(snap(q[1]), D)];
          rm.items[this._sel].lit = [r2(Math.min(a[0], b[0])), r2(Math.min(a[1], b[1])), r2(Math.max(a[0], b[0])), r2(Math.max(a[1], b[1]))];
          this._dirty = true; this._renderPlan(); this._renderPreviewOnly();
        };
        const up = () => {
          window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
          const it = this._edit.room.items[this._sel], L = it && it.lit;
          if (L && (L[2] - L[0] < 0.2 || L[3] - L[1] < 0.2)) { if (this._litDrag && this._litDrag.had) it.lit = this._litDrag.had; else delete it.lit; }
          this._litDrag = null; this._litMode = false;
          this._renderPlan(); this._renderPreviewOnly(); this._renderProps();
        };
        const itm = this._edit.room.items[this._sel];
        this._litDrag.had = Array.isArray(itm.lit) ? itm.lit.slice() : null;
        window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
        return;
      }
      const phd = e.target.closest && e.target.closest("[data-ph]");
      if (phd && this._edit && this.shadowRoot.getElementById("prev").contains(phd)) return this._prevHandleDown(e, phd);
      const icn = e.target.closest && e.target.closest("[data-icon]");
      if (icn && this._edit && this._sel != null && Number(icn.dataset.ix) === this._sel && this._v3box && this._v3box.contains(icn)) {
        // The selected light's icon: drag it (Shift for up and down) without moving the light.
        const it = this._edit.room.items[this._sel], pos = this._iconPos(it), p0 = this._toRoomPrev(e, pos[2]);
        if (!p0) return;
        e.preventDefault();
        this._drag = { i: this._sel, h: "iconmove", prev: true, z: pos[2], start: p0, orig: clone(it), o0: pos, moved: false, prevZ: pos[2] };
        window.addEventListener("pointermove", this._move); window.addEventListener("pointerup", this._up); window.addEventListener("pointercancel", this._up);
        return;
      }
      let pvIx = null;
      const pv = e.target.closest && e.target.closest("[data-ix]");
      if (pv && this._edit && this.shadowRoot.getElementById("prev").contains(pv)) pvIx = Number(pv.dataset.ix);
      else if (this._edit && this._is3d() && this._v3box && this._v3box.contains(e.target)) { const hit = this._r3.pick(e); if (hit && hit.kind === "item") pvIx = hit.ix; }
      if (pvIx != null) {
        // Pick an item up in the preview and drag it: the floor plan and the preview follow.
        const i = pvIx, it0 = this._edit.room.items[i];
        if (!it0) return;
        const z = this._refZ(it0), p0 = this._toRoomPrev(e, z);
        if (!p0) return;
        e.preventDefault();
        const changedSel = this._sel !== i;
        this._sel = i; this._selPt = null;
        this._drag = { i, h: null, pi: null, start: p0, orig: clone(it0), moved: false, prevZ: z };
        const rm0 = this._edit.room, pl = this._wallPlane(it0, Number(rm0.size[0]), Number(rm0.size[1])), pr = this._prevPt(e);
        if (e.shiftKey && pr) this._drag.vert = pr[1];
        else if (pl) { const h0 = this._wallHit(e, pl); if (h0) { this._drag.plane = pl; this._drag.s0 = h0; } }
        window.addEventListener("pointermove", this._move);
        window.addEventListener("pointerup", this._up);
        window.addEventListener("pointercancel", this._up);
        this._renderPlan();
        if (changedSel) { this._renderProps(); this._relightPrev(); }
        return;
      }
      const t = e.target.closest && e.target.closest("[data-i]");
      if (!t || !this.shadowRoot.getElementById("plansvg").contains(t)) return;
      e.preventDefault();
      const i = Number(t.dataset.i);
      const p = this._toRoom(e);
      if (!p) return;
      const changedSel = this._sel !== i;
      this._sel = i;
      this._selPt = t.dataset.p != null ? Number(t.dataset.p) : null;
      this._drag = { i, h: t.dataset.h || null, pi: this._selPt, start: p, orig: clone(this._edit.room.items[i]), moved: false };
      window.addEventListener("pointermove", this._move);
      window.addEventListener("pointerup", this._up);
      window.addEventListener("pointercancel", this._up);
      this._renderPlan();
      if (changedSel) { this._renderProps(); this._relightPrev(); }
    }
    // Preview drags that go up and down as well: along a wall (t, height), or straight up and down with Shift.
    _dragMove3d(e, d) {
      const rm = this._edit.room, W = Number(rm.size[0]), D = Number(rm.size[1]), H = Number(rm.height) || 2.7, o = d.orig, it = rm.items[d.i];
      const q5 = (v) => Math.round(v * 20) / 20;
      if (this._is3d() && this._r3 && d.plane && it.side && !Array.isArray(it.from) && it.z && !e.shiftKey) {
        // A wall light follows the mouse onto any wall: the room's walls and the faces of boxes (nib walls, benches).
        const hit = this._r3.pick(e, d.i);
        if (hit && hit.normal && Math.abs(hit.normal.y) < 0.3 && (hit.kind === "wall" || (hit.kind === "item" && (rm.items[hit.ix] || {}).type === "box"))) {
          const nrm = hit.normal, tgs = this._wallTargets(rm, 0.2);
          const want = Math.abs(nrm.z) >= Math.abs(nrm.x) ? (nrm.z > 0 ? "n" : "s") : (nrm.x > 0 ? "w" : "e");
          const tg = hit.kind === "wall" ? tgs.find((x) => x.pl == null && x.side === want) : tgs.find((x) => x.ix === hit.ix && x.side === want);
          if (tg) {
            const t = want === "n" || want === "s" ? hit.point.x : hit.point.z, hz = hit.point.y, h = o.z ? Math.abs(o.z[1] - o.z[0]) : 0.1;
            const before = JSON.stringify([it.side, it.pl, it.from, it.z]);
            this._fitWall(it, tg, t);
            const z0 = clamp(q5(hz - h / 2), 0, Math.max(0, H - h));
            it.z = [r2(z0), r2(z0 + h)];
            if (JSON.stringify([it.side, it.pl, it.from, it.z]) !== before) { d.moved = true; this._dirty = true; this._renderPlan(); this._renderPreviewOnly(); }
            d.orig = clone(it); const npl = this._wallPlane(it, W, D); d.plane = npl; d.s0 = this._wallHit(e, npl) || d.s0;
            return;
          }
        }
      }
      let dt = 0, dz = 0;
      if (d.plane) {
        const h = this._wallHit(e, d.plane);
        if (!h) return;
        dt = h[0] - d.s0[0]; dz = h[1] - d.s0[1];
      } else {
        const pr = this._prevPt(e);
        if (!pr || !this._zpx) return;
        dz = (d.vert - pr[1]) / this._zpx;
      }
      if (!d.moved && Math.hypot(dt, dz) < 0.04) return;
      d.moved = true;
      const lim = (a, b, lo, hi, v) => Math.max(lo - Math.min(a, b), Math.min(hi - Math.max(a, b), v));
      if (o.side && !Array.isArray(o.from)) {
        const len = o.side === "n" || o.side === "s" ? W : D;
        const t = d.plane ? q5(lim(Number(o.from), Number(o.to), 0, len, dt)) : 0, zz = o.z ? q5(lim(Number(o.z[0]), Number(o.z[1]), 0, H, dz)) : 0;
        it.from = r2(Number(o.from) + t); it.to = r2(Number(o.to) + t);
        if (o.z) it.z = [r2(Number(o.z[0]) + zz), r2(Number(o.z[1]) + zz)];
      } else if (Array.isArray(o.from) && Array.isArray(o.to)) {
        const k = d.plane ? (d.plane.ax === "x" ? 1 : 0) : -1, z0 = Number(o.from[2] || 0), z1 = Number(o.to[2] || 0), zz = q5(lim(z0, z1, 0, H, dz));
        const mv = (pt) => { const r = [pt[0], pt[1], r2(Number(pt[2] || 0) + zz)]; return r; };
        it.from = mv(o.from); it.to = mv(o.to);
        if (k >= 0) { const t = q5(lim(o.from[k], o.to[k], 0, k ? D : W, dt)); it.from[k] = r2(o.from[k] + t); it.to[k] = r2(o.to[k] + t); }
      } else if (o.at) {
        const z = clamp(q5(Number(o.at[2] || (o.type === "ceiling" ? 2.6 : 0)) + dz), 0, H);
        it.at = [o.at[0], o.at[1], r2(z)];
      } else if (o.points) {
        if (o.type === "pendant") it.drop = r2(clamp(q5(Number(o.drop || 1.6) + dz), 0.2, H));
        else it.h = r2(clamp(q5((o.h != null && o.h !== "" ? Number(o.h) : H - 0.02) + dz), 0, H));
      } else if (o.z) {
        const zz = q5(lim(Number(o.z[0]), Number(o.z[1]), 0, H, dz));
        it.z = [r2(Number(o.z[0]) + zz), r2(Number(o.z[1]) + zz)];
      } else return;
      this._dirty = true; this._renderPlan(); this._renderPreviewOnly();
    }
    _dragMove(e) {
      const d = this._drag;
      if (!d) return;
      if (d.h === "iconmove") {
        const rm = this._edit.room, W = Number(rm.size[0]), D = Number(rm.size[1]), H = Number(rm.height) || 2.7, it = rm.items[d.i];
        let z = d.o0 ? d.o0[2] : this._iconPos(it)[2], p;
        if (!d.o0) d.o0 = this._iconPos(it);
        let nx, ny;
        if (d.prev && this._r3 && this._r3.unprojectFree) {
          // Free drag in the preview: the icon follows the cursor like a flat sticker on the screen, so it can sit anywhere, floor included.
          const q = this._r3.unprojectFree(e, d.o0);
          if (!q) return;
          if (!d.moved && Math.hypot(q[0] - d.o0[0], q[1] - d.o0[1], q[2] - d.o0[2]) < 0.04) return;
          d.moved = true;
          nx = q[0]; ny = q[1]; z = clamp(q[2], 0, H);
        } else {
          p = d.prev ? this._toRoomPrev(e, z) : this._toRoom(e);
          if (!p) return;
          if (!d.moved && Math.hypot(p[0] - d.o0[0], p[1] - d.o0[1], z - d.o0[2]) < 0.04) return;
          d.moved = true;
          nx = snap(p[0]); ny = snap(p[1]);
        }
        it.iconAt = [r2(clamp(nx, 0, W)), r2(clamp(ny, 0, D)), r2(z)];
        this._dirty = true; this._renderPlan(); this._renderPreviewOnly();
        return;
      }
      if (d.plane || d.vert != null) return this._dragMove3d(e, d);
      const p = this._toRoom(e);
      if (!p) return;
      const rm = this._edit.room, W = Number(rm.size[0]), D = Number(rm.size[1]);
      const dx = p[0] - d.start[0], dy = p[1] - d.start[1];
      if (!d.moved && Math.hypot(dx, dy) < 0.04) return;
      d.moved = true;
      const o = d.orig, it = rm.items[d.i];
      if ((d.h === "sfrom" || d.h === "sto") && Array.isArray(o.from)) {
        const key = d.h === "sfrom" ? "from" : "to", prev = o[key];
        it[key] = [r2(clamp(snap(p[0]), 0, W)), r2(clamp(snap(p[1]), 0, D))].concat(prev.length > 2 ? [prev[2]] : []);
        this._dirty = true; this._renderPlan(); this._renderPreviewOnly();
        return;
      }
      if ((d.h === "wfrom" || d.h === "wto") && o.side) {
        const len = o.side === "n" || o.side === "s" ? W : D, t = o.side === "n" || o.side === "s" ? p[0] : p[1];
        it[d.h === "wfrom" ? "from" : "to"] = r2(clamp(snap(t), 0, len));
        this._dirty = true; this._renderPlan(); this._renderPreviewOnly();
        return;
      }
      if (d.h === "msize") {
        const cc = this._planCentre(o);
        if (!cc) return;
        it.size = monSnap((2 * Math.hypot(p[0] - cc[0], p[1] - cc[1])) / monWPerInch(o));
        this._dirty = true; this._renderPlan(); this._renderPreviewOnly();
        return;
      }
      if (d.h === "scale" || d.h === "iconscale") {
        const cc = this._planCentre(o);
        if (!cc) return;
        const ib = Array.isArray(o.iconAt) ? [Number(o.iconAt[0]), Number(o.iconAt[1])] : [cc[0], cc[1] - 0.3];
        const dist = d.h === "iconscale" ? Math.hypot(p[0] - ib[0], p[1] - ib[1]) : Math.hypot(p[0] - cc[0], p[1] - cc[1]);
        if (d.h === "scale") it.scale = Math.round(clamp(dist / 0.3, 0.3, 6) * 20) / 20;
        else it.iconSize = Math.round(clamp((dist - 0.04) / 0.13, 0.3, 6) * 20) / 20;
        this._dirty = true; this._renderPlan(); this._renderPreviewOnly();
        return;
      }
      if (o.x && o.y) {
        if (d.h === "se" && Number(o.rot)) {
          // Resizing a turned item: the opposite corner stays put, the size is measured along the item's own axes.
          const ra = (Number(o.rot) * Math.PI) / 180, co = Math.cos(ra), si = Math.sin(ra);
          const x0 = Math.min(...o.x), x1 = Math.max(...o.x), y0 = Math.min(...o.y), y1 = Math.max(...o.y), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
          const rot = (x, y) => [cx + (x - cx) * co - (y - cy) * si, cy + (x - cx) * si + (y - cy) * co];
          const F = rot(x0, y0), vx = p[0] - F[0], vy = p[1] - F[1];
          const w2 = Math.max(0.1, snap(vx * co + vy * si)), h2 = Math.max(0.1, snap(-vx * si + vy * co));
          const nc = [F[0] + (w2 / 2) * co - (h2 / 2) * si, F[1] + (w2 / 2) * si + (h2 / 2) * co];
          it.x = [r2(nc[0] - w2 / 2), r2(nc[0] + w2 / 2)];
          it.y = [r2(nc[1] - h2 / 2), r2(nc[1] + h2 / 2)];
        } else if (d.h === "se") {
          const x0 = Math.min(...o.x), y0 = Math.min(...o.y);
          it.x = [x0, r2(clamp(snap(p[0]), x0 + 0.1, W))];
          it.y = [y0, r2(clamp(snap(p[1]), y0 + 0.1, D))];
        } else {
          const x0 = Math.min(...o.x), x1 = Math.max(...o.x), y0 = Math.min(...o.y), y1 = Math.max(...o.y);
          const ddx = clamp(snap(dx), -x0, W - x1), ddy = clamp(snap(dy), -y0, D - y1);
          it.x = [r2(x0 + ddx), r2(x1 + ddx)];
          it.y = [r2(y0 + ddy), r2(y1 + ddy)];
        }
      } else if (o.side && o.from != null && !Array.isArray(o.from) && o.z && this._wallTargets(rm, Math.max(...o.z)).some((x) => x.pl != null)) {
        // Wall lights snap to the nearest wall: a room wall or the face of a box that stands taller than the light.
        let best = null, bd = 1e9;
        this._wallTargets(rm, Math.max(...o.z)).forEach((tg) => {
          const across = tg.side === "n" || tg.side === "s" ? p[1] : p[0], along = tg.side === "n" || tg.side === "s" ? p[0] : p[1];
          const ref = tg.pl != null ? tg.pl : { n: 0, s: D, w: 0, e: W }[tg.side];
          if (tg.pl != null && (along < tg.t0 - 0.15 || along > tg.t1 + 0.15)) return;
          // The light sits on the room side of its wall: a "n" wall faces south, so it is below its plane
          const side = tg.pl != null ? (tg.side === "n" ? across - ref : tg.side === "s" ? ref - across : tg.side === "w" ? across - ref : ref - across) : Math.abs(across - ref);
          const dist = tg.pl != null ? (side < -0.05 ? 1e8 + Math.abs(side) : Math.abs(side)) : Math.abs(across - ref);
          if (dist < bd) { bd = dist; best = [tg, along]; }
        });
        if (best) this._fitWall(it, best[0], snap(best[1]));
      } else if (o.side && o.from != null) {
        const dist = { n: p[1], s: D - p[1], w: p[0], e: W - p[0] };
        const side = Object.keys(dist).reduce((a, b) => (dist[a] <= dist[b] ? a : b));
        const len = side === "n" || side === "s" ? W : D;
        const L = Math.min(Math.abs(o.to - o.from), len);
        const t = side === "n" || side === "s" ? p[0] : p[1];
        const from = r2(clamp(snap(t - L / 2), 0, len - L));
        it.side = side; it.from = from; it.to = r2(from + L);
      } else if (o.points && d.pi == null && d.h !== "dl") {
        // Moving the whole fitting (picked up in the preview): every point moves together.
        const xs = o.points.map((q) => q[0]), ys = o.points.map((q) => q[1]);
        const ddx = clamp(snap(dx), -Math.min(...xs), W - Math.max(...xs)), ddy = clamp(snap(dy), -Math.min(...ys), D - Math.max(...ys));
        it.points = o.points.map((q) => [r2(q[0] + ddx), r2(q[1] + ddy)]);
      } else if (o.points && d.pi != null && d.h === "dl") {
        const c = o.points[d.pi];
        it.size = Math.round(clamp(Math.hypot(p[0] - c[0], p[1] - c[1]) / 0.092, 0.4, 5) * 10) / 10;
      } else if (o.points && d.pi != null) {
        it.points[d.pi] = [r2(clamp(snap(p[0]), 0, W)), r2(clamp(snap(p[1]), 0, D))];
      } else if (o.from && o.to && Array.isArray(o.from)) {
        const minx = Math.min(o.from[0], o.to[0]), maxx = Math.max(o.from[0], o.to[0]), miny = Math.min(o.from[1], o.to[1]), maxy = Math.max(o.from[1], o.to[1]);
        const ddx = clamp(snap(dx), -minx, W - maxx), ddy = clamp(snap(dy), -miny, D - maxy);
        it.from = [r2(o.from[0] + ddx), r2(o.from[1] + ddy), o.from[2]];
        it.to = [r2(o.to[0] + ddx), r2(o.to[1] + ddy), o.to[2]];
      } else if (o.at) {
        const bx = d.prevZ != null ? o.at[0] + dx : p[0], by = d.prevZ != null ? o.at[1] + dy : p[1];
        it.at = [r2(clamp(snap(bx), 0, W)), r2(clamp(snap(by), 0, D))].concat(o.at.length > 2 ? [o.at[2]] : []);
        this._sitOnTop(it, d.i);
      }
      this._dirty = true;
      this._renderPlan();
      this._renderPreviewOnly();
    }
    _dragEnd() {
      window.removeEventListener("pointermove", this._move);
      window.removeEventListener("pointerup", this._up);
      window.removeEventListener("pointercancel", this._up);
      if (this._drag) { this._drag = null; this._renderProps(); }
    }

    // ---------- Events ----------
    _click(e) {
      const b = e.target.closest && e.target.closest("[data-a]");
      if (!b) return;
      const a = b.dataset.a, rm = this._edit && this._edit.room;
      switch (a) {
        case "new": return this._startEdit(null);
        case "settings": return this._openSettings();
        case "edit": return this._startEdit(b.dataset.id);
        case "add": return this._openAdd(b.dataset.id);
        case "import": return this._import();
        case "back":
          if (this._dirty && !confirm("Leave without saving your changes?")) return;
          this._mode = "list"; this._edit = null; return this._render();
        case "save": return this._save();
        case "delroom": return this._deleteRoom();
        case "pick-open": this._pick = true; return this._renderPick();
        case "pick-close": if (e && e.target && e.target.closest && e.target.closest(".dlg") && !e.target.closest("button")) return; this._pick = false; return this._renderPick();
        case "additem": {
          const t = b.dataset.t, cat = CATALOGUE[t];
          const it = { type: t, ...cat.make(Number(rm.size[0]), Number(rm.size[1])) };
          this._sitOnTop(it, rm.items.length);
          this._pick = false; this._renderPick();
          rm.items.push(it);
          this._sel = rm.items.length - 1; this._selPt = null; this._dirty = true;
          this._renderPlan(); this._renderPreviewOnly(); this._renderProps();
          return;
        }
        case "icondetach": { const it = rm.items[this._sel], pos = this._iconPos(it); it.iconAt = [r2(pos[0]), r2(pos[1]), r2(Math.min(Number(rm.height) || 2.7, pos[2] + 0.5))]; this._dirty = true; this._renderPlan(); this._renderPreviewOnly(); return this._renderProps(); }
        case "iconreset": { delete rm.items[this._sel].iconAt; this._dirty = true; this._renderPlan(); this._renderPreviewOnly(); return this._renderProps(); }
        case "ptab": this._pickTab = b.dataset.t; return this._renderPick();
        case "pcat": this._pickCat = b.dataset.c; return this._renderPick();
        case "addmodel": {
          const m = (this._models || []).find((x) => x.id === b.dataset.m);
          if (!m) return;
          const W = Number(rm.size[0]), D = Number(rm.size[1]), RH = Number(rm.height || 2.7), k = Math.min(1, (W - 0.1) / m.w, (D - 0.1) / m.d);
          const w = r2(m.w * k), d = r2(m.d * k), h = r2(m.h * k), cx = W / 2, cy = D / 2;
          const it = { type: "model", model: m.id, name: m.name, x: [r2(cx - w / 2), r2(cx + w / 2)], y: [r2(cy - d / 2), r2(cy + d / 2)], h, z0: /ceiling|fan/i.test(m.id) ? r2(Math.max(0, RH - h)) : 0, facing: "s" };
          rm.items.push(it);
          this._sel = rm.items.length - 1; this._selPt = null; this._dirty = true;
          this._renderPlan(); this._renderPreviewOnly(); this._renderProps();
          return;
        }
        case "colreset": { const it = rm.items[this._sel]; delete it.colors; this._dirty = true; this._renderPreviewOnly(); return this._renderProps(); }
        case "sel": this._sel = Number(b.dataset.k); this._selPt = null; this._renderPlan(); this._renderPreviewOnly(); return this._renderProps();
        case "desel": this._sel = null; this._selPt = null; this._renderPlan(); this._renderPreviewOnly(); return this._renderProps();
        case "rot": return this._rotate(this._sel);
        case "rot45": return this._rotate(this._sel, 45);
        case "litpick": this._litMode = !this._litMode; this._renderPlan(); try { if (this._r3 && this._v3box) this._handles3d(); } catch (_) {} return this._renderProps();
        case "addmedia": { const it = rm.items[this._sel]; it.media = (it.media || []).concat([""]); this._dirty = true; return this._renderProps(); }
        case "delmedia": { const it = rm.items[this._sel]; it.media.splice(Number(b.dataset.k), 1); if (!it.media.length) delete it.media; this._dirty = true; this._renderPlan(); this._renderPreviewOnly(); return this._renderProps(); }
        case "addbulb": { const it = rm.items[this._sel]; it.entities = (it.entities || []).concat([""]); this._dirty = true; return this._renderProps(); }
        case "delbulb": { const it = rm.items[this._sel]; it.entities.splice(Number(b.dataset.k), 1); if (!it.entities.length) delete it.entities; this._dirty = true; this._renderPlan(); this._renderPreviewOnly(); return this._renderProps(); }
        case "tintclear": delete rm.items[this._sel].tint; this._dirty = true; this._renderPlan(); this._renderPreviewOnly(); return this._renderProps();
        case "litclear": delete rm.items[this._sel].lit; this._litMode = false; this._dirty = true; this._renderPlan(); this._renderPreviewOnly(); return this._renderProps();
        case "dup": {
          const c = clone(rm.items[this._sel]);
          const sh = (arr) => arr && arr.map((v, k) => (k < 2 ? r2(v + 0.2) : v));
          if (c.x) { c.x = c.x.map((v) => r2(v + 0.2)); c.y = c.y.map((v) => r2(v + 0.2)); }
          if (c.at) c.at = sh(c.at);
          if (c.points) c.points = c.points.map(sh);
          if (c.from && Array.isArray(c.from)) { c.from = sh(c.from); c.to = sh(c.to); }
          rm.items.push(c); this._sel = rm.items.length - 1; this._dirty = true;
          this._renderPlan(); this._renderPreviewOnly(); return this._renderProps();
        }
        case "delitem": rm.items.splice(this._sel, 1); this._sel = null; this._dirty = true; this._renderPlan(); this._renderPreviewOnly(); return this._renderProps();
        case "addpt": { const it = rm.items[this._sel]; const W = Number(rm.size[0]), D = Number(rm.size[1]); it.points.push([r2(W / 2), r2(D / 2)]); this._dirty = true; this._renderPlan(); this._renderPreviewOnly(); return this._renderProps(); }
        case "delpt": { const it = rm.items[this._sel]; if (it.points.length > 1) it.points.splice(Number(b.dataset.k), 1); this._dirty = true; this._renderPlan(); this._renderPreviewOnly(); return this._renderProps(); }
        case "addseg": {
          const s = b.dataset.s, segs = rm.sides[s], last = segs[segs.length - 1];
          const mid = r2((last[0] + last[1]) / 2);
          segs.splice(segs.length - 1, 1, [last[0], mid, last[2]], [mid, last[1], last[2] === "wall" ? "open" : "wall"]);
          this._dirty = true; return this._renderEditor();
        }
        case "delseg": {
          const s = b.dataset.s, k = Number(b.dataset.k), segs = rm.sides[s];
          if (segs.length <= 1) { segs[0] = [0, this._len(s), segs[0][2] === "wall" ? "open" : "wall"]; }
          else { const gone = segs.splice(k, 1)[0]; if (k > 0) segs[k - 1][1] = gone[1]; else segs[0][0] = gone[0]; }
          this._dirty = true; return this._renderEditor();
        }
        case "addopen": rm.openings.push({ side: "n", from: 0.5, to: Math.min(1.7, this._len("n")), sill: 0.9, head: 2.1, kind: "window" }); this._dirty = true; return this._renderEditor();
        case "addblind": { const op = rm.openings[Number(b.dataset.k)]; op.blinds = op.blinds || []; const sheer = op.blinds.length % 2 === 0; op.blinds.push({ type: sheer ? "sheer" : "blockout", layer: sheer ? 1 : 2, from: 0, to: 1 }); this._dirty = true; return this._renderEditor(); }
        case "delblind": { const [k, j] = b.dataset.k.split(".").map(Number); const op = rm.openings[k]; op.blinds.splice(j, 1); if (!op.blinds.length) delete op.blinds; this._dirty = true; return this._renderEditor(); }
        case "delopen": rm.openings.splice(Number(b.dataset.k), 1); this._dirty = true; return this._renderEditor();
        case "addextra": {
          const v = (this.shadowRoot.getElementById("newextra").value || "").trim();
          if (v && !rm.extra.includes(v)) { rm.extra.push(v); this._dirty = true; this._renderEditor(); }
          return;
        }
        case "delextra": rm.extra.splice(Number(b.dataset.k), 1); this._dirty = true; return this._renderEditor();
        case "dlg-close": this._dialog = null; return this._renderDialog();
        case "dlg-add": return this._doAdd();
        case "dlg-open": { const u = this._dialog.openPath; this._dialog = null; this._renderDialog(); history.pushState(null, "", u); window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } })); return; }
      }
    }

    _glassRows(op, i) {
      const esc = this.HR.esc;
      let h = "";
      if (op.kind !== "door" && op.kind !== "pocket") {
        const sliding = op.kind === "slider" || op.kind === "screen";
        const n = Number(op.panels) || 0;
        h += `<div class="row sub"><label class="inl">Glass panels <select data-room="open" data-k="${i}.panels">${[["", sliding ? "Two (split)" : "One"], ...[1, 2, 3, 4, 5, 6].map((k) => [String(k), k + " equal"])].map(([k, v]) => `<option value="${k}" ${String(op.panels || "") === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>`;
        if (sliding) {
          const np = n || 2;
          h += `<label class="inl">Panel that slides <select data-room="open" data-k="${i}.moving">${Array.from({ length: np }, (_, k) => k + 1).map((k) => `<option value="${k}" ${(Number(op.moving) || 1) === k ? "selected" : ""}>${k === 1 ? "1st from the west or north end" : k === np ? "Last (east or south end)" : "Number " + k}</option>`).join("")}</select></label>`;
        }
        h += "</div>";
      }
      // Blinds are placed by glass panel: "from panel 1 to panel 2". (Stored as fractions of the opening's width.)
      const np = Math.max(1, Number(op.panels) || (op.kind === "slider" || op.kind === "screen" ? 2 : 1));
      const psel = (j, f, val) => `<select data-room="blind" data-k="${i}.${j}.${f}">${Array.from({ length: np }, (_, k) => k + 1).map((k) => `<option value="${k}" ${k === val ? "selected" : ""}>${np === 1 ? "The whole opening" : "Panel " + k}</option>`).join("")}</select>`;
      (op.blinds || []).forEach((bl, j) => {
        h += `<div class="blind"><div class="row"><input list="covers" data-room="blind" data-k="${i}.${j}.entity" value="${esc(bl.entity || "")}" placeholder="Blind (cover entity)" title="${esc(bl.entity || "")}"><button data-a="delblind" data-k="${i}.${j}" title="Remove blind">✕</button></div>
          <div class="row"><select data-room="blind" data-k="${i}.${j}.type"><option value="sheer" ${bl.type === "sheer" ? "selected" : ""}>Sheer</option><option value="blockout" ${bl.type !== "sheer" ? "selected" : ""}>Blockout</option></select>
          <select data-room="blind" data-k="${i}.${j}.layer" title="Layer 1 sits against the glass">${[1, 2, 3, 4].map((k) => `<option value="${k}" ${(Number(bl.layer) || j + 1) === k ? "selected" : ""}>${k === 1 ? "Layer 1 (glass)" : "Layer " + k}</option>`).join("")}</select>
          <span class="lbl">covers</span>${psel(j, "pfrom", Math.min(np, Math.max(1, Math.round((Number(bl.from) || 0) * np) + 1)))}${np > 1 ? `<span class="lbl">to</span>${psel(j, "pto", Math.min(np, Math.max(1, Math.round((bl.to == null ? 1 : Number(bl.to)) * np))))}` : ""}</div></div>`;
      });
      if (op.kind !== "door") h += `<div class="row sub"><button data-a="addblind" data-k="${i}">+ Add a roller blind</button></div>${(op.blinds || []).length ? `<div class="hint sub">Panels are counted from the west or north end. Blinds can overlap; layer 1 sits against the glass.</div>` : ""}`;
      return h;
    }

    _change(e) {
      const t = e.target;
      if (t.dataset.dlg) return this._dlgChange(t);
      if (!this._edit) return;
      const rm = this._edit.room;
      if (t.dataset.lit != null && this._sel != null) {
        const it = rm.items[this._sel], i = Number(t.dataset.lit);
        if (!Array.isArray(it.lit) || it.lit.length !== 4) return;
        const lim = i % 2 === 0 ? Number(rm.size[0]) : Number(rm.size[1]);
        it.lit[i] = r2(clamp(Number(t.value) || 0, 0, lim));
        this._dirty = true; this._renderPlan(); this._renderPreviewOnly();
        return;
      }
      if (t.dataset.colmode != null && this._sel != null) {
        const it = rm.items[this._sel];
        if (t.value === "manual") it.tint = /^#[0-9a-f]{6}$/i.test(it.tint || "") ? it.tint : "#ffd9a0"; else delete it.tint;
        this._dirty = true; this._renderPlan(); this._renderPreviewOnly(); this._renderProps();
        return;
      }
      if (t.dataset.iconSel != null && this._sel != null) {
        const it = rm.items[this._sel];
        if (t.value === "__mdi__") { it.icon = "mdi:lightbulb"; this._loadIconPicker(); }
        else if (t.value === "none" || t.value === "disc") delete it.icon;
        else it.icon = t.value;
        this._dirty = true; this._renderPlan(); this._renderPreviewOnly(); this._renderProps();
        return;
      }
      if (t.dataset.fit != null && this._sel != null) {
        const it = rm.items[this._sel], tg = this._wallTargets(rm, 0.2)[Number(t.value)];
        if (tg) { this._fitWall(it, tg, null); this._dirty = true; this._renderPlan(); this._renderPreviewOnly(); this._renderProps(); }
        return;
      }
      if (t.dataset.item != null && this._sel != null) {
        const it = rm.items[this._sel];
        if (t.dataset.item === "side") delete it.pl;
        let v = t.type === "number" ? (t.value === "" ? null : Number(t.value)) : t.value;
        if (t.dataset.item === "entity" || t.dataset.item === "name") v = v.trim() || null;
        if (t.dataset.item === "size" && v != null) v = Number(v);
        if (v == null) { const ks = t.dataset.item.split("."); if (ks.length === 1) delete it[ks[0]]; } else setPath(it, t.dataset.item, v);
        this._dirty = true;
        this._renderPlan(); this._renderPreviewOnly();
        if (t.dataset.item === "entity" || t.dataset.item === "tint") this._renderProps();
        return;
      }
      const r = t.dataset.room;
      if (!r) return;
      if (r === "seg") {
        const [k, idx] = t.dataset.k.split(".").map(Number);
        const segs = rm.sides[t.dataset.s];
        segs[k][idx] = idx === 2 ? t.value : r2(clamp(Number(t.value), 0, this._len(t.dataset.s)));
      } else if (r === "open") {
        const [k, f] = t.dataset.k.split(".");
        if (f === "swing") { if (t.value) rm.openings[Number(k)].swing = t.value; else delete rm.openings[Number(k)].swing; }
        else if (f === "hinge") { if (t.value) rm.openings[Number(k)].hinge = t.value; else delete rm.openings[Number(k)].hinge; }
        else if (f === "entity") { const v = t.value.trim(); if (v) rm.openings[Number(k)].entity = v; else delete rm.openings[Number(k)].entity; }
        else if (f === "panels" || f === "moving") {
          const op = rm.openings[Number(k)];
          if (t.value) op[f] = Number(t.value); else delete op[f];
          if (f === "panels") { delete op.split; if (op.moving && op.moving > (op.panels || 2)) op.moving = op.panels || 2; this._dirty = true; return this._renderEditor(); }
        }
        else {
          rm.openings[Number(k)][f] = t.tagName === "SELECT" ? t.value : Number(t.value);
          if (f === "kind") { this._dirty = true; return this._renderEditor(); }
        }
      } else if (r === "blind") {
        const [k, j, f] = t.dataset.k.split(".");
        const bl = rm.openings[Number(k)].blinds[Number(j)];
        if (f === "entity") { const v = t.value.trim(); if (v) bl.entity = v; else delete bl.entity; }
        else if (f === "type") bl.type = t.value;
        else if (f === "pfrom" || f === "pto") {
          const op = rm.openings[Number(k)], np = Math.max(1, Number(op.panels) || (op.kind === "slider" || op.kind === "screen" ? 2 : 1));
          let a = Math.round((Number(bl.from) || 0) * np) + 1, z = Math.round((bl.to == null ? 1 : Number(bl.to)) * np);
          if (f === "pfrom") { a = Number(t.value); if (z < a) z = a; } else { z = Number(t.value); if (a > z) a = z; }
          bl.from = Math.round(((a - 1) / np) * 10000) / 10000; bl.to = Math.round((z / np) * 10000) / 10000;
          this._dirty = true; return this._renderEditor();
        }
        else bl[f] = f === "layer" ? Number(t.value) : Math.round(Number(t.value) * 10000) / 10000;
      } else if (r === "outdoor") {
        rm.outdoor = t.checked || undefined;
      } else if (r === "daylight") {
        rm.daylight = t.checked ? undefined : false;
      } else if (r === "weather") {
        rm.weather = t.value.trim() || undefined;
      } else if (r === "size.0" || r === "size.1") {
        const oldW = Number(rm.size[0]), oldD = Number(rm.size[1]);
        setPath(rm, r, Math.max(0.5, r2(Number(t.value) || 0.5)));
        const fix = (s, oldLen) => { const segs = rm.sides[s]; const last = segs[segs.length - 1]; if (Math.abs(last[1] - oldLen) < 0.01) last[1] = this._len(s); };
        if (r === "size.0") { fix("n", oldW); fix("s", oldW); } else { fix("e", oldD); fix("w", oldD); }
        this._dirty = true;
        return this._renderEditor();
      } else if (r === "height") {
        rm.height = Number(t.value) || 2.7;
      } else if (r === "az" || r === "elev") {
        const v = Number(t.value), def = r === "az" ? 45 : 28;
        if (!v || v === def) delete rm[r]; else rm[r] = v;
      } else if (r === "area") {
        if (t.value) rm.area = t.value; else delete rm.area;
      } else {
        rm[r] = t.value;
      }
      this._dirty = true;
      if (r === "name") this.shadowRoot.querySelector(".bar .ttl").textContent = rm.name;
      this._renderPlan(); this._renderPreviewOnly();
    }

    // Turn the selected item a quarter turn clockwise (seen from above, north at the top).
    // How high is the top of whatever furniture is under this point? (0 = bare floor)
    _surfaceZ(x, y, skip) {
      let z = 0;
      (this._edit.room.items || []).forEach((o, i) => {
        if (i === skip || !o.x || !o.y || o.type === "rug" || o.type === "car") return;
        const x0 = Math.min(...o.x), x1 = Math.max(...o.x), y0 = Math.min(...o.y), y1 = Math.max(...o.y), a = ((Number(o.rot) || 0) * Math.PI) / 180;
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, dx = x - cx, dy = y - cy;
        const lx = cx + dx * Math.cos(-a) - dy * Math.sin(-a), ly = cy + dx * Math.sin(-a) + dy * Math.cos(-a);
        if (lx < x0 || lx > x1 || ly < y0 || ly > y1) return;
        if (o.type === "lcouch" || o.type === "ldesk") { const d = Number(o.arm || (o.type === "ldesk" ? 0.7 : 0.9)), cn = o.corner || "nw", u = cn[1] === "w" ? lx - x0 : x1 - lx, v = cn[0] === "n" ? ly - y0 : y1 - ly; if (u > d && v > d) return; }
        const top = (o.type === "table" || o.type === "ldesk") ? Number(o.h || 0.75) : o.type === "fridge" ? Number(o.h || 0.85) : o.type === "bed" ? 0.55 : (o.type === "couch" || o.type === "lcouch") ? Number(o.seat || 0.42) : o.z ? Math.max(...o.z) : 0.9;
        z = Math.max(z, top);
      });
      return r2(z);
    }
    // Small things (lamps, plants, the water feature) rest on the furniture they are put on.
    _sitOnTop(it, skip) {
      if (!it.at || !SITS.includes(it.type)) return;
      const z = this._surfaceZ(it.at[0], it.at[1], skip);
      if (z > 0) it.at = [it.at[0], it.at[1], z];
      else if (it.type !== "table_lamp" && it.at.length > 2) it.at = [it.at[0], it.at[1]];
    }
    _rotate(i, deg) {
      const rm = this._edit.room, it = rm.items[i];
      if (!it) return;
      const W = Number(rm.size[0]), D = Number(rm.size[1]);
      const cw = { n: "e", e: "s", s: "w", w: "n" };
      if (it.type === "monitor") { it.yaw = ((((Number(it.yaw) || 0) + (deg || 90)) % 360) + 360) % 360; this._dirty = true; this._renderPlan(); this._renderPreviewOnly(); this._renderProps(); return; }
      if (it.x && it.y && deg === 45) {
        // A 45 degree step: the item keeps its box and turns on the spot; every second step is a full 90 degree turn.
        if ((Number(it.rot) || 0) === 45) { delete it.rot; return this._rotate(i, 90); }
        it.rot = 45; this._dirty = true; this._renderPlan(); this._renderPreviewOnly(); this._renderProps(); return;
      }
      if (it.x && it.y) {
        const x0 = Math.min(...it.x), x1 = Math.max(...it.x), y0 = Math.min(...it.y), y1 = Math.max(...it.y);
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = x1 - x0, h = y1 - y0;
        const nw = Math.min(h, W), nh = Math.min(w, D);
        const nx0 = clamp(cx - nw / 2, 0, W - nw), ny0 = clamp(cy - nh / 2, 0, D - nh);
        it.x = [r2(nx0), r2(nx0 + nw)];
        it.y = [r2(ny0), r2(ny0 + nh)];
        if (it.back) it.back = cw[it.back];
        if (it.corner) it.corner = { nw: "ne", ne: "se", se: "sw", sw: "nw" }[it.corner];
        if (it.head) it.head = cw[it.head];
        if (it.front) it.front = cw[it.front];
        if (it.facing) it.facing = cw[it.facing];
      } else if (Array.isArray(it.from) && Array.isArray(it.to)) {
        // A free strip turns about its middle.
        const a = ((deg || 90) * Math.PI) / 180, cx = (it.from[0] + it.to[0]) / 2, cy = (it.from[1] + it.to[1]) / 2;
        const turn = (q) => { const dx = q[0] - cx, dy = q[1] - cy; return [r2(clamp(cx + dx * Math.cos(a) - dy * Math.sin(a), 0, W)), r2(clamp(cy + dx * Math.sin(a) + dy * Math.cos(a), 0, D))].concat(q.length > 2 ? [q[2]] : []); };
        it.from = turn(it.from); it.to = turn(it.to);
      } else if (it.side && it.from != null) {
        delete it.pl;
        const side = cw[it.side];
        const len = side === "n" || side === "s" ? W : D;
        const L = Math.min(Math.abs(it.to - it.from), len);
        const oldLen = it.side === "n" || it.side === "s" ? W : D;
        const frac = oldLen > L ? (Math.min(it.from, it.to) / (oldLen - L)) : 0;
        const from = r2(clamp(frac * (len - L), 0, len - L));
        it.side = side; it.from = from; it.to = r2(from + L);
      } else return;
      this._dirty = true;
      this._renderPlan(); this._renderPreviewOnly(); this._renderProps();
    }

    async _save() {
      const rm = this._edit.room;
      if (!rm.name || !rm.name.trim()) { this._toast("Give the room a name first"); return; }
      let id = this._edit.id;
      if (!id) {
        const rooms = this.HR.getRooms();
        id = slug(rm.name);
        let n = 2;
        while (rooms[id]) id = `${slug(rm.name)}_${n++}`;
      }
      const clean = clone(rm);
      (clean.items || []).forEach((it) => { Object.keys(it).forEach((k) => { if (it[k] == null || k.startsWith("_")) delete it[k]; }); if (Array.isArray(it.entities)) { it.entities = it.entities.map((e) => String(e || "").trim()).filter(Boolean); if (!it.entities.length) delete it.entities; } if (Array.isArray(it.media)) { it.media = it.media.map((e) => String(e || "").trim()).filter(Boolean); if (!it.media.length) delete it.media; } });
      try {
        await this._hass.callWS({ type: "ha_rooms/save", room_id: id, room: clean });
        this._edit.id = id; this._edit.isNew = false; this._dirty = false;
        this._toast(`Saved ${rm.name}`);
        this._renderEditor();
      } catch (err) { this._toast(`Couldn't save: ${err.message || err.code || err}`); }
    }

    async _deleteRoom() {
      const rm = this._edit.room;
      if (!confirm(`Delete ${rm.name}? Cards that show it will say the room is missing.`)) return;
      try {
        await this._hass.callWS({ type: "ha_rooms/delete", room_id: this._edit.id });
        this._toast(`Deleted ${rm.name}`);
        this._mode = "list"; this._edit = null; this._render();
      } catch (err) { this._toast(`Couldn't delete: ${err.message || err}`); }
    }

    async _import() {
      const list = this._legacyRooms();
      try {
        for (const [id, room] of list) await this._hass.callWS({ type: "ha_rooms/save", room_id: slug(id), room: HaRoomsPanel.upgrade(clone(room)) });
        this._toast(`Imported ${list.length} room${list.length > 1 ? "s" : ""}`);
      } catch (err) { this._toast(`Import failed: ${err.message || err}`); }
    }

    _toast(message) { this.dispatchEvent(new CustomEvent("hass-notification", { detail: { message }, bubbles: true, composed: true })); }

    // ---------- Add to dashboard ----------
    async _openAdd(roomId) {
      this._dialog = { roomId, loading: true };
      this._renderDialog();
      try {
        const list = await this._hass.callWS({ type: "lovelace/dashboards/list" });
        const dashes = [{ url_path: "", title: "Overview (default)" }].concat(list.filter((d) => d.mode === "storage").map((d) => ({ url_path: d.url_path, title: d.title })));
        Object.assign(this._dialog, { loading: false, dashes, dash: null, views: null });
      } catch (err) { Object.assign(this._dialog, { loading: false, error: `Couldn't list dashboards: ${err.message || err}` }); }
      this._renderDialog();
    }
    async _dlgChange(t) {
      const d = this._dialog;
      if (t.dataset.dlg === "dash") {
        d.dash = t.value === "__none" ? null : t.value; d.config = null; d.error = null; d.view = null; d.section = "new"; d.done = false;
        if (d.dash != null) {
          try {
            const cfg = await this._hass.callWS({ type: "lovelace/config", url_path: d.dash || null });
            if (cfg.strategy) d.error = "This dashboard builds itself automatically. Open it, choose Edit, then Take control, and try again.";
            else { d.config = cfg; d.view = 0; }
          } catch (err) { d.error = d.dash ? `Couldn't open that dashboard: ${err.message || err}` : "The default dashboard builds itself automatically. Open it, choose Edit, then Take control, and try again."; }
        }
      } else if (t.dataset.dlg === "view") { d.view = Number(t.value); d.section = "new"; }
      else if (t.dataset.dlg === "section") d.section = t.value;
      this._renderDialog();
    }
    _dialogHtml() {
      const d = this._dialog;
      if (!d) return `<div id="dlg"></div>`;
      const esc = this.HR.esc, room = this.HR.getRooms()[d.roomId] || { name: d.roomId };
      let body = "";
      if (d.loading) body = `<div class="empty">Loading dashboards…</div>`;
      else if (d.done) body = `<div class="ok">Added ${esc(room.name)}.</div><div class="acts"><button class="pri" data-a="dlg-open">Open the dashboard</button><button data-a="dlg-close">Close</button></div>`;
      else {
        body = `<label class="f">Dashboard<select data-dlg="dash"><option value="__none">Choose…</option>${(d.dashes || []).map((x) => `<option value="${esc(x.url_path)}" ${d.dash === x.url_path ? "selected" : ""}>${esc(x.title)}</option>`).join("")}</select></label>`;
        if (d.config) {
          const views = d.config.views || [];
          body += `<label class="f">View<select data-dlg="view">${views.map((v, i) => `<option value="${i}" ${d.view === i ? "selected" : ""}>${esc(v.title || v.path || `View ${i + 1}`)}</option>`).join("")}</select></label>`;
          const v = views[d.view];
          if (v && (v.type === "sections" || v.sections)) {
            const secs = (v.sections || []).map((s, i) => { const h = (s.cards || []).find((c) => c.type === "heading"); return [i, (h && h.heading) || s.title || `Section ${i + 1}`]; });
            body += `<label class="f">Where<select data-dlg="section"><option value="new">In a new section at the end</option>${secs.map(([i, n]) => `<option value="${i}" ${String(d.section) === String(i) ? "selected" : ""}>At the bottom of “${esc(n)}”</option>`).join("")}</select></label>`;
          } else if (v && v.type === "panel") body += `<div class="err">That view shows a single card. Pick another view.</div>`;
        }
        if (d.error) body += `<div class="err">${esc(d.error)}</div>`;
        body += `<div class="acts"><button class="pri" data-a="dlg-add" ${d.config ? "" : "disabled"}>Add</button><button data-a="dlg-close">Cancel</button></div>`;
      }
      return `<div id="dlg"><div class="ov"><div class="dlg"><h2>Add ${esc(room.name)} to a dashboard</h2>${body}</div></div></div>`;
    }
    // The "Add to the room" side panel: lights and switches, or the furniture library (search, categories, picture tiles).
    async _loadModels() {
      if (this._models || this._modelsLoading) return;
      this._modelsLoading = true;
      try { this._models = await (await fetch("/ha_rooms_static/models/index.json")).json(); } catch (_) { this._models = []; }
      this._modelsLoading = false;
      if (this._pick) this._renderPick();
      if (this._sel != null && this._edit && (this._edit.room.items[this._sel] || {}).type === "model") this._renderProps();
    }
    _pickGridHtml() {
      const esc = this.HR.esc, tab = this._pickTab || "things";
      if (tab === "things") {
        const grp = (title, keys) => `<div class="lbl">${title}</div><div class="pal">${keys.map((k) => `<button data-a="additem" data-t="${k}"><ha-icon icon="${CATALOGUE[k].icon}"></ha-icon>${CATALOGUE[k].label}</button>`).join("")}</div>`;
        return grp("Lights", LIGHT_SHOW) + grp("Switches", SWITCH_KEYS) + grp("Basic shapes", FURN_KEYS.filter((k) => k !== "model"));
      }
      if (!this._models) return `<div class="hint">Loading the furniture…</div>`;
      const q = (this._pickQ || "").trim().toLowerCase(), cat = this._pickCat || "";
      const list = this._models.filter((m) => (!cat || m.cat === cat) && (!q || m.name.toLowerCase().includes(q) || m.cat.toLowerCase().includes(q)));
      if (!list.length) return `<div class="hint">Nothing matches.</div>`;
      return `<div class="dgrid">${list.map((m) => `<button class="tile" data-a="addmodel" data-m="${esc(m.id)}" title="${esc(m.name)}"><img loading="lazy" src="/ha_rooms_static/models/thumbs/${esc(m.id.split("/")[1])}.png" alt=""><span>${esc(m.name)}</span></button>`).join("")}</div>`;
    }
    _pickHtml() {
      if (!this._pick) return `<div id="pick"></div>`;
      const tab = this._pickTab || "things";
      if (tab === "furniture" && !this._models) this._loadModels();
      const cats = this._models ? [...new Set(this._models.map((m) => m.cat))].sort() : [];
      return `<div id="pick"><aside class="drawer"><div class="dhead"><h2>Add to the room</h2><button class="icon" data-a="pick-close" title="Close">✕</button></div>
        <div class="tabs"><button data-a="ptab" data-t="things" class="${tab === "things" ? "pri" : ""}">Lights and shapes</button><button data-a="ptab" data-t="furniture" class="${tab === "furniture" ? "pri" : ""}">Furniture library</button></div>
        ${tab === "furniture" ? `<input type="search" class="psearch" data-pq placeholder="Search furniture (sofa, bed, lamp…)" value="${this.HR.esc(this._pickQ || "")}"><div class="chips"><button data-a="pcat" data-c="" class="${this._pickCat ? "" : "pri"}">All</button>${cats.map((c) => `<button data-a="pcat" data-c="${this.HR.esc(c)}" class="${this._pickCat === c ? "pri" : ""}">${this.HR.esc(c)}</button>`).join("")}</div>` : ""}
        <div id="pgrid" class="dbody">${this._pickGridHtml()}</div>
        <div class="hint" style="padding:8px 12px">Tap a piece to add it to the middle of the room, then drag it into place. You can keep adding more.</div></aside></div>`;
    }
    _renderPickGrid() { const g = this.shadowRoot.getElementById("pgrid"); if (g) g.innerHTML = this._pickGridHtml(); }
    _renderPick() {
      const el = this.shadowRoot.getElementById("pick");
      if (el) el.outerHTML = this._pickHtml(); else this._render();
    }
    _renderDialog() {
      const el = this.shadowRoot.getElementById("dlg");
      if (el) el.outerHTML = this._dialogHtml(); else this._render();
    }
    async _doAdd() {
      const d = this._dialog;
      if (!d || !d.config) return;
      const cfg = clone(d.config), v = cfg.views[d.view];
      const card = { type: "custom:room-cutaway-card", room: d.roomId, grid_options: { columns: 12, rows: "auto" } };
      if (v.type === "panel") { d.error = "That view shows a single card. Pick another view."; return this._renderDialog(); }
      if (v.type === "sections" || v.sections) {
        v.sections = v.sections || [];
        if (d.section === "new" || d.section == null) v.sections.push({ type: "grid", cards: [card] });
        else v.sections[Number(d.section)].cards = (v.sections[Number(d.section)].cards || []).concat([card]);
      } else {
        v.cards = (v.cards || []).concat([card]);
      }
      try {
        await this._hass.callWS({ type: "lovelace/config/save", url_path: d.dash || null, config: cfg });
        d.done = true;
        d.openPath = `/${d.dash || "lovelace"}/${v.path || d.view}`;
      } catch (err) { d.error = `Couldn't save the dashboard: ${err.message || err}`; }
      this._renderDialog();
    }
  }

  customElements.define("ha-rooms-panel", HaRoomsPanel);
})();
