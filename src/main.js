document.getElementById("current-year").textContent =
  new Date().getFullYear();

import maplibregl from "maplibre-gl";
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
  placingOrder: false,
  startConfirmations: {},
  startCountdownEndsAt: 0,
  startCountdownInterval: null,
  startCountdownTimer: null,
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
planEditing: false,
planDirty: false,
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
};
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
function getAssignedCaptainTeam(uid = state.uid) {
  return ["red", "blue"].find(
    team => state.captains?.[team] === uid
  ) || "";
}

function resolveLobbyTeam() {
  const memberTeam = state.lobby?.[state.uid]?.team;
  const captainTeam = getAssignedCaptainTeam();

  const resolvedTeam = ["red", "blue"].includes(memberTeam)
    ? memberTeam
    : captainTeam || (
        ["red", "blue"].includes(state.team)
          ? state.team
          : ""
      );

  if (resolvedTeam) {
    state.team = resolvedTeam;
  }

  return resolvedTeam;
}

function sortLobbyMembers(entries, captainUid, groupBySquad = false) {
  const captainSquad = captainUid
    ? squadFor(captainUid)
    : "alfa";

  const squadOrder = [
    captainSquad,
    ...["alfa", "beta", "charlie"].filter(s => s !== captainSquad)
  ];

  return [...entries].sort((a, b) => {
    // El capitán siempre aparece primero.
    if (a[0] === captainUid) return -1;
    if (b[0] === captainUid) return 1;

    // En el equipo contrario solo cambiamos la posición del capitán.
    if (!groupBySquad) return 0;

    // En el equipo propio agrupamos por escuadrones.
    return squadOrder.indexOf(squadFor(a[0])) -
           squadOrder.indexOf(squadFor(b[0]));
  });
}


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
    .map(team => {
      const group = entries.filter(([, p]) => p?.team === team);
      const captain = captains?.[team];

      // Solo decoramos y agrupamos el equipo propio del jugador.
      const isOwnTeam =
        target === "lobby-teams" &&
        !!state.team &&
        team === state.team;

      const orderedGroup = sortLobbyMembers(
        group,
        captain,
        isOwnTeam
      );

      const members = orderedGroup.map(([uid, p]) => {
        const squad = squadFor(uid);
        const squadColor = SQUAD_COLORS[squad] || SQUAD_COLORS.alfa;

        const squadBadge = isOwnTeam
          ? `<span class="member-squad-badge">
               ${squadBadgeSvg(squad)}
             </span>`
          : "";

        const nameStyle = isOwnTeam
          ? `style="--member-squad-color:${squadColor}"`
          : "";

        const captainBadge = uid === captain
          ? `<span class="captain-insignia"
                   title="Capitán"
                   aria-label="Capitán">C</span>`
          : "";

        const adminControls = admin
          ? `<div class="lobby-member-actions">
               <button class="quiet"
                 data-switch="${esc(uid)}"
                 data-team="${team}">
                 Cambiar a ${team === "red" ? "Army Rangers" : "Navy SEALs"}
               </button>
               <button class="secondary"
                 data-captain="${esc(uid)}"
                 data-team="${team}">
                 Capitán
               </button>
             </div>`
          : "";

        return `
          <div class="lobby-member">
            <div class="lobby-member-identity">
              ${squadBadge}
              <strong class="lobby-member-name" ${nameStyle}>
                ${esc(p.name)}
              </strong>
              ${captainBadge}
            </div>
            ${adminControls}
          </div>
        `;
      }).join("");

      return `
        <section class="lobby-team ${team}">
          <h3>
            ${team === "red" ? "Navy SEALs" : "Army Rangers"}
            <span class="count">${group.length}</span>
          </h3>
          ${members || '<p class="muted"></p>'}
        </section>
      `;
    })
    .join("");

  if (admin) {
    $(target).querySelectorAll("[data-switch]")
      .forEach(b =>
        b.addEventListener("click", () =>
          switchTeam(b.dataset.switch, b.dataset.team)
        )
      );

    $(target).querySelectorAll("[data-captain]")
      .forEach(b =>
        b.addEventListener("click", () =>
          assignCaptain(b.dataset.captain, b.dataset.team)
        )
      );
  }
}

