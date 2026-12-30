import { loadHistory, computeStats } from "./player-stats.js";

const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pct = (v) => (v === null ? "—" : `${Math.round(v * 100)} %`);
const clock = (ms) => {
  if (ms === null) return "—";
  const s = Math.round(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};
const hours = (ms) => {
  const minutes = Math.round(ms / 60000);
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
};
const table = (headers, rows) => `<table class="stats-table"><thead><tr>${
  headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${
  rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("")
}</tbody></table>`;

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
    const detail = (label, m) => [label, m.count, pct(m.mine), pct(m.rest)];
    const special = (label, m) =>
      [label, `${pct(m.mine)} (${m.count}/${m.total})`, pct(m.rest)];
    q("[data-results]").innerHTML = `
      <p class="stats-summary">${s.played} partidas jugadas · ${hours(s.timeMs)} · ${s.created} creadas</p>
      ${table(["Detalle", "Tú", "%", "Resto"], [
        detail("Ganadas", s.wins),
        detail("Sobrevividas", s.survived),
        detail("Como capitán", s.captain),
        detail("Ganadas como capitán", s.captainWins),
      ])}
      <h2>Supervivencia por modo</h2>
      ${s.modes.length ? table(["Modo", "Partidas", "Tú", "Resto"],
        s.modes.map((m) => [esc(m.name), m.played, clock(m.mine), clock(m.rest)]))
        : "<p class=\"muted\">Sin partidas todavía.</p>"}
      <h2>Específico del modo</h2>
      ${table(["Métrica", "Tú", "Resto"], [
        special("Bombas activadas (de atacante)", s.armed),
        special("Bombas desactivadas (de defensor)", s.defused),
        special("Sobrevives siendo VIP", s.vipSurvived),
        special("Asesinando al VIP (equipo rival)", s.vipKilled),
      ])}
      <h2>Top 10 compañeros</h2>
      ${s.mates.length ? table(["Jugador", "Juntos", "Victorias", "Tu superv."],
        s.mates.map((m, i) => [`${i + 1}. ${esc(m.name)}`, m.together,
          pct(m.wins / m.together), pct(m.survived / m.together)]))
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
