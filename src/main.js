import maplibregl from "maplibre-gl";
import { PMTiles, Protocol } from "pmtiles";
import { FIELD } from "./field.js";

import {
  initializeFirebase,
  initializeRegistration,
  signInPlayer,
  signInAdmin,
  signOutCurrentUser,
  changePassword,
  resetPassword,
  createPlayerAccount,
  dbRef,
  set,
  update,
  onValue,
  onDisconnect,
  serverTimestamp,
  remove,
  get
} from "./firebase.js";

import "./style.css";

const ADMIN_UID = "iEnHEWE4qNd7yFYEnJV9seoeQpp2";

const $ = id => document.getElementById(id);

const state = {
  map: null,
  db: null,
  uid: null,
  email: "",
  game: "",
  team: "",
  name: "",
  watchId: null,
  currentLocation: null,
  mapClick: null,
  unsubscribers: [],
  adminUnsubscribers: [],
  markers: new Map()
};

let toastTimer;

function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    el.classList.remove("show");
  }, 3200);
}

function setConnection(online) {
  $("connection-pill").textContent = online ? "Conectado" : "Sin conexión";
  $("connection-pill").className = `pill ${online ? "online" : "offline"}`;
}

window.addEventListener("online", () => setConnection(true));
window.addEventListener("offline", () => setConnection(false));

setConnection(navigator.onLine);

function showOnly(id) {
  [
    "setup-panel",
    "register-panel",
    "password-panel",
    "game-panel",
    "admin-login-panel",
    "admin-panel"
  ].forEach(x => {
    $(x).classList.toggle("hidden", x !== id);
  });

  if (id === "game-panel" && state.map) {
    setTimeout(() => state.map.resize(), 100);
  }
}

function cleanCode(v) {
  return v.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
}

function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function clearPlayerSession() {
  state.uid = null;
  state.email = "";
  state.name = "";
  state.team = "";
  state.game = "";

  $("player-session").classList.add("hidden");
  $("logged-player-name").textContent = "";
  $("player-password").value = "";
  $("player-login-form").classList.remove("hidden");
}

function showPlayerSession(profile) {
  state.name = profile.nickname;

  $("logged-player-name").textContent = profile.nickname;
  $("player-session").classList.remove("hidden");
  $("player-login-status").textContent = `Sesión iniciada como ${profile.nickname}.`;
  $("player-login-form").classList.add("hidden");
}

/* ============================================================
   REGISTRO DE JUGADORES
============================================================ */

async function registerPlayer() {
  const status = $("register-status");

  const email = $("register-email").value.trim().toLowerCase();
  const password = $("register-password").value;
  const confirm = $("register-password-confirm").value;

  status.textContent = "";

  if (!validEmail(email)) {
    status.textContent = "Introduce un correo electrónico válido.";
    return;
  }

  if (password.length < 6) {
    status.textContent = "La contraseña debe tener al menos 6 caracteres.";
    return;
  }

  if (password !== confirm) {
    status.textContent = "Las contraseñas no coinciden.";
    return;
  }

  const button = $("register-btn");
  button.disabled = true;

  try {
    let session;

    try {
      session = await createPlayerAccount(email, password);
    } catch (error) {
      if (error.code !== "auth/email-already-in-use") {
        throw error;
      }

      // Permite recuperar una solicitud si la cuenta
      // ya existe y el jugador conoce su contraseña.
      session = await signInPlayer(email, password);
    }

    state.db = session.db;

    const profileSnap = await get(
      dbRef(`profiles/${session.uid}`)
    );

    if (profileSnap.exists()) {
      status.textContent = profileSnap.val().active === true
        ? "Tu cuenta ya está aprobada. Puedes iniciar sesión."
        : "Tu cuenta existe, pero está desactivada.";

      await signOutCurrentUser();
      return;
    }

    const requestRef = dbRef(
      `registrationRequests/${session.uid}`
    );

    const existing = await get(requestRef);

    if (existing.exists()) {
      status.textContent =
        "Ya tienes una solicitud pendiente de aprobación.";

      await signOutCurrentUser();
      return;
    }

    await set(requestRef, {
      email: session.user.email.toLowerCase(),
      status: "pending",
      requestedAt: serverTimestamp()
    });

    await signOutCurrentUser();

    $("register-password").value = "";
    $("register-password-confirm").value = "";

    status.textContent =
      "Cuenta creada y solicitud enviada. Espera la aprobación del administrador.";

    toast("Solicitud enviada correctamente.");

  } catch (e) {
    status.textContent =
      `No se pudo completar el registro: ${e.message}`;
  } finally {
    button.disabled = false;
  }
}

