// Traduce la interfaz sin tocar la lógica: la app escribe en español y aquí se
// cambia al mostrarlo. Una línea por frase: español|inglés|italiano ({} = dato).
// Las voces de juego no pasan por aquí.
const TABLE = `
Inicia sesión|Sign in|Accedi
Correo electrónico|Email|E-mail
Contraseña|Password|Password
Iniciar sesión|Sign in|Accedi
¿Has olvidado tu contraseña?|Forgot your password?|Password dimenticata?
Solicitar acceso|Request access|Richiedi accesso
Acceso administrador|Admin access|Accesso amministratore
Administrador|Administrator|Amministratore
Administración|Administration|Amministrazione
Acceso reservado al organizador.|Organizer only.|Riservato all’organizzatore.
Entrar como administrador|Sign in as admin|Entra come amministratore
Menú de jugador|Player menu|Menu giocatore
Entrar en partida|Join game|Entra in partita
Crear partida|Create game|Crea partita
Estadísticas del jugador|Player statistics|Statistiche giocatore
Crear plan táctico|Create tactical plan|Crea piano tattico
Micrófono en partida (al oír "colpito")|In-game microphone (on hearing "colpito")|Microfono in partita (sentendo "colpito")
Cambiar contraseña|Change password|Cambia password
Cerrar sesión|Sign out|Esci
Código de partida|Game code|Codice partita
Entrar en la partida|Enter game|Entra in partita
Volver|Back|Indietro
Crea tu cuenta. El administrador asignará tu nombre de guerra y aprobará tu acceso.|Create your account. The admin will assign your callsign and approve it.|Crea il tuo account. L’amministratore assegnerà il tuo nome di battaglia e lo approverà.
Confirmar contraseña|Confirm password|Conferma password
Enviar solicitud|Send request|Invia richiesta
Escribe tu correo y te enviaremos un enlace para crear una nueva.|Enter your email and we will send you a link to create a new one.|Inserisci la tua e-mail: ti invieremo un link per crearne una nuova.
Confirmar|Confirm|Conferma
Nueva contraseña|New password|Nuova password
Guardar contraseña|Save password|Salva password
Mínimo 6 caracteres|At least 6 characters|Almeno 6 caratteri
Arena|Arena|Arena
Modo de juego|Game mode|Modalità di gioco
Nombre del fichero|File name|Nome del file
Descargar plan|Download plan|Scarica piano
Cargar plan desde fichero|Load plan from file|Carica piano da file
Panel de administración|Admin panel|Pannello amministratore
Salir|Leave|Esci
Solicitudes de registro|Registration requests|Richieste di registrazione
No hay solicitudes pendientes.|No pending requests.|Nessuna richiesta in sospeso.
Aprobar|Approve|Approva
Rechazar|Reject|Rifiuta
Nombre de guerra|Callsign|Nome di battaglia
Crear sala de espera|Create waiting room|Crea sala d’attesa
Control de partida|Game control|Controllo partita
Seleccionar partida|Select game|Seleziona partita
Selecciona una partida...|Select a game...|Seleziona una partita...
Actualizar partidas|Refresh games|Aggiorna partite
Jugar en Navy SEALs|Play for Navy SEALs|Gioca nei Navy SEALs
Jugar en Army Rangers|Play for Army Rangers|Gioca negli Army Rangers
Elige equipo si quieres participar|Pick a team if you want to play|Scegli una squadra se vuoi giocare
Salir de la partida como jugador|Stop playing|Non giocare più
Acceder a sala de espera|Go to waiting room|Vai alla sala d’attesa
Finalizar partida|End game|Termina partita
Cancelar partida|Cancel game|Annulla partita
Cambiar de equipo|Switch team|Cambia squadra
Capitán|Captain|Capitano
Elegir equipo|Choose team|Scegli squadra
SQUADMAP · SALA DE ESPERA|SQUADMAP · WAITING ROOM|SQUADMAP · SALA D’ATTESA
Partida|Game|Partita
Partida {}|Game {}|Partita {}
Bases y zonas|Bases and zones|Basi e zone
Organizar escuadrones|Organize squads|Organizza le unità
Plan táctico|Tactical plan|Piano tattico
Confirmar preparación|Confirm ready|Conferma pronto
Confirmación enviada|Confirmation sent|Conferma inviata
{} pendiente|{} pending|{} in attesa
pendiente confirmar|confirmation pending|conferma in attesa
¡Confirmados los dos equipos! La partida comienza en {}…|Both teams ready! Game starts in {}…|Squadre pronte! Si parte tra {}…
Iniciando partida…|Starting game…|Avvio partita…
Sin conexión|Offline|Offline
Conectado|Connected|Connesso
Muerto|Dead|Colpito
Mi posición|My position|La mia posizione
Ayuda|Help|Aiuto
Enemigo|Enemy|Nemico
Esperando|Waiting|In attesa
Última posición|Last position|Ultima posizione
Sin datos|No data|Nessun dato
Miembros visibles|Visible members|Membri visibili
Activo · ±{} m|Active · ±{} m|Attivo · ±{} m
No se usa en este modo|Not used in this mode|Non usato in questa modalità
¿Confirmas que estas MUERTO en esta partida?|Confirm you are DEAD in this game?|Confermi di essere COLPITO in questa partita?
Cancelar|Cancel|Annulla
Aceptar|OK|OK
¿Confirmas que necesitas ayuda? Se enviará una señal SOS a tus compañeros.|Need help? An SOS will be sent to your teammates.|Ti serve aiuto? Verrà inviato un SOS ai compagni.
Confirmar SOS|Confirm SOS|Conferma SOS
Resultado de la partida|Game result|Risultato partita
Tiempo total de partida|Total game time|Durata totale
Continuar|Continue|Continua
¡EMPATE!|DRAW!|PAREGGIO!
¡HAS GANADO!|YOU WIN!|HAI VINTO!
¡HAS PERDIDO!|YOU LOSE!|HAI PERSO!
Sin jugadores|No players|Nessun giocatore
EL CAPITÁN HA SIDO ELIMINADO · PULSA PARA CERRAR|THE CAPTAIN IS DOWN · TAP TO CLOSE|IL CAPITANO È STATO ELIMINATO · TOCCA PER CHIUDERE
CAPITÁN {}|CAPTAIN {}|CAPITANO {}
VIVO|ALIVE|VIVO
ELIMINADO|DOWN|ELIMINATO
¿Rendir a TODO tu equipo? Perderéis la partida.|Surrender your WHOLE team? You will lose.|Arrendere TUTTA la squadra? Perderete.
Rendición… {}|Surrender… {}|Resa… {}
Rendición del capitán|Captain surrendered|Resa del capitano
Estás muerto|You are dead|Sei stato colpito
No tienes créditos para jugar. Contacta con el administrador.|No credits left. Contact the admin.|Crediti esauriti. Contatta l’amministratore.
{} ({} créditos)|{} ({} credits)|{} ({} crediti)
Introduce correo y contraseña.|Enter email and password.|Inserisci e-mail e password.
Partida inexistente o cerrada.|Game not found or closed.|Partita inesistente o chiusa.
Has entrado en la partida.|You joined the game.|Sei entrato in partita.
Nueva ruta para {}.|New route for {}.|Nuovo percorso per {}.
Partida cerrada.|Game closed.|Partita chiusa.
Duelo de equipos|Team duel|Duello a squadre
Bomba|Bomb|Bomba
Dominación|Domination|Dominio
Capturar la bandera|Capture the flag|Cattura la bandiera
Simulación militar.|Military simulation.|Simulazione militare.
Eliminar a todos los jugadores del equipo rival.|Eliminate every player of the other team.|Elimina tutti i giocatori avversari.
Los atacantes deben activar la bomba y hacerla explotar; los defensores, impedirlo o desactivarla.|Attackers must arm the bomb and let it explode; defenders stop or defuse it.|Gli attaccanti devono attivare la bomba e farla esplodere; i difensori impedirlo o disinnescarla.
Acumular más tiempo dominando zonas que el rival; cada captura o disputa necesita 5 segundos.|Hold zones longer than the other team; each capture takes 5 seconds.|Dominare le zone più a lungo degli avversari; ogni conquista richiede 5 secondi.
Llevar al VIP al destino y aguantar 30 segundos. El rival gana si elimina al VIP o se agota el tiempo.|Escort the VIP to the goal and hold 30 seconds. The other team wins by killing the VIP or on time out.|Porta il VIP a destinazione e resisti 30 secondi. Gli avversari vincono eliminando il VIP o allo scadere del tempo.
Objetivo: {}|Objective: {}|Obiettivo: {}
Tiempo de juego: {}|Play time: {}|Tempo di gioco: {}
Reapariciones: {}|Respawns: {}|Rientri: {}
GPS requerido: {}|GPS required: {}|GPS richiesto: {}
Tiempo para la misión (minutos)|Mission time (minutes)|Tempo missione (minuti)
Radio de llegada|Arrival radius|Raggio di arrivo
Radio de zona|Zone radius|Raggio zona
Equipo atacante|Attacking team|Squadra attaccante
Cómo se activa|Activation method|Metodo di attivazione
Códigos impresos|Printed codes|Codici stampati
Zonas GPS|GPS zones|Zone GPS
Zonas de activación|Activation zones|Zone di attivazione
Cuenta atrás de explosión|Explosion countdown|Conto alla rovescia
{} minutos|{} minutes|{} minuti
{} metros|{} meters|{} metri
{} zonas|{} zones|{} zone
Zona {}|Zone {}|Zona {}
Inicio VIP|VIP start|Partenza VIP
Destino|Goal|Destinazione
Falta elegir al VIP en el control de partida.|Choose the VIP in game control.|Scegli il VIP nel controllo partita.
Equipo eliminado|Team eliminated|Squadra eliminata
El VIP ha sido eliminado|The VIP was killed|Il VIP è stato eliminato
El VIP ha llegado al destino|The VIP reached the goal|Il VIP è arrivato
Se ha agotado el tiempo|Time is up|Tempo scaduto
Bomba desactivada|Bomb defused|Bomba disinnescata
La bomba ha explotado|The bomb exploded|La bomba è esplosa
Eres el VIP: llega a 🏁 y aguanta 30 s|You are the VIP: reach 🏁 and hold 30 s|Sei il VIP: raggiungi 🏁 e resisti 30 s
Protege a {} (VIP)|Protect {} (VIP)|Proteggi {} (VIP)
Elimina a {} (VIP)|Eliminate {} (VIP)|Elimina {} (VIP)
Activa la bomba|Arm the bomb|Attiva la bomba
Impide que activen la bomba|Stop them arming the bomb|Impedisci l’attivazione
Activar bomba|Arm bomb|Attiva bomba
Desactivar bomba|Defuse bomb|Disinnesca bomba
Código de la bomba|Bomb code|Codice bomba
Código de la zona|Zone code|Codice zona
Código incorrecto o acción no permitida.|Wrong code or action not allowed.|Codice errato o azione non consentita.
Domina las zonas|Capture the zones|Domina le zone
Todas|All|Tutte
Todos|All|Tutti
Desde|From|Dal
Hasta|To|Al
Resumen|Summary|Riepilogo
Detalle|Detail|Dettaglio
Tú|You|Tu
Resto|Others|Altri
Ganadas|Won|Vinte
Sobrevividas|Survived|Sopravvissute
Ganadas como capitán|Won as captain|Vinte da capitano
Sobrevividas como capitán|Survived as captain|Sopravvissute da capitano
Tiempo supervivencia|Survival time|Tempo di sopravvivenza
Modo|Mode|Modalità
Partidas|Games|Partite
Sin partidas todavía.|No games yet.|Ancora nessuna partita.
Métrica|Metric|Statistica
Bombas activadas|Bombs armed|Bombe attivate
Bombas desactivadas|Bombs defused|Bombe disinnescate
Sobrevives siendo VIP|Survived as VIP|Sopravvissuto da VIP
Asesinando al VIP|VIP killed|VIP eliminato
Top 10 compañeros|Top 10 teammates|Top 10 compagni
Jugador|Player|Giocatore
Victorias|Wins|Vittorie
`;

