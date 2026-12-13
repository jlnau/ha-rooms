// Furniture models (CC0 glb files shipped with the integration). Loaded on demand and cloned per use.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const loader = new GLTFLoader();
const cache = new Map(), ready = new Map();
export const MODEL_BASE = { url: "/ha_rooms_static/models/" };

export function loadModel(path) {
  if (!cache.has(path)) cache.set(path, loader.loadAsync(MODEL_BASE.url + path).then((g) => { ready.set(path, g.scene); return g.scene; }).catch(() => null));
  return cache.get(path).then((s) => (s ? s.clone(true) : null));
}

// A model that has already loaded, cloned straight away (null if it hasn't): lets a rebuilt item show its model at once instead of flashing a placeholder.
export function modelNow(path) { const s = ready.get(path); return s ? s.clone(true) : null; }

// Fit a model into a box: scale so its height (or width/depth) matches, stand it on y=0 and centre it on x/z.
export function fitModel(obj, { height, width, depth, tint }) {
  const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const k = height ? height / size.y : width ? width / size.x : depth ? depth / size.z : 1;
  obj.scale.multiplyScalar(k);
  const b2 = new THREE.Box3().setFromObject(obj), c2 = b2.getCenter(new THREE.Vector3());
  obj.position.x -= c2.x; obj.position.z -= c2.z; obj.position.y -= b2.min.y;
  obj.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; if (m.material) { m.material = m.material.clone(); m.material.roughness = Math.max(0.6, m.material.roughness || 0); m.material.metalness = Math.min(0.1, m.material.metalness || 0); } } });
  return obj;
}

// Start fetching the plant model as soon as the bundle loads, so the first draw already has it.
if (typeof window !== "undefined") loadModel("kenney-furniture-kit/pottedPlant.glb");
