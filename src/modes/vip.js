import duel from "./duel.js";

const rad = (d) => (d * Math.PI) / 180;
export function distanceM(a, b) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}

export default {
  name: "VIP",
  description: "Un único jugador es el VIP. Su equipo debe llevarlo hasta el destino y aguantar allí 30 segundos antes de que acabe el tiempo. " +
    "El rival gana si elimina al VIP o si se agota el tiempo. Eliminar a todo un equipo también da la victoria.",

  // Lo que se pide al crear la partida (lo dibuja modes/setup.js).
  duration: { default: 20, min: 1, max: 180 },
  radius: { default: 15, options: [10, 15, 25, 40] },
  points: [
    { key: "start", label: "Inicio VIP", icon: "🚩", text: "🚩", circle: true },
    { key: "goal", label: "Destino", icon: "🏁", text: "🏁", circle: true, green: true },
  ],
  // Jugador especial que el organizador elige en el control de partida.
  role: { label: "VIP" },

  canStart({ role, lobby }) {
    return lobby?.[role] ? "" : "Falta elegir al VIP en el control de partida.";
  },
  // Tiempo que el VIP debe seguir vivo dentro del destino.
  holdSeconds: 30,
  // Solo el móvil del VIP decide si ha llegado, con un GPS razonablemente preciso.
  hasArrived({ uid, role, config, position }) {
    return uid === role && !!config?.goal &&
      position.accuracy <= Math.max(30, config.radius) &&
      distanceM(position, config.goal) <= config.radius;
  },
  evaluate({ rosters, role, config, startedAt, now, arrived }) {
    const vipTeam = ["red", "blue"].find((t) => rosters[t].some((p) => p.uid === role));
    if (!vipTeam) return duel.evaluate({ rosters });
    const rival = vipTeam === "red" ? "blue" : "red";
    if (rosters[vipTeam].find((p) => p.uid === role).alive === false) {
      return { winnerTeam: rival, reason: "El VIP ha sido eliminado" };
    }
    if (arrived) return { winnerTeam: vipTeam, reason: "El VIP ha llegado al destino" };
    const eliminated = duel.evaluate({ rosters });
    if (eliminated) return eliminated;
    if (startedAt && now >= startedAt + config.durationMin * 60000) {
      return { winnerTeam: rival, reason: "Se ha agotado el tiempo" };
    }
    return null;
  },
  objective({ uid, role, myTeam, roleTeam, roleName }) {
    if (uid === role) return "Eres el VIP: llega a 🏁 y aguanta 30 s";
    return myTeam === roleTeam ? `Protege a ${roleName} (VIP)` : `Elimina a ${roleName} (VIP)`;
  },
};
