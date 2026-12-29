// Formulario genérico de configuración de un modo: tiempo, radio y puntos en el mapa.
export function createModeSetup({ maplibregl, box, toast }) {
  let map, mode, arena, active;
  let points = {};
  let markers = [];
  box.innerHTML = `
    <label data-time>Tiempo para la misión (minutos)<input type="number" inputmode="numeric"></label>
    <label data-radius>Radio de llegada<select></select></label>
    <div data-points><div class="mode-point-buttons"></div>
      <p class="hint">Elige un punto y toca el mapa para marcarlo.</p>
      <div class="mode-setup-map"></div></div>`;
  const q = (s) => box.querySelector(s);
  const time = q("[data-time] input");
  const radius = q("select");

  function draw() {
    markers.forEach((m) => m.remove());
    markers = [];
    for (const p of mode?.points || []) {
      if (!points[p.key]) continue;
      const el = document.createElement("span");
      el.className = "mode-marker";
      el.textContent = p.icon;
      markers.push(new maplibregl.Marker({ element: el }).setLngLat(points[p.key]).addTo(map));
    }
    q(".mode-point-buttons").replaceChildren(...(mode?.points || []).map((p) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = p.key === active ? "primary" : "quiet";
      b.textContent = `${p.icon} ${p.label}${points[p.key] ? " ✓" : ""}`;
      b.onclick = () => { active = p.key; draw(); };
      return b;
    }));
  }

  function showArena() {
    if (!map) {
      map = new maplibregl.Map({
        container: q(".mode-setup-map"), center: arena.center, zoom: 16, minZoom: 10, maxZoom: 19,
        style: { version: 8, sources: { osm: { type: "raster", tileSize: 256, attribution: "© OpenStreetMap",
          tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"] } },
          layers: [{ id: "osm", type: "raster", source: "osm" }] },
      });
      map.on("click", ({ lngLat }) => {
        points[active] = { lng: lngLat.lng, lat: lngLat.lat };
        active = mode.points.find((p) => !points[p.key])?.key || active;
        draw();
      });
      map.on("load", () => {
        map.addSource("arena", { type: "geojson", data: outline() });
        map.addLayer({ id: "arena", type: "line", source: "arena",
          paint: { "line-color": "#c98a00", "line-width": 3 } });
        map.addSource("buildings", { type: "geojson", data: arena.buildings });
        map.addLayer({ id: "buildings", type: "fill", source: "buildings",
          paint: { "fill-color": "#8a7358", "fill-opacity": 0.5 } });
      });
    }
    map.getSource("arena")?.setData(outline());
    map.getSource("buildings")?.setData(arena.buildings);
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
      box.classList.toggle("hidden", !mode.duration && !mode.points);
      q("[data-time]").classList.toggle("hidden", !mode.duration);
      q("[data-radius]").classList.toggle("hidden", !mode.radius);
      q("[data-points]").classList.toggle("hidden", !mode.points);
      if (mode.duration) Object.assign(time, { min: mode.duration.min, max: mode.duration.max, value: mode.duration.default });
      if (mode.radius) {
        radius.replaceChildren(...mode.radius.options.map((m) => new Option(`${m} metros`, m)));
        radius.value = mode.radius.default;
      }
      if (mode.points) { showArena(); draw(); }
    },
    // Devuelve la configuración, null si el modo no la tiene o false si está incompleta.
    getConfig() {
      if (!mode.duration && !mode.points) return null;
      const config = {};
      if (mode.duration) {
        const minutes = Number(time.value);
        if (!(minutes >= mode.duration.min && minutes <= mode.duration.max)) {
          toast(`Indica un tiempo entre ${mode.duration.min} y ${mode.duration.max} minutos.`);
          return false;
        }
        config.durationMin = minutes;
      }
      if (mode.radius) config.radius = Number(radius.value);
      for (const p of mode.points || []) {
        if (!points[p.key]) { toast(`Marca en el mapa: ${p.label}.`); return false; }
        config[p.key] = points[p.key];
      }
      return config;
    },
  };
}
