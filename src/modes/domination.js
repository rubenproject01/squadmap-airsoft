import { distanceM } from "./vip.js";

export const ZONE_KEYS = ["zoneA", "zoneB", "zoneC"];
const HOLD_MS = 5000; // para capturar o disputar
const STALE_MS = 15000; // sin señal deja de contar
const EXIT_M = 3; // margen de salida por saltos del GPS
const clock = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

// Nuevo estado de una zona, o null si no cambia. teams: equipos con alguien dentro.
export function step(previous, teams, now) {
  const z = { owner: "", paused: false, red: 0, blue: 0, at: 0, cand: "", candAt: 0, ...previous };
  const cand = teams.size > 1 ? "both" : [...teams][0] || "";
  let changed = false;
  if (cand !== z.cand) { z.cand = cand; z.candAt = now; changed = true; }
  const held = now - z.candAt >= HOLD_MS;
  // Superado el mínimo, el cambio vale desde que empezó la situación (candAt).
  const bank = (t) => { if (z.owner && !z.paused) z[z.owner] += Math.max(0, t - z.at); z.at = t; };
  if (z.paused && (cand === "" || cand === z.owner)) {
    z.paused = false; z.at = now; changed = true;
  } else if (cand === "both" && held && z.owner && !z.paused) {
    bank(z.candAt); z.paused = true; changed = true;
  } else if (cand && cand !== "both" && cand !== z.owner && held) {
    bank(z.candAt); z.owner = cand; z.paused = false; changed = true;
  }
  return changed ? z : null;
}

export function totals(zones = {}, now) {
  const sum = { red: 0, blue: 0 };
  for (const z of Object.values(zones)) {
    for (const team of ["red", "blue"]) sum[team] += z[team] || 0;
    if (z.owner && !z.paused) sum[z.owner] += Math.max(0, now - z.at);
  }
  return sum;
}

