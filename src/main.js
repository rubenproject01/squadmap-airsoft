import "./i18n.js";
document.getElementById("current-year").textContent =
  new Date().getFullYear();

import maplibregl from "maplibre-gl";
import { FIELD, ARENAS, selectArena, OTHERS_FILL, OTHERS_LINE, OTHERS_OPACITY, BUILD_FILL, BUILD_LINE, BUILD_OPACITY } from "./field.js";
import { MODES, getMode , describeMode } from "./modes/index.js";
import { createModeSetup, zoneCircle } from "./modes/setup.js";
import { normalizeCode, formatCode, lockedTeam, CODE_LENGTH } from "./modes/bomb.js";
import { beep, siren, announce, captainDown, vibrate, muteWhen, stopAlerts } from "./modes/alarm.js";
import { createSoloPlan, parsePlanFile } from "./solo-plan.js";
import { recordPlayedGame, recordHistory } from "./player-stats.js";
import { createStatsView } from "./stats-view.js";
import {
  initializeFirebase,
  createPlayerAccount,
  signInPlayer,
  signInAdmin,
  signOutCurrentUser,
  changePassword,
  resetPassword,
  dbRef,
  set,
  update,
  onValue,
  onDisconnect,
  serverTimestamp,
  remove,
  get,
  runTransaction,
  increment
} from "./firebase.js";

// ============================================
// SQUADMAP - PANTALLA SIEMPRE ENCENDIDA
// ============================================
let squadMapWakeLock = null;

async function mantenerPantallaEncendida() {
  if (!("wakeLock" in navigator)) return;

  if (document.visibilityState !== "visible") return;

  if (squadMapWakeLock && !squadMapWakeLock.released) return;

  try {
    squadMapWakeLock =
      await navigator.wakeLock.request("screen");

    console.log("SquadMap: pantalla activa");

    squadMapWakeLock.addEventListener("release", () => {
      squadMapWakeLock = null;
    });

  } catch (error) {
    console.log("SquadMap: Wake Lock no disponible", error);
    squadMapWakeLock = null;
  }
}

// Intentar activar al abrir SquadMap
mantenerPantallaEncendida();

// Activar también al interactuar con la aplicación
document.addEventListener(
  "pointerdown",
  mantenerPantallaEncendida
);

// Recuperar el bloqueo al volver a la aplicación
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    mantenerPantallaEncendida();
  }
});
// ============================================



// Los estilos se cargan desde el <link> de index.html para funcionar también
// cuando GitHub Pages sirve la rama main directamente sin compilar Vite.
const ADMIN_UID = "iEnHEWE4qNd7yFYEnJV9seoeQpp2";
const INITIAL_CREDITS = 20;
const NO_CREDITS_MESSAGE =
  "No tienes créditos para jugar. Contacta con el administrador.";
const $ = (id) => document.getElementById(id);
const state = {
  map: null,
  uid: null,
  email: "",
  name: "",
  game: "",
  team: "",
  watchId: null,
  currentLocation: null,
  mapFollowing: false,
  mapFollowResumeTimer: null,
  lastFollowCenter: null,
  planHoldCounts: {},
  mapClick: null,
  placingEnemy: false,
  placingOrder: false,
  startConfirmations: {},
  startCountdownEndsAt: 0,
  startCountdownInterval: null,
  startCountdownTimer: null,
  activating: false,
markers: new Map(),
markerExpiries: new Map(),
offscreenLayer: null,
offscreenIndicators: new Map(),
  deviceHeading: null,
deviceOrientationHandler: null,
deviceOrientationStarted: false,
  
  gameUnsubs: [],
  adminUnsubs: [],
  adminGameUnsubs: [],
  lobbyUnsubs: [],
  planningMap: null,
planUnsub: null,
captainPlans: {},
selectedPlanSquad: "alfa",
planDrafts: {
  alfa: [],
  beta: [],
  charlie: []
},
planUndo: {
  alfa: [],
  beta: [],
  charlie: []
},
planRedo: {
  alfa: [],
  beta: [],
  charlie: []
},
planWriteQueues: {},
planEditing: false,
planDirty: false,
planGameEditing: false,
planGamePlacingSquad: null,
planGameToolsVisible: false,
planGamePendingPointSquad: null,
planLongPressTimer: null,
planSuppressNextClick: null,
  lobby: {},
  captains: {},
  squads: {},
  teamPlayerData: {},
  adminLobby: {},
  adminCaptains: {},
  adminGame: "",
  adminInLobby: false,
  adminJoinedTeam: "",
  started: false,
  dead: false,
  gameOver: false,
  gameStartedAt: 0,
  gameResultShown: false,
  captainDeathAlertDismissed: false,
  lobbySquadsChanged: false,
  lobbyPlanChanged: false,
};
muteWhen(() => state.dead);
// Que mantener el dedo no abra los menús de copiar o buscar del móvil.
document.addEventListener("contextmenu", (event) => {
  if (!event.target.closest("input, textarea")) event.preventDefault();
});
let serverTimeOffset = 0;
// Las reglas de Firebase comparan con la hora del servidor, no la del móvil.
const serverNow = () => Date.now() + serverTimeOffset;
// Nombres visibles. Las claves internas (alfa, beta) no cambian: se usan en
// la base de datos, las reglas de Firebase y los estilos.
const SQUAD_NAMES = { alfa: "Alpha", beta: "Bravo", charlie: "Charlie" };
const squadName = (squad) => SQUAD_NAMES[squad] || squad;
const SQUAD_COLORS = { alfa: "#4f9d69", beta: "#c7a747", charlie: "#8b6bb1" };
const SQUAD_DARK_COLORS = { alfa: "#244b32", beta: "#66551f", charlie: "#443258" };
const ENEMY_ICON = `
  <svg class="enemy-crosshair" viewBox="0 0 48 48" aria-hidden="true">
    <circle cx="24" cy="24" r="19" />
    <path d="M24 2v44 M2 24h44" />
    <path d="M20 9h8 M20 39h8 M9 20v8 M39 20v8" />
  </svg>
`;

function squadBadgeSvg(squad) {
  const key = ["alfa", "beta", "charlie"].includes(squad)
    ? squad
    : "alfa";

  const letter = {
    alfa: "A",
    beta: "B",
    charlie: "C"
  }[key];

  const color = SQUAD_COLORS[key];

  return `
    <svg class="squad-badge-icon" viewBox="0 0 32 32"
         xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path
        d="M5 2 H27 V21 L16 30 L5 21 Z"
        fill="${color}"
        stroke="#fff"
        stroke-width="2.2"
        stroke-linejoin="round"
      />
      <text x="16" y="14.5"
        text-anchor="middle"
        font-size="12"
        font-weight="900"
        fill="#fff">${letter}</text>
      <path
        d="M9 17 L16 21 L23 17 M9 21 L16 25 L23 21"
        fill="none"
        stroke="#fff"
        stroke-width="1.8"
        stroke-linejoin="miter"
      />
    </svg>
  `;
}

function squadFor(uid) { return state.squads?.[uid] || "alfa"; }
// Jugadores del equipo que están en la partida. No todos tienen escuadrón
// guardado: quien no lo tenga cuenta como Alfa (ver squadFor).
function gameMemberUids() { return Object.keys(state.teamPlayerData || {}); }
function applySquadTheme() {
  const squad = squadFor(state.uid);
  const tint = SQUAD_COLORS[squad] || SQUAD_COLORS.alfa;
  const panel = $("game-panel");
  if (panel) {
    panel.style.setProperty("--squad-tint", tint);
    panel.dataset.squad = squad;
  }
  if (state.game) updateGameHeading();
}
function updateGameHeading() {
  $("game-label").textContent = `${state.game} - ${getMode(state.lobbyInfo?.mode).name}`;
  $("player-label").textContent =
    `${state.name} - ${squadName(squadFor(state.uid))}${state.dead ? " · MUERTO" : ""}`;
  $("player-label").style.color = SQUAD_COLORS[squadFor(state.uid)] || "";
}
function askDeathConfirmation() {
  const dialog = $("death-confirm-dialog");
  if (!dialog?.showModal) return Promise.resolve(window.confirm("¿Confirmas que estas MUERTO en esta partida?"));
  return new Promise((resolve) => {
    const finish = (accepted) => {
      dialog.close();
      $("death-confirm-accept").removeEventListener("click", accept);
      $("death-confirm-cancel").removeEventListener("click", cancel);
      dialog.removeEventListener("cancel", onCancel);
      resolve(accepted);
    };
    const accept = () => finish(true);
    const cancel = () => finish(false);
    const onCancel = (event) => { event.preventDefault(); finish(false); };
    $("death-confirm-accept").addEventListener("click", accept);
    $("death-confirm-cancel").addEventListener("click", cancel);
    dialog.addEventListener("cancel", onCancel);
    dialog.showModal();
  });
}
let toastTimer;
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const code = (v) =>
  v
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "");
const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

function askHelpConfirmation() {
  const dialog = $("help-confirm-dialog");

  if (!dialog?.showModal) {
    return Promise.resolve(
      window.confirm(
        "¿Confirmas que necesitas ayuda? Se enviará una señal SOS."
      )
    );
  }

  return new Promise((resolve) => {
    const finish = (accepted) => {
      dialog.close();
      $("help-confirm-accept").removeEventListener("click", accept);
      $("help-confirm-cancel").removeEventListener("click", cancel);
      dialog.removeEventListener("cancel", onCancel);
      resolve(accepted);
    };

    const accept = () => finish(true);
    const cancel = () => finish(false);
    const onCancel = (event) => {
      event.preventDefault();
      finish(false);
    };

    $("help-confirm-accept").addEventListener("click", accept);
    $("help-confirm-cancel").addEventListener("click", cancel);
    dialog.addEventListener("cancel", onCancel);

    dialog.showModal();
  });
}


function toast(m) {
  $("toast").textContent = m;
  $("toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").classList.remove("show"), 3200);
}
function showOnly(id) {
  $("show-admin-btn").classList.toggle("hidden", id !== "setup-panel");
  [
    "setup-panel",
    "join-panel",
    "stats-panel",
    "soloplan-panel",
    "register-panel",
    "password-panel",
    "forgot-panel",
    "admin-login-panel",
    "admin-panel",
    "team-panel",
    "lobby-panel",
    "game-panel",
  ].forEach((x) => $(x).classList.toggle("hidden", x !== id));
  if (id === "game-panel") setTimeout(() => state.map?.resize(), 100);
}
function unsub(list) {
  list.splice(0).forEach((fn) => fn());
}
function clearPlayerSession() {
  state.creditsUnsub?.();
  state.creditsUnsub = null;
  state.createGameUnsub?.();
  state.createGameUnsub = null;
  state.canCreateGame = false;
  $("menu-create-btn").classList.add("hidden");
  unsub(state.adminGameUnsubs);
  state.uid = null;
  state.email = "";
  state.name = "";
  state.game = "";
  state.team = "";
  $("game-code").value = "";
  $("setup-error").textContent = "";
  $("stats-content").classList.add("hidden");
  $("player-login-form").classList.remove("hidden");
  $("player-session").classList.add("hidden");
  $("player-password").value = "";
}
function showPlayerSession(profile) {
  state.name = profile.nickname;
  $("logged-player-name").textContent = profile.nickname;
  state.creditsUnsub?.();
  state.creditsUnsub = onValue(
    dbRef(`profiles/${state.uid}/credits`),
    (s) => {
      const credits = Number(s.val()) || 0;
      $("logged-player-name").textContent =
        `${profile.nickname} (${credits} ${credits === 1 ? "crédito" : "créditos"})`;
    },
    () => {},
  );
  state.createGameUnsub?.();
  state.createGameUnsub = onValue(
    dbRef(`profiles/${state.uid}/createGame`),
    (s) => {
      state.canCreateGame = s.val() === true;
      $("menu-create-btn").classList.toggle("hidden", !state.canCreateGame);
    },
    () => {},
  );
  $("player-login-form").classList.add("hidden");
  $("player-session").classList.remove("hidden");
}
function setConnection() {
  const ok = navigator.onLine;
  $("connection-pill").textContent = ok ? "Conectado" : "Sin conexión";
  $("connection-pill").className = `pill ${ok ? "online" : "offline"}`;
}
window.addEventListener("online", setConnection);
window.addEventListener("offline", setConnection);
setConnection();
async function registerPlayer() {
  const status = $("register-status"),
    email = $("register-email").value.trim().toLowerCase(),
    pw = $("register-password").value;
  status.textContent = "";
  if (
    !validEmail(email) ||
    pw.length < 6 ||
    pw !== $("register-password-confirm").value
  ) {
    status.textContent =
      "Comprueba correo y contraseña (mínimo 6 caracteres y confirmación idéntica).";
    return;
  }
  $("register-btn").disabled = true;
  try {
    let s;
    try {
      s = await createPlayerAccount(email, pw);
    } catch (e) {
      if (e.code !== "auth/email-already-in-use") throw e;
      s = await signInPlayer(email, pw);
    }
    const profile = await get(dbRef(`profiles/${s.uid}`));
    if (profile.exists()) {
      status.textContent =
        "La cuenta ya tiene perfil. Inicia sesión o consulta al administrador.";
      return;
    }
    const r = dbRef(`registrationRequests/${s.uid}`),
      old = await get(r);
    if (!old.exists())
      await set(r, {
        email: s.user.email.toLowerCase(),
        status: "pending",
        requestedAt: serverTimestamp(),
      });
    status.textContent = "Solicitud pendiente de aprobación del administrador.";
    $("register-password").value = "";
    $("register-password-confirm").value = "";
  } catch (e) {
    status.textContent = `No se pudo completar el registro: ${e.message}`;
  } finally {
    await signOutCurrentUser().catch(() => {});
    $("register-btn").disabled = false;
  }
}
async function playerLogin() {
  const email = $("player-email").value.trim().toLowerCase(),
    pw = $("player-password").value,
    status = $("player-login-status");
  status.textContent = "";
  if (!validEmail(email) || !pw) {
    status.textContent = "Introduce correo y contraseña.";
    return;
  }
  try {
    const s = await signInPlayer(email, pw),
      snap = await get(dbRef(`profiles/${s.uid}`));
    if (
      !snap.exists() ||
      snap.val().active !== true ||
      snap.val().email !== s.user.email?.toLowerCase()
    )
      throw Error("Tu cuenta no está aprobada o está desactivada.");
    state.uid = s.uid;
    state.email = email;
    showPlayerSession(snap.val());
    $("player-password").value = "";
    toast(`Bienvenido, ${state.name}.`);
  } catch (e) {
    await signOutCurrentUser().catch(() => {});
    clearPlayerSession();
    status.textContent = e.message;
  }
}
async function restoreSession() {
  try {
    const s = await initializeFirebase();
    if (!s.user || s.user.isAnonymous) return;
    if (s.uid === ADMIN_UID) {
      state.uid = s.uid;
      state.email = s.user.email;
      $("admin-identity").textContent = s.user.email;
      showOnly("admin-panel");
      loadAdmin();
      return;
    }
    const snap = await get(dbRef(`profiles/${s.uid}`));
    if (
      !snap.exists() ||
      snap.val().active !== true ||
      snap.val().email !== s.user.email?.toLowerCase()
    ) {
      await signOutCurrentUser();
      return;
    }
    state.uid = s.uid;
    state.email = s.user.email;
    $("player-email").value = state.email;
    showPlayerSession(snap.val());
    await restoreCurrentGame();
  } catch (e) {
    $("player-login-status").textContent =
      `No se pudo recuperar la sesión: ${e.message}`;
  }
}
async function logout() {
  await leaveGame(true);
  unsub(state.adminUnsubs);
  unsub(state.adminGameUnsubs);
  await signOutCurrentUser();
  clearPlayerSession();
  state.adminInLobby = false;
  state.adminJoinedTeam = "";
  showOnly("setup-panel");
  toast("Sesión cerrada.");
}
async function savePassword() {
  const a = $("new-password").value,
    b = $("confirm-password").value;
  if (a.length < 6 || a !== b) {
    $("password-status").textContent =
      "Contraseñas distintas o demasiado cortas.";
    return;
  }
  try {
    await changePassword(a);
    $("password-status").textContent = "Contraseña actualizada.";
    $("new-password").value = "";
    $("confirm-password").value = "";
    showOnly("setup-panel");
  } catch (e) {
    $("password-status").textContent =
      e.code === "auth/requires-recent-login"
        ? "Vuelve a iniciar sesión antes de cambiarla."
        : e.message;
  }
}
/* ============================================================
   PARTIDA ÚNICA POR JUGADOR
============================================================ */

async function getCurrentGame(uid) {

  const snap = await get(
    dbRef(`playerCurrentGame/${uid}`)
  );

  return snap.exists() ? snap.val() : null;
}

// Libera a todos los participantes de una partida cerrada. Devuelve cuántos no se pudo.
async function releaseAllPlayers(game) {
  const read = (path) => get(dbRef(`games/${game}/${path}`)).then((s) => s.val() || {}).catch(() => ({}));
  const [lobby, red, blue, redStatus, blueStatus] = await Promise.all(
    ["lobby", "teamPlayers/red", "teamPlayers/blue", "teamStatus/red", "teamStatus/blue"].map(read));
  const uids = Object.keys({ ...lobby, ...red, ...blue, ...redStatus, ...blueStatus });
  const done = await Promise.allSettled(uids.map((uid) => releaseGame(uid, game)));
  return done.filter((r) => r.status === "rejected").length;
}

async function reserveGame(uid, game) {
  // Una reserva que apunta a una partida cerrada no bloquea.
  const previous = await getCurrentGame(uid);
  if (previous && previous !== game) {
    const status = await get(dbRef(`games/${previous}/info/status`)).catch(() => null);
    if (status?.val() === "closed") await releaseGame(uid, previous);
  }

  const result = await runTransaction(
    dbRef(`playerCurrentGame/${uid}`),
    current => {

      if (current === null || current === game) {
        return game;
      }

      return;
    },
    {
      applyLocally: false
    }
  );

  if (!result.committed) {
    throw new Error(
      "Ya tienes otra partida asignada. Debe cerrarse antes de entrar en una nueva."
    );
  }
}

async function releaseGame(uid, game) {

  const result = await runTransaction(
    dbRef(`playerCurrentGame/${uid}`),
    current => {

      if (current === game) {
        return null;
      }

      return;
    },
    {
      applyLocally: false
    }
  );

  return result.committed;
}

async function requireCredits() {
  const credits = (await get(dbRef(`profiles/${state.uid}/credits`))).val();
  if (!(credits >= 1)) throw Error(NO_CREDITS_MESSAGE);
}

async function joinGame() {
  const g = code($("game-code").value);
  $("setup-error").textContent = "";
  if (!g) {
    $("setup-error").textContent = "Introduce el código.";
    return;
  }
  try {
    const s = await initializeFirebase();
    if (!state.uid || s.uid !== state.uid)
      throw Error("Inicia sesión primero.");
    const p = await get(dbRef(`profiles/${state.uid}`));
    if (
      !p.exists() ||
      p.val().active !== true ||
      p.val().email !== s.user.email?.toLowerCase()
    )
      throw Error("Perfil no autorizado.");
    const info = await get(dbRef(`games/${g}/info`));
    if (!info.exists() || !["waiting", "active"].includes(info.val().status))
      throw Error("Partida inexistente o cerrada.");
    state.game = g;
    const me = await get(dbRef(`games/${g}/lobby/${state.uid}`));
    if (me.exists()) {
      if (info.val().status === "waiting") {
        await requireCredits();
        // Recupera la reserva si había salido de la sala.
        await reserveGame(state.uid, g);
      } else {
        const paid = await get(dbRef(`creditCharges/${g}/${state.uid}`));
        if (paid.val() !== true) {
          if ((await getCurrentGame(state.uid)) !== g)
            throw Error("La partida ya ha comenzado y saliste antes de empezar.");
          await requireCredits();
        }
      }
      state.team = me.val().team;
      await applyGameSettings(state.game);
      enterLobby();
    } else if (info.val().status === "waiting") {
      await requireCredits();
      $("team-game-label").textContent = `Partida ${g}`;
      showOnly("team-panel");
    } else throw Error("La partida ya ha comenzado y no estás inscrito.");
  } catch (e) {
    state.game = "";
    $("setup-error").textContent = e.message;
  }
}
const LOCKED_MESSAGE =
  "Como organizador conoces el código de la bomba: solo puedes jugar en el equipo atacante.";
function requireAllowedTeam(info, uid, team) {
  const locked = lockedTeam(info, uid);
  if (locked && locked !== team) throw Error(LOCKED_MESSAGE);
}
async function chooseTeam(team) {
  $("team-error").textContent = "";
  try {
    const g = state.game,
      info = await get(dbRef(`games/${g}/info`));
    if (info.val()?.status !== "waiting")
      throw Error("La partida ya no está en espera.");
    requireAllowedTeam(info.val(), state.uid, team);
    await requireCredits();
    await reserveGame(state.uid, g);
    await set(dbRef(`games/${g}/lobby/${state.uid}`), {
      name: state.name,
      team,
      joinedAt: serverTimestamp(),
    });
    state.team = team;
    await applyGameSettings(state.game);
    enterLobby();
  } catch (e) {
    $("team-error").textContent = e.message;
  }
}
function sortTeamEntries(group, captainUid, groupBySquad = false) {
  const originalOrder = new Map(group.map(([uid], index) => [uid, index]));
  const validSquads = ["alfa", "beta", "charlie"];
  const captainSquad = validSquads.includes(squadFor(captainUid))
    ? squadFor(captainUid)
    : "alfa";
  const squadOrder = groupBySquad
    ? [...new Set([captainSquad, ...validSquads])]
    : [];
  const squadRank = new Map(squadOrder.map((squad, index) => [squad, index]));

  return [...group].sort(([uidA], [uidB]) => {
    // El capitán siempre aparece primero, independientemente de su escuadrón.
    if (uidA === captainUid && uidB !== captainUid) return -1;
    if (uidB === captainUid && uidA !== captainUid) return 1;

    // Solo el equipo del jugador se agrupa por escuadrón.
    if (groupBySquad) {
      const squadA = validSquads.includes(squadFor(uidA)) ? squadFor(uidA) : "alfa";
      const squadB = validSquads.includes(squadFor(uidB)) ? squadFor(uidB) : "alfa";
      const rankDifference = (squadRank.get(squadA) ?? 99) - (squadRank.get(squadB) ?? 99);
      if (rankDifference !== 0) return rankDifference;
    }

    // Mantener el orden original cuando no hay prioridad adicional.
    return originalOrder.get(uidA) - originalOrder.get(uidB);
  });
}

