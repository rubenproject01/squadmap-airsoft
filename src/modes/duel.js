// Duelo de equipos: gana quien elimina al otro equipo. Base para los demás modos.
export default {
  name: "Duelo de equipos",
  description: "Eliminar a todos los jugadores del equipo rival.",
  gps: false,
  evaluate({ rosters }) {
    const out = ["red", "blue"].filter((team) => rosters[team].every((p) => p.alive === false));
    if (!out.length) return null;
    const winnerTeam = out.length === 2 ? "draw" : out[0] === "red" ? "blue" : "red";
    return { winnerTeam, reason: "Equipo eliminado" };
  },
};
