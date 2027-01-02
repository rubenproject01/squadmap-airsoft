import duel from "./duel.js";
import vip from "./vip.js";
import bomb from "./bomb.js";
import domination from "./domination.js";

// Para añadir un modo: crear su fichero (ver vip.js) y ponerlo aquí.
const pending = (name, idea) => ({
  ...duel,
  name,
  description: `${idea} En desarrollo: por ahora se gana como en Duelo de equipos.`,
});

export const MODES = [
  duel,
  bomb,
  vip,
  domination,
  pending("Capturar la bandera", "Capturar la bandera rival."),
  pending("MilSim", "Simulación militar."),
];

export const getMode = (name) => MODES.find((m) => m.name === name) || duel;

// Ficha común: objetivo, tiempo, reapariciones y GPS.
// Cada dato va suelto para que el traductor lo reconozca.
export function describeMode(mode, config) {
  const gps = typeof mode.gps === "function" ? mode.gps(config || {}) : mode.gps;
  return [
    ["Objetivo", mode.description],
    ["Tiempo de juego", mode.duration ? "SÍ" : "NO"],
    ["Reapariciones", mode.respawn ? "SÍ (por oleadas en tu base)" : "NO"],
    ["GPS requerido", gps ? "SÍ" : "NO"],
  ];
}
