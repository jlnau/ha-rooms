// Small helpers shared by the 3D engine.
export const num = (v, d) => (v === undefined || v === null || v === "" || !isFinite(Number(v)) ? d : Number(v));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const hexToRgb = (hex) => { const n = parseInt(String(hex || "#B4B2A9").slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
export const shadeHex = (hex, f) => "#" + hexToRgb(hex).map((v) => clamp(Math.round(v * f), 0, 255).toString(16).padStart(2, "0")).join("");
export const rgbHex = (c) => "#" + c.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join("");
export const ext = (arr) => [Math.min(arr[0], arr[1]), Math.max(arr[0], arr[1])];

// [diffuse light, direct sun] left after the weather, 0 to 1 each (same rules as the 2D picture).
export function weatherFactors(wxs) {
  if (!wxs || /^(unavailable|unknown)$/.test(wxs.state)) return [1, 1];
  const base = { sunny: [1, 1], "clear-night": [1, 1], windy: [0.95, 0.8], "windy-variant": [0.75, 0.5], partlycloudy: [0.8, 0.55], cloudy: [0.55, 0.1], fog: [0.45, 0.05], lightning: [0.4, 0], rainy: [0.4, 0], pouring: [0.3, 0], "lightning-rainy": [0.3, 0], hail: [0.35, 0], snowy: [0.5, 0], "snowy-rainy": [0.4, 0], exceptional: [0.5, 0.1] }[wxs.state] || [0.7, 0.4];
  const cov = Number(wxs.attributes && wxs.attributes.cloud_coverage);
  if (Number.isFinite(cov) && /^(sunny|partlycloudy|cloudy|windy|windy-variant)$/.test(wxs.state)) return [Math.max(0.4, 1 - 0.6 * cov / 100), clamp((80 - cov) / 60, 0, 1)];
  return base;
}

// Which weather entity to use: the global setting, else weather.holt, else the first plain (not hourly) forecast.
export function pickWeather(states, wanted) {
  if (wanted && states[wanted]) return wanted;
  if (states["weather.holt"]) return "weather.holt";
  const ids = Object.keys(states).filter((i) => i.startsWith("weather."));
  return ids.find((i) => !/hourly/.test(i)) || ids[0] || null;
}
