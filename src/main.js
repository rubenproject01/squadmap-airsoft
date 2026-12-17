import maplibregl from "maplibre-gl";
import { PMTiles, Protocol } from "pmtiles";
import { FIELD } from "./field.js";
import { initializeFirebase, signInAdmin, signOutCurrentUser, dbRef, set, update, onValue, onDisconnect, serverTimestamp, remove, get } from "./firebase.js";
import "./style.css";

const ADMIN_UID = "iEnHEWE4qNd7yFYEnJV9seoeQpp2";
const $ = id => document.getElementById(id);
const state = {map:null,db:null,uid:null,game:"",team:"",name:"",watchId:null,currentLocation:null,mapClick:null,unsubscribers:[],markers:new Map()};
let toastTimer;
function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),3200);}
function setConnection(online){$("connection-pill").textContent=online?"Conectado":"Sin conexión";$("connection-pill").className=`pill ${online?"online":"offline"}`;}
window.addEventListener("online",()=>setConnection(true));window.addEventListener("offline",()=>setConnection(false));setConnection(navigator.onLine);
function showOnly(id){["setup-panel","game-panel","admin-login-panel","admin-panel"].forEach(x=>$(x).classList.toggle("hidden",x!==id));}
function cleanCode(v){return v.trim().toUpperCase().replace(/[^A-Z0-9_-]/g,"");}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}

