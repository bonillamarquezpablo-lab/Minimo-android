# EL SIN NOMBRE — Inspector único

- Una sola entrada ejecuta todas las comprobaciones y capturas.
- La inspección principal del mundo es de solo lectura: no mueve, oculta ni elimina construcciones.
- Las pruebas de reparación se ejecutan en un navegador de prueba independiente y desechable.
- Build: **0.6.409**
- Duración: **5192295 ms**

## Resultado de cada fase

| Fase | Estado | Duración | Código |
|---|---|---:|---:|
| Comparación gráfica móvil S26 Ultra ANTES/DESPUÉS + FPS — cuatro fases horarias | skipped | 0 ms | — |
| Informe visual ANTES/DESPUÉS y mapas de diferencias | skipped | 0 ms | — |
| Arranque del juego y modelo vikingo real | failed | 935694 ms | 1 |
| Texturas, carga y preparación de cámara | passed | 75281 ms | 0 |
| Cimentación, estructuras y simulación de reparación en entorno desechable | passed | 63070 ms | 0 |
| Referencias costeras, agua, visibilidad y capturas de entorno | passed | 600816 ms | 0 |
| Inventario completo, identidades y cámaras desde el agua | passed | 3297954 ms | 0 |
| Capturas visuales y diagnóstico de fauna terrestre | passed | 211135 ms | 0 |
| Lámina e informe visual de fauna | passed | 664 ms | 0 |
| Informe visual unificado de estructuras | passed | 7416 ms | 0 |
| Lámina de referencias costeras | passed | 5119 ms | 0 |

## Fauna 3D — capturas e informe

- Animales y aves detectados: **8**
- Vistas verificadas: **40**
- Avisos de geometría, rig, textura o animación: **0**
- Lámina: **artifacts/fauna-visual-captures/fauna-contact-sheet.jpg**
- Informe: **artifacts/fauna-visual-captures/fauna-inspection-report.md**

| Actor | Especie | Rig | Mallas visibles/total | Vértices skin | Huesos | Texturas | Clips | Dimensiones (m) |
|---|---|---|---:|---:|---:|---:|---:|---|
| RealSeagullActor_0 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.6858 × 0.2066 × 0.6482 |
| RealSeagullActor_1 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.5652 × 0.5285 × 0.5816 |
| RealSeagullActor_2 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.5732 × 0.4973 × 0.5417 |
| RealSeagullActor_3 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.6142 × 0.479 × 0.4602 |
| RealSeagullActor_4 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.6282 × 0.5084 × 0.3825 |
| WildlifeActor_deer_0 | deer | Óseo | 7/7 | 4276 | 48 | 0 | 13 | 0.3739 × 1.324 × 1.5847 |
| WildlifeActor_stag_1 | stag | Óseo | 6/6 | 4203 | 40 | 0 | 13 | 0.8352 × 1.8164 × 1.7231 |
| WildlifeActor_wolf_2 | wolf | Óseo | 4/4 | 3994 | 53 | 0 | 12 | 0.3217 × 0.7432 × 1.5665 |

## Inventario de estructuras

- Islas: **13**
- Objetos estructurales candidatos: **67**
- Cabañas registradas: **12**
- Campamentos: **8**
- Guarniciones: **9**
- Texturas pendientes detectadas: **1**
- Cámaras: **98 / 98**
- Fallos de cámara: **0**

## Lista de estructuras detectadas

