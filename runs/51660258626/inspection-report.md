# EL SIN NOMBRE — Inspector único

- Una sola entrada ejecuta todas las comprobaciones y capturas.
- La inspección principal del mundo es de solo lectura: no mueve, oculta ni elimina construcciones.
- Las pruebas de reparación se ejecutan en un navegador de prueba independiente y desechable.
- Build: **0.6.409**
- Duración: **5892994 ms**

## Resultado de cada fase

| Fase | Estado | Duración | Código |
|---|---|---:|---:|
| Comparación gráfica móvil S26 Ultra ANTES/DESPUÉS + FPS — cuatro fases horarias | skipped | 0 ms | — |
| Informe visual ANTES/DESPUÉS y mapas de diferencias | skipped | 0 ms | — |
| Arranque del juego y modelo vikingo real | failed | 947763 ms | 1 |
| Texturas, carga y preparación de cámara | passed | 168287 ms | 0 |
| Cimentación, estructuras y simulación de reparación en entorno desechable | passed | 92565 ms | 0 |
| Referencias costeras, agua, visibilidad y capturas de entorno | failed | 216537 ms | 1 |
| Inventario completo, identidades y cámaras desde el agua | timed_out | 4207260 ms | — |
| Capturas visuales y diagnóstico de fauna terrestre | passed | 251788 ms | 0 |
| Lámina e informe visual de fauna | passed | 799 ms | 0 |
| Informe visual unificado de estructuras | passed | 7776 ms | 0 |
| Lámina de referencias costeras | failed | 46 ms | 1 |

## Fauna 3D — capturas e informe

- Animales y aves detectados: **8**
- Vistas verificadas: **40**
- Avisos de geometría, rig, textura o animación: **0**
- Lámina: **artifacts/fauna-visual-captures/fauna-contact-sheet.jpg**
- Informe: **artifacts/fauna-visual-captures/fauna-inspection-report.md**

| Actor | Especie | Rig | Mallas visibles/total | Vértices skin | Huesos | Texturas | Clips | Dimensiones (m) |
|---|---|---|---:|---:|---:|---:|---:|---|
| RealSeagullActor_0 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.603 × 0.2064 × 0.6668 |
| RealSeagullActor_1 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.5638 × 0.4737 × 0.2688 |
| RealSeagullActor_2 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.5838 × 0.5003 × 0.2778 |
| RealSeagullActor_3 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.6347 × 0.5095 × 0.4436 |
| RealSeagullActor_4 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.6335 × 0.5119 × 0.4322 |
| WildlifeActor_deer_0 | deer | Óseo | 7/7 | 4276 | 48 | 0 | 13 | 0.4788 × 1.3947 × 1.6368 |
| WildlifeActor_stag_1 | stag | Óseo | 6/6 | 4203 | 40 | 0 | 13 | 0.8374 × 1.7587 × 1.7245 |
| WildlifeActor_wolf_2 | wolf | Óseo | 4/4 | 3994 | 53 | 0 | 12 | 0.3233 × 0.7486 × 1.5597 |

## Inventario de estructuras

- Islas: **13**
- Objetos estructurales candidatos: **68**
- Cabañas registradas: **12**
- Campamentos: **8**
- Guarniciones: **9**
- Texturas pendientes detectadas: **1**
- Cámaras: **89 / 98**
- Fallos de cámara: **9**

## Lista de estructuras detectadas

