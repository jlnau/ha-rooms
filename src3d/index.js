import { createRoom3D } from "./engine.js";
import { MODEL_BASE } from "./models.js";
const HR = (window.haRooms = window.haRooms || {});
HR.three = { create: createRoom3D, modelBase: MODEL_BASE };
HR._threeLoaded = true;
window.dispatchEvent(new Event("ha-rooms-3d-ready"));
