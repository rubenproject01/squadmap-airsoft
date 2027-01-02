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
Crea tu cuenta. El administrador asignará tu nombre de guerra y aprobará tu acceso.|Create your account. The admin will assign your callsign and approve it.|Crea il tuo account. L’amministratore assegnerà il nome di battaglia e lo approverà.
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
Los atacantes deben activar la bomba y hacerla explotar; los defensores, impedirlo o desactivarla.|Attackers must arm the bomb and let it explode; defenders stop or defuse it.|Gli attaccanti attivano la bomba e la fanno esplodere; i difensori lo impediscono o la disinnescano.
Acumular más tiempo dominando zonas que el rival; cada captura o disputa necesita 5 segundos.|Hold zones longer than the other team; each capture takes 5 seconds.|Dominare le zone più a lungo; ogni conquista richiede 5 secondi.
Llevar al VIP al destino y aguantar 30 segundos. El rival gana si elimina al VIP o se agota el tiempo.|Escort the VIP to the goal and hold 30 seconds. The other team wins by killing the VIP or on time out.|Porta il VIP a destinazione e resisti 30 secondi. Gli avversari vincono eliminando il VIP o allo scadere del tempo.
Objetivo|Objective|Obiettivo
Tiempo de juego|Play time|Tempo di gioco
Reapariciones|Respawns|Rientri
GPS requerido|GPS required|GPS richiesto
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
Tipo|Type|Tipo
· MUERTO|· DEAD|· COLPITO
¿Confirmas que necesitas ayuda? Se enviará una señal SOS.|Need help? An SOS will be sent.|Ti serve aiuto? Verrà inviato un SOS.
crédito|credit|credito
créditos|credits|crediti
Comprueba correo y contraseña (mínimo 6 caracteres y confirmación idéntica).|Check email and password (at least 6 characters, both identical).|Controlla e-mail e password (almeno 6 caratteri, identiche).
La cuenta ya tiene perfil. Inicia sesión o consulta al administrador.|This account already has a profile. Sign in or ask the admin.|L’account ha già un profilo. Accedi o chiedi all’amministratore.
Solicitud pendiente de aprobación del administrador.|Request awaiting admin approval.|Richiesta in attesa di approvazione.
No se pudo completar el registro: {}|Registration failed: {}|Registrazione non completata: {}
Tu cuenta no está aprobada o está desactivada.|Your account is not approved or is disabled.|Il tuo account non è approvato o è disattivato.
Bienvenido, {}.|Welcome, {}.|Benvenuto, {}.
No se pudo recuperar la sesión: {}|Could not restore the session: {}|Impossibile ripristinare la sessione: {}
Sesión cerrada.|Signed out.|Sessione chiusa.
Contraseñas distintas o demasiado cortas.|Passwords differ or are too short.|Password diverse o troppo corte.
Contraseña actualizada.|Password updated.|Password aggiornata.
Vuelve a iniciar sesión antes de cambiarla.|Sign in again before changing it.|Accedi di nuovo prima di cambiarla.
Ya tienes otra partida asignada. Debe cerrarse antes de entrar en una nueva.|You already have another game. It must be closed first.|Hai già un’altra partita. Va chiusa prima di entrarne in una nuova.
Introduce el código.|Enter the code.|Inserisci il codice.
Inicia sesión primero.|Sign in first.|Accedi prima.
Perfil no autorizado.|Profile not authorized.|Profilo non autorizzato.
La partida ya ha comenzado y saliste antes de empezar.|The game has started and you left before it began.|La partita è iniziata e sei uscito prima dell’avvio.
La partida ya ha comenzado y no estás inscrito.|The game has started and you are not registered.|La partita è iniziata e non sei iscritto.
Como organizador conoces el código de la bomba: solo puedes jugar en el equipo atacante.|As organizer you know the bomb code: you can only play as attacker.|Come organizzatore conosci il codice: puoi giocare solo tra gli attaccanti.
La partida ya no está en espera.|The game is no longer waiting.|La partita non è più in attesa.
Escuadrón {}|Squad {}|Unità {}
Ya no perteneces a esta partida.|You are no longer in this game.|Non fai più parte di questa partita.
No se pudo preparar la cuenta atrás: {}|Countdown could not be prepared: {}|Impossibile preparare il conto alla rovescia: {}
Error leyendo confirmaciones: {}|Error reading confirmations: {}|Errore lettura conferme: {}
Error leyendo cuenta atrás: {}|Error reading countdown: {}|Errore lettura conto alla rovescia: {}
La partida ha comenzado. Has accedido como observador.|The game has started. You joined as observer.|La partita è iniziata. Sei entrato come osservatore.
No se pudo asignar Alpha por defecto: {}|Could not assign Alpha by default: {}|Impossibile assegnare Alpha: {}
Tu base|Your base|La tua base
Rival|Enemy|Avversario
No se pudo registrar tu crédito. Reintentando… Si continúa, avisa al organizador.|Your credit could not be recorded. Retrying… If it persists, tell the organizer.|Credito non registrato. Nuovo tentativo… Se continua, avvisa l’organizzatore.
Sigues eliminado en esta partida.|You are still out of this game.|Sei ancora eliminato in questa partita.
Conectando partida…|Connecting to game…|Connessione alla partita…
Iniciando GPS…|Starting GPS…|Avvio GPS…
Error de conexión|Connection error|Errore di connessione
Error Firebase: {}|Firebase error: {}|Errore Firebase: {}
No se pudieron cargar las reglas del modo: {}|Could not load mode rules: {}|Impossibile caricare le regole: {}
Partida finalizada. Se ha determinado el equipo ganador.|Game over. The winning team has been decided.|Partita terminata. La squadra vincitrice è stata decisa.
El administrador ha finalizado la partida.|The admin ended the game.|L’amministratore ha terminato la partita.
La partida ha terminado, pero hubo un problema al salir.|The game ended, but leaving failed.|La partita è terminata, ma c’è stato un problema in uscita.
Error leyendo estado de equipos: {}|Error reading team status: {}|Errore stato squadre: {}
Error leyendo resultado: {}|Error reading result: {}|Errore lettura risultato: {}
Error leyendo los planes tácticos: {}|Error reading tactical plans: {}|Errore lettura piani tattici: {}
Error leyendo la orden de {}: {}|Error reading the order for {}: {}|Errore lettura ordine per {}: {}
Error leyendo marcas {}: {}|Error reading {} marks: {}|Errore lettura segnali {}: {}
Solo el capitán asignado puede confirmar el inicio.|Only the assigned captain can confirm the start.|Solo il capitano può confermare l’inizio.
No se pudo confirmar: {}|Could not confirm: {}|Impossibile confermare: {}
No se pudo iniciar la partida: {}|Could not start the game: {}|Impossibile avviare la partita: {}
Orden para {}: selecciona una ubicación en el mapa.|Order for {}: pick a location on the map.|Ordine per {}: scegli un punto sulla mappa.
Nueva orden enviada a {}.|New order sent to {}.|Nuovo ordine inviato a {}.
No se pudo guardar la orden: {}|Could not save the order: {}|Impossibile salvare l’ordine: {}
No disponible|Not available|Non disponibile
Solicitando permiso…|Requesting permission…|Richiesta permesso…
Permiso denegado|Permission denied|Permesso negato
GPS no disponible|GPS not available|GPS non disponibile
Esperando una ubicación GPS válida.|Waiting for a valid GPS fix.|In attesa di un segnale GPS valido.
Selecciona un punto del mapa.|Select a point on the map.|Seleziona un punto sulla mappa.
Ya tienes una marca {} activa. Espera a que caduque.|You already have an active {} mark. Wait for it to expire.|Hai già un segnale {} attivo. Attendi che scada.
{} colocada durante 90 segundos.|{} placed for 90 seconds.|{}: segnale attivo per 90 secondi.
No se pudo colocar la marca: {}|Could not place the mark: {}|Impossibile mettere il segnale: {}
Solicitud de ayuda cancelada.|Help request cancelled.|Richiesta di aiuto annullata.
Modo Ayuda activado: selecciona el punto en el mapa.|Help mode on: pick a point on the map.|Modalità Aiuto: scegli un punto sulla mappa.
Este dispositivo no dispone de orientación compatible.|This device has no compatible compass.|Dispositivo senza bussola compatibile.
No se ha autorizado el acceso a la brújula.|Compass access not allowed.|Accesso alla bussola non autorizzato.
Orientación del teléfono activada.|Phone orientation enabled.|Orientamento del telefono attivo.
No se pudo activar la orientación del teléfono.|Could not enable phone orientation.|Impossibile attivare l’orientamento.
Modo Enemigo activado: selecciona el punto en el mapa.|Enemy mode on: pick a point on the map.|Modalità Nemico: scegli un punto sulla mappa.
Mantener posición|Hold position|Mantieni posizione
Infiltrarse|Infiltrate|Infiltrati
Escaleras|Stairs|Scale
· {} min|· {} min|· {} min
¡Has revivido!|You are back!|Sei rientrato!
BOMBA: {}|BOMB: {}|BOMBA: {}
ZONA {}: {}|ZONE {}: {}|ZONA {}: {}
No se pudieron leer los códigos: {}|Could not read the codes: {}|Impossibile leggere i codici: {}
Activación cancelada: fuera de zona o GPS poco preciso.|Activation cancelled: out of zone or poor GPS.|Attivazione annullata: fuori zona o GPS impreciso.
No sueltes… {}|Keep holding… {}|Non rilasciare… {}
Sin conexión. Busca cobertura y repite.|Offline. Find coverage and try again.|Senza connessione. Cerca campo e riprova.
No se pudo completar: {}|Could not complete: {}|Non completato: {}
Cada código tiene {} caracteres.|Each code has {} characters.|Ogni codice ha {} caratteri.
Sin conexión. Busca cobertura y vuelve a intentarlo.|Offline. Find coverage and try again.|Senza connessione. Cerca campo e riprova.
Comprobando…|Checking…|Verifica…
Este navegador no permite reconocer la voz.|This browser does not support voice recognition.|Il browser non supporta il riconoscimento vocale.
No se pudo usar el micrófono. Pulsa el botón Micrófono o revisa los permisos.|Microphone unavailable. Tap the Microphone button or check permissions.|Microfono non utilizzabile. Premi Microfono o controlla i permessi.
Micrófono activado|Microphone on|Microfono attivo
Micrófono desactivado|Microphone off|Microfono disattivato
Este móvil o navegador no permite usar el micrófono para la voz.|This phone or browser cannot use the microphone for voice.|Telefono o browser non consentono il microfono.
🏁 ¡Aguanta en la zona! {} s|🏁 Hold the zone! {} s|🏁 Resisti nella zona! {} s
⏱ Prórroga|⏱ Overtime|⏱ Supplementari
Error en Dominación: {}|Domination error: {}|Errore in Dominio: {}
☢️ ¡Bomba activada!|☢️ Bomb armed!|☢️ Bomba attivata!
Error leyendo la bomba: {}|Error reading the bomb: {}|Errore lettura bomba: {}
Error cargando los planes: {}|Error loading plans: {}|Errore caricamento piani: {}
No se pudo inicializar el progreso de las rutas tácticas.|Could not initialise route progress.|Impossibile inizializzare i percorsi.
El fichero es demasiado grande.|The file is too large.|Il file è troppo grande.
Este plan es de otra arena.|This plan is for another arena.|Questo piano è di un’altra arena.
El plan es del modo "{}" y la partida es "{}".|The plan is for "{}" and the game is "{}".|Il piano è per "{}" e la partita è "{}".
{}Se sustituirán las rutas de: {}. ¿Cargar el plan?|{}Routes for: {} will be replaced. Load the plan?|{}I percorsi di: {} saranno sostituiti. Caricare il piano?
Plan cargado y compartido con tu equipo.|Plan loaded and shared with your team.|Piano caricato e condiviso con la squadra.
No se pudo cargar el plan: {}|Could not load the plan: {}|Impossibile caricare il piano: {}
Sin guardar: termina la ruta con "{}".|Not saved: finish the route with "{}".|Non salvato: termina il percorso con "{}".
Plan {} eliminado.|{} plan deleted.|Piano {} eliminato.
No se pudo guardar {}: {}|Could not save {}: {}|Impossibile salvare {}: {}
No se pudo guardar el cambio táctico.|Could not save the tactical change.|Impossibile salvare la modifica tattica.
El recorrido admite un máximo de 30 puntos.|A route allows up to 30 points.|Il percorso ammette al massimo 30 punti.
Primero añade un nuevo punto al final de la ruta.|First add a new point at the end of the route.|Aggiungi prima un punto in fondo al percorso.
Añade primero un punto al recorrido.|Add a point to the route first.|Aggiungi prima un punto al percorso.
Planes compartidos en tiempo real.|Plans shared in real time.|Piani condivisi in tempo reale.
Adelante|Forward|Avanti
{} · orden {} de {} activada.|{} · order {} of {} activated.|{} · ordine {} di {} attivato.
No se pudo actualizar la orden de {}: {}|Could not update the order for {}: {}|Impossibile aggiornare l’ordine di {}: {}
{} ya está en su primera posición.|{} is already at its first position.|{} è già alla prima posizione.
Muerto ✓|Dead ✓|Colpito ✓
⚠ EL CAPITÁN HA SIDO ELIMINADO · PULSA PARA CERRAR|⚠ THE CAPTAIN IS DOWN · TAP TO CLOSE|⚠ IL CAPITANO È ELIMINATO · TOCCA PER CHIUDERE
Posición {} confirmada.|Position {} confirmed.|Posizione {} confermata.
No se pudo confirmar la posición: {}|Could not confirm the position: {}|Impossibile confermare la posizione: {}
Jugador eliminado: {}|Player down: {}|Giocatore eliminato: {}
Soldado|Soldier|Soldato
Orden del escuadrón {}|Order for squad {}|Ordine dell’unità {}
Tu posición · {}|Your position · {}|La tua posizione · {}
{} · Mantener posición {}|{} · Hold position {}|{} · Mantieni posizione {}
¡GANA EL EQUIPO {}!|TEAM {} WINS!|VINCE LA SQUADRA {}!
Eliminación sincronizada con la partida.|Death synced with the game.|Eliminazione sincronizzata.
Has quedado eliminado.|You are out.|Sei stato eliminato.
No se pudo liberar tu reserva. Contacta con el administrador.|Could not release your slot. Contact the admin.|Impossibile liberare il posto. Contatta l’amministratore.
Has salido de la partida.|You left the game.|Sei uscito dalla partita.
No autorizado.|Not authorized.|Non autorizzato.
Cargando partidas...|Loading games...|Caricamento partite...
En curso|In progress|In corso
En espera|Waiting|In attesa
Sin estado|No status|Senza stato
{} partidas disponibles.|{} games available.|{} partite disponibili.
No hay partidas sin finalizar.|No unfinished games.|Nessuna partita aperta.
Error al cargar las partidas|Error loading games|Errore caricamento partite
No se pudo cargar tu partida: {}|Could not load your game: {}|Impossibile caricare la partita: {}
No se pudieron asignar los créditos: {}|Could not assign credits: {}|Impossibile assegnare i crediti: {}
Ej. Ruben Afonso|E.g. Ruben Afonso|Es. Ruben Afonso
Solicitud antigua|Old request|Richiesta precedente
Solicitud rechazada.|Request rejected.|Richiesta rifiutata.
Comprueba nombre de guerra y correo.|Check callsign and email.|Controlla nome di battaglia ed e-mail.
El perfil ya existe.|The profile already exists.|Il profilo esiste già.
{} aprobado.|{} approved.|{} approvato.
Sin correo|No email|Senza e-mail
Activo|Active|Attivo
Desactivado|Disabled|Disattivato
Desactivar|Disable|Disattiva
Reactivar|Reactivate|Riattiva
No hay jugadores.|No players.|Nessun giocatore.
Estado actualizado.|Status updated.|Stato aggiornato.
Código obligatorio.|Code required.|Codice obbligatorio.
El código ya existe.|The code already exists.|Il codice esiste già.
Sala {} creada.|Room {} created.|Sala {} creata.
Partida inexistente.|Game not found.|Partita inesistente.
Ya no participas como jugador.|You no longer take part as a player.|Non partecipi più come giocatore.
Gestión equipo|Manage team|Gestione squadra
Entrar en el juego|Enter the game|Entra in gioco
Faltan capitanes|Captains missing|Mancano i capitani
Falta seleccionar el VIP|VIP not selected|Manca il VIP
Todo asignado|All assigned|Tutto assegnato
· Has elegido equipo para participar.|· You chose a team to play.|· Hai scelto una squadra per giocare.
· Puedes participar o permanecer como administrador.|· You can play or stay as admin.|· Puoi giocare o restare amministratore.
Te has inscrito en {}.|You joined {}.|Ti sei iscritto in {}.
Asigna primero un capitán a cada equipo.|First assign a captain to each team.|Assegna prima un capitano a ogni squadra.
Selecciona primero el VIP.|Select the VIP first.|Seleziona prima il VIP.
Solo se cambia equipo en espera.|Teams can only be changed while waiting.|La squadra si cambia solo in attesa.
Equipo cambiado.|Team changed.|Squadra cambiata.
Solo se asignan capitanes en espera.|Captains can only be assigned while waiting.|I capitani si assegnano solo in attesa.
Capitán asignado.|Captain assigned.|Capitano assegnato.
Selecciona una partida.|Select a game.|Seleziona una partita.
¿Finalizar definitivamente la partida {}?|End game {} permanently?|Terminare definitivamente la partita {}?
Todos los jugadores saldrán del mapa y podrán entrar en otra partida.|All players will leave the map and can join another game.|Tutti lasceranno la mappa e potranno entrare in un’altra partita.
La partida no existe.|The game does not exist.|La partita non esiste.
La partida ya está finalizada.|The game has already ended.|La partita è già terminata.
Partida finalizada, pero {} jugador(es) siguen asignados.|Game ended, but {} player(s) are still assigned.|Partita terminata, ma {} giocatori risultano ancora assegnati.
Partida finalizada. Todos los jugadores liberados.|Game ended. All players released.|Partita terminata. Giocatori liberati.
El inicio corresponde exclusivamente a las confirmaciones de ambos capitanes.|Only both captains’ confirmations can start the game.|L’inizio dipende solo dalle conferme dei due capitani.
Introduce un correo electrónico válido.|Enter a valid email.|Inserisci un’e-mail valida.
Enviando correo de recuperación...|Sending recovery email...|Invio e-mail di recupero...
Solicitud procesada. Si la cuenta existe, recibirás un correo con las instrucciones para recuperar tu contraseña. Revisa también Spam.|Request processed. If the account exists, you will get an email with instructions to recover your password. Check Spam too.|Richiesta elaborata. Se l’account esiste, riceverai un’e-mail con le istruzioni per recuperare la password. Controlla anche lo spam.
El correo electrónico no es válido.|The email is not valid.|L’e-mail non è valida.
No se ha encontrado esa cuenta.|Account not found.|Account non trovato.
Demasiados intentos. Espera unos minutos.|Too many attempts. Wait a few minutes.|Troppi tentativi. Attendi qualche minuto.
Error de conexión. Comprueba Internet.|Connection error. Check your Internet.|Errore di connessione. Controlla Internet.
El dominio de la aplicación no está autorizado en Firebase.|The app domain is not authorised in Firebase.|Il dominio dell’app non è autorizzato in Firebase.
No se pudo enviar el correo: {}|Could not send the email: {}|Impossibile inviare l’e-mail: {}
No se pudo salir de la partida: {}|Could not leave the game: {}|Impossibile uscire dalla partita: {}
No se pudo registrar la rendición: {}|Could not register the surrender: {}|Impossibile registrare la resa: {}
Esperando GPS.|Waiting for GPS.|In attesa del GPS.
El fichero no es un plan de SquadMap.|This file is not a SquadMap plan.|Il file non è un piano SquadMap.
El plan no tiene ninguna ruta.|The plan has no routes.|Il piano non ha percorsi.
No se pudo guardar el borrador en este dispositivo.|Could not save the draft on this device.|Impossibile salvare la bozza sul dispositivo.
↶ Deshacer|↶ Undo|↶ Annulla
↷ Rehacer|↷ Redo|↷ Ripeti
Añade algún punto antes de descargar.|Add a point before downloading.|Aggiungi un punto prima di scaricare.
{} h {} min|{} h {} min|{} h {} min
Tiempo dominando zonas (media)|Time holding zones (avg.)|Tempo di dominio (media)
{} partidas jugadas{}|{} games played{}|{} partite giocate{}
Datos del modo de juego|Game mode data|Dati della modalità
Este modo no tiene métricas propias.|This mode has no specific stats.|Questa modalità non ha statistiche proprie.
Sobrevives|Survival|Sopravvivenza
Aparecerán con al menos 3 partidas juntos.|Shown after at least 3 games together.|Compariranno dopo almeno 3 partite insieme.
Cargando estadísticas…|Loading statistics…|Caricamento statistiche…
No se pudieron cargar las estadísticas. Comprueba la conexión.|Could not load statistics. Check your connection.|Impossibile caricare le statistiche. Controlla la connessione.
Esperando señal GPS…|Waiting for GPS signal…|In attesa del GPS…
GPS poco preciso (±{} m)|Poor GPS accuracy (±{} m)|GPS impreciso (±{} m)
Zona {} a {} m|Zone {} at {} m|Zona {} a {} m
Mantén pulsado para {} (zona {})|Hold to {} (zone {})|Tieni premuto per {} (zona {})
1 zona|1 zone|1 zona
Defensores eliminados|Defenders eliminated|Difensori eliminati
Tiempo agotado sin activar la bomba|Time up without arming the bomb|Tempo scaduto senza attivare la bomba
en zona {}|in zone {}|in zona {}
☢️ Bomba{}: defiéndela|☢️ Bomb {}: defend it|☢️ Bomba {}: difendila
☢️ ¡Desactiva la bomba{}!|☢️ Defuse the bomb {}!|☢️ Disinnesca la bomba {}!
☢️ Activar bomba|☢️ Arm bomb|☢️ Attiva bomba
🚫☢️ Desactivar bomba|🚫☢️ Defuse bomb|🚫☢️ Disinnesca bomba
Zonas|Zones|Zone
2 zonas|2 zones|2 zone
3 zonas|3 zones|3 zone
Oleada de reaparición|Respawn wave|Ondata di rientro
{} min|{} min|{} min
Base 1|Base 1|Base 1
Base 2|Base 2|Base 2
{} y {} se solapan.|{} and {} overlap.|{} e {} si sovrappongono.
Más tiempo dominando: SEALs {} · Rangers {}|Longest hold: SEALs {} · Rangers {}|Più tempo di dominio: SEALs {} · Rangers {}
¡Atacan vuestra zona {}!|Your zone {} is under attack!|Attaccano la vostra zona {}!
{} · Base: esperando GPS|{} · Base: waiting for GPS|{} · Base: in attesa del GPS
{} · Base: GPS ±{} m (hace falta ±50 m)|{} · Base: GPS ±{} m (±50 m needed)|{} · Base: GPS ±{} m (serve ±50 m)
{} · Base a {} m|{} · Base at {} m|{} · Base a {} m
{} · Revives en {}|{} · Respawn in {}|{} · Rientri tra {}
{} En desarrollo: por ahora se gana como en Duelo de equipos.|{} In development: for now it is won like Team duel.|{} In sviluppo: per ora si vince come nel Duello a squadre.
Capturar la bandera rival.|Capture the enemy flag.|Cattura la bandiera avversaria.
SÍ|YES|SÌ
SÍ (por oleadas en tu base)|YES (waves at your base)|SÌ (a ondate nella tua base)
(opc.)|(opt.)|(facolt.)
Tiempo para la misión|Mission time|Tempo missione
Indica un tiempo entre {} y {} minutos.|Enter a time between {} and {} minutes.|Indica un tempo tra {} e {} minuti.
Marca en el mapa: {}.|Mark on the map: {}.|Segna sulla mappa: {}.
Cargando solicitudes…|Loading requests…|Caricamento richieste…
↻ Actualizar partidas|↻ Refresh games|↻ Aggiorna partite
Antes de acceder, el organizador puede cambiar jugadores y asignar ambos capitanes. Participar como jugador es opcional.|Before entering, the organizer can move players and assign both captains. Playing is optional.|Prima di entrare l’organizzatore può spostare i giocatori e assegnare i capitani. Giocare è facoltativo.
■ Finalizar partida|■ End game|■ Termina partita
Navy SEALs pendiente · Army Rangers pendiente|Navy SEALs pending · Army Rangers pending|Navy SEALs in attesa · Army Rangers in attesa
📂 Cargar plan desde fichero|📂 Load plan from file|📂 Carica piano da file
jugador@correo.com|player@email.com|giocatore@email.com
Ej. CAMPO01|E.g. CAMPO01|Es. CAMPO01
Mapa de plan táctico propio|Your tactical plan map|Mappa del tuo piano tattico
Mapa de planificación táctica|Tactical planning map|Mappa di pianificazione tattica
Micrófono|Microphone|Microfono
Mapa de la partida|Game map|Mappa della partita
Órdenes tácticas de escuadrones|Squad tactical orders|Ordini tattici delle unità
Eliminación registrada localmente; pendiente de sincronización.|Death saved locally; sync pending.|Eliminazione salvata; in attesa di sincronizzazione.
Eliminación registrada sin conexión; se sincronizará al recuperar internet.|Death saved offline; it will sync when back online.|Eliminazione salvata offline; si sincronizzerà tornando online.
Ya has entrado en la sala como jugador; no puedes administrar esta partida.|You joined as a player; you cannot manage this game now.|Sei entrato come giocatore; ora non puoi gestire la partita.
activar|arm|attivare
desactivar|defuse|disinnescare
pendiente|pending|in attesa
CAPITÁN VIVO|CAPTAIN ALIVE|CAPITANO VIVO
CAPITÁN|CAPTAIN|CAPITANO
{} creadas|{} created|{} create
{} partidas jugadas|{} games played|{} partite giocate
Navy SEALs {}|Navy SEALs {}|Navy SEALs {}
Army Rangers {}|Army Rangers {}|Army Rangers {}
`;

export const LANGUAGES = ["it", "en", "es"];
let stored = "";
try { stored = localStorage.getItem("squadmap-lang"); } catch {}
export const language = LANGUAGES.includes(stored) ? stored : "it";

const exact = new Map();
const patterns = [];
if (language !== "es") {
  for (const line of TABLE.trim().split("\n")) {
    // Los iconos iniciales se quitan también aquí: translate() los conserva.
    const [es, en, it] = line.split("|").map((part) => part.replace(/^[^\p{L}\p{N}¿¡"{]*/u, ""));
    const target = language === "en" ? en : it;
    if (!es.includes("{}")) exact.set(es, target);
    else {
      const source = es.split("{}").map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("(.+?)");
      patterns.push([new RegExp(`^${source}$`), target]);
    }
  }
}

// Primero los patrones con más texto fijo.
patterns.sort((a, b) => b[0].source.length - a[0].source.length);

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
  if (result === undefined) {
    // Frases montadas por partes: "Ribera · VIP · 20 min", "ABC - Bomba".
    const parts = body.split(/( · | - )/);
    if (parts.length < 2) return text;
    result = parts.map((part, i) => (i % 2 ? part : translate(part))).join("");
  }
  return text.match(/^\s*/)[0] + icon + result.replace(/ {2,}/g, " ") + (mark || "") + text.match(/\s*$/)[0];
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
  for (const [code, label] of [["en", "🇬🇧 English"], ["es", "🇪🇸 Español"], ["it", "🇮🇹 Italiano"]]) {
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
