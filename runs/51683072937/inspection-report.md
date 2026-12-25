# EL SIN NOMBRE — Inspector único

- Una sola entrada ejecuta todas las comprobaciones y capturas.
- La inspección principal del mundo es de solo lectura: no mueve, oculta ni elimina construcciones.
- Las pruebas de reparación se ejecutan en un navegador de prueba independiente y desechable.
- Build: **0.6.409**
- Duración: **4370900 ms**

## Resultado de cada fase

| Fase | Estado | Duración | Código |
|---|---|---:|---:|
| Comparación gráfica móvil S26 Ultra ANTES/DESPUÉS + FPS — cuatro fases horarias | skipped | 0 ms | — |
| Informe visual ANTES/DESPUÉS y mapas de diferencias | skipped | 0 ms | — |
| Arranque del juego y modelo vikingo real | failed | 930214 ms | 1 |
| Texturas, carga y preparación de cámara | passed | 150298 ms | 0 |
| Cimentación, estructuras y simulación de reparación en entorno desechable | passed | 62356 ms | 0 |
| Referencias costeras, agua, visibilidad y capturas de entorno | failed | 122294 ms | 1 |
| Inventario completo, identidades y cámaras desde el agua | passed | 2909644 ms | 0 |
| Capturas visuales y diagnóstico de fauna terrestre | passed | 188094 ms | 0 |
| Lámina e informe visual de fauna | passed | 596 ms | 0 |
| Informe visual unificado de estructuras | passed | 7247 ms | 0 |
| Lámina de referencias costeras | failed | 34 ms | 1 |

## Fauna 3D — capturas e informe

- Animales y aves detectados: **8**
- Vistas verificadas: **40**
- Avisos de geometría, rig, textura o animación: **0**
- Lámina: **artifacts/fauna-visual-captures/fauna-contact-sheet.jpg**
- Informe: **artifacts/fauna-visual-captures/fauna-inspection-report.md**

| Actor | Especie | Rig | Mallas visibles/total | Vértices skin | Huesos | Texturas | Clips | Dimensiones (m) |
|---|---|---|---:|---:|---:|---:|---:|---|
| RealSeagullActor_0 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.6606 × 0.2 × 0.6932 |
| RealSeagullActor_1 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.5988 × 0.4783 × 0.4435 |
| RealSeagullActor_2 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.601 × 0.4878 × 0.3399 |
| RealSeagullActor_3 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.6329 × 0.5163 × 0.3952 |
| RealSeagullActor_4 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.5706 × 0.5196 × 0.5974 |
| WildlifeActor_deer_0 | deer | Óseo | 7/7 | 4276 | 48 | 0 | 13 | 0.3753 × 1.3335 × 1.6443 |
| WildlifeActor_stag_1 | stag | Óseo | 6/6 | 4203 | 40 | 0 | 13 | 0.8335 × 1.8294 × 1.7758 |
| WildlifeActor_wolf_2 | wolf | Óseo | 4/4 | 3994 | 53 | 0 | 12 | 0.3248 × 0.7638 × 1.5639 |

## Inventario de estructuras

- Islas: **13**
- Objetos estructurales candidatos: **66**
- Cabañas registradas: **12**
- Campamentos: **8**
- Guarniciones: **9**
- Texturas pendientes detectadas: **1**
- Cámaras: **98 / 98**
- Fallos de cámara: **0**

## Lista de estructuras detectadas