const mode = {
  name: "Dominación",
  description: "Captura zonas estando 5 segundos sin rivales dentro. Cada zona suma tiempo a tu equipo hasta que el rival la capture, " +
    "y deja de sumar mientras esté disputada. Con reaparición por oleadas en tu base (se sortea al crear la partida). Gana quien acumule más tiempo; " +
    "si hay empate se sigue jugando. Solo GPS (con 5 m de radio la señal puede fallar).",
  respawn: true,
  duration: { default: 20, min: 1, max: 180 },
  fields: [
    { key: "zones", label: "Zonas", default: 1, options: [[1, "1 zona"], [2, "2 zonas"], [3, "3 zonas"]] },
    { key: "respawnMin", label: "Oleada de reaparición", default: 2,
      options: [1, 2, 3, 5].map((m) => [m, `${m} min`]) },
  ],
  radius: { default: 10, options: [5, 10, 15, 20] },
  points: [
    ...ZONE_KEYS.map((key, i) => ({
      key, label: `Zona ${"ABC"[i]}`, icon: "◎", text: "ABC"[i], circle: true, dot: true, radar: true,
      when: i ? { zones: i === 1 ? ["2", "3"] : "3" } : undefined,
    })),
    { key: "campRed", label: "Base 1", icon: "", text: "", circle: true, dot: true, base: "red", color: "red", minRadius: 10 },
    { key: "campBlue", label: "Base 2", icon: "", text: "", circle: true, dot: true, base: "blue", color: "blue", minRadius: 10 },
  ],
  // Zonas y campamentos no pueden solaparse.
  validate(config) {
    const size = (p) => Math.max(config.radius, p.minRadius || 0);
    const set = this.points.filter((p) => config[p.key]);
    for (const [i, a] of set.entries()) {
      for (const b of set.slice(i + 1)) {
        if (distanceM(config[a.key], config[b.key]) < size(a) + size(b)) return `${a.label} y ${b.label} se solapan.`;
      }
    }
    return "";
  },
  // Sorteo de bases: el organizador no decide cuál toca a cada equipo.
  finalize(config) {
    if (Math.random() < 0.5) [config.campRed, config.campBlue] = [config.campBlue, config.campRed];
  },
  // Nunca se gana por eliminación ni hay empate.
  evaluate({ config, startedAt, now, dom }) {
    const end = startedAt + config.durationMin * 60000;
    if (!dom || !startedAt || now < end) return null;
    const secs = (t) => ({ red: Math.floor(t.red / 1000), blue: Math.floor(t.blue / 1000) });
    const late = Object.values(dom.zones || {}).some((z) => z.at > end);
    let t = totals(dom.zones, late ? now : end);
    if (secs(t).red === secs(t).blue) t = totals(dom.zones, now);
    if (secs(t).red === secs(t).blue) return null;
    const winnerTeam = t.red > t.blue ? "red" : "blue";
    return { winnerTeam, reason: `Más tiempo dominando: SEALs ${clock(t.red)} · Rangers ${clock(t.blue)}` };
  },
  zoneMs: ({ dom }, now) => totals(dom?.zones, now),
  objective: () => "Domina las zonas",

  // Se llama cada segundo en cada móvil: presencia, capturas, oleadas y pantalla.
  createLive({ db, path, uid, team, config, now, markers, toast }) {
    const keys = ZONE_KEYS.filter((key) => config[key]);
    const camp = config[team === "red" ? "campRed" : "campBlue"];
    const waveMs = config.respawnMin * 60000;
    let inside = "", sentAt = 0, wave = 0, last = {}, busy = false;
    const transact = (sub, update) => db.runTransaction(db.dbRef(`${path}/${sub}`), update, { applyLocally: false })
      .catch((e) => console.warn("Dominación:", e.message));

    return function tick({ dom, position, dead, over, revive }) {
      if (!dom) return "";
      const time = now();
      const good = position && position.accuracy <= Math.max(20, config.radius);
      if (team && !over) {
        const near = !dead && good ? keys.find((key) => distanceM(position, config[key]) <=
          config.radius + (key === inside ? EXIT_M : 0)) || "" : "";
        if (near !== inside || (near && time - sentAt > 4000)) {
          inside = near; sentAt = time;
          db.set(db.dbRef(`${path}/presence/${uid}`), { team, zone: near, seen: db.serverTimestamp() })
            .catch((e) => { sentAt = 0; console.warn("Dominación:", e.message); });
        }
      }
      const present = Object.values(dom.presence || {}).filter((p) => time - p.seen < STALE_MS);
      const teamsIn = (key) => new Set(present.filter((p) => p.zone === key).map((p) => p.team));
      if (!over && !busy && keys.some((key) => step(dom.zones?.[key], teamsIn(key), time))) {
        busy = true;
        transact("zones", (current) => {
          const zones = { ...current };
          let changed = false;
          for (const key of keys) {
            const next = step(zones[key], teamsIn(key), now());
            if (next) { zones[key] = next; changed = true; }
          }
          return changed ? zones : undefined;
        }).finally(() => { busy = false; });
      }

      for (const key of keys) {
        const z = dom.zones?.[key] || {};
        const before = last[key] || {};
        if (before.owner === team && ((z.paused && !before.paused) || z.owner !== team)) {
          navigator.vibrate?.([300, 150, 300]);
          toast(`¡Atacan vuestra zona ${key.slice(-1)}!`);
        }
        last[key] = z;
        const el = markers[key];
        if (!el) continue;
        // Azul: la domina mi equipo. Rojo y latiendo: la domina el rival. Gris: libre o disputada.
        const contested = !!z.paused || (z.cand === "both" && time - z.candAt >= HOLD_MS);
        const mine = z.owner === (team || "blue");
        el.querySelector(".zone-label").textContent = key.slice(-1);
        el.classList.toggle("mine", !contested && !!z.owner && mine);
        el.classList.toggle("enemy", !contested && !!z.owner && !mine);
        el.classList.toggle("contested", contested);
      }

      const t = totals(dom.zones, time);
      const score = `SEALs ${clock(t.red)} · Rangers ${clock(t.blue)}`;
      if (!dead || over || !team) { wave = 0; return score; }
      // Para revivir basta una precisión de 50 m.
      if (!position) return `${score} · Base: esperando GPS`;
      if (position.accuracy > 50) return `${score} · Base: GPS ±${Math.round(position.accuracy)} m (hace falta ±50 m)`;
      const metres = distanceM(position, camp);
      if (metres > Math.max(config.radius, 10)) { wave = 0; return `${score} · Base a ${Math.round(metres)} m`; }
      const current = dom.waves?.[team]?.at;
      if (!wave && current && time < current + waveMs) wave = current;
      else if (!wave) {
        transact(`waves/${team}`, (w) => (w && now() < w.at + waveMs ? undefined : { at: now() }));
      }
      if (wave && time >= wave + waveMs) revive();
      return `${score} · Revives en ${clock(wave ? wave + waveMs - time + 999 : waveMs)}`;
    };
  },
};
export default mode;
