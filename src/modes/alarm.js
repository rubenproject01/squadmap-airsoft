// Sirena generada por el navegador. El audio solo puede sonar tras un toque del jugador.
let audio = null;
// Un jugador eliminado no recibe ningún sonido ni vibración.
let isMuted = () => false;
export function muteWhen(check) {
  isMuted = check;
}
const playing = new Set();
export function vibrate(pattern) {
  if (!isMuted()) navigator.vibrate?.(pattern);
}
// Corta lo que esté sonando en el momento de morir.
export function stopAlerts() {
  playing.forEach((oscillator) => oscillator.stop());
  playing.clear();
  window.speechSynthesis?.cancel();
  navigator.vibrate?.(0);
}
function say(text) {
  if (isMuted() || !window.speechSynthesis) return;
  const voice = new SpeechSynthesisUtterance(text);
  voice.lang = "en-US";
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(voice);
}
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
  if (isMuted() || audio?.state !== "running") return;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = "square";
  oscillator.frequency.value = frequency;
  gain.gain.value = 0.25;
  oscillator.connect(gain).connect(audio.destination);
  playing.add(oscillator);
  oscillator.onended = () => playing.delete(oscillator);
  oscillator.start(audio.currentTime + delay);
  oscillator.stop(audio.currentTime + delay + seconds);
}

export function siren() {
  for (let i = 0; i < 12; i++) beep(i % 2 ? 660 : 990, 0.35, i * 0.4);
  vibrate([800, 200, 800, 200, 800, 200, 800]);
}

// Aviso de ruta nueva: pitido, nombre del escuadrón en voz alta y vibración.
export function announce(word) {
  vibrate([400, 150, 400]);
  beep(1200, 0.2);
  say(word);
}

// Capitán eliminado: tres tonos graves descendentes y vibración larga.
export function captainDown() {
  [520, 390, 260].forEach((frequency, i) => beep(frequency, i === 2 ? 0.9 : 0.35, i * 0.45));
  vibrate([200, 100, 200, 100, 900]);
  setTimeout(() => say("Your captain is down"), 1800); // tras los tonos
}
