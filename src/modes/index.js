import duel from "./duel.js";
import vip from "./vip.js";

// Para añadir un modo: crear su fichero (ver vip.js) y ponerlo aquí.
const pending = (name, idea) => ({
  ...duel,
  name,
  description: `${idea} Reglas propias en desarrollo: por ahora se gana como en Duelo de equipos.`,
});

export const MODES = [
  duel,
  pending("Capturar la bandera", "Capturar la bandera rival."),
  pending("Dominación", "Controlar zonas del campo."),
  pending("Bomba", "Colocar o desactivar una bomba."),
  vip,
  pending("CQB", "Combate en espacios cerrados."),
  pending("Milsim", "Simulación militar."),
];

export const getMode = (name) => MODES.find((m) => m.name === name) || duel;
