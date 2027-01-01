import { BUILD_FILL, BUILD_OPACITY, OTHERS_FILL, OTHERS_LINE, OTHERS_OPACITY } from "../field.js";
// Círculo difuminado con el alcance real (en metros) de una zona.
export function zoneCircle(maplibregl, map, at, radius, point) {
  const el = document.createElement("div");
  el.className = `mode-zone${point.green ? " green" : ""}${point.color ? ` ${point.color}` : ""}`;
  if (point.dot) {
    el.classList.add(point.base ? "base" : "objective");
    el.innerHTML = `${point.radar ? '<i class="zone-radar"></i>' : ""}<i class="zone-dot"></i><span class="zone-label"></span>`;
    el.lastChild.textContent = point.text;
  } else el.textContent = point.text || "";
  if (point.side) el.classList.add(point.side);
  const resize = () => {
    // Metros por píxel de MapLibre (teselas de 512 px) a esta latitud.
    const mpp = 40075016.686 * Math.cos((at.lat * Math.PI) / 180) / (512 * 2 ** map.getZoom());
    el.style.width = el.style.height = `${(2 * radius) / mpp}px`;
  };
  resize();
  map.on("zoom", resize);
  const marker = new maplibregl.Marker({ element: el }).setLngLat(at).addTo(map);
  return { el, remove: () => { map.off("zoom", resize); marker.remove(); } };
}