function enterLobby() {
  unsub(state.lobbyUnsubs);
  state.started = false;
  $("lobby-title").textContent = `Partida ${state.game}`;
  showOnly("lobby-panel");
  makePlanningMap();
  const g = state.game;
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
    onValue(dbRef(`games/${g}/startControl/countdown`), (s) => {
      const countdown = s.val();
      if (countdown?.endsAt) beginCaptainCountdown(Number(countdown.endsAt));
    }, (e) => toast(`Error leyendo cuenta atrás: ${e.message}`)),
  );
  state.lobbyUnsubs.push(
    onValue(
      dbRef(`games/${g}/info`),
      (s) => {
        const status = s.val()?.status;
        if (status === "active" && !state.started && state.adminInLobby && !state.team) {
          $("lobby-status").textContent = "La partida ha comenzado. Has accedido como observador.";
        } else if (status === "active" && !state.started) {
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
  subscribeCaptainPlans();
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
  const myTeam = resolveLobbyTeam();

  renderTeams("lobby-teams", state.lobby, state.captains);

  const mine = sortLobbyMembers(
    Object.entries(state.lobby || {}).filter(
      ([, player]) => player?.team === myTeam
    ),
    state.captains?.[myTeam],
    true
  );

  const captain =
    !!myTeam &&
    getAssignedCaptainTeam() === myTeam;

  $("captain-controls").classList.toggle("hidden", !captain);

  if (captain) {
    $("captain-assignments").innerHTML = mine
      .map(([uid, player]) => {
        const squad = squadFor(uid);
        const squadColor =
          SQUAD_COLORS[squad] || SQUAD_COLORS.alfa;

        return `
          <label class="squad-player-row">
            <strong style="color:${squadColor}">
              ${squadBadgeSvg(squad)}
              ${esc(player.name)}
            </strong>

            <select data-squad-uid="${esc(uid)}">
              ${["alfa", "beta", "charlie"].map(value =>
                `<option value="${value}"
                  ${squad === value ? "selected" : ""}>
                  ${value[0].toUpperCase() + value.slice(1)}
                </option>`
              ).join("")}
            </select>
          </label>
        `;
      })
      .join("");

    $("captain-assignments")
      .querySelectorAll("select")
      .forEach(select =>
        select.addEventListener("change", async () => {
          try {
            await set(
              dbRef(
                `games/${state.game}/squads/${myTeam}/${select.dataset.squadUid}`
              ),
              select.value
            );
          } catch (error) {
            toast(error.message);
          }
        })
      );
  } else {
    $("captain-assignments").innerHTML = "";
  }

  renderCaptainStartStatus();
  renderCaptainPlanEditor();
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
  state.captains = captainsSnap.val() || {};
  state.squads = squadsSnap.val() || {};
  state.gameStartedAt = Number(infoSnap.val()?.startedAt) || Date.now();
  state.gameOver = false;
  state.gameClosing = false;
  state.gameResultShown = false;
  const ownRef = dbRef(`games/${state.game}/teamPlayers/${state.team}/${state.uid}`);
  const ownSnap = await get(ownRef);
  state.dead = ownSnap.exists() && ownSnap.val()?.dead === true;
  state.started = true;
  if (state.planUnsub) {
  state.planUnsub();
  state.planUnsub = null;
}

destroyPlanningMap();
updateGameCaptainPlanRoute();

  showOnly("game-panel");
  applySquadTheme();
  $("game-label").textContent = `Partida ${state.game} · ${squadFor(state.uid)[0].toUpperCase()}${squadFor(state.uid).slice(1)}`;
  $("player-label").textContent = state.dead ? `${state.name} · MUERTO` : state.name;
  $("leave-btn").textContent = state.dead ? "Muerto ✓" : "Muerto";
  $("leave-btn").classList.toggle("death-confirmed", state.dead);
  $("leave-btn").disabled = state.dead;
  $("enemy-mark-btn").disabled = state.dead;
  $("help-mark-btn").disabled = state.dead;
  updateCaptainOrderControls();

  try {
    subscribeGame();
    if (state.dead) {
      $("gps-status").textContent = "Muerto en esta partida";
      toast("Sigues eliminado en esta partida.");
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
      }, (e) => toast(`Error leyendo la orden de ${orderSquad}: ${e.message}`)),
    );
  }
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
            addOrUpdateMarker(key, { ...mark, kind, color: "#ef4444" });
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
function renderCaptainStartStatus() {
  const status = $("captain-start-status");
  const button = $("captain-confirm-start-btn");
  if (!status || !button) return;
  const red = state.startConfirmations?.red?.confirmed === true;
  const blue = state.startConfirmations?.blue?.confirmed === true;
  status.textContent = `Confirmaciones: Navy SEALs ${red ? "✓" : "pendiente"} · Army Rangers ${blue ? "✓" : "pendiente"}`;
  const captainTeam = getAssignedCaptainTeam();
const isCaptain = !!captainTeam && captainTeam === state.team;
  button.classList.toggle("hidden", !isCaptain);
  button.disabled =
  !isCaptain ||
  state.startConfirmations?.[captainTeam]?.confirmed === true;
  if (button.disabled && isCaptain) button.textContent = "Confirmación enviada";
}

async function confirmCaptainStart() {
const team = getAssignedCaptainTeam();
  const g = state.game;
  if (!g || !team || state.captains?.[team] !== state.uid) {
    toast("Solo el capitán asignado puede confirmar el inicio.");
    return;
  }
  if (state.startConfirmations?.[team]?.confirmed === true) return;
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
    toast(`El equipo ${team === "red" ? "Red" : "Blue"} ha confirmado el inicio.`);
  } catch (e) {
    if (button) button.disabled = false;
    toast(`No se pudo confirmar: ${e.message}`);
  }
}

async function maybeStartCaptainCountdown() {
  if (state.startConfirmations?.red?.confirmed !== true ||
      state.startConfirmations?.blue?.confirmed !== true ||
      !state.game) return;
  const countdownRef = dbRef(`games/${state.game}/startControl/countdown`);
  const result = await runTransaction(countdownRef, (current) => {
    if (current) return;
    const now = Date.now();
    return { endsAt: now + 5000, createdAt: now };
  }, { applyLocally: false });
  if (result.snapshot?.exists()) {
    const endsAt = Number(result.snapshot.val()?.endsAt);
    if (endsAt) beginCaptainCountdown(endsAt);
  }
}

function beginCaptainCountdown(endsAt) {
  if (!Number.isFinite(endsAt) || state.started || state.gameOver) return;
  if (state.startCountdownEndsAt === endsAt && state.startCountdownTimer) return;
  if (state.startCountdownInterval) clearInterval(state.startCountdownInterval);
  if (state.startCountdownTimer) clearTimeout(state.startCountdownTimer);
  state.startCountdownEndsAt = endsAt;
  const status = $("captain-start-status");
  const tick = () => {
    const seconds = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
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
  state.startCountdownTimer = setTimeout(async () => {
    state.startCountdownTimer = null;
    if (state.started || !state.game) return;
    try {
      await update(dbRef(`games/${state.game}/info`), {
        status: "active",
        startedAt: endsAt,
      });
    } catch (e) {
      toast(`No se pudo iniciar la partida: ${e.message}`);
    }
  }, Math.max(0, endsAt - Date.now()));
}


function updateCaptainOrderControls() {
  const controls = $("captain-order-controls");
  if (!controls) return;

  const isCaptain = state.captains?.[state.team] === state.uid;
  controls.classList.toggle("hidden", !isCaptain);

  for (const squad of ["alfa", "beta", "charlie"]) {
    const button = $(`captain-order-${squad}-btn`);

    if (button) {
      const label = squad[0].toUpperCase() + squad.slice(1);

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
  state.placingOrder = true;

  selectUniqueButton(`captain-order-${squad}-btn`);
  updateCaptainOrderControls();

  toast(`Orden para ${squad.toUpperCase()}: selecciona una ubicación en el mapa.`);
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
    toast(`Nueva orden enviada a ${squad.toUpperCase()}.`);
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
  if (!state.currentLocation) {
    toast("Todavía no tenemos tu GPS. Espera a que se localice tu posición.");
    return;
  }

  if (!state.game || !state.started || state.dead) return;

  const confirmed = await askHelpConfirmation();

  if (!confirmed) {
    toast("Solicitud de ayuda cancelada.");
    return;
  }

  state.placingEnemy = false;
  state.placingOrder = false;

  selectUniqueButton("help-mark-btn");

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


function armEnemyMark() {
  if (!state.game || !state.started) return;

  state.placingOrder = false;
  state.placingEnemy = true;

  selectUniqueButton("enemy-mark-btn");

  toast("Modo Enemigo activado: selecciona el punto en el mapa.");
}


const PLAN_SQUADS = ["alfa", "beta", "charlie"];

function getCaptainPlanPoints(plan) {
  const raw = Array.isArray(plan?.points)
    ? plan.points
    : Object.values(plan?.points || {});

  return raw
    .filter(p =>
      p &&
      p.lat != null &&
      p.lng != null &&
      Number.isFinite(Number(p.lat)) &&
      Number.isFinite(Number(p.lng))
    )
    .map(p => ({
      lat: Number(p.lat),
      lng: Number(p.lng)
    }))
    .slice(0, 30);
}

function buildCaptainPlanFeatures(plans, squads, draftOverride = null) {
  const features = [];

  for (const squad of squads) {
    const points =
      draftOverride?.squad === squad
        ? draftOverride.points
        : getCaptainPlanPoints(plans?.[squad]);

    const coordinates = points.map(p => [p.lng, p.lat]);

    if (coordinates.length >= 2) {
      features.push({
        type: "Feature",
        properties: { squad },
        geometry: {
          type: "LineString",
          coordinates
        }
      });
    }

    points.forEach((p, index) => {
      features.push({
        type: "Feature",
        properties: {
          squad,
          pointIndex: index
        },
        geometry: {
          type: "Point",
          coordinates: [p.lng, p.lat]
        }
      });
    });
  }

  return {
    type: "FeatureCollection",
    features
  };
}

function addCaptainPlanLayers(map, prefix) {
  const sourceId = `${prefix}-source`;
  const arrowId = `${prefix}-arrow`;

  if (map.getSource(sourceId)) return;

  // Flecha SVG dibujada en un canvas para no depender
  // de una fuente de símbolos externa.
  if (!map.hasImage(arrowId)) {
    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 32;

    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(16, 2);
    ctx.lineTo(29, 28);
    ctx.lineTo(16, 21);
    ctx.lineTo(3, 28);
    ctx.closePath();
    ctx.fill();

    map.addImage(
      arrowId,
      ctx.getImageData(0, 0, 32, 32),
      { pixelRatio: 2, sdf: true }
    );
  }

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

  // Línea del recorrido.
  map.addLayer({
    id: `${prefix}-lines`,
    type: "line",
    source: sourceId,
    filter: ["==", ["geometry-type"], "LineString"],
    layout: {
      "line-cap": "round",
      "line-join": "round"
    },
    paint: {
      "line-color": squadColor,
      "line-width": 4,
      "line-opacity": 0.92
    }
  });

  // Flechas que siguen el sentido de los puntos dibujados.
  map.addLayer({
    id: `${prefix}-arrows`,
    type: "symbol",
    source: sourceId,
    filter: ["==", ["geometry-type"], "LineString"],
    layout: {
      "symbol-placement": "line",
      "symbol-spacing": 75,
      "icon-image": arrowId,
      "icon-size": 0.58,
      "icon-rotation-alignment": "map",
      "icon-keep-upright": false,
      "icon-allow-overlap": true,
      "icon-ignore-placement": true
    },
    paint: {
      "icon-color": squadColor
    }
  });

  // Puntos intermedios, inicio y final.
  map.addLayer({
    id: `${prefix}-points`,
    type: "circle",
    source: sourceId,
    filter: ["==", ["geometry-type"], "Point"],
    paint: {
      "circle-radius": 4,
      "circle-color": squadColor,
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 1.5
    }
  });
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

  const isCaptain =
    state.captains?.[state.team] === state.uid;

  const ownSquad = squadFor(state.uid);

  // El capitán ve los tres planes de su equipo.
  // Los demás jugadores solo ven el suyo.
  const visibleSquads = isCaptain
    ? PLAN_SQUADS
    : ownSquad
      ? [ownSquad]
      : [];

  source.setData(
    buildCaptainPlanFeatures(
      state.captainPlans,
      visibleSquads
    )
  );
}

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
    attributionControl: true,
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

  map.on("load", () => {
    map.addSource("planning-field-outline", {
      type: "geojson",
      data: {
        type: "Feature",
        properties: {},
        geometry: {
          type: "Polygon",
          coordinates: [[...FIELD.polygon, FIELD.polygon[0]]
          ]
        }
      }
    });

    map.addLayer({
      id: "planning-field-fill",
      type: "fill",
      source: "planning-field-outline",
      paint: {
        "fill-color": "#e6b84a",
        "fill-opacity": 0.12
      }
    });

    map.addLayer({
      id: "planning-field-line",
      type: "line",
      source: "planning-field-outline",
      paint: {
        "line-color": "#e6b84a",
        "line-width": 3,
        "line-dasharray": [2, 1]
      }
    });

    map.addSource("planning-entrances", {
      type: "geojson",
      data: "./Fields/Entradas.geojson"
    });

    map.addLayer({
      id: "planning-entrances-fill",
      type: "fill",
      source: "planning-entrances",
      paint: {
        "fill-color": "#32c878",
        "fill-opacity": 0.65
      }
    });

    map.addLayer({
      id: "planning-entrances-line",
      type: "line",
      source: "planning-entrances",
      paint: {
        "line-color": "#b9ffd3",
        "line-width": 2
      }
    });

    map.addSource("planning-buildings", {
      type: "geojson",
      data: "./Fields/Construccion.geojson"
    });

    map.addLayer({
      id: "planning-buildings-fill",
      type: "fill",
      source: "planning-buildings",
      paint: {
        "fill-color": "#b9a58a",
        "fill-opacity": 0.45
      }
    });

    map.addLayer({
      id: "planning-buildings-line",
      type: "line",
      source: "planning-buildings",
      paint: {
        "line-color": "#f0d6a5",
        "line-width": 2
      }
    });

    addCaptainPlanLayers(map, "lobby-plan");
    updatePlanningMapRoutes();
  });

  map.on("click", (event) => {
    const isCaptain =
      state.captains?.[state.team] === state.uid;

    if (!isCaptain || !state.planEditing || state.started) return;

    const squad = state.selectedPlanSquad;
    const points = state.planDrafts[squad] || [];

    if (points.length >= 30) {
      toast("El recorrido admite un máximo de 30 puntos.");
      return;
    }

    points.push({
      lat: event.lngLat.lat,
      lng: event.lngLat.lng
    });

    state.planDrafts[squad] = points;
    state.planDirty = true;

    updatePlanningMapRoutes();
    renderCaptainPlanEditor();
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
    (snap) => {
      state.captainPlans = snap.val() || {};

      if (!state.planEditing) {
        for (const squad of PLAN_SQUADS) {
          state.planDrafts[squad] =
            getCaptainPlanPoints(state.captainPlans[squad]);
        }
      }

      updatePlanningMapRoutes();
      renderCaptainPlanEditor();
    },
    (error) => {
      $("captain-plan-status").textContent =
        `Error cargando los planes: ${error.message}`;
    }
  );
}




function renderCaptainPlanEditor() {
  const section = $("captain-plan-section");
  const controls = $("captain-plan-controls");
  const status = $("captain-plan-status");

  if (!section || !controls || !status) return;

  if (!state.team) {
    section.classList.add("hidden");
    return;
  }

  section.classList.remove("hidden");
  status.textContent = "";

  const isCaptain =
    state.captains?.[state.team] === state.uid;

  if (!isCaptain) {
    controls.innerHTML = `
      <div class="plan-readonly">
        Puedes consultar los tres planes de tu equipo.
        Cuando comience la partida, solo verás el recorrido
        de tu escuadrón.
      </div>
    `;
    return;
  }

  const squad = PLAN_SQUADS.includes(state.selectedPlanSquad)
    ? state.selectedPlanSquad
    : "alfa";

  state.selectedPlanSquad = squad;

  const points = state.planDrafts[squad] || [];

  const tabs = PLAN_SQUADS.map(s => `
    <button
      type="button"
      class="plan-squad-tab ${s === squad ? "active" : ""}"
      data-plan-squad="${s}"
      aria-pressed="${s === squad ? "true" : "false"}"
    >
      ${s[0].toUpperCase() + s.slice(1)}
    </button>
  `).join("");

  const actions = state.planEditing ? `
    <div class="plan-actions">
      <button type="button" class="quiet"
        data-plan-action="undo"
        ${points.length ? "" : "disabled"}>
        Borrar punto
      </button>

      <button type="button" class="primary"
        data-plan-action="save"
        ${state.planDirty ? "" : "disabled"}>
        Guardar
      </button>

      <button type="button" class="quiet"
        data-plan-action="cancel">
        Cancelar
      </button>
    </div>
  ` : `
    <p class="muted">
      Selecciona Alfa, Beta o Charlie para empezar a dibujar su recorrido.
    </p>
  `;

  controls.innerHTML = `
    <div class="plan-squad-tabs">${tabs}</div>

    ${state.planEditing ? `
      <p class="muted">
        Pulsa sobre el mapa para añadir puntos al recorrido.
      </p>
    ` : ""}

    ${actions}
  `;

  // Selección directa del escuadrón y comienzo de edición.
  controls.querySelectorAll("[data-plan-squad]").forEach(button => {
    button.addEventListener("click", () => {
      const nextSquad = button.dataset.planSquad;

      if (!PLAN_SQUADS.includes(nextSquad)) return;
      if (nextSquad === squad && state.planEditing) return;

      if (state.planDirty && nextSquad !== squad) {
        const discard = window.confirm(
          "Tienes cambios sin guardar. ¿Quieres descartarlos y cambiar de escuadrón?"
        );

        if (!discard) return;
      }

      state.selectedPlanSquad = nextSquad;

      state.planDrafts[nextSquad] =
        getCaptainPlanPoints(state.captainPlans[nextSquad]);

      state.planEditing = true;
      state.planDirty = false;

      if (state.planningMap) {
        state.planningMap.getCanvas().style.cursor = "crosshair";
      }

      updatePlanningMapRoutes();
      renderCaptainPlanEditor();
    });
  });

  // Tres acciones: borrar último punto, guardar y cancelar.
  controls.querySelectorAll("[data-plan-action]").forEach(button => {
    button.addEventListener("click", async () => {
      const action = button.dataset.planAction;
      const selected = state.selectedPlanSquad;
      const draft = state.planDrafts[selected] || [];

      if (action === "undo") {
        if (!draft.length) return;

        draft.pop();
        state.planDirty = true;
      }

      if (action === "cancel") {
        state.planDrafts[selected] =
          getCaptainPlanPoints(state.captainPlans[selected]);

        state.planEditing = false;
        state.planDirty = false;
      }

      if (action === "save") {
        await saveCaptainPlan();
        return;
      }

      if (!state.planEditing && state.planningMap) {
        state.planningMap.getCanvas().style.cursor = "";
      }

      updatePlanningMapRoutes();
      renderCaptainPlanEditor();
    });
  });
}

async function saveCaptainPlan() {
  if (
    !state.game ||
    !state.team ||
    state.started ||
    state.captains?.[state.team] !== state.uid
  ) {
    toast("Solo el capitán puede guardar planes durante la preparación.");
    return;
  }

  const squad = state.selectedPlanSquad;
  const points = state.planDrafts[squad] || [];

  if (points.length === 1) {
    toast("Un recorrido necesita al menos dos puntos.");
    return;
  }

  try {
    const planRef = dbRef(
      `games/${state.game}/captainPlans/${state.team}/${squad}`
    );

    if (points.length === 0) {
      await remove(planRef);
      delete state.captainPlans[squad];
    } else {
      const plan = {
        points: points.map(p => ({
          lat: p.lat,
          lng: p.lng
        })),
        updatedAt: Date.now(),
        updatedBy: state.uid
      };

      await set(planRef, plan);
      state.captainPlans[squad] = plan;
    }

    state.planEditing = false;
    state.planDirty = false;

    state.planDrafts[squad] =
      getCaptainPlanPoints(state.captainPlans[squad]);

if (state.planningMap) {
  state.planningMap.getCanvas().style.cursor = "";
}

    updatePlanningMapRoutes();
    renderCaptainPlanEditor();

    toast(`Plan ${squad.toUpperCase()} guardado.`);
  } catch (error) {
    console.error("Error guardando plan:", error);
    toast(`No se pudo guardar el plan: ${error.message}`);
  }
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

    // Capa GeoJSON: entradas del campo
    state.map.addSource("field-entrances", {
      type: "geojson",
      data: "./Fields/Entradas.geojson",
    });

    state.map.addLayer({
      id: "field-entrances-fill",
      type: "fill",
      source: "field-entrances",
      paint: {
        "fill-color": "#32c878",
        "fill-opacity": 0.65,
      },
    });

    state.map.addLayer({
      id: "field-entrances-line",
      type: "line",
      source: "field-entrances",
      paint: {
        "line-color": "#b9ffd3",
        "line-width": 2.5,
      },
    });

    
    // Capa GeoJSON: construcciones
    state.map.addSource("construccion", {
      type: "geojson",
      data: "./Fields/Construccion.geojson",
    });

    // Relleno de las construcciones
    state.map.addLayer({
      id: "construccion-fill",
      type: "fill",
      source: "construccion",
      paint: {
        "fill-color": "#b9a58a",
        "fill-opacity": 0.45,
      },
    });
addCaptainPlanLayers(state.map, "game-plan");
updateGameCaptainPlanRoute();
    // Contorno de las construcciones
    state.map.addLayer({
      id: "construccion-line",
      
      type: "line",
      source: "construccion",
      paint: {
        "line-color": "#f0d6a5",
        "line-width": 2,
      },
    });

  });
  state.map.on("click", (e) => {
    if (!state.started) return;
    state.mapClick = [e.lngLat.lng, e.lngLat.lat];
    if (state.placingOrder) {
      state.placingOrder = false;
      placeCaptainOrder(state.orderSquad || "alfa", state.mapClick);
    } else if (state.placingEnemy) {
      state.placingEnemy = false;
      placeTeamMark("enemy", state.mapClick);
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
    if (p.kind === "grave") el.textContent = "🪦";
    if (isOwnPlayer) {
  el.innerHTML = `
    <span class="own-player-cone"></span>
    <span class="own-player-symbol">★</span>
  `;
}
m = new maplibregl.Marker({ element: el })
  .setLngLat([p.lng, p.lat])
  .addTo(state.map);

m.getElement().style.zIndex = p.kind === "help" ? "10000" : "";

state.markers.set(id, m);
  } else {
    m.setLngLat([p.lng, p.lat]);
    const el = m.getElement();
m.getElement().style.zIndex = p.kind === "help" ? "10000" : "";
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
const mapRect = container.getBoundingClientRect();
const candidates = [];

  for (const [id, marker] of state.markers.entries()) {
    const isOwnPosition = id === `player-${state.uid}`;
    const isSquadOrder =
      id.startsWith(`captain-order-${state.team}-`);

    // Solo posición propia y órdenes que este jugador puede ver.
    if (!isOwnPosition && !isSquadOrder) continue;

const position = marker.getLngLat();
const point = state.map.project(position);

const originalElement = marker.getElement();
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
        : originalElement.innerHTML,
      background: isOwnPosition
        ? originalElement.style.background
        : "transparent"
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
    "enemy-mark-btn",
    "captain-order-alfa-btn",
    "captain-order-beta-btn",
    "captain-order-charlie-btn"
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
  state.placingOrder = false;
  ["leave-btn", "enemy-mark-btn", "help-mark-btn", "captain-order-alfa-btn", "captain-order-beta-btn", "captain-order-charlie-btn"].forEach((id) => { if ($(id)) $(id).disabled = true; });
  if (state.gameResultShown) return;
  state.gameResultShown = true;
  const winner = result.winnerTeam === "draw" ? "EMPATE" : `¡GANA EL EQUIPO ${result.winnerTeam === "red" ? "Navy SEALs" : "Army Rangers"}!`;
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
    stopDeviceOrientation();
    state.currentLocation = null;
    state.placingEnemy = false;
    state.placingOrder = false;
    updateCaptainOrderControls();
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
    toast("Has quedado eliminado.");
  } catch (e) {
    toast(`No se pudo confirmar la eliminación: ${e.message}`);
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

  unsub(state.lobbyUnsubs);
unsub(state.gameUnsubs);

if (state.planUnsub) {
  state.planUnsub();
  state.planUnsub = null;
}

destroyPlanningMap();
state.captainPlans = {};
  if (state.startCountdownInterval) clearInterval(state.startCountdownInterval);
  if (state.startCountdownTimer) clearTimeout(state.startCountdownTimer);
  state.startCountdownInterval = null;
  state.startCountdownTimer = null;
  state.startCountdownEndsAt = 0;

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

  const previous = preferredGame === undefined
    ? select.value
    : preferredGame;

  select.disabled = true;
  status.textContent = "Cargando partidas...";

  try {
    // Lectura puntual: no mantiene una suscripción permanente.
    const snapshot = await get(dbRef("games"));
    const games = snapshot.val() || {};

    const available = Object.entries(games)
      .filter(([, item]) =>
        item?.info && item.info.status !== "closed"
      )
      .sort((a, b) =>
        Number(b[1].info.createdAt || 0) -
        Number(a[1].info.createdAt || 0)
      );

select.innerHTML = `
  <option value="" disabled selected hidden>
    Selecciona una partida...
  </option>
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

const previousExists = available.some(([id]) => id === previous);

if (previousExists) {
  select.value = previous;
} else {
  select.value = "";
}

    select.disabled = available.length === 0;

    status.textContent = available.length
      ? `${available.length} partidas disponibles.`
      : "No hay partidas sin finalizar.";

  } catch (error) {
    console.error("Error cargando partidas:", error);
    select.innerHTML = `
      <option value="">Error al cargar las partidas</option>
    `;
    status.textContent = error.message;
  } finally {
    select.disabled = !select.options.length ||
      select.options.length === 1 && !select.value;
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
    await update(dbRef(`games/${g}/info`), {
      code: g,
      status: "waiting",
      createdAt: serverTimestamp(),
      createdBy: state.uid,
    });
    $("create-game-status").textContent = `Sala ${g} creada.`;
await loadAdminGames(g);
await watchAdminGame();
  } catch (e) {
    $("create-game-status").textContent = e.message;
  }
}

async function watchAdminGame() {
  // Utilizar la clave exacta del desplegable.
  const g = String($("admin-game-code")?.value || "").trim();

  unsub(state.adminGameUnsubs);
  state.adminGameUnsubs = [];

  state.adminGame = g;
  state.adminInLobby = false;
  state.adminJoinedTeam = "";
  state.adminLobby = {};
  state.adminCaptains = {};

  $("admin-lobby").innerHTML = "";
  $("admin-captains").innerHTML = "";
  $("close-game-btn").classList.add("hidden");

  if (!g) {
    $("admin-game-status").textContent = "Selecciona una partida.";
    renderAdminGame();
    return;
  }

  $("admin-game-status").textContent =
    `Cargando la sala ${g}...`;

  const reportReadError = (section, error) => {
    console.error(`Error leyendo ${section} de ${g}:`, error);

    if (state.adminGame === g) {
      $("admin-game-status").textContent =
        `No se pudo cargar ${section} de ${g}: ${error.message || error}`;
    }
  };

  try {
    // Comprobar la partida y cargar sus datos iniciales.
    const [infoSnap, lobbySnap, captainsSnap] = await Promise.all([
      get(dbRef(`games/${g}/info`)),
      get(dbRef(`games/${g}/lobby`)),
      get(dbRef(`games/${g}/captains`))
    ]);

    // Evitar que una selección anterior sobrescriba la actual.
    if (state.adminGame !== g) return;

    if (!infoSnap.exists()) {
      throw new Error(`La partida ${g} no existe en Firebase.`);
    }

    state.adminLobby = lobbySnap.val() || {};
    state.adminCaptains = captainsSnap.val() || {};

    renderAdminGame();

    const updateInfo = (info) => {
      const status = info?.status || "sin estado";

      $("admin-game-status").textContent =
        `Partida ${g}: ${status}`;

      $("close-game-btn").classList.toggle(
        "hidden",
        status !== "active" && status !== "waiting"
      );
    };

    updateInfo(infoSnap.val());

    // Mantener actualizados los jugadores.
    state.adminGameUnsubs.push(
      onValue(
        dbRef(`games/${g}/lobby`),
        (snap) => {
          if (state.adminGame !== g) return;

          state.adminLobby = snap.val() || {};
          renderAdminGame();
        },
        (error) => reportReadError("la lista de jugadores", error)
      )
    );

    // Mantener actualizados los capitanes.
    state.adminGameUnsubs.push(
      onValue(
        dbRef(`games/${g}/captains`),
        (snap) => {
          if (state.adminGame !== g) return;

          state.adminCaptains = snap.val() || {};
          renderAdminGame();
        },
        (error) => reportReadError("los capitanes", error)
      )
    );

    // Mantener actualizado el estado de la partida.
    state.adminGameUnsubs.push(
      onValue(
        dbRef(`games/${g}/info`),
        (snap) => {
          if (state.adminGame !== g) return;
          updateInfo(snap.val());
        },
        (error) => reportReadError("la información de la partida", error)
      )
    );

  } catch (error) {
    console.error("Error cargando sala de administración:", error);

    if (state.adminGame === g) {
      state.adminLobby = {};
      state.adminCaptains = {};

      renderAdminGame();

      $("admin-game-status").textContent =
        `No se pudo cargar la sala ${g}: ${error.message || error}`;
    }
  }
}

function renderAdminGame() {
  renderTeams("admin-lobby", state.adminLobby, state.adminCaptains, !state.adminInLobby);
  updateAdminAccess();
}
function updateAdminAccess() {
  const g = state.adminGame;
  const joined = !!state.adminLobby?.[state.uid];
  const bothCaptains = !!state.adminCaptains?.red && !!state.adminCaptains?.blue;
  const status = $("admin-game-status");
  const choose = $("admin-join-team");
  const access = $("admin-enter-lobby-btn");
  if (choose) choose.classList.toggle("hidden", joined || state.adminInLobby);
  if (access) {
    access.classList.toggle("hidden", !g || !bothCaptains || state.adminInLobby);
    access.disabled = joined && !state.adminLobby[state.uid]?.team;
    access.textContent = joined ? "Acceder a sala de espera como jugador" : "Acceder a sala de espera";
  }
  if (status && g && !state.adminInLobby) {
    status.textContent = `Partida ${g}: ${bothCaptains ? "ambos capitanes asignados" : "faltan capitanes"}` +
      (joined ? " · Has elegido equipo para participar." : " · Puedes participar o permanecer como administrador.");
  }
}
async function chooseAdminTeam(team) {
  const g = state.adminGame;
  if (!g || state.adminInLobby) return;
  try {
    const info = await get(dbRef(`games/${g}/info`));
    if (info.val()?.status !== "waiting") throw Error("La partida ya no está en espera.");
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
  const own = state.adminLobby?.[state.uid];
  state.game = g;
  state.team = own?.team || "";
  state.adminInLobby = true;
  unsub(state.adminGameUnsubs);
  state.adminGameUnsubs = [];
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
$("forgot-password-btn").addEventListener("click", async () => {
  const email = $("player-email").value.trim().toLowerCase();
  const status = $("player-login-status");
  const button = $("forgot-password-btn");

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
$("admin-game-code").addEventListener("change", () => {
  if (!$("admin-game-code").value) return;

  watchAdminGame();
});
$("admin-refresh-games-btn").addEventListener(
  "click",
  () => loadAdminGames()
);
$("admin-join-red-btn").addEventListener("click", () => chooseAdminTeam("red"));
$("admin-join-blue-btn").addEventListener("click", () => chooseAdminTeam("blue"));
$("admin-enter-lobby-btn").addEventListener("click", enterAdminLobby);
$("captain-confirm-start-btn").addEventListener("click", confirmCaptainStart);
$("captain-order-alfa-btn").addEventListener("click", () => armCaptainOrder("alfa"));
$("captain-order-beta-btn").addEventListener("click", () => armCaptainOrder("beta"));
$("captain-order-charlie-btn").addEventListener("click", () => armCaptainOrder("charlie"));
$("enemy-mark-btn").addEventListener("click", armEnemyMark);
$("help-mark-btn").addEventListener("click", markHelp);
$("locate-btn").addEventListener("click", () => {
  state.placingEnemy = false;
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

    enterLobby();

  } else if (status === "active") {

    state.started = true;
    if (state.planUnsub) {
  state.planUnsub();
  state.planUnsub = null;
}

destroyPlanningMap();
updateGameCaptainPlanRoute();

    await startGame();

  } else {

    showOnly("setup-panel");

  }
}
restoreSession();