| Código | ID interno | Nombre | Tipo | Isla | X | Y | Z | Mallas |
|---|---:|---|---|---|---:|---:|---:|---:|
| OBJ-000F854BBC39 | 11795 | ForgeHammerStand_3 | blacksmith-forge | Bahía de Hrafn | 19.95 | 0.92 | 141.35 | 5 |
| OBJ-CA1F245E2CFA | 11777 | NorseBlacksmithForge_3 | NorseBlacksmithForge | Bahía de Hrafn | 21.2 | 0.92 | 141.1 | 5 |
| OBJ-2D77D490A49D | 12415 | IslandOutpost_3 | IslandOutpostCamp | Bahía de Hrafn | 16.32 | 0.97 | 146.32 | 12 |
| OBJ-D21387EA721C | 11806 | NorseWatchTower_3 | NorseWatchTower | Bahía de Hrafn | 38.5 | 1.11 | 135.4 | 16 |
| OBJ-64C77A78BDDE | 8052 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 35 | 0.91 | 138.5 | 10 |
| OBJ-AC886ACFB099 | 7478 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 28 | 0.9 | 143 | 10 |
| OBJ-7345F532E9C1 | 7765 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 22 | 0.91 | 148.5 | 10 |
| OBJ-54833EE4F2E6 | 12205 | DetailedNorseHearth | unidentified-geometry-cluster | Bahía de Hrafn | 25 | 0.92 | 148 | 21 |
| OBJ-C91ECFBC242E | 11745 | FirewoodRack_3 | unidentified-geometry-cluster | Bahía de Hrafn | 23.3 | 0.92 | 149.2 | 9 |
| OBJ-70848BA733F4 | 12440 | IslandScoutCamp_3 | IslandScoutCamp | Bahía de Hrafn | 19.67 | 1.42 | 162.42 | 2 |
| OBJ-A3D4576F4ADC | 9563 | IslandGarrisonOutpost_6 | IslandGarrisonOutpost | Cabo de Bruma | 285.32 | 4.2 | 154.82 | 11 |
| OBJ-BE5FDDEBB694 | — | NorseCoastalBeacon_12 | unregistered-structural-root | Cabo del Vigía | -45 | 4.86 | -465 | 5 |
| OBJ-207047B12E52 | 11071 | IslandGarrisonOutpost_12 | IslandGarrisonOutpost | Cabo del Vigía | -41.92 | 5.56 | -466.42 | 11 |
| OBJ-6DF3DA188B63 | 10069 | IslandGarrisonOutpost_8 | IslandGarrisonOutpost | Costa de las Tormentas | 292.04 | 5.91 | -264.71 | 11 |
| OBJ-DCA039712B24 | 11535 | ForgeHammerStand_1 | blacksmith-forge | Costa de Skall | 126.95 | 0.92 | 12.35 | 5 |
| OBJ-430636357BCD | 11517 | NorseBlacksmithForge_1 | NorseBlacksmithForge | Costa de Skall | 128.2 | 0.92 | 12.1 | 5 |
| OBJ-A8299C677B72 | 12380 | IslandScoutCamp_1 | IslandScoutCamp | Costa de Skall | 126.69 | 0.81 | 31.94 | 2 |
| OBJ-2C8C299809F3 | 4585 | WeatheredNorseHut | NorseHut | Costa de Skall | 129 | 0.91 | 19.5 | 10 |
| OBJ-895D620AA6A9 | 11485 | FirewoodRack_1 | unidentified-geometry-cluster | Costa de Skall | 130.3 | 0.92 | 20.2 | 9 |
| OBJ-94169BFCC87A | 11965 | DetailedNorseHearth | unidentified-geometry-cluster | Costa de Skall | 132 | 0.92 | 19 | 21 |
| OBJ-937CDB7F0213 | 4298 | WeatheredNorseHut | NorseHut | Costa de Skall | 135 | 0.9 | 14 | 10 |
| OBJ-C083DAD92A66 | 12355 | IslandOutpost_1 | IslandOutpostCamp | Costa de Skall | 134.59 | 0.93 | 29.34 | 12 |
| OBJ-7EC21E8D4F8E | 11546 | NorseWatchTower_1 | NorseWatchTower | Costa de Skall | 141.04 | 0.92 | 5.79 | 16 |
| OBJ-961DB7BD171C | 4872 | WeatheredNorseHut | NorseHut | Costa de Skall | 142 | 0.91 | 9.5 | 10 |
| OBJ-AF6D0B67AA36 | 9313 | IslandGarrisonOutpost_5 | IslandGarrisonOutpost | Isla de las Cenizas | -141.87 | 5.15 | -125.12 | 11 |
| OBJ-C4FC1C7C205F | 10565 | IslandGarrisonOutpost_10 | IslandGarrisonOutpost | Isla de los Juramentos | -470 | 5.66 | -310 | 11 |
| OBJ-FB4CCC9F0328 | 12624 | NorseThingstead_10 | unregistered-structural-root | Isla de los Juramentos | -470 | 5.66 | -310 | 5 |
| OBJ-53CFB0BA7930 | 11676 | NorseWatchTower_2 | NorseWatchTower | Isla de los Pinos | -121.5 | 0.98 | 37.4 | 16 |
| OBJ-67303C457F2F | 6458 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -125 | 0.91 | 40.5 | 10 |
| OBJ-E7970783D709 | 5884 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -132 | 0.9 | 45 | 10 |
| OBJ-61F89DC6984B | 12385 | IslandOutpost_2 | IslandOutpostCamp | Isla de los Pinos | -129.43 | 0.92 | 51.32 | 12 |
| OBJ-CA578899EAB8 | 12085 | DetailedNorseHearth | unidentified-geometry-cluster | Isla de los Pinos | -135 | 0.92 | 50 | 21 |
| OBJ-61A616CA675D | 11647 | NorseBlacksmithForge_2 | NorseBlacksmithForge | Isla de los Pinos | -138.8 | 0.92 | 43.1 | 5 |
| OBJ-A1DD6438298E | 11665 | ForgeHammerStand_2 | blacksmith-forge | Isla de los Pinos | -140.05 | 0.92 | 43.35 | 5 |
| OBJ-6CD173523C73 | 11615 | FirewoodRack_2 | unidentified-geometry-cluster | Isla de los Pinos | -136.7 | 0.92 | 51.2 | 9 |
| OBJ-2CB73D6A7C5C | 6171 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -138 | 0.91 | 50.5 | 10 |
| OBJ-880FE206887F | 12410 | IslandScoutCamp_2 | IslandScoutCamp | Isla de los Pinos | -132.83 | 2.34 | 66.67 | 2 |
| OBJ-1028C0757C7D | 10817 | IslandGarrisonOutpost_11 | IslandGarrisonOutpost | Isla del Altar | 60 | 5.79 | 465 | 11 |
| OBJ-7BE42E5DD2C9 | 9815 | IslandGarrisonOutpost_7 | IslandGarrisonOutpost | Isla del Cuerno | -288.16 | 5.26 | 230.59 | 11 |
| OBJ-B512DB77FE7B | 2470 | PabloTheNamelessBody | unidentified-geometry-cluster | Isla del Cuervo | -47 | 2.05 | 8 | 104 |
| OBJ-53E075215641 | 2469 | PabloTheNameless | unidentified-geometry-cluster | Isla del Cuervo | -47 | 2.05 | 8 | 105 |
| OBJ-8D6CD51A2791 | 12815 | PoorNorseCastawayCamp | StarterCastawayCamp | Isla del Cuervo | -40 | 2.32 | 15.5 | 10 |
| OBJ-3E90C28E8889 | 12844 | DetailedNorseHearth | unidentified-geometry-cluster | Isla del Cuervo | -38.6 | 2.38 | 16.45 | 21 |
| OBJ-945C73DEF381 | 14226 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -1.078 | 2.855 | 21.185 | 5 |
| OBJ-56380FDA794C | 14041 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 4.876 | 2.364 | 22.27 | 5 |
| OBJ-1D33CD7A6B2A | 12350 | IslandScoutCamp_0 | IslandScoutCamp | Isla del Cuervo | 10.15 | 3.63 | 7.9 | 2 |
| OBJ-7E0FEB1217AA | 14104 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -0.249 | 3.726 | -36.325 | 5 |
| OBJ-1CD72DCF973A | 11387 | NorseBlacksmithForge_0 | NorseBlacksmithForge | Isla del Cuervo | 11.65 | 3.57 | -14.6 | 5 |
| OBJ-54862B8A8E09 | 11405 | ForgeHammerStand_0 | blacksmith-forge | Isla del Cuervo | 12.643 | 3.339 | -12.998 | 5 |
| OBJ-DE9AF8B130C5 | 13872 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 10.462 | 3.454 | -23.441 | 5 |
| OBJ-5B08C0121DCA | 13813 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 15.66 | 2.92 | 3.732 | 5 |
| OBJ-C6D2D60288A5 | 11355 | FirewoodRack_0 | unidentified-geometry-cluster | Isla del Cuervo | 15.99 | 1.05 | -5.15 | 9 |
| OBJ-B7D75B77581A | 13925 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 12.722 | 1.989 | 19.829 | 5 |
| OBJ-6874ED60161C | 14356 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 17.329 | 2.755 | -0.601 | 5 |
| OBJ-1F7526CE6B67 | 11845 | DetailedNorseHearth | unidentified-geometry-cluster | Isla del Cuervo | 17.69 | 2.58 | -6.35 | 21 |
| OBJ-BDC08504D28E | 14413 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 12.946 | 2.275 | -33.161 | 5 |
| OBJ-6A49A6AB00E7 | 14170 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 15.251 | 2.043 | -33.321 | 5 |
| OBJ-A0EE94B39E8D | 2710 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 24.69 | 0.9 | -13.35 | 10 |
| OBJ-DA6C9EB89166 | 2997 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 28.34 | 0.91 | -9.91 | 10 |
| OBJ-1A6B67FECD3A | 3284 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 28.69 | 0.91 | -16.35 | 10 |
| OBJ-8303578BE702 | 13752 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 29.385 | 1.034 | 10.949 | 5 |
| OBJ-443CD6DB6FBB | 13985 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 30.246 | 0.973 | 6.859 | 5 |
| OBJ-1FED5FD8A1A2 | 14293 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 30.067 | 1.171 | 14.189 | 5 |
| OBJ-F30C034D2CFE | 11416 | NorseWatchTower_0 | NorseWatchTower | Isla del Cuervo | 31.19 | 0.92 | -18.95 | 16 |
| OBJ-052B37734854 | 12325 | IslandOutpost_0 | IslandOutpostCamp | Isla del Cuervo | 33.05 | 1.01 | 6.05 | 12 |
| OBJ-14E98DB1B88F | 9066 | IslandGarrisonOutpost_4 | IslandGarrisonOutpost | Islote del Hielo | 144.65 | 4.99 | -134.1 | 11 |
| OBJ-84B8A0396D73 | 12445 | NorseGreatMeadHall_9 | NorseGreatHall | Skjoldheim | 468.2 | 4.46 | 98.6 | 17 |
| OBJ-9A8FCB0E9E87 | 10315 | IslandGarrisonOutpost_9 | IslandGarrisonOutpost | Skjoldheim | 470 | 4.56 | 100 | 11 |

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