// Formulario genérico de configuración de un modo: tiempo, radio y puntos en el mapa.
export function createModeSetup({ maplibregl, box, toast }) {
  let map, mode, arena, active;
  let points = {};
  let markers = [];
  box.innerHTML = `
    <div data-fields></div>
    <label data-time><span></span><input type="number" inputmode="numeric"><select></select></label>
    <label data-radius><span></span><select></select></label>
    <div data-points><div class="mode-point-buttons"></div>
      <div class="mode-setup-map"></div></div>`;
  const q = (s) => box.querySelector(s);
  let time = q("[data-time] input");
  const radius = q("[data-radius] select");
  radius.addEventListener("change", () => { if (activePoints().length) draw(); });

  const values = () => Object.fromEntries(
    [...box.querySelectorAll("[data-key]")].map((s) => [s.dataset.key, s.value]));
  // Un campo, el radio o un punto pueden depender de lo elegido ("when").
  const visible = (item) => !!item &&
    Object.entries(item.when || {}).every(([key, value]) => [value].flat().includes(values()[key]));
  const activePoints = () => (mode?.points || []).filter(visible);

  function apply() {
    for (const field of mode.fields || []) {
      box.querySelector(`[data-key="${field.key}"]`).parentElement.classList.toggle("hidden", !visible(field));
    }
    q("[data-radius]").classList.toggle("hidden", !visible(mode.radius));
    const list = activePoints();
    q("[data-points]").classList.toggle("hidden", !list.length);
    if (!list.length) return;
    active = list.some((p) => p.key === active) ? active : list[0].key;
    showArena();
    draw();
  }

  function draw() {
    markers.forEach((m) => m.remove());
    markers = [];
    for (const p of activePoints()) {
      if (!points[p.key]) continue;
      if (p.circle && visible(mode.radius)) {
        markers.push(zoneCircle(maplibregl, map, points[p.key], Math.max(Number(radius.value), p.minRadius || 0),
          p.base ? { ...p, color: "neutral" } : p));
        continue;
      }
      const el = document.createElement("span");
      el.className = "mode-marker";
      el.textContent = p.icon;
      markers.push(new maplibregl.Marker({ element: el }).setLngLat(points[p.key]).addTo(map));
    }
    q(".mode-point-buttons").replaceChildren(...activePoints().map((p) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = p.key === active ? "primary" : "quiet";
      b.textContent = `${p.icon} ${p.label}${points[p.key] ? " ✓" : p.optional ? " (opc.)" : ""}`.trim();
      b.classList.toggle("has-base-icon", !!p.base);
      b.classList.toggle("zone-button", !!p.radar);
      b.classList.toggle("base-button", !!p.base);
      b.onclick = () => { active = p.key; draw(); };
      return b;
    }));
    const firstBase = q(".mode-point-buttons .base-button");
    if (firstBase) firstBase.before(Object.assign(document.createElement("i"), { className: "row-break" }));
  }

  function showArena() {
    if (!map) {
      map = new maplibregl.Map({
        attributionControl: { compact: false }, container: q(".mode-setup-map"), center: arena.center, zoom: 16, minZoom: 10, maxZoom: 19,
        style: { version: 8, sources: { osm: { type: "raster", tileSize: 256, attribution: "© OpenStreetMap",
          tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"] } },
          layers: [{ id: "osm", type: "raster", source: "osm" }] },
      });
      map.on("click", ({ lngLat }) => {
        points[active] = { lng: lngLat.lng, lat: lngLat.lat };
        active = activePoints().find((p) => !points[p.key])?.key || active;
        draw();
      });
      map.on("load", () => {
        map.addSource("arena", { type: "geojson", data: outline() });
        map.addLayer({ id: "arena", type: "line", source: "arena",
          paint: { "line-color": "#ef4444", "line-width": 3 } });
        map.addSource("buildings", { type: "geojson", data: arena.buildings });
        map.addLayer({ id: "buildings", type: "fill", source: "buildings",
          paint: { "fill-color": BUILD_FILL, "fill-opacity": BUILD_OPACITY } });
        map.addSource("others", { type: "geojson", data: arena.entrances });
        map.addLayer({ id: "others-fill", type: "fill", source: "others",
          paint: { "fill-color": OTHERS_FILL, "fill-opacity": OTHERS_OPACITY } });
        map.addLayer({ id: "others-line", type: "line", source: "others",
          paint: { "line-color": OTHERS_LINE, "line-width": 1 } });
      });
    }
    map.getSource("arena")?.setData(outline());
    map.getSource("buildings")?.setData(arena.buildings);
    map.getSource("others")?.setData(arena.entrances);
    map.resize();
    map.jumpTo({ center: arena.center, zoom: 16 });
  }
  const outline = () => ({ type: "Feature", properties: {},
    geometry: { type: "LineString", coordinates: [...arena.polygon, arena.polygon[0]] } });

  return {
    render(nextMode, nextArena) {
      if (nextMode !== mode || nextArena !== arena) points = {};
      mode = nextMode;
      arena = nextArena;
      active = mode.points?.[0].key;
      box.classList.toggle("hidden", !mode.duration && !mode.points && !mode.fields);
      q("[data-fields]").replaceChildren(...(mode.fields || []).map((field) => {
        const label = document.createElement("label");
        const select = document.createElement("select");
        select.dataset.key = field.key;
        select.replaceChildren(...field.options.map(([value, text]) => new Option(text, value)));
        select.value = field.default;
        select.addEventListener("change", apply);
        label.append(field.label, select);
        return label;
      }));
      q("[data-time]").classList.toggle("hidden", !mode.duration);
      const choices = mode.duration?.options;
      const input = q("[data-time] input"), list = q("[data-time] select");
      input.classList.toggle("hidden", !!choices);
      list.classList.toggle("hidden", !choices);
      time = choices ? list : input;
      q("[data-time] span").textContent = choices ? "Tiempo para la misión" : "Tiempo para la misión (minutos)";
      q("[data-radius] span").textContent = mode.radius?.label || "Radio de llegada";
      if (choices) list.replaceChildren(...choices.map((m) => new Option(`${m} min`, m)));
      if (mode.duration) Object.assign(time, choices ? { value: mode.duration.default }
        : { min: mode.duration.min, max: mode.duration.max, value: mode.duration.default });
      if (mode.radius) {
        radius.replaceChildren(...mode.radius.options.map((m) => new Option(`${m} metros`, m)));
        radius.value = mode.radius.default;
      }
      apply();
    },
    // Devuelve la configuración, null si el modo no la tiene o false si está incompleta.
    getConfig() {
      if (!mode.duration && !mode.points) return null;
      const config = {};
      for (const field of (mode.fields || []).filter(visible)) {
        const select = box.querySelector(`[data-key="${field.key}"]`);
        const value = select.value;
        config[select.dataset.key] = Number.isNaN(Number(value)) ? value : Number(value);
      }
      if (mode.duration) {
        const minutes = Number(time.value);
        if (!(minutes >= mode.duration.min && minutes <= mode.duration.max)) {
          toast(`Indica un tiempo entre ${mode.duration.min} y ${mode.duration.max} minutos.`);
          return false;
        }
        config.durationMin = minutes;
      }
      if (visible(mode.radius)) config.radius = Number(radius.value);
      for (const p of activePoints()) {
        if (!points[p.key] && p.optional) continue;
        if (!points[p.key]) { toast(`Marca en el mapa: ${p.label}.`); return false; }
        config[p.key] = points[p.key];
      }
      const problem = mode.validate?.(config);
      if (problem) { toast(problem); return false; }
      mode.finalize?.(config);
      return config;
    },
  };
}
