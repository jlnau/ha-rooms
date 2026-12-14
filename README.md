# Rooms

Draw the rooms of your house as cutaway pictures and turn the lights on and off by tapping them.

Rooms adds two things to Home Assistant:

- **A Rooms page in the sidebar** (admins only). Every room is listed with a live picture. Open a room to change its size, walls, windows and doors, and to drag lights and furniture into place on a floor plan. Each light is linked to a Home Assistant light or switch.
- **A Room cutaway card** for your dashboards. Press **Add to dashboard** on a room, pick the dashboard and view, and the card is added for you. Tap a light to switch it, hold it to open the normal brightness and colour controls. Lights that are on glow in their real colour, and the room darkens as lights go off.

## Install

1. In Home Assistant go to **Settings → Marketplace**, choose **Add from link**, and paste the address of this repository. Pick **Integration** as the type.
2. Install **Rooms** and restart Home Assistant.
3. Go to **Settings → Devices and services → Add integration**, search for **Rooms** and add it.
4. **Rooms** now shows in the sidebar.

The card is loaded automatically, so there is no dashboard resource to add.

## Using it

- **New room**: set its width (west to east) and depth (north to south) in metres, its ceiling height and the corner you want to look from.
- **Walls**: every side is a wall unless you split it and mark part as open, for example where the room opens into the next one.
- **Windows and doors**: give the side and where they start and end along it, in metres from the west or north end.
- **Lights and furniture**: add them from the palette, drag them on the floor plan, and link each light in its properties. Lights you don't want to draw can go under **Other lights in the room**; they show as buttons under the picture.

Rooms are saved in Home Assistant's own storage (`.storage/ha_rooms.rooms`), so they are included in your backups.

## Card options

```yaml
type: custom:room-cutaway-card
room: living_room      # the room's id, chosen in the card editor
title: Lounge          # optional, defaults to the room's name
view: sw               # optional: nw, ne, se or sw, the corner at the back
hide_title: true       # optional
```

## Development

Tests use `pytest-homeassistant-custom-component`:

```
pip install pytest-homeassistant-custom-component home-assistant-frontend
pytest
```

## Glass panels and roller blinds

Windows and sliding doors can be split into equal glass panels; for a sliding door, pick which panel slides (its sensor shows that panel open). Any window or door can carry roller blinds: each blind covers part of the opening (from/to as fractions of its width, from the west or north end), blinds can overlap, and layer 1 sits against the glass. Tapping a door or window that has blinds opens your roller blind card in a pop-up (needs the roller-blind-card resource) with one panel per stretch of blinds, sheer and blockout together.

## Lighting

The room is nearly dark until lights are on. A ceiling light or bank of downlights brightens the whole room; lamps, pendants, wall panels and strips each light their own area with a soft glow in the light's colour.

### Lit area for ceiling lights

Select a ceiling light (or downlights) in the editor and press **Select area on plan**, then drag a box on the floor plan. That light then only brightens that part of the room (plus any back wall it touches). **Whole room** clears it. Stored as `lit: [x0, y0, x1, y1]` in metres.

### LED strip mounting

Each LED strip has a **Mounting** choice: free (as placed), wall mounted (washes the wall it is on), on the floor, or under furniture (hidden under the bed or cabinet, only its glow on the floor shows). Stored as `mount: "wall" | "floor" | "under"`.

### Light colour and hidden strips

Every light has a **Colour of the light** picker in the editor. A picked colour is always used for that light's glow in the room (`tint: "#rrggbb"`); **Automatic** goes back to following the light's real colour. A strip set to *Under furniture* shows a small bulb you can tap to turn it on and off.

### Lights with several bulbs

A light can list more bulbs (`entities: [...]` next to `entity`). It counts as on if any bulb is on, tapping it switches them all together, and the room glows in the colour of every bulb that is on.

## Daylight

In the daytime, windows and glass doors let light into the room. How much depends on the sun's height, the weather and the blinds:

- **Weather:** each room uses `weather.holt` by default (or the first non-hourly weather entity). Change it per room under Room settings, "Weather entity for daylight". Cloud and rain dim the room and remove direct sun.
- **Blinds:** a sheer blind lets about half the light through when closed, a blockout almost none. Part-open blinds let through the matching share.
- **Sun patches:** when the sun is on a window's side (plan north is up), a patch of sunlight falls on the floor. Untick "Daylight comes in through the windows" in Room settings to turn this off for a room.

