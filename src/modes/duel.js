// Duelo de equipos: gana quien elimina al otro equipo. Base para los demás modos.
export default {
  name: "Duelo de equipos",
  description: "Cada equipo tiene un capitán y tres escuadrones. Gana el equipo que elimina a todos los rivales.",
  evaluate({ rosters }) {
    const out = ["red", "blue"].filter((team) => rosters[team].every((p) => p.alive === false));
    if (!out.length) return null;
    const winnerTeam = out.length === 2 ? "draw" : out[0] === "red" ? "blue" : "red";
    return { winnerTeam, reason: "Equipo eliminado" };
  },
};
