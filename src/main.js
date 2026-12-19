import maplibregl from "maplibre-gl";
import { Protocol } from "pmtiles";
import { FIELD } from "./field.js";
import {
  initializeFirebase,
  createPlayerAccount,
  signInPlayer,
  signInAdmin,
  signOutCurrentUser,
  changePassword,import maplibregl from "maplibre-gl";
import { Protocol } from "pmtiles";
import { FIELD } from "./field.js";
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
  runTransaction
} from "./firebase.js";
// Los estilos se cargan desde el <link> de index.html para funcionar también
// cuando GitHub Pages sirve la rama main directamente sin compilar Vite.
const ADMIN_UID = "iEnHEWE4qNd7yFYEnJV9seoeQpp2";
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
  mapClick: null,
  placingEnemy: false,
  markers: new Map(),
  markerExpiries: new Map(),
  gameUnsubs: [],
  adminUnsubs: [],
  adminGameUnsubs: [],
  lobbyUnsubs: [],
  lobby: {},
  captains: {},
  squads: {},
  teamPlayerData: {},
  adminLobby: {},
  adminCaptains: {},
  adminGame: "",
  started: false,
  dead: false,
  gameOver: false,
  gameStartedAt: 0,
  gameResultShown: false,
};
const SQUAD_COLORS = { alfa: "#4f9d69", beta: "#c7a747", charlie: "#8b6bb1" };
const SQUAD_DARK_COLORS = { alfa: "#244b32", beta: "#66551f", charlie: "#443258" };
function squadFor(uid) { return state.squads?.[uid] || "alfa"; }
function applySquadTheme() {
  const squad = squadFor(state.uid);
  const tint = SQUAD_COLORS[squad] || SQUAD_COLORS.alfa;
  const panel = $("game-panel");
  if (panel) {
    panel.style.setProperty("--squad-tint", tint);
    panel.dataset.squad = squad;
  }
  const label = $("game-label");
  if (label && state.game) label.textContent = `Partida ${state.game} · ${squad[0].toUpperCase()}${squad.slice(1)}`;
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
    "register-panel",
    "password-panel",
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
  state.uid = null;
  state.email = "";
  state.name = "";
  state.game = "";
  state.team = "";
  $("player-login-form").classList.remove("hidden");
  $("player-session").classList.add("hidden");
  $("player-password").value = "";
}
function showPlayerSession(profile) {
  state.name = profile.nickname;
  $("logged-player-name").textContent = profile.nickname;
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

async function reserveGame(uid, game) {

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
      state.team = me.val().team;
      enterLobby();
    } else if (info.val().status === "waiting") {
      $("team-game-label").textContent = `Partida ${g}`;
      showOnly("team-panel");
    } else throw Error("La partida ya ha comenzado y no estás inscrito.");
  } catch (e) {
    state.game = "";
    $("setup-error").textContent = e.message;
  }
}
async function chooseTeam(team) {
  $("team-error").textContent = "";
  try {
    const g = state.game,
      info = await get(dbRef(`games/${g}/info`));
    if (info.val()?.status !== "waiting")
      throw Error("La partida ya no está en espera.");
    await reserveGame(state.uid, g);
    await set(dbRef(`games/${g}/lobby/${state.uid}`), {
      name: state.name,
      team,
      joinedAt: serverTimestamp(),
    });
    state.team = team;
    enterLobby();
  } catch (e) {
    $("team-error").textContent = e.message;
  }
}
function renderTeams(target, players, captains, admin = false) {
  const entries = Object.entries(players);
  $(target).innerHTML = ["red", "blue"]
    .map((team) => {
      const group = entries.filter(([, p]) => p?.team === team),
        captain = captains[team],
        capName = players[captain]?.name || "Sin asignar";
      return `<section class="lobby-team ${team}"><h3>${team === "red" ? "Rojo" : "Azul"} <span class="count">${group.length}</span></h3><p class="muted">Capitán: <strong>${esc(capName)}</strong></p>${group.map(([uid, p]) => `<div class="lobby-member">${esc(p.name)} ${uid === captain ? "★" : ""}${admin ? `<div><button class="quiet" data-switch="${esc(uid)}" data-team="${team}">Cambiar a ${team === "red" ? "Azul" : "Rojo"}</button><button class="secondary" data-captain="${esc(uid)}" data-team="${team}">Capitán</button></div>` : ""}</div>`).join("") || '<p class="muted">Sin jugadores</p>'}</section>`;
    })
    .join("");
  if (admin) {
    $(target)
      .querySelectorAll("[data-switch]")
      .forEach((b) =>
        b.addEventListener("click", () =>
          switchTeam(b.dataset.switch, b.dataset.team),
        ),
      );
    $(target)
      .querySelectorAll("[data-captain]")
      .forEach((b) =>
        b.addEventListener("click", () =>
          assignCaptain(b.dataset.captain, b.dataset.team),
        ),
      );
  }
}
function enterLobby() {
  unsub(state.lobbyUnsubs);
  state.started = false;
  $("lobby-title").textContent = `Partida ${state.game}`;
  showOnly("lobby-panel");
  const g = state.game;
  state.lobbyUnsubs.push(
    onValue(
      dbRef(`games/${g}/lobby`),
      (s) => {
        state.lobby = s.val() || {};
        const me = state.lobby[state.uid];
        if (!me) {
          leaveGame();
          toast("Ya no perteneces a esta partida.");
          return;
        }
        if (me.team !== state.team) {
          state.team = me.team;
          subscribeSquads();
        }
        renderLobby();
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
      },
      (e) => {
        $("lobby-status").textContent = e.message;
      },
    ),
  );
  state.lobbyUnsubs.push(
    onValue(
      dbRef(`games/${g}/info`),
      (s) => {
        const status = s.val()?.status;
        if (status === "active" && !state.started) {
          state.started = true;
          startGame().catch((e) => {
            $("lobby-status").textContent = e.message;
          });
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
}
let squadUnsub = null;
function subscribeSquads() {
  if (squadUnsub) {
    squadUnsub();
    squadUnsub = null;
  }
  state.squads = {};
  if (!state.team) return;
  squadUnsub = onValue(
    dbRef(`games/${state.game}/squads/${state.team}`),
    (s) => {
      state.squads = s.val() || {};
      renderLobby();
      if (state.captains?.[state.team] === state.uid) {
        for (const [uid, player] of Object.entries(state.lobby || {})) {
          if (player?.team === state.team && !state.squads[uid]) {
            set(dbRef(`games/${state.game}/squads/${state.team}/${uid}`), "alfa").catch((e) => toast(`No se pudo asignar Alfa por defecto: ${e.message}`));
          }
        }
      }
    },
    (e) => {
      $("squad-status").textContent = e.message;
    },
  );
}
function renderLobby() {
  renderTeams("lobby-teams", state.lobby, state.captains);
  const mine = Object.entries(state.lobby).filter(
    ([, p]) => p?.team === state.team,
  );
  $("my-squads").innerHTML = ["Alfa", "Beta", "Charlie"]
    .map(
      (s) =>
        `<div class="squad-box"><strong>${s}</strong>${
          mine
            .filter(([uid]) => squadFor(uid) === s.toLowerCase())
            .map(([, p]) => `<div>${esc(p.name)}</div>`)
            .join("")
        }</div>`,
    )
    .join("");
  const captain = state.captains[state.team] === state.uid;
  $("captain-controls").classList.toggle("hidden", !captain);
  $("squad-status").textContent = captain
    ? "Eres capitán. Asigna a todos los jugadores, incluido tú."
    : "Solo tu capitán puede asignar escuadras.";
  if (captain) {
    $("captain-assignments").innerHTML = mine
      .map(
        ([uid, p]) =>
          `<label>${esc(p.name)}<select data-squad-uid="${esc(uid)}"><option value=""></option>${["alfa", "beta", "charlie"].map((x) => `<option value="${x}" ${squadFor(uid) === x ? "selected" : ""}>${x[0].toUpperCase() + x.slice(1)}</option>`).join("")}</select></label>`,
      )
      .join("");
    $("captain-assignments")
      .querySelectorAll("select")
      .forEach((sel) =>
        sel.addEventListener("change", async () => {
          try {
            if (sel.value)
              await set(
                dbRef(
                  `games/${state.game}/squads/${state.team}/${sel.dataset.squadUid}`,
                ),
                sel.value,
              );
            else
              await remove(
                dbRef(
                  `games/${state.game}/squads/${state.team}/${sel.dataset.squadUid}`,
                ),
              );
          } catch (e) {
            toast(e.message);
          }
        }),
      );
  }
}
async function startGame() {
  if (!state.game || !state.uid) return;

  unsub(state.lobbyUnsubs);
  if (squadUnsub) {
    squadUnsub();
    squadUnsub = null;
  }

  // Consultar primero el registro existente para no reactivar a un jugador
  // que ya ha confirmado su muerte y ha recargado la página.
  const infoSnap = await get(dbRef(`games/${state.game}/info`));
  state.gameStartedAt = Number(infoSnap.val()?.startedAt) || Date.now();
  state.gameOver = false;
  state.gameResultShown = false;
  const ownRef = dbRef(`games/${state.game}/teamPlayers/${state.team}/${state.uid}`);
  const ownSnap = await get(ownRef);
  state.dead = ownSnap.exists() && ownSnap.val()?.dead === true;
  state.started = true;

  showOnly("game-panel");
  applySquadTheme();
  $("game-label").textContent = `Partida ${state.game} · ${squadFor(state.uid)[0].toUpperCase()}${squadFor(state.uid).slice(1)}`;
  $("player-label").textContent = state.dead ? `${state.name} · MUERTO` : state.name;
  $("leave-btn").textContent = state.dead ? "Muerto ✓" : "Muerto";
  $("leave-btn").classList.toggle("death-confirmed", state.dead);
  $("leave-btn").disabled = state.dead;
  $("enemy-mark-btn").disabled = state.dead;
  $("help-mark-btn").disabled = state.dead;

  try {
    subscribeGame();
    if (state.dead) {
      $("gps-status").textContent = "Muerto en esta partida";
      toast("Sigues eliminado en esta partida. Tus compañeros pueden ver tu tumba.");
      return;
    }

    $("gps-status").textContent = "Conectando partida…";
    await publishPresence();
    $("gps-status").textContent = "Iniciando GPS…";
    startGps();
    toast("Has entrado en la partida.");
  } catch (e) {
    console.error("Error iniciando partida:", e);
    $("gps-status").textContent = "Error de conexión";
    toast(`Error Firebase: ${e.message}`);
  }
}

async function publishPresence() {

  const r = dbRef(
    `games/${state.game}/teamPlayers/${state.team}/${state.uid}`
  );

  // 1. Publicar primero el jugador
  await set(r, {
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
function subscribeGame() {
  unsub(state.gameUnsubs);

  const g = state.game;

  // Detectar cuando el administrador finaliza la partida
  state.gameUnsubs.push(
    onValue(dbRef(`games/${g}/info`), async (snap) => {
      if (snap.val()?.status === "closed") {
        await leaveGame();
        toast("El administrador ha finalizado la partida.");
      }
    })
  );
  state.teamPlayerData = {};
  state.gameUnsubs.push(
    onValue(dbRef(`games/${g}/teamStatus`), (s) => {
      checkGameWinner(s.val() || {}).catch((e) => console.error("No se pudo comprobar el ganador:", e));
    }, (e) => toast(`Error leyendo estado de equipos: ${e.message}`)),
  );
  state.gameUnsubs.push(
    onValue(dbRef(`games/${g}/result`), (s) => {
      const result = s.val();
      if (result) showGameResult(result);
    }, (e) => toast(`Error leyendo resultado: ${e.message}`)),
  );
  state.gameUnsubs.push(
    onValue(dbRef(`games/${g}/squads/${state.team}`), (s) => {
      state.squads = s.val() || {};
      renderTeamPlayerMarkers();
    }),
  );
  state.gameUnsubs.push(
    onValue(dbRef(`games/${g}/teamPlayers/${state.team}`), (s) => {
      state.teamPlayerData = s.val() || {};
      renderTeamPlayerMarkers();
    }),
  );
  // Las marcas se consultan únicamente en la rama del equipo del jugador.
  for (const kind of ["help", "enemy"]) {
    state.gameUnsubs.push(
      onValue(dbRef(`games/${g}/teamMarks/${state.team}/${kind}`), (s) => {
        const seen = new Set();
        for (const [uid, mark] of Object.entries(s.val() || {})) {
          const key = `${kind}-${uid}`;
          if (mark?.expiresAt > Date.now()) {
            seen.add(key);
            addOrUpdateMarker(key, { ...mark, kind });
            state.markerExpiries.set(key, mark.expiresAt);
            setTimeout(() => {
              if (state.markerExpiries.get(key) === mark.expiresAt && Date.now() >= mark.expiresAt) {
                removeMarker(key);
                state.markerExpiries.delete(key);
              }
            }, Math.max(0, mark.expiresAt - Date.now()));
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
      state.currentLocation = { lat, lng };
      $("gps-status").textContent = `Activo · ±${Math.round(accuracy)} m`;
      $("last-position").textContent = new Date().toLocaleTimeString();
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
  if (!state.game || !state.started || !state.uid || !state.team) return;
  if (!coordinates) {
    toast(kind === "help" ? "Esperando una ubicación GPS válida." : "Selecciona un punto del mapa.");
    return;
  }
  const [lng, lat] = coordinates;
  const expiresAt = Date.now() + 90000;
  const markRef = dbRef(`games/${state.game}/teamMarks/${state.team}/${kind}/${state.uid}`);
  try {
    const result = await runTransaction(markRef, (current) => {
      // Cada jugador solo puede tener una marca activa de cada tipo.
      if (current && Number(current.expiresAt) > Date.now()) return;
      return {
        lat,
        lng,
        createdAt: Date.now(),
        expiresAt,
        createdBy: state.uid,
        team: state.team,
      };
    }, { applyLocally: false });
    if (!result.committed) {
      toast(`Ya tienes una marca ${kind === "help" ? "Ayuda" : "Enemigo"} activa. Espera a que caduque.`);
      return;
    }
    toast(`${kind === "help" ? "Ayuda" : "Enemigo"} colocada durante 90 segundos.`);
  } catch (e) {
    toast(`No se pudo colocar la marca: ${e.message}`);
  }
}
function markHelp() {
  if (!state.currentLocation) {
    toast("Todavía no tenemos tu GPS. Espera a que se localice tu posición.");
    return;
  }
  placeTeamMark("help", [state.currentLocation.lng, state.currentLocation.lat]);
}
function armEnemyMark() {
  if (!state.game || !state.started) return;
  state.placingEnemy = true;
  toast("Modo Enemigo activado: selecciona el punto en el mapa.");
}
function makeMap() {
  const protocol = new Protocol();
  maplibregl.addProtocol("pmtiles", protocol.tile);
  state.map = new maplibregl.Map({
    container: "map",
    center: FIELD.center,
    zoom: 16,
    minZoom: 10,
    maxZoom: 19,
    style: {
      version: 8,
      sources: {
        osm: {
          type: "raster",
          tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
          tileSize: 256,
          attribution: "© OpenStreetMap contributors",
        },
      },
      layers: [{ id: "osm", type: "raster", source: "osm" }],
    },
  });
  state.map.addControl(
    new maplibregl.NavigationControl({ visualizePitch: false }),
    "top-right",
  );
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
      paint: { "fill-color": "#e6b84a", "fill-opacity": 0.12 },
    });
    state.map.addLayer({
      id: "field-line",
      type: "line",
      source: "field-outline",
      paint: {
        "line-color": "#e6b84a",
        "line-width": 3,
        "line-dasharray": [2, 1],
      },
    });
  });
  state.map.on("click", (e) => {
    if (!state.started || !state.placingEnemy) return;
    state.mapClick = [e.lngLat.lng, e.lngLat.lat];
    state.placingEnemy = false;
    placeTeamMark("enemy", state.mapClick);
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
function addOrUpdateMarker(id, p) {
  if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return;
  let m = state.markers.get(id);
  if (!m) {
    const el = document.createElement("div");
    const isOwnPlayer = p.kind === "player" && id === `player-${state.uid}`;
    el.className = `map-marker ${p.kind === "grave" ? "grave-marker" : p.kind === "enemy" || p.kind === "help" ? "team-mark-marker" : isOwnPlayer ? "player-marker own-player-marker" : "player-marker"}`;
    el.style.background = p.color || (p.team === "red" ? "#ef4444" : "#2388d1");
    el.title = p.kind === "grave" ? `Jugador eliminado: ${p.name || "Compañero"}` : p.kind === "help" ? "Ayuda" : p.kind === "enemy" ? "Enemigo" : isOwnPlayer ? `Tu posición · ${p.name || "Tú"}` : p.name || "Jugador";
    if (p.kind === "enemy") el.textContent = "!";
    if (p.kind === "help") el.textContent = "SOS";
    if (p.kind === "grave") el.textContent = "🪦";
    if (isOwnPlayer) el.textContent = "★";
    m = new maplibregl.Marker({ element: el })
      .setLngLat([p.lng, p.lat])
      .addTo(state.map);
    state.markers.set(id, m);
  } else {
    m.setLngLat([p.lng, p.lat]);
    const el = m.getElement();
    if (el) {
      el.style.background = p.color || (p.team === "red" ? "#ef4444" : "#2388d1");
      const isOwnPlayer = p.kind === "player" && id === `player-${state.uid}`;
      el.classList.toggle("own-player-marker", isOwnPlayer);
      if (isOwnPlayer) {
        el.textContent = "★";
        el.title = `Tu posición · ${p.name || "Tú"}`;
      } else if (p.kind === "player") {
        el.textContent = "";
        el.title = p.name || "Jugador";
      }
    }
  }
}
function removeMarker(id) {
  const m = state.markers.get(id);
  if (m) {
    m.remove();
    state.markers.delete(id);
  }
  state.markerExpiries?.delete(id);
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


async function checkGameWinner(teamStatus) {
  if (!state.game || state.gameOver || !state.uid) return;

  const teams = ["red", "blue"];

  const rosters = Object.fromEntries(
    teams.map(team => [
      team,
      Object.values(teamStatus?.[team] || {})
    ])
  );

  // No finalizar si falta alguno de los equipos.
  if (teams.some(team => rosters[team].length === 0)) return;

  const eliminated = teams.filter(team =>
    rosters[team].every(player => player?.alive === false)
  );

  if (eliminated.length === 0) return;

  const winnerTeam = eliminated.length === 2
    ? "draw"
    : eliminated[0] === "red" ? "blue" : "red";

  const survivors = winnerTeam === "draw"
    ? []
    : rosters[winnerTeam]
        .filter(player => player?.alive === true)
        .map(player => ({
          uid: player.uid,
          name: player.name || "Jugador",
          squad: player.squad || "alfa"
        }));

  const endedAt = Date.now();

  const result = {
    winnerTeam,
    loserTeam: winnerTeam === "draw" ? "draw" : eliminated[0],
    survivors,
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

    // Solo quien haya guardado el resultado cierra la partida.
    if (transaction.committed) {
      await set(
        dbRef(`games/${state.game}/info/status`),
        "closed"
      );

      console.log("Partida finalizada automáticamente.");
    }

  } catch (e) {
    console.error("Error al finalizar automáticamente:", e);
  }
}


function showGameResult(result) {
  state.gameOver = true;
  if (state.watchId !== null) {
    navigator.geolocation.clearWatch(state.watchId);
    state.watchId = null;
  }
  state.currentLocation = null;
  state.placingEnemy = false;
  ["leave-btn", "enemy-mark-btn", "help-mark-btn"].forEach((id) => { if ($(id)) $(id).disabled = true; });
  if (state.gameResultShown) return;
  state.gameResultShown = true;
  const winner = result.winnerTeam === "draw" ? "EMPATE" : `¡GANA EL EQUIPO ${result.winnerTeam === "red" ? "ROJO" : "AZUL"}!`;
  const survivors = Array.isArray(result.survivors) && result.survivors.length
    ? result.survivors.map((p) => `${p.name} (${String(p.squad || "alfa").toUpperCase()})`).join(" · ")
    : "Sin jugadores sobrevivientes";
  $("game-result-title").textContent = winner;
  $("game-result-survivors").textContent = survivors;
  $("game-result-duration").textContent = formatMatchDuration(result.durationMs);
  const dialog = $("game-result-dialog");
  if (dialog && !dialog.open) dialog.showModal();
}

async function confirmDeath() {
  if (!state.game || !state.started || !state.uid || state.dead) return;
  const confirmed = await askDeathConfirmation();
  if (!confirmed) return;

  try {
    const ownRef = dbRef(`games/${state.game}/teamPlayers/${state.team}/${state.uid}`);
    const ownSnap = await get(ownRef);
    const own = ownSnap.val() || {};
    const lat = state.currentLocation?.lat ?? own.deathLat ?? own.lat;
    const lng = state.currentLocation?.lng ?? own.deathLng ?? own.lng;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      toast("No se pudo registrar la tumba: todavía no hay una posición GPS válida.");
      return;
    }

    await update(ownRef, {
      lat, lng,
      deathLat: lat,
      deathLng: lng,
      dead: true,
      deadAt: Date.now(),
      survivalMs: Math.max(0, Date.now() - (state.gameStartedAt || Date.now())),
      online: false,
      lastSeen: serverTimestamp(),
    });
    await update(dbRef(`games/${state.game}/teamStatus/${state.team}/${state.uid}`), {
      alive: false,
      deadAt: Date.now(),
      survivalMs: Math.max(0, Date.now() - (state.gameStartedAt || Date.now())),
    });

    state.dead = true;
    state.currentLocation = null;
    state.placingEnemy = false;
    if (state.watchId !== null) {
      navigator.geolocation.clearWatch(state.watchId);
      state.watchId = null;
    }
    $("player-label").textContent = `${state.name} · MUERTO`;
    $("gps-status").textContent = "Muerto en esta partida";
    $("leave-btn").textContent = "Muerto ✓";
    $("leave-btn").classList.add("death-confirmed");
    $("leave-btn").disabled = true;
    $("enemy-mark-btn").disabled = true;
    $("help-mark-btn").disabled = true;
    toast("Has quedado eliminado. Tus compañeros ya pueden ver tu tumba.");
  } catch (e) {
    toast(`No se pudo confirmar la eliminación: ${e.message}`);
  }
}

async function leaveGame(silent = false) {
  if (state.watchId !== null) {
    navigator.geolocation.clearWatch(state.watchId);
    state.watchId = null;
  }
  unsub(state.lobbyUnsubs);
  unsub(state.gameUnsubs);
  if (squadUnsub) {
    squadUnsub();
    squadUnsub = null;
  }
  if (state.game && state.started && state.uid) {
    const r = dbRef(`games/${state.game}/teamPlayers/${state.team}/${state.uid}`);
    try {
      await update(r, { online: false, lastSeen: serverTimestamp() });
      await onDisconnect(r).cancel();
    } catch {}
  }
  state.game = "";
  state.team = "";
  state.started = false;
  state.dead = false;
  state.currentLocation = null;
  state.mapClick = null;
  state.placingEnemy = false;
  for (const id of [...state.markers.keys()]) removeMarker(id);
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
    $("admin-identity").textContent = a.email;
    showOnly("admin-panel");
    loadAdmin();
  } catch (e) {
    $("admin-login-error").textContent = e.message;
  }
}
function loadAdmin() {
  unsub(state.adminUnsubs);
  state.adminUnsubs.push(
    onValue(
      dbRef("registrationRequests"),
      (s) => renderRequests(s.val() || {}),
      (e) => ($("requests-list").textContent = e.message),
    ),
  );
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
async function createGame() {
  const g = code($("new-game-code").value);
  if (!g) {
    $("create-game-status").textContent = "Código obligatorio.";
    return;
  }
  try {
    const old = await get(dbRef(`games/${g}/info`));
    if (old.exists()) throw Error("El código ya existe.");
    await set(dbRef(`games/${g}/info`), {
      code: g,
      status: "waiting",
      createdAt: serverTimestamp(),
      createdBy: state.uid,
    });
    $("create-game-status").textContent = `Sala ${g} creada.`;
    $("admin-game-code").value = g;
    await watchAdminGame();
  } catch (e) {
    $("create-game-status").textContent = e.message;
  }
}
async function watchAdminGame() {
  const g = code($("admin-game-code").value);
  unsub(state.adminGameUnsubs);
  state.adminGame = g;
  $("admin-lobby").innerHTML = "";
  $("admin-captains").innerHTML = "";
  $("start-game-btn").classList.add("hidden");
  if (!g) return;
  try {
    const info = await get(dbRef(`games/${g}/info`));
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

  $("admin-game-status").textContent =
    `Partida ${g}: ${status || "sin estado"}`;

  $("start-game-btn").classList.toggle(
    "hidden",
    status !== "waiting"
  );

$("close-game-btn").classList.toggle(
"hidden",
status !== "active" && status !== "waiting"
);

}),
    );
  } catch (e) {
    $("admin-game-status").textContent = e.message;
  }
}
function renderAdminGame() {
  renderTeams("admin-lobby", state.adminLobby, state.adminCaptains, true);
}
async function switchTeam(uid, oldTeam) {
  const g = state.adminGame,
    next = oldTeam === "red" ? "blue" : "red";
  try {
    const info = await get(dbRef(`games/${g}/info`));
    if (info.val()?.status !== "waiting")
      throw Error("Solo se cambia equipo en espera.");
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

    const lobbySnap = await get(
      dbRef(`games/${game}/lobby`)
    );

    const players = lobbySnap.val() || {};

    const changes = {
      [`games/${game}/info/status`]: "closed"
    };

    // Liberar las reservas de los jugadores
    for (const uid of Object.keys(players)) {
      const reservation = await get(
        dbRef(`playerCurrentGame/${uid}`)
      );

      if (reservation.val() === game) {
        changes[`playerCurrentGame/${uid}`] = null;
      }
    }

    // Aplicar todos los cambios
    await update(dbRef(), changes);

    toast("Partida finalizada. Todos los jugadores liberados.");

    await watchAdminGame();

  } catch (e) {
    console.error("Error finalizando partida:", e);
    toast(e.message);

  } finally {
    button.disabled = false;
  }
}





async function startAdminGame() {
  try {
    const g = state.adminGame;

    if (!g) {
      throw Error("No hay ninguna partida seleccionada.");
    }

    const players = Object.entries(state.adminLobby || {});
const redCount = players.filter(
  ([uid, player]) => player.team === "red"
).length;

const blueCount = players.filter(
  ([uid, player]) => player.team === "blue"
).length;

if (redCount === 0 || blueCount === 0) {
  throw new Error(
    "No se puede iniciar la partida: debe haber al menos un jugador en el equipo rojo y uno en el azul."
  );
}
    if (!players.length) {
      throw Error("No hay jugadores en la sala.");
    }

    const startedAt = Date.now();

    // Leer cada equipo por separado, según las reglas de Firebase.
    const [redSnap, blueSnap] = await Promise.all([
      get(dbRef(`games/${g}/squads/red`)),
      get(dbRef(`games/${g}/squads/blue`))
    ]);

    const allSquads = {
      red: redSnap.val() || {},
      blue: blueSnap.val() || {}
    };

    const changes = {
      "info/status": "active",
      "info/startedAt": startedAt,
      "result": null
    };

    for (const [uid, player] of players) {
      const team = player.team;

      if (team !== "red" && team !== "blue") continue;

      changes[`teamStatus/${team}/${uid}`] = {
        uid,
        name: player.name || "Jugador",
        team,
        squad: allSquads[team]?.[uid] || "alfa",
        alive: true,
        startedAt
      };
    }

    await update(dbRef(`games/${g}`), changes);

    toast("Partida iniciada. ¡Buena suerte!");

  } catch (e) {
    console.error("Error al iniciar partida:", e);
    toast(e.message || "Error al iniciar la partida.");
  }
}


async function installOfflineMap(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const buffer = await file.arrayBuffer();
    await new Promise((resolve, reject) => {
      const req = indexedDB.open("squadmap-offline", 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains("maps"))
          req.result.createObjectStore("maps");
      };
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const db = req.result,
          tx = db.transaction("maps", "readwrite");
        tx.objectStore("maps").put(buffer, "campo1");
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
    });
    $("offline-map-status").textContent =
      `Mapa guardado: ${file.name} (${(file.size / 1048576).toFixed(1)} MB)`;
    toast("Mapa guardado.");
  } catch (e) {
    toast(e.message);
  }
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
$("forgot-password-btn").addEventListener("click", async () => {
  const email = $("player-email").value.trim();
  if (!validEmail(email)) {
    $("player-login-status").textContent = "Introduce tu correo.";
    return;
  }
  try {
    await resetPassword(email);
    $("player-login-status").textContent =
      "Si existe la cuenta, recibirás instrucciones por correo.";
  } catch (e) {
    $("player-login-status").textContent = e.message;
  }
});
$("change-password-btn").addEventListener("click", () =>
  showOnly("password-panel"),
);
$("save-password-btn").addEventListener("click", savePassword);
$("back-from-password-btn").addEventListener("click", () =>
  showOnly("setup-panel"),
);
$("join-btn").addEventListener("click", joinGame);
$("choose-red-btn").addEventListener("click", () => chooseTeam("red"));
$("choose-blue-btn").addEventListener("click", () => chooseTeam("blue"));
$("back-from-team-btn").addEventListener("click", () => {
  state.game = "";
  showOnly("setup-panel");
});
$("leave-lobby-btn").addEventListener("click", () => leaveGame());
$("leave-btn").addEventListener("click", confirmDeath);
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
$("admin-logout-btn").addEventListener("click", logout);
$("create-game-btn").addEventListener("click", createGame);
$("admin-watch-btn").addEventListener("click", watchAdminGame);
$("start-game-btn").addEventListener("click", startAdminGame);
$("enemy-mark-btn").addEventListener("click", armEnemyMark);
$("help-mark-btn").addEventListener("click", markHelp);
$("locate-btn").addEventListener("click", () => {
  if (state.currentLocation)
    state.map.flyTo({
      center: [state.currentLocation.lng, state.currentLocation.lat],
      zoom: 18,
    });
  else toast("Esperando GPS.");
});
$("pmtiles-file").addEventListener("change", installOfflineMap);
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

    enterLobby();

  } else if (status === "active") {

    state.started = true;

    await startGame();

  } else {

    showOnly("setup-panel");

  }
}
restoreSession();
  resetPassword,
  dbRef,
  set,
  update,
  onValue,
  onDisconnect,
  serverTimestamp,
  remove,
  get,
  runTransaction
} from "./firebase.js";
// Los estilos se cargan desde el <link> de index.html para funcionar también
// cuando GitHub Pages sirve la rama main directamente sin compilar Vite.
const ADMIN_UID = "iEnHEWE4qNd7yFYEnJV9seoeQpp2";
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
  mapClick: null,
  placingEnemy: false,
  markers: new Map(),
  markerExpiries: new Map(),
  gameUnsubs: [],
  adminUnsubs: [],
  adminGameUnsubs: [],
  lobbyUnsubs: [],
  lobby: {},
  captains: {},
  squads: {},
  teamPlayerData: {},
  adminLobby: {},
  adminCaptains: {},
  adminGame: "",
  started: false,
  dead: false,
  gameOver: false,
  gameStartedAt: 0,
  gameResultShown: false,
};
const SQUAD_COLORS = { alfa: "#4f9d69", beta: "#c7a747", charlie: "#8b6bb1" };
const SQUAD_DARK_COLORS = { alfa: "#244b32", beta: "#66551f", charlie: "#443258" };
function squadFor(uid) { return state.squads?.[uid] || "alfa"; }
function applySquadTheme() {
  const squad = squadFor(state.uid);
  const tint = SQUAD_COLORS[squad] || SQUAD_COLORS.alfa;
  const panel = $("game-panel");
  if (panel) {
    panel.style.setProperty("--squad-tint", tint);
    panel.dataset.squad = squad;
  }
  const label = $("game-label");
  if (label && state.game) label.textContent = `Partida ${state.game} · ${squad[0].toUpperCase()}${squad.slice(1)}`;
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
    "register-panel",
    "password-panel",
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
  state.uid = null;
  state.email = "";
  state.name = "";
  state.game = "";
  state.team = "";
  $("player-login-form").classList.remove("hidden");
  $("player-session").classList.add("hidden");
  $("player-password").value = "";
}
function showPlayerSession(profile) {
  state.name = profile.nickname;
  $("logged-player-name").textContent = profile.nickname;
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

async function reserveGame(uid, game) {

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
      state.team = me.val().team;
      enterLobby();
    } else if (info.val().status === "waiting") {
      $("team-game-label").textContent = `Partida ${g}`;
      showOnly("team-panel");
    } else throw Error("La partida ya ha comenzado y no estás inscrito.");
  } catch (e) {
    state.game = "";
    $("setup-error").textContent = e.message;
  }
}
async function chooseTeam(team) {
  $("team-error").textContent = "";
  try {
    const g = state.game,
      info = await get(dbRef(`games/${g}/info`));
    if (info.val()?.status !== "waiting")
      throw Error("La partida ya no está en espera.");
    await reserveGame(state.uid, g);
    await set(dbRef(`games/${g}/lobby/${state.uid}`), {
      name: state.name,
      team,
      joinedAt: serverTimestamp(),
    });
    state.team = team;
    enterLobby();
  } catch (e) {
    $("team-error").textContent = e.message;
  }
}
function renderTeams(target, players, captains, admin = false) {
  const entries = Object.entries(players);
  $(target).innerHTML = ["red", "blue"]
    .map((team) => {
      const group = entries.filter(([, p]) => p?.team === team),
        captain = captains[team],
        capName = players[captain]?.name || "Sin asignar";
      return `<section class="lobby-team ${team}"><h3>${team === "red" ? "Rojo" : "Azul"} <span class="count">${group.length}</span></h3><p class="muted">Capitán: <strong>${esc(capName)}</strong></p>${group.map(([uid, p]) => `<div class="lobby-member">${esc(p.name)} ${uid === captain ? "★" : ""}${admin ? `<div><button class="quiet" data-switch="${esc(uid)}" data-team="${team}">Cambiar a ${team === "red" ? "Azul" : "Rojo"}</button><button class="secondary" data-captain="${esc(uid)}" data-team="${team}">Capitán</button></div>` : ""}</div>`).join("") || '<p class="muted">Sin jugadores</p>'}</section>`;
    })
    .join("");
  if (admin) {
    $(target)
      .querySelectorAll("[data-switch]")
      .forEach((b) =>
        b.addEventListener("click", () =>
          switchTeam(b.dataset.switch, b.dataset.team),
        ),
      );
    $(target)
      .querySelectorAll("[data-captain]")
      .forEach((b) =>
        b.addEventListener("click", () =>
          assignCaptain(b.dataset.captain, b.dataset.team),
        ),
      );
  }
}
function enterLobby() {
  unsub(state.lobbyUnsubs);
  state.started = false;
  $("lobby-title").textContent = `Partida ${state.game}`;
  showOnly("lobby-panel");
  const g = state.game;
  state.lobbyUnsubs.push(
    onValue(
      dbRef(`games/${g}/lobby`),
      (s) => {
        state.lobby = s.val() || {};
        const me = state.lobby[state.uid];
        if (!me) {
          leaveGame();
          toast("Ya no perteneces a esta partida.");
          return;
        }
        if (me.team !== state.team) {
          state.team = me.team;
          subscribeSquads();
        }
        renderLobby();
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
      },
      (e) => {
        $("lobby-status").textContent = e.message;
      },
    ),
  );
  state.lobbyUnsubs.push(
    onValue(
      dbRef(`games/${g}/info`),
      (s) => {
        const status = s.val()?.status;
        if (status === "active" && !state.started) {
          state.started = true;
          startGame().catch((e) => {
            $("lobby-status").textContent = e.message;
          });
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
}
let squadUnsub = null;
function subscribeSquads() {
  if (squadUnsub) {
    squadUnsub();
    squadUnsub = null;
  }
  state.squads = {};
  if (!state.team) return;
  squadUnsub = onValue(
    dbRef(`games/${state.game}/squads/${state.team}`),
    (s) => {
      state.squads = s.val() || {};
      renderLobby();
      if (state.captains?.[state.team] === state.uid) {
        for (const [uid, player] of Object.entries(state.lobby || {})) {
          if (player?.team === state.team && !state.squads[uid]) {
            set(dbRef(`games/${state.game}/squads/${state.team}/${uid}`), "alfa").catch((e) => toast(`No se pudo asignar Alfa por defecto: ${e.message}`));
          }
        }
      }
    },
    (e) => {
      $("squad-status").textContent = e.message;
    },
  );
}
function renderLobby() {
  renderTeams("lobby-teams", state.lobby, state.captains);
  const mine = Object.entries(state.lobby).filter(
    ([, p]) => p?.team === state.team,
  );
  $("my-squads").innerHTML = ["Alfa", "Beta", "Charlie"]
    .map(
      (s) =>
        `<div class="squad-box"><strong>${s}</strong>${
          mine
            .filter(([uid]) => squadFor(uid) === s.toLowerCase())
            .map(([, p]) => `<div>${esc(p.name)}</div>`)
            .join("")
        }</div>`,
    )
    .join("");
  const captain = state.captains[state.team] === state.uid;
  $("captain-controls").classList.toggle("hidden", !captain);
  $("squad-status").textContent = captain
    ? "Eres capitán. Asigna a todos los jugadores, incluido tú."
    : "Solo tu capitán puede asignar escuadras.";
  if (captain) {
    $("captain-assignments").innerHTML = mine
      .map(
        ([uid, p]) =>
          `<label>${esc(p.name)}<select data-squad-uid="${esc(uid)}"><option value=""></option>${["alfa", "beta", "charlie"].map((x) => `<option value="${x}" ${squadFor(uid) === x ? "selected" : ""}>${x[0].toUpperCase() + x.slice(1)}</option>`).join("")}</select></label>`,
      )
      .join("");
    $("captain-assignments")
      .querySelectorAll("select")
      .forEach((sel) =>
        sel.addEventListener("change", async () => {
          try {
            if (sel.value)
              await set(
                dbRef(
                  `games/${state.game}/squads/${state.team}/${sel.dataset.squadUid}`,
                ),
                sel.value,
              );
            else
              await remove(
                dbRef(
                  `games/${state.game}/squads/${state.team}/${sel.dataset.squadUid}`,
                ),
              );
          } catch (e) {
            toast(e.message);
          }
        }),
      );
  }
}
async function startGame() {
  if (!state.game || !state.uid) return;

  unsub(state.lobbyUnsubs);
  if (squadUnsub) {
    squadUnsub();
    squadUnsub = null;
  }

  // Consultar primero el registro existente para no reactivar a un jugador
  // que ya ha confirmado su muerte y ha recargado la página.
  const infoSnap = await get(dbRef(`games/${state.game}/info`));
  state.gameStartedAt = Number(infoSnap.val()?.startedAt) || Date.now();
  state.gameOver = false;
  state.gameResultShown = false;
  const ownRef = dbRef(`games/${state.game}/teamPlayers/${state.team}/${state.uid}`);
  const ownSnap = await get(ownRef);
  state.dead = ownSnap.exists() && ownSnap.val()?.dead === true;
  state.started = true;

  showOnly("game-panel");
  applySquadTheme();
  $("game-label").textContent = `Partida ${state.game} · ${squadFor(state.uid)[0].toUpperCase()}${squadFor(state.uid).slice(1)}`;
  $("player-label").textContent = state.dead ? `${state.name} · MUERTO` : state.name;
  $("leave-btn").textContent = state.dead ? "Muerto ✓" : "Muerto";
  $("leave-btn").classList.toggle("death-confirmed", state.dead);
  $("leave-btn").disabled = state.dead;
  $("enemy-mark-btn").disabled = state.dead;
  $("help-mark-btn").disabled = state.dead;

  try {
    subscribeGame();
    if (state.dead) {
      $("gps-status").textContent = "Muerto en esta partida";
      toast("Sigues eliminado en esta partida. Tus compañeros pueden ver tu tumba.");
      return;
    }

    $("gps-status").textContent = "Conectando partida…";
    await publishPresence();
    $("gps-status").textContent = "Iniciando GPS…";
    startGps();
    toast("Has entrado en la partida.");
  } catch (e) {
    console.error("Error iniciando partida:", e);
    $("gps-status").textContent = "Error de conexión";
    toast(`Error Firebase: ${e.message}`);
  }
}

async function publishPresence() {

  const r = dbRef(
    `games/${state.game}/teamPlayers/${state.team}/${state.uid}`
  );

  // 1. Publicar primero el jugador
  await set(r, {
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
function subscribeGame() {
  unsub(state.gameUnsubs);

  const g = state.game;

  // Detectar cuando el administrador finaliza la partida
  state.gameUnsubs.push(
    onValue(dbRef(`games/${g}/info`), async (snap) => {
      if (snap.val()?.status === "closed") {
        await leaveGame();
        toast("El administrador ha finalizado la partida.");
      }
    })
  );
  state.teamPlayerData = {};
  state.gameUnsubs.push(
    onValue(dbRef(`games/${g}/teamStatus`), (s) => {
      checkGameWinner(s.val() || {}).catch((e) => console.error("No se pudo comprobar el ganador:", e));
    }, (e) => toast(`Error leyendo estado de equipos: ${e.message}`)),
  );
  state.gameUnsubs.push(
    onValue(dbRef(`games/${g}/result`), (s) => {
      const result = s.val();
      if (result) showGameResult(result);
    }, (e) => toast(`Error leyendo resultado: ${e.message}`)),
  );
  state.gameUnsubs.push(
    onValue(dbRef(`games/${g}/squads/${state.team}`), (s) => {
      state.squads = s.val() || {};
      renderTeamPlayerMarkers();
    }),
  );
  state.gameUnsubs.push(
    onValue(dbRef(`games/${g}/teamPlayers/${state.team}`), (s) => {
      state.teamPlayerData = s.val() || {};
      renderTeamPlayerMarkers();
    }),
  );
  // Las marcas se consultan únicamente en la rama del equipo del jugador.
  for (const kind of ["help", "enemy"]) {
    state.gameUnsubs.push(
      onValue(dbRef(`games/${g}/teamMarks/${state.team}/${kind}`), (s) => {
        const seen = new Set();
        for (const [uid, mark] of Object.entries(s.val() || {})) {
          const key = `${kind}-${uid}`;
          if (mark?.expiresAt > Date.now()) {
            seen.add(key);
            addOrUpdateMarker(key, { ...mark, kind });
            state.markerExpiries.set(key, mark.expiresAt);
            setTimeout(() => {
              if (state.markerExpiries.get(key) === mark.expiresAt && Date.now() >= mark.expiresAt) {
                removeMarker(key);
                state.markerExpiries.delete(key);
              }
            }, Math.max(0, mark.expiresAt - Date.now()));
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
      state.currentLocation = { lat, lng };
      $("gps-status").textContent = `Activo · ±${Math.round(accuracy)} m`;
      $("last-position").textContent = new Date().toLocaleTimeString();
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
  if (!state.game || !state.started || !state.uid || !state.team) return;
  if (!coordinates) {
    toast(kind === "help" ? "Esperando una ubicación GPS válida." : "Selecciona un punto del mapa.");
    return;
  }
  const [lng, lat] = coordinates;
  const expiresAt = Date.now() + 90000;
  const markRef = dbRef(`games/${state.game}/teamMarks/${state.team}/${kind}/${state.uid}`);
  try {
    const result = await runTransaction(markRef, (current) => {
      // Cada jugador solo puede tener una marca activa de cada tipo.
      if (current && Number(current.expiresAt) > Date.now()) return;
      return {
        lat,
        lng,
        createdAt: Date.now(),
        expiresAt,
        createdBy: state.uid,
        team: state.team,
      };
    }, { applyLocally: false });
    if (!result.committed) {
      toast(`Ya tienes una marca ${kind === "help" ? "Ayuda" : "Enemigo"} activa. Espera a que caduque.`);
      return;
    }
    toast(`${kind === "help" ? "Ayuda" : "Enemigo"} colocada durante 90 segundos.`);
  } catch (e) {
    toast(`No se pudo colocar la marca: ${e.message}`);
  }
}
function markHelp() {
  if (!state.currentLocation) {
    toast("Todavía no tenemos tu GPS. Espera a que se localice tu posición.");
    return;
  }
  placeTeamMark("help", [state.currentLocation.lng, state.currentLocation.lat]);
}
function armEnemyMark() {
  if (!state.game || !state.started) return;
  state.placingEnemy = true;
  toast("Modo Enemigo activado: selecciona el punto en el mapa.");
}
function makeMap() {
  const protocol = new Protocol();
  maplibregl.addProtocol("pmtiles", protocol.tile);
  state.map = new maplibregl.Map({
    container: "map",
    center: FIELD.center,
    zoom: 16,
    minZoom: 10,
    maxZoom: 19,
    style: {
      version: 8,
      sources: {
        osm: {
          type: "raster",
          tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
          tileSize: 256,
          attribution: "© OpenStreetMap contributors",
        },
      },
      layers: [{ id: "osm", type: "raster", source: "osm" }],
    },
  });
  state.map.addControl(
    new maplibregl.NavigationControl({ visualizePitch: false }),
    "top-right",
  );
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
      paint: { "fill-color": "#e6b84a", "fill-opacity": 0.12 },
    });
    state.map.addLayer({
      id: "field-line",
      type: "line",
      source: "field-outline",
      paint: {
        "line-color": "#e6b84a",
        "line-width": 3,
        "line-dasharray": [2, 1],
      },
    });
  });
  state.map.on("click", (e) => {
    if (!state.started || !state.placingEnemy) return;
    state.mapClick = [e.lngLat.lng, e.lngLat.lat];
    state.placingEnemy = false;
    placeTeamMark("enemy", state.mapClick);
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
function addOrUpdateMarker(id, p) {
  if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return;
  let m = state.markers.get(id);
  if (!m) {
    const el = document.createElement("div");
    const isOwnPlayer = p.kind === "player" && id === `player-${state.uid}`;
    el.className = `map-marker ${p.kind === "grave" ? "grave-marker" : p.kind === "enemy" || p.kind === "help" ? "team-mark-marker" : isOwnPlayer ? "player-marker own-player-marker" : "player-marker"}`;
    el.style.background = p.color || (p.team === "red" ? "#ef4444" : "#2388d1");
    el.title = p.kind === "grave" ? `Jugador eliminado: ${p.name || "Compañero"}` : p.kind === "help" ? "Ayuda" : p.kind === "enemy" ? "Enemigo" : isOwnPlayer ? `Tu posición · ${p.name || "Tú"}` : p.name || "Jugador";
    if (p.kind === "enemy") el.textContent = "!";
    if (p.kind === "help") el.textContent = "SOS";
    if (p.kind === "grave") el.textContent = "🪦";
    if (isOwnPlayer) el.textContent = "★";
    m = new maplibregl.Marker({ element: el })
      .setLngLat([p.lng, p.lat])
      .addTo(state.map);
    state.markers.set(id, m);
  } else {
    m.setLngLat([p.lng, p.lat]);
    const el = m.getElement();
    if (el) {
      el.style.background = p.color || (p.team === "red" ? "#ef4444" : "#2388d1");
      const isOwnPlayer = p.kind === "player" && id === `player-${state.uid}`;
      el.classList.toggle("own-player-marker", isOwnPlayer);
      if (isOwnPlayer) {
        el.textContent = "★";
        el.title = `Tu posición · ${p.name || "Tú"}`;
      } else if (p.kind === "player") {
        el.textContent = "";
        el.title = p.name || "Jugador";
      }
    }
  }
}
function removeMarker(id) {
  const m = state.markers.get(id);
  if (m) {
    m.remove();
    state.markers.delete(id);
  }
  state.markerExpiries?.delete(id);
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

async function checkGameWinner(teamStatus) {
  if (!state.game || state.gameOver || !state.uid) return;
  const teams = ["red", "blue"];
  const rosters = Object.fromEntries(teams.map((team) => [team, Object.values(teamStatus?.[team] || {})]));
  if (teams.some((team) => rosters[team].length === 0)) return;
  const eliminated = teams.filter((team) => rosters[team].every((player) => player?.alive === false));
  if (eliminated.length === 0) return;
  const winnerTeam = eliminated.length === 2 ? "draw" : (eliminated[0] === "red" ? "blue" : "red");
  const survivors = winnerTeam === "draw" ? [] : rosters[winnerTeam]
    .filter((player) => player?.alive === true)
    .map((player) => ({ uid: player.uid, name: player.name || "Jugador", squad: player.squad || "alfa" }));
  const endedAt = Date.now();
  const resultRef = dbRef(`games/${state.game}/result`);
  const result = {
    winnerTeam,
    loserTeam: winnerTeam === "draw" ? "draw" : eliminated[0],
    survivors,
    startedAt: state.gameStartedAt || endedAt,
    endedAt,
    durationMs: Math.max(0, endedAt - (state.gameStartedAt || endedAt)),
  };
  await runTransaction(resultRef, (current) => current ? undefined : result, { applyLocally: false });
}

function showGameResult(result) {
  state.gameOver = true;
  if (state.watchId !== null) {
    navigator.geolocation.clearWatch(state.watchId);
    state.watchId = null;
  }
  state.currentLocation = null;
  state.placingEnemy = false;
  ["leave-btn", "enemy-mark-btn", "help-mark-btn"].forEach((id) => { if ($(id)) $(id).disabled = true; });
  if (state.gameResultShown) return;
  state.gameResultShown = true;
  const winner = result.winnerTeam === "draw" ? "EMPATE" : `¡GANA EL EQUIPO ${result.winnerTeam === "red" ? "ROJO" : "AZUL"}!`;
  const survivors = Array.isArray(result.survivors) && result.survivors.length
    ? result.survivors.map((p) => `${p.name} (${String(p.squad || "alfa").toUpperCase()})`).join(" · ")
    : "Sin jugadores sobrevivientes";
  $("game-result-title").textContent = winner;
  $("game-result-survivors").textContent = survivors;
  $("game-result-duration").textContent = formatMatchDuration(result.durationMs);
  const dialog = $("game-result-dialog");
  if (dialog && !dialog.open) dialog.showModal();
}

async function confirmDeath() {
  if (!state.game || !state.started || !state.uid || state.dead) return;
  const confirmed = await askDeathConfirmation();
  if (!confirmed) return;

  try {
    const ownRef = dbRef(`games/${state.game}/teamPlayers/${state.team}/${state.uid}`);
    const ownSnap = await get(ownRef);
    const own = ownSnap.val() || {};
    const lat = state.currentLocation?.lat ?? own.deathLat ?? own.lat;
    const lng = state.currentLocation?.lng ?? own.deathLng ?? own.lng;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      toast("No se pudo registrar la tumba: todavía no hay una posición GPS válida.");
      return;
    }

    await update(ownRef, {
      lat, lng,
      deathLat: lat,
      deathLng: lng,
      dead: true,
      deadAt: Date.now(),
      survivalMs: Math.max(0, Date.now() - (state.gameStartedAt || Date.now())),
      online: false,
      lastSeen: serverTimestamp(),
    });
    await update(dbRef(`games/${state.game}/teamStatus/${state.team}/${state.uid}`), {
      alive: false,
      deadAt: Date.now(),
      survivalMs: Math.max(0, Date.now() - (state.gameStartedAt || Date.now())),
    });

    state.dead = true;
    state.currentLocation = null;
    state.placingEnemy = false;
    if (state.watchId !== null) {
      navigator.geolocation.clearWatch(state.watchId);
      state.watchId = null;
    }
    $("player-label").textContent = `${state.name} · MUERTO`;
    $("gps-status").textContent = "Muerto en esta partida";
    $("leave-btn").textContent = "Muerto ✓";
    $("leave-btn").classList.add("death-confirmed");
    $("leave-btn").disabled = true;
    $("enemy-mark-btn").disabled = true;
    $("help-mark-btn").disabled = true;
    toast("Has quedado eliminado. Tus compañeros ya pueden ver tu tumba.");
  } catch (e) {
    toast(`No se pudo confirmar la eliminación: ${e.message}`);
  }
}

async function leaveGame(silent = false) {
  if (state.watchId !== null) {
    navigator.geolocation.clearWatch(state.watchId);
    state.watchId = null;
  }
  unsub(state.lobbyUnsubs);
  unsub(state.gameUnsubs);
  if (squadUnsub) {
    squadUnsub();
    squadUnsub = null;
  }
  if (state.game && state.started && state.uid) {
    const r = dbRef(`games/${state.game}/teamPlayers/${state.team}/${state.uid}`);
    try {
      await update(r, { online: false, lastSeen: serverTimestamp() });
      await onDisconnect(r).cancel();
    } catch {}
  }
  state.game = "";
  state.team = "";
  state.started = false;
  state.dead = false;
  state.currentLocation = null;
  state.mapClick = null;
  state.placingEnemy = false;
  for (const id of [...state.markers.keys()]) removeMarker(id);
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
    $("admin-identity").textContent = a.email;
    showOnly("admin-panel");
    loadAdmin();
  } catch (e) {
    $("admin-login-error").textContent = e.message;
  }
}
function loadAdmin() {
  unsub(state.adminUnsubs);
  state.adminUnsubs.push(
    onValue(
      dbRef("registrationRequests"),
      (s) => renderRequests(s.val() || {}),
      (e) => ($("requests-list").textContent = e.message),
    ),
  );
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
async function createGame() {
  const g = code($("new-game-code").value);
  if (!g) {
    $("create-game-status").textContent = "Código obligatorio.";
    return;
  }
  try {
    const old = await get(dbRef(`games/${g}/info`));
    if (old.exists()) throw Error("El código ya existe.");
    await set(dbRef(`games/${g}/info`), {
      code: g,
      status: "waiting",
      createdAt: serverTimestamp(),
      createdBy: state.uid,
    });
    $("create-game-status").textContent = `Sala ${g} creada.`;
    $("admin-game-code").value = g;
    await watchAdminGame();
  } catch (e) {
    $("create-game-status").textContent = e.message;
  }
}
async function watchAdminGame() {
  const g = code($("admin-game-code").value);
  unsub(state.adminGameUnsubs);
  state.adminGame = g;
  $("admin-lobby").innerHTML = "";
  $("admin-captains").innerHTML = "";
  $("start-game-btn").classList.add("hidden");
  if (!g) return;
  try {
    const info = await get(dbRef(`games/${g}/info`));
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

  $("admin-game-status").textContent =
    `Partida ${g}: ${status || "sin estado"}`;

  $("start-game-btn").classList.toggle(
    "hidden",
    status !== "waiting"
  );

$("close-game-btn").classList.toggle(
"hidden",
status !== "active" && status !== "waiting"
);

}),
    );
  } catch (e) {
    $("admin-game-status").textContent = e.message;
  }
}
function renderAdminGame() {
  renderTeams("admin-lobby", state.adminLobby, state.adminCaptains, true);
}
async function switchTeam(uid, oldTeam) {
  const g = state.adminGame,
    next = oldTeam === "red" ? "blue" : "red";
  try {
    const info = await get(dbRef(`games/${g}/info`));
    if (info.val()?.status !== "waiting")
      throw Error("Solo se cambia equipo en espera.");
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

    const lobbySnap = await get(
      dbRef(`games/${game}/lobby`)
    );

    const players = lobbySnap.val() || {};

    const changes = {
      [`games/${game}/info/status`]: "closed"
    };

    // Liberar las reservas de los jugadores
    for (const uid of Object.keys(players)) {
      const reservation = await get(
        dbRef(`playerCurrentGame/${uid}`)
      );

      if (reservation.val() === game) {
        changes[`playerCurrentGame/${uid}`] = null;
      }
    }

    // Aplicar todos los cambios
    await update(dbRef(), changes);

    toast("Partida finalizada. Todos los jugadores liberados.");

    await watchAdminGame();

  } catch (e) {
    console.error("Error finalizando partida:", e);
    toast(e.message);

  } finally {
    button.disabled = false;
  }
}




async function startAdminGame() {
  try {
    const g = state.adminGame;

    if (!g) throw Error("No hay ninguna partida seleccionada.");

    const players = Object.entries(state.adminLobby || {});

    if (!players.length) {
      throw Error("No hay jugadores en la sala.");
    }

    const startedAt = Date.now();

    const squadsSnap = await get(dbRef(`games/${g}/squads`));
    const allSquads = squadsSnap.val() || {};

    const changes = {
      "info/status": "active",
      "info/startedAt": startedAt,
      "result": null
    };

    for (const [uid, player] of players) {
      const team = player.team;

      if (team !== "red" && team !== "blue") continue;

      changes[`teamStatus/${team}/${uid}`] = {
        uid,
        name: player.name || "Jugador",
        team,
        squad: allSquads?.[team]?.[uid] || "alfa",
        alive: true,
        startedAt
      };
    }

    await update(dbRef(`games/${g}`), changes);

    toast("Partida iniciada. ¡Buena suerte!");

  } catch (e) {
    console.error("Error al iniciar partida:", e);
    toast(e.message || "Error al iniciar la partida.");
  }
}


async function installOfflineMap(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const buffer = await file.arrayBuffer();
    await new Promise((resolve, reject) => {
      const req = indexedDB.open("squadmap-offline", 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains("maps"))
          req.result.createObjectStore("maps");
      };
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const db = req.result,
          tx = db.transaction("maps", "readwrite");
        tx.objectStore("maps").put(buffer, "campo1");
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
    });
    $("offline-map-status").textContent =
      `Mapa guardado: ${file.name} (${(file.size / 1048576).toFixed(1)} MB)`;
    toast("Mapa guardado.");
  } catch (e) {
    toast(e.message);
  }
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
$("forgot-password-btn").addEventListener("click", async () => {
  const email = $("player-email").value.trim();
  if (!validEmail(email)) {
    $("player-login-status").textContent = "Introduce tu correo.";
    return;
  }
  try {
    await resetPassword(email);
    $("player-login-status").textContent =
      "Si existe la cuenta, recibirás instrucciones por correo.";
  } catch (e) {
    $("player-login-status").textContent = e.message;
  }
});
$("change-password-btn").addEventListener("click", () =>
  showOnly("password-panel"),
);
$("save-password-btn").addEventListener("click", savePassword);
$("back-from-password-btn").addEventListener("click", () =>
  showOnly("setup-panel"),
);
$("join-btn").addEventListener("click", joinGame);
$("choose-red-btn").addEventListener("click", () => chooseTeam("red"));
$("choose-blue-btn").addEventListener("click", () => chooseTeam("blue"));
$("back-from-team-btn").addEventListener("click", () => {
  state.game = "";
  showOnly("setup-panel");
});
$("leave-lobby-btn").addEventListener("click", () => leaveGame());
$("leave-btn").addEventListener("click", confirmDeath);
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
$("admin-logout-btn").addEventListener("click", logout);
$("create-game-btn").addEventListener("click", createGame);
$("admin-watch-btn").addEventListener("click", watchAdminGame);
$("start-game-btn").addEventListener("click", startAdminGame);
$("enemy-mark-btn").addEventListener("click", armEnemyMark);
$("help-mark-btn").addEventListener("click", markHelp);
$("locate-btn").addEventListener("click", () => {
  if (state.currentLocation)
    state.map.flyTo({
      center: [state.currentLocation.lng, state.currentLocation.lat],
      zoom: 18,
    });
  else toast("Esperando GPS.");
});
$("pmtiles-file").addEventListener("change", installOfflineMap);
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

    enterLobby();

  } else if (status === "active") {

    state.started = true;

    await startGame();

  } else {

    showOnly("setup-panel");

  }
}
restoreSession();
