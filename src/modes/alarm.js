// Sirena generada por el navegador. El audio solo puede sonar tras un toque del jugador.
let audio = null;
const unlock = () => {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  audio ??= new Context();
  if (audio.state === "suspended") audio.resume();
};
window.addEventListener("pointerdown", unlock);

export function beep(frequency = 880, seconds = 0.15, delay = 0) {
  if (audio?.state !== "running") return;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = "square";
  oscillator.frequency.value = frequency;
  gain.gain.value = 0.25;
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(audio.currentTime + delay);
  oscillator.stop(audio.currentTime + delay + seconds);
}

export function siren() {
  for (let i = 0; i < 12; i++) beep(i % 2 ? 660 : 990, 0.35, i * 0.4);
  navigator.vibrate?.([600, 200, 600, 200, 600]);
}