export const LANGUAGES = ["it", "en", "es"];
let stored = "";
try { stored = localStorage.getItem("squadmap-lang"); } catch {}
export const language = LANGUAGES.includes(stored) ? stored : "it";

const exact = new Map();
const patterns = [];
if (language !== "es") {
  for (const line of TABLE.trim().split("\n")) {
    const [es, en, it] = line.split("|");
    const target = language === "en" ? en : it;
    if (!es.includes("{}")) exact.set(es, target);
    else {
      const source = es.split("{}").map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("(.+?)");
      patterns.push([new RegExp(`^${source}$`), target]);
    }
  }
}

export function translate(text) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return text;
  // Iconos delante (📂, ■, ⚠…) y marca ✓ detrás se conservan.
  const [, icon, body, mark] = clean.match(/^([^\p{L}\p{N}¿¡"]*)(.*?)(\s*✓)?$/u);
  let result = exact.get(body);
  if (result === undefined) {
    for (const [pattern, target] of patterns) {
      const found = body.match(pattern);
      if (!found) continue;
      let i = 1;
      result = target.replace(/\{\}/g, () => translate(found[i++]));
      break;
    }
  }
  if (result === undefined) return text;
  return text.match(/^\s*/)[0] + icon + result + (mark || "") + text.match(/\s*$/)[0];
}

const ATTRIBUTES = ["placeholder", "title", "aria-label"];
function apply(node) {
  if (node.nodeType === 3) {
    if (node.parentElement?.closest("script, style")) return;
    const next = translate(node.nodeValue);
    if (next !== node.nodeValue) node.nodeValue = next;
    return;
  }
  if (node.nodeType !== 1) return;
  for (const name of ATTRIBUTES) {
    const value = node.getAttribute(name);
    if (value && translate(value) !== value) node.setAttribute(name, translate(value));
  }
  node.childNodes.forEach(apply);
}

function addSelector() {
  const form = document.getElementById("player-login-form");
  if (!form) return;
  const box = document.createElement("div");
  box.className = "lang-switch";
  for (const [code, label] of [["it", "🇮🇹 Italiano"], ["en", "🇬🇧 English"], ["es", "🇪🇸 Español"]]) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.className = code === language ? "primary" : "quiet";
    button.onclick = () => {
      try { localStorage.setItem("squadmap-lang", code); } catch {}
      location.reload();
    };
    box.append(button);
  }
  form.prepend(box);
}

document.documentElement.lang = language;
addSelector();
if (language !== "es") {
  apply(document.body);
  new MutationObserver((changes) => {
    for (const change of changes) {
      if (change.type === "childList") change.addedNodes.forEach(apply);
      else apply(change.target);
    }
  }).observe(document.body, {
    subtree: true, childList: true, characterData: true,
    attributes: true, attributeFilter: ATTRIBUTES,
  });
  const ask = window.confirm.bind(window);
  window.confirm = (message) => ask(String(message).split("\n").map(translate).join("\n"));
}
