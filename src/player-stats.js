// Estadísticas calculadas a partir de los resultados reales guardados en cada partida.
import { dbRef, get, set, serverTimestamp } from "./firebase.js";

// Anota que este jugador ha entrado en la partida (una sola vez).
export async function recordPlayedGame(uid, game) {
  try {
    const entry = dbRef(`playerStats/${uid}/games/${game}`);
    if (!(await get(entry)).exists()) await set(entry, serverTimestamp());
  } catch (error) {
    console.warn("No se pudo registrar la partida en las estadísticas:", error);
  }
}

export async function loadPlayerStats(uid) {
  const index = (await get(dbRef(`playerStats/${uid}/games`))).val() || {};
  const results = await Promise.all(
    Object.keys(index).map(async game => (await get(dbRef(`games/${game}/result`))).val())
  );
  const stats = { played: 0, wins: 0, losses: 0, draws: 0, survived: 0, eliminated: 0, durationMs: 0 };

  for (const result of results) {
    if (!result) continue; // en curso o cerrada sin resultado
    for (const team of ["red", "blue"]) {
      const me = Object.values(result.players?.[team] || {}).find(p => p?.uid === uid);
      if (!me) continue;
      stats.played++;
      if (result.winnerTeam === "draw") stats.draws++;
      else if (result.winnerTeam === team) stats.wins++;
      else stats.losses++;
      if (me.alive) stats.survived++;
      else stats.eliminated++;
      stats.durationMs += Number(result.durationMs) || 0;
      break;
    }
  }
  return stats;
}