/* ============================================================
   INICIO DE SESIÓN
============================================================ */

async function playerLogin() {
  const status = $("player-login-status");
  const email = $("player-email").value.trim().toLowerCase();
  const password = $("player-password").value;

  status.textContent = "";

  if (!validEmail(email) || !password) {
    status.textContent = "Introduce tu correo electrónico y contraseña.";
    return;
  }

  const button = $("player-login-btn");
  button.disabled = true;

  try {
    const s = await signInPlayer(email, password);

    state.db = s.db;

    const profileSnap = await get(dbRef(`profiles/${s.uid}`));

    if (!profileSnap.exists() || profileSnap.val().active !== true) {
      await signOutCurrentUser();
      clearPlayerSession();

      throw new Error(
        "Tu cuenta todavía no está aprobada o ha sido desactivada."
      );
    }

    const profile = profileSnap.val();

    if (!profile.nickname || profile.email?.toLowerCase() !== email) {
      await signOutCurrentUser();
      clearPlayerSession();

      throw new Error("El perfil no coincide con la cuenta autorizada.");
    }

    state.uid = s.uid;
    state.email = email;

    showPlayerSession(profile);

    $("player-password").value = "";

    toast(`Bienvenido, ${profile.nickname}.`);

  } catch (e) {
    status.textContent = e.message || "No se pudo iniciar sesión.";
  } finally {
    button.disabled = false;
  }
}

async function playerLogout() {
  try {
    await signOutCurrentUser();
  } catch (e) {
    toast(`No se pudo cerrar sesión: ${e.message}`);
    return;
  }

  clearPlayerSession();

  $("player-login-status").textContent = "Sesión cerrada.";

  showOnly("setup-panel");
  toast("Has cerrado sesión.");
}

/* ============================================================
   CONTRASEÑAS
============================================================ */

async function forgotPassword() {
  const email = $("player-email").value.trim().toLowerCase();

  if (!validEmail(email)) {
    $("player-login-status").textContent =
      "Introduce primero tu correo electrónico.";
    return;
  }

  try {
    await resetPassword(email);

    $("player-login-status").textContent =
      "Si el correo corresponde a una cuenta, recibirás instrucciones para restablecer la contraseña.";

  } catch (e) {
    $("player-login-status").textContent =
      `No se pudo solicitar la recuperación: ${e.message}`;
  }
}

async function savePassword() {
  const password = $("new-password").value;
  const confirm = $("confirm-password").value;
  const status = $("password-status");

  status.textContent = "";

  if (password.length < 6) {
    status.textContent = "La contraseña debe tener al menos 6 caracteres.";
    return;
  }

  if (password !== confirm) {
    status.textContent = "Las contraseñas no coinciden.";
    return;
  }

  try {
    await changePassword(password);

    $("new-password").value = "";
    $("confirm-password").value = "";

    status.textContent = "Contraseña actualizada correctamente.";

    toast("Contraseña actualizada.");

    showOnly("setup-panel");

  } catch (e) {
    status.textContent = e.code === "auth/requires-recent-login"
      ? "Por seguridad, cierra sesión y vuelve a iniciar sesión antes de cambiar la contraseña."
      : `No se pudo cambiar la contraseña: ${e.message}`;
  }
}

/* ============================================================
   ENTRADA A PARTIDAS
============================================================ */

