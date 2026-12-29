// Las arenas salen de public/Fields (ver vite.config.js).
import ARENAS from "virtual:arenas";

export { ARENAS };

// Arena en uso. Las partidas antiguas, sin arena guardada, usan la primera.
export const FIELD = { ...ARENAS[0] };

export function selectArena(id) {
  const arena = ARENAS.find((a) => a.id === id) || ARENAS[0];
  if (arena.id === FIELD.id) return false;
  Object.assign(FIELD, arena);
  return true;
}

// Color de cada objeto de la capa Others según su propiedad "Tipo":
// [relleno, borde]. Para un tipo nuevo, añade una línea (en minúsculas).
const TYPES = {
  escaleras: ["#3b82f6", "#bfdbfe"],
  entradas: ["#32c878", "#b9ffd3"],
};
const byType = (i, other) => ["match", ["downcase", ["to-string", ["get", "Tipo"]]],
  ...Object.entries(TYPES).flatMap(([type, colors]) => [type, colors[i]]), other];
export const OTHERS_FILL = byType(0, "#9ca3af"); // gris: sin tipo o desconocido
export const OTHERS_LINE = byType(1, "#e5e7eb");
