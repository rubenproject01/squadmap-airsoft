// Estadísticas: cada partida terminada se resume en gameHistory, que pueden
// leer todos los jugadores para compararse con el resto.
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

// Lo intentan todos los móviles al ver el resultado; Firebase admite el primero.
export async function recordHistory(game, result) {
  try {
    const [info, captains, vip, bomb, status] = await Promise.all(
      ["info", "captains", "vip", "bomb", "teamStatus"].map(
        async (path) => (await get(dbRef(`games/${game}/${path}`))).val() || null),
    );
    const durationMs = Number(result.durationMs) || 0;
    const players = {};
    for (const team of ["red", "blue"]) {
      for (const p of Object.values(result.players?.[team] || {})) {
        const diedAt = Number(status?.[team]?.[p.uid]?.deadAt) || 0;
        const alive = p.alive === true;
        players[p.uid] = {
          name: p.name || "Jugador",
          team,
          captain: captains?.[team] === p.uid,
          alive,
          survivalMs: alive || !diedAt
            ? durationMs
            : Math.min(durationMs, Math.max(0, diedAt - result.startedAt)),
        };
      }
    }
    await set(dbRef(`gameHistory/${game}/${Math.round(result.endedAt)}`), {
      arena: info?.arena || "",
      mode: info?.mode || "Duelo de equipos",
      createdBy: info?.createdBy || "",
      endedAt: result.endedAt,
      durationMs,
      winnerTeam: result.winnerTeam,
      zoneMs: result.zoneMs || null,
      vip: info?.mode === "VIP" ? vip || "" : "",
      attackTeam: info?.mode === "Bomba" ? info.modeConfig?.attackTeam || "" : "",
      armedBy: bomb?.armed?.uid || "",
      defusedBy: bomb?.defused?.uid || "",
      players,
    });
  } catch (error) {
    // Normal si otro móvil ya guardó el resumen.
    console.info("Resumen de la partida no guardado:", error.message);
  }
}

export async function loadHistory() {
  const all = (await get(dbRef("gameHistory"))).val() || {};
  return Object.entries(all).flatMap(([game, entries]) =>
    // Un solo resumen por partida terminada.
    [...new Map(Object.values(entries).map((e) => [e.endedAt, { ...e, game }])).values()]);
}

const emptyPlayer = () => ({
  played: 0, timeMs: 0, wins: 0, survived: 0, captain: 0, captainWins: 0, captainSurvived: 0,
  attack: 0, armed: 0, defend: 0, defused: 0, asVip: 0, vipSurvived: 0, vsVip: 0, vipKilled: 0,
  modes: {}, lives: 0, captainLives: 0, domPlayed: 0, zoneMs: 0,
});
const ratio = (n, d) => (d ? n / d : null);
const average = (values) => {
  const list = values.filter((v) => v !== null);
  return list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;
};

export function computeStats(history, uid, { arena = "", mode = "", from = 0, to = Infinity } = {}) {
  const games = history.filter((g) => (!arena || g.arena === arena) &&
    (!mode || g.mode === mode) && g.endedAt >= from && g.endedAt <= to);
  const all = new Map();
  const mates = new Map();
  for (const g of games) {
    const players = g.players || {};
    const vipPlayer = g.vip ? players[g.vip] : null;
    for (const [id, p] of Object.entries(players)) {
      if (!all.has(id)) all.set(id, emptyPlayer());
      const s = all.get(id);
      const won = g.winnerTeam === p.team;
      s.played++;
      s.timeMs += g.durationMs;
      s.wins += won;
      const dom = g.mode === "Dominación"; // con reaparición no se mide la supervivencia
      s.lives += !dom;
      s.captainLives += !dom && p.captain;
      s.survived += !dom && p.alive;
      if (dom && g.zoneMs) { s.domPlayed++; s.zoneMs += g.zoneMs[p.team] || 0; }
      s.captain += p.captain;
      s.captainWins += p.captain && won;
      s.captainSurvived += !dom && p.captain && p.alive;
      const m = (s.modes[g.mode] ||= { played: 0, survivalMs: 0 });
      m.played++;
      m.survivalMs += p.survivalMs || 0;
      if (g.attackTeam) {
        if (p.team === g.attackTeam) { s.attack++; s.armed += g.armedBy === id; }
        else { s.defend++; s.defused += g.defusedBy === id; }
      }
      if (vipPlayer) {
        if (id === g.vip) { s.asVip++; s.vipSurvived += p.alive; }
        // Cuenta para todo el equipo rival cuando el VIP muere.
        else if (p.team !== vipPlayer.team) { s.vsVip++; s.vipKilled += !vipPlayer.alive; }
      }
    }
    const me = players[uid];
    if (!me) continue;
    for (const [id, p] of Object.entries(players)) {
      if (id === uid || p.team !== me.team) continue;
      const mate = mates.get(id) || { name: p.name, together: 0, wins: 0, survived: 0, lives: 0, last: 0 };
      mate.together++;
      mate.wins += g.winnerTeam === me.team;
      mate.lives += g.mode !== "Dominación";
      mate.survived += g.mode !== "Dominación" && me.alive; // tu supervivencia, no la suya
      if (g.endedAt >= mate.last) { mate.last = g.endedAt; mate.name = p.name; }
      mates.set(id, mate);
    }
  }
  const mine = all.get(uid) || emptyPlayer();
  const others = [...all].filter(([id]) => id !== uid).map(([, s]) => s);
  const metric = (num, den) => ({
    count: mine[num],
    total: mine[den],
    mine: ratio(mine[num], mine[den]),
    rest: average(others.map((s) => ratio(s[num], s[den]))),
  });
  const modeNames = [...new Set(games.map((g) => g.mode))].filter((name) => name !== "Dominación");
  return {
    played: mine.played,
    timeMs: mine.timeMs,
    created: games.filter((g) => g.createdBy === uid).length,
    wins: metric("wins", "played"),
    survived: metric("survived", "lives"),
    captain: metric("captain", "played"),
    captainWins: metric("captainWins", "captain"),
    captainSurvived: metric("captainSurvived", "captainLives"),
    zoneTime: metric("zoneMs", "domPlayed"), // media por partida
    modes: modeNames.map((name) => ({
      name,
      played: mine.modes[name]?.played || 0,
      mine: ratio(mine.modes[name]?.survivalMs || 0, mine.modes[name]?.played || 0),
      rest: average(others.map((s) => ratio(s.modes[name]?.survivalMs || 0, s.modes[name]?.played || 0))),
    })),
    armed: metric("armed", "attack"),
    defused: metric("defused", "defend"),
    vipSurvived: metric("vipSurvived", "asVip"),
    vipKilled: metric("vipKilled", "vsVip"),
    // Mínimo 3 partidas juntos, ordenados por % de victorias.
    mates: [...mates.values()].filter((m) => m.together >= 3)
      .sort((a, b) => b.wins / b.together - a.wins / a.together || b.together - a.together)
      .slice(0, 10),
  };
}