async function joinGame() {
  $("setup-error").textContent = "";

  const game = cleanCode($("game-code").value);

  if (!game) {
    $("setup-error").textContent = "Introduce el código de partida.";
    return;
  }

  try {
    const s = await initializeFirebase();

    if (!s.user || s.user.isAnonymous || !state.uid || s.uid !== state.uid) {
      throw new Error("Debes iniciar sesión con tu cuenta de jugador.");
    }

    const profileSnap = await get(dbRef(`profiles/${s.uid}`));

    if (!profileSnap.exists() || profileSnap.val().active !== true) {
      throw new Error("Tu perfil no está aprobado o ha sido desactivado.");
    }

    const profile = profileSnap.val();

    if (profile.email?.toLowerCase() !== s.user.email?.toLowerCase()) {
      throw new Error("El correo de tu cuenta no coincide con el perfil aprobado.");
    }

    state.name = profile.nickname;

    const info = await get(dbRef(`games/${game}/info`));

    if (!info.exists() || info.val().status !== "active") {
      throw new Error("La partida no existe o está cerrada.");
    }

    const blue = await get(dbRef(`memberships/${s.uid}/${game}/blue`));
    const red = await get(dbRef(`memberships/${s.uid}/${game}/red`));

    if (blue.val() === true) {
      state.team = "blue";
    } else if (red.val() === true) {
      state.team = "red";
    } else {
      throw new Error(
        "El administrador todavía no te ha asignado un equipo para esta partida."
      );
    }

    state.game = game;

    await publishPresence();

    showOnly("game-panel");

    $("game-label").textContent =
      `Partida ${game} · ${state.team === "blue" ? "Azul" : "Rojo"}`;

    $("player-label").textContent = state.name;

    subscribeGame();
    startGps();

    toast("Has entrado en la partida.");

  } catch (e) {
    $("setup-error").textContent =
      e.message || "No se pudo entrar en la partida.";
  }
}

/* ============================================================
   PRESENCIA DE JUGADORES
============================================================ */

async function publishPresence() {
  const r = dbRef(`games/${state.game}/players/${state.uid}`);

  const disconnect = onDisconnect(r);

  await disconnect.update({
    online: false,
    lastSeen: serverTimestamp()
  });

  await set(r, {
    uid: state.uid,
    name: state.name,
    team: state.team,
    online: true,
    lastSeen: serverTimestamp()
  });
}

function subscribeGame() {
  state.unsubscribers.push(
    onValue(dbRef(`games/${state.game}/players`), snap => {
      const players = snap.val() || {};
      const visible = new Set();

      let count = 0;

      for (const [uid, p] of Object.entries(players)) {
        if (
          p &&
          Number.isFinite(p.lat) &&
          Number.isFinite(p.lng)
        ) {
          const id = `player-${uid}`;

          addOrUpdateMarker(id, p);
          visible.add(id);
          count++;
        }
      }

      for (const id of state.markers.keys()) {
        if (id.startsWith("player-") && !visible.has(id)) {
          removeMarker(id);
        }
      }

      $("member-count").textContent = String(count);
    })
  );

  state.unsubscribers.push(
    onValue(dbRef(`games/${state.game}/enemies`), snap => {
      const enemies = snap.val() || {};
      const now = Date.now();
      const visible = new Set();

      for (const [id, m] of Object.entries(enemies)) {
        const markerId = `enemy-${id}`;

        if (
          !m ||
          !Number.isFinite(m.expiresAt) ||
          m.expiresAt <= now
        ) {
          removeMarker(markerId);
          continue;
        }

        visible.add(markerId);

        addOrUpdateMarker(markerId, {
          ...m,
          kind: "enemy"
        });

        setTimeout(() => {
          if (Date.now() >= m.expiresAt) {
            removeMarker(markerId);
          }
        }, Math.max(0, m.expiresAt - now));
      }

      for (const id of state.markers.keys()) {
        if (id.startsWith("enemy-") && !visible.has(id)) {
          removeMarker(id);
        }
      }
    })
  );
}

/* ============================================================
   GPS
============================================================ */

