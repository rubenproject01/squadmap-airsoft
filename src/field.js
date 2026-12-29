// Las arenas salen de public/Fields (ver vite.config.js).
import ARENAS from "virtual:arenas";

export { ARENAS };

export const GAME_MODES = [
  "Duelo de equipos",
  "Capturar la bandera",
  "Dominación",
  "Bomba",
  "VIP",
  "CQB",
  "Milsim",
];

// Arena en uso. Las partidas antiguas, sin arena guardada, usan la primera.
export const FIELD = { ...ARENAS[0] };

export function selectArena(id) {
  const arena = ARENAS.find((a) => a.id === id) || ARENAS[0];
  if (arena.id === FIELD.id) return false;
  Object.assign(FIELD, arena);
  return true;
}