async function registerPlayer(){
 $("register-status").textContent=""; const name=$("player-name").value.trim();
 if(name.length<2){$("register-status").textContent="Escribe un nombre de jugador (mínimo 2 caracteres).";return;}
 try{
  const s=await initializeFirebase();state.uid=s.uid;state.db=s.db;
  const profile=await get(dbRef(`profiles/${state.uid}`));
  if(profile.exists()&&profile.val().active===true){$("register-status").textContent=`Perfil aprobado: ${profile.val().nickname}. Ya puedes introducir un código de partida.`;localStorage.setItem("squadmap-name",profile.val().nickname);return;}
  const existing=await get(dbRef(`registrationRequests/${state.uid}`));
  if(existing.exists()){$("register-status").textContent="Tu solicitud ya está pendiente de aprobación.";return;}
  await set(dbRef(`registrationRequests/${state.uid}`),{nickname:name,status:"pending",requestedAt:serverTimestamp()});
  $("register-status").textContent="Solicitud enviada. El administrador debe aprobar tu perfil antes de entrar.";
  localStorage.setItem("squadmap-name",name);
 }catch(e){$("register-status").textContent=`No se pudo enviar la solicitud: ${e.message}`;}
}
async function joinGame(){
 $("setup-error").textContent="";const game=cleanCode($("game-code").value);
 if(!game){$("setup-error").textContent="Introduce el código de partida.";return;}
 try{
  const s=await initializeFirebase();state.uid=s.uid;state.db=s.db;
  const profileSnap=await get(dbRef(`profiles/${state.uid}`));
  if(!profileSnap.exists()||profileSnap.val().active!==true)throw new Error("Tu perfil todavía no está aprobado. Solicita el registro y espera al administrador.");
  const profile=profileSnap.val();state.name=profile.nickname;
  const info=await get(dbRef(`games/${game}/info`));
  if(!info.exists()||info.val().status!=="active")throw new Error("La partida no existe o está cerrada.");
  const blue=await get(dbRef(`memberships/${state.uid}/${game}/blue`));
  const red=await get(dbRef(`memberships/${state.uid}/${game}/red`));
  if(blue.val()===true)state.team="blue";else if(red.val()===true)state.team="red";else throw new Error("Estás registrado, pero el administrador todavía no te ha asignado un equipo para esta partida.");
  state.game=game;
  showOnly("game-panel");$("game-label").textContent=`Partida ${game} · ${state.team==="blue"?"Azul":"Rojo"}`;$("player-label").textContent=`${state.name} · ${state.uid.slice(0,7)}`;
  await publishPresence();subscribeGame();startGps();toast("Has entrado en la partida.");
 }catch(e){$("setup-error").textContent=e.message||"No se pudo entrar en la partida.";}
}
async function publishPresence(){
 const r=dbRef(`games/${state.game}/players/${state.uid}`);
 await set(r,{uid:state.uid,name:state.name,team:state.team,online:true,lastSeen:serverTimestamp()});
 onDisconnect(r).update({online:false,lastSeen:serverTimestamp()});
}
function subscribeGame(){
 state.unsubscribers.push(onValue(dbRef(`games/${state.game}/players`),snap=>{
  const players=snap.val()||{};let count=0;for(const [uid,p] of Object.entries(players)){if(p.lat&&p.lng){addOrUpdateMarker(`player-${uid}`,p);count++;}}$("member-count").textContent=String(count);
 }));
 state.unsubscribers.push(onValue(dbRef(`games/${state.game}/enemies`),snap=>{
  const enemies=snap.val()||{},now=Date.now();for(const [id,m] of Object.entries(enemies)){if(!m||!Number.isFinite(m.expiresAt)||m.expiresAt<=now){removeMarker(`enemy-${id}`);continue;}addOrUpdateMarker(`enemy-${id}`,{...m,kind:"enemy"});setTimeout(()=>{if(Date.now()>=m.expiresAt)removeMarker(`enemy-${id}`);},Math.max(0,m.expiresAt-now));}
 }));
}
function startGps(){
 if(!navigator.geolocation){$("gps-status").textContent="No disponible";return;}
 $("gps-status").textContent="Solicitando permiso…";
 state.watchId=navigator.geolocation.watchPosition(async pos=>{
  const {latitude:lat,longitude:lng,accuracy}=pos.coords;state.currentLocation={lat,lng};$("gps-status").textContent=`Activo · ±${Math.round(accuracy)} m`;$("last-position").textContent=new Date().toLocaleTimeString();
  addOrUpdateMarker(`player-${state.uid}`,{lat,lng,team:state.team,name:state.name},true);
  try{await update(dbRef(`games/${state.game}/players/${state.uid}`),{lat,lng,accuracy,online:true,lastSeen:serverTimestamp()});}catch{$("gps-status").textContent="Sin conexión";}
 },err=>{$("gps-status").textContent=err.code===1?"Permiso denegado":"Señal GPS no disponible";},{enableHighAccuracy:true,maximumAge:5000,timeout:15000});
}
async function markEnemy(seconds){
 if(!state.mapClick&&state.currentLocation)state.mapClick=[state.currentLocation.lng,state.currentLocation.lat];if(!state.mapClick){toast("Toca primero el mapa para elegir la ubicación.");return;}
 const id=crypto.randomUUID(),[lng,lat]=state.mapClick;
 try{await set(dbRef(`games/${state.game}/enemies/${id}`),{lat,lng,createdAt:serverTimestamp(),expiresAt:Date.now()+seconds*1000,createdBy:state.uid,team:state.team});state.mapClick=null;toast(`Marca enemiga compartida durante ${seconds} segundos.`);}catch{toast("No se pudo compartir la marca.");}
}
function makeMap(){
 const protocol=new Protocol();maplibregl.addProtocol("pmtiles",protocol.tile);
 state.map=new maplibregl.Map({container:"map",center:FIELD.center,zoom:16,minZoom:10,maxZoom:19,style:{version:8,sources:{osm:{type:"raster",tiles:["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],tileSize:256,attribution:"© OpenStreetMap contributors"}},layers:[{id:"osm",type:"raster",source:"osm"}]}});
 state.map.addControl(new maplibregl.NavigationControl({visualizePitch:false}),"top-right");
 state.map.on("load",()=>{state.map.addSource("field-outline",{type:"geojson",data:{type:"Feature",geometry:{type:"Polygon",coordinates:[[...FIELD.polygon,FIELD.polygon[0]]]},properties:{}}});state.map.addLayer({id:"field-fill",type:"fill",source:"field-outline",paint:{"fill-color":"#e6b84a","fill-opacity":0.12}});state.map.addLayer({id:"field-line",type:"line",source:"field-outline",paint:{"line-color":"#e6b84a","line-width":3,"line-dasharray":[2,1]}});});
 state.map.on("click",e=>{state.mapClick=[e.lngLat.lng,e.lngLat.lat];toast("Ubicación seleccionada. Elige 60 o 90 segundos.");});
}
function addOrUpdateMarker(id,data,own=false){
 if(!data||!Number.isFinite(data.lat)||!Number.isFinite(data.lng))return;
 const color=data.kind==="enemy"?"#ef4444":(data.team==="red"?"#ef4444":"#38a7ff");let marker=state.markers.get(id);
 if(!marker){const node=document.createElement("div");node.className=`map-marker ${data.kind==="enemy"?"enemy-marker":"player-marker"}`;node.style.background=color;node.title=data.kind==="enemy"?"Marca enemiga":(data.name||"Jugador");if(data.kind==="enemy")node.textContent="!";marker=new maplibregl.Marker({element:node}).setLngLat([data.lng,data.lat]).addTo(state.map);state.markers.set(id,marker);}else marker.setLngLat([data.lng,data.lat]);}
function removeMarker(id){const m=state.markers.get(id);if(m){m.remove();state.markers.delete(id);}}
async function adminLogin(){
 $("admin-login-error").textContent="";try{const a=await signInAdmin($("admin-email").value.trim(),$("admin-password").value);if(a.uid!==ADMIN_UID){await signOutCurrentUser();throw new Error("Esta cuenta no es el administrador autorizado en las reglas.");}
 state.uid=a.uid;$("admin-identity").textContent=`${a.email} · UID ${a.uid.slice(0,8)}…`;showOnly("admin-panel");loadAdminLists();toast("Sesión de administrador iniciada.");
 }catch(e){$("admin-login-error").textContent=e.message||"No se pudo iniciar sesión.";}
}
function loadAdminLists(){
 onValue(dbRef("registrationRequests"),snap=>renderRequests(snap.val()||{}));
 onValue(dbRef("profiles"),snap=>renderProfiles(snap.val()||{}));
}
function renderRequests(items){
 const entries=Object.entries(items).filter(([,v])=>v?.status==="pending");
 $("requests-list").innerHTML=entries.length?entries.map(([uid,v])=>`<div class="admin-list-item"><div><strong>${esc(v.nickname)}</strong><small>UID ${esc(uid.slice(0,12))}…</small></div><button class="primary" data-approve="${esc(uid)}">Aprobar</button></div>`).join(""):"No hay solicitudes pendientes.";
 $("requests-list").querySelectorAll("[data-approve]").forEach(b=>b.addEventListener("click",()=>approvePlayer(b.dataset.approve,items[b.dataset.approve])));
}
function renderProfiles(items){
 const entries=Object.entries(items);$("players-list").innerHTML=entries.length?entries.map(([uid,p])=>`<div class="admin-list-item"><div><strong>${esc(p.nickname)}</strong><small>${esc(uid.slice(0,12))}… · ${p.active?"Activo":"Desactivado"}</small></div><button class="quiet" data-toggle="${esc(uid)}" data-active="${p.active?"1":"0"}">${p.active?"Desactivar":"Reactivar"}</button></div>`).join(""):"Todavía no hay jugadores aprobados.";
 $("assign-player").innerHTML='<option value="">Selecciona jugador</option>'+entries.filter(([,p])=>p.active).map(([uid,p])=>`<option value="${esc(uid)}">${esc(p.nickname)}</option>`).join("");
 $("players-list").querySelectorAll("[data-toggle]").forEach(b=>b.addEventListener("click",()=>togglePlayer(b.dataset.toggle,b.dataset.active==="1")));
}
async function approvePlayer(uid,request){
 try{await set(dbRef(`profiles/${uid}`),{nickname:request.nickname,active:true,createdAt:serverTimestamp(),approvedBy:state.uid});await remove(dbRef(`registrationRequests/${uid}`));toast(`${request.nickname} aprobado.`);}catch(e){toast(`No se pudo aprobar: ${e.message}`);}
}
async function togglePlayer(uid,currentlyActive){
 try{await update(dbRef(`profiles/${uid}`),{active:!currentlyActive});toast(currentlyActive?"Jugador desactivado.":"Jugador reactivado.");}catch(e){toast(`No se pudo cambiar el estado: ${e.message}`);}
}
async function createGame(){
 const code=cleanCode($("new-game-code").value);$("create-game-status").textContent="";
 if(!code){$("create-game-status").textContent="Introduce un código válido.";return;}
 try{const old=await get(dbRef(`games/${code}/info`));if(old.exists())throw new Error("Ese código ya existe.");await set(dbRef(`games/${code}/info`),{code,status:"active",createdAt:serverTimestamp(),createdBy:state.uid});$("create-game-status").textContent=`Partida ${code} creada y abierta.`;$("assign-game-code").value=code;toast(`Partida ${code} creada.`);}catch(e){$("create-game-status").textContent=`No se pudo crear: ${e.message}`;}
}
async function assignTeam(){
 const uid=$("assign-player").value,game=cleanCode($("assign-game-code").value),team=$("assign-team").value;$("assign-status").textContent="";
 if(!uid||!game){$("assign-status").textContent="Selecciona jugador e introduce el código de partida.";return;}
 try{const [profile,info]=await Promise.all([get(dbRef(`profiles/${uid}`)),get(dbRef(`games/${game}/info`))]);if(!profile.exists()||profile.val().active!==true)throw new Error("El jugador no está activo.");if(!info.exists()||info.val().status!=="active")throw new Error("La partida no existe o está cerrada.");
 await remove(dbRef(`memberships/${uid}/${game}`));await set(dbRef(`memberships/${uid}/${game}/${team}`),true);$("assign-status").textContent=`${profile.val().nickname} asignado a ${team==="blue"?"Azul":"Rojo"} en ${game}.`;toast("Equipo guardado.");}catch(e){$("assign-status").textContent=`No se pudo asignar: ${e.message}`;}
}
async function adminLogout(){try{await signOutCurrentUser();}catch{}state.uid=null;$("admin-password").value="";showOnly("setup-panel");}
makeMap();
$("player-name").value=localStorage.getItem("squadmap-name")||"";
$("register-btn").addEventListener("click",registerPlayer);$("join-btn").addEventListener("click",joinGame);
$("show-admin-btn").addEventListener("click",()=>showOnly("admin-login-panel"));$("back-to-player-btn").addEventListener("click",()=>showOnly("setup-panel"));
$("admin-login-btn").addEventListener("click",adminLogin);$("admin-logout-btn").addEventListener("click",adminLogout);
$("create-game-btn").addEventListener("click",createGame);$("assign-team-btn").addEventListener("click",assignTeam);
$("admin-password").addEventListener("keydown",e=>{if(e.key==="Enter")adminLogin();});
$("enemy-60-btn").addEventListener("click",()=>markEnemy(60));$("enemy-90-btn").addEventListener("click",()=>markEnemy(90));
$("locate-btn").addEventListener("click",()=>{if(state.currentLocation)state.map.flyTo({center:[state.currentLocation.lng,state.currentLocation.lat],zoom:18});else toast("Esperando posición GPS.");});
$("leave-btn").addEventListener("click",async()=>{if(state.watchId!==null)navigator.geolocation.clearWatch(state.watchId);state.unsubscribers.forEach(fn=>fn());state.unsubscribers=[];if(state.uid&&state.game)try{await update(dbRef(`games/${state.game}/players/${state.uid}`),{online:false,lastSeen:serverTimestamp()});}catch{}state.game="";showOnly("setup-panel");toast("Has salido de la partida.");});
$("pmtiles-file").addEventListener("change",async e=>{const file=e.target.files?.[0];if(!file)return;try{const buffer=await file.arrayBuffer();await new Promise((resolve,reject)=>{const tx=indexedDB.open("squadmap-offline",1);tx.onupgradeneeded=()=>tx.result.createObjectStore("maps");tx.onerror=()=>reject(tx.error);tx.onsuccess=()=>{const db=tx.result,t=db.transaction("maps","readwrite");t.objectStore("maps").put(buffer,"campo1");t.oncomplete=()=>{db.close();resolve();};t.onerror=()=>reject(t.error);};});$("offline-map-status").textContent=`Mapa guardado: ${file.name} (${(file.size/1048576).toFixed(1)} MB)`;toast("Archivo guardado en este dispositivo.");}catch{toast("No se pudo guardar el archivo.");}});
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(()=>{}));