function startGps() {
  if (!navigator.geolocation) {
    $("gps-status").textContent = "No disponible";
    return;
  }

  $("gps-status").textContent = "Solicitando permiso…";

  state.watchId = navigator.geolocation.watchPosition(
    async pos => {
      if (!state.game || !state.uid) return;

      const {
        latitude: lat,
        longitude: lng,
        accuracy
      } = pos.coords;

      state.currentLocation = { lat, lng };

      $("gps-status").textContent =
        `Activo · ±${Math.round(accuracy)} m`;

      $("last-position").textContent =
        new Date().toLocaleTimeString();

      addOrUpdateMarker(
        `player-${state.uid}`,
        {
          lat,
          lng,
          team: state.team,
          name: state.name
        },
        true
      );

      try {
        await update(
          dbRef(`games/${state.game}/players/${state.uid}`),
          {
            lat,
            lng,
            accuracy,
            online: true,
            lastSeen: serverTimestamp()
          }
        );
      } catch {
        $("gps-status").textContent = "Sin conexión";
      }
    },
    err => {
      $("gps-status").textContent =
        err.code === 1
          ? "Permiso denegado"
          : "Señal GPS no disponible";
    },
    {
      enableHighAccuracy: true,
      maximumAge: 5000,
      timeout: 15000
    }
  );
}

/* ============================================================
   MARCAS ENEMIGAS
============================================================ */

async function markEnemy(seconds) {
  if (!state.game || !state.uid) return;

  if (!state.mapClick && state.currentLocation) {
    state.mapClick = [
      state.currentLocation.lng,
      state.currentLocation.lat
    ];
  }

  if (!state.mapClick) {
    toast("Toca primero el mapa para elegir la ubicación.");
    return;
  }

  const id = crypto.randomUUID();
  const [lng, lat] = state.mapClick;

  try {
    await set(
      dbRef(`games/${state.game}/enemies/${id}`),
      {
        lat,
        lng,
        createdAt: serverTimestamp(),
        expiresAt: Date.now() + seconds * 1000,
        createdBy: state.uid,
        team: state.team
      }
    );

    state.mapClick = null;

    toast(`Marca enemiga compartida durante ${seconds} segundos.`);

  } catch {
    toast("No se pudo compartir la marca.");
  }
}

/* ============================================================
   MAPA
============================================================ */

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
          tiles: [
            "https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          ],
          tileSize: 256,
          attribution: "© OpenStreetMap contributors"
        }
      },
      layers: [
        {
          id: "osm",
          type: "raster",
          source: "osm"
        }
      ]
    }
  });

  state.map.addControl(
    new maplibregl.NavigationControl({
      visualizePitch: false
    }),
    "top-right"
  );

  state.map.on("load", () => {
    state.map.addSource("field-outline", {
      type: "geojson",
      data: {
        type: "Feature",
        geometry: {
          type: "Polygon",
          coordinates: [
            [...FIELD.polygon, FIELD.polygon[0]]
          ]
        },
        properties: {}
      }
    });

    state.map.addLayer({
      id: "field-fill",
      type: "fill",
      source: "field-outline",
      paint: {
        "fill-color": "#e6b84a",
        "fill-opacity": 0.12
      }
    });

    state.map.addLayer({
      id: "field-line",
      type: "line",
      source: "field-outline",
      paint: {
        "line-color": "#e6b84a",
        "line-width": 3,
        "line-dasharray": [2, 1]
      }
    });
  });

  state.map.on("click", e => {
    if (!state.game) return;

    state.mapClick = [
      e.lngLat.lng,
      e.lngLat.lat
    ];

    toast("Ubicación seleccionada. Elige 60 o 90 segundos.");
  });
}

