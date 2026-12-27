# Sistema costero: arena, profundidad, espuma y sombras

Este documento describe la arquitectura que debe mantenerse al modificar la costa de **EL SIN NOMBRE**. El objetivo es que un defecto visual pueda localizarse por capa, corregirse en su origen y verificarse sin reducir la calidad del resto del escenario.

## 1. Capas y responsabilidades

| Capa | Implementación | Responsabilidad |
| --- | --- | --- |
| Terreno de isla | `IslandHeightfield` | Altura física y deformación del suelo. Es la referencia terrestre. |
| Arena visible | `LivingCoastalSand` / `buildLivingBeachLayer()` en `index.html` | Superficie de playa, transición seca-húmeda, grano, relieve procedural, oclusión de contacto y receptor de sombras. |
| Fondo submarino | `NordicSubmergedSand` / `buildCoastalSeabed()` | Continuidad del terreno bajo el agua y lectura de profundidad. |
| Espuma y rompiente | `ContinuousOrganicShoreFoam`, `VolumetricShoreBreaker`, `ShoreBreakerWash` / `buildTidalFoam()` | Espuma superficial, volumen de la ola y película intermareal animada. |
| Estado costero | `scripts/nordic/beach-state.js` | Humedad, agua, espuma, consulta bilineal y atlas de huellas. |
| Interacción | `scripts/nordic/coastal-interaction.js` | Cobertura y profundidad del agua, contacto y película de agua. |

La arena no es una textura plana aplicada a un disco. Es una malla radial con alturas procedentes del terreno y una capa de sombreado procedural. La espuma y la película de agua son mallas independientes: no deben escribirse como una franja fija en el material de arena.

## 2. Invariantes geométricos

Toda malla radial costera usa una columna final que duplica el ángulo inicial: `cols = segments + 1`. Esa duplicación permite cerrar el círculo, pero también crea una costura si un atributo no coincide en ambos extremos.

La función común `NorseBeachState.closePolarMeshSeam()` debe aplicarse después de generar los buffers y antes de enviar la geometría a Babylon.js:

- Cierra las posiciones del último vértice con las del primero de cada fila.
- Copia los colores y los canales de alfa de la columna duplicada.
- Promedia y normaliza las dos normales para que el salto de iluminación sea cero.
- Conserva `U=1` en la textura de estado de playa, porque `WRAP_ADDRESSMODE` hace que esa coordenada vuelva a `U=0`.
- Solo copia las UV cuando el mapeado es realmente periódico en el mundo.

No se debe corregir una costura con una franja pintada, un filtro de postproceso o una textura superpuesta: eso oculta el síntoma, pero deja abierta la geometría o el sombreado que lo provoca.

### Reglas para los datos de textura

La textura de estado de la playa es periódica en el eje angular y limitada en el eje radial:

- `wrapU = WRAP_ADDRESSMODE`
- `wrapV = CLAMP_ADDRESSMODE`

No cambiar ambos ejes a repetición. El eje radial representa distancia hacia el interior/exterior de la playa, no un ciclo.

## 3. Material de arena y detalle

El shader `norseLivingBeach` debe conservar sus fuentes de detalle independientes:

1. Textura de color de arena en varias escalas y orientaciones para reducir repetición.
2. Mapas de normal y rugosidad para el micrograno y la respuesta a la luz.
3. Variación procedural de gran escala, grano medio y grano fino en coordenadas mundiales.
4. Humedad y espuma procedentes del estado de contacto con el agua, no de un anillo de color fijo.
5. Relieve multiescala con gradiente analítico, evitando diferencias finitas repetidas por píxel.
6. Luz especular ligada a la dirección solar y al ciclo horario.
7. Oclusión de contacto y auto-sombra direccional separadas.
8. Caústicas limitadas a la zona realmente cubierta por agua y moduladas por la energía solar.

No aumentar el contraste del grano hasta convertirlo en ruido, ni elevar la intensidad de la normal sin validar amanecer, mediodía, atardecer y noche. La arena seca debe seguir teniendo textura, y la húmeda debe oscurecerse sin convertirse en una banda negra continua.

## 4. Profundidad, mallas y uniones

La altura de la arena visible se obtiene de `livingBeachSurfaceAt(island,index,x,z)`, que consulta la altura del terreno y su deformación. No sustituir esta referencia por una segunda elevación calculada desde otra malla ni aplicar el desplazamiento del fondo dos veces.

La malla de playa debe seguir la resolución del heightfield y no limitarse a una malla radial demasiado gruesa. El ancho radial visible es `island.r * (1.085 - 0.755)`; el paso de filas se limita a 0,36 m en escritorio, 0,42 m en táctil y 0,68 m en modo Rendimiento, con un máximo de 31 filas y comprobación del límite de 65.535 vértices. Este equilibrio reduce las pequeñas intersecciones entre la malla de arena y el terreno sin crear índices de 32 bits en los móviles.

La deformación dinámica modifica los vértices de la playa. Las normales deben actualizarse después de un desplazamiento acumulado significativo (actualmente 2,5 mm), no quedarse congeladas desde la creación de la malla ni recalcularse en todos los fotogramas. El refresco vuelve a calcular las normales, repara la costura polar y registra el número de actualizaciones y su coste. Así el sombreado refleja el relieve actual sin cargar el bucle de renderizado con un cálculo completo por fotograma.