function renderTeams(target, players, captains, admin = false) {
  const entries = Object.entries(players || {});
  $(target).innerHTML = ["red", "blue"]
    .map((team) => {
      let group = entries.filter(([, player]) => player?.team === team);
      const captain = captains?.[team];
      const onAdmin = target === "admin-lobby";
      const role = getMode(onAdmin ? state.adminMode : state.lobbyInfo?.mode).role;
      const roleUid = onAdmin ? state.adminVip : state.vip;
      const info = onAdmin ? state.adminInfo : state.lobbyInfo;
      const bombTeam = info?.mode === "Bomba" ? info.modeConfig?.attackTeam : null;
      const isMyTeamInLobby = target === "lobby-teams" && team === state.team;

      // En ambos equipos el capitán va primero. Solo el equipo propio
      // se ordena además por escuadrón, empezando por el del capitán.
      group = sortTeamEntries(group, captain, isMyTeamInLobby);

      const members = group.map(([uid, player]) => {
        const isCaptain = uid === captain;
        const squad = squadFor(uid);
        const squadColor = SQUAD_COLORS[squad] || SQUAD_COLORS.alfa;
        const squadIdentity = isMyTeamInLobby
          ? `<span class="lobby-squad-icon" title="Escuadrón ${squadName(squad)}">${squadBadgeSvg(squad)}</span>`
          : "";
        const nameStyle = isMyTeamInLobby
          ? ` style="color:${squadColor}"`
          : "";
        const captainBadge = isCaptain
          ? `<span class="captain-badge" title="Capitán" aria-label="Capitán">C</span>`
          : "";
        const fixedTeam = admin && lockedTeam(state.adminInfo, uid) === team;
        const adminActions = admin
          ? `<div class="lobby-member-actions">${fixedTeam ? "" : `<button class="quiet" data-switch="${esc(uid)}" data-team="${team}">Cambiar de equipo</button>`}${isCaptain ? "" : `<button class="secondary" data-captain="${esc(uid)}" data-team="${team}">Capitán</button>`}${role && uid !== roleUid ? `<button class="quiet" data-vip="${esc(uid)}">${role.label}</button>` : ""}</div>`
          : "";

        return `<div class="lobby-member"><div class="lobby-member-main">${squadIdentity}<strong class="lobby-member-name"${nameStyle}>${esc(player.name)}</strong>${captainBadge}${role && uid === roleUid ? `<span class="role-badge">${role.label}</span>` : ""}</div>${adminActions}</div>`;
      }).join("");

      return `<section class="lobby-team ${team}"><h3>${team === "red" ? "Navy SEALs" : "Army Rangers"}${bombTeam === team ? ' <span title="Equipo atacante">☢️</span>' : ""} <span class="count">${group.length}</span></h3>${members || '<p class="muted"></p>'}</section>`;
    })
    .join("");

  if (admin) {
    $(target)
      .querySelectorAll("[data-switch]")
      .forEach((button) =>
        button.addEventListener("click", () =>
          switchTeam(button.dataset.switch, button.dataset.team),
        ),
      );
    $(target)
      .querySelectorAll("[data-captain]")
      .forEach((button) =>
        button.addEventListener("click", () =>
          assignCaptain(button.dataset.captain, button.dataset.team),
        ),
      );
    $(target)
      .querySelectorAll("[data-vip]")
      .forEach((button) =>
        button.addEventListener("click", () =>
          set(dbRef(`games/${state.adminGame}/vip`), button.dataset.vip)
            .catch((e) => toast(e.message)),
        ),
      );
  }
}
function enterLobby() {
  unsub(state.lobbyUnsubs);
  state.started = false;
  // Restos de la partida anterior: con gameOver activo se ignoraba la cuenta atrás.
  state.gameOver = false;
  state.gameResultShown = false;
  state.gameClosing = false;
  state.lobbySquadsChanged = false;
  state.lobbyPlanChanged = false;
  // Nada de la partida anterior puede contar para esta.
  state.lobby = {};
  state.captains = {};
  state.startConfirmations = {};
  state.activating = false;
  cancelCaptainCountdown();
  $("lobby-title").textContent = `Partida ${state.game}`;
  showOnly("lobby-panel");
  showLobbyScreen("home");
  if (state.team && state.uid !== ADMIN_UID) recordPlayedGame(state.uid, state.game);
  makePlanningMap();
  const g = state.game;
  // Recupera la reserva si se perdió: sin ella no se puede cobrar el crédito.
  if (state.team && state.uid !== ADMIN_UID) {
    reserveGame(state.uid, g).catch((e) => console.warn("Reserva:", e));
  }
  $("lobby-status").textContent = "";
  state.vip = null;
  state.lobbyUnsubs.push(
    onValue(dbRef(`games/${g}/vip`), (s) => {
      state.vip = s.val();
      showModeMarkers(state.planningMap, state.lobbyInfo, state.vip, state.lobby);
      renderLobby();
      renderCaptainStartStatus();
      maybeStartCaptainCountdown().catch((e) => toast(e.message));
    }),
  );
  state.lobbyUnsubs.push(
    onValue(dbRef(".info/serverTimeOffset"), (s) => {
      serverTimeOffset = Number(s.val()) || 0;
    }),
  );
  state.lobbyUnsubs.push(
    onValue(
      dbRef(`games/${g}/lobby`),
      (s) => {
        state.lobby = s.val() || {};
        const me = state.lobby[state.uid];
        if (!me && !state.adminInLobby) {
          leaveGame();
          toast("Ya no perteneces a esta partida.");
          return;
        }
if (me && me.team !== state.team) {
  state.team = me.team;
  subscribeSquads();
  subscribeCaptainPlans();
}
        renderLobby();
        maybeStartCaptainCountdown().catch((e) => toast(e.message));
      },
      (e) => {
        $("lobby-status").textContent = e.message;
      },
    ),
  );
  state.lobbyUnsubs.push(
    onValue(
      dbRef(`games/${g}/captains`),
      (s) => {
        state.captains = s.val() || {};
        renderLobby();
        renderCaptainStartStatus();
        maybeStartCaptainCountdown().catch((e) => toast(e.message));
      },
      (e) => {
        $("lobby-status").textContent = e.message;
      },
    ),
  );
  state.lobbyUnsubs.push(
    onValue(dbRef(`games/${g}/startConfirmations`), (s) => {
      state.startConfirmations = s.val() || {};
      renderCaptainStartStatus();
      maybeStartCaptainCountdown().catch((e) => toast(`No se pudo preparar la cuenta atrás: ${e.message}`));
    }, (e) => toast(`Error leyendo confirmaciones: ${e.message}`)),
  );
  state.lobbyUnsubs.push(
    onValue(dbRef(`games/${g}/startControl/countdown`), () => {
      // Solo se hace caso a la cuenta atrás si las confirmaciones siguen siendo válidas.
      maybeStartCaptainCountdown().catch((e) => console.warn("Cuenta atrás:", e));
    }, (e) => toast(`Error leyendo cuenta atrás: ${e.message}`)),
  );
  state.lobbyUnsubs.push(
    onValue(
      dbRef(`games/${g}/info`),
      (s) => {
        const status = s.val()?.status;
        // Firebase avisa de nuestra propia escritura antes de que el servidor
        // la acepte: mientras "activating" sea true, ese aviso no cuenta.
        if (status === "active") {
          if (!state.activating) handleGameActive();
        } else if (status === "closed") {
          leaveGame();
          toast("Partida cerrada.");
        }
      },
      (e) => {
        $("lobby-status").textContent = e.message;
      },
    ),
  );
  subscribeSquads();
  subscribeCaptainPlans();
  const startRetry = setInterval(() => {
    if (!state.started && !state.startCountdownTimer) {
      maybeStartCaptainCountdown().catch((e) => console.warn("Reintento de inicio:", e));
    }
  }, 3000);
  state.lobbyUnsubs.push(() => clearInterval(startRetry));
}
function handleGameActive() {
  if (state.started) return;
  if (state.adminInLobby && !state.team) {
    $("lobby-status").textContent = "La partida ha comenzado. Has accedido como observador.";
    return;
  }
  state.started = true;
  startGame().catch((e) => {
    state.started = false;
    $("lobby-status").textContent = e.message;
  });
}
let squadUnsub = null;
function subscribeSquads() {
  if (squadUnsub) {
    squadUnsub();
    squadUnsub = null;
  }
  state.squads = {};
  if (!state.team) return;
  const team = state.team;
  $("lobby-status").textContent = "";
  squadUnsub = onValue(
    dbRef(`games/${state.game}/squads/${team}`),
    (s) => {
      state.squads = s.val() || {};
      renderLobby();
      if (state.captains?.[state.team] === state.uid) {
        for (const [uid, player] of Object.entries(state.lobby || {})) {
          if (player?.team === state.team && !state.squads[uid]) {
            set(dbRef(`games/${state.game}/squads/${state.team}/${uid}`), "alfa").catch((e) => toast(`No se pudo asignar Alpha por defecto: ${e.message}`));
          }
        }
      }
    },
    (e) => {
      // Si el administrador cambia al jugador de equipo, Firebase cancela
      // la lectura del equipo anterior. No es un error que mostrar.
      if (state.team !== team || state.lobby?.[state.uid]?.team !== team) return;
      $("lobby-status").textContent = e.message;
    },
  );
}
// Sala de espera: cada jugador descubre qué base le ha tocado.
let baseMap = null;
let baseMapKey = "";
function renderLobbyBases() {
  const config = state.lobbyInfo?.modeConfig;
  const own = state.team === "red" ? config?.campRed : state.team === "blue" ? config?.campBlue : null;
  $("lobby-bases").classList.toggle("hidden", !own);
  const key = own ? `${state.game}-${state.team}` : "";
  if (key !== baseMapKey) {
    baseMap?.remove();
    baseMap = null;
    baseMapKey = key;
    if (!own) return;
    baseMap = new maplibregl.Map({
      container: $("lobby-bases-map"), center: own, zoom: 17, maxZoom: 19, attributionControl: { compact: true },
      style: { version: 8, sources: { osm: { type: "raster", tileSize: 256, attribution: "© OpenStreetMap",
        tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"] } }, layers: [{ id: "osm", type: "raster", source: "osm" }] },
    });
    for (const team of ["red", "blue"]) {
      const at = team === "red" ? config.campRed : config.campBlue;
      zoneCircle(maplibregl, baseMap, at, Math.max(config.radius, 10),
        { dot: true, base: team, color: team, side: team === state.team ? "own" : "rival", text: team === state.team ? "Tu base" : "Rival" });
    }
    const bounds = new maplibregl.LngLatBounds(config.campRed, config.campRed).extend(config.campBlue);
    ["zoneA", "zoneB", "zoneC"].forEach((zone, i) => {
      if (!config[zone]) return;
      zoneCircle(maplibregl, baseMap, config[zone], config.radius, { dot: true, radar: true, text: "ABC"[i] });
      bounds.extend(config[zone]);
    });
    baseMap.fitBounds(bounds,
      { padding: 50, maxZoom: 18, duration: 0 });
  }
  baseMap?.resize();
}

function renderLobby() {
  renderLobbyBases();
  renderTeams("lobby-teams", state.lobby, state.captains);
  if (!state.started) {
    showModeMarkers(state.planningMap, state.lobbyInfo, state.vip, state.lobby);
  }

  const mine = sortTeamEntries(
    Object.entries(state.lobby || {}).filter(([, player]) => player?.team === state.team),
    state.captains?.[state.team],
    true,
  );

  const captain = !!state.team && state.captains?.[state.team] === state.uid;
  // La organización de escuadrones es una herramienta exclusiva del capitán.
  $("open-squads-screen-btn")?.classList.toggle("hidden", !captain);
  const assignments = $("captain-assignments");
  if (assignments) {
    assignments.innerHTML = mine
      .map(([uid, player]) => {
        const squad = squadFor(uid);
        const squadColor = SQUAD_COLORS[squad] || SQUAD_COLORS.alfa;
        return `
          <label class="squad-player-row">
            <strong style="color:${squadColor}">${squadBadgeSvg(squad)}${esc(player.name)}</strong>
            <select data-squad-uid="${esc(uid)}" ${captain ? "" : "disabled"}>
              ${["alfa", "beta", "charlie"].map((value) =>
                `<option value="${value}" ${squad === value ? "selected" : ""}>${squadName(value)}</option>`
              ).join("")}
            </select>
          </label>
        `;
      })
      .join("");

    assignments.querySelectorAll("select").forEach((select) => {
      if (!captain) return;
      select.addEventListener("change", async () => {
        try {
          if (select.value) {
            await set(
              dbRef(`games/${state.game}/squads/${state.team}/${select.dataset.squadUid}`),
              select.value,
            );
          } else {
            await remove(
              dbRef(`games/${state.game}/squads/${state.team}/${select.dataset.squadUid}`),
            );
          }
          state.lobbySquadsChanged = true;
          updateLobbyNavigationButtons();
        } catch (error) {
          toast(error.message);
        }
      });
    });
  }

  const squadHelp = $("squad-screen-help");
  updateLobbyNavigationButtons();
  // El editor táctico es pesado: no reconstruir sus controles mientras
  // la pantalla de planificación está cerrada (por ejemplo, al actualizar presencia).
  if (!$('lobby-plan-screen')?.classList.contains('hidden')) {
    renderCaptainPlanEditor();
  }
}

function updateLobbyNavigationButtons() {
  // El botón de escuadrones solo pasa a verde cuando al menos un jugador
  // deja de estar en Alfa. Se calcula desde las asignaciones actuales de Firebase.
  const teamPlayers = Object.entries(state.lobby || {}).filter(([, player]) => player?.team === state.team);
  const allPlayersAreAlfa = teamPlayers.every(([uid]) => squadFor(uid) === "alfa");
  $("open-squads-screen-btn")?.classList.toggle("is-done", !allPlayersAreAlfa);
  $("open-plan-screen-btn")?.classList.toggle("is-done", !!state.lobbyPlanChanged);
}

function showLobbyScreen(screen) {
  const home = $("lobby-home");
  const squads = $("lobby-squads-screen");
  const plan = $("lobby-plan-screen");
  if (!home || !squads || !plan) return;
  if (!["home", "squads", "plan"].includes(screen)) screen = "home";

  const lobby = $("lobby-panel");
  // Evitar trabajo de DOM/mapa si ya estamos en la pantalla solicitada.
  if (lobby?.dataset.activeScreen === screen) return;
  if (lobby) lobby.dataset.activeScreen = screen;

  home.classList.toggle("hidden", screen !== "home");
  squads.classList.toggle("hidden", screen !== "squads");
  plan.classList.toggle("hidden", screen !== "plan");

  if (screen === "plan") {
    // Pintar los controles al abrir, no en cada actualización de la sala.
    renderCaptainPlanEditor();
    requestAnimationFrame(() => {
      const map = state.planningMap;
      if (!map || !plan.isConnected || plan.classList.contains("hidden")) return;
      map.resize();
      // Solo escribir en el estilo si alguna capa no está ya visible.
      [
        "planning-entrances-fill",
        "planning-entrances-line",
        "planning-buildings-fill",
        "planning-buildings-line",
      ].forEach((layerId) => {
        if (map.getLayer(layerId) && map.getLayoutProperty(layerId, "visibility") !== "visible") {
          map.setLayoutProperty(layerId, "visibility", "visible");
        }
      });
    });
  }
}

async function startGame() {
  if (!state.game || !state.uid) return;

  // Sin crédito cobrado no se entra en la partida.
  if (state.uid !== ADMIN_UID) {
    const { game, team, uid } = state;
    let paid = false;
    for (let attempt = 1; attempt <= 4 && !paid; attempt++) {
      if (attempt > 1) await new Promise((resolve) => setTimeout(resolve, 1000));
      await chargeGameCredits(game);
      paid = (await get(dbRef(`creditCharges/${game}/${uid}`))).val() === true;
    }
    if (state.game !== game) return;
    if (!paid) {
      const credits = (await get(dbRef(`profiles/${uid}/credits`))).val();
      if (!(credits >= 1)) {
        // Fuera del recuento de vivos, para no bloquear el final de la partida.
        await remove(dbRef(`games/${game}/teamStatus/${team}/${uid}`)).catch(() => {});
        state.started = false;
        await leaveGame();
        toast(NO_CREDITS_MESSAGE);
        return;
      }
      // Tiene saldo: el fallo es otro (red, permisos...). No se le expulsa.
      state.started = false;
      // Al recargar la página aún no hay sala abierta.
      if (!state.lobbyUnsubs.length) {
        enterLobby();
        return;
      }
      $("lobby-status").textContent =
        "No se pudo registrar tu crédito. Reintentando… Si continúa, avisa al organizador.";
      setTimeout(() => {
        if (state.game === game && !state.started) handleGameActive();
      }, 5000);
      return;
    }
  }

  await Promise.all(
    Object.values(state.planWriteQueues || {}).map(write => write.catch(() => {}))
  );

  unsub(state.lobbyUnsubs);
  if (squadUnsub) {
    squadUnsub();
    squadUnsub = null;
  }

  // Consultar primero el registro existente para no reactivar a un jugador
  // que ya ha confirmado su muerte y ha recargado la página.
const [infoSnap, captainsSnap, squadsSnap, plansSnap] =
  await Promise.all([
    get(dbRef(`games/${state.game}/info`)),
    get(dbRef(`games/${state.game}/captains`)),
    get(dbRef(`games/${state.game}/squads/${state.team}`)),
    state.team
      ? get(dbRef(`games/${state.game}/captainPlans/${state.team}`))
      : Promise.resolve(null),
  ]);

state.captainPlans = plansSnap
  ? plansSnap.val() || {}
  : {};
for (const squad of PLAN_SQUADS) {
  const initialPoints = getCaptainPlanPoints(state.captainPlans[squad]);
  state.planDrafts[squad] = initialPoints;
  state.planHoldCounts[squad] = getHoldPointIndexes(initialPoints).length;
}
  state.captains = captainsSnap.val() || {};
  state.squads = squadsSnap.val() || {};
  state.gameStartedAt = Number(infoSnap.val()?.startedAt) || Date.now();
  state.gameOver = false;
  state.gameClosing = false;
  state.gameResultShown = false;
  const ownRef = dbRef(`games/${state.game}/teamPlayers/${state.team}/${state.uid}`);
  const ownSnap = await get(ownRef);
  let hasPendingLocalDeath = false;
  try { hasPendingLocalDeath = !!localStorage.getItem(pendingDeathStorageKey()); } catch {}
  state.dead = hasPendingLocalDeath || (ownSnap.exists() && ownSnap.val()?.dead === true);
  state.started = true;
  if (state.team && state.uid !== ADMIN_UID) recordPlayedGame(state.uid, state.game);
  state.planGameEditing = false;
  state.planGamePlacingSquad = null;
  state.planGameToolsVisible = false;
  state.planGamePendingPointSquad = null;
  await ensureInitialCaptainPlanProgress();
  if (state.planUnsub) {
  state.planUnsub();
  state.planUnsub = null;
}

destroyPlanningMap();
updateGameCaptainPlanRoute();

  showOnly("game-panel");
  ensureSquadAliveBanner();
  updateSquadAliveBanner();
  applySquadTheme();
  updateGameHeading();
  refreshDeathButton();
  $("enemy-mark-btn").disabled = state.dead;
  $("help-mark-btn").disabled = state.dead;
  updateCaptainOrderControls();
  renderCaptainPlanGameControls();

  try {
    ensureTeamStatus().catch((e) => console.warn("Ficha de jugador:", e)); // sin await: no frena el arranque
    subscribeGame();
    if (state.dead) {
      if (hasPendingLocalDeath) {
        applyLocalDeathState();
        if (navigator.onLine) flushPendingDeath();
      }
      $("gps-status").textContent = "Estás muerto";
      toast("Sigues eliminado en esta partida.");
      if (canRespawn() && state.watchId === null) startGps();
      return;
    }

    $("gps-status").textContent = "Conectando partida…";
    await publishPresence();
    $("gps-status").textContent = "Iniciando GPS…";
    if (getMode(state.lobbyInfo?.mode).noGps) $("gps-status").textContent = "No se usa en este modo";
    else startGps();
    toast("Has entrado en la partida.");
  } catch (e) {
    console.error("Error iniciando partida:", e);
    $("gps-status").textContent = "Error de conexión";
    toast(`Error Firebase: ${e.message}`);
  }
}

// Descuenta 1 crédito a cada jugador de la partida que acaba de empezar.
// Lo intenta cada móvil conectado, así también paga quien tenga la app cerrada.
// Las reglas de Firebase garantizan un único cobro por jugador y partida.
async function chargeGameCredits(game) {
  try {
    const lobby = (await get(dbRef(`games/${game}/lobby`))).val() || {};
    await Promise.allSettled(
      Object.keys(lobby).map((uid) =>
        update(dbRef(), {
          [`creditCharges/${game}/${uid}`]: true,
          [`profiles/${uid}/credits`]: increment(-1),
          [`profiles/${uid}/lastChargedGame`]: game,
        }),
      ),
    );
  } catch (error) {
    console.warn("No se pudieron descontar los créditos:", error);
  }
}

// Sin esta ficha Firebase no deja activar ni desactivar la bomba. Faltaba a
// quien entraba en la sala después de que confirmara su capitán.
async function ensureTeamStatus() {
  if (!state.team) return;
  const ref = dbRef(`games/${state.game}/teamStatus/${state.team}/${state.uid}`);
  if ((await get(ref)).exists()) return;
  await set(ref, {
    uid: state.uid,
    name: state.name || "Jugador",
    team: state.team,
    squad: squadFor(state.uid),
    alive: !state.dead,
    startedAt: Date.now(),
  });
}

async function publishPresence() {

  const r = dbRef(
    `games/${state.game}/teamPlayers/${state.team}/${state.uid}`
  );

  // 1. Actualizar presencia sin sobrescribir datos persistentes del jugador.
  // En particular, conservar holdAcknowledgements al reconectar.
  await update(r, {
    uid: state.uid,
    name: state.name,
    team: state.team,
    online: true,
    lastSeen: serverTimestamp()
  });

  // 2. Configurar desconexión después de crear el registro
  await onDisconnect(r).update({
    online: false,
    lastSeen: serverTimestamp()
  });
}
// Destino activo de cada escuadrón. Solo avisa cuando cambia (ruta u orden
// nueva), no al entrar en la partida ni al añadir puntos intermedios.
let routeTargets = null;
function announceNewRoute(plans) {
  const targets = Object.fromEntries(PLAN_SQUADS.map((squad) => {
    const points = getCaptainPlanPoints(plans[squad]);
    const holds = getHoldPointIndexes(points);
    const order = Math.max(1, Math.min(holds.length, Number(plans[squad]?.activeHoldNumber) || 1));
    const point = points[holds[order - 1]];
    return [squad, point ? `${point.lat},${point.lng}` : ""];
  }));
  const mine = squadFor(state.uid);
  if (routeTargets && !state.dead && !state.gameOver &&
      targets[mine] && targets[mine] !== routeTargets[mine]) {
    announce(`${squadName(mine)}, move to your position.`);
    toast(`Nueva ruta para ${squadName(mine)}.`);
  }
  routeTargets = targets;
}
function subscribeGame() {
  unsub(state.gameUnsubs);
  routeTargets = null;
  holdAckSeen.clear();

  const g = state.game;
  state.teamPlayerData = {};
  startMatch(g).catch((e) => toast(`No se pudieron cargar las reglas del modo: ${e.message}`));
  state.gameUnsubs.push(
    onValue(dbRef(".info/serverTimeOffset"), (s) => {
      serverTimeOffset = Number(s.val()) || 0;
    }),
  );


  // Detectar cualquier finalización de partida:
  // manual por administrador o automática por eliminación.
  state.gameUnsubs.push(
    onValue(dbRef(`games/${g}/info/status`), async (snap) => {
      if (snap.val() !== "closed") return;

      // Evitar ejecutar el cierre varias veces.
      if (state.gameClosing) return;
      state.gameClosing = true;

      try {
        const resultSnap = await get(
          dbRef(`games/${g}/result`)
        );

        const result = resultSnap.val();

        if (result) {
          showGameResult(result);
        } else {
          announce("Game over"); // cierre manual, sin resultado
        }

        await leaveGame();

        if (result) {
          toast("Partida finalizada. Se ha determinado el equipo ganador.");
        } else {
          toast("El administrador ha finalizado la partida.");
        }

      } catch (e) {
        console.error("Error procesando el cierre:", e);
        toast("La partida ha terminado, pero hubo un problema al salir.");
      }
    })
  );

  state.gameUnsubs.push(
    onValue(dbRef(`games/${g}/teamStatus`), (s) => {
      state.teamStatus = s.val() || {};
      checkGameWinner().catch((e) => console.error("No se pudo comprobar el ganador:", e));
    }, (e) => toast(`Error leyendo estado de equipos: ${e.message}`)),
  );
  state.gameUnsubs.push(
    onValue(dbRef(`games/${g}/surrender`), (s) => {
      state.surrender = s.val();
      checkGameWinner().catch((e) => console.error("No se pudo cerrar por rendición:", e));
    }, (e) => console.warn("Rendición:", e.message)),
  );
  state.gameUnsubs.push(
    onValue(dbRef(`games/${g}/result`), (s) => {
      const result = s.val();
      if (result) showGameResult(result);
    }, (e) => toast(`Error leyendo resultado: ${e.message}`)),
  );
  state.gameUnsubs.push(
    onValue(dbRef(`games/${g}/captainPlans/${state.team}`), (s) => {
      const incomingPlans = s.val() || {};
      announceNewRoute(incomingPlans);
      for (const squad of PLAN_SQUADS) {
        const incomingPoints = getCaptainPlanPoints(incomingPlans[squad]);
        state.planHoldCounts[squad] = getHoldPointIndexes(incomingPoints).length;
      }
      state.captainPlans = incomingPlans;
      if (!state.planGamePendingPointSquad) {
        for (const squad of PLAN_SQUADS) {
          if (squad === state.planGamePlacingSquad) continue;
          state.planDrafts[squad] = getCaptainPlanPoints(state.captainPlans[squad]);
        }
      } else {
        for (const squad of PLAN_SQUADS) {
          if (squad !== state.planGamePendingPointSquad && squad !== state.planGamePlacingSquad) {
            state.planDrafts[squad] = getCaptainPlanPoints(state.captainPlans[squad]);
          }
        }
      }
      updateGameCaptainPlanRoute();
      fitMapToVisibleCaptainPlans(true);
      renderCaptainPlanGameControls();
    }, (e) => toast(`Error leyendo los planes tácticos: ${e.message}`)),
  );
  state.gameUnsubs.push(
    onValue(dbRef(`games/${g}/squads/${state.team}`), (s) => {
      state.squads = s.val() || {};
      updateGameCaptainPlanRoute();
      renderTeamPlayerMarkers();
      updateSquadAliveBanner();
      renderCaptainPlanGameControls();
    }),
  );
  // Los jugadores normales escuchan solo su escuadrón. El capitán escucha
  // los tres escuadrones de su equipo para poder supervisar todas sus órdenes.
  const ownSquad = squadFor(state.uid);
  const isTeamCaptain = state.captains?.[state.team] === state.uid;
  const squadsToWatch = isTeamCaptain
    ? ["alfa", "beta", "charlie"]
    : [ownSquad];
  for (const orderSquad of squadsToWatch) {
    const orderId = `captain-order-${state.team}-${orderSquad}`;
    state.gameUnsubs.push(
      onValue(dbRef(`games/${g}/captainOrders/${state.team}/${orderSquad}`), (s) => {
        const order = s.val();
        if (order && Number.isFinite(order.lat) && Number.isFinite(order.lng)) {
          addOrUpdateMarker(orderId, {
            ...order,
            kind: "order",
            color: SQUAD_COLORS[orderSquad],
            squad: orderSquad,
          });
        } else {
          removeMarker(orderId);
        }
      }, (e) => toast(`Error leyendo la orden de ${squadName(orderSquad)}: ${e.message}`)),
    );
  }
  state.gameUnsubs.push(
    onValue(dbRef(`games/${g}/teamPlayers/${state.team}`), (s) => {
state.teamPlayerData = s.val() || {};
updateGameCaptainPlanRoute();
renderTeamPlayerMarkers();
updateSquadAliveBanner();
updateCaptainDeathAlert();
refreshHoldAnchorAcknowledgements();
renderCaptainPlanGameControls();
    }),
  );
  // Las marcas se consultan únicamente en la rama del equipo del jugador.
  for (const kind of ["help", "enemy"]) {
    state.gameUnsubs.push(
      onValue(dbRef(`games/${g}/teamMarks/${state.team}/${kind}`), (s) => {
        const seen = new Set();
        for (const [uid, mark] of Object.entries(s.val() || {})) {
          const key = `${kind}-${uid}`;
          if (mark?.expiresAt > serverNow()) {
            seen.add(key);
            const isNewMark = uid !== state.uid &&
              state.markerExpiries.get(key) !== mark.expiresAt;
            addOrUpdateMarker(key, { ...mark, kind, color: "#ef4444" });
            if (isNewMark && kind === "enemy") announce("Eyes on.");
            else if (isNewMark && state.captains?.[state.team] === state.uid) announce("Mayday, Mayday.");
            state.markerExpiries.set(key, mark.expiresAt);
            setTimeout(() => {
              if (state.markerExpiries.get(key) === mark.expiresAt && serverNow() >= mark.expiresAt) {
                removeMarker(key);
                state.markerExpiries.delete(key);
              }
            }, Math.max(0, mark.expiresAt - serverNow()));
          }
        }
        for (const id of state.markers.keys())
          if (id.startsWith(`${kind}-`) && !seen.has(id)) {
          removeMarker(id);
          state.markerExpiries.delete(id);
        }
      }, (e) => toast(`Error leyendo marcas ${kind}: ${e.message}`)),
    );
  }
}
function renderCaptainStartStatus() {
  const status = $("captain-start-status");
  const button = $("captain-confirm-start-btn");
  if (!status || !button) return;
  const red = isTeamConfirmed("red");
  const blue = isTeamConfirmed("blue");
status.innerHTML = `
  <div class="${red ? "confirmed" : "pending"}">
    Navy SEALs ${red ? "✓" : "pendiente confirmar"}
  </div>
  <div class="${blue ? "confirmed" : "pending"}">
    Army Rangers ${blue ? "✓" : "pendiente confirmar"}
  </div>
`;
  const missing = startBlocker();
  if (missing) status.innerHTML += `<div class="pending">${esc(missing)}</div>`;
  const isCaptain = state.captains?.[state.team] === state.uid;
  const confirmed = isTeamConfirmed(state.team);
  button.classList.toggle("hidden", !isCaptain);
  button.classList.toggle("is-confirmed", confirmed && isCaptain);
  button.disabled = !isCaptain || confirmed;
  button.textContent = confirmed ? "Confirmación enviada" : "Confirmar preparación";
}

async function confirmCaptainStart() {
  const team = state.team;
  const g = state.game;
  if (!g || !team || state.captains?.[team] !== state.uid) {
    toast("Solo el capitán asignado puede confirmar el inicio.");
    return;
  }
  if (isTeamConfirmed(team)) return;
  const button = $("captain-confirm-start-btn");
  if (button) button.disabled = true;
  try {
    const [lobbySnap, squadSnap] = await Promise.all([
      get(dbRef(`games/${g}/lobby`)),
      get(dbRef(`games/${g}/squads/${team}`)),
    ]);
    const lobby = lobbySnap.val() || {};
    const squads = squadSnap.val() || {};
    const startedAt = Date.now();
    const statusWrites = [];
    for (const [uid, player] of Object.entries(lobby)) {
      if (player?.team !== team) continue;
      statusWrites.push(set(dbRef(`games/${g}/teamStatus/${team}/${uid}`), {
        uid,
        name: player.name || "Jugador",
        team,
        squad: squads[uid] || "alfa",
        alive: true,
        startedAt,
      }));
    }
    await Promise.all(statusWrites);
    await set(dbRef(`games/${g}/startConfirmations/${team}`), {
      confirmed: true,
      uid: state.uid,
      confirmedAt: Date.now(),
    });
  } catch (e) {
    if (button) button.disabled = false;
    toast(`No se pudo confirmar: ${e.message}`);
  }
}

// Solo vale la confirmación del capitán actual: si se cambia de capitán
// o de equipo, la confirmación antigua deja de contar.
function isTeamConfirmed(team) {
  const confirmation = state.startConfirmations?.[team];
  const captain = state.captains?.[team];
  return !!captain &&
    confirmation?.confirmed === true &&
    confirmation.uid === captain &&
    state.lobby?.[captain]?.team === team;
}

function cancelCaptainCountdown() {
  const running = state.startCountdownTimer || state.startCountdownInterval;
  clearInterval(state.startCountdownInterval);
  clearTimeout(state.startCountdownTimer);
  state.startCountdownInterval = null;
  state.startCountdownTimer = null;
  state.startCountdownEndsAt = 0;
  if (running) renderCaptainStartStatus();
}

function startBlocker() {
  return getMode(state.lobbyInfo?.mode).canStart?.({ role: state.vip, lobby: state.lobby }) || "";
}
async function maybeStartCaptainCountdown(attempt = 1) {
  if (!state.game || state.started || state.activating) return;
  if (startBlocker() || !isTeamConfirmed("red") || !isTeamConfirmed("blue")) {
    cancelCaptainCountdown();
    return;
  }
  const countdownRef = dbRef(`games/${state.game}/startControl/countdown`);
  const game = state.game;
  let result;
  try {
    result = await runTransaction(countdownRef, (current) => {
      const now = serverNow();
      // Se respeta la cuenta atrás en curso; una caducada se sustituye.
      if (current && Number(current.endsAt) > now - 15000) return;
      return { endsAt: now + 5000, createdAt: now };
    }, { applyLocally: false });
  } catch (e) {
    if (attempt >= 5) throw e;
    await new Promise((resolve) => setTimeout(resolve, 1000));
    if (state.game !== game || state.started) return;
    return maybeStartCaptainCountdown(attempt + 1);
  }
  if (result.snapshot?.exists()) {
    const endsAt = Number(result.snapshot.val()?.endsAt);
    if (endsAt) beginCaptainCountdown(endsAt);
  }
}

function beginCaptainCountdown(endsAt) {
  if (!Number.isFinite(endsAt) || state.started || state.gameOver || state.activating) return;
  if (state.startCountdownEndsAt === endsAt && state.startCountdownTimer) return;
  if (state.startCountdownInterval) clearInterval(state.startCountdownInterval);
  if (state.startCountdownTimer) clearTimeout(state.startCountdownTimer);
  state.startCountdownEndsAt = endsAt;
  const status = $("captain-start-status");
  let lastBeep = 0;
  const tick = () => {
    const seconds = Math.max(0, Math.ceil((endsAt - serverNow()) / 1000));
    // Un pitido por cada segundo de la cuenta atrás.
    if (seconds > 0 && seconds !== lastBeep) {
      lastBeep = seconds;
      beep();
    }
    if (status) status.textContent = seconds > 0
      ? `¡Confirmados los dos equipos! La partida comienza en ${seconds}…`
      : "Iniciando partida…";
    if (seconds <= 0 && state.startCountdownInterval) {
      clearInterval(state.startCountdownInterval);
      state.startCountdownInterval = null;
    }
  };
  tick();
  state.startCountdownInterval = setInterval(tick, 200);
  const game = state.game;
  const activate = async (attempt) => {
    state.startCountdownTimer = null;
    if (state.started || state.activating || state.game !== game) return;
    if (!isTeamConfirmed("red") || !isTeamConfirmed("blue")) return;
    state.activating = true;
    try {
      await update(dbRef(`games/${game}/info`), {
        status: "active",
        startedAt: endsAt,
      });
      // El servidor lo ha aceptado: ahora sí empieza la partida.
      state.activating = false;
      if (state.game === game) handleGameActive();
    } catch (e) {
      state.activating = false;
      if (state.game !== game || state.started) return;
      // Puede que otro móvil la haya iniciado entretanto.
      const server = await get(dbRef(`games/${game}/info/status`)).catch(() => null);
      if (state.game !== game || state.started) return;
      if (server?.val() === "active") return handleGameActive();
      // Reintentar: un pequeño desfase o un corte de red no debe bloquear la partida.
      if (attempt < 10) {
        state.startCountdownTimer = setTimeout(() => activate(attempt + 1), 1000);
      } else {
        toast(`No se pudo iniciar la partida: ${e.message}`);
      }
    }
  };
  state.startCountdownTimer = setTimeout(
    () => activate(1),
    Math.max(0, endsAt - serverNow()) + 300,
  );
}


function updateCaptainOrderControls() {
  const controls = $("captain-order-controls");
  if (!controls) return;

  const isCaptain = state.captains?.[state.team] === state.uid;
  controls.classList.toggle("hidden", !isCaptain);

  for (const squad of ["alfa", "beta", "charlie"]) {
    const button = $(`captain-order-${squad}-btn`);

    if (button) {
      const label = squadName(squad);

      button.innerHTML = `
        ${squadBadgeSvg(squad)}
        <span>${label}</span>
      `;

      button.disabled = !isCaptain || state.dead || state.gameOver;
    }
  }
}


function armCaptainOrder(squad) {
  if (!state.started || state.dead || state.gameOver ||
      state.captains?.[state.team] !== state.uid) return;

  if (!["alfa", "beta", "charlie"].includes(squad)) return;

  state.orderSquad = squad;
  state.placingEnemy = false;
  state.placingHelp = false;
  state.placingOrder = true;

  selectUniqueButton(`captain-order-${squad}-btn`);
  updateCaptainOrderControls();

  toast(`Orden para ${squadName(squad).toUpperCase()}: selecciona una ubicación en el mapa.`);
}

async function placeCaptainOrder(squad, coordinates) {
  if (!state.game || !state.started || state.dead ||
      state.captains?.[state.team] !== state.uid) return;
  if (!["alfa", "beta", "charlie"].includes(squad) || !coordinates) return;
  const [lng, lat] = coordinates;
  try {
    await set(dbRef(`games/${state.game}/captainOrders/${state.team}/${squad}`), {
      lat,
      lng,
      team: state.team,
      squad,
      createdBy: state.uid,
      createdAt: Date.now(),
    });
    toast(`Nueva orden enviada a ${squadName(squad).toUpperCase()}.`);
  } catch (e) {
    toast(`No se pudo guardar la orden: ${e.message}`);
  }
}

function startGps() {
  if (!navigator.geolocation) {
    $("gps-status").textContent = "No disponible";
    return;
  }
  $("gps-status").textContent = "Solicitando permiso…";
  state.watchId = navigator.geolocation.watchPosition(
    async (pos) => {
      if (!state.game || !state.started) return;
      const { latitude: lat, longitude: lng, accuracy } = pos.coords;
      const fixTime = Number(pos.timestamp) || Date.now();
      state.currentLocation = { lat, lng, accuracy, timestamp: fixTime };
      try {
        localStorage.setItem(lastGpsStorageKey(), JSON.stringify({ lat, lng, accuracy, timestamp: fixTime }));
      } catch {}
      $("gps-status").textContent = `Activo · ±${Math.round(accuracy)} m`;
      $("last-position").textContent = new Date().toLocaleTimeString();
      if (state.dead) return; // muerto: posición solo para volver al campamento
      const mySquad = squadFor(state.uid);
      applySquadTheme();
      addOrUpdateMarker(`player-${state.uid}`, {
        lat,
        lng,
        team: state.team,
        squad: mySquad,
        color: SQUAD_DARK_COLORS[mySquad] || SQUAD_DARK_COLORS.alfa,
        kind: "player",
        name: state.name,
      });
      try {
        await update(dbRef(`games/${state.game}/teamPlayers/${state.team}/${state.uid}`), {
          lat,
          lng,
          accuracy,
          online: true,
          lastSeen: serverTimestamp(),
        });
      } catch {
        $("gps-status").textContent = "Sin conexión";
      }
    },
    (err) => {
      $("gps-status").textContent =
        err.code === 1 ? "Permiso denegado" : "GPS no disponible";
    },
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
  );
}
async function placeTeamMark(kind, coordinates) {
  if (!["help", "enemy"].includes(kind)) return;

  if (!state.game || !state.started || !state.uid || !state.team) return;

  if (!coordinates) {
    toast(
      kind === "help"
        ? "Esperando una ubicación GPS válida."
        : "Selecciona un punto del mapa."
    );
    return;
  }

  const [lng, lat] = coordinates;

  const markRef = dbRef(
    `games/${state.game}/teamMarks/${state.team}/${kind}/${state.uid}`
  );

  try {
    // Obtener el desfase horario mediante el listener especial de Firebase.
    const serverOffset = await new Promise((resolve, reject) => {
      onValue(
        dbRef(".info/serverTimeOffset"),
        (snapshot) => resolve(Number(snapshot.val()) || 0),
        (error) => reject(error),
        { onlyOnce: true }
      );
    });

    const result = await runTransaction(
      markRef,
      (current) => {
        const now = Date.now() + serverOffset;

        // Cada jugador solo puede tener una marca activa de cada tipo.
        if (current && Number(current.expiresAt) > now) {
          return;
        }

        return {
          lat,
          lng,
          createdAt: now,
          expiresAt: now + 90000,
          createdBy: state.uid,
          team: state.team,
        };
      },
      {
        applyLocally: false,
      }
    );

    if (!result.committed) {
      toast(
        `Ya tienes una marca ${kind === "help" ? "Ayuda" : "Enemigo"} activa. Espera a que caduque.`
      );
      return;
    }

    toast(
      `${kind === "help" ? "Ayuda" : "Enemigo"} colocada durante 90 segundos.`
    );

  } catch (e) {
    console.error("Error colocando marca:", e);
    toast(`No se pudo colocar la marca: ${e.message}`);
  }
}
async function markHelp() {
  if (!state.game || !state.started || state.dead) return;

  const confirmed = await askHelpConfirmation();

  if (!confirmed) {
    toast("Solicitud de ayuda cancelada.");
    return;
  }

  state.placingEnemy = false;
  state.placingHelp = false;
  state.placingOrder = false;

  selectUniqueButton("help-mark-btn");

  // Con un error de 5 m o más (o sin GPS) se marca tocando el mapa.
  if (!state.currentLocation || state.currentLocation.accuracy >= 5) {
    state.placingHelp = true;
    toast("Modo Ayuda activado: selecciona el punto en el mapa.");
    return;
  }

  await placeTeamMark("help", [
    state.currentLocation.lng,
    state.currentLocation.lat
  ]);
}


function normalizeHeading(angle) {
  return ((angle % 360) + 360) % 360;
}

function updateOwnHeadingMarker() {
  const marker = state.uid
    ? state.markers.get(`player-${state.uid}`)
    : null;

  const element = marker?.getElement();
  const cone = element?.querySelector(".own-player-cone");

  if (!cone) return;

  if (!Number.isFinite(state.deviceHeading)) {
    cone.style.display = "none";
    return;
  }

  // Compensar la rotación del mapa.
  const mapBearing = state.map?.getBearing() || 0;
  const relativeHeading = normalizeHeading(
    state.deviceHeading - mapBearing
  );

  cone.style.setProperty(
    "--player-heading",
    `${relativeHeading}deg`
  );

  cone.style.display = "block";
}

function handleDeviceOrientation(event) {
  let heading = null;

  // Safari de iPhone: brújula magnética.
  if (
    Number.isFinite(event.webkitCompassHeading) &&
    event.webkitCompassHeading >= 0
  ) {
    heading = event.webkitCompassHeading;
  }

  // Android y navegadores compatibles: orientación absoluta.
  else if (
    event.type === "deviceorientationabsolute" ||
    event.absolute === true
  ) {
    if (Number.isFinite(event.alpha)) {
      heading = 360 - event.alpha;
    }
  }

  // No utilizar orientación relativa: no indica el norte real.
  if (heading === null) return;

  heading = normalizeHeading(heading);

  // Suavizar los movimientos de la brújula.
  if (Number.isFinite(state.deviceHeading)) {
    const difference =
      ((heading - state.deviceHeading + 540) % 360) - 180;

    heading = normalizeHeading(
      state.deviceHeading + difference * 0.20
    );
  }

  state.deviceHeading = heading;
  updateOwnHeadingMarker();
}

async function startDeviceOrientation() {
  if (state.deviceOrientationStarted) return;

  if (!window.DeviceOrientationEvent) {
    toast("Este dispositivo no dispone de orientación compatible.");
    return;
  }

  try {
    // iPhone: solicitar autorización mediante el toque del jugador.
    if (
      typeof DeviceOrientationEvent.requestPermission === "function"
    ) {
      const permission =
        await DeviceOrientationEvent.requestPermission(true);

      if (permission !== "granted") {
        toast("No se ha autorizado el acceso a la brújula.");
        return;
      }
    }

    state.deviceOrientationHandler = handleDeviceOrientation;

    window.addEventListener(
      "deviceorientation",
      state.deviceOrientationHandler,
      true
    );

    window.addEventListener(
      "deviceorientationabsolute",
      state.deviceOrientationHandler,
      true
    );

    state.deviceOrientationStarted = true;

    toast("Orientación del teléfono activada.");

  } catch (error) {
    console.error("Error activando la brújula:", error);
    toast("No se pudo activar la orientación del teléfono.");
  }
}

function stopDeviceOrientation() {
  if (state.deviceOrientationHandler) {
    window.removeEventListener(
      "deviceorientation",
      state.deviceOrientationHandler,
      true
    );

    window.removeEventListener(
      "deviceorientationabsolute",
      state.deviceOrientationHandler,
      true
    );
  }

  state.deviceOrientationHandler = null;
  state.deviceOrientationStarted = false;
  state.deviceHeading = null;

  updateOwnHeadingMarker();
}


// Una ruta que no acaba en "Mantener posición" no está guardada: al salir se borra.
function discardUnfinishedRoutes(keep = null) {
  let discarded = false;
  for (const squad of PLAN_SQUADS) {
    const draft = state.planDrafts[squad] || [];
    if (squad === keep || !draft.length || draft.at(-1).action === "hold") continue;
    const saved = getCaptainPlanPoints(state.captainPlans[squad]);
    if (JSON.stringify(saved) === JSON.stringify(draft)) continue;
    state.planDrafts[squad] = saved;
    if (state.planGamePendingPointSquad === squad) state.planGamePendingPointSquad = null;
    discarded = true;
  }
  if (!discarded) return;
  updatePlanningMapRoutes();
  updateGameCaptainPlanRoute();
}

function armEnemyMark() {
  if (!state.game || !state.started) return;

  // El siguiente toque en el mapa es el enemigo, no un punto de ruta.
  if (state.captains?.[state.team] === state.uid) {
    state.planGamePlacingSquad = null;
    state.planGameToolsVisible = false;
    discardUnfinishedRoutes();
    renderCaptainPlanGameControls();
    if (state.map) state.map.getCanvas().style.cursor = "";
  }

  state.placingOrder = false;
  state.placingEnemy = true;
  state.placingHelp = false;

  selectUniqueButton("enemy-mark-btn");

  toast("Modo Enemigo activado: selecciona el punto en el mapa.");
}


const PLAN_SQUADS = ["alfa", "beta", "charlie"];

function getCaptainPlanPoints(plan) {
  const raw = Array.isArray(plan?.points)
    ? plan.points
    : plan?.points && typeof plan.points === "object"
      ? Object.entries(plan.points)
          .sort((a, b) => Number(a[0]) - Number(b[0]))
          .map(([, point]) => point)
      : [];

  return raw
    .filter(point =>
      point &&
      point.lat != null &&
      point.lng != null &&
      Number.isFinite(Number(point.lat)) &&
      Number.isFinite(Number(point.lng))
    )
    .slice(0, 30)
    .map(point => {
      const clean = {
        lat: Number(point.lat),
        lng: Number(point.lng)
      };

      if (["hold", "stealth", "stairs"].includes(point.action)) {
        clean.action = point.action;
      }

      return clean;
    });
}

function cloneCaptainPlanPoints(points) {
  return (points || []).map(point => ({ ...point }));
}

function buildCaptainPlanFeatures(plans, squads, draftOverride = null, gameMode = false) {
  const features = [];

  for (const squad of squads) {
    const plan = plans?.[squad] || {};
    const points = cloneCaptainPlanPoints(
      draftOverride?.squad === squad
        ? draftOverride.points
        : getCaptainPlanPoints(plan)
    );
    const holdPointIndexes = [];
    let holdNumber = 0;
    points.forEach((point, index) => {
      if (point.action === "hold") {
        holdNumber++;
        holdPointIndexes.push(index);
        point.holdNumber = holdNumber;
      }
    });

    const activeHoldNumber = Math.max(1, Number(plan.activeHoldNumber) || 1);
    const activeHoldPointIndex = holdPointIndexes.length
      ? holdPointIndexes[Math.min(activeHoldNumber, holdPointIndexes.length) - 1]
      : -1;

    if (points.length >= 2) {
let runCoordinates = [];
let runStealth = false;
let runPending = false;
let runPast = false;
      const previousHoldPointIndex = activeHoldNumber > 1
        ? (holdPointIndexes[activeHoldNumber - 2] ?? -1)
        : -1;

const flushRun = () => {
  if (runCoordinates.length < 2) return;

  features.push({
    type: "Feature",
    properties: {
      squad,
      stealth: runStealth,
      pending: runPending,
      past: runPast
    },
    geometry: {
      type: "LineString",
      coordinates: runCoordinates
    }
  });
};

      for (let index = 0; index < points.length - 1; index++) {
        const point = points[index];
        // "Infiltrarse" activa la línea discontinua y otro "Infiltrarse" la quita.
        // "Mantener posición" también la quita; "Escaleras" no la cambia.
        const nextStealth = point.action === "stealth" ? !runStealth
          : point.action === "hold" ? false : runStealth;
        // Solo el tramo entre la posición de mantener anterior y la actual
        // permanece destacado. Tanto los tramos ya recorridos como los futuros
        // quedan atenuados para que el jugador identifique el tramo vigente.
        const isCurrentSegment = activeHoldPointIndex >= 0 &&
          index >= previousHoldPointIndex && index < activeHoldPointIndex;
        const nextPending = gameMode && !isCurrentSegment;
const nextPast = gameMode && index < previousHoldPointIndex;

      if (
  runCoordinates.length &&
  (
    nextStealth !== runStealth ||
    nextPending !== runPending ||
    nextPast !== runPast
  )
) {
          flushRun();
          runCoordinates = [];
        }
        runStealth = nextStealth;
        runPending = nextPending;
        runPast = nextPast;

        if (!runCoordinates.length) runCoordinates.push([point.lng, point.lat]);
        const nextPoint = points[index + 1];
        runCoordinates.push([nextPoint.lng, nextPoint.lat]);
      }
      flushRun();
    }

    const previousHoldPointIndex = activeHoldNumber > 1
      ? (holdPointIndexes[activeHoldNumber - 2] ?? -1)
      : -1;
    points.forEach((point, pointIndex) => {
      if (!TACTICAL_ACTIONS[point.action]) return;
      const isHold = point.action === "hold";
      const isOnCurrentSegment = activeHoldPointIndex >= 0 &&
        pointIndex >= previousHoldPointIndex && pointIndex <= activeHoldPointIndex;
      // Las posiciones numeradas permanecen visibles para orientar al batallón,
      // pero solo la activa destaca. Los iconos auxiliares solo aparecen
      // cuando pertenecen al tramo que se está recorriendo.
      if (gameMode && !isHold && !isOnCurrentSegment) return;
      const pendingIcon = gameMode && isHold && pointIndex !== activeHoldPointIndex;
      // Cada marcador es una única imagen opaca: círculo + símbolo.
      // Así el icono más reciente tapa por completo los símbolos anteriores.
      const actionIcon = point.action === "hold"
        ? `captain-plan-${squad}-hold-${point.holdNumber || 1}`
        : `captain-plan-${squad}-${point.action}`;
      features.push({
        type: "Feature",
        properties: {
          squad,
          kind: "action",
          action: point.action,
          actionIcon,
          pending: pendingIcon,
          holdNumber: point.action === "hold" ? point.holdNumber : null,
          holdAcknowledged: point.action === "hold"
            ? (!gameMode || isHoldPointAcknowledged(squad, point.holdNumber, point))
            : true,
          // Los puntos añadidos más tarde deben dibujarse por encima de los anteriores.
          sequence: pointIndex
        },
        geometry: { type: "Point", coordinates: [point.lng, point.lat] }
      });
    });
  }

  return { type: "FeatureCollection", features };
}

const TACTICAL_ACTIONS = {
  hold: {
    label: "Mantener posición",
    icon: "captain-plan-hold"
  },
  stealth: {
    label: "Infiltrarse",
    icon: "captain-plan-stealth"
  },
  stairs: {
    label: "Escaleras",
    icon: "captain-plan-stairs"
  }
};

function registerCaptainPlanIcons(map) {
  const drawGlyph = (ctx, action, number, color) => {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = action === "stairs" ? 6 : 5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (action === "hold") {
      ctx.beginPath();
      ctx.moveTo(13, 7); ctx.lineTo(51, 7); ctx.lineTo(48, 32);
      ctx.quadraticCurveTo(45, 48, 32, 57);
      ctx.quadraticCurveTo(19, 48, 16, 32);
      ctx.closePath(); ctx.stroke();
      ctx.font = number >= 10 ? "bold 25px Arial" : "bold 30px Arial";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(String(number), 32, 30);
      return;
    }
    if (action === "stealth") {
      ctx.beginPath();
      ctx.moveTo(5, 32); ctx.quadraticCurveTo(32, 7, 59, 32);
      ctx.quadraticCurveTo(32, 57, 5, 32); ctx.stroke();
      ctx.beginPath(); ctx.arc(32, 32, 7, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(10, 54); ctx.lineTo(54, 10); ctx.stroke();
      return;
    }
    if (action === "stairs") {
      ctx.beginPath();
      ctx.moveTo(8, 55); ctx.lineTo(8, 43); ctx.lineTo(22, 43);
      ctx.lineTo(22, 31); ctx.lineTo(36, 31); ctx.lineTo(36, 19);
      ctx.lineTo(56, 19); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(8, 55); ctx.lineTo(56, 55); ctx.stroke();
    }
  };

  // Círculo e icono se registran como una sola imagen opaca.
  for (const squad of PLAN_SQUADS) {
    const color = SQUAD_COLORS[squad] || SQUAD_COLORS.alfa;
    const actions = [
      ...Array.from({ length: 30 }, (_, index) => ({
        action: "hold", number: index + 1,
        name: `captain-plan-${squad}-hold-${index + 1}`
      })),
      { action: "stealth", name: `captain-plan-${squad}-stealth` },
      { action: "stairs", name: `captain-plan-${squad}-stairs` }
    ];
    for (const item of actions) {
      if (map.hasImage(item.name)) continue;
      const canvas = document.createElement("canvas");
      canvas.width = 64; canvas.height = 64;
      const ctx = canvas.getContext("2d");
      ctx.beginPath(); ctx.arc(32, 32, 29, 0, Math.PI * 2);
      ctx.fillStyle = "#17231b"; ctx.fill();
      ctx.strokeStyle = color; ctx.lineWidth = 4.5; ctx.stroke();
      // Mantener todo el glifo dentro del disco negro, dejando margen
      // interior para que no toque ni sobresalga del borde circular.
      ctx.save();
      ctx.translate(32, 32);
      ctx.scale(0.76, 0.76);
      ctx.translate(-32, -32);
      drawGlyph(ctx, item.action, item.number, color);
      ctx.restore();
      map.addImage(item.name, ctx.getImageData(0, 0, 64, 64), {
        pixelRatio: 2, sdf: false
      });
    }
  }
}
function addCaptainPlanLayers(map, prefix) {
  const sourceId = `${prefix}-source`;
  if (map.getSource(sourceId)) return;

  registerCaptainPlanIcons(map);

  const squadColor = [
    "match",
    ["get", "squad"],
    "alfa", SQUAD_COLORS.alfa,
    "beta", SQUAD_COLORS.beta,
    "charlie", SQUAD_COLORS.charlie,
    "#ffffff"
  ];

  map.addSource(sourceId, {
    type: "geojson",
    data: {
      type: "FeatureCollection",
      features: []
    }
  });

  // Tramos normales de la ruta.
  map.addLayer({
    id: `${prefix}-lines-solid`,
    type: "line",
    source: sourceId,
    filter: [
      "all",
      ["==", ["geometry-type"], "LineString"],
      ["!=", ["get", "stealth"], true]
    ],
    layout: {
      "line-cap": "round",
      "line-join": "round"
    },
    paint: {
      "line-color": squadColor,
      "line-width": 4,
 "line-opacity": [
  "case",
  ["==", ["get", "past"], true], 0,
  ["==", ["get", "pending"], true], 0.14,
  0.78
],
    }
  });

  // Desde una instrucción de sigilo hasta la siguiente instrucción,
  // la ruta se representa con una línea discontinua.
  map.addLayer({
    id: `${prefix}-lines-stealth`,
    type: "line",
    source: sourceId,
    filter: [
      "all",
      ["==", ["geometry-type"], "LineString"],
      ["==", ["get", "stealth"], true]
    ],
    layout: {
      "line-cap": "round",
      "line-join": "round"
    },
    paint: {
      "line-color": squadColor,
      "line-width": 4,
"line-opacity": [
  "case",
  ["==", ["get", "past"], true], 0,
  ["==", ["get", "pending"], true], 0.14,
  0.78
],
      "line-dasharray": [2, 2]
    }
  });

  // Símbolo de la instrucción dentro del círculo.
  map.addLayer({
    id: `${prefix}-action-icons`,
    type: "symbol",
    source: sourceId,
    filter: [
      "all",
      ["==", ["geometry-type"], "Point"],
      ["==", ["get", "kind"], "action"]
    ],
    layout: {
      "icon-image": ["get", "actionIcon"],
      "icon-size": 0.72,
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
      "symbol-z-order": "source",
      "symbol-sort-key": ["get", "sequence"]
    },
    paint: {
      "icon-opacity": prefix === "game-plan"
        ? getGamePlanIconOpacityExpression()
        : ["case", ["==", ["get", "pending"], true], 0.2, 1]
    }
  });
}

// Orden visual común: perímetro, edificios, entradas y, por encima, rutas tácticas.
function applyFieldLayerOrder(map, ids) {
  for (const id of ids) {
    if (map.getLayer(id)) map.moveLayer(id);
  }
}

function updatePlanningMapRoutes() {
  const source = state.planningMap?.getSource("lobby-plan-source");
  if (!source) return;

  source.setData(
    buildCaptainPlanFeatures(
      state.captainPlans,
      PLAN_SQUADS,
      state.planEditing
        ? {
            squad: state.selectedPlanSquad,
            points: state.planDrafts[state.selectedPlanSquad]
          }
        : null
    )
  );
}

function updateGameCaptainPlanRoute() {
  const source = state.map?.getSource("game-plan-source");
  if (!source || !state.team || !state.uid) return;

  const isCaptain = state.captains?.[state.team] === state.uid;
  const ownSquad = squadFor(state.uid);
const populatedSquads = PLAN_SQUADS.filter(squad =>
  gameMemberUids().some(uid => squadFor(uid) === squad)
);

const visibleSquads = isCaptain
  ? populatedSquads
  : populatedSquads.includes(ownSquad)
    ? [ownSquad]
    : [];

  source.setData(buildCaptainPlanFeatures(
    state.captainPlans,
    visibleSquads,
    state.planGameEditing
      ? { squad: state.selectedPlanSquad, points: state.planDrafts[state.selectedPlanSquad] }
      : null,
    state.started
  ));
  syncCaptainPlanHoldAnchors(visibleSquads);
  renderCaptainPlanGameControls();
}

function settingsLabel(info) {
  const arena = ARENAS.find((a) => a.id === info?.arena) || ARENAS[0];
  return `${arena.name} · ${getMode(info?.mode).name}` +
    (info?.modeConfig?.durationMin ? ` · ${info.modeConfig.durationMin} min` : "");
}
function fieldOutline() {
  return {
    type: "Feature",
    properties: {},
    geometry: { type: "Polygon", coordinates: [[...FIELD.polygon, FIELD.polygon[0]]] },
  };
}
// Cambia los mapas ya creados a otra arena.
function useArena(id) {
  if (!selectArena(id)) return;
  destroyPlanningMap(); // se vuelve a crear con la arena nueva
  const map = state.map;
  if (!map) return;
  // Si el mapa aún está cargando, su evento "load" ya usará la arena nueva.
  if (map.getSource("field-outline")) {
    map.getSource("field-outline").setData(fieldOutline());
    map.getSource("field-entrances")?.setData(FIELD.entrances);
    map.getSource("construccion")?.setData(FIELD.buildings);
  }
  map.jumpTo({ center: FIELD.center, zoom: 16 });
}
function renderModeInfo(id, mode, config) {
  const table = document.createElement("table");
  table.className = "stats-table mode-table";
  for (const [label, value] of describeMode(mode, config)) {
    const row = table.insertRow();
    const head = document.createElement("th");
    head.scope = "row";
    head.textContent = label;
    row.append(head);
    row.insertCell().textContent = value;
  }
  $(id).replaceChildren(table);
}
async function applyGameSettings(game) {
  const info = (await get(dbRef(`games/${game}/info`))).val() || {};
  useArena(info.arena);
  $("lobby-settings").textContent = settingsLabel(info);
  renderModeInfo("lobby-mode-desc", getMode(info.mode), info.modeConfig);
  state.lobbyInfo = info;
}

// ---- Reglas del modo durante la partida (cada modo está en src/modes) ----
let matchTimer = null;
let matchMarkers = [];
let matchUnsub = null;
let wakeLock = null;
let modeAction = null;
let zoneElements = {};
let domUnsub = null;
let reviving = false;
const canRespawn = () => !!getMode(state.lobbyInfo?.mode).respawn;
async function reviveOwnPlayer() {
  if (reviving || !state.dead || state.gameOver) return;
  reviving = true;
  const { game, team, uid } = state;
  try {
    await flushPendingDeath();
    if (localStorage.getItem(pendingDeathStorageKey())) return;
    await update(dbRef(`games/${game}/teamStatus/${team}/${uid}`), { alive: true, deadAt: null });
    await update(dbRef(`games/${game}/teamPlayers/${team}/${uid}`), {
      dead: false, deadAt: null, deathLat: null, deathLng: null, online: true, lastSeen: serverTimestamp(),
    });
    if (state.game !== game) return;
    state.dead = false;
    removeMarker(`grave-${uid}`);
    updateGameHeading();
    refreshDeathButton();
    $("enemy-mark-btn").disabled = false;
    $("help-mark-btn").disabled = false;
    updateCaptainOrderControls();
    renderCaptainPlanGameControls();
    if (state.watchId === null) startGps();
    startDeviceOrientation();
    if (micWanted()) setVoice(true);
    publishPresence().catch(console.warn);
    navigator.vibrate?.(600);
    toast("¡Has revivido!");
  } catch (e) {
    console.warn("No se pudo revivir:", e);
  } finally {
    reviving = false;
  }
}
function clearModeMarkers() {
  zoneElements = {};
  matchMarkers.forEach((marker) => marker.remove());
  matchMarkers = [];
}
// Puntos del modo: solo los ve el equipo del jugador especial.
function showModeMarkers(map, info, role, lobby) {
  clearModeMarkers();
  if (!map || !info) return;
  // Si el modo tiene un jugador especial, solo su equipo ve los puntos.
  if (getMode(info.mode).role && (!role || lobby?.[role]?.team !== state.team)) return;
  for (const p of getMode(info?.mode).points || []) {
    const at = info.modeConfig?.[p.key];
    if (!at) continue;
    const el = document.createElement("span");
    el.className = "mode-marker";
    el.textContent = p.icon;
    el.title = p.label;
    if (p.circle && info.modeConfig.radius) {
      matchMarkers.push(zoneCircle(maplibregl, map, at, Math.max(info.modeConfig.radius, p.minRadius || 0), p));
      zoneElements[p.key] = matchMarkers.at(-1).el;
      if (p.base && state.team) {
        const own = p.base === state.team;
        zoneElements[p.key].classList.add(own ? "own" : "rival");
        zoneElements[p.key].querySelector(".zone-label").textContent = own ? "Tu base" : "Rival";
      }
      continue;
    }
    matchMarkers.push(new maplibregl.Marker({ element: el }).setLngLat(at).addTo(map));
  }
}
async function showGameCodes(game) {
  try {
    const secrets = (await get(dbRef(`games/${game}/secrets`))).val();
    if (!secrets || state.adminGame !== game) return;
    $("admin-game-codes").textContent = [
      `BOMBA: ${formatCode(secrets.bombCode)}`,
      ...Object.keys(secrets.zones).map((code, i) => `ZONA ${i + 1}: ${formatCode(code)}`),
    ].join("\n");
    $("admin-game-codes").classList.remove("hidden");
  } catch (e) {
    toast(`No se pudieron leer los códigos: ${e.message}`);
  }
}
// Activar o desactivar por GPS: hay que mantener el botón pulsado.
let holdTimer = null;
function cancelHold() {
  clearInterval(holdTimer);
  holdTimer = null;
  if (modeAction) $("mode-action-btn").textContent = modeAction.label;
}
function startHold() {
  if (!modeAction?.hold || holdTimer) return;
  const { hold, zone, path } = modeAction;
  const end = Date.now() + hold * 1000;
  const game = state.game;
  let lastValid = Date.now();
  const step = async () => {
    if (state.game !== game || state.dead) return cancelHold();
    // Un salto breve del GPS (hasta 3 s) no reinicia la cuenta.
    const valid = modeAction?.zone === zone;
    if (valid) lastValid = Date.now();
    else if (Date.now() - lastValid > 3000) {
      cancelHold();
      return toast("Activación cancelada: fuera de zona o GPS poco preciso.");
    }
    const left = Math.ceil((end - Date.now()) / 1000);
    if (left > 0) {
      $("mode-action-btn").textContent = `No sueltes… ${left}`;
      return;
    }
    if (!valid) return; // al llegar a cero hay que estar dentro
    cancelHold();
    if (!navigator.onLine) return toast("Sin conexión. Busca cobertura y repite.");
    try {
      await runTransaction(dbRef(`games/${game}/${path}`), (current) => {
        if (current) return;
        return { at: serverTimestamp(), uid: state.uid, name: state.name || "Jugador", zone };
      }, { applyLocally: false });
    } catch (e) {
      toast(`No se pudo completar: ${e.message}`);
    }
  };
  holdTimer = setInterval(step, 200);
  step();
}
$("mode-action-btn").addEventListener("pointerdown", startHold);
for (const type of ["pointerup", "pointerleave", "pointercancel"]) {
  $("mode-action-btn").addEventListener(type, cancelHold);
}
$("mode-action-btn").addEventListener("contextmenu", (e) => e.preventDefault());

function openCodeDialog() {
  if (!modeAction?.fields) return;
  const action = modeAction;
  $("code-dialog-title").textContent = action.label;
  $("code-dialog-status").textContent = "";
  $("code-dialog-fields").replaceChildren(...action.fields.map((field) => {
    const label = document.createElement("label");
    const input = document.createElement("input");
    Object.assign(input, { maxLength: 12, autocomplete: "off", autocapitalize: "characters", spellcheck: false });
    input.dataset.key = field.key;
    label.append(field.label, input);
    return label;
  }));
  $("code-dialog-confirm").onclick = () => submitCodes(action);
  $("code-dialog").showModal();
}
async function submitCodes(action) {
  const game = state.game;
  const status = $("code-dialog-status");
  const codes = Object.fromEntries([...$("code-dialog-fields").querySelectorAll("input")]
    .map((input) => [input.dataset.key, normalizeCode(input.value)]));
  if (Object.values(codes).some((code) => code.length !== CODE_LENGTH)) {
    status.textContent = `Cada código tiene ${CODE_LENGTH} caracteres.`;
    return;
  }
  if (!navigator.onLine) {
    status.textContent = "Sin conexión. Busca cobertura y vuelve a intentarlo.";
    return;
  }
  $("code-dialog-confirm").disabled = true;
  status.textContent = "Comprobando…";
  try {
    // Nadie puede leer los intentos; Firebase los compara con los códigos secretos.
    await set(dbRef(`games/${game}/bombAttempts/${state.uid}`), codes);
    // Sin aplicar en local: nada cambia hasta que el servidor lo acepta.
    await runTransaction(dbRef(`games/${game}/${action.path}`), (current) => {
      if (current) return;
      return { at: serverTimestamp(), uid: state.uid, name: state.name || "Jugador" };
    }, { applyLocally: false });
    $("code-dialog").close();
  } catch (e) {
    status.textContent = /permission/i.test(e.message)
      ? "Código incorrecto o acción no permitida."
      : e.message;
  } finally {
    $("code-dialog-confirm").disabled = false;
  }
}
$("mode-action-btn").addEventListener("click", openCodeDialog);
$("code-dialog-cancel").addEventListener("click", () => $("code-dialog").close());

// Si oye "colpito" propone marcarse como muerto; nunca lo hace solo.
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
let askedDeathAt = 0;
function setVoice(on) {
  if (!on) {
    const current = recognition;
    recognition = null;
    current?.abort();
  } else if (!recognition) {
    if (!Recognition) return toast("Este navegador no permite reconocer la voz.");
    const r = new Recognition();
    Object.assign(r, { lang: "it-IT", continuous: true, interimResults: true });
    r.onresult = (event) => {
      const heard = [...event.results].slice(event.resultIndex)
        .map((result) => result[0].transcript).join(" ");
      if (/colpit[oaie]/i.test(heard)) suggestDeath();
    };
    r.onerror = (e) => {
      if (["not-allowed", "service-not-allowed", "audio-capture", "language-not-supported"].includes(e.error)) {
        setVoice(false);
        toast("No se pudo usar el micrófono. Pulsa el botón Micrófono o revisa los permisos.");
      }
    };
    // El navegador corta la escucha cada cierto tiempo: se reanuda.
    const restart = () => {
      if (recognition !== r) return;
      try { r.start(); } catch { setTimeout(restart, 2000); }
    };
    r.onend = () => setTimeout(restart, 500);
    recognition = r;
    try { r.start(); } catch { recognition = null; }
  }
  const mic = $("mic-btn");
  mic.classList.toggle("on", !!recognition);
  mic.setAttribute("aria-pressed", String(!!recognition));
  mic.title = recognition ? "Micrófono activado" : "Micrófono desactivado";
}
async function suggestDeath() {
  if (state.dead || state.gameOver || !state.started) return;
  if ($("death-confirm-dialog")?.open || Date.now() - askedDeathAt < 8000) return;
  askedDeathAt = Date.now();
  vibrate(400);
  beep(1200, 0.2);
  await confirmDeath();
  askedDeathAt = Date.now(); // si cancela, no volver a preguntar enseguida
}
// La casilla del menú se recuerda en este móvil y enciende el micrófono
// al empezar cada partida. El botón de la partida cambia la misma opción.
const MIC_KEY = "squadmap-mic";
const micWanted = () => localStorage.getItem(MIC_KEY) === "1";
function saveMic(on) {
  localStorage.setItem(MIC_KEY, on ? "1" : "0");
  $("mic-check").checked = on;
}
$("mic-check").checked = micWanted();
$("mic-check").addEventListener("change", async (event) => {
  const on = event.target.checked;
  saveMic(on);
  if (!on) return;
  // Pide el permiso ahora, para que no salga en mitad de la partida.
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    if (!Recognition) throw Error();
  } catch {
    saveMic(false);
    toast("Este móvil o navegador no permite usar el micrófono para la voz.");
  }
});
$("mic-btn").addEventListener("click", () => {
  const on = !recognition;
  saveMic(on);
  setVoice(on);
});

function stopMatch() {
  state.surrender = null;
  cancelSurrenderHold();
  setVoice(false);
  cancelHold();
  clearInterval(matchTimer);
  matchTimer = null;
  state.match = null;
  state.teamStatus = null;
  matchUnsub?.();
  matchUnsub = null;
  domUnsub?.();
  domUnsub = null;
  wakeLock?.release().catch(() => {});
  wakeLock = null;
  $("mode-action-btn").classList.add("hidden");
  $("mode-hud").classList.remove("alert");
  if ($("code-dialog").open) $("code-dialog").close();
  clearModeMarkers();
  $("mode-hud").classList.add("hidden");
}
// VIP: hay que seguir vivo dentro del destino durante mode.holdSeconds.
// Devuelve los segundos que faltan (0 si no está aguantando).
function holdAtGoal(match, context) {
  if (!match.mode.hasArrived || match.arrived || state.dead || state.gameOver) return 0;
  const now = Date.now();
  // Si la app estuvo parada (segundo plano), se empieza de nuevo.
  if (now - (match.seenAt || 0) > 5000) match.since = 0;
  match.seenAt = now;
  const inside = !!context.position && match.mode.hasArrived(context);
  if (inside) {
    match.since ||= now;
    match.lastInside = now;
  } else if (now - (match.lastInside || 0) > 3000) {
    match.since = 0; // un salto breve del GPS no reinicia la cuenta
  }
  if (!match.since) return 0;
  const left = match.mode.holdSeconds - Math.floor((now - match.since) / 1000);
  if (left <= 0 && inside) {
    match.arrived = true;
    checkGameWinner().catch(console.error);
  }
  return Math.max(0, left);
}
async function startMatch(game) {
  stopMatch();
  if (micWanted() && !state.dead) setVoice(true);
  const [info, role, lobby] = await Promise.all(["info", "vip", "lobby"].map(
    async (path) => (await get(dbRef(`games/${game}/${path}`))).val(),
  ));
  if (state.game !== game) return;
  const mode = getMode(info?.mode);
  state.match = {
    mode, role, config: info?.modeConfig || {},
    startedAt: Number(info?.startedAt) || 0, arrived: false,
  };
  showModeMarkers(state.map, info, role, lobby);
  const hud = !!mode.objective && (!mode.role || !!lobby?.[role]);
  const live = mode.createLive?.({
    db: { dbRef, set, runTransaction, serverTimestamp }, path: `games/${game}/domination`,
    uid: state.uid, team: state.team, config: state.match.config, now: serverNow, markers: zoneElements, toast,
  });
  $("mode-hud").classList.toggle("hidden", !hud);
  const render = () => {
    const match = state.match;
    if (!match) return;
    if ((state.dead || state.gameOver) && recognition) setVoice(false);
    const context = {
      uid: state.uid, role, myTeam: state.team, config: match.config, bomb: match.bomb,
      roleTeam: lobby?.[role]?.team, roleName: lobby?.[role]?.name, startedAt: match.startedAt,
      position: state.currentLocation,
    };
    const holding = holdAtGoal(match, context);
    if (hud) $("mode-objective").textContent = holding
      ? `🏁 ¡Aguanta en la zona! ${holding} s`
      : mode.objective(context);
    if (live) {
      $("mode-objective").textContent = live({
        dom: match.dom, position: state.currentLocation, dead: state.dead, over: state.gameOver, revive: reviveOwnPlayer,
      }) || mode.objective(context);
      checkGameWinner().catch(console.error);
    }
    modeAction = state.dead || state.gameOver ? null : mode.action?.(context) || null;
    $("mode-action-btn").classList.toggle("hidden", !modeAction);
    if (!holdTimer) {
      $("mode-action-btn").textContent = modeAction?.label || "";
      $("mode-action-btn").disabled = !!modeAction?.disabled;
    }
    const armed = !!match.bomb?.armed && !match.bomb?.defused && !state.gameOver;
    $("mode-hud").classList.toggle("alert", armed);
    if (!match.config.durationMin || !match.startedAt) return;
    const end = mode.deadline?.(context) ?? match.startedAt + match.config.durationMin * 60000;
    const left = Math.max(0, Math.ceil((end - serverNow()) / 1000));
    $("mode-timer").textContent = live && !left ? "⏱ Prórroga"
      : `⏱ ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
    if (armed && left && left <= 30) beep();
    if (!left) checkGameWinner().catch(console.error);
  };
  $("mode-timer").textContent = "";
  matchTimer = setInterval(render, 1000);
  if (live) {
    domUnsub = onValue(dbRef(`games/${game}/domination`), (snap) => {
      if (state.match) state.match.dom = snap.val() || {};
    }, (e) => toast(`Error en Dominación: ${e.message}`));
  }
  if (mode.action) {
    // La alarma necesita la app abierta: intentar que la pantalla no se apague.
    navigator.wakeLock?.request("screen").then((lock) => { wakeLock = lock; }).catch(() => {});
    matchUnsub = onValue(dbRef(`games/${game}/bomb`), (snap) => {
      if (!state.match) return;
      const before = state.match.bomb;
      state.match.bomb = snap.val() || {};
      if (state.match.bomb.armed && !state.match.bomb.defused && !before?.armed) {
        siren();
        toast("☢️ ¡Bomba activada!");
      }
      render();
      checkGameWinner().catch(console.error);
    }, (e) => toast(`Error leyendo la bomba: ${e.message}`));
  }
  render();
  checkGameWinner().catch(console.error);
}
for (const [id, options] of [
  ["new-game-arena", ARENAS.map((a) => [a.id, a.name])],
  ["new-game-mode", MODES.map((mode) => [mode.name, mode.name])],
]) {
  $(id).replaceChildren(...options.map(([value, label]) => new Option(label, value)));
}

let modeSetup = null;
function renderModeSetup() {
  const mode = getMode($("new-game-mode").value);
  const describe = () => {
    renderModeInfo("new-game-mode-desc", mode, { method: $("mode-setup").querySelector('[data-key="method"]')?.value });
  };
  $("mode-setup").onchange = describe;
  modeSetup ??= createModeSetup({ maplibregl, box: $("mode-setup"), toast });
  modeSetup.render(mode, ARENAS.find((a) => a.id === $("new-game-arena").value) || ARENAS[0]);
  describe();
}
$("new-game-mode").addEventListener("change", renderModeSetup);
$("new-game-arena").addEventListener("change", renderModeSetup);

function destroyPlanningMap() {
  if (state.planningMap) {
    state.planningMap.remove();
    state.planningMap = null;
  }

  state.planEditing = false;
  state.planDirty = false;
}

function makePlanningMap() {
  if (!state.team) return;

  if (state.planningMap) {
    setTimeout(() => state.planningMap?.resize(), 120);
    return;
  }

  const map = new maplibregl.Map({
    container: "planning-map",
    center: FIELD.center,
    zoom: 16,
    minZoom: 10,
    maxZoom: 19,
    attributionControl: { compact: false },
    style: {
      version: 8,
      sources: {
        osm: {
          type: "raster",
          tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
          tileSize: 256,
          attribution: "© OpenStreetMap"
        }
      },
      layers: [
        { id: "osm", type: "raster", source: "osm" }
      ]
    }
  });

  state.planningMap = map;
  showModeMarkers(map, state.lobbyInfo, state.vip, state.lobby);

  map.on("load", () => {
    map.addSource("planning-field-outline", {
      type: "geojson",
      data: {
        type: "Feature",
        properties: {},
        geometry: {
          type: "Polygon",
          coordinates: [[...FIELD.polygon, FIELD.polygon[0]]]
        }
      }
    });

    map.addLayer({
      id: "planning-field-fill",
      type: "fill",
      source: "planning-field-outline",
      paint: {
        "fill-color": "#ef4444",
        "fill-opacity": 0.12
      }
    });

    map.addLayer({
      id: "planning-field-line",
      type: "line",
      source: "planning-field-outline",
      paint: {
        "line-color": "#ef4444",
        "line-width": 3,
        "line-dasharray": [2, 1]
      }
    });

    map.addSource("planning-entrances", {
      type: "geojson",
      data: FIELD.entrances
    });

    map.addLayer({
      id: "planning-entrances-fill",
      type: "fill",
      source: "planning-entrances",
      layout: { "visibility": "visible" },
      paint: {
        "fill-color": OTHERS_FILL,
        "fill-opacity": OTHERS_OPACITY
      }
    });

    map.addLayer({
      id: "planning-entrances-line",
      type: "line",
      source: "planning-entrances",
      layout: { "visibility": "visible" },
      paint: {
        "line-color": OTHERS_LINE,
        "line-width": 1
      }
    });

    map.addSource("planning-buildings", {
      type: "geojson",
      data: FIELD.buildings
    });

    map.addLayer({
      id: "planning-buildings-fill",
      type: "fill",
      source: "planning-buildings",
      layout: { "visibility": "visible" },
      paint: {
        "fill-color": BUILD_FILL,
        "fill-opacity": BUILD_OPACITY
      }
    });

    map.addLayer({
      id: "planning-buildings-line",
      type: "line",
      source: "planning-buildings",
      layout: { "visibility": "visible" },
      paint: {
        "line-color": BUILD_LINE,
        "line-width": 1
      }
    });

    addCaptainPlanLayers(map, "lobby-plan");
    applyFieldLayerOrder(map, [
      "planning-field-fill",
      "planning-field-line",
      "planning-buildings-fill",
      "planning-buildings-line",
      "planning-entrances-fill",
      "planning-entrances-line",
      "lobby-plan-lines-solid",
      "lobby-plan-lines-stealth",
      "lobby-plan-action-circles",
      "lobby-plan-action-icons"
    ]);
    updatePlanningMapRoutes();
    setTimeout(() => map.resize(), 100);
  });

map.on("click", event => {
  if (state.captains?.[state.team] !== state.uid) return;

  if (!state.planEditing) {
    state.selectedPlanSquad = "alfa";
    state.planDrafts.alfa = getCaptainPlanPoints(state.captainPlans.alfa);
    state.planEditing = true;
    state.planningMap.getCanvas().style.cursor = "crosshair";
    renderCaptainPlanEditor();
  }

  addCaptainPlanPoint(event.lngLat);
});

  setTimeout(() => state.planningMap?.resize(), 150);
}

function subscribeCaptainPlans() {
  if (state.planUnsub) {
    state.planUnsub();
    state.planUnsub = null;
  }

  state.captainPlans = {};
  if (!state.game || !state.team) return;

  state.planUnsub = onValue(
    dbRef(`games/${state.game}/captainPlans/${state.team}`),
    snap => {
      state.captainPlans = snap.val() || {};
      if (!state.started && Object.values(state.captainPlans).some(plan =>
        Array.isArray(plan?.points) && plan.points.length > 0
      )) {
        state.lobbyPlanChanged = true;
        updateLobbyNavigationButtons();
      }

      if (!state.planEditing) {
        for (const squad of PLAN_SQUADS) {
          state.planDrafts[squad] =
            getCaptainPlanPoints(state.captainPlans[squad]);
        }
      }

      updatePlanningMapRoutes();
      renderCaptainPlanEditor();
    },
    error => {
      $("captain-plan-status").textContent =
        `Error cargando los planes: ${error.message}`;
    }
  );
}

function canEditCaptainPlan() {
  const isCaptain = !!(
    state.game && state.team && state.uid &&
    state.captains?.[state.team] === state.uid
  );
  return isCaptain && (
    (!state.started && state.planEditing) ||
    (state.started && !state.dead && !state.gameOver)
  );
}

function getHoldPointIndexes(points) {
  const indexes = [];
  (points || []).forEach((point, index) => {
    if (point?.action === "hold") indexes.push(index);
  });
  return indexes;
}

async function ensureInitialCaptainPlanProgress() {
  if (!state.game || !state.team || state.captains?.[state.team] !== state.uid) return;
  const writes = [];
  for (const squad of PLAN_SQUADS) {
    const plan = state.captainPlans?.[squad];
    const holds = getHoldPointIndexes(getCaptainPlanPoints(plan));
    if (!holds.length) continue;
    const current = Number(plan?.activeHoldNumber);
    if (!Number.isInteger(current) || current < 1 || current > holds.length) {
      const next = { ...plan, activeHoldNumber: 1, updatedAt: Date.now(), updatedBy: state.uid };
      state.captainPlans[squad] = next;
      writes.push(update(dbRef(`games/${state.game}/captainPlans/${state.team}/${squad}`), {
        activeHoldNumber: 1,
        updatedAt: next.updatedAt,
        updatedBy: state.uid
      }));
    }
  }
  if (writes.length) {
    try { await Promise.all(writes); }
    catch (error) {
      console.error("No se pudo inicializar el progreso táctico:", error);
      toast("No se pudo inicializar el progreso de las rutas tácticas.");
    }
  }
}

function recordCaptainPlanHistory(squad) {
  const undo = state.planUndo[squad];
  undo.push(cloneCaptainPlanPoints(state.planDrafts[squad]));

  if (undo.length > 50) undo.shift();
  state.planRedo[squad] = [];
}

// El capitán carga en la sala un plan preparado en "Crear plan táctico".
async function loadPlanFile(file) {
  const { game, team, uid } = state;
  if (!file || !game || state.started || state.captains?.[team] !== uid) return;
  const status = $("captain-plan-status");
  try {
    if (file.size > 200000) throw Error("El fichero es demasiado grande.");
    const plan = parsePlanFile(await file.text(), PLAN_SQUADS, getCaptainPlanPoints);
    const info = state.lobbyInfo || {};
    if (plan.arena !== (info.arena || ARENAS[0].id)) {
      throw Error("Este plan es de otra arena.");
    }
    const squads = Object.keys(plan.routes);
    const warning = plan.mode !== info.mode
      ? `El plan es del modo "${plan.mode}" y la partida es "${info.mode}".\n\n` : "";
    if (!confirm(`${warning}Se sustituirán las rutas de: ${squads.map(squadName).join(", ")}. ¿Cargar el plan?`)) return;
    await Promise.all(squads.map((squad) => {
      const points = plan.routes[squad];
      // Firebase exige al menos una posición de aguantar por ruta.
      if (!points.some((p) => p.action === "hold")) points.at(-1).action = "hold";
      recordCaptainPlanHistory(squad);
      state.planDrafts[squad] = points;
      state.planHoldCounts[squad] = getHoldPointIndexes(points).length;
      const write = (state.planWriteQueues[squad] || Promise.resolve())
        .catch(() => {})
        .then(() => set(dbRef(`games/${game}/captainPlans/${team}/${squad}`),
          { points, updatedAt: Date.now(), updatedBy: uid }));
      state.planWriteQueues[squad] = write;
      return write;
    }));
    updatePlanningMapRoutes();
    renderCaptainPlanEditor();
    status.textContent = "Plan cargado y compartido con tu equipo.";
  } catch (e) {
    status.textContent = e.message;
    toast(`No se pudo cargar el plan: ${e.message}`);
  }
}
$("load-plan-btn").addEventListener("click", () => $("load-plan-input").click());
$("load-plan-input").addEventListener("change", (event) => {
  loadPlanFile(event.target.files[0]);
  event.target.value = ""; // permite volver a elegir el mismo fichero
});

async function persistCaptainPlan(squad) {
  if (!canEditCaptainPlan()) return false;

  const points = cloneCaptainPlanPoints(state.planDrafts[squad]);
  const holdCount = points.filter(point => point.action === "hold").length;
  if (points.length && points.at(-1).action !== "hold") {
    const message = `Sin guardar: termina la ruta con "${TACTICAL_ACTIONS.hold.label}".`;
    const status = $("captain-plan-status");
    if (status && !state.started) status.textContent = message;
    const gameStatus = $("captain-plan-game-status");
    if (gameStatus && state.started) gameStatus.textContent = message;
    updatePlanningMapRoutes();
    updateGameCaptainPlanRoute();
    return false;
  }

  const planRef = dbRef(`games/${state.game}/captainPlans/${state.team}/${squad}`);
  if (!points.length) {
    delete state.captainPlans[squad];
    updatePlanningMapRoutes();
    updateGameCaptainPlanRoute();
    const queuedDelete = state.planWriteQueues[squad] || Promise.resolve();
    const nextDelete = queuedDelete.catch(() => {}).then(() => remove(planRef));
    state.planWriteQueues[squad] = nextDelete;
    await nextDelete;
    const status = state.started ? $("captain-plan-game-status") : $("captain-plan-status");
    if (status) status.textContent = `Plan ${squadName(squad).toUpperCase()} eliminado.`;
    return true;
  }

  const previousPlan = state.captainPlans[squad] || {};
  const previousHoldCount = getHoldPointIndexes(getCaptainPlanPoints(previousPlan)).length;
  const payload = {
    points,
    updatedAt: Date.now(),
    updatedBy: state.uid
  };
  const existingProgress = Number(previousPlan.activeHoldNumber);
  if (state.started) {
    // Al añadir una nueva posición de aguantar, activar inmediatamente
    // esa posición para que el escuadrón siga el destino recién creado.
    const addedHoldPosition = holdCount > previousHoldCount &&
      points[points.length - 1]?.action === "hold";
    payload.activeHoldNumber = addedHoldPosition
      ? holdCount
      : previousHoldCount === 0
        ? 1
        : Number.isInteger(existingProgress) && existingProgress >= 1
          ? Math.min(existingProgress, holdCount)
          : 1;
    state.selectedPlanSquad = squad;

    if (addedHoldPosition) {
      state.planGamePendingPointSquad = null;
      state.planGameToolsVisible = false;
      state.planGamePlacingSquad = null;
      if (state.map) state.map.getCanvas().style.cursor = "";
    }
  } else if (Number.isInteger(existingProgress) && existingProgress >= 1) {
    payload.activeHoldNumber = Math.min(existingProgress, holdCount);
  }
  state.captainPlans[squad] = payload;

  updatePlanningMapRoutes();
  updateGameCaptainPlanRoute();
  fitMapToVisibleCaptainPlans(true);

  const queued = state.planWriteQueues[squad] || Promise.resolve();
  const nextWrite = queued.catch(() => {}).then(() => set(planRef, payload));
  state.planWriteQueues[squad] = nextWrite;

  try {
    await nextWrite;
    if (!state.started) {
      state.lobbyPlanChanged = true;
      updateLobbyNavigationButtons();
    }
    const status = state.started ? $("captain-plan-game-status") : $("captain-plan-status");

    return true;
  } catch (error) {
    console.error("Error guardando el plan táctico:", error);
    const status = state.started ? $("captain-plan-game-status") : $("captain-plan-status");
    if (status) status.textContent = `No se pudo guardar ${squadName(squad).toUpperCase()}: ${error.message}`;
    toast("No se pudo guardar el cambio táctico.");
    throw error;
  }
}

async function addCaptainPlanPoint(lngLat, requestedSquad = null) {
  if (!canEditCaptainPlan()) return;

  const squad = requestedSquad || state.selectedPlanSquad;
  state.selectedPlanSquad = squad;
  const points = state.planDrafts[squad] || [];

  if (points.length >= 30) {
    toast("El recorrido admite un máximo de 30 puntos.");
    return;
  }

  recordCaptainPlanHistory(squad);
  points.push({ lat: lngLat.lat, lng: lngLat.lng });
  state.planDrafts[squad] = points;
  if (state.started) state.planGamePendingPointSquad = squad;

  updatePlanningMapRoutes();
  updateGameCaptainPlanRoute();
  if (state.started) renderCaptainPlanGameControls();
  else renderCaptainPlanEditor();
  await persistCaptainPlan(squad);
}

async function undoCaptainPlan() {
  if (!canEditCaptainPlan()) return;

  const squad = state.selectedPlanSquad;
  const currentPoints = cloneCaptainPlanPoints(state.planDrafts[squad]);
  let previous = state.planUndo[squad].pop();

  // Al volver a abrir el editor, el recorrido guardado ya está cargado,
  // pero no existe historial local de esta sesión. En ese caso, Volver
  // elimina únicamente el último punto guardado, no toda la ruta.
  if (!previous && currentPoints.length) {
    previous = currentPoints.slice(0, -1);
  }
  if (!previous) return;

  state.planRedo[squad].push(currentPoints);
  if (state.planRedo[squad].length > 50) state.planRedo[squad].shift();
  state.planDrafts[squad] = cloneCaptainPlanPoints(previous);

  if (state.started) {
    const currentLast = currentPoints[currentPoints.length - 1];
    const previousLast = state.planDrafts[squad][state.planDrafts[squad].length - 1];
    const wasPending = state.planGamePendingPointSquad === squad;
    const undidHoldAssignment = currentPoints.length === state.planDrafts[squad].length &&
      currentLast?.action === "hold" && previousLast?.action !== "hold";
    if (wasPending || undidHoldAssignment) {
      state.planGamePendingPointSquad = state.planDrafts[squad].length && previousLast?.action !== "hold" ? squad : null;
    }
  }
  updatePlanningMapRoutes();
  updateGameCaptainPlanRoute();
  if (state.started) renderCaptainPlanGameControls();
  else renderCaptainPlanEditor();
  await persistCaptainPlan(squad);
}

async function redoCaptainPlan() {
  if (!canEditCaptainPlan()) return;

  const squad = state.selectedPlanSquad;
  const next = state.planRedo[squad].pop();
  if (!next) return;

  const currentPoints = cloneCaptainPlanPoints(state.planDrafts[squad]);
  state.planUndo[squad].push(currentPoints);
  state.planDrafts[squad] = cloneCaptainPlanPoints(next);

  if (state.started) {
    const currentLast = currentPoints[currentPoints.length - 1];
    const nextLast = state.planDrafts[squad][state.planDrafts[squad].length - 1];
    const wasPending = state.planGamePendingPointSquad === squad;
    const redidPointAddition = state.planDrafts[squad].length > currentPoints.length && nextLast?.action !== "hold";
    const redidNonHoldAssignment = currentPoints.length === state.planDrafts[squad].length &&
      currentLast?.action !== "hold" && nextLast?.action !== "hold";
    if (wasPending || redidPointAddition || redidNonHoldAssignment) {
      state.planGamePendingPointSquad = state.planDrafts[squad].length && nextLast?.action !== "hold" ? squad : null;
    }
  }
  updatePlanningMapRoutes();
  updateGameCaptainPlanRoute();
  if (state.started) renderCaptainPlanGameControls();
  else renderCaptainPlanEditor();
  await persistCaptainPlan(squad);
}

async function toggleCaptainPlanAction(action) {
  if (!canEditCaptainPlan()) return;
  if (!TACTICAL_ACTIONS[action]) return;

  const squad = state.selectedPlanSquad;
  const points = state.planDrafts[squad] || [];

  if (state.started && state.planGamePendingPointSquad !== squad) {
    toast("Primero añade un nuevo punto al final de la ruta.");
    return;
  }

  if (!points.length) {
    toast("Añade primero un punto al recorrido.");
    return;
  }

  recordCaptainPlanHistory(squad);

  const lastPoint = points[points.length - 1];
  if (lastPoint.action === action) {
    delete lastPoint.action;
  } else {
    // Cada punto admite una sola instrucción. Los iconos de puntos
    // anteriores se conservan, por lo que un recorrido puede tener varios.
    lastPoint.action = action;
  }

  if (state.started) {
    state.planGamePendingPointSquad = lastPoint.action === "hold" ? null : squad;
  }
  updatePlanningMapRoutes();
  updateGameCaptainPlanRoute();
  if (state.started) renderCaptainPlanGameControls();
  else renderCaptainPlanEditor();
  await persistCaptainPlan(squad);
}

function tacticalActionSvg(action) {
  const paths = {
    hold: `
      <path d="M5 5h14l-1 10-6 7-6-7z"/>
    `,
    stealth: `
      <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/>
      <circle cx="12" cy="12" r="3"/>
      <path d="M3 21 21 3"/>
    `,
    stairs: `
      <path d="M3 20.6V16.1H8.25V11.6H13.5V7.1H21M3 20.6H21"/>
    `
  };

  return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[action]}</svg>`;
}

function renderCaptainPlanEditor() {
  const section = $("captain-plan-section");
  const controls = $("captain-plan-controls");
  const status = $("captain-plan-status");
  if (!section || !controls || !status) return;
  if ($("lobby-plan-screen")?.classList.contains("hidden")) return;

  if (!state.team) {
    section.classList.add("hidden");
    return;
  }

  section.classList.remove("hidden");

  const isCaptain = state.captains?.[state.team] === state.uid;
  $("load-plan-btn").classList.toggle("hidden", !isCaptain || state.started);
  if (!isCaptain) {
    controls.innerHTML = `
    `;
    status.textContent = "Planes compartidos en tiempo real.";
    return;
  }

  const squad = PLAN_SQUADS.includes(state.selectedPlanSquad)
    ? state.selectedPlanSquad
    : "alfa";
  state.selectedPlanSquad = squad;

  const points = state.planDrafts[squad] || [];
  const lastAction = points.length
    ? points[points.length - 1].action || ""
    : "";

  const tabs = PLAN_SQUADS.map(value => `
    <button
      type="button"
      class="plan-squad-tab ${value === squad ? "active" : ""}"
      data-plan-squad="${value}"
      aria-pressed="${value === squad ? "true" : "false"}"
    >
      ${squadName(value)}
    </button>
  `).join("");

  const historyButtons = `
    <div class="plan-history-buttons">
      <button type="button" class="quiet"
        data-plan-history="undo"
        ${state.planUndo[squad].length ? "" : "disabled"}>
        <span aria-hidden="true">↶</span> Volver
      </button>
      <button type="button" class="quiet"
        data-plan-history="redo"
        ${state.planRedo[squad].length ? "" : "disabled"}>
        <span aria-hidden="true">↷</span> Adelante
      </button>
    </div>
  `;

  const actionButtons = Object.entries(TACTICAL_ACTIONS).map(([key, item]) => `
    <button
      type="button"
      class="plan-tactical-action ${lastAction === key ? "active" : ""}"
      data-plan-action="${key}"
      aria-pressed="${lastAction === key ? "true" : "false"}"
      ${points.length ? "" : "disabled"}
      title="${item.label}"
    >
      ${tacticalActionSvg(key)}
      <span>${item.label}</span>
    </button>
  `).join("");

  controls.innerHTML = `
    <div class="plan-squad-tabs">${tabs}</div>
    <div class="plan-tactical-actions">${actionButtons}</div>
    ${historyButtons}
  `;

  controls.querySelectorAll("[data-plan-squad]").forEach(button => {
    button.addEventListener("click", () => {
      const nextSquad = button.dataset.planSquad;
      if (!PLAN_SQUADS.includes(nextSquad)) return;
      if (nextSquad === state.selectedPlanSquad && state.planEditing) return;

      state.selectedPlanSquad = nextSquad;
      if (!state.planEditing) {
        state.planDrafts[nextSquad] =
          getCaptainPlanPoints(state.captainPlans[nextSquad]);
      }
      state.planEditing = true;

      if (state.planningMap) {
        state.planningMap.getCanvas().style.cursor = "crosshair";
      }

      updatePlanningMapRoutes();
      renderCaptainPlanEditor();
    });
  });

  controls.querySelectorAll("[data-plan-history]").forEach(button => {
    button.addEventListener("click", () => {
      if (button.dataset.planHistory === "undo") {
        undoCaptainPlan();
      } else {
        redoCaptainPlan();
      }
    });
  });

  controls.querySelectorAll("[data-plan-action]").forEach(button => {
    button.addEventListener("click", () => {
      toggleCaptainPlanAction(button.dataset.planAction);
    });
  });

  const hasHoldPosition = points.some(point => point.action === "hold");
  status.textContent = "";
}

function getActiveHoldNumber(squad) {
  const plan = state.captainPlans?.[squad] || {};
  const total = getHoldPointIndexes(getCaptainPlanPoints(plan)).length;
  if (!total) return { current: 0, total: 0 };
  const current = Math.max(1, Math.min(total, Number(plan.activeHoldNumber) || 1));
  return { current, total };
}

async function setCaptainPlanProgress(squad, nextNumber) {
  if (state.captains?.[state.team] !== state.uid) return;
  const plan = state.captainPlans?.[squad];
  if (!plan) return;
  const total = getHoldPointIndexes(getCaptainPlanPoints(plan)).length;
  if (!total) return;
  const previous = getActiveHoldNumber(squad).current;
  const next = Math.max(1, Math.min(total, nextNumber));
  if (next === previous) {
    renderCaptainPlanGameControls();
    return;
  }
  state.captainPlans[squad] = { ...plan, activeHoldNumber: next };
  updateGameCaptainPlanRoute();
  try {
    const progressRef = dbRef(`games/${state.game}/captainPlans/${state.team}/${squad}`);
    const queued = state.planWriteQueues[squad] || Promise.resolve();
    const nextWrite = queued.catch(() => {}).then(() => update(progressRef, {
      activeHoldNumber: next,
      updatedAt: Date.now(),
      updatedBy: state.uid
    }));
    state.planWriteQueues[squad] = nextWrite;
    await nextWrite;
    const status = $("captain-plan-game-status");
    if (status) status.textContent = `${squadName(squad).toUpperCase()} · orden ${next} de ${total} activada.`;
  } catch (error) {
    state.captainPlans[squad] = { ...state.captainPlans[squad], activeHoldNumber: previous };
    updateGameCaptainPlanRoute();
    toast(`No se pudo actualizar la orden de ${squadName(squad).toUpperCase()}: ${error.message}`);
  }
  renderCaptainPlanGameControls();
}

function handleCaptainPlanSquadClick(squad) {
  if (!state.started || state.dead || state.gameOver || state.captains?.[state.team] !== state.uid) return;
  state.planGameEditing = true;
  state.selectedPlanSquad = squad;
  state.planGameToolsVisible = false;
  state.planGamePlacingSquad = null;
  if (state.map) state.map.getCanvas().style.cursor = "";
  discardUnfinishedRoutes(squad);
  const { current, total } = getActiveHoldNumber(squad);
  if (!total || current >= total) {
state.planGameToolsVisible = true;
cancelMapIdleRouteZoom();
state.planGamePlacingSquad = squad;
    discardUnfinishedRoutes(squad);
    state.planGamePendingPointSquad = null;
    state.placingEnemy = false;
    state.placingHelp = false;
    state.placingOrder = false;
    selectUniqueButton(null);
    if (state.map) state.map.getCanvas().style.cursor = "crosshair";
    renderCaptainPlanGameControls();
    return;
  }
  state.planGamePlacingSquad = null;
  setCaptainPlanProgress(squad, current + 1);
}

function retreatCaptainPlanSquad(squad) {
  if (!state.started || state.dead || state.gameOver || state.captains?.[state.team] !== state.uid) return;
  state.planGameEditing = true;
  state.selectedPlanSquad = squad;
  state.planGameToolsVisible = false;
  state.planGamePlacingSquad = null;
  const { current } = getActiveHoldNumber(squad);
  if (current > 1) setCaptainPlanProgress(squad, current - 1);
  else {
    toast(`${squadName(squad).toUpperCase()} ya está en su primera posición.`);
    renderCaptainPlanGameControls();
  }
}

function renderCaptainPlanGameControls() {
  const section = $("captain-plan-game-controls");
  const editor = $("captain-plan-game-editor");
  const status = $("captain-plan-game-status");
  if (!section || !editor || !status) return;
  const isCaptain = state.started && state.captains?.[state.team] === state.uid;
  const canCommand = isCaptain && !state.dead && !state.gameOver;
  section.classList.toggle("hidden", !canCommand);
  if (!canCommand) {
    editor.innerHTML = "";
    return;
  }

  const squad = PLAN_SQUADS.includes(state.selectedPlanSquad) ? state.selectedPlanSquad : "alfa";
  const points = state.planDrafts[squad] || getCaptainPlanPoints(state.captainPlans[squad]);
  const pendingPoint = state.planGamePendingPointSquad === squad && points.length > 0;
  const undoDisabled = !state.planUndo[squad]?.length;
  const redoDisabled = !state.planRedo[squad]?.length;
  const historyButtons = `
    <div class="plan-history-buttons">
      <button type="button" class="quiet" data-game-plan-history="undo" ${undoDisabled ? "disabled" : ""}><span aria-hidden="true">↶</span> Volver</button>
      <button type="button" class="quiet" data-game-plan-history="redo" ${redoDisabled ? "disabled" : ""}><span aria-hidden="true">↷</span> Adelante</button>
    </div>`;
  const squadButtons = PLAN_SQUADS.map(value => {
    const alivePlayers = gameMemberUids().filter(uid =>
      squadFor(uid) === value &&
      !!state.teamPlayerData?.[uid] &&
      state.teamPlayerData[uid]?.dead !== true
    ).length;
    if (alivePlayers === 0) return "";
    const progress = getActiveHoldNumber(value);
    const placing = state.planGamePlacingSquad === value;
    return `<button type="button" class="plan-game-squad-button squad-${value} ${value === squad ? "active" : ""} ${placing ? "placing" : ""}" data-game-plan-squad="${value}" aria-pressed="${value === squad ? "true" : "false"}">
      ${squadBadgeSvg(value)}<span>${squadName(value)}</span><small>${progress.total ? `${progress.current}/${progress.total}` : "0/0"}</small>
    </button>`;
  }).join("");
  const lastAction = points.length ? points[points.length - 1].action || "" : "";
  const showTools = state.planGameToolsVisible && state.planGamePlacingSquad === squad;
  const actionButtons = showTools ? Object.entries(TACTICAL_ACTIONS).map(([key, item]) => `
    <button type="button" class="plan-tactical-action ${lastAction === key ? "active" : ""}" data-game-plan-action="${key}" ${pendingPoint ? "" : "disabled"} title="${item.label}">
      ${tacticalActionSvg(key)}<span>${item.label}</span>
    </button>`).join("") : "";

  editor.innerHTML = `<div class="plan-game-squad-buttons">${squadButtons}</div>${showTools ? `<div class="plan-tactical-actions">${actionButtons}</div>${historyButtons}` : ""}`;
  editor.querySelectorAll("[data-game-plan-squad]").forEach(button => {
    const targetSquad = button.dataset.gamePlanSquad;
    button.addEventListener("pointerdown", () => {
      clearTimeout(state.planLongPressTimer);
      state.planLongPressTimer = setTimeout(() => {
        state.planLongPressTimer = null;
        state.planSuppressNextClick = targetSquad;
        setTimeout(() => {
          if (state.planSuppressNextClick === targetSquad) state.planSuppressNextClick = null;
        }, 700);
        retreatCaptainPlanSquad(targetSquad);
      }, 1000);
    });
    const clearLongPress = () => {
      if (state.planLongPressTimer) clearTimeout(state.planLongPressTimer);
      state.planLongPressTimer = null;
    };
    button.addEventListener("pointerup", clearLongPress);
    button.addEventListener("pointercancel", clearLongPress);
    button.addEventListener("pointerleave", clearLongPress);
    button.addEventListener("click", () => {
      if (state.planSuppressNextClick === targetSquad) {
        state.planSuppressNextClick = null;
        return;
      }
      handleCaptainPlanSquadClick(targetSquad);
    });
    button.addEventListener("contextmenu", event => event.preventDefault());
  });
  editor.querySelectorAll("[data-game-plan-history]").forEach(button => {
    button.addEventListener("click", () => {
      if (button.dataset.gamePlanHistory === "undo") undoCaptainPlan();
      else redoCaptainPlan();
    });
  });
  editor.querySelectorAll("[data-game-plan-action]").forEach(button => {
    button.addEventListener("click", () => toggleCaptainPlanAction(button.dataset.gamePlanAction));
  });

  status.textContent = "";
}


function getVisiblePlanSquads() {
  return state.captains?.[state.team] === state.uid ? PLAN_SQUADS : [squadFor(state.uid)];
}

function fitMapToVisibleCaptainPlans(animate = true) {
  const map = state.map;
  if (!map) return;

  // Mantener el encuadre fijo mientras el capitán está ampliando una ruta.
  // También bloquea los reajustes provocados por la sincronización de Firebase.
  if (state.started && state.planGameEditing &&
      state.planGameToolsVisible && state.planGamePlacingSquad) {
    cancelMapIdleRouteZoom();
    return;
  }
  if (!map.isStyleLoaded?.()) {
    if (!map.__squadPlanFitWaiting) {
      map.__squadPlanFitWaiting = true;
      map.once("idle", () => {
        map.__squadPlanFitWaiting = false;
        fitMapToVisibleCaptainPlans(false);
      });
    }
    return;
  }

  // El encuadre incluye exclusivamente el tramo activo (no transparente)
  // de cada escuadrón visible. Los borradores y destinos futuros se excluyen.
  const coordinates = [];
  for (const squad of getVisiblePlanSquads()) {
    const plan = state.captainPlans?.[squad] || {};
    const points = getCaptainPlanPoints(plan);
    if (!points.length) continue;

    const holdIndexes = [];
    for (let i = 0; i < points.length; i++) {
      if (points[i].action === "hold") holdIndexes.push(i);
    }
    if (!holdIndexes.length) continue;

    const activeHoldNumber = Math.max(1, Number(plan.activeHoldNumber) || 1);
    const activeIndex = holdIndexes[Math.min(activeHoldNumber, holdIndexes.length) - 1];
    if (!Number.isInteger(activeIndex) || activeIndex < 0) continue;

    const previousHoldIndex = activeHoldNumber > 1
      ? (holdIndexes[activeHoldNumber - 2] ?? -1)
      : -1;
    const segmentStart = Math.max(0, previousHoldIndex);
    // Incluye el punto de mantener posición que cierra el tramo activo.
    for (let i = segmentStart; i <= activeIndex; i++) {
      const point = points[i];
      if (point && Number.isFinite(point.lng) && Number.isFinite(point.lat)) {
        coordinates.push([point.lng, point.lat]);
      }
    }
  }

  if (!coordinates.length) return;

  map.resize();
  const container = map.getContainer();
  const width = container.clientWidth || 0;
  const height = container.clientHeight || 0;
  if (width < 2 || height < 2) {
    requestAnimationFrame(() => fitMapToVisibleCaptainPlans(false));
    return;
  }

  const banner = container.querySelector(".squad-alive-banner");
  const bannerHeight = banner ? banner.getBoundingClientRect().height : 0;
  const usableHeight = Math.max(1, height - bannerHeight);
  // 80% central: 10% de margen en cada lado del área bajo el banner.
  const horizontal = Math.ceil(width * 0.10);
  const vertical = Math.ceil(usableHeight * 0.10);
  const padding = {
    left: horizontal,
    right: horizontal,
    top: Math.ceil(bannerHeight + vertical),
    bottom: vertical
  };

  map.stop();
  if (coordinates.length === 1) {
    map.jumpTo({
      center: coordinates[0],
      zoom: Math.min(18, Math.max(16, map.getZoom())),
      padding
    });
    return;
  }

  const bounds = new maplibregl.LngLatBounds();
  coordinates.forEach(coord => bounds.extend(coord));
  const camera = map.cameraForBounds(bounds, { padding, maxZoom: 18 });
  if (camera) map.jumpTo(camera);
}

function ensureSquadAliveBanner() {
  const container = state.map?.getContainer() || $("map");
  if (!container || container.querySelector(".squad-alive-banner")) return;
  const banner = document.createElement("div");
  banner.className = "squad-alive-banner";
  banner.setAttribute("aria-live", "polite");
  banner.innerHTML = `<span class="squad-alive-banner-content"></span>`;
  container.appendChild(banner);
  // La franja del banner no cuenta como mapa: allí los iconos se recortan.
  new ResizeObserver(() => {
    container.style.setProperty("--banner-h", `${banner.offsetHeight}px`);
    updateOffscreenIndicators();
  }).observe(banner);
}
const isOwnCaptain = () => state.started && state.captains?.[state.team] === state.uid;
// El capitán conserva el botón activo aunque haya muerto, para poder rendirse.
function refreshDeathButton() {
  const button = $("leave-btn");
  button.textContent = state.dead ? "Muerto ✓" : "Muerto";
  button.classList.toggle("death-confirmed", !!state.dead);
  button.disabled = state.gameOver || (state.dead && !isOwnCaptain());
}
function updateCaptainDeathAlert() {
  const container = state.map?.getContainer();
  if (!container) return;

  const captainUid = state.captains?.[state.team];
  if (!captainUid || captainUid === state.uid) return;

  const captain = state.teamPlayerData?.[captainUid];
  const isDead = captain?.dead === true;

  let alert = container.querySelector(".captain-death-alert");

  if (!isDead) {
    state.captainDeathAlertDismissed = false;
    alert?.remove();
    return;
  }

  if (state.captainDeathAlertDismissed || alert) return;

  alert = document.createElement("div");
  alert.className = "captain-death-alert";
  alert.textContent = "⚠ EL CAPITÁN HA SIDO ELIMINADO · PULSA PARA CERRAR";
  if (!state.gameOver) captainDown();

  Object.assign(alert.style, {
    position: "absolute",
    zIndex: "1000",
    top: "50%",
    left: "50%",
    transform: "translate(-50%, -50%)",
    width: "85%",
    padding: "18px",
    background: "#761d1d",
    color: "#ffffff",
    border: "2px solid #ff5555",
    borderRadius: "10px",
    textAlign: "center",
    fontWeight: "bold",
    cursor: "pointer",
    boxShadow: "0 4px 20px #0009"
  });

  alert.addEventListener("click", () => {
    state.captainDeathAlertDismissed = true;
    alert.remove();
  });

  container.appendChild(alert);
}
function updateSquadAliveBanner() {
  const container = state.map?.getContainer() || $("map");
  if (!container) return;

  ensureSquadAliveBanner();

  const target = container.querySelector(".squad-alive-banner-content");
  if (!target) return;

  const players = state.teamPlayerData || {};
  const captainUid = state.captains?.[state.team];
  const captainDead = captainUid && players[captainUid]?.dead === true;

  const squadCounts = PLAN_SQUADS.map(squad => {
    const members = gameMemberUids().filter(uid => squadFor(uid) === squad);
    const total = members.length;
    const alive = members.filter(uid => players[uid]?.dead !== true).length;

    return `<span class="squad-alive-count squad-${squad}">
      <b>${squadName(squad).toUpperCase()}</b> ${alive}/${total}
    </span>`;
  }).join(`<i aria-hidden="true">·</i>`);

  const captainStatus = captainUid
    ? `<span class="captain-banner-status ${captainDead ? "is-dead" : "is-alive"}">
        CAPITÁN ${captainDead ? "ELIMINADO" : "VIVO"}
        <span class="captain-badge"
              title="Capitán"
              aria-label="Capitán">C</span>
      </span>`
    : "";

  target.innerHTML = squadCounts + captainStatus;
}

function isHoldPointAcknowledged(squad, number, point) {
  const players = state.teamPlayerData || {};
  return Object.entries(players).some(([uid, player]) => {
    if (squadFor(uid) !== squad) return false;
    const ack = player?.holdAcknowledgements?.[squad]?.[number];
    return !!(ack && Math.abs(Number(ack.lat) - Number(point.lat)) < 0.000001 &&
      Math.abs(Number(ack.lng) - Number(point.lng)) < 0.000001);
  });
}

// Última situación conocida de cada posición de mi escuadrón, para avisar
// solo cuando pasa de intermitente a fija.
const holdAckSeen = new Map();
function announceHolding(squad, key, acknowledged) {
  if (squad !== squadFor(state.uid)) return;
  // Sin datos del equipo todavía no se sabe si ya estaba confirmada.
  if (!Object.keys(state.teamPlayerData || {}).length) return;
  if (holdAckSeen.get(key) === false && acknowledged && !state.dead && !state.gameOver) {
    announce(`${squadName(squad)}, holding position.`);
  }
  holdAckSeen.set(key, acknowledged);
}

function refreshHoldAnchorAcknowledgements() {
  for (const [id, marker] of state.markers.entries()) {
    if (!id.startsWith("captain-plan-hold-")) continue;
    const el = marker.getElement();
    if (!el) continue;
    const squad = el.dataset.holdSquad, number = Number(el.dataset.holdNumber);
    const point = { lat: Number(el.dataset.holdLat), lng: Number(el.dataset.holdLng) };
    const active = el.dataset.inactive !== "true";
    const acknowledged = active && isHoldPointAcknowledged(squad, number, point);
    if (active) announceHolding(squad, `${squad}:${number}:${point.lat},${point.lng}`, acknowledged);
    el.classList.toggle("hold-anchor-active", active);
    el.classList.toggle("hold-anchor-acknowledged", acknowledged);
    el.classList.toggle("hold-anchor-awaiting", active && !acknowledged);
el.style.setProperty(
  "--plan-hold-color",
  SQUAD_COLORS[squad] || "#ffffff"
);
    // Al confirmar la posición, sustituir el número parpadeante por
    // el mismo escudo que utiliza el botón de planificación táctica.
    const confirmedIcon = tacticalActionSvg("hold");
    const numberedBadge = `<span class="plan-hold-number-badge" style="--plan-hold-color:${SQUAD_COLORS[squad] || "#fff"}">${number}</span>`;
    const nextContent = acknowledged ? confirmedIcon : numberedBadge;
    if (el.innerHTML !== nextContent) el.innerHTML = nextContent;
  }
}

function getGamePlanIconOpacityExpression() {
  return [
    "case",
    ["==", ["get", "pending"], true], 0,
    ["==", ["get", "action"], "hold"], 0,
    1
  ];
}

function bindHoldMarkerPress(element) {
  if (element.dataset.holdPressBound === "true") return;
  element.dataset.holdPressBound = "true";
  element.style.touchAction = "none";
  let pressTimer = null;
  const cancel = () => { if (pressTimer) clearTimeout(pressTimer); pressTimer = null; };
  element.addEventListener("pointerdown", event => {
    const squad = element.dataset.holdSquad;
    if (element.dataset.inactive === "true") return;
    if (!state.uid || squadFor(state.uid) !== squad || state.dead || !state.started) return;
    event.preventDefault();
    event.stopPropagation();
    try { element.setPointerCapture(event.pointerId); } catch {}
    cancel();
    pressTimer = setTimeout(async () => {
      const number = Number(element.dataset.holdNumber);
      const lat = Number(element.dataset.holdLat), lng = Number(element.dataset.holdLng);
      try {
        await set(dbRef(`games/${state.game}/teamPlayers/${state.team}/${state.uid}/holdAcknowledgements/${squad}/${number}`), {
          lat, lng, acknowledgedAt: Date.now()
        });
        toast(`Posición ${number} confirmada.`);
      } catch (error) {
        toast(`No se pudo confirmar la posición: ${error.message}`);
      }
    }, 1000);
  });
  for (const eventName of ["pointerup", "pointercancel", "pointerleave"]) {
    element.addEventListener(eventName, event => { event.stopPropagation(); cancel(); });
  }
  element.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); });
}

function syncCaptainPlanHoldAnchors(visibleSquads = PLAN_SQUADS) {
  if (!state.map || !state.started || !state.map.getSource("game-plan-source")) return;
  const wanted = new Set();
  for (const squad of visibleSquads) {
    let number = 0;
    const points = state.planGameEditing && squad === state.selectedPlanSquad
      ? cloneCaptainPlanPoints(state.planDrafts[squad])
      : getCaptainPlanPoints(state.captainPlans?.[squad]);
    const activeHoldNumber = Math.max(1, Number(state.captainPlans?.[squad]?.activeHoldNumber) || 1);
    for (const point of points) {
      if (point.action !== "hold") continue;
      number++;
      const id = `captain-plan-hold-${squad}-${number}`;
      wanted.add(id);
      addOrUpdateMarker(id, {
        lat: point.lat,
        lng: point.lng,
        kind: "plan-hold-anchor",
        squad,
        number,
        active: number === activeHoldNumber,
        color: SQUAD_COLORS[squad]
      });
    }
  }
  for (const id of [...state.markers.keys()]) {
    if (id.startsWith("captain-plan-hold-") && !wanted.has(id)) removeMarker(id);
  }
  refreshHoldAnchorAcknowledgements();
}
function cancelMapIdleRouteZoom() {
  if (state.mapFollowResumeTimer) {
    clearTimeout(state.mapFollowResumeTimer);
  }
  state.mapFollowResumeTimer = null;
}

function scheduleMapIdleRouteZoom() {
  // No reajustar el zoom mientras el capitán amplía una ruta.
  if (state.planGameEditing &&
      state.planGameToolsVisible &&
      state.planGamePlacingSquad) {
    cancelMapIdleRouteZoom();
    return;
  }

  cancelMapIdleRouteZoom();
  state.mapFollowResumeTimer = setTimeout(() => {
    state.mapFollowResumeTimer = null;
    fitMapToVisibleCaptainPlans(true);
  }, 5000);
}
function makeMap() {
  state.map = new maplibregl.Map({
    container: "map",
    center: FIELD.center,
    zoom: 16,
    minZoom: 10,
    maxZoom: 19,
    attributionControl: { compact: false },
    style: {
      version: 8,
      sources: {
        osm: {
          type: "raster",
          tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
          tileSize: 256,
          attribution: "© OpenStreetMap",
        },
      },
      layers: [{ id: "osm", type: "raster", source: "osm" }],
    },
  });


state.map.on("dragstart", () => {
  state.mapFollowing = false;
  cancelMapIdleRouteZoom();
});

state.map.on("dragend", scheduleMapIdleRouteZoom);
state.map.on("zoomend", scheduleMapIdleRouteZoom);
state.map.on("rotateend", scheduleMapIdleRouteZoom);
state.map.on("pitchend", scheduleMapIdleRouteZoom);

const mapCanvas = state.map.getCanvas();
mapCanvas.addEventListener("pointerdown", cancelMapIdleRouteZoom);
mapCanvas.addEventListener("pointerup", scheduleMapIdleRouteZoom);
mapCanvas.addEventListener("wheel", scheduleMapIdleRouteZoom, { passive: true });
  state.map.on("move", updateOffscreenIndicators);
state.map.on("resize", updateOffscreenIndicators);
  state.map.on("rotate", updateOwnHeadingMarker);
  state.map.on("load", () => {
    state.map.addSource("field-outline", {
      type: "geojson",
      data: {
        type: "Feature",
        geometry: {
          type: "Polygon",
          coordinates: [[...FIELD.polygon, FIELD.polygon[0]]],
        },
        properties: {},
      },
    });
    state.map.addLayer({
      id: "field-fill",
      type: "fill",
      source: "field-outline",
      paint: { "fill-color": "#ef4444", "fill-opacity": 0.12 },
    });
    
    state.map.addLayer({
      id: "field-line",
      type: "line",
      source: "field-outline",
      paint: {
        "line-color": "#ef4444",
        "line-width": 3,
        "line-dasharray": [2, 1],
      },
    });

    // Capa GeoJSON: entradas del campo
    state.map.addSource("field-entrances", {
      type: "geojson",
      data: FIELD.entrances,
    });

    state.map.addLayer({
      id: "field-entrances-fill",
      type: "fill",
      source: "field-entrances",
      paint: {
        "fill-color": OTHERS_FILL,
        "fill-opacity": OTHERS_OPACITY,
      },
    });

    state.map.addLayer({
      id: "field-entrances-line",
      type: "line",
      source: "field-entrances",
      paint: {
        "line-color": OTHERS_LINE,
        "line-width": 1.25,
      },
    });

    
    // Capa GeoJSON: construcciones
    state.map.addSource("construccion", {
      type: "geojson",
      data: FIELD.buildings,
    });

    // Relleno de las construcciones
    state.map.addLayer({
      id: "construccion-fill",
      type: "fill",
      source: "construccion",
      paint: {
        "fill-color": BUILD_FILL,
        "fill-opacity": BUILD_OPACITY,
      },
    });
addCaptainPlanLayers(state.map, "game-plan");
updateGameCaptainPlanRoute();
ensureSquadAliveBanner();
updateSquadAliveBanner();
fitMapToVisibleCaptainPlans(false);
    // Contorno de las construcciones
    state.map.addLayer({
      id: "construccion-line",
      
      type: "line",
      source: "construccion",
      paint: {
        "line-color": BUILD_LINE,
        "line-width": 1,
      },
    });

    applyFieldLayerOrder(state.map, [
      "field-fill",
      "field-line",
      "construccion-fill",
      "construccion-line",
      "field-entrances-fill",
      "field-entrances-line",
      "game-plan-lines-solid",
      "game-plan-lines-stealth",
      "game-plan-action-circles",
      "game-plan-action-icons"
    ]);
  });
  state.map.on("click", (e) => {
    if (!state.started) return;
    if (state.planGamePlacingSquad && !state.dead && !state.gameOver && state.captains?.[state.team] === state.uid) {
      const squad = state.planGamePlacingSquad;
      state.selectedPlanSquad = squad;
      state.planGameEditing = true;
      if (state.map) state.map.getCanvas().style.cursor = "";
      addCaptainPlanPoint(e.lngLat, squad).catch(error => console.error("No se pudo añadir el punto táctico:", error));
      renderCaptainPlanGameControls();
      return;
    }
    state.mapClick = [e.lngLat.lng, e.lngLat.lat];
    if (state.placingOrder) {
      state.placingOrder = false;
      placeCaptainOrder(state.orderSquad || "alfa", state.mapClick);
    } else if (state.placingEnemy) {
      state.placingEnemy = false;
      state.placingHelp = false;
      placeTeamMark("enemy", state.mapClick);
    } else if (state.placingHelp) {
      state.placingHelp = false;
      if (!state.dead && !state.gameOver) placeTeamMark("help", state.mapClick);
    }
    state.mapClick = null;
  });
}
function renderTeamPlayerMarkers() {
  const seen = new Set();
  let count = 0;
  applySquadTheme();
  for (const [uid, p] of Object.entries(state.teamPlayerData || {})) {
    if (p?.team !== state.team) continue;
    const squad = squadFor(uid);
    const color = uid === state.uid ? SQUAD_DARK_COLORS[squad] : SQUAD_COLORS[squad];
    if (p?.dead === true) {
      const lat = Number.isFinite(p.deathLat) ? p.deathLat : p.lat;
      const lng = Number.isFinite(p.deathLng) ? p.deathLng : p.lng;
      const id = `grave-${uid}`;
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        seen.add(id);
        addOrUpdateMarker(id, { lat, lng, team: state.team, squad, color, kind: "grave", name: p.name });
      }
      removeMarker(`player-${uid}`);
      continue;
    }
    if (Number.isFinite(p?.lat) && Number.isFinite(p?.lng) && p.online) {
      const id = `player-${uid}`;
      seen.add(id);
      addOrUpdateMarker(id, { ...p, squad, color, kind: "player" });
      count++;
    }
  }
  for (const id of state.markers.keys())
    if ((id.startsWith("player-") || id.startsWith("grave-")) && !seen.has(id)) removeMarker(id);
  $("member-count").textContent = String(count);
}
function markerStackZIndex(kind) {
  // Por encima de las rutas: GPS, señales de enemigo y, finalmente, SOS.
  if (kind === "help") return "300";
  if (kind === "enemy") return "200";
  if (kind === "player" || kind === "grave") return "100";
  if (kind === "plan-hold-anchor") return "80";
  if (kind === "order") return "70";
  return "";
}

