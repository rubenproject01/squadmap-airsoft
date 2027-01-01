import { loadHistory, computeStats } from "./player-stats.js";

const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pct = (v) => (v === null ? "" : `${Math.round(v * 100)} %`);
const clock = (ms) => {
  if (ms === null) return "";
  const s = Math.round(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};
const hours = (ms) => {
  const minutes = Math.round(ms / 60000);
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
};
// Cada fila es { cells, better }: en verde cuando tu dato es mejor (mayor) que el del resto.
const table = (headers, rows) => `<table class="stats-table"><thead><tr>${
  headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${
  rows.map(({ cells, better }) => `<tr${better ? ' class="stats-better"' : ""}>${
    cells.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("")
}</tbody></table>`;
// Se compara lo que se ve (redondeado), y solo si existen los dos datos.
const higher = (mine, rest, format) =>
  mine !== null && rest !== null && format(mine) !== format(rest) && mine > rest;
export function createStatsView({ arenas, modes, box, status }) {
  box.innerHTML = `<div class="stats-filters">
      <label>Arena<select data-arena></select></label>
      <label>Modo de juego<select data-mode></select></label>
      <label>Desde<input type="date" data-from></label>
      <label>Hasta<input type="date" data-to></label>
    </div><div data-results></div>`;
  const q = (s) => box.querySelector(s);
  q("[data-arena]").replaceChildren(new Option("Todas", ""), ...arenas.map((a) => new Option(a.name, a.id)));
  q("[data-mode]").replaceChildren(new Option("Todos", ""), ...modes.map((m) => new Option(m, m)));
  let history = [];
  let uid = null;

  function render() {
    const from = q("[data-from]").value;
    const to = q("[data-to]").value;
    const s = computeStats(history, uid, {
      arena: q("[data-arena]").value,
      mode: q("[data-mode]").value,
      from: from ? new Date(`${from}T00:00:00`).getTime() : 0,
      to: to ? new Date(`${to}T23:59:59.999`).getTime() : Infinity,
    });
    const detail = (label, m) => ({
      cells: [label, m.mine === null ? "" : `${pct(m.mine)} (${m.count}/${m.total})`, pct(m.rest)],
      better: higher(m.mine, m.rest, pct),
    });
    const special = (label, m) => ({
      cells: [label, m.mine === null ? "" : `${pct(m.mine)} (${m.count}/${m.total})`, pct(m.rest)],
      better: higher(m.mine, m.rest, pct),
    });
    // Solo las métricas posibles en el modo filtrado (todas si no se filtra).
    const mode = q("[data-mode]").value;
    const only = (name, row) => (!mode || mode === name ? [row] : []);
    const modeRows = [
      ...only("Bomba", special("Bombas activadas", s.armed)),
      ...only("Bomba", special("Bombas desactivadas", s.defused)),
      ...only("VIP", special("Sobrevives siendo VIP", s.vipSurvived)),
      ...only("VIP", special("Asesinando al VIP", s.vipKilled)),
      ...only("Dominación", { cells: ["Tiempo dominando zonas (media)", clock(s.zoneTime.mine), clock(s.zoneTime.rest)],
        better: higher(s.zoneTime.mine, s.zoneTime.rest, clock) }),
    ];
    const title = (text) => `<h2 class="stats-title">${text}</h2>`;
    q("[data-results]").innerHTML = `
      <p class="stats-summary">${s.played} partidas jugadas${
        s.played ? `<br>${hours(s.timeMs)}` : ""}</p>
      ${title("Resumen")}
      ${table(["Detalle", "Tú", "Resto"], [
        detail("Ganadas", s.wins),
        detail("Ganadas como capitán", s.captainWins),
        detail("Sobrevividas", s.survived),
        detail("Sobrevividas como capitán", s.captainSurvived),
      ])}
      ${title("Tiempo supervivencia")}
      ${s.modes.length ? table(["Modo", "Partidas", "Tú", "Resto"],
        s.modes.map((m) => ({
          cells: [esc(m.name), m.played || "", clock(m.mine), clock(m.rest)],
          better: higher(m.mine, m.rest, clock),
        }))) : "<p class=\"muted\">Sin partidas todavía.</p>"}
      ${title("Datos del modo de juego")}
      ${modeRows.length ? table(["Métrica", "Tú", "Resto"], modeRows)
        : '<p class="muted">Este modo no tiene métricas propias.</p>'}
      ${title("Top 10 compañeros")}
      ${s.mates.length ? table(["Jugador", "Partidas", "Victorias", "Sobrevives"],
        s.mates.map((m, i) => ({ cells: [`${i + 1}. ${esc(m.name)}`, m.together,
          pct(m.wins / m.together), m.lives ? pct(m.survived / m.lives) : ""] })))
        : "<p class=\"muted\">Aparecerán con al menos 3 partidas juntos.</p>"}`;
  }
  box.querySelectorAll("select, input").forEach((el) => el.addEventListener("change", render));

  return {
    async open(userId) {
      uid = userId;
      // Por defecto, todo.
      box.querySelectorAll("select, input").forEach((el) => { el.value = ""; });
      q("[data-results]").innerHTML = "";
      status.textContent = "Cargando estadísticas…";
      try {
        history = await loadHistory();
        if (uid !== userId) return;
        status.textContent = "";
        render();
      } catch (e) {
        console.error("Error cargando estadísticas:", e);
        status.textContent = "No se pudieron cargar las estadísticas. Comprueba la conexión.";
      }
    },
  };
}