function addOrUpdateMarker(id, data, own = false) {
  if (
    !data ||
    !Number.isFinite(data.lat) ||
    !Number.isFinite(data.lng)
  ) return;

  const color = data.kind === "enemy"
    ? "#ef4444"
    : data.team === "red"
      ? "#ef4444"
      : "#38a7ff";

  let marker = state.markers.get(id);

  if (!marker) {
    const node = document.createElement("div");

    node.className =
      `map-marker ${data.kind === "enemy" ? "enemy-marker" : "player-marker"}`;

    node.style.background = color;

    node.title = data.kind === "enemy"
      ? "Marca enemiga"
      : data.name || "Jugador";

    if (data.kind === "enemy") {
      node.textContent = "!";
    }

    marker = new maplibregl.Marker({
      element: node
    })
      .setLngLat([data.lng, data.lat])
      .addTo(state.map);

    state.markers.set(id, marker);

  } else {
    marker.setLngLat([data.lng, data.lat]);
  }
}

function removeMarker(id) {
  const marker = state.markers.get(id);

  if (marker) {
    marker.remove();
    state.markers.delete(id);
  }
}

function clearMarkers() {
  for (const marker of state.markers.values()) {
    marker.remove();
  }

  state.markers.clear();
}

/* ============================================================
   ADMINISTRADOR
============================================================ */

async function adminLogin() {
  $("admin-login-error").textContent = "";

  try {
    const a = await signInAdmin(
      $("admin-email").value.trim(),
      $("admin-password").value
    );

    if (a.uid !== ADMIN_UID) {
      await signOutCurrentUser();

      throw new Error("Esta cuenta no es el administrador autorizado.");
    }

    clearPlayerSession();

    state.uid = a.uid;
    state.email = a.email;
    state.db = a.db;

    $("admin-identity").textContent =
      `${a.email} · UID ${a.uid.slice(0, 8)}…`;

    showOnly("admin-panel");

    loadAdminLists();

    toast("Sesión de administrador iniciada.");

  } catch (e) {
    $("admin-login-error").textContent =
      e.message || "No se pudo iniciar sesión.";
  }
}

function loadAdminLists() {
  state.adminUnsubscribers.forEach(fn => fn());
  state.adminUnsubscribers = [];

  state.adminUnsubscribers.push(
    onValue(
      dbRef("registrationRequests"),
      snap => renderRequests(snap.val() || {}),
      error => {
        $("requests-list").textContent =
          `No se pudieron cargar las solicitudes: ${error.message}`;
      }
    )
  );

  state.adminUnsubscribers.push(
    onValue(
      dbRef("profiles"),
      snap => renderProfiles(snap.val() || {}),
      error => {
        $("players-list").textContent =
          `No se pudieron cargar los jugadores: ${error.message}`;
      }
    )
  );
}

/* ============================================================
   SOLICITUDES DE REGISTRO
============================================================ */

function renderRequests(items) {
  const entries = Object.entries(items)
    .filter(([, v]) => v?.status === "pending");

  $("requests-list").innerHTML = entries.length
    ? entries.map(([requestUid, request]) => `
      <div class="admin-list-item">
        <div>
          <strong>${esc(request.email)}</strong>
          <small>Solicitud ${esc(requestUid.slice(0, 12))}…</small>

          <label>
            Nombre de guerra
            <input
              id="nickname-${esc(requestUid)}"
              maxlength="24"
              placeholder="Ej. Carlos Pérez"
            />
          </label>

          <small>
            Primero crea la cuenta en Firebase Authentication
            con este correo y copia su UID.
          </small>
        </div>

        <button
          class="primary"
          type="button"
          data-approve="${esc(requestUid)}"
        >
          Aprobar
        </button>

        <button
          class="quiet"
          type="button"
          data-reject="${esc(requestUid)}"
        >
          Rechazar
        </button>
      </div>
    `).join("")
    : "No hay solicitudes pendientes.";

  $("requests-list")
    .querySelectorAll("[data-approve]")
    .forEach(button => {
      button.addEventListener("click", () => {
        const requestUid = button.dataset.approve;

        approvePlayer(requestUid, items[requestUid]);
      });
    });

  $("requests-list")
    .querySelectorAll("[data-reject]")
    .forEach(button => {
      button.addEventListener("click", () => {
        rejectPlayer(button.dataset.reject);
      });
    });
}