## TV picture

A TV can show what is playing on it. In the editor, select the TV and add one or more media players under "Show what is playing from these media players". The first one that is playing wins (then the first that is paused). The screen shows its cover art or picture, dimmed when paused, and a playing TV casts a cool glow on the wall and floor in front of it. Stored as `media: ["media_player.a", ...]` on the TV.

## Car

Add a **Car** from the furniture palette. It draws as a proper car in the room picture (wheels, windows, roof, headlights and tail lights) and as a top-down car on the floor plan. Set **Nose points to** to say which way it faces, and pick its colour. Stored as `type: "car"` with `x`, `y`, `front` and `color`.

## Bar fridge, 45° turns, plant water feature (0.1.26)

- **Bar fridge** (Furniture and things): a cabinet with a door on the side you choose. Lamps, plants and the water feature dragged onto it sit on top.
- **Rotate 45°**: select furniture and use the 45° button (or the small "45" circle on the plan). Every second press completes a 90° turn.
- **Plant water feature** (Switches): a small bowl with a plant, controlled by any switch entity. It glows blue with running water when on, and tapping it toggles the switch.
- **Add to the room** is now a button that opens a popup with Lights, Switches and Furniture and things.

## L-shaped couch (0.1.27)

Furniture and things > **L-shaped couch**. Drag the small square to resize it, set the seat depth, and choose which corner the two backs meet in. Rotating turns the corner too.

## Light icon design (0.1.30)

Downlights and ceiling lights have an **Icon design** drop-down: classic bulb, round globe, candle, filament, recessed spot, tube, or **Any icon (search)** which opens Home Assistant's live-search Material Design Icons picker.

## 0.1.32

- Any light can have an **Icon on the light** (wall panels, strips, lamps, pendants...), drawn clearly on top without moving the light.
- Items can be **dragged in the Preview** as well as on the floor plan.
- The dashboard card always uses the viewing angle chosen in the designer; the card no longer has its own viewing-angle setting.

## 0.1.33

- Everything can be moved in the Preview, including downlights and pendants (the whole fitting moves together).
- Hover over anything in the plan or the Preview and a label shows what it is (type, name, entity).
- Resize anything: boxes keep their corner handle (now in the Preview too); every other item has a size handle (blue) and lights with an icon have an icon-size handle (orange), in both the plan and the Preview. Also "Size" and "Icon size" fields in the properties.
- Fix: the window's daylight wash on the floor no longer disappears when a light with its own lit area is turned on.

## 0.1.34

- A fully open blind now still hangs down about 5% of the opening, like a real roller blind.

## 0.1.35

- Windows and glass doors now show a bright view outside by day (sky, hazy horizon, garden), greyed by cloud and rain, and the room darkness is lifted over the glass so it no longer looks dull.

## 0.1.36

- LED strips (and other free lights drawn as a line) can now be rotated: "Rotate 90°" and "45°" buttons turn them about their middle, and in the plan each end has a handle you can drag to turn the strip to any angle or change its length.

## 0.1.37

- Plan and Preview now resize the same thing. LED strips and wall lights are sized only by their two ends (drag an end in the plan, or the blue handle in the Preview, which moves the same ends); they no longer have a separate "scale" that could disagree with the plan. Any old scale saved on them is ignored.

## 0.1.38

- New furniture: **L-shaped desk** (one L-shaped top on legs). Set the desk depth, height and which corner it turns in; it drags, resizes (plan and Preview), rotates 90 and 45 degrees, and things can sit on top of it, just like the L couch.

## 0.1.39

- In the Preview, lights fixed to a wall (wall lights, panels, LED strips on a wall) now slide along their wall and up and down it as you drag, so you can set their height by eye. Hold Shift while dragging anything in the Preview to move it straight up or down (lamps, spots, pendants, downlights, strips, wall items).

## 0.1.40

- New furniture: **Monitor**. Pick the screen size from a drop-down (15" to 75", including 24, 27, 28, 32, 43) and it is drawn to true scale; choose the shape (16:9, 16:10, 21:9, 32:9, 4:3) and landscape or portrait. It turns in 45 degree steps (Rotate 90 / 45 buttons or the "Turned" field), tilts back or forward vertically (the "Tilt" field), sits on desks and tables, and its size can also be changed by dragging the handle in the plan or the Preview (snaps to the standard sizes).