| Código | ID interno | Nombre | Tipo | Isla | X | Y | Z | Mallas |
|---|---:|---|---|---|---:|---:|---:|---:|
| OBJ-EF832A7C865F | 11807 | ForgeHammerStand_3 | blacksmith-forge | Bahía de Hrafn | 19.95 | 0.92 | 141.35 | 5 |
| OBJ-11F98F05B627 | 11789 | NorseBlacksmithForge_3 | NorseBlacksmithForge | Bahía de Hrafn | 21.2 | 0.92 | 141.1 | 5 |
| OBJ-0F387A217B67 | 12427 | IslandOutpost_3 | IslandOutpostCamp | Bahía de Hrafn | 16.32 | 0.97 | 146.32 | 12 |
| OBJ-59B5B7CC7E03 | 11818 | NorseWatchTower_3 | NorseWatchTower | Bahía de Hrafn | 38.5 | 1.11 | 135.4 | 16 |
| OBJ-3CA3D7B502B6 | 8064 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 35 | 0.91 | 138.5 | 10 |
| OBJ-6D4C52E71AF9 | 7490 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 28 | 0.9 | 143 | 10 |
| OBJ-122339117B58 | 7777 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 22 | 0.91 | 148.5 | 10 |
| OBJ-0270FAE0AA11 | 12217 | DetailedNorseHearth | unidentified-geometry-cluster | Bahía de Hrafn | 25 | 0.92 | 148 | 21 |
| OBJ-6452354A2C19 | 11757 | FirewoodRack_3 | unidentified-geometry-cluster | Bahía de Hrafn | 23.3 | 0.92 | 149.2 | 9 |
| OBJ-512120FA5837 | 12452 | IslandScoutCamp_3 | IslandScoutCamp | Bahía de Hrafn | 19.67 | 1.42 | 162.42 | 2 |
| OBJ-DDDCCA3591F5 | 9575 | IslandGarrisonOutpost_6 | IslandGarrisonOutpost | Cabo de Bruma | 285.32 | 4.2 | 154.82 | 11 |
| OBJ-BE5FDDEBB694 | — | NorseCoastalBeacon_12 | unregistered-structural-root | Cabo del Vigía | -45 | 4.86 | -465 | 5 |
| OBJ-75C7B126D75C | 11083 | IslandGarrisonOutpost_12 | IslandGarrisonOutpost | Cabo del Vigía | -41.92 | 5.56 | -466.42 | 11 |
| OBJ-29555B2B8633 | 10081 | IslandGarrisonOutpost_8 | IslandGarrisonOutpost | Costa de las Tormentas | 292.04 | 5.91 | -264.71 | 11 |
| OBJ-0A313A229589 | 11547 | ForgeHammerStand_1 | blacksmith-forge | Costa de Skall | 126.95 | 0.92 | 12.35 | 5 |
| OBJ-A1C9F9C3C0EB | 11529 | NorseBlacksmithForge_1 | NorseBlacksmithForge | Costa de Skall | 128.2 | 0.92 | 12.1 | 5 |
| OBJ-B862EE85351E | 12392 | IslandScoutCamp_1 | IslandScoutCamp | Costa de Skall | 126.69 | 0.81 | 31.94 | 2 |
| OBJ-13ACC0E53D03 | 4597 | WeatheredNorseHut | NorseHut | Costa de Skall | 129 | 0.91 | 19.5 | 10 |
| OBJ-6D30C2EF930D | 11497 | FirewoodRack_1 | unidentified-geometry-cluster | Costa de Skall | 130.3 | 0.92 | 20.2 | 9 |
| OBJ-43C2AF512404 | 11977 | DetailedNorseHearth | unidentified-geometry-cluster | Costa de Skall | 132 | 0.92 | 19 | 21 |
| OBJ-62C948722104 | 4310 | WeatheredNorseHut | NorseHut | Costa de Skall | 135 | 0.9 | 14 | 10 |
| OBJ-3FE709BF137B | 12367 | IslandOutpost_1 | IslandOutpostCamp | Costa de Skall | 134.59 | 0.93 | 29.34 | 12 |
| OBJ-6CDAC4D0C74A | 11558 | NorseWatchTower_1 | NorseWatchTower | Costa de Skall | 141.04 | 0.92 | 5.79 | 16 |
| OBJ-650500D8E407 | 4884 | WeatheredNorseHut | NorseHut | Costa de Skall | 142 | 0.91 | 9.5 | 10 |
| OBJ-1F7017685BCE | 9325 | IslandGarrisonOutpost_5 | IslandGarrisonOutpost | Isla de las Cenizas | -141.87 | 5.15 | -125.12 | 11 |
| OBJ-6514BD2822DC | 10577 | IslandGarrisonOutpost_10 | IslandGarrisonOutpost | Isla de los Juramentos | -470 | 5.66 | -310 | 11 |
| OBJ-CAE9963BCCEA | 12636 | NorseThingstead_10 | unregistered-structural-root | Isla de los Juramentos | -470 | 5.66 | -310 | 5 |
| OBJ-4A3312590375 | 11688 | NorseWatchTower_2 | NorseWatchTower | Isla de los Pinos | -121.5 | 0.98 | 37.4 | 16 |
| OBJ-03DE6932737F | 6470 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -125 | 0.91 | 40.5 | 10 |
| OBJ-C5C55E7BB7D0 | 5896 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -132 | 0.9 | 45 | 10 |
| OBJ-7C024CB7BEA0 | 12397 | IslandOutpost_2 | IslandOutpostCamp | Isla de los Pinos | -129.43 | 0.92 | 51.32 | 12 |
| OBJ-640D3E3696E4 | 12097 | DetailedNorseHearth | unidentified-geometry-cluster | Isla de los Pinos | -135 | 0.92 | 50 | 21 |
| OBJ-38EA1C0DA767 | 11659 | NorseBlacksmithForge_2 | NorseBlacksmithForge | Isla de los Pinos | -138.8 | 0.92 | 43.1 | 5 |
| OBJ-94E8D4727076 | 11677 | ForgeHammerStand_2 | blacksmith-forge | Isla de los Pinos | -140.05 | 0.92 | 43.35 | 5 |
| OBJ-D324D5C447F0 | 11627 | FirewoodRack_2 | unidentified-geometry-cluster | Isla de los Pinos | -136.7 | 0.92 | 51.2 | 9 |
| OBJ-12D298A14AD7 | 6183 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -138 | 0.91 | 50.5 | 10 |
| OBJ-2B1228BF9834 | 12422 | IslandScoutCamp_2 | IslandScoutCamp | Isla de los Pinos | -132.83 | 2.34 | 66.67 | 2 |
| OBJ-DBD7463B72AD | 10829 | IslandGarrisonOutpost_11 | IslandGarrisonOutpost | Isla del Altar | 60 | 5.79 | 465 | 11 |
| OBJ-CC2532D47B00 | 9827 | IslandGarrisonOutpost_7 | IslandGarrisonOutpost | Isla del Cuerno | -288.16 | 5.26 | 230.59 | 11 |
| OBJ-E5A243FC5FD4 | 2482 | PabloTheNamelessBody | unidentified-geometry-cluster | Isla del Cuervo | -47 | 2.05 | 8 | 104 |
| OBJ-997B91888FA0 | 2481 | PabloTheNameless | unidentified-geometry-cluster | Isla del Cuervo | -47 | 2.05 | 8 | 105 |
| OBJ-214E899E364A | 12827 | PoorNorseCastawayCamp | StarterCastawayCamp | Isla del Cuervo | -40 | 2.32 | 15.5 | 10 |
| OBJ-637619BB61D1 | 12856 | DetailedNorseHearth | unidentified-geometry-cluster | Isla del Cuervo | -38.6 | 2.38 | 16.45 | 21 |
| OBJ-605944DCC0A1 | 14018 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -18.921 | 3.583 | 18.586 | 5 |
| OBJ-E8AD86B74BB4 | 13764 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 4.735 | 3.483 | 15.323 | 5 |
| OBJ-18251DA2CB65 | 13825 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 8.298 | 3.173 | 13.506 | 5 |
| OBJ-7CE171725C3B | 12362 | IslandScoutCamp_0 | IslandScoutCamp | Isla del Cuervo | 10.15 | 3.63 | 7.9 | 2 |
| OBJ-9CF1D8FCFF9E | 11399 | NorseBlacksmithForge_0 | NorseBlacksmithForge | Isla del Cuervo | 12.4 | 3.85 | -10.85 | 5 |
| OBJ-5808D5A83172 | 11417 | ForgeHammerStand_0 | blacksmith-forge | Isla del Cuervo | 12.643 | 3.339 | -12.998 | 5 |
| OBJ-2A8E180DA907 | 11367 | FirewoodRack_0 | unidentified-geometry-cluster | Isla del Cuervo | 15.99 | 1.05 | -5.15 | 9 |
| OBJ-7F7998CFA78E | 11857 | DetailedNorseHearth | unidentified-geometry-cluster | Isla del Cuervo | 17.69 | 2.58 | -6.35 | 21 |
| OBJ-F41AA09A6ADD | 13949 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 12.629 | 2.788 | -27.524 | 5 |
| OBJ-4135B23345AA | 14372 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 18.599 | 1.86 | -10.347 | 5 |
| OBJ-1FF1385E6526 | 14309 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 18.542 | 2.006 | 14.28 | 5 |
| OBJ-C775B31BFEC1 | 14249 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 21.037 | 2.378 | 6.419 | 5 |
| OBJ-4A4BB875B1AD | 2722 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 24.69 | 0.9 | -13.35 | 10 |
| OBJ-23BE897E7914 | 14186 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 18.995 | 0.939 | 30.158 | 5 |
| OBJ-29420DA078F0 | 13891 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 24.712 | 1.674 | 14.033 | 5 |
| OBJ-5B0130EC8165 | 3009 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 28.34 | 0.91 | -9.91 | 10 |
| OBJ-244A9B431A15 | 3296 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 28.69 | 0.91 | -16.35 | 10 |
| OBJ-D14AF809269D | 11428 | NorseWatchTower_0 | NorseWatchTower | Isla del Cuervo | 31.19 | 0.92 | -18.95 | 16 |
| OBJ-3B1D8CA507E9 | 12337 | IslandOutpost_0 | IslandOutpostCamp | Isla del Cuervo | 33.05 | 1.01 | 6.05 | 12 |
| OBJ-8CC563325A71 | 14429 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 33.542 | 1.011 | 14.527 | 5 |
| OBJ-8E8D9B3D6AC4 | 9078 | IslandGarrisonOutpost_4 | IslandGarrisonOutpost | Islote del Hielo | 144.65 | 4.99 | -134.1 | 11 |
| OBJ-CA966B27F28B | 12457 | NorseGreatMeadHall_9 | NorseGreatHall | Skjoldheim | 468.2 | 4.46 | 98.6 | 17 |
| OBJ-799C6991E621 | 10327 | IslandGarrisonOutpost_9 | IslandGarrisonOutpost | Skjoldheim | 470 | 4.56 | 100 | 11 |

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
