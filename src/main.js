import maplibregl from "maplibre-gl";
import { PMTiles, Protocol } from "pmtiles";
import { FIELD } from "./field.js";
import { initializeFirebase, signInAdmin, signOutCurrentUser, dbRef, ref, set, update, onValue, onDisconnect, serverTimestamp, remove } from "./firebase.js";
import { firebaseConfig } from "./firebase-config.js";
import "./style.css";

const $ = (id) => document.getElementById(id);
const state = { map: null, db: null, uid: null, game: "", team: "", name: "", watchId: null,
  ownMarker: null, markers: new Map(), currentLocation: null, mapClick: null, unsubscribers: [], offline: false };
let toastTimer;
function toast(message) { const el=$("toast"); el.textContent=message; el.classList.add("show"); clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove("show"),3200); }
function setConnection(online) { $("connection-pill").textContent=online?"Conectado":"Sin conexión"; $("connection-pill").className=`pill ${online?"online":"offline"}`; }
window.addEventListener("online",()=>setConnection(true));
window.addEventListener("offline",()=>setConnection(false));
setConnection(navigator.onLine);

function showGame() { $("setup-panel").classList.add("hidden"); $("game-panel").classList.remove("hidden"); }
function showSetup() { $("game-panel").classList.add("hidden"); $("setup-panel").classList.remove("hidden"); }


function showOnly(panelId) {
  ["setup-panel", "game-panel", "admin-login-panel", "admin-panel"].forEach(id => $(id).classList.toggle("hidden", id !== panelId));
}
async function adminLogin() {
  $("admin-login-error").textContent = "";
  const email = $("admin-email").value.trim();
  const password = $("admin-password").value;
  if (!email || !password) { $("admin-login-error").textContent = "Introduce el correo y la contraseña."; return; }
  $("admin-login-btn").disabled = true;
  try {
    const admin = await signInAdmin(email, password);
    state.uid = admin.uid;
    $("admin-identity").textContent = `${admin.email} · UID ${admin.uid.slice(0, 8)}…`;
    showOnly("admin-panel");
    toast("Sesión de administrador iniciada.");
  } catch (e) {
    $("admin-login-error").textContent = e.code === "auth/invalid-credential" ? "Correo o contraseña incorrectos." : (e.message || "No se pudo iniciar sesión.");
  } finally { $("admin-login-btn").disabled = false; }
}
async function createGame() {
  const code = $("new-game-code").value.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  $("create-game-status").textContent = "";
  if (!code) { $("create-game-status").textContent = "Introduce un código válido."; return; }
  try {
    await set(dbRef(`games/${code}/info`), { code, status: "waiting", createdAt: serverTimestamp(), createdBy: state.uid });
    $("create-game-status").textContent = `Partida ${code} creada.`;
    $("member-game-code").value = code;
    toast(`Partida ${code} creada.`);
  } catch (e) { $("create-game-status").textContent = `No se pudo crear. ${e.message || "Comprueba las reglas de Firebase."}`; }
}
async function authorizePlayer() {
  const uid = $("member-uid").value.trim();
  const code = $("member-game-code").value.trim().toUpperCase();
  const team = $("member-team").value;
  $("authorize-status").textContent = "";
  if (!uid || !code) { $("authorize-status").textContent = "Introduce el UID y el código de partida."; return; }
  if (!/^[A-Za-z0-9_-]+$/.test(code) || uid.includes("/")) { $("authorize-status").textContent = "El UID o el código no tienen un formato válido."; return; }
  try {
    await set(dbRef(`memberships/${uid}/${code}/${team}`), true);
    $("authorize-status").textContent = `Jugador autorizado en ${code} · ${team === "blue" ? "Azul" : "Rojo"}.`;
    $("member-uid").value = "";
    toast("Autorización guardada.");
  } catch (e) { $("authorize-status").textContent = `No se pudo autorizar. ${e.message || "Comprueba las reglas de Firebase."}`; }
}
async function adminLogout() {
  try { await signOutCurrentUser(); } catch {}
  state.uid = null;
  $("admin-password").value = "";
  showOnly("setup-panel");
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
          attribution: "© OpenStreetMap contributors"
        }
      },
      layers: [{ id: "osm", type: "raster", source: "osm" }]
    }
  });
  state.map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), "top-right");
  state.map.on("load", () => {
    state.map.addSource("field-outline", { type:"geojson", data:{type:"Feature",geometry:{type:"Polygon",coordinates:[[...FIELD.polygon,FIELD.polygon[0]]]},properties:{}}});
    state.map.addLayer({id:"field-fill",type:"fill",source:"field-outline",paint:{"fill-color":"#e6b84a","fill-opacity":0.12}});
    state.map.addLayer({id:"field-line",type:"line",source:"field-outline",paint:{"line-color":"#e6b84a","line-width":3,"line-dasharray":[2,1]}});
  });
  state.map.on("click", e => { state.mapClick=[e.lngLat.lng,e.lngLat.lat]; toast("Ubicación seleccionada. Elige 60 o 90 segundos."); });
}
makeMap();