| Código | ID interno | Nombre | Tipo | Isla | X | Y | Z | Mallas |
|---|---:|---|---|---|---:|---:|---:|---:|
| OBJ-2E2596717C8A | 11800 | ForgeHammerStand_3 | blacksmith-forge | Bahía de Hrafn | 19.95 | 0.92 | 141.35 | 5 |
| OBJ-7FF9D5399AA3 | 11782 | NorseBlacksmithForge_3 | NorseBlacksmithForge | Bahía de Hrafn | 21.2 | 0.92 | 141.1 | 5 |
| OBJ-A6870A10A3E7 | 12420 | IslandOutpost_3 | IslandOutpostCamp | Bahía de Hrafn | 16.32 | 0.97 | 146.32 | 12 |
| OBJ-DA14709F88CC | 11811 | NorseWatchTower_3 | NorseWatchTower | Bahía de Hrafn | 38.5 | 1.11 | 135.4 | 16 |
| OBJ-D1F66E84D97E | 8057 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 35 | 0.91 | 138.5 | 10 |
| OBJ-87AB98F9464E | 7483 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 28 | 0.9 | 143 | 10 |
| OBJ-965C178A51C0 | 7770 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 22 | 0.91 | 148.5 | 10 |
| OBJ-45551063C217 | 12210 | DetailedNorseHearth | unidentified-geometry-cluster | Bahía de Hrafn | 25 | 0.92 | 148 | 21 |
| OBJ-13CAE8C7E939 | 11750 | FirewoodRack_3 | unidentified-geometry-cluster | Bahía de Hrafn | 23.3 | 0.92 | 149.2 | 9 |
| OBJ-32C73E23C33D | 12445 | IslandScoutCamp_3 | IslandScoutCamp | Bahía de Hrafn | 19.67 | 1.42 | 162.42 | 2 |
| OBJ-06C27D8FB5B9 | 9568 | IslandGarrisonOutpost_6 | IslandGarrisonOutpost | Cabo de Bruma | 286 | 4.37 | 154 | 11 |
| OBJ-DF3907F65615 | 11076 | IslandGarrisonOutpost_12 | IslandGarrisonOutpost | Cabo del Vigía | -45 | 4.86 | -465 | 11 |
| OBJ-BE5FDDEBB694 | — | NorseCoastalBeacon_12 | unregistered-structural-root | Cabo del Vigía | -45 | 4.86 | -465 | 5 |
| OBJ-1694AF919DA4 | 10074 | IslandGarrisonOutpost_8 | IslandGarrisonOutpost | Costa de las Tormentas | 292 | 5.84 | -264 | 11 |
| OBJ-17D808A69684 | 11540 | ForgeHammerStand_1 | blacksmith-forge | Costa de Skall | 126.95 | 0.92 | 12.35 | 5 |
| OBJ-3EF208445701 | 11522 | NorseBlacksmithForge_1 | NorseBlacksmithForge | Costa de Skall | 128.2 | 0.92 | 12.1 | 5 |
| OBJ-79946C008905 | 12385 | IslandScoutCamp_1 | IslandScoutCamp | Costa de Skall | 126.69 | 0.81 | 31.94 | 2 |
| OBJ-C28F24079825 | 4590 | WeatheredNorseHut | NorseHut | Costa de Skall | 129 | 0.91 | 19.5 | 10 |
| OBJ-A683B861C8BB | 11490 | FirewoodRack_1 | unidentified-geometry-cluster | Costa de Skall | 130.3 | 0.92 | 20.2 | 9 |
| OBJ-AF7E5EC474EE | 11970 | DetailedNorseHearth | unidentified-geometry-cluster | Costa de Skall | 132 | 0.92 | 19 | 21 |
| OBJ-B6E23CDDE0F4 | 4303 | WeatheredNorseHut | NorseHut | Costa de Skall | 135 | 0.9 | 14 | 10 |
| OBJ-99838658CE27 | 12360 | IslandOutpost_1 | IslandOutpostCamp | Costa de Skall | 134.59 | 0.93 | 29.34 | 12 |
| OBJ-49FF631AC01E | 4877 | WeatheredNorseHut | NorseHut | Costa de Skall | 142 | 0.91 | 9.5 | 10 |
| OBJ-0DE9C096E8FD | 11551 | NorseWatchTower_1 | NorseWatchTower | Costa de Skall | 145.5 | 1.74 | 6.4 | 16 |
| OBJ-463718A9C695 | 9318 | IslandGarrisonOutpost_5 | IslandGarrisonOutpost | Isla de las Cenizas | -145 | 5.03 | -126 | 11 |
| OBJ-5E8548573CA9 | 10570 | IslandGarrisonOutpost_10 | IslandGarrisonOutpost | Isla de los Juramentos | -470 | 5.66 | -310 | 11 |
| OBJ-0E9EBA085C3A | 12629 | NorseThingstead_10 | unregistered-structural-root | Isla de los Juramentos | -470 | 5.66 | -310 | 5 |
| OBJ-C9F6C799D852 | 11681 | NorseWatchTower_2 | NorseWatchTower | Isla de los Pinos | -121.5 | 0.98 | 37.4 | 16 |
| OBJ-0B5878F8D1A8 | 6463 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -125 | 0.91 | 40.5 | 10 |
| OBJ-87B6F318A80B | 5889 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -132 | 0.9 | 45 | 10 |
| OBJ-3D24953274AE | 12390 | IslandOutpost_2 | IslandOutpostCamp | Isla de los Pinos | -129.43 | 0.92 | 51.32 | 12 |
| OBJ-9CCA19B4E7E8 | 12090 | DetailedNorseHearth | unidentified-geometry-cluster | Isla de los Pinos | -135 | 0.92 | 50 | 21 |
| OBJ-68AF61A98EC3 | 11652 | NorseBlacksmithForge_2 | NorseBlacksmithForge | Isla de los Pinos | -138.8 | 0.92 | 43.1 | 5 |
| OBJ-58AF6707DE0F | 11670 | ForgeHammerStand_2 | blacksmith-forge | Isla de los Pinos | -140.05 | 0.92 | 43.35 | 5 |
| OBJ-AD53DBD558DD | 11620 | FirewoodRack_2 | unidentified-geometry-cluster | Isla de los Pinos | -136.7 | 0.92 | 51.2 | 9 |
| OBJ-C42BE3C67CB6 | 6176 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -138 | 0.91 | 50.5 | 10 |
| OBJ-159D66FF5127 | 12415 | IslandScoutCamp_2 | IslandScoutCamp | Isla de los Pinos | -132.83 | 2.34 | 66.67 | 2 |
| OBJ-E5D22ABBCFA0 | 10822 | IslandGarrisonOutpost_11 | IslandGarrisonOutpost | Isla del Altar | 60 | 5.79 | 465 | 11 |
| OBJ-8DD33B24B071 | 9820 | IslandGarrisonOutpost_7 | IslandGarrisonOutpost | Isla del Cuerno | -286 | 4.96 | 232 | 11 |
| OBJ-7391E0BA71E2 | 2475 | PabloTheNamelessBody | unidentified-geometry-cluster | Isla del Cuervo | -47 | 2.05 | 8 | 104 |
| OBJ-41258D371EBB | 2474 | PabloTheNameless | unidentified-geometry-cluster | Isla del Cuervo | -47 | 2.05 | 8 | 105 |
| OBJ-F143DE21970A | 12820 | PoorNorseCastawayCamp | StarterCastawayCamp | Isla del Cuervo | -40 | 2.32 | 15.5 | 10 |
| OBJ-07F276C1F87E | 12849 | DetailedNorseHearth | unidentified-geometry-cluster | Isla del Cuervo | -38.6 | 2.38 | 16.45 | 21 |
| OBJ-7799531DEEA8 | 14183 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -32.709 | 3.282 | 15.187 | 5 |
| OBJ-5E9D37057DB9 | 14011 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -18.921 | 3.583 | 18.586 | 5 |
| OBJ-8365FD69EF04 | 13757 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 4.735 | 3.483 | 15.323 | 5 |
| OBJ-0E6F4DF963FA | 13818 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 8.298 | 3.173 | 13.506 | 5 |
| OBJ-8A46CDBB6B66 | 12355 | IslandScoutCamp_0 | IslandScoutCamp | Isla del Cuervo | 10.15 | 3.63 | 7.9 | 2 |
| OBJ-D59CAC323BA2 | 3002 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 13.69 | 3.24 | -4.35 | 10 |
| OBJ-3C679083DD96 | 11410 | ForgeHammerStand_0 | blacksmith-forge | Isla del Cuervo | 12.643 | 3.339 | -12.998 | 5 |
| OBJ-89FA55997960 | 11392 | NorseBlacksmithForge_0 | NorseBlacksmithForge | Isla del Cuervo | 13.89 | 3.34 | -13.25 | 5 |
| OBJ-0CBEE3B07CB3 | 11360 | FirewoodRack_0 | unidentified-geometry-cluster | Isla del Cuervo | 15.99 | 1.05 | -5.15 | 9 |
| OBJ-52180C743556 | 11850 | DetailedNorseHearth | unidentified-geometry-cluster | Isla del Cuervo | 17.69 | 2.58 | -6.35 | 21 |
| OBJ-C31ACA107B79 | 13942 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 12.629 | 2.788 | -27.524 | 5 |
| OBJ-1B09F829D429 | 14124 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 9.746 | 1.213 | 32.686 | 5 |
| OBJ-F964046ACF5E | 14420 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 20.342 | 1.795 | -7.177 | 5 |
| OBJ-B0030FED4102 | 14357 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 20.891 | 2.348 | 8.117 | 5 |
| OBJ-28DE1B2F9909 | 14239 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 15.047 | 2.016 | -33.819 | 5 |
| OBJ-030005823855 | 14295 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 16.801 | 1.033 | 33.138 | 5 |
| OBJ-A40CAA80B2A9 | 2715 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 24.69 | 0.9 | -13.35 | 10 |
| OBJ-A562EE3E1FCF | 13884 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 24.712 | 1.674 | 14.033 | 5 |
| OBJ-91C69CF524A5 | 3289 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 28.69 | 0.91 | -16.35 | 10 |
| OBJ-9BADAE27AB1B | 11421 | NorseWatchTower_0 | NorseWatchTower | Isla del Cuervo | 31.19 | 0.92 | -18.95 | 16 |
| OBJ-D8A1CB6CFC1E | 12330 | IslandOutpost_0 | IslandOutpostCamp | Isla del Cuervo | 33.05 | 1.01 | 6.05 | 12 |
| OBJ-E8B82F28890E | 9071 | IslandGarrisonOutpost_4 | IslandGarrisonOutpost | Islote del Hielo | 146 | 4.58 | -132 | 11 |
| OBJ-DBF3BF7287F1 | 12450 | NorseGreatMeadHall_9 | NorseGreatHall | Skjoldheim | 468.2 | 4.46 | 98.6 | 17 |
| OBJ-548B4369E075 | 10320 | IslandGarrisonOutpost_9 | IslandGarrisonOutpost | Skjoldheim | 470 | 4.56 | 100 | 11 |

## Archivos de salida

- artifacts/player-startup/manifest.json
- artifacts/texture-readiness-smoke/manifest.json
- artifacts/structure-grounding/manifest.json
- artifacts/fauna-visual-captures/manifest.json
- artifacts/fauna-visual-captures/fauna-visual-summary.json
- artifacts/fauna-visual-captures/fauna-inspection-report.md
- artifacts/fauna-visual-captures/fauna-contact-sheet.jpg
- artifacts/coastal-reference/manifest.json
- artifacts/custom-scene-captures/manifest.json
- artifacts/custom-scene-captures/inspection-report.md
- artifacts/custom-scene-captures/contact-sheet.png
- artifacts/custom-scene-captures/vision-review-index.json

## Observaciones

- Cada estructura conserva su código, nombre, ID interno si está disponible, isla, coordenadas y geometría.
- Las estructuras que no se puedan clasificar quedan como candidatas pendientes; no se descartan silenciosamente.
- Un resultado fallido o incompleto se conserva en el informe y en el manifiesto.
