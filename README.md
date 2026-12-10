# EL SIN NOMBRE — Capítulo I: Un hombre sin tierra

Videojuego web 3D construido con Babylon.js. Versión de referencia actual: **0.6.387**.

## Enlaces publicados

- **Juego:** https://bonillamarquezpablo-lab.github.io/Minimo-android/
- **Inspector independiente:** https://bonillamarquezpablo-lab.github.io/Minimo-android/inspector/

El Inspector permite consultar la última ejecución, revisar evidencias y lanzar las auditorías disponibles desde GitHub Actions. No almacena credenciales de acceso en el navegador.

## Desarrollo y publicación

El flujo `.github/workflows/deploy-pages.yml` construye la versión candidata y ejecuta las comprobaciones obligatorias antes de publicar. Las publicaciones de producción se hacen desde `main`; las ramas de pull request se validan, pero no sustituyen la versión pública.

La publicación requiere que finalicen correctamente:
- Contratos de regresión de núcleo, mundo, fauna y release.
- Construcción y validación del paquete completo.
- Aceptación de partida real y reinicio sin conexión cuando cambia el runtime.
- Aceptación visual de fauna y GPU cuando cambian esos recursos.

No se debe publicar manualmente una carpeta `dist/` antigua ni usar enlaces raw de GitHub, jsDelivr o raw.githack como destino final.

## Recursos y build

El proceso `scripts/build_site.py` descarga y verifica los recursos externos durante la compilación, incluidos Babylon.js 9.35.0 y el importador glTF. También empaqueta los modelos, materiales, texturas, entorno e interfaces requeridos por el juego y el Inspector.

El repositorio conserva los archivos fuente necesarios para generar la distribución. Los recursos generados se sirven desde el propio sitio HTTPS; el jugador no tiene que descargarlos por separado.

El manifiesto de recursos de la build se genera en `dist/assets/asset-manifest.json` e incluye origen, tamaño y SHA-256.

## Caché y modo sin conexión

`sw.js` almacena el shell y los recursos de la aplicación en Cache Storage. La primera apertura necesita conexión; las siguientes pueden reutilizar la caché si el navegador la conserva. La aceptación de release verifica el arranque HTTPS y la recarga sin conexión.

## Limpieza del espacio de trabajo

Las salidas regenerables no forman parte del código fuente y están excluidas mediante `.gitignore`: `dist/`, `artifacts/`, informes de pruebas, cachés, `node_modules/`, bytecode y archivos temporales. No se deben versionar capturas, logs, informes de ejecución ni restos `*.tmp` / `*.tmp-check`.

No eliminar modelos GLB, texturas, bandas sonoras, manifiestos PWA, scripts de build, pruebas de aceptación o módulos del Inspector por su tamaño: son dependencias del juego o de su cadena de publicación.

## Navegadores

Safari y Chrome son los recomendados. Instagram puede abrir el enlace dentro de su navegador integrado, pero la compatibilidad WebGL depende de sus restricciones; si bloquea WebGL, usar «Abrir en Safari» o «Abrir en Chrome».

## Licencias

Consulta [ASSET-LICENSES.md](ASSET-LICENSES.md) para el inventario de recursos y sus licencias.