async function approvePlayer(requestUid, request) {
  const nickname = $(`nickname-${requestUid}`).value.trim();

  if (nickname.length < 2 || nickname.length > 24) {
    toast("Introduce un nombre de guerra de 2 a 24 caracteres.");
    return;
  }

  if (!request?.email || !validEmail(request.email)) {
    toast("La solicitud no contiene un correo válido.");
    return;
  }

  if (requestUid === ADMIN_UID) {
    toast("No puedes registrar al administrador como jugador.");
    return;
  }

  try {
    const requestSnap = await get(
      dbRef(`registrationRequests/${requestUid}`)
    );

    if (
      !requestSnap.exists() ||
      requestSnap.val().status !== "pending" ||
      requestSnap.val().email !== request.email
    ) {
      throw new Error("La solicitud ya no está pendiente.");
    }

    const existing = await get(
      dbRef(`profiles/${requestUid}`)
    );

    if (existing.exists()) {
      throw new Error("Este jugador ya tiene un perfil.");
    }

    await set(dbRef(`profiles/${requestUid}`), {
      email: request.email.toLowerCase(),
      nickname,
      active: true,
      createdAt: serverTimestamp(),
      approvedBy: state.uid
    });

    await remove(
      dbRef(`registrationRequests/${requestUid}`)
    );

    toast(`${nickname} aprobado correctamente.`);

  } catch (e) {
    toast(`No se pudo aprobar: ${e.message}`);
  }
}

/* ============================================================
   JUGADORES REGISTRADOS
============================================================ */

function renderProfiles(items) {
  const entries = Object.entries(items);

  $("players-list").innerHTML = entries.length
    ? entries.map(([uid, p]) => `
      <div class="admin-list-item">
        <div>
          <strong>${esc(p.nickname)}</strong>
          <small>${esc(p.email || "Sin correo")}</small>
          <small>
            UID ${esc(uid.slice(0, 12))}…
            · ${p.active ? "Activo" : "Desactivado"}
          </small>
        </div>

        <button
          class="quiet"
          type="button"
          data-toggle="${esc(uid)}"
          data-active="${p.active ? "1" : "0"}"
        >
          ${p.active ? "Desactivar" : "Reactivar"}
        </button>
      </div>
    `).join("")
    : "Todavía no hay jugadores aprobados.";

  $("assign-player").innerHTML =
    '<option value="">Selecciona jugador</option>' +
    entries
      .filter(([, p]) => p.active)
      .map(([uid, p]) => `
        <option value="${esc(uid)}">
          ${esc(p.nickname)}
        </option>
      `).join("");

  $("players-list")
    .querySelectorAll("[data-toggle]")
    .forEach(button => {
      button.addEventListener("click", () => {
        togglePlayer(
          button.dataset.toggle,
          button.dataset.active === "1"
        );
      });
    });
}

async function togglePlayer(uid, currentlyActive) {
  try {
    await update(dbRef(`profiles/${uid}`), {
      active: !currentlyActive
    });

    toast(
      currentlyActive
        ? "Jugador desactivado."
        : "Jugador reactivado."
    );

  } catch (e) {
    toast(`No se pudo cambiar el estado: ${e.message}`);
  }
}

/* ============================================================
   CREACIÓN DE PARTIDAS
============================================================ */

async function createGame() {
  const code = cleanCode($("new-game-code").value);

  $("create-game-status").textContent = "";

  if (!code) {
    $("create-game-status").textContent =
      "Introduce un código válido.";
    return;
  }

  try {
    const old = await get(dbRef(`games/${code}/info`));

    if (old.exists()) {
      throw new Error("Ese código ya existe.");
    }

    await set(dbRef(`games/${code}/info`), {
      code,
      status: "active",
      createdAt: serverTimestamp(),
      createdBy: state.uid
    });

    $("create-game-status").textContent =
      `Partida ${code} creada y abierta.`;

    $("assign-game-code").value = code;

    toast(`Partida ${code} creada.`);

  } catch (e) {
    $("create-game-status").textContent =
      `No se pudo crear: ${e.message}`;
  }
}

