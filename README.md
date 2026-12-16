# SquadMap Airsoft — prototipo inicial

Web móvil en español para experimentar con mapa de equipo, GPS y marcadores temporales. Arquitectura sin facturación: GitHub Pages + Firebase Spark + MapLibre + PMTiles.

## Estado
Esta es una **base de desarrollo**, no una versión lista para partidas reales. El mapa online usa teselas estándar de OpenStreetMap y necesita Internet. El contorno del Campo 1 está incorporado. La selección de un archivo PMTiles lo guarda en IndexedDB, pero su uso efectivo como mapa offline todavía debe integrarse y probarse. No se garantiza GPS en segundo plano con pantalla bloqueada.

## Requisitos
- Node.js 20 o superior.
- Cuenta GitHub.
- Proyecto Firebase en plan Spark, sin método de pago.

## Ejecutar en ordenador
```bash
npm install
npm run dev
```
Abre la dirección local indicada por Vite. Para probar GPS en móviles se necesita HTTPS; `localhost` es una excepción solo para pruebas en el mismo dispositivo.

## Configuración
Sigue `FIREBASE_SETUP.md`. Después:
```bash
npm run check
npm run build
```

## Publicar en GitHub Pages
1. Crea un repositorio llamado `squadmap-airsoft`.
2. En `vite.config.js` configura `base: "/squadmap-airsoft/"` si el repositorio es de proyecto.
3. Sube el código.
4. En GitHub > Settings > Pages, selecciona GitHub Actions.
5. Crea un workflow de Vite o usa el workflow oficial de Node para instalar, construir y publicar `dist`.

## Privacidad y seguridad
- No publiques códigos de partida ni datos de jugadores.
- Mantén reglas Firebase restrictivas.
- No abras la base de datos a `auth != null` sin comprobar membresía.
- La autenticación anónima identifica una instalación, no una persona.
- Las posiciones GPS son datos sensibles: solicita consentimiento a los jugadores y cierra las partidas al terminar.

## Funcionalidades en esta base
- Interfaz responsive.
- Contorno del Campo 1 con coordenadas proporcionadas.
- Mapa interactivo online.
- Solicitud de geolocalización mientras la página está activa.
- Intento inicial de presencia y sincronización Firebase.
- Marcadores enemigos de 60/90 segundos en interfaz.
- Instalación PWA y caché básica del shell.
- Guardado local del archivo PMTiles como paso previo a la integración offline.

## Pendiente antes de considerar MVP fiable
Consulta `FIREBASE_SETUP.md` y `LIMITACIONES.md`.
