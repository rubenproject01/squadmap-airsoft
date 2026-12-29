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
// Si un objeto trae "fill", "stroke" o "fill-opacity" en el GeoJSON, mandan esos.
export const styled = (property, fallback) => ["coalesce", ["get", property], fallback];
export const OTHERS_FILL = styled("fill", byType(0, "#9ca3af")); // gris: sin tipo o desconocido
export const OTHERS_LINE = styled("stroke", byType(1, "#e5e7eb"));
export const OTHERS_OPACITY = styled("fill-opacity", 0.65);
export const BUILD_FILL = styled("fill", "#b9a58a");
export const BUILD_LINE = styled("stroke", "#f0d6a5");
export const BUILD_OPACITY = styled("fill-opacity", 0.45);