/* ============================================================
   ASIGNACIÓN DE EQUIPOS
============================================================ */

async function assignTeam() {
  const uid = $("assign-player").value;
  const game = cleanCode($("assign-game-code").value);
  const team = $("assign-team").value;

  $("assign-status").textContent = "";

  if (!uid || !game) {
    $("assign-status").textContent =
      "Selecciona jugador e introduce el código de partida.";
    return;
  }

  try {
    const [profile, info] = await Promise.all([
      get(dbRef(`profiles/${uid}`)),
      get(dbRef(`games/${game}/info`))
    ]);

    if (!profile.exists() || profile.val().active !== true) {
      throw new Error("El jugador no está activo.");
    }

    if (!info.exists() || info.val().status !== "active") {
      throw new Error("La partida no existe o está cerrada.");
    }

    await set(dbRef(`memberships/${uid}/${game}`), {
      [team]: true
    });

    $("assign-status").textContent =
      `${profile.val().nickname} asignado a ${
        team === "blue" ? "Azul" : "Rojo"
      } en ${game}.`;

    toast("Equipo guardado.");

  } catch (e) {
    $("assign-status").textContent =
      `No se pudo asignar: ${e.message}`;
  }
}

/* ============================================================
   SALIR DE PARTIDA
============================================================ */

async function leaveGame() {
  const game = state.game;
  const uid = state.uid;

  if (state.watchId !== null) {
    navigator.geolocation.clearWatch(state.watchId);
    state.watchId = null;
  }

  state.unsubscribers.forEach(fn => fn());
  state.unsubscribers = [];

  if (uid && game) {
    try {
      await update(
        dbRef(`games/${game}/players/${uid}`),
        {
          online: false,
          lastSeen: serverTimestamp()
        }
      );

      await onDisconnect(
        dbRef(`games/${game}/players/${uid}`)
      ).cancel();

    } catch {
      // La salida local continúa aunque falle la conexión.
    }
  }

  state.game = "";
  state.team = "";
  state.currentLocation = null;
  state.mapClick = null;

  clearMarkers();

  $("member-count").textContent = "0";
  $("gps-status").textContent = "Esperando";
  $("last-position").textContent = "Sin datos";

  showOnly("setup-panel");

  toast("Has salido de la partida.");
}

/* ============================================================
   CERRAR ADMINISTRACIÓN
============================================================ */

async function adminLogout() {
  try {
    await signOutCurrentUser();
  } catch (e) {
    toast(`No se pudo cerrar sesión: ${e.message}`);
    return;
  }

  state.adminUnsubscribers.forEach(fn => fn());
  state.adminUnsubscribers = [];

  clearPlayerSession();

  $("admin-password").value = "";

  showOnly("setup-panel");

  toast("Sesión de administrador cerrada.");
}

/* ============================================================
   MAPAS OFFLINE
============================================================ */

async function installOfflineMap(e) {
  const file = e.target.files?.[0];

  if (!file) return;

  try {
    const buffer = await file.arrayBuffer();

    await new Promise((resolve, reject) => {
      const tx = indexedDB.open("squadmap-offline", 1);

      tx.onupgradeneeded = () => {
        const database = tx.result;

        if (!database.objectStoreNames.contains("maps")) {
          database.createObjectStore("maps");
        }
      };

      tx.onerror = () => reject(tx.error);

      tx.onsuccess = () => {
        const database = tx.result;

        const transaction = database.transaction(
          "maps",
          "readwrite"
        );

        transaction.objectStore("maps").put(
          buffer,
          "campo1"
        );

        transaction.oncomplete = () => {
          database.close();
          resolve();
        };

        transaction.onerror = () => reject(transaction.error);
      };
    });

    $("offline-map-status").textContent =
      `Mapa guardado: ${file.name} (${(file.size / 1048576).toFixed(1)} MB)`;

    toast("Archivo guardado en este dispositivo.");

  } catch {
    toast("No se pudo guardar el archivo.");
  }
}
/* ============================================================
   RESTAURACIÓN AUTOMÁTICA DE SESIONES
============================================================ */

