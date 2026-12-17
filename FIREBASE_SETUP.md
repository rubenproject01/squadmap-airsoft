# Configuración de Firebase — SquadMap Airsoft v2

## Importante
Esta versión usa Firebase Authentication anónimo para los jugadores y Email/Password para el administrador. Los perfiles quedan asociados al UID anónimo persistente de ese navegador/dispositivo. Si se borran los datos del navegador o se cambia de móvil, el nuevo UID debe ser aprobado como un nuevo dispositivo.

## 1. Authentication
En Firebase Console > Authentication > Sign-in method:
- Activa Anonymous.
- Mantén Email/Password activado para el administrador.

El UID administrador configurado en database.rules.json y src/main.js es:
`iEnHEWE4qNd7yFYEnJV9seoeQpp2`

Comprueba que corresponde a tu cuenta antes de publicar las reglas.

## 2. Configuración web
Conserva tu configuración real de src/firebase-config.js.

## 3. Reglas
Revisa database.rules.json y confirma el UID administrador. Copia el contenido completo en Firebase Console > Realtime Database > Rules y pulsa Publish. No uses reglas de prueba ni abras .read/.write globales.

## 4. Flujo de jugadores
1. El jugador escribe su apodo y pulsa Solicitar registro / comprobar perfil.
2. En administración aparece la solicitud.
3. Comprueba la identidad del jugador presencialmente y pulsa Aprobar.
4. Crea una partida.
5. En Asignar o cambiar equipo, selecciona jugador, código y equipo.
6. El jugador introduce el código y entra. No elige su propio equipo.

## 5. Seguridad y limitaciones
- El apodo no demuestra la identidad. Verifica cada solicitud antes de aprobarla.
- La identidad anónima queda vinculada al almacenamiento del navegador. Si se borran los datos o se cambia de móvil, el nuevo UID debe aprobarse como un nuevo dispositivo.
- La versión no implementa transferencia automática de perfiles ni revocación remota del dispositivo anterior.
- Prueba con dos dispositivos y ubicaciones ficticias antes de usarla en una partida real.
