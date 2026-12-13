#!/usr/bin/env python3
"""Reads every .glb under frontend/models and writes models/index.json: name, category, real size in metres, and the named colours of each model.
Run from the repo root:  python3 tools/build_model_index.py"""
import json, os, re, struct, sys
import numpy as np

ROOT = os.path.join(os.path.dirname(__file__), "..", "custom_components", "ha_rooms", "frontend", "models")

def read_glb(path):
    b = open(path, "rb").read()
    n = struct.unpack("<I", b[12:16])[0]
    return json.loads(b[20:20 + n])

def node_matrix(n):
    if "matrix" in n:
        return np.array(n["matrix"]).reshape(4, 4).T
    t = np.array(n.get("translation", [0, 0, 0])); q = n.get("rotation", [0, 0, 0, 1]); s = n.get("scale", [1, 1, 1])
    x, y, z, w = q
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    M = np.eye(4); M[:3, :3] = R * np.array(s); M[:3, 3] = t
    return M

def bbox(j):
    pts = []
    def walk(i, M):
        n = j["nodes"][i]; M = M @ node_matrix(n)
        if "mesh" in n:
            for p in j["meshes"][n["mesh"]]["primitives"]:
                a = j["accessors"][p["attributes"]["POSITION"]]
                lo, hi = a["min"], a["max"]
                for cx in (lo[0], hi[0]):
                    for cy in (lo[1], hi[1]):
                        for cz in (lo[2], hi[2]):
                            pts.append((M @ np.array([cx, cy, cz, 1]))[:3])
        for c in n.get("children", []): walk(c, M)
    for r in j["scenes"][j.get("scene", 0)]["nodes"]: walk(r, np.eye(4))
    P = np.array(pts); return P.min(0), P.max(0)

CATS = [
    ("Bedroom", r"^bed|pillow|cabinetBed|bear"),
    ("Bathroom", r"^bathroom|^bathtub|^shower|^toilet|^washer|^dryer|^trashcan"),
    ("Kitchen", r"^kitchen|^hood|^toaster|blender|^stove|^fridge|microwave|rice_cooker|kettle|^table(Cloth)?$|dine_table"),
    ("Living room", r"^lounge|^sideTable|^tableCoffee|^bench|^cabinetTelevision|^television|tv|sofa|^radio|^speaker|coffee_table"),
    ("Office", r"^desk|^chairDesk|^computer|^laptop|computer_01|desk_01"),
    ("Lamps", r"^lamp|lamp_"),
    ("Plants and rugs", r"^plant|^pottedPlant|^rug"),
    ("Storage", r"^bookcase|^books|cupboard|wardrobe|^coatRack|^cardboard|bookshelf"),
    ("Chairs and tables", r"^chair|^stool|^table|_chair|dine"),
    ("Building bits", r"^wall|^floor|^door|^stairs|^paneling|^ceilingFan|ceiling_fan|air_conditioner"),
]
def category(name):
    for c, rx in CATS:
        if re.search(rx, name): return c
    return "Other"

def nice(name):
    s = re.sub(r"_0?1$", "", name).replace("_", " ")
    s = re.sub(r"([a-z])([A-Z0-9])", r"\1 \2", s)
    return s[:1].upper() + s[1:].lower() if s else name

out = []
for folder in sorted(os.listdir(ROOT)):
    d = os.path.join(ROOT, folder)
    if not os.path.isdir(d): continue
    for f in sorted(os.listdir(d)):
        if not f.endswith(".glb"): continue
        name = f[:-4]; j = read_glb(os.path.join(d, f)); lo, hi = bbox(j); sz = hi - lo
        mats = []
        for m in j.get("materials", []):
            c = m.get("pbrMetallicRoughness", {}).get("baseColorFactor", [0.8, 0.8, 0.8, 1])
            hexc = "#%02x%02x%02x" % tuple(int(round(max(0, min(1, v)) ** (1 / 2.2) * 255)) for v in c[:3])
            mats.append({"name": m.get("name", ""), "color": hexc})
        k = 2.0 if folder.startswith("kenney") else 1.0  # the Kenney kit is drawn at about half real size
        out.append({"id": f"{folder}/{name}", "name": nice(name), "cat": category(name), "w": round(float(sz[0]) * k, 3), "h": round(float(sz[1]) * k, 3), "d": round(float(sz[2]) * k, 3), "mats": mats if folder.startswith("kenney") else []})
json.dump(out, open(os.path.join(ROOT, "index.json"), "w"), separators=(",", ":"))
print(len(out), "models")
import collections; print(collections.Counter(m["cat"] for m in out))