## 0.1.41

- **Camera angle per room.** In the room editor, "Direction" picks which corner is at the back, "Turn" swings the view up to 30 degrees either way from the corner view (so you are not looking straight into the corner), and "Camera height" sets how high you look from (15 to 60 degrees). Every room now defaults to a 28 degree camera height (it was 35); choose "Classic isometric (35°)" to get the old look back. Dragging, resizing and tooltips in the Preview work at any angle.

## 0.2.0

- **3D rooms.** Rooms are now drawn as real 3D scenes (Three.js), in the editor Preview and on dashboard cards. The 2D drawing is still there as a fallback and a choice: Settings, "Rooms are drawn in". If a device has no WebGL, rooms stay 2D automatically. The 3D engine is a separate file, `ha-rooms-3d.js`, loaded the first time a room needs it; its source is in `src3d/` (build it with `npm install && node build.mjs` there).
- **Real sun and shadows.** The sun comes from `sun.sun` and is turned by the building's north (12.6 degrees, see `docs/floorplan.md`), so sunlight patches and window and furniture shadows move through the day. A window facing away from the sun gets no direct sun, just bright sky light.
- **Blinds** (sheer and blockout) hang at their true position, pleated, and let through the matching amount of light and shadow.
- **Lights** glow in the colour of the globe, at its brightness. LED strips follow their colour palettes, and a light's glow area (the rectangle in the plan) limits where it shines.
- **One weather, one north, for the whole app.** A new Settings button on the rooms list sets the weather entity, the north bearing, the 3D quality (low, medium, high) and 2D or 3D. The per-room weather field is gone.
- **Editing in 3D.** Drag furniture and lights in the Preview as before (Shift to go up and down, blue handle to resize), or in the top-down floor plan. Tap or hold things on a card the same as the 2D card (tap toggles, hold opens details, blinds open the blind card).
- Furniture models (Kenney Furniture Kit and Household Goods, both CC0) are in `frontend/models/` for use later.
- A restore point for the 2D app is commit `c6aa51c` (0.1.41).
- Needs a Home Assistant restart after updating (new settings in the backend), then a hard refresh of the browser.

## 0.2.1

- Dashboard cards no longer flash the old 2D drawing for a moment on page load: they hold an empty space while the 3D file loads.

## 0.2.2

