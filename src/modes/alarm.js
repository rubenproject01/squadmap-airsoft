// Sirena generada por el navegador. El audio solo puede sonar tras un toque del jugador.
let audio = null;
const unlock = () => {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  audio ??= new Context();
  if (audio.state === "suspended") audio.resume();
};
let voiceReady = false;
window.addEventListener("pointerdown", () => {
  if (voiceReady || !window.speechSynthesis) return;
  voiceReady = true;
  window.speechSynthesis.speak(new SpeechSynthesisUtterance(" "));
});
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
  navigator.vibrate?.([800, 200, 800, 200, 800, 200, 800]);
}

// Aviso de ruta nueva: pitido, nombre del escuadrón en voz alta y vibración.
export function announce(word) {
  navigator.vibrate?.([400, 150, 400]);
  beep(1200, 0.2);
  if (!window.speechSynthesis) return;
  const voice = new SpeechSynthesisUtterance(word);
  voice.lang = "en-US";
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(voice);
}

// Capitán eliminado: tres tonos graves descendentes y vibración larga.
export function captainDown() {
  [520, 390, 260].forEach((frequency, i) => beep(frequency, i === 2 ? 0.9 : 0.35, i * 0.45));
  navigator.vibrate?.([200, 100, 200, 100, 900]);
}