function addOrUpdateMarker(id, p) {
  if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return;
  let m = state.markers.get(id);
  if (!m) {
    const el = document.createElement("div");
    const isOwnPlayer = p.kind === "player" && id === `player-${state.uid}`;
    el.className = `map-marker ${
  p.kind === "enemy" ? "enemy-map-marker" :
  p.kind === "grave" ? "grave-marker" :
  p.kind === "help" ? "team-mark-marker" :
  p.kind === "order" ? "order-marker" :
  p.kind === "plan-hold-anchor" ? "plan-hold-anchor-marker" :
  isOwnPlayer ? "player-marker own-player-marker" :
  "player-marker"
}`;
    el.style.background = p.kind === "order"
  ? "transparent"
  : (p.kind === "enemy" || p.kind === "help")
    ? "#ef4444"
    : (p.color || (p.team === "red" ? "#ef4444" : "#2388d1"));
    el.title = p.kind === "grave" ? `Jugador eliminado: ${p.name || "Soldado"}` : p.kind === "help" ? "Ayuda" : p.kind === "enemy" ? "Enemigo" : p.kind === "order" ? `Orden del escuadrón ${String(p.squad || "").toUpperCase()}` : isOwnPlayer ? `Tu posición · ${p.name || "Tú"}` : p.name || "Jugador";
    if (p.kind === "enemy") el.innerHTML = ENEMY_ICON;
    if (p.kind === "help") el.textContent = "SOS";
if (p.kind === "order") {
  el.innerHTML = squadBadgeSvg(p.squad);
}
    if (p.kind === "plan-hold-anchor") {
      el.style.setProperty("--plan-hold-color", p.color || "#ffffff");
      el.innerHTML = `<span class="plan-hold-number-badge">${p.number}</span>`;
      el.title = `${String(p.squad || "").toUpperCase()} · Mantener posición ${p.number}`;
      el.dataset.inactive = p.active ? "false" : "true";
      el.dataset.holdSquad = p.squad;
      el.dataset.holdNumber = String(p.number);
      el.dataset.holdLat = String(p.lat);
      el.dataset.holdLng = String(p.lng);
      el.style.opacity = "1";
      el.style.pointerEvents = p.active ? "auto" : "none";
      bindHoldMarkerPress(el);
    }
    if (p.kind === "grave") el.textContent = "💀";
    if (isOwnPlayer) {
  el.innerHTML = `
    <span class="own-player-cone"></span>
    <span class="own-player-symbol">★</span>
  `;
}
m = new maplibregl.Marker({ element: el })
  .setLngLat([p.lng, p.lat])
  .addTo(state.map);

m.getElement().style.zIndex = markerStackZIndex(p.kind);

state.markers.set(id, m);
  } else {
    m.setLngLat([p.lng, p.lat]);
    const el = m.getElement();
m.getElement().style.zIndex = markerStackZIndex(p.kind);
    if (el) {
      el.style.background = p.kind === "order"
  ? "transparent"
  : (p.kind === "enemy" || p.kind === "help")
    ? "#ef4444"
    : (p.color || (p.team === "red" ? "#ef4444" : "#2388d1"));
      const isOwnPlayer = p.kind === "player" && id === `player-${state.uid}`;
      el.classList.toggle("own-player-marker", isOwnPlayer);
if (isOwnPlayer) {
  if (!el.querySelector(".own-player-cone")) {
    el.innerHTML = `
      <span class="own-player-cone"></span>
      <span class="own-player-symbol">★</span>
    `;
  }

  el.title = `Tu posición · ${p.name || "Tú"}`;
} else if (p.kind === "order") {
  el.innerHTML = squadBadgeSvg(p.squad);
  el.title = `Orden del escuadrón ${String(p.squad || "").toUpperCase()}`;
} else if (p.kind === "plan-hold-anchor") {
  el.style.setProperty("--plan-hold-color", p.color || "#ffffff");
  el.innerHTML = `<span class="plan-hold-number-badge">${p.number}</span>`;
  el.title = `${String(p.squad || "").toUpperCase()} · Mantener posición ${p.number}`;
  el.dataset.inactive = p.active ? "false" : "true";
  el.dataset.holdSquad = p.squad;
  el.dataset.holdNumber = String(p.number);
  el.dataset.holdLat = String(p.lat);
  el.dataset.holdLng = String(p.lng);
  el.style.opacity = "1";
  el.style.pointerEvents = p.active ? "auto" : "none";
  bindHoldMarkerPress(el);
} else if (p.kind === "enemy") {
  el.innerHTML = ENEMY_ICON;
  el.title = "Enemigo";
      } else if (p.kind === "help") {
        el.textContent = "SOS";
        el.title = "Ayuda";
      } else if (p.kind === "player") {
        el.textContent = "";
        el.title = p.name || "Jugador";
      }
    }
  }

updateOffscreenIndicators();
  updateOwnHeadingMarker();
}