function addOrUpdateMarker(id, data, own=false) {
  if (!data || !Number.isFinite(data.lat) || !Number.isFinite(data.lng)) return;
  const color = data.kind === "enemy" ? "#ef4444" : (data.team === "red" ? "#ef4444" : "#38a7ff");
  let marker = state.markers.get(id);
  const node = document.createElement("div");
  node.className = `map-marker ${data.kind === "enemy" ? "enemy-marker" : "player-marker"}`;
  node.style.background = color;
  node.title = data.kind === "enemy" ? "Marca enemiga" : (data.name || "Jugador");
  if (data.kind === "enemy") node.textContent = "!";
  if (!marker) {
    marker = new maplibregl.Marker({element:node}).setLngLat([data.lng,data.lat]).addTo(state.map);
    state.markers.set(id, marker);
  } else marker.setLngLat([data.lng,data.lat]);
  if (own) state.ownMarker=marker;
}
function removeMarker(id) { const m=state.markers.get(id); if(m){m.remove();state.markers.delete(id);} }

async function joinGame() {
  const name=$("player-name").value.trim(), game=$("game-code").value.trim().toUpperCase(), team=$("team-id").value;
  $("setup-error").textContent="";
  if (!name || !game) { $("setup-error").textContent="Introduce tu nombre y el código de partida."; return; }
  try {
    const session=await initializeFirebase();
    state.uid=session.uid; state.db=session.db; state.game=game; state.team=team; state.name=name;
    const membershipPath=`memberships/${state.uid}/${game}/${team}`;
    // Las reglas Firebase validan que esta membresía exista y esté autorizada.
    // El organizador debe provisionarla en la consola antes de que el jugador entre.
    const { get } = await import("firebase/database");
    const membership = await get(dbRef(membershipPath));
    if (!membership.exists() || membership.val() !== true) throw new Error("Este usuario aún no está autorizado para esa partida/equipo. El organizador debe habilitar su UID.");
    showGame();
    $("game-label").textContent=`Partida ${game} · ${team==="blue"?"Azul":"Rojo"}`;
    $("player-label").textContent=`${name} · ${state.uid.slice(0,7)}`;
    await publishPresence();
    subscribeGame();
    startGps();
    toast("Has entrado en la partida.");
  } catch(e) { $("setup-error").textContent=e.message || "No se pudo conectar con Firebase."; }
}
async function publishPresence() {
  const path=`games/${state.game}/players/${state.uid}`;
  const playerRef=dbRef(path);
  await set(playerRef,{uid:state.uid,name:state.name,team:state.team,online:true,lastSeen:serverTimestamp()});
  onDisconnect(playerRef).update({online:false,lastSeen:serverTimestamp()});
}
function subscribeGame() {
  const playersPath=`games/${state.game}/players`;
  state.unsubscribers.push(onValue(dbRef(playersPath), snap=>{
    const players=snap.val()||{}; let count=0;
    for(const [uid,p] of Object.entries(players)) {
      if(uid===state.uid) continue;
      if(p.lat && p.lng) { addOrUpdateMarker(`player-${uid}`,p); count++; }
    }
    $("member-count").textContent=String(count+1);
  }));
  state.unsubscribers.push(onValue(dbRef(`games/${state.game}/enemies`),snap=>{
    const enemies=snap.val()||{}, now=Date.now();
    for(const [id,m] of Object.entries(enemies)) {
      if(!m || !Number.isFinite(m.expiresAt) || m.expiresAt<=now) { removeMarker(`enemy-${id}`); continue; }
      addOrUpdateMarker(`enemy-${id}`,{...m,kind:"enemy"});
      const remaining=m.expiresAt-now;
      setTimeout(()=>{ if(Date.now()>=m.expiresAt) removeMarker(`enemy-${id}`); },Math.max(0,remaining));
    }
  }));
}
function startGps() {
  if(!("geolocation" in navigator)){ $("gps-status").textContent="No disponible"; return; }
  $("gps-status").textContent="Solicitando permiso…";
  state.watchId=navigator.geolocation.watchPosition(async pos=>{
    const {latitude:lat,longitude:lng,accuracy}=pos.coords;
    state.currentLocation={lat,lng};
    $("gps-status").textContent=`Activo · ±${Math.round(accuracy)} m`;
    $("last-position").textContent=new Date().toLocaleTimeString();
    addOrUpdateMarker(`player-${state.uid}`,{lat,lng,team:state.team,name:state.name},true);
    try { await update(dbRef(`games/${state.game}/players/${state.uid}`),{lat,lng,accuracy,online:true,lastSeen:serverTimestamp()}); }
    catch { $("gps-status").textContent="Sin conexión"; }
  },err=>{ $("gps-status").textContent=err.code===1?"Permiso denegado":"Señal GPS no disponible"; },{enableHighAccuracy:true,maximumAge:5000,timeout:15000});
}
async function markEnemy(seconds) {
  if(!state.mapClick && state.currentLocation) state.mapClick=[state.currentLocation.lng,state.currentLocation.lat];
  if(!state.mapClick){toast("Toca primero el mapa para elegir la ubicación.");return;}
  const id=crypto.randomUUID();
  const [lng,lat]=state.mapClick;
  try {
    await set(dbRef(`games/${state.game}/enemies/${id}`),{lat,lng,createdAt:serverTimestamp(),expiresAt:Date.now()+seconds*1000,createdBy:state.uid,team:state.team});
    state.mapClick=null; toast(`Marca enemiga compartida durante ${seconds} segundos.`);
  } catch(e) { toast("No se pudo compartir la marca. Comprueba la conexión."); }
}
$("join-btn").addEventListener("click",joinGame);
$("show-admin-btn").addEventListener("click",()=>showOnly("admin-login-panel"));
$("back-to-player-btn").addEventListener("click",()=>showOnly("setup-panel"));
$("admin-login-btn").addEventListener("click",adminLogin);
$("create-game-btn").addEventListener("click",createGame);
$("authorize-player-btn").addEventListener("click",authorizePlayer);
$("admin-logout-btn").addEventListener("click",adminLogout);
$("admin-password").addEventListener("keydown",e=>{if(e.key==="Enter")adminLogin();});
$("enemy-60-btn").addEventListener("click",()=>markEnemy(60));
$("enemy-90-btn").addEventListener("click",()=>markEnemy(90));
$("locate-btn").addEventListener("click",()=>{if(state.currentLocation)state.map.flyTo({center:[state.currentLocation.lng,state.currentLocation.lat],zoom:18});else toast("Esperando posición GPS.");});
$("leave-btn").addEventListener("click",async()=>{
  if(state.watchId!==null) navigator.geolocation.clearWatch(state.watchId);
  state.unsubscribers.forEach(fn=>fn()); state.unsubscribers=[];
  if(state.uid && state.game) try{await update(dbRef(`games/${state.game}/players/${state.uid}`),{online:false,lastSeen:serverTimestamp()});}catch{}
  showSetup(); toast("Has salido de la vista de partida.");
});
$("pmtiles-file").addEventListener("change",async e=>{
  const file=e.target.files?.[0]; if(!file)return;
  try {
    const buffer=await file.arrayBuffer();
    await new Promise((resolve,reject)=>{
      const tx=indexedDB.open("squadmap-offline",1);
      tx.onupgradeneeded=()=>tx.result.createObjectStore("maps");
      tx.onerror=()=>reject(tx.error);
      tx.onsuccess=()=>{const db=tx.result, t=db.transaction("maps","readwrite");t.objectStore("maps").put(buffer,"campo1");t.oncomplete=()=>{db.close();resolve();};t.onerror=()=>reject(t.error);};
    });
    $("offline-map-status").textContent=`Mapa guardado: ${file.name} (${(file.size/1048576).toFixed(1)} MB)`;
    toast("Archivo guardado en este dispositivo. La conexión offline se activará en la siguiente fase de integración.");
  } catch(err){toast("No se pudo guardar el archivo en este dispositivo.");}
});
if ("serviceWorker" in navigator) window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(()=>{}));
