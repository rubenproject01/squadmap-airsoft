# Limitaciones conocidas y decisiones

1. **Offline PMTiles incompleto:** el selector almacena el archivo en IndexedDB, pero no registra aún una fuente PMTiles persistente para MapLibre. El mapa base online usa teselas OSM y necesita Internet.
2. **GPS segundo plano:** los navegadores móviles pueden suspender geolocalización al bloquear pantalla o cambiar de aplicación. Diseñar la primera prueba con pantalla activa.
3. **Reloj de caducidad:** `expiresAt` usa el reloj del cliente en este prototipo. Para robustez debe calcularse con una referencia temporal confiable y reconciliar al reconectar. No hay limpieza programada del servidor en Spark.
4. **Presencia:** `onDisconnect` necesita conexión activa y reglas correctas; probar desconexiones abruptas.
5. **Autorización:** el organizador provisiona UID y equipo manualmente. El prototipo no contiene un panel de administración.
6. **Recuperación:** la autenticación anónima no garantiza recuperar UID al borrar datos/cambiar de dispositivo. Se debe añadir vinculación de cuenta o código de recuperación seguro.
7. **Rendimiento/coste:** no se garantiza que cualquier tamaño de grupo permanezca dentro de las cuotas Spark. Medir tráfico en pruebas; limitar frecuencia de GPS y duración de partidas.
8. **OSM:** atribución visible obligatoria. No descargar masivamente teselas del servidor estándar `tile.openstreetmap.org`; generar un paquete de datos propio basado en extractos OSM.
9. **Seguridad:** revisar y probar reglas RTDB antes de uso real. Las reglas de ejemplo son un punto de partida y no una auditoría de seguridad.
10. **Seguridad física:** no usar la app como único medio de coordinación ni para decisiones críticas.
