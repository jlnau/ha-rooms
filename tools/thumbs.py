#!/usr/bin/env python3
"""Draws a small picture of every model into frontend/models/thumbs/ (needs headless Chrome and playwright).
Serve the repo root first:  python3 -m http.server 8790   then run this file."""
import base64, os, sys
from playwright.sync_api import sync_playwright
out = os.path.join(os.path.dirname(__file__), "..", "custom_components", "ha_rooms", "frontend", "models", "thumbs"); os.makedirs(out, exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--use-gl=angle", "--enable-webgl"])
    pg = b.new_page(viewport={"width": 300, "height": 300}); pg.on("pageerror", lambda e: print("PE", str(e)[:200]))
    pg.goto("http://localhost:8790/tools/thumbs.html"); pg.wait_for_function("window.ready===true", timeout=60000)
    for i in pg.evaluate("window.ids"):
        url = pg.evaluate("(i)=>window.thumb(i)", i)
        open(os.path.join(out, i.split("/")[1] + ".png"), "wb").write(base64.b64decode(url.split(",")[1]))
    b.close()
print(len(os.listdir(out)), "thumbs")
