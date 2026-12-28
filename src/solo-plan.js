// Editor táctico independiente. No escribe nada en Firebase:
// el borrador se guarda solo en este dispositivo, separado por cuenta.

export function createSoloPlan({
  maplibregl, FIELD, squads, actions, getPoints, addPlanLayers,
  buildFeatures, orderLayers, actionSvg, toast
}) {
  const $ = id => document.getElementById(id);
  const emptyBySquad = () => Object.fromEntries(squads.map(s => [s, []]));
  let uid = null, map = null, selected = squads[0];
  let drafts = emptyBySquad(), undo = emptyBySquad(), redo = emptyBySquad();

  const storageKey = () => `squadmap-solo-plan:${uid}`;
  const copy = points => points.map(p => ({ ...p }));

  function load() {
    drafts = emptyBySquad();
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey()) || "{}");
      for (const s of squads) drafts[s] = getPoints({ points: saved[s] });
    } catch {}
  }

  function save() {
    try { localStorage.setItem(storageKey(), JSON.stringify(drafts)); }
    catch { toast("No se pudo guardar el borrador en este dispositivo."); }
  }

  function draw() {
    const plans = Object.fromEntries(squads.map(s => [s, { points: drafts[s] }]));
    map?.getSource("solo-plan-source")?.setData(buildFeatures(plans, squads));
  }

  function refresh() { save(); draw(); render(); }

  function record() {
    undo[selected].push(copy(drafts[selected]));
    if (undo[selected].length > 50) undo[selected].shift();
    redo[selected] = [];
  }

  function addPoint({ lng, lat }) {
    if (drafts[selected].length >= 30) return toast("El recorrido admite un máximo de 30 puntos.");
    record();
    drafts[selected].push({ lat, lng });
    refresh();
  }

  function toggleAction(action) {
    if (!drafts[selected].length) return;
    record();
    const last = drafts[selected].at(-1);
    if (last.action === action) delete last.action;
    else last.action = action;
    refresh();
  }

  function stepBack() {
    const current = copy(drafts[selected]);
    const previous = undo[selected].pop() || (current.length ? current.slice(0, -1) : null);
    if (!previous) return;
    redo[selected].push(current);
    drafts[selected] = previous;
    refresh();
  }

  function stepForward() {
    const next = redo[selected].pop();
    if (!next) return;
    undo[selected].push(copy(drafts[selected]));
    drafts[selected] = next;
    refresh();
  }

  function render() {
    const points = drafts[selected];
    const last = points.at(-1)?.action;
    const controls = $("solo-plan-controls");
    controls.innerHTML = `
      <div class="plan-squad-tabs">${squads.map(s => `
        <button type="button" class="plan-squad-tab ${s === selected ? "active" : ""}"
          data-plan-squad="${s}" aria-pressed="${s === selected}">
          ${s[0].toUpperCase() + s.slice(1)}
        </button>`).join("")}</div>
      <div class="plan-tactical-actions">${Object.entries(actions).map(([key, item]) => `
        <button type="button" class="plan-tactical-action ${last === key ? "active" : ""}"
          data-action="${key}" aria-pressed="${last === key}" title="${item.label}"
          ${points.length ? "" : "disabled"}>
          ${actionSvg(key)}<span>${item.label}</span>
        </button>`).join("")}</div>
      <div class="plan-history-buttons">
        <button type="button" class="quiet" data-history="undo"
          ${undo[selected].length || points.length ? "" : "disabled"}>↶ Deshacer</button>
        <button type="button" class="quiet" data-history="redo"
          ${redo[selected].length ? "" : "disabled"}>↷ Rehacer</button>
      </div>`;
    controls.querySelectorAll("[data-plan-squad]").forEach(b =>
      b.addEventListener("click", () => { selected = b.dataset.planSquad; render(); }));
    controls.querySelectorAll("[data-action]").forEach(b =>
      b.addEventListener("click", () => toggleAction(b.dataset.action)));
    controls.querySelector('[data-history="undo"]').addEventListener("click", stepBack);
    controls.querySelector('[data-history="redo"]').addEventListener("click", stepForward);
  }

  function createMap() {
    map = new maplibregl.Map({
      container: "solo-planning-map",
      center: FIELD.center, zoom: 16, minZoom: 10, maxZoom: 19,
      attributionControl: { compact: false },
      canvasContextAttributes: { preserveDrawingBuffer: true }, // necesario para descargar
      style: {
        version: 8,
        sources: { osm: { type: "raster", tileSize: 256, attribution: "© OpenStreetMap",
          tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"] } },
        layers: [{ id: "osm", type: "raster", source: "osm" }]
      }
    });

    map.on("load", () => {
      const layers = [];
      const addArea = (name, data, fill, line, opacity) => {
        map.addSource(`solo-${name}`, { type: "geojson", data });
        map.addLayer({ id: `solo-${name}-fill`, type: "fill", source: `solo-${name}`,
          paint: { "fill-color": fill, "fill-opacity": opacity } });
        map.addLayer({ id: `solo-${name}-line`, type: "line", source: `solo-${name}`,
          paint: { "line-color": line, "line-width": 2 } });
        layers.push(`solo-${name}-fill`, `solo-${name}-line`);
      };
      addArea("field", { type: "Feature", properties: {}, geometry: { type: "Polygon",
        coordinates: [[...FIELD.polygon, FIELD.polygon[0]]] } }, "#e6b84a", "#e6b84a", 0.12);
      addArea("buildings", "./Fields/Construccion.geojson", "#b9a58a", "#f0d6a5", 0.45);
      addArea("entrances", "./Fields/Entradas.geojson", "#32c878", "#b9ffd3", 0.65);
      addPlanLayers(map, "solo-plan");
      orderLayers(map, [...layers, "solo-plan-lines-solid", "solo-plan-lines-stealth",
        "solo-plan-action-circles", "solo-plan-action-icons"]);
      draw();
    });

    map.on("click", event => addPoint(event.lngLat));
    map.getCanvas().style.cursor = "crosshair";
  }

  function download() {
    if (!map?.loaded()) return toast("El mapa aún se está cargando.");
    const source = map.getCanvas();
    const scale = source.width / source.clientWidth;
    const footer = Math.round(28 * scale);
    const output = document.createElement("canvas");
    output.width = source.width;
    output.height = source.height + footer;
    const ctx = output.getContext("2d");
    ctx.fillStyle = "#17251f";
    ctx.fillRect(0, 0, output.width, output.height);
    ctx.drawImage(source, 0, 0);
    ctx.fillStyle = "#fff";
    ctx.font = `${12 * scale}px sans-serif`;
    ctx.textBaseline = "middle";
    ctx.fillText(`SquadMap · ${FIELD.name} · © OpenStreetMap`, 8 * scale, source.height + footer / 2);
    output.toBlob(blob => {
      if (!blob) return toast("No se pudo generar la imagen.");
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `plan-tactico-${new Date().toISOString().slice(0, 10)}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    }, "image/png");
  }

  return {
    open(userId) {
      if (uid !== userId) {
        uid = userId;
        undo = emptyBySquad();
        redo = emptyBySquad();
        load();
      }
      if (!map) createMap();
      else { map.resize(); draw(); }
      render();
    },
    download
  };
}
