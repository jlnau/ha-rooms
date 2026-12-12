import { build } from "esbuild";
await build({
  entryPoints: ["index.js"], bundle: true, minify: true, format: "iife", target: "es2020",
  outfile: "../custom_components/ha_rooms/frontend/ha-rooms-3d.js", legalComments: "none", logLevel: "info",
});