La auditoría entre superficies comprueba las tres uniones:

- `IslandHeightfield ↔ LivingCoastalSand`
- `LivingCoastalSand ↔ NordicSubmergedSand`
- `IslandHeightfield ↔ NordicSubmergedSand`

El límite de la auditoría entre superficies es de 5 cm. La auditoría también comprueba filas vacías, saltos de altura entre vecinos, pendientes extremas y triángulos anormalmente largos. Una captura que parezca correcta no sustituye estos datos geométricos.

## 5. Sombras

El material de arena es un `ShaderMaterial` propio. No hereda automáticamente las inclusiones de iluminación y sombras de los materiales PBR estándar. Para que la vegetación y los elementos del escenario proyecten sombras reales sobre la arena, la capa activa utiliza un receptor independiente `shadowOnly`.

Reglas:

- Mantener un único receptor adicional para la isla activa.
- El receptor no debe proyectar sombras ni crear colisiones.
- El material receptor debe ser de una sola cara (`backFaceCulling = true`).
- El receptor comparte la geometría de arena y usa `zOffsetUnits` como sesgo de profundidad; no elevar toda la malla unos milímetros en el mundo.
- El receptor y su material deben liberarse cuando se reconstruya o retire la capa.
- No añadir otro generador de sombras por cada trozo de arena.
- No activar SSAO o cascaded-shadow overrides del Inspector para las capturas normales; el modo normal A/B debe conservar el renderizador real de cada versión. El modo `high-depth` queda reservado para diagnóstico explícito.

## 6. Rendimiento y calidad

La densidad de la malla se calcula por perímetro de costa, con un límite superior definido. El perfil Rendimiento usa una resolución menor; no se debe copiar ese límite al perfil Calidad ni eliminar detalle de arena, espuma, huellas o vegetación para compensar un trabajo innecesario.

La simulación de humedad se procesa por celdas y por fragmentos de trabajo. La actualización de espuma se reparte en intervalos y en porciones de columnas, en vez de recalcular toda la costa en un único fotograma. Mantener los presupuestos actuales de trabajo costero y medir P95 antes de modificarlos.

Prioridades de optimización:

- Reutilizar buffers, mallas y texturas de la isla activa.
- Evitar crear materiales, texturas o generadores de sombras dentro del bucle de actualización.
- No recalcular normales de todas las capas en cada fotograma.
- Recalcular normales de la rompiente solo en su cadencia controlada y cerrar la costura después.
- Mantener el modo móvil sin postprocesado volumétrico de pantalla completa.
- No reducir la densidad de hierba ni la calidad de otras partes del mundo como atajo para mejorar el coste de la playa.

## 7. Diagnóstico y mantenimiento

La auditoría de la isla activa está disponible mediante:

```js
window.__ELSN_TEST__.beachRenderingAudit()
```

El resultado incluye:

- Dimensiones, filas radiales, paso de malla y número de triángulos de la arena.
- Finiteza de posiciones y normales.
- Número, P95 de tiempo y coste máximo de los refrescos dinámicos de normales.
- Separación y salto de normales en la costura angular.
- Estado de repetición de la textura de humedad.
- Modo alfa y culling del material.
- Disponibilidad y configuración del receptor de sombras.
- Diagnóstico independiente de las costuras de arena, espuma, rompiente y película intermareal.
- Presupuestos, P95 de actualización y número de celdas procesadas.

Para inspeccionar las trece islas y las uniones entre sus superficies se usan `auditIslandGeometry()` y `auditCoastalMeshContinuity()`. La prueba de publicación también genera capturas A/B y capturas de aislamiento para poder desactivar temporalmente una capa y encontrar qué superficie produce un artefacto.

### Orden recomendado para investigar una línea, mancha o sombra

1. Comprobar `polarSeams.beach`, `polarSeams.foam`, `polarSeams.breaker` y `polarSeams.wash`.
2. Si las costuras pasan, comparar las tres uniones entre terreno, arena y fondo submarino.
3. Desactivar una sola capa en la captura de aislamiento para identificar el propietario del artefacto.
4. Si el problema solo aparece con sombras, inspeccionar el receptor shadow-only, su culling, el mapa de sombras y los emisores.
5. Si solo aparece en la transición húmeda, revisar la textura de estado y la cobertura real de agua.
6. Repetir las capturas con la misma cámara, semilla, hora y renderizador nativo antes de aceptar el cambio.

## 8. Pruebas que protegen el sistema

- `scripts/test_beach_state.cjs`: estado de humedad, secado, espuma, atlas de huellas y utilidad de costura polar.
- `scripts/test_coastal_mesh_continuity.cjs`: repetición de textura, culling, perfil de malla y conservación del cierre en la compilación.
- `scripts/test_coastal_geometry.cjs`: integridad de las mallas, auditorías y uniones del terreno.
- `scripts/test_water_shore.cjs`: actualización animada de rompiente, película y costuras.
- `scripts/coastal-reference.mjs`: capturas A/B, auditoría de las capas y aislamiento de causas.
- `scripts/validate_release.py`: verifica que la utilidad y las reglas de costura viajen al paquete publicado.

La reparación solo se acepta cuando las pruebas pasan, las cuatro costuras están continuas en el informe y las capturas nuevas muestran la playa completa sin el artefacto. No se debe marcar como resuelto únicamente porque la compilación termine correctamente.
