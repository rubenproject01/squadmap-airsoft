# Configuración de Firebase para SquadMap Airsoft

## Antes de empezar
Esta aplicación es un prototipo. No la uses todavía para coordinar una partida real ni para decisiones de seguridad física. Prueba primero con ubicaciones ficticias y dos dispositivos.

## 1. Firebase Authentication
En Firebase Console > Authentication > Sign-in method activa:
- **Anonymous**, para los jugadores.
- **Email/Password**, para el administrador.

Crea la cuenta del administrador en Authentication > Users > Add user. Usa una dirección de correo que controles y una contraseña robusta. Después copia el UID de esa cuenta.

## 2. Configuración web
En Project settings > General > Your apps, registra una aplicación web si aún no lo has hecho. Copia `apiKey`, `authDomain`, `databaseURL`, `projectId` y `appId` en `src/firebase-config.js`.

La configuración web identifica el proyecto; no es una contraseña. No publiques contraseñas ni tokens.

## 3. Proteger las operaciones de administrador
Abre `database.rules.json` y sustituye **todas** las apariciones de `REEMPLAZAR_POR_UID_ADMIN` por el UID real de la cuenta administradora creada en el paso 1. No pongas el correo: debe ser el UID.

Publica el contenido completo del archivo en Realtime Database > Rules.

Estas reglas permiten que solo ese UID administrador cree los metadatos de partidas y escriba membresías. Los jugadores solo pueden leer su propia membresía y acceder a los datos de las partidas para las que estén autorizados.

**No publiques las reglas mientras quede el texto `REEMPLAZAR_POR_UID_ADMIN`.** Si lo haces, las funciones administrativas no estarán disponibles. No uses reglas abiertas de prueba.

## 4. Crear y publicar la web
En GitHub, sube los archivos del proyecto actualizado. Conserva tu configuración real de `src/firebase-config.js`: el archivo de este ZIP es una plantilla con valores vacíos y debes volver a introducir los cinco valores de tu proyecto.

El workflow compila con `npm run build` (`vite build`) y publica con GitHub Pages.

## 5. Usar el panel de administración
1. Abre la web y pulsa **Acceso administrador**.
2. Inicia sesión con el correo y contraseña creados en Authentication.
3. En **Crear partida**, introduce un código, por ejemplo `CAMPO01`, y créala.
4. Para autorizar un jugador, primero debe haber abierto SquadMap al menos una vez para obtener su UID anónimo. Copia ese UID desde Authentication > Users.
5. En el panel, introduce UID, código y equipo (Azul/Rojo), y pulsa **Autorizar jugador**.
6. El jugador introduce el mismo código y equipo en la pantalla principal.

La autorización se guarda en `memberships/{uid}/{codigo}/{equipo}` con valor booleano `true`.

## Limitaciones de esta primera versión del panel
- La autorización usa el UID copiado desde Firebase Authentication; aún no existe una bandeja de solicitudes de acceso dentro de la web.
- No hay todavía funciones para revocar membresías, cerrar partidas o cambiar equipos desde el panel.
- El administrador se identifica mediante un UID explícito en las reglas. Si cambias la cuenta administradora, actualiza el UID en las reglas y vuelve a publicarlas.
- El panel no debe considerarse auditado. Revisa las reglas y prueba con cuentas/dispositivos de prueba antes de usarlo con ubicaciones reales.
- Los jugadores anónimos pueden perder su UID al borrar datos del navegador o cambiar de dispositivo; en ese caso habrá que autorizar el nuevo UID.
