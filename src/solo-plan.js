import { OTHERS_FILL, OTHERS_LINE, OTHERS_OPACITY, BUILD_FILL, BUILD_LINE, BUILD_OPACITY } from "./field.js";
// Editor táctico independiente. No escribe nada en Firebase:
// el borrador se guarda solo en este dispositivo, separado por cuenta.

const PLAN_FORMAT = "squadmap-plan";

// Lee un fichero de plan y devuelve solo las rutas con puntos válidos.
export function parsePlanFile(text, squads, getPoints) {
  let data;
  try { data = JSON.parse(text); } catch {}
  if (data?.format !== PLAN_FORMAT) throw Error("El fichero no es un plan de SquadMap.");
  const routes = Object.fromEntries(squads
    .map(s => [s, getPoints({ points: data.squads?.[s] })])
    .filter(([, points]) => points.length));
  if (!Object.keys(routes).length) throw Error("El plan no tiene ninguna ruta.");
  return { arena: data.arena, mode: data.mode, routes };
}

export function createSoloPlan({
  arenas, modes, useArena,
  maplibregl, FIELD, squads, actions, getPoints, addPlanLayers, squadName,
  buildFeatures, orderLayers, actionSvg, toast
}) {
  const $ = id => document.getElementById(id);
  const emptyBySquad = () => Object.fromEntries(squads.map(s => [s, []]));
  let uid = null, map = null, selected = squads[0];
  let drafts = emptyBySquad(), undo = emptyBySquad(), redo = emptyBySquad();

  // Un borrador por cuenta y arena.
  const legacyKey = () => `squadmap-solo-plan:${uid}`;
  const storageKey = () => `${legacyKey()}:${FIELD.id}`;
  let loadedKey = null;
  const arenaSelect = $("solo-arena"), modeSelect = $("solo-mode"), nameInput = $("solo-filename");
  arenaSelect.replaceChildren(...arenas.map(a => new Option(a.name, a.id)));
  modeSelect.replaceChildren(...modes.map(m => new Option(m, m)));

  const defaultName = () =>
    `${FIELD.name}_${modeSelect.value}_${new Date().toLocaleDateString("sv")}`;
  function suggestName() { if (!nameInput.dataset.custom) nameInput.value = defaultName(); }
  nameInput.addEventListener("input", () => {
    nameInput.dataset.custom = nameInput.value.trim() ? "1" : "";
  });
  modeSelect.addEventListener("change", suggestName);

  const fieldData = () => ({ type: "Feature", properties: {},
    geometry: { type: "Polygon", coordinates: [[...FIELD.polygon, FIELD.polygon[0]]] } });
  function zoomToArena() {
    const lng = FIELD.polygon.map(p => p[0]), lat = FIELD.polygon.map(p => p[1]);
    map.fitBounds([[Math.min(...lng), Math.min(...lat)], [Math.max(...lng), Math.max(...lat)]],
      { padding: 30, duration: 500 });
  }
  function showArena() {
    useArena(arenaSelect.value);
    if (loadedKey !== storageKey()) {
      loadedKey = storageKey();
      undo = emptyBySquad();
      redo = emptyBySquad();
      load();
    }
    suggestName();
    if (!map) createMap();
    else {
      map.resize();
      map.getSource("solo-field")?.setData(fieldData());
      map.getSource("solo-buildings")?.setData(FIELD.buildings);
      map.getSource("solo-entrances")?.setData(FIELD.entrances);
      draw();
    }
    zoomToArena();
    render();
  }
  arenaSelect.addEventListener("change", showArena);
  const copy = points => points.map(p => ({ ...p }));

  function load() {
    drafts = emptyBySquad();
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey()) ||
        (FIELD.id === arenas[0].id && localStorage.getItem(legacyKey())) || "{}");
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
          ${squadName(s)}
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
      attributionControl: { compact: false },
      center: FIELD.center, zoom: 16, minZoom: 10, maxZoom: 19,
      attributionControl: { compact: false },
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
          paint: { "line-color": line, "line-width": name === "field" ? 2 : 1 } });
        layers.push(`solo-${name}-fill`, `solo-${name}-line`);
      };
      addArea("field", fieldData(), "#ef4444", "#ef4444", 0.12);
      addArea("buildings", FIELD.buildings, BUILD_FILL, BUILD_LINE, BUILD_OPACITY);
      addArea("entrances", FIELD.entrances, OTHERS_FILL, OTHERS_LINE, OTHERS_OPACITY);
      addPlanLayers(map, "solo-plan");
      orderLayers(map, [...layers, "solo-plan-lines-solid", "solo-plan-lines-stealth",
        "solo-plan-action-circles", "solo-plan-action-icons"]);
      draw();
    });

    map.on("click", event => addPoint(event.lngLat));
    map.getCanvas().style.cursor = "crosshair";
  }

  function download() {
    if (!squads.some(s => drafts[s].length)) return toast("Añade algún punto antes de descargar.");
    const name = (nameInput.value.trim() || defaultName())
      .replace(/\.json$/i, "").replace(/[\\/:*?"<>|]+/g, "-");
    const plan = { format: PLAN_FORMAT, version: 1, arena: FIELD.id, mode: modeSelect.value,
      createdAt: new Date().toISOString(), squads: drafts };
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify(plan)], { type: "application/json" }));
    link.download = `${name}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  }

  return {
    open(userId) {
      if (uid !== userId) {
        uid = userId;
        loadedKey = null;
        nameInput.dataset.custom = "";
      }
      showArena();
    },
    download
  };
}
