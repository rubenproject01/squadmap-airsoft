# Configuración de Firebase Spark (sin tarjeta)

> No actives Blaze ni vincules una cuenta de facturación. El proyecto está diseñado para Firebase Spark.

## 1. Crear proyecto
1. Entra en https://console.firebase.google.com/
2. Crea un proyecto gratuito.
3. En Authentication > Sign-in method, activa **Anonymous**.
4. En Realtime Database, crea una base de datos. Elige una región cercana a los jugadores.
5. En Realtime Database > Rules, importa el contenido de `database.rules.json` y publica las reglas.

## 2. Crear configuración web
1. En Project settings > General > Your apps, registra una aplicación web.
2. Copia `apiKey`, `authDomain`, `databaseURL`, `projectId` y `appId`.
3. Pega esos valores en `src/firebase-config.js`.

La configuración web de Firebase identifica el proyecto; no es una contraseña. La seguridad depende de Authentication y las reglas de la base de datos.

## 3. Autorizar jugadores
La aplicación utiliza Authentication anónima. Cada teléfono obtiene un UID de Firebase. Para autorizarlo:
1. Abre Authentication > Users y copia el UID del jugador.
2. En Realtime Database > Data crea:
   `memberships/UID_DEL_JUGADOR/CODIGO_PARTIDA/blue = true`
   o `.../red = true`.
3. El código de partida debe coincidir con el que escriba el jugador.

Ejemplo:
```json
{
  "memberships": {
    "UID_EJEMPLO": {
      "CAMPO01": {
        "blue": true
      }
    }
  }
}
```
No copies el UID de ejemplo: utiliza el UID real de cada dispositivo. Al borrar los datos del navegador o cambiar de dispositivo puede cambiar el UID; el organizador tendrá que autorizar el nuevo.

## 4. Importante: fase de prueba
Esta plantilla es un prototipo inicial, no una aplicación auditada. Antes de usarla en una partida real hay que completar y probar:
- Alta de jugadores/UIDs y gestión de sesiones.
- Reglas de seguridad revisadas para lectura cruzada de miembros.
- Creación/cierre de partidas por organizador.
- Caducidad fiable de marcas con reloj de servidor.
- Mapa PMTiles offline conectado realmente a MapLibre (la carga del archivo en esta primera plantilla solo lo guarda localmente).
- Pruebas de reconexión y funcionamiento en iOS/Android.

No uses datos sensibles ni dependas de esta versión para seguridad física.