async function restoreSession() {
  try {
    const session = await initializeFirebase();

    if (!session.user || session.user.isAnonymous) {
      clearPlayerSession();
      return;
    }

    state.db = session.db;

    // Restaurar sesión del administrador
    if (session.uid === ADMIN_UID) {
      clearPlayerSession();

      state.uid = session.uid;
      state.email = session.user.email || "";

      $("admin-identity").textContent =
        `${state.email} · UID ${state.uid.slice(0, 8)}…`;

      showOnly("admin-panel");
      loadAdminLists();

      return;
    }

    // Restaurar sesión de jugador
    const profileSnap = await get(
      dbRef(`profiles/${session.uid}`)
    );

    if (
      !profileSnap.exists() ||
      profileSnap.val().active !== true
    ) {
      await signOutCurrentUser();
      clearPlayerSession();
      return;
    }

    const profile = profileSnap.val();

    if (
      !profile.nickname ||
      !profile.email ||
      profile.email.toLowerCase() !==
        session.user.email?.toLowerCase()
    ) {
      await signOutCurrentUser();
      clearPlayerSession();
      return;
    }

    state.uid = session.uid;
    state.email = session.user.email;

    $("player-email").value = state.email;

    showPlayerSession(profile);

    showOnly("setup-panel");

  } catch (e) {
    console.error("Error restaurando sesión:", e);

    $("player-login-status").textContent =
      "No se pudo comprobar la sesión. Revisa tu conexión.";
  }
}

/* ============================================================
   EVENTOS
============================================================ */

makeMap();

// Registro
$("register-btn").addEventListener("click", registerPlayer);

$("show-register-btn").addEventListener("click", () => {
  $("register-status").textContent = "";
  showOnly("register-panel");
});

$("back-from-register-btn").addEventListener("click", () => {
  showOnly("setup-panel");
});

// Jugadores
$("player-login-btn").addEventListener("click", playerLogin);
$("player-logout-btn").addEventListener("click", playerLogout);
$("forgot-password-btn").addEventListener("click", forgotPassword);
$("join-btn").addEventListener("click", joinGame);

$("player-password").addEventListener("keydown", e => {
  if (e.key === "Enter") playerLogin();
});

// Contraseña
$("change-password-btn").addEventListener("click", () => {
  $("password-status").textContent = "";
  showOnly("password-panel");
});

$("save-password-btn").addEventListener("click", savePassword);

$("back-from-password-btn").addEventListener("click", () => {
  showOnly("setup-panel");
});

// Administrador
$("show-admin-btn").addEventListener("click", () => {
  showOnly("admin-login-panel");
});

$("back-to-player-btn").addEventListener("click", () => {
  showOnly("setup-panel");
});

$("admin-login-btn").addEventListener("click", adminLogin);
$("admin-logout-btn").addEventListener("click", adminLogout);

$("admin-password").addEventListener("keydown", e => {
  if (e.key === "Enter") adminLogin();
});

// Partidas
$("create-game-btn").addEventListener("click", createGame);
$("assign-team-btn").addEventListener("click", assignTeam);
$("leave-btn").addEventListener("click", leaveGame);

// Marcas enemigas
$("enemy-60-btn").addEventListener("click", () => markEnemy(60));
$("enemy-90-btn").addEventListener("click", () => markEnemy(90));

// GPS
$("locate-btn").addEventListener("click", () => {
  if (state.currentLocation) {
    state.map.flyTo({
      center: [
        state.currentLocation.lng,
        state.currentLocation.lat
      ],
      zoom: 18
    });
  } else {
    toast("Esperando posición GPS.");
  }
});

// PMTiles
$("pmtiles-file").addEventListener("change", installOfflineMap);

// Service Worker
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./service-worker.js")
      .catch(() => {});
  });
}
// Recuperar la sesión existente al abrir SquadMap
restoreSession();