- Cards no longer show the old 2D drawing (from the earlier room card's data) while the rooms load: they stay empty until the real rooms arrive.
- The 3D picture now always keeps the right shape (its height follows its width), and it waits until the card has a width before fitting the camera, so a view fitted too early can no longer come out stretched.

## 0.3.0 – furniture library and wall light direction

- **Add to the room** is now a side panel. Tab one has the lights and basic shapes; tab two is a furniture library of 165 models (Kenney Furniture Kit and Household Goods, both CC0) with picture tiles, categories and search. Tap a piece to drop it in the middle of the room, then drag and resize it in the floor plan or the 3D preview.
- Library pieces have a height, a height off the floor, a side they face, and (for the Kenney pieces) a colour picker for each named colour of the model.
- Wall lights (backlight and panel) have a **Light shines** setting: out from the wall, downwards only (recessed stair lights), upwards only, or all round. The light starts where it sits on the wall, and can be dragged up and down its wall in the preview.
- `tools/build_model_index.py` and `tools/thumbs.py` rebuild `models/index.json` and the tile pictures.

## 0.3.1 – wall lights fit to any wall

- A wall light (backlight or panel) can sit on any wall, not only the room's outer ones: the room's four walls and every face of a cupboard, bench, fridge, step or nib wall (a Box item). In the editor use "Fitted to", or just drag it in the preview or the floor plan and it snaps to the wall under the pointer.
- Stored as `pl` (where that wall's surface is) next to the usual `side`, `from`, `to` and `z`; lights without `pl` work as before.

## 0.3.2 – light icons: right place, movable, own size

- Icons on wall lights fitted to a nib wall or cupboard face now sit on that wall (they used to jump to the room's outer wall and could end up in a corner of the view).
- The icon of a light can be moved away from the light (`iconAt`): select the light, then drag its icon in the preview (Shift for up and down) or the orange dot on the floor plan. A dashed line joins the icon to its light in the preview, on the plan and on the dashboard card.
- The icon's size is its own (`iconSize`), with a handle in the preview and on the plan; the light's size no longer changes it on wall lights and strips.

## 0.3.3

- Fix: a light's icon could jump to the top-left corner of the card after a refresh (the camera position was read before it had been updated).
- The dashed line from an icon to its light now shows only in the room editor, not on dashboards.

## 0.3.4

- Light icons stay visible when the light is on: they sit on a dark disc with a glowing ring in the light's colour (the glyph used to blend into the bright background).

## 0.3.5

- Light icons are never placed while the 3D view has no size yet (the cause of icons sitting in the top-left corner); they are drawn as soon as it has one, and again whenever it is resized.

## 0.3.5 (notes)

The old inline 2D card and room library are saved under `legacy/` and no longer loaded in Home Assistant, so a hard refresh always gives the 3D card.

## 0.4.0

- New **Glass display cabinet** (Detolf style) in the room editor: dark top and base, clear glass all round, glass shelves, and coloured bricks on the shelves and on top. Set its height, number of shelves, frame colour and the brick colours (`fill`).

## 0.4.1

- New **Nanoleaf Canvas tiles** light: square tiles laid out one by one on a wall (`tiles` as [column, row], half steps allowed, `size` in metres), each tile in four quarters, lit with the light's colours and effect palette.

## 0.4.2

- New furniture piece **Double bass** (`bass`): body, neck with fingerboard and scroll, bridge and endpin. Options: `at`, `h`, `facing`, `lean`, `color`.
- Glass display cabinet gets `z0` (stand it on something), `top: false` (no bricks on top) and `posts: true` (a visible frame, for black metal cabinets and acrylic cases).

## 0.4.3

- Plants (and library models) no longer flash their placeholder (leaf balls / faint box) when the room redraws: once a model file has loaded it is reused instantly, the plant model starts loading as soon as the card loads, and the stand-in is only drawn if the file can't be loaded at all.

## 0.4.4

- Daylight now comes in through windows and doors on the near walls (the ones the camera looks over, drawn only as a low edge). Before, only openings on the two back walls let any sky light in, so a room whose back-wall blinds were closed stayed dark even with a near-wall door wide open.

## 0.4.5

- Windows and doors with blinds on a near wall (the low edge nearest the camera) now show a pale blue tab along that edge. Tap it to open the blind controls for that opening, the same as tapping blinds on the back walls.

### 0.4.6
- Fixed room cards sometimes staying blank until the page was refreshed. Home Assistant detaches and re-attaches cards when views or layouts change; the 3D view is torn down on detach and was never drawn again. Cards now redraw when re-attached.
- If WebGL refuses a canvas (too many open, or the context is lost) the card retries, then falls back to the 2D drawing instead of staying empty. A lost WebGL context is redrawn when the browser hands it back.
- A failed fetch of the 3D file, or of the room list while Home Assistant is still starting, is retried instead of giving up for the whole session.

### 0.4.7
- Table: `glass: true` gives a glass top on a chunky crossed timber base (`color` = glass tint, `base` = timber).
- New `chair` item: black leather dining chair with a tall two-tier back on tapered timber legs (`at`, `facing` n/e/s/w, `yaw`, `color`, `leg`). In the editor under Furniture.

### 0.4.8
- Glass table base now matches the real one: four stout timber beams in two crossing pairs, each running from under the glass at one corner, through a hub about knee-high, to a foot on the floor at the opposite corner.

### 0.4.9
- Blinds are drawn travelling while they open or close, at a steady pace (about 20 seconds end to end), instead of easing quickly to the end. If the blind reports its position as it moves, the drawing follows that; if it only reports "opening"/"closing", the drawing heads for the far end and settles on the real position when the blind stops.

### 0.4.10
- Blind travel is half as fast (about 40 seconds end to end when the blind only reports "opening"/"closing").

### 0.4.11
- New **Light shines** setting on LED strips, downlights, spotlights, ceiling lights and pendants: default, downwards, upwards, or towards the north, south, west or east wall. (Wall lights already had one.)

### 0.4.12
- Clicking a light that sits against or inside furniture in the editor preview (for example an LED strip under a bulkhead) now picks the light instead of the cupboard in front of it, so it can be dragged (Shift = up and down).

### 0.4.13
- A green up/down handle appears above the selected item in the 3D preview. Drag it to move the item straight up or down (no Shift needed).

### 0.4.14
- A long LED strip now glows as one continuous line instead of three separate patches (up to nine overlapping lights along its length; total brightness unchanged).

### 0.4.15
- LED strips glow as one continuous light along their whole length. The strip's light was turned 90 degrees (a short patch across the strip instead of a long line along it); that is fixed, and each strip now uses a single long light.

### 0.4.16
- While you are choosing the area a light brightens ("Select area on plan"), nothing else in the editor can be picked up or dragged (furniture, lights, handles in the plan or the preview) until you finish or cancel.

### 0.4.17
- The water feature looks like it is running when it is on: a jet and droplets arc out and fall back into the bowl, ripples spread across the water, and the water shimmers and glows. Off, it is a plain still bowl. (Items can now animate while on; only the fountain uses this for now.)

## 0.4.18

Inner walls now cut away like the outer ones. A thin, tall box (a wall) that stands between the camera and the floor behind it is cut down to a thin footing on the ground, so you can see through it. Walls that are not in the way stay full height. This is worked out from the camera angle, so it follows the view setting.

## 0.4.19

Two new things to put in a room: a **Vanity with basins** (one to four oval basins, drawers, taps and a mirror; you choose the wall it stands against) and a **Toilet** (cistern, bowl and lid; you choose the way it faces).

## 0.4.20

The extra, tappable icon now works for every light, downlights and ceiling lights included. It is a separate marker: it is off by default (No icon), you can pick a design, make it bigger or smaller, and drag it away from the light. Moving or resizing the icon never moves the light, and the downlight itself is always drawn as before. A downlight's old "icon design" no longer changes how the fitting looks; if one already had an icon set, that icon now shows as the separate marker.

## 0.4.21

Dragging a light's icon in the 3D preview is now completely free: the icon follows the cursor like a flat sticker on the screen, so you can drop it anywhere, including on the floor. Shift is no longer needed.

## 0.4.22

A downlight or ceiling light with a coverage box ("lit") now shines from the ceiling over the whole box, not just near one spot. These lights now cast shadows, so a wall blocks the light and a doorway lets it through with a shadow edge. To keep the 3D view fast, up to six lights per room cast shadows.

## 0.4.23

Downlights and ceiling lights now shine like real ones: each fitting lights from its own spot, straight down and out in a cone (two fittings give two pools). A coverage box no longer aims the light at its middle; it only widens each cone enough to reach the box's far corner. Walls and doorways still cast shadows.

## 0.4.24

Downlights now spread wider (about 66 degrees either side of straight down, with a soft edge), so each fitting lights a big circle around it and the walls stop it. More lights per room now cast shadows: up to about 10, depending on the graphics card.

## 0.4.25

Walls now really block ceiling light. The short walls drawn in a room are full height in real life, so each now has an invisible full-height copy that casts shadows (it never shows). Light from a downlight stops at a wall instead of passing over the top of it, and shows through doorways and gaps with a shadow edge.

## 0.4.26

The invisible full-height walls added in 0.4.25 now only block the room's own lights, not the sun, which was throwing odd straight shadows on the floor when only a ceiling light was on.

## 0.4.27

In the editor's 3D preview the light you are editing is now shown switched on, so you can see where it shines and watch the light move live as you drag its fittings about. Other lights keep their real state.

## 0.4.28

Fix: where a wall is cut down to its footing (because it is in the way of the view), light used to slip through under its invisible upper part. The invisible light-blocking copy of each wall now runs from the floor to the ceiling, so light stays inside the doorways' beams and the shadow sits outside them.

## 0.4.29

The two lights on the living room's entertainment unit now look like the real things. The **Tetris light** (`tetris`) is a black frame with brick side walls and a board of translucent coloured blocks, each with its own LED that lights when it is on. The **Lego bonsai light** (`tree`) is a wooden slatted stand, black pot with pebbles, brown trunk and pink blossoms; lit, the blossoms glow purple and a warm strip glows under the stand. Both have a "Faces" setting and a "Turn" setting.
