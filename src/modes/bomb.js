import duel from "./duel.js";
import { distanceM } from "./vip.js";

const other = (team) => (team === "red" ? "blue" : "red");
const TEAMS = [["red", "Navy SEALs"], ["blue", "Army Rangers"]];
const HOLD_SECONDS = { arm: 10, defuse: 15 };
const ZONES = ["A", "B", "C", "D"];

// Botón de activar o desactivar por GPS: solo se habilita dentro de la zona.
function gpsAction({ config, position }, keys, seconds, verb, path) {
  if (!position) return { label: "Esperando señal GPS…", disabled: true };
  if (position.accuracy > Math.max(30, config.radius)) {
    return { label: `GPS poco preciso (±${Math.round(position.accuracy)} m)`, disabled: true };
  }
  const near = keys.filter((key) => config[key])
    .map((key) => ({ key, metres: distanceM(position, config[key]) }))
    .sort((a, b) => a.metres - b.metres)[0];
  if (!near) return null;
  const name = near.key.slice(-1);
  if (near.metres > config.radius) {
    return { label: `Zona ${name} a ${Math.round(near.metres)} m`, disabled: true };
  }
  return { label: `Mantén pulsado para ${verb} (zona ${name})`, hold: seconds, zone: near.key, path };
}
// Sin caracteres que se confunden (O/0, I/1).
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => [...crypto.getRandomValues(new Uint8Array(6))]
  .map((n) => ALPHABET[n % ALPHABET.length]).join("");

// No distingue mayúsculas y admite guiones o espacios.
export const normalizeCode = (value) => String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export const CODE_LENGTH = 6;
export const formatCode = (code) => `${code.slice(0, 3)}-${code.slice(3)}`;
// Quien organiza una partida con códigos los conoce: solo puede jugar atacando.
export function lockedTeam(info, uid) {
  return info?.mode === "Bomba" && info.modeConfig?.method !== "gps" && info.createdBy === uid
    ? info.modeConfig.attackTeam
    : null;
}

export default {
  name: "Bomba",
  description: "Los atacantes activan la bomba en una zona y los defensores deben desactivarla antes de que explote. " +
    "Con códigos impresos, o con GPS manteniendo pulsado el botón dentro de la zona. " +
    "Sin reaparición. Si un equipo entero cae sin bomba activada, gana el rival.",
  duration: { default: 20, min: 1, max: 180 },
  fields: [
    { key: "attackTeam", label: "Equipo atacante", options: TEAMS, default: "red" },
    { key: "method", label: "Cómo se activa", default: "codes",
      options: [["codes", "Códigos impresos"], ["gps", "Zonas GPS"]] },
    { key: "zones", label: "Zonas de activación", options: [1, 2, 3, 4, 5].map((n) => [n, n === 1 ? "1 zona" : `${n} zonas`]), default: 3,
      when: { method: "codes" } },
    { key: "fuseMin", label: "Cuenta atrás de explosión", default: 5,
      options: [3, 5, 7, 10].map((m) => [m, `${m} minutos`]) },
  ],
  radius: { default: 25, options: [5, 10, 15, 25], when: { method: "gps" } },
  // Con GPS se marca al menos la zona A; las demás son opcionales.
  points: ZONES.map((name, i) => ({
    key: `zone${name}`, label: `Zona ${name}`, icon: `☢️${name}`, optional: i > 0, when: { method: "gps" },
    circle: true, text: name, // en el mapa se dibuja el alcance de la zona, no un icono
  })),
  // Códigos secretos: se crean con la partida y solo los ve quien la organiza.
  createSecrets(config) {
    if (config.method === "gps") return null;
    return {
      bombCode: newCode(),
      zones: Object.fromEntries(Array.from({ length: config.zones }, () => [newCode(), true])),
    };
  },
  // Sin "bomb" todavía no se conoce su estado: no decidir nada.
  evaluate({ rosters, config, bomb, startedAt, now }) {
    if (!bomb) return null;
    const attack = config.attackTeam;
    const defend = other(attack);
    const out = (team) => rosters[team].every((p) => p.alive === false);
    if (bomb.defused) return { winnerTeam: defend, reason: "Bomba desactivada" };
    if (bomb.armed) {
      if (now >= bomb.armed.at + config.fuseMin * 60000) {
        return { winnerTeam: attack, reason: "La bomba ha explotado" };
      }
      return out(defend) ? { winnerTeam: attack, reason: "Defensores eliminados" } : null;
    }
    const eliminated = duel.evaluate({ rosters });
    if (eliminated) return eliminated;
    if (startedAt && now >= startedAt + config.durationMin * 60000) {
      return { winnerTeam: defend, reason: "Tiempo agotado sin activar la bomba" };
    }
    return null;
  },
  // Momento en el que acaba la cuenta atrás visible.
  deadline({ config, bomb, startedAt }) {
    return bomb?.armed
      ? bomb.armed.at + config.fuseMin * 60000
      : startedAt + config.durationMin * 60000;
  },
  objective({ myTeam, config, bomb }) {
    const attacking = myTeam === config.attackTeam;
    const where = bomb?.armed?.zone ? ` en zona ${bomb.armed.zone.slice(-1)}` : "";
    if (bomb?.armed) return attacking ? `☢️ Bomba${where}: defiéndela` : `☢️ ¡Desactiva la bomba${where}!`;
    return attacking ? "Activa la bomba" : "Impide que activen la bomba";
  },
  // Botón disponible para un jugador vivo.
  action(context) {
    const { myTeam, config, bomb } = context;
    if (!bomb || bomb.defused) return null;
    const attacking = myTeam === config.attackTeam;
    if (config.method === "gps") {
      if (attacking && !bomb.armed) {
        return gpsAction(context, ZONES.map((z) => `zone${z}`), HOLD_SECONDS.arm, "activar", "bomb/armed");
      }
      return !attacking && bomb.armed
        ? gpsAction(context, [bomb.armed.zone], HOLD_SECONDS.defuse, "desactivar", "bomb/defused")
        : null;
    }
    const bombField = { key: "bombCode", label: "Código de la bomba" };
    if (attacking && !bomb.armed) {
      return { label: "☢️ Activar bomba", path: "bomb/armed",
        fields: [{ key: "zoneCode", label: "Código de la zona" }, bombField] };
    }
    if (!attacking && bomb.armed) {
      return { label: "🚫☢️ Desactivar bomba", path: "bomb/defused", fields: [bombField] };
    }
    return null;
  },
};
