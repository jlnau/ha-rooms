// Room library for custom:room-cutaway-card. Measurements in metres from floor plan W8710 rev H.
// Local axes per room: x runs west -> east, y runs north -> south, origin at the room's north-west corner.
// Sides: n, e, s, w. Segments: [from, to, "wall" | "open"]. Views: nw, ne, se, sw (the corner at the back).
(function () {
  const R = (window.roomCutaway = window.roomCutaway || { rooms: {} });
  Object.assign(R.rooms, {
    living_room: {
      name: "Living Room",
      area: "living_room",
      plan_name: "Family",
      size: [5.31, 4.76], height: 2.7, view: "sw",
      sides: {
        n: [[0, 5.31, "open"]],
        e: [[0, 2.52, "open"], [2.52, 4.76, "wall"]],
        s: [[0, 5.31, "wall"]],
        w: [[0, 4.76, "wall"]],
      },
      openings: [{ side: "w", from: 0, to: 3.05, sill: 0, head: 2.4, kind: "slider", split: 0.67 }],
      items: [
        { type: "box", name: "Couch", x: [1.2, 4.1], y: [1.4, 2.3], z: [0, 0.42], color: "#888780" },
        { type: "box", name: "Couch back", x: [1.2, 4.1], y: [1.4, 1.65], z: [0.42, 0.85], color: "#888780" },
        { type: "box", name: "TV unit", x: [1.4, 3.9], y: [4.31, 4.76], z: [0, 0.5], color: "#5F5E5A" },
        { type: "glow", name: "Play right", entity: "light.lr_play_right", side: "s", from: 1.5, to: 1.9, z: [0.8, 1.85] },
        { type: "glow", name: "Play left", entity: "light.lr_play_left", side: "s", from: 3.4, to: 3.8, z: [0.8, 1.85] },
        { type: "glow", name: "Play top", entity: "light.lr_play_top", side: "s", from: 1.8, to: 3.5, z: [1.75, 2.2] },
        { type: "tv", side: "s", from: 1.9, to: 3.4, z: [0.9, 1.75] },
        { type: "tetris", name: "Tetris and Lego tree", entity: "light.tetris_light", at: [3.7, 4.5, 0.5] },
        { type: "tree", name: "Tetris and Lego tree", entity: "light.tetris_light", at: [1.6, 4.5, 0.5] },
        { type: "panel", name: "Canvas", entity: "light.canvas_living_room1", side: "w", from: 3.3, to: 4.2, z: [1.1, 1.8] },
        { type: "plant", at: [4.55, 4.45] },
        { type: "floor_lamp", name: "Floor lamp", entity: "light.lamp_bulb_living_room_wiz", at: [5.0, 4.45], h: 1.55 },
        { type: "projector", name: "Galaxy projector", entity: null, at: [0.35, 4.4] },
        { type: "downlights", name: "Ceiling light", entity: "light.living_room_light_switch",
          points: [[1.5, 1.4], [3.8, 1.4], [1.5, 3.3], [3.8, 3.3]] },
      ],
      extra: ["light.lamp", "light.lamp_3", "light.twinkly_b30355"],
    },

    kitchen: {
      name: "Kitchen",
      area: "kitchen",
      size: [4.43, 5.47], height: 2.7, view: "ne",
      sides: {
        n: [[0, 4.43, "wall"]],
        e: [[0, 4.2, "wall"], [4.2, 5.47, "open"]],
        s: [[0, 0.76, "open"], [0.76, 4.43, "wall"]],
        w: [[0, 5.47, "open"]],
      },
      openings: [{ side: "n", from: 0.85, to: 3.02, sill: 0.9, head: 2.1, kind: "window" }],
      items: [
        { type: "box", name: "Bench", x: [0, 4.43], y: [0, 0.67], z: [0, 0.9], color: "#D3D1C7" },
        { type: "box", name: "Bench", x: [3.76, 4.43], y: [0.67, 3.07], z: [0, 0.9], color: "#D3D1C7" },
        { type: "box", name: "Sink", x: [1.3, 2.3], y: [0.12, 0.5], z: [0.9, 0.91], color: "#888780" },
        { type: "box", name: "Cooktop", x: [3.85, 4.35], y: [1.25, 2.1], z: [0.9, 0.91], color: "#2C2C2A" },
        { type: "box", name: "Rangehood", x: [3.85, 4.43], y: [1.25, 2.1], z: [1.65, 1.9], color: "#B4B2A9" },
        { type: "box", name: "Rangehood flue", x: [4.15, 4.43], y: [1.5, 1.85], z: [1.9, 2.7], color: "#B4B2A9" },
        { type: "spot", name: "Rangehood left", entity: "light.rangehood_left", at: [4.1, 1.45, 1.65], to_z: 0.91 },
        { type: "spot", name: "Rangehood right", entity: "light.rangehood_right", at: [4.1, 1.9, 1.65], to_z: 0.91 },
        { type: "box", name: "Island", x: [0, 2.51], y: [1.93, 2.92], z: [0, 0.9], color: "#F1EFE8" },
        { type: "box", name: "Fridge", x: [3.7, 4.41], y: [3.1, 4.14], z: [0, 1.9], color: "#B4B2A9" },
        { type: "box", name: "Step", x: [3.7, 4.43], y: [4.22, 5.45], z: [0, 0.17], color: "#B4B2A9" },
        { type: "box", name: "Step", x: [3.94, 4.43], y: [4.22, 5.45], z: [0.17, 0.34], color: "#B4B2A9" },
        { type: "box", name: "Step", x: [4.18, 4.43], y: [4.22, 5.45], z: [0.34, 0.51], color: "#B4B2A9" },
        { type: "strip", name: "Stair lights", entity: "light.stair_and_kitchen_bulkhead_lights_3", from: [3.72, 4.24, 0.05], to: [3.72, 5.43, 0.05] },
        { type: "pendant", name: "Kitchen pendants", entity: "light.kitchen_pendant_light_switch",
          points: [[0.5, 2.42], [1.25, 2.42], [2.0, 2.42]], drop: 1.75 },
        { type: "downlights", name: "Kitchen light", entity: "light.kitchen_light_switch",
          points: [[1.0, 1.1], [2.6, 1.1], [1.0, 3.8], [2.6, 3.8]] },
      ],
      extra: ["light.kitchen_top_led_strip", "light.stair_and_kitchen_bulkhead_lights_2"],
    },

    dining_room: {
      name: "Dining Room",
      area: "dining_room",
      size: [4.55, 2.95], height: 2.7, view: "nw",
      sides: {
        n: [[0, 4.55, "wall"]],
        e: [[0, 2.95, "open"]],
        s: [[0, 4.55, "open"]],
        w: [[0, 2.95, "wall"]],
      },
      openings: [
        { side: "n", from: 0.45, to: 4.05, sill: 0, head: 2.4, kind: "slider", split: 0.5 },
        { side: "w", from: 1.75, to: 2.95, sill: 0, head: 2.4, kind: "slider" },
      ],
      items: [
        { type: "box", name: "Table", x: [1.3, 3.3], y: [0.95, 2.0], z: [0.7, 0.76], color: "#BA7517" },
        { type: "box", name: "Table leg", x: [1.4, 1.48], y: [1.05, 1.13], z: [0, 0.7], color: "#854F0B" },
        { type: "box", name: "Table leg", x: [3.12, 3.2], y: [1.05, 1.13], z: [0, 0.7], color: "#854F0B" },
        { type: "box", name: "Table leg", x: [1.4, 1.48], y: [1.82, 1.9], z: [0, 0.7], color: "#854F0B" },
        { type: "box", name: "Table leg", x: [3.12, 3.2], y: [1.82, 1.9], z: [0, 0.7], color: "#854F0B" },
        { type: "strip", name: "Dining door LED", entity: "light.dining_door_led_bluetooth", from: [0.45, 0.03, 2.45], to: [4.05, 0.03, 2.45] },
        { type: "pendant", name: "Dining light", entity: "light.dining_room_light_switch", points: [[2.3, 1.47]], drop: 1.6 },
      ],
      extra: ["light.dining_room_led", "light.dining_room_music_area_led"],
    },

    alfresco: {
      name: "Alfresco",
      area: "alfresco",
      outdoor: true,
      size: [4.6, 4.55], height: 2.7, view: "se",
      sides: {
        n: [[0, 4.6, "wall"]],
        e: [[0, 4.55, "wall"]],
        s: [[0, 4.6, "wall"]],
        w: [[0, 4.55, "wall"]],
      },
      openings: [
        { side: "n", from: 0.1, to: 4.5, sill: 0, head: 2.4, kind: "screen" },
        { side: "e", from: 0.15, to: 4.4, sill: 0, head: 2.4, kind: "screen" },
        { side: "w", from: 0.15, to: 4.4, sill: 0, head: 2.4, kind: "screen" },
        { side: "s", from: 0.45, to: 4.05, sill: 0, head: 2.4, kind: "slider", split: 0.5 },
      ],
      items: [
        { type: "box", name: "Outdoor table", x: [1.4, 3.2], y: [1.6, 2.9], z: [0.7, 0.75], color: "#5F5E5A" },
        { type: "box", name: "Table base", x: [2.2, 2.4], y: [2.15, 2.35], z: [0, 0.7], color: "#444441" },
        { type: "plant", at: [0.4, 4.2] },
        { type: "plant", at: [4.2, 0.4] },
        { type: "ceiling", name: "Alfresco light", entity: "light.alfresco_light_switch", at: [2.3, 2.27] },
      ],
      extra: [],
    },
  });
  window.dispatchEvent(new Event("room-cutaway-updated"));
})();