function updateOffscreenIndicators() {
  if (!state.map) return;

  const container = state.map.getContainer();

  if (!state.offscreenLayer) {
    state.offscreenLayer = document.createElement("div");
    state.offscreenLayer.className = "offscreen-indicators";
    container.appendChild(state.offscreenLayer);
  }

const width = container.clientWidth;
const height = container.clientHeight;

const marginX = 10;
const marginY = 22;

const centerX = width / 2;
const centerY = height / 2;
// El área visible empieza debajo del banner.
const box = container.getBoundingClientRect();
const bannerH = container.querySelector(".squad-alive-banner")?.offsetHeight || 0;
const mapRect = { left: box.left, right: box.right, top: box.top + bannerH, bottom: box.bottom };
const candidates = [];

  for (const [id, marker] of state.markers.entries()) {
    const isOwnPosition = id === `player-${state.uid}`;
    const isSquadOrder = id.startsWith(`captain-order-${state.team}-`);
    const isHoldAnchor = id.startsWith("captain-plan-hold-");
    const originalElement = marker.getElement();
    const isActiveHold = isHoldAnchor && originalElement?.dataset.inactive !== "true";

    const isHelp = id.startsWith("help-");

    // Miniaturas para la posición propia, SOS, órdenes y mantener posición activo.
    // Los puntos de mantener posición futuros/inactivos no generan indicadores.
    if (!isOwnPosition && !isSquadOrder && !isActiveHold && !isHelp) {
      if (isHoldAnchor && originalElement) originalElement.style.opacity = "";
      continue;
    }

const position = marker.getLngLat();
const point = state.map.project(position);

const markerRect = originalElement.getBoundingClientRect();

// Calcular qué porcentaje del icono grande permanece visible.
const visibleWidth = Math.max(
  0,
  Math.min(markerRect.right, mapRect.right) -
  Math.max(markerRect.left, mapRect.left)
);

const visibleHeight = Math.max(
  0,
  Math.min(markerRect.bottom, mapRect.bottom) -
  Math.max(markerRect.top, mapRect.top)
);

const markerArea = Math.max(
  1,
  markerRect.width * markerRect.height
);

const visibleRatio =
  (visibleWidth * visibleHeight) / markerArea;

const largeMarkerVisible = visibleRatio >= 0.20;

// Nunca mostrar el grande y la miniatura simultáneamente.
originalElement.style.opacity = largeMarkerVisible ? "" : "0";

if (largeMarkerVisible) continue;

// Si está completamente fuera, mostrar la miniatura.

    const dx = point.x - centerX;
    const dy = point.y - centerY;

    if (!Number.isFinite(dx) || !Number.isFinite(dy)) continue;

const tx = Math.abs(dx) > 0
  ? (width / 2 - marginX) / Math.abs(dx)
  : Infinity;

const ty = Math.abs(dy) > 0
  ? (height / 2 - marginY) / Math.abs(dy)
  : Infinity;

    const t = Math.min(tx, ty);

    if (!Number.isFinite(t)) continue;

    const x = centerX + dx * t;
    const y = centerY + dy * t;

    const side = tx < ty
      ? (dx < 0 ? "left" : "right")
      : (dy < 0 ? "top" : "bottom");

    candidates.push({
      id,
      x,
      y,
      side,
      angle: Math.atan2(dy, dx) * 180 / Math.PI,
      icon: isOwnPosition
        ? `<span class="offscreen-player-star">★</span>`
        : isHelp
          ? `<span class="offscreen-sos">SOS</span>`
          : originalElement.innerHTML,
      background: isOwnPosition
        ? originalElement.style.background
        : "transparent",
      opacity: 1
    });
  }

  // Separar indicadores que coincidan en el mismo borde.
  for (const side of ["top", "bottom", "left", "right"]) {
    const group = candidates.filter(item => item.side === side);

group.forEach((item, index) => {
  const offset = (index - (group.length - 1) / 2) * 25;

  if (side === "top" || side === "bottom") {
    item.x = Math.max(
      marginX,
      Math.min(width - marginX - 20, item.x + offset)
    );
  } else {
    item.y = Math.max(
      marginY + 10,
      Math.min(height - marginY - 10, item.y + offset)
    );
  }
});
  }

  const activeIds = new Set();

  for (const item of candidates) {
    activeIds.add(item.id);

    let element = state.offscreenIndicators.get(item.id);

    if (!element) {
      element = document.createElement("div");
      element.className = "offscreen-indicator";
      state.offscreenIndicators.set(item.id, element);
      state.offscreenLayer.appendChild(element);
    }

element.innerHTML = `
  <span class="offscreen-icon"></span>
`;

    const icon = element.querySelector(".offscreen-icon");
    icon.innerHTML = item.icon;
    icon.style.background = item.background;
    icon.style.opacity = String(item.opacity ?? 1);

const lateral = item.side === "left" || item.side === "right";

element.style.left = `${lateral ? item.x - 10 : item.x}px`;
element.style.top = `${lateral ? item.y - 10 : item.y}px`;
  }

  // Eliminar los indicadores que ya no sean necesarios.
  for (const [id, element] of state.offscreenIndicators.entries()) {
    if (!activeIds.has(id)) {
      element.remove();
      state.offscreenIndicators.delete(id);
    }
  }
}



function selectUniqueButton(id) {
  const allButtons = [
    "locate-btn",
    "help-mark-btn",
    "enemy-mark-btn"
  ];

  allButtons.forEach(buttonId => {
    $(buttonId)?.classList.remove("selected", "placing");
  });

  if (id) $(id)?.classList.add("selected");
}


function removeMarker(id) {
  const m = state.markers.get(id);
  if (m) {
    m.remove();
    state.markers.delete(id);
  }
  state.markerExpiries?.delete(id);
  updateOffscreenIndicators();
  updateOwnHeadingMarker();
}

function formatMatchDuration(ms) {
  const totalSeconds = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return hours > 0
    ? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    : `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}


async function checkGameWinner() {
  const teamStatus = state.teamStatus;

  if (!state.game || state.gameOver || !state.uid) return;

  const teams = ["red", "blue"];

  const rosters = Object.fromEntries(
    teams.map(team => [
      team,
      Object.entries(teamStatus?.[team] || {}).map(([uid, player]) => ({
        uid: player?.uid || uid,
        name: player?.name || "Jugador",
        squad: player?.squad || "alfa",
        alive: player?.alive === true
      }))
    ])
  );

  // Una rendición decide la partida en cualquier modo.
  const surrendered = state.surrender?.team;
  if (!surrendered && teams.some(team => rosters[team].length === 0)) return;

  if (!state.match) return;
  const outcome = surrendered
    ? { winnerTeam: surrendered === "red" ? "blue" : "red", reason: "Rendición del capitán" }
    : state.match.mode.evaluate({ ...state.match, rosters, now: serverNow() });
  if (!outcome) return;
  const { winnerTeam, reason } = outcome;

  const survivors = winnerTeam === "draw"
    ? []
    : rosters[winnerTeam]
        .filter(player => player.alive)
        .map(player => ({
          uid: player.uid,
          name: player.name,
          squad: player.squad
        }));

  const endedAt = serverNow();
  const zoneMs = state.match.mode.zoneMs?.(state.match, endedAt);

  const result = {
    ...(zoneMs && { zoneMs }),
    winnerTeam,
    reason,
    loserTeam: winnerTeam === "draw" ? "draw" : winnerTeam === "red" ? "blue" : "red",
    survivors,
    players: {
      red: rosters.red,
      blue: rosters.blue
    },
    startedAt: state.gameStartedAt || endedAt,
    endedAt,
    durationMs: Math.max(
      0,
      endedAt - (state.gameStartedAt || endedAt)
    )
  };

  try {
    const resultRef = dbRef(`games/${state.game}/result`);

    const transaction = await runTransaction(
      resultRef,
      current => current ? undefined : result,
      { applyLocally: false }
    );

    if (transaction.committed) {
      await set(
        dbRef(`games/${state.game}/info/status`),
        "closed"
      );

      await releaseAllPlayers(state.game);
      console.log("Partida finalizada automáticamente.");
    }
  } catch (e) {
    console.error("Error al finalizar automáticamente:", e);
  }
}

function showGameResult(result) {
  state.gameOver = true;
  state.planGamePlacingSquad = null;

  if (state.map) state.map.getCanvas().style.cursor = "";

  renderCaptainPlanGameControls();

  if (state.watchId !== null) {
    navigator.geolocation.clearWatch(state.watchId);
    state.watchId = null;
  }

  state.currentLocation = null;
  state.placingEnemy = false;
  state.placingHelp = false;
  state.placingOrder = false;

  ["leave-btn", "enemy-mark-btn", "help-mark-btn"].forEach((id) => {
    if ($(id)) $(id).disabled = true;
  });

  if (state.gameResultShown) return;
  state.gameResultShown = true;
  announce("Game over");
  if (state.game) recordHistory(state.game, result);

  let winner;

  if (result.winnerTeam === "draw") {
    winner = "¡EMPATE!";
  } else if (state.team === result.winnerTeam) {
    winner = "¡HAS GANADO!";
  } else if (state.team === "red" || state.team === "blue") {
    winner = "¡HAS PERDIDO!";
  } else {
    winner = `¡GANA EL EQUIPO ${result.winnerTeam === "red" ? "Navy SEALs" : "Army Rangers"}!`;
  }

  $("game-result-title").textContent = winner;
  $("game-result-reason").textContent = result.reason || "";

  const teamNames = {
    red: "Navy SEALs",
    blue: "Army Rangers"
  };

  const playersContainer = $("game-result-survivors");

  if (playersContainer) {
    playersContainer.innerHTML = ["red", "blue"].map(team => {
      const players = result.players?.[team] || [];

const playerRows = players.map(player => {
  const dead = player.alive === false;
  const isOwnPlayer = player.uid === state.uid;
  const color = team === "red" ? "#ef4444" : "#2388d1";

  const marker = dead
  ? `<span class="result-player-marker result-player-dead">💀</span>`
  : `<span class="result-player-marker result-player-dead">🏅</span>`;

  return `
    <div class="result-player-row">
      ${marker}
<span class="result-player-name" style="${dead ? 'color:#ef4444;' : ''}">${esc(player.name || "Jugador")}</span>
    </div>
  `;
}).join("");

      return `
        <section class="result-team">
          <h3>${teamNames[team]}</h3>
          ${playerRows || '<p>Sin jugadores</p>'}
        </section>
      `;
    }).join("");
  }

  $("game-result-duration").textContent =
    formatMatchDuration(result.durationMs);

  const dialog = $("game-result-dialog");

  if (dialog && !dialog.open) dialog.showModal();
}
function lastGpsStorageKey() {
  return `squadmap-last-gps:${state.game}:${state.team}:${state.uid}`;
}

function pendingDeathStorageKey() {
  return `squadmap-pending-death:${state.game}:${state.team}:${state.uid}`;
}

function getLastKnownGps() {
  if (state.currentLocation && Number.isFinite(state.currentLocation.lat) && Number.isFinite(state.currentLocation.lng)) {
    return state.currentLocation;
  }
  try {
    const saved = JSON.parse(localStorage.getItem(lastGpsStorageKey()) || "null");
    if (saved && Number.isFinite(Number(saved.lat)) && Number.isFinite(Number(saved.lng))) {
      return { lat: Number(saved.lat), lng: Number(saved.lng), accuracy: Number(saved.accuracy), timestamp: Number(saved.timestamp) || 0 };
    }
  } catch {}
  return null;
}

function applyLocalDeathState() {
  state.dead = true;
  stopAlerts();
  let pending = null;
  try { pending = JSON.parse(localStorage.getItem(pendingDeathStorageKey()) || "null"); } catch {}
  removeMarker(`player-${state.uid}`);
  if (pending && Number.isFinite(pending.lat) && Number.isFinite(pending.lng)) {
    addOrUpdateMarker(`grave-${state.uid}`, {
      lat: pending.lat,
      lng: pending.lng,
      team: state.team,
      squad: squadFor(state.uid),
      color: SQUAD_DARK_COLORS[squadFor(state.uid)] || SQUAD_DARK_COLORS.alfa,
      kind: "grave",
      name: state.name,
    });
  }
  stopDeviceOrientation();
  state.placingEnemy = false;
  state.placingHelp = false;
  state.placingOrder = false;
  state.planGamePlacingSquad = null;
  if (state.map) state.map.getCanvas().style.cursor = "";
  updateCaptainOrderControls();
  renderCaptainPlanGameControls();
  // Con reaparición el GPS sigue activo para detectar el campamento.
  if (!canRespawn() && state.watchId !== null && navigator.geolocation) {
    navigator.geolocation.clearWatch(state.watchId);
    state.watchId = null;
  }
  updateGameHeading();
  $("gps-status").textContent = "Estás muerto";
  refreshDeathButton();
  $("enemy-mark-btn").disabled = true;
  $("help-mark-btn").disabled = true;
}

async function syncPendingDeathPayload(game, team, uid, pending) {
  const playerUpdate = {
    dead: true,
    deadAt: pending.deadAt,
    survivalMs: pending.survivalMs,
    online: false,
    lastSeen: serverTimestamp(),
  };
  if (Number.isFinite(pending.lat) && Number.isFinite(pending.lng)) {
    playerUpdate.lat = pending.lat;
    playerUpdate.lng = pending.lng;
    playerUpdate.deathLat = pending.lat;
    playerUpdate.deathLng = pending.lng;
  }
  await update(dbRef(`games/${game}/teamPlayers/${team}/${uid}`), playerUpdate);
  await update(dbRef(`games/${game}/teamStatus/${team}/${uid}`), {
    alive: false,
    deadAt: pending.deadAt,
    survivalMs: pending.survivalMs,
  });
}

async function flushPendingDeath() {
  if (!state.game || !state.team || !state.uid || !state.started) return false;
  let pending;
  try { pending = JSON.parse(localStorage.getItem(pendingDeathStorageKey()) || "null"); } catch { return false; }
  if (!pending) return false;
  try {
    await syncPendingDeathPayload(state.game, state.team, state.uid, pending);
    localStorage.removeItem(pendingDeathStorageKey());
    toast("Eliminación sincronizada con la partida.");
    return true;
  } catch (error) {
    console.warn("Muerte pendiente de sincronización:", error);
    return false;
  }
}

async function flushAllPendingDeaths() {
  if (!navigator.onLine || !state.uid) return;
  const prefix = "squadmap-pending-death:";
  const keys = [];
  try {
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (key && key.startsWith(prefix)) keys.push(key);
    }
  } catch { return; }
  for (const key of keys) {
    try {
      const pending = JSON.parse(localStorage.getItem(key) || "null");
      if (!pending || pending.uid !== state.uid || !pending.game || !pending.team) continue;
      await syncPendingDeathPayload(pending.game, pending.team, pending.uid, pending);
      localStorage.removeItem(key);
    } catch (error) {
      console.warn("No se pudo sincronizar una eliminación pendiente:", error);
    }
  }
}

window.addEventListener("online", () => {
  flushAllPendingDeaths();
});

async function confirmDeath() {
  if (!state.game || !state.started || !state.uid || state.dead) return;
  const confirmed = await askDeathConfirmation();
  if (!confirmed) return;

  const now = Date.now();
  const lastGps = getLastKnownGps();
  const pending = {
    game: state.game,
    team: state.team,
    uid: state.uid,
    deadAt: now,
    survivalMs: Math.max(0, now - (state.gameStartedAt || now)),
  };
  if (lastGps && Number.isFinite(lastGps.lat) && Number.isFinite(lastGps.lng)) {
    pending.lat = lastGps.lat;
    pending.lng = lastGps.lng;
  }
  try {
    localStorage.setItem(pendingDeathStorageKey(), JSON.stringify(pending));
  } catch (error) {
    console.warn("No se pudo guardar la eliminación localmente:", error);
  }

  applyLocalDeathState();
  state.currentLocation = null;
  if (navigator.onLine) {
    const synced = await flushPendingDeath();
    toast(synced ? "Has quedado eliminado." : "Eliminación registrada localmente; pendiente de sincronización.");
  } else {
    toast("Eliminación registrada sin conexión; se sincronizará al recuperar internet.");
  }
}

async function leaveGame(silent = false) {
  stopDeviceOrientation();
  const game = state.game;
  const team = state.team;
  const uid = state.uid;
  const wasStarted = state.started;

  if (state.watchId !== null) {
    navigator.geolocation.clearWatch(state.watchId);
    state.watchId = null;
  }

  stopMatch();
  unsub(state.lobbyUnsubs);
unsub(state.gameUnsubs);

if (state.planUnsub) {
  state.planUnsub();
  state.planUnsub = null;
}

destroyPlanningMap();
state.planGameEditing = false;
state.planGamePlacingSquad = null;
state.planGameToolsVisible = false;
state.planGamePendingPointSquad = null;
clearTimeout(state.planLongPressTimer);
state.planLongPressTimer = null;
state.captainPlans = {};
  if (state.startCountdownInterval) clearInterval(state.startCountdownInterval);
  if (state.startCountdownTimer) clearTimeout(state.startCountdownTimer);
  state.startCountdownInterval = null;
  state.startCountdownTimer = null;
  state.startCountdownEndsAt = 0;
  state.activating = false;
  state.startConfirmations = {};
  state.captains = {};

  if (squadUnsub) {
    squadUnsub();
    squadUnsub = null;
  }

  // Desconectar al jugador del mapa.
  if (game && wasStarted && uid) {
    const playerRef = dbRef(
      `games/${game}/teamPlayers/${team}/${uid}`
    );

    try {
      await onDisconnect(playerRef).cancel();
      await update(playerRef, {
        online: false,
        lastSeen: serverTimestamp()
      });
    } catch (e) {
      console.warn("No se pudo actualizar la presencia:", e);
    }
  }

  // Liberar la reserva para poder entrar en otra partida.
  if (game && uid) {
    try {
      const reservationRef = dbRef(`playerCurrentGame/${uid}`);
      const reservationSnap = await get(reservationRef);

      if (reservationSnap.val() === game) {
        await set(reservationRef, null);
      }
    } catch (e) {
      console.error("No se pudo liberar la reserva:", e);
      toast("No se pudo liberar tu reserva. Contacta con el administrador.");
    }
  }

  state.game = "";
  state.team = "";
  state.adminInLobby = false;
  state.adminJoinedTeam = "";
  state.started = false;
  state.dead = false;
  state.currentLocation = null;
  state.mapClick = null;
  state.placingEnemy = false;
  state.placingHelp = false;
  state.placingOrder = false;
  state.gameClosing = false;

  for (const id of [...state.markers.keys()]) {
    removeMarker(id);
  }

  if (!silent) {
    showOnly("setup-panel");
    toast("Has salido de la partida.");
  }
}

async function adminLogin() {
  try {
    const a = await signInAdmin(
      $("admin-email").value.trim(),
      $("admin-password").value,
    );
    if (a.uid !== ADMIN_UID) {
      await signOutCurrentUser();
      throw Error("No autorizado.");
    }
    clearPlayerSession();
    state.uid = a.uid;
    state.email = a.email;
    const adminProfile = await get(dbRef(`profiles/${a.uid}`));
    state.name = adminProfile.val()?.nickname || adminProfile.val()?.name || a.user?.displayName || a.email?.split("@")[0] || "Administrador";
    $("admin-identity").textContent = a.email;
    showOnly("admin-panel");
    loadAdmin();
  } catch (e) {
    $("admin-login-error").textContent = e.message;
  }
}

async function loadAdminGames(preferredGame = undefined) {
  const select = $("admin-game-code");
  const status = $("admin-game-list-status");

  if (!select) return;
  suggestGameCode().catch((e) => console.warn("Nombre de partida:", e));

  const previous = preferredGame === undefined
    ? select.value
    : preferredGame;

  select.disabled = true;
  status.textContent = "Cargando partidas...";

  try {
    // Lectura puntual: no mantiene una suscripción permanente.
    const games = await fetchControlGames();

    const available = Object.entries(games)
      .filter(([, item]) =>
        item?.info && item.info.status !== "closed"
      )
      .sort((a, b) =>
        Number(b[1].info.createdAt || 0) -
        Number(a[1].info.createdAt || 0)
      );

    select.innerHTML = `
      <option value="" disabled hidden selected>Selecciona una partida...</option>
      ${available.map(([id, item]) => {
        const gameCode = item.info.code || id;
        const gameStatus = item.info.status === "active"
          ? "En curso"
          : item.info.status === "waiting"
            ? "En espera"
            : item.info.status || "Sin estado";

        return `
          <option value="${esc(id)}">
            ${esc(gameCode)} · ${esc(gameStatus)}
          </option>
        `;
      }).join("")}
    `;

    if (available.some(([id]) => id === previous)) {
      select.value = previous;
    }
    if (state.uid !== ADMIN_UID && available.length) {
      select.value = available[0][0];
    }

    select.disabled = available.length === 0;

    status.textContent = available.length
      ? `${available.length} partidas disponibles.`
      : "No hay partidas sin finalizar.";

    if (select.value !== state.adminGame) watchAdminGame();
    updateOrganizerSections();

  } catch (error) {
    console.error("Error cargando partidas:", error);
    select.innerHTML = `
      <option value="">Error al cargar las partidas</option>
    `;
    status.textContent = error.message;
    if (state.uid !== ADMIN_UID) toast(`No se pudo cargar tu partida: ${error.message}`);
  } finally {
    select.disabled = !select.options.length ||
      select.options.length === 1 && !select.value;
  }
}
// Perfiles anteriores al sistema de créditos: reciben el saldo inicial.
async function assignMissingCredits() {
  try {
    const profiles = (await get(dbRef("profiles"))).val() || {};
    await Promise.all(
      Object.entries(profiles)
        .filter(([, p]) => typeof p.credits !== "number")
        .map(([uid]) => set(dbRef(`profiles/${uid}/credits`), INITIAL_CREDITS)),
    );
  } catch (e) {
    toast(`No se pudieron asignar los créditos: ${e.message}`);
  }
}
function setupControlPanel() {
  const isAdmin = state.uid === ADMIN_UID;
  $("admin-title").textContent = isAdmin ? "Panel de administración" : "Crear partida";
  $("create-game-title").classList.toggle("hidden", !isAdmin);
  $("admin-requests-section").classList.toggle("hidden", !isAdmin);
  $("admin-logout-btn").textContent = isAdmin ? "Salir" : "Volver";
  // No arrastrar la selección de una sesión anterior.
  $("admin-game-code").innerHTML = "";
  $("create-game-status").textContent = "";
  // El organizador solo tiene una partida: no hay nada que elegir ni actualizar.
  for (const id of ["admin-game-picker", "admin-refresh-games-btn", "admin-game-list-status"]) {
    $(id).classList.toggle("hidden", !isAdmin);
  }
  renderModeSetup();
  // Para él, cada sección aparece al saber si ya tiene una partida abierta.
  for (const id of ["admin-create-section", "admin-control-section"]) {
    $(id).classList.toggle("hidden", !isAdmin);
  }
  watchAdminGame();
}
function openOrganizerPanel() {
  if (!state.canCreateGame) return;
  $("admin-identity").textContent = state.name;
  showOnly("admin-panel");
  setupControlPanel();
  loadAdminGames();
}
// El administrador lee todas las partidas; un organizador, solo la suya.
async function fetchControlGames() {
  if (state.uid === ADMIN_UID) return (await get(dbRef("games"))).val() || {};
  const id = (await get(dbRef(`organizerActiveGame/${state.uid}`))).val();
  if (!id) return {};
  return { [id]: { info: (await get(dbRef(`games/${id}/info`))).val() } };
}
function updateOrganizerSections() {
  if (state.uid === ADMIN_UID) return;
  $("admin-create-section").classList.toggle("hidden", !!state.adminGame);
  $("admin-control-section").classList.toggle("hidden", !state.adminGame);
}
function loadAdmin() {
  setupControlPanel();
  assignMissingCredits();
  unsub(state.adminUnsubs);
  state.adminUnsubs.push(
    onValue(
      dbRef("registrationRequests"),
      (s) => renderRequests(s.val() || {}),
      (e) => ($("requests-list").textContent = e.message),
    ),
  );
  loadAdminGames();
}
function renderRequests(items) {
  const entries = Object.entries(items).filter(
    ([, v]) => v?.status === "pending",
  );
  $("requests-list").innerHTML = entries.length
    ? entries
        .map(
          ([uid, r]) =>
            `<div class="admin-list-item"><strong>${esc(r.email || "Solicitud antigua")}</strong><small>UID ${esc(uid.slice(0, 12))}…</small><label>Nombre de guerra<input data-nick="${esc(uid)}" maxlength="24" placeholder="Ej. Ruben Afonso"/></label><button class="primary" data-approve="${esc(uid)}">Aprobar</button><button class="quiet" data-reject="${esc(uid)}">Rechazar</button></div>`,
        )
        .join("")
    : "No hay solicitudes pendientes.";
  $("requests-list")
    .querySelectorAll("[data-approve]")
    .forEach((b) =>
      b.addEventListener("click", () =>
        approvePlayer(b.dataset.approve, items[b.dataset.approve]),
      ),
    );
  $("requests-list")
    .querySelectorAll("[data-reject]")
    .forEach((b) =>
      b.addEventListener("click", async () => {
        try {
          await remove(dbRef(`registrationRequests/${b.dataset.reject}`));
          toast("Solicitud rechazada.");
        } catch (e) {
          toast(e.message);
        }
      }),
    );
}
async function approvePlayer(uid, r) {
  const nickname = $("requests-list")
    .querySelector(`[data-nick="${uid}"]`)
    .value.trim();
  if (nickname.length < 2 || nickname.length > 24 || !validEmail(r.email)) {
    toast("Comprueba nombre de guerra y correo.");
    return;
  }
  try {
    const old = await get(dbRef(`profiles/${uid}`));
    if (old.exists()) throw Error("El perfil ya existe.");
    await set(dbRef(`profiles/${uid}`), {
      email: r.email.toLowerCase(),
      nickname,
      active: true,
      credits: INITIAL_CREDITS,
      createGame: false,
      createdAt: serverTimestamp(),
      approvedBy: state.uid,
    });
    await remove(dbRef(`registrationRequests/${uid}`));
    toast(`${nickname} aprobado.`);
  } catch (e) {
    toast(e.message);
  }
}
function renderProfiles(items) {
  $("players-list").innerHTML =
    Object.entries(items)
      .map(
        ([uid, p]) =>
          `<div class="admin-list-item"><strong>${esc(p.nickname)}</strong> <small>${esc(p.email || "Sin correo")} · ${p.active ? "Activo" : "Desactivado"}</small><button class="quiet" data-toggle="${esc(uid)}">${p.active ? "Desactivar" : "Reactivar"}</button></div>`,
      )
      .join("") || "No hay jugadores.";
  $("players-list")
    .querySelectorAll("[data-toggle]")
    .forEach((b) =>
      b.addEventListener("click", async () => {
        const uid = b.dataset.toggle;
        try {
          await update(dbRef(`profiles/${uid}`), {
            active: !items[uid].active,
          });
          toast("Estado actualizado.");
        } catch (e) {
          toast(e.message);
        }
      }),
    );
}
// Propone GAMEn con el número siguiente al más alto que ya existe. Se consulta
// de 20 en 20 porque un organizador no puede listar todas las partidas.
async function suggestGameCode() {
  const input = $("new-game-code");
  if (input.value && input.value !== input.dataset.suggested) return; // lo escribió a mano
  let highest = 0;
  for (let first = 1; ; first += 20) {
    const found = await Promise.all(Array.from({ length: 20 }, async (_, i) =>
      (await get(dbRef(`games/GAME${first + i}/info`))).exists() ? first + i : 0));
    const top = Math.max(...found);
    if (!top) break;
    highest = top;
  }
  input.value = input.dataset.suggested = `GAME${highest + 1}`;
}
async function createGame() {
  const g = code($("new-game-code").value);
  if (!g) {
    $("create-game-status").textContent = "Código obligatorio.";
    return;
  }
  try {
    const old = await get(dbRef(`games/${g}/info`));
    if (old.exists()) throw Error("El código ya existe.");
    const modeConfig = modeSetup.getConfig();
    if (modeConfig === false) return;
    const changes = {
      [`games/${g}/info/code`]: g,
      [`games/${g}/info/status`]: "waiting",
      [`games/${g}/info/createdAt`]: serverTimestamp(),
      [`games/${g}/info/createdBy`]: state.uid,
      [`games/${g}/info/arena`]: $("new-game-arena").value,
      [`games/${g}/info/mode`]: $("new-game-mode").value,
    };
    if (modeConfig) changes[`games/${g}/info/modeConfig`] = modeConfig;
    const secrets = getMode($("new-game-mode").value).createSecrets?.(modeConfig);
    if (secrets) changes[`games/${g}/secrets`] = secrets;
    // Las reglas impiden tener dos partidas abiertas a la vez.
    if (state.uid !== ADMIN_UID) changes[`organizerActiveGame/${state.uid}`] = g;
    await update(dbRef(), changes);
    $("create-game-status").textContent = `Sala ${g} creada.`;
await loadAdminGames(g);
await watchAdminGame();
  } catch (e) {
    $("create-game-status").textContent = e.message;
  }
}
async function watchAdminGame() {
  const g = code($("admin-game-code").value);
  unsub(state.adminGameUnsubs);
  state.adminGame = g;
  state.adminInLobby = false;
  state.adminJoinedTeam = "";
  state.adminLobby = {};
  state.adminCaptains = {};
  state.adminGameStatus = "";
  state.adminMode = "";
  state.adminInfo = null;
  state.adminVip = null;
  $("admin-captains").innerHTML = "";
  $("admin-game-status").textContent = "";
  $("admin-game-settings").textContent = "";
  $("admin-game-codes").classList.add("hidden");
  $("close-game-btn").classList.add("hidden");
  renderAdminGame();
  if (!g) return;
  try {
    const info = await get(dbRef(`games/${g}/info`));
    if (state.adminGame !== g) return;
    if (info.exists()) {
      $("admin-game-settings").textContent = settingsLabel(info.val());
      state.adminMode = info.val().mode;
      state.adminInfo = info.val();
      if (getMode(state.adminMode).createSecrets) showGameCodes(g);
      state.adminGameUnsubs.push(onValue(dbRef(`games/${g}/vip`), (s) => {
        state.adminVip = s.val();
        renderAdminGame();
      }));
    }
    if (!info.exists()) throw Error("Partida inexistente.");
    state.adminGameUnsubs.push(
      onValue(dbRef(`games/${g}/lobby`), (s) => {
        state.adminLobby = s.val() || {};
        renderAdminGame();
      }),
    );
    state.adminGameUnsubs.push(
      onValue(dbRef(`games/${g}/captains`), (s) => {
        state.adminCaptains = s.val() || {};
        renderAdminGame();
      }),
    );
    state.adminGameUnsubs.push(
      onValue(dbRef(`games/${g}/info`), (s) => {

  const status = s.val()?.status;
  state.adminGameStatus = status || "";
  // Si termina (también sola), el organizador ya puede crear otra.
  if (status === "closed" && state.uid !== ADMIN_UID) loadAdminGames("");

$("close-game-btn").classList.toggle(
"hidden",
status !== "active" && status !== "waiting"
);
renderAdminGame();

}),
    );
  } catch (e) {
    $("admin-game-status").textContent = e.message;
  }
}
function renderAdminGame() {
  // Los equipos solo se muestran mientras todavía se pueden editar.
  const editable = !!state.adminGame && !state.adminInLobby &&
    state.adminGameStatus === "waiting";
  if (editable) {
    renderTeams("admin-lobby", state.adminLobby, state.adminCaptains, true);
  } else {
    $("admin-lobby").innerHTML = "";
  }
  updateAdminAccess();
}
async function leaveAdminTeam() {
  const g = state.adminGame, uid = state.uid, team = state.adminLobby?.[uid]?.team;
  if (!g || !team) return;
  const drop = (path) => remove(dbRef(`games/${g}/${path}`)).catch((e) => console.warn(`Salida (${path}):`, e.message));
  try {
    if (state.adminInfo?.status === "active" || state.adminGameStatus !== "waiting") throw Error("La partida ya no está en espera.");
    if (state.adminCaptains?.[team] === uid) {
      await drop(`startConfirmations/${team}`);
      await drop(`captains/${team}`);
    }
    await drop(`teamStatus/${team}/${uid}`);
    await remove(dbRef(`games/${g}/lobby/${uid}`));
    await releaseGame(uid, g);
    state.adminJoinedTeam = "";
    toast("Ya no participas como jugador.");
  } catch (e) { toast(e.message); }
}
function updateAdminAccess() {
  const g = state.adminGame;
  $("admin-control-title").replaceChildren("Gestión equipo ", Object.assign(document.createElement("strong"), { textContent: g || "" }));
  const waiting = !!g && state.adminGameStatus === "waiting" && !state.adminInLobby;
  $("admin-game-help").classList.toggle("hidden", !waiting);
  $("admin-leave-team-btn").classList.toggle("hidden", !waiting || !state.adminLobby?.[state.uid]);
  const joined = !!state.adminLobby?.[state.uid];
  const bothCaptains = !!state.adminCaptains?.red && !!state.adminCaptains?.blue;
  const needsVip = !!getMode(state.adminMode).role && !state.adminVip;
  const status = $("admin-game-status");
  const choose = $("admin-join-team");
  const locked = lockedTeam(state.adminInfo, state.uid);
  for (const team of ["red", "blue"]) {
    $(`admin-join-${team}-btn`).classList.toggle("hidden", !!locked && locked !== team);
  }
  const access = $("admin-enter-lobby-btn");
  if (choose) choose.classList.toggle("hidden",
    joined || state.adminInLobby || state.adminGameStatus !== "waiting");
  if (access) {
    access.classList.toggle("hidden", !g || !bothCaptains || needsVip || state.adminInLobby);
    access.disabled = joined && !state.adminLobby[state.uid]?.team;
    access.textContent = joined ? "Entrar en el juego" : "Acceder a sala de espera";
  }
  if (status && g && state.adminGameStatus === "active") {
    status.textContent = "En curso";
  } else if (status && g && state.adminGameStatus === "waiting" && !state.adminInLobby) {
    status.textContent = `${!bothCaptains ? "Faltan capitanes" : needsVip ? "Falta seleccionar el VIP" : "Todo asignado"}` +
      (joined ? " · Has elegido equipo para participar." : " · Puedes participar o permanecer como administrador.");
  }
}
async function chooseAdminTeam(team) {
  const g = state.adminGame;
  if (!g || state.adminInLobby) return;
  try {
    const info = await get(dbRef(`games/${g}/info`));
    if (info.val()?.status !== "waiting") throw Error("La partida ya no está en espera.");
    requireAllowedTeam(info.val(), state.uid, team);
    if (state.uid !== ADMIN_UID) await requireCredits();
    await reserveGame(state.uid, g);
    await set(dbRef(`games/${g}/lobby/${state.uid}`), {
      name: state.name || "Administrador", team, joinedAt: serverTimestamp(),
    });
    state.adminJoinedTeam = team;
    toast(`Te has inscrito en ${team === "red" ? "Navy SEALs" : "Army Rangers"}.`);
  } catch (e) { toast(e.message); }
}
async function enterAdminLobby() {
  const g = state.adminGame;
  if (!g || state.adminInLobby) return;
  if (!state.adminCaptains?.red || !state.adminCaptains?.blue) {
    toast("Asigna primero un capitán a cada equipo.");
    return;
  }
  if (getMode(state.adminMode).role && !state.adminVip) {
    toast("Selecciona primero el VIP.");
    return;
  }
  const own = state.adminLobby?.[state.uid];
  if (own && state.uid !== ADMIN_UID) {
    try {
      await requireCredits();
      await reserveGame(state.uid, g);
    } catch (e) {
      return toast(e.message);
    }
  }
  state.game = g;
  state.team = own?.team || "";
  state.adminInLobby = true;
  unsub(state.adminGameUnsubs);
  state.adminGameUnsubs = [];
  await applyGameSettings(state.game);
  enterLobby();
}
async function switchTeam(uid, oldTeam) {
  if (state.adminInLobby) return toast("Ya has entrado en la sala como jugador; no puedes administrar esta partida.");
  const g = state.adminGame,
    next = oldTeam === "red" ? "blue" : "red";
  try {
    const info = await get(dbRef(`games/${g}/info`));
    if (info.val()?.status !== "waiting")
      throw Error("Solo se cambia equipo en espera.");
    requireAllowedTeam(info.val(), uid, next);
    if (state.adminCaptains[oldTeam] === uid)
      await remove(dbRef(`games/${g}/captains/${oldTeam}`));
    await update(dbRef(`games/${g}/lobby/${uid}`), { team: next });
    for (const squad of ["red", "blue"])
      await remove(dbRef(`games/${g}/squads/${squad}/${uid}`));
    toast("Equipo cambiado.");
  } catch (e) {
    toast(e.message);
  }
}
async function assignCaptain(uid, team) {
  if (state.adminInLobby) return toast("Ya has entrado en la sala como jugador; no puedes administrar esta partida.");
  try {
    const g = state.adminGame,
      info = await get(dbRef(`games/${g}/info`));
    if (info.val()?.status !== "waiting")
      throw Error("Solo se asignan capitanes en espera.");
    await set(dbRef(`games/${g}/captains/${team}`), uid);
    toast("Capitán asignado.");
  } catch (e) {
    toast(e.message);
  }
}
/* ============================================================
   FINALIZAR PARTIDA Y LIBERAR JUGADORES
============================================================ */


async function closeAdminGame() {
  const game = state.adminGame;

  if (!game) {
    toast("Selecciona una partida.");
    return;
  }

  const confirmed = confirm(
    `¿Finalizar definitivamente la partida ${game}?\n\n` +
    "Todos los jugadores saldrán del mapa y podrán entrar en otra partida."
  );

  if (!confirmed) return;

  const button = $("close-game-btn");
  button.disabled = true;

  try {
    const infoSnap = await get(
      dbRef(`games/${game}/info`)
    );

    if (!infoSnap.exists()) {
      throw new Error("La partida no existe.");
    }

    if (infoSnap.val().status === "closed") {
      throw new Error("La partida ya está finalizada.");
    }

    await set(dbRef(`games/${game}/info/status`), "closed");
    const pending = await releaseAllPlayers(game);
    toast(pending ? `Partida finalizada, pero ${pending} jugador(es) siguen asignados.`
      : "Partida finalizada. Todos los jugadores liberados.");

    await loadAdminGames("");
await watchAdminGame();

  } catch (e) {
    console.error("Error finalizando partida:", e);
    toast(e.message);

  } finally {
    button.disabled = false;
  }
}





async function startAdminGame() {
  toast("El inicio corresponde exclusivamente a las confirmaciones de ambos capitanes.");
}

makeMap();
$("register-btn").addEventListener("click", registerPlayer);
$("show-register-btn").addEventListener("click", () =>
  showOnly("register-panel"),
);
$("back-from-register-btn").addEventListener("click", () =>
  showOnly("setup-panel"),
);
$("player-login-btn").addEventListener("click", playerLogin);
$("player-password").addEventListener("keydown", (e) => {
  if (e.key === "Enter") playerLogin();
});
$("player-logout-btn").addEventListener("click", logout);
async function sendPasswordReset() {
  const email = $("forgot-email").value.trim().toLowerCase();
  const status = $("forgot-status");
  const button = $("forgot-confirm-btn");

  status.textContent = "";

  if (!validEmail(email)) {
    status.textContent = "Introduce un correo electrónico válido.";
    return;
  }

  button.disabled = true;
  status.textContent = "Enviando correo de recuperación...";

  try {
    await resetPassword(email);

    status.textContent =
      "Solicitud procesada. Si la cuenta existe, recibirás un correo con las instrucciones para recuperar tu contraseña. Revisa también Spam.";

  } catch (e) {
    console.error("Error recuperando contraseña:", e);

    const messages = {
      "auth/invalid-email": "El correo electrónico no es válido.",
      "auth/user-not-found": "No se ha encontrado esa cuenta.",
      "auth/too-many-requests": "Demasiados intentos. Espera unos minutos.",
      "auth/network-request-failed": "Error de conexión. Comprueba Internet.",
      "auth/unauthorized-domain": "El dominio de la aplicación no está autorizado en Firebase."
    };

    status.textContent =
      messages[e.code] ||
      `No se pudo enviar el correo: ${e.message}`;
  } finally {
    button.disabled = false;
  }
}
$("forgot-password-btn").addEventListener("click", () => {
  $("forgot-email").value = $("player-email").value.trim();
  $("forgot-status").textContent = "";
  showOnly("forgot-panel");
});
$("forgot-confirm-btn").addEventListener("click", sendPasswordReset);
$("forgot-email").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !$("forgot-confirm-btn").disabled) sendPasswordReset();
});
$("back-from-forgot-btn").addEventListener("click", () =>
  showOnly("setup-panel"),
);
$("change-password-btn").addEventListener("click", () =>
  showOnly("password-panel"),
);
$("save-password-btn").addEventListener("click", savePassword);
$("back-from-password-btn").addEventListener("click", () =>
  showOnly("setup-panel"),
);
$("join-btn").addEventListener("click", joinGame);

/* Menú de jugador */
let soloPlan = null;

let statsView = null;
function openStats() {
  showOnly("stats-panel");
  statsView ??= createStatsView({
    arenas: ARENAS,
    modes: MODES.map((mode) => mode.name),
    box: $("stats-content"),
    status: $("stats-status"),
  });
  $("stats-content").classList.remove("hidden");
  statsView.open(state.uid);
}

function openSoloPlan() {
  showOnly("soloplan-panel");
  soloPlan ??= createSoloPlan({
    maplibregl, FIELD, toast, useArena,
    arenas: ARENAS,
    modes: MODES.map((mode) => mode.name),
    squads: PLAN_SQUADS,
    squadName,
    actions: TACTICAL_ACTIONS,
    getPoints: getCaptainPlanPoints,
    addPlanLayers: addCaptainPlanLayers,
    buildFeatures: buildCaptainPlanFeatures,
    orderLayers: applyFieldLayerOrder,
    actionSvg: tacticalActionSvg,
  });
  soloPlan.open(state.uid);
}

$("menu-join-btn").addEventListener("click", () => showOnly("join-panel"));
$("menu-stats-btn").addEventListener("click", openStats);
$("menu-plan-btn").addEventListener("click", openSoloPlan);
$("download-plan-btn").addEventListener("click", () => soloPlan?.download());
for (const id of ["back-from-join-btn", "back-from-stats-btn", "back-from-soloplan-btn"]) {
  $(id).addEventListener("click", () => showOnly("setup-panel"));
}
$("choose-red-btn").addEventListener("click", () => chooseTeam("red"));
$("choose-blue-btn").addEventListener("click", () => chooseTeam("blue"));
$("back-from-team-btn").addEventListener("click", () => {
  state.game = "";
  showOnly("setup-panel");
});
async function quitLobby() {
  const { game, team, uid } = state;
  const button = $("leave-lobby-btn");
  button.disabled = true;
  try {
    const status = (await get(dbRef(`games/${game}/info/status`))).val();
    if (status === "waiting" && team && state.lobby?.[uid]) {
      const wasCaptain = state.captains?.[team] === uid;
      // Dejar de escuchar antes, para no recibir el aviso de "ya no perteneces".
      unsub(state.lobbyUnsubs);
      if (squadUnsub) {
        squadUnsub();
        squadUnsub = null;
      }
      const drop = (path) => remove(dbRef(`games/${game}/${path}`))
        .catch((e) => console.warn(`Salida (${path}):`, e.message));
      if (wasCaptain) {
        await drop(`startConfirmations/${team}`);
        await drop(`captains/${team}`);
      }
      await drop(`teamStatus/${team}/${uid}`);
      await remove(dbRef(`games/${game}/lobby/${uid}`));
    }
    await leaveGame();
  } catch (e) {
    toast(`No se pudo salir de la partida: ${e.message}`);
    enterLobby();
  } finally {
    button.disabled = false;
  }
}
$("leave-lobby-btn").addEventListener("click", quitLobby);
$("open-squads-screen-btn").addEventListener("click", () => showLobbyScreen("squads"));
$("open-plan-screen-btn").addEventListener("click", () => showLobbyScreen("plan"));
$("back-from-squads-screen-btn").addEventListener("click", () => showLobbyScreen("home"));
$("back-from-plan-screen-btn").addEventListener("click", () => {
  // Volver a la pantalla principal no modifica ni elimina el plan táctico.
  showLobbyScreen("home");
});
const SURRENDER_HOLD_MS = 3000;
let surrenderTimer = null;
let pressedAt = 0;
let skipDeathClick = false;
function cancelSurrenderHold() {
  if (!surrenderTimer) return;
  clearInterval(surrenderTimer);
  surrenderTimer = null;
  // Una pulsación larga soltada antes de tiempo no cuenta como «Muerto».
  skipDeathClick = Date.now() - pressedAt > 700;
  refreshDeathButton();
}
async function surrenderTeam() {
  const { game, team, uid } = state;
  if (!confirm("¿Rendir a TODO tu equipo? Perderéis la partida.")) return;
  if (!navigator.onLine) return toast("Sin conexión. Busca cobertura y repite.");
  try {
    await set(dbRef(`games/${game}/surrender`), { team, uid, at: serverTimestamp() });
  } catch (e) {
    toast(`No se pudo registrar la rendición: ${e.message}`);
  }
}
$("leave-btn").addEventListener("pointerdown", () => {
  skipDeathClick = false;
  if (!isOwnCaptain() || state.gameOver || surrenderTimer) return;
  pressedAt = Date.now();
  surrenderTimer = setInterval(() => {
    const left = Math.ceil((pressedAt + SURRENDER_HOLD_MS - Date.now()) / 1000);
    if (left > 0) {
      if (Date.now() - pressedAt > 700) $("leave-btn").textContent = `Rendición… ${left}`;
      return;
    }
    clearInterval(surrenderTimer);
    surrenderTimer = null;
    skipDeathClick = true;
    refreshDeathButton();
    surrenderTeam();
  }, 100);
});
for (const type of ["pointerup", "pointerleave", "pointercancel"]) {
  $("leave-btn").addEventListener(type, cancelSurrenderHold);
}
$("leave-btn").addEventListener("click", () => {
  if (skipDeathClick) skipDeathClick = false;
  else confirmDeath(); // no hace nada si ya estás muerto
});
$("game-result-close").addEventListener("click", () => $("game-result-dialog").close());
$("show-admin-btn").addEventListener("click", () =>
  showOnly("admin-login-panel"),
);
$("back-to-player-btn").addEventListener("click", () =>
  showOnly("setup-panel"),
);
$("admin-login-btn").addEventListener("click", adminLogin);
$("admin-password").addEventListener("keydown", (e) => {
  if (e.key === "Enter") adminLogin();
});
$("admin-logout-btn").addEventListener("click", () => {
  if (state.uid === ADMIN_UID) return logout();
  unsub(state.adminGameUnsubs);
  showOnly("setup-panel");
});
$("menu-create-btn").addEventListener("click", openOrganizerPanel);
$("create-game-btn").addEventListener("click", createGame);
$("admin-game-code").addEventListener("change", () => {
  if (!$("admin-game-code").value) return;

  watchAdminGame();
});
$("admin-refresh-games-btn").addEventListener(
  "click",
  () => loadAdminGames()
);
$("admin-leave-team-btn").addEventListener("click", leaveAdminTeam);
$("admin-join-red-btn").addEventListener("click", () => chooseAdminTeam("red"));
$("admin-join-blue-btn").addEventListener("click", () => chooseAdminTeam("blue"));
$("admin-enter-lobby-btn").addEventListener("click", enterAdminLobby);
$("captain-confirm-start-btn").addEventListener("click", confirmCaptainStart);
// Los controles Alfa/Beta/Charlie de la partida ahora gestionan el progreso de captainPlans.
$("enemy-mark-btn").addEventListener("click", armEnemyMark);
$("help-mark-btn").addEventListener("click", markHelp);
$("locate-btn").addEventListener("click", () => {
  state.mapFollowing = false;
  if (state.mapFollowResumeTimer) clearTimeout(state.mapFollowResumeTimer);
  state.mapFollowResumeTimer = null;
  state.placingEnemy = false;
  state.placingHelp = false;
  state.placingOrder = false;
  startDeviceOrientation();
  selectUniqueButton("locate-btn");

  if (state.currentLocation) {
    state.map.flyTo({
      center: [state.currentLocation.lng, state.currentLocation.lat],
      zoom: 18,
    });
  } else {
    toast("Esperando GPS.");
  }
});
if ("serviceWorker" in navigator)
  window.addEventListener("load", () =>
    navigator.serviceWorker.register("./service-worker.js").catch(() => {}),
  );

$("close-game-btn").addEventListener(
  "click",
  closeAdminGame
);
/* ============================================================
   RECUPERAR PARTIDA ACTUAL
============================================================ */

async function restoreCurrentGame() {

  if (!state.uid || state.uid === ADMIN_UID) {
    return;
  }

  const game = await getCurrentGame(state.uid);

  if (!game) {
    showOnly("setup-panel");
    return;
  }

  const infoSnap = await get(
    dbRef(`games/${game}/info`)
  );

  if (!infoSnap.exists()) {
    showOnly("setup-panel");
    return;
  }

  const status = infoSnap.val().status;

  if (status === "closed") {
    showOnly("setup-panel");
    return;
  }

  const playerSnap = await get(
    dbRef(`games/${game}/lobby/${state.uid}`)
  );

  if (!playerSnap.exists()) {
    showOnly("setup-panel");
    return;
  }

  state.game = game;
  state.team = playerSnap.val().team;

  if (status === "waiting") {

    await applyGameSettings(state.game);
    enterLobby();

  } else if (status === "active") {

    state.started = true;
    if (state.planUnsub) {
  state.planUnsub();
  state.planUnsub = null;
}

destroyPlanningMap();
updateGameCaptainPlanRoute();

    await applyGameSettings(state.game);
    await startGame();

  } else {

    showOnly("setup-panel");

  }
}
// La portada tapa todo hasta que está lista la pantalla definitiva (mínimo 2 s).
restoreSession().finally(() => setTimeout(
  () => $("splash-screen").classList.add("splash-hidden"),
  Math.max(0, 2000 - performance.now()),
));
