# EL SIN NOMBRE — Inspector único

- Una sola entrada ejecuta todas las comprobaciones y capturas.
- La inspección principal del mundo es de solo lectura: no mueve, oculta ni elimina construcciones.
- Las pruebas de reparación se ejecutan en un navegador de prueba independiente y desechable.
- Build: **0.6.409**
- Duración: **6083953 ms**

## Resultado de cada fase

| Fase | Estado | Duración | Código |
|---|---|---:|---:|
| Comparación gráfica móvil S26 Ultra ANTES/DESPUÉS + FPS — cuatro fases horarias | skipped | 0 ms | — |
| Informe visual ANTES/DESPUÉS y mapas de diferencias | skipped | 0 ms | — |
| Arranque del juego y modelo vikingo real | failed | 943849 ms | 1 |
| Texturas, carga y preparación de cámara | passed | 103771 ms | 0 |
| Cimentación, estructuras y simulación de reparación en entorno desechable | passed | 82525 ms | 0 |
| Referencias costeras, agua, visibilidad y capturas de entorno | passed | 722505 ms | 0 |
| Inventario completo, identidades y cámaras desde el agua | passed | 3994440 ms | 0 |
| Capturas visuales y diagnóstico de fauna terrestre | passed | 225950 ms | 0 |
| Lámina e informe visual de fauna | passed | 806 ms | 0 |
| Informe visual unificado de estructuras | passed | 9580 ms | 0 |
| Lámina de referencias costeras | passed | 6297 ms | 0 |

## Fauna 3D — capturas e informe

- Animales y aves detectados: **8**
- Vistas verificadas: **40**
- Avisos de geometría, rig, textura o animación: **0**
- Lámina: **artifacts/fauna-visual-captures/fauna-contact-sheet.jpg**
- Informe: **artifacts/fauna-visual-captures/fauna-inspection-report.md**

| Actor | Especie | Rig | Mallas visibles/total | Vértices skin | Huesos | Texturas | Clips | Dimensiones (m) |
|---|---|---|---:|---:|---:|---:|---:|---|
| RealSeagullActor_0 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.5268 × 0.2036 × 0.625 |
| RealSeagullActor_1 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.6168 × 0.5032 × 0.3886 |
| RealSeagullActor_2 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.5995 × 0.4752 × 0.3711 |
| RealSeagullActor_3 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.5947 × 0.4913 × 0.5597 |
| RealSeagullActor_4 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.6205 × 0.5238 × 0.5694 |
| WildlifeActor_deer_0 | deer | Óseo | 7/7 | 4276 | 48 | 0 | 13 | 0.3795 × 1.3348 × 1.4629 |
| WildlifeActor_stag_1 | stag | Óseo | 6/6 | 4203 | 40 | 0 | 13 | 0.8426 × 1.8154 × 1.6448 |
| WildlifeActor_wolf_2 | wolf | Óseo | 4/4 | 3994 | 53 | 0 | 12 | 0.3233 × 0.748 × 1.5597 |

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
| OBJ-C4C6C7355F03 | 11797 | ForgeHammerStand_3 | blacksmith-forge | Bahía de Hrafn | 19.95 | 0.92 | 141.35 | 5 |
| OBJ-A6E4F74E3785 | 11779 | NorseBlacksmithForge_3 | NorseBlacksmithForge | Bahía de Hrafn | 21.2 | 0.92 | 141.1 | 5 |
| OBJ-6A6E8A4942ED | 12417 | IslandOutpost_3 | IslandOutpostCamp | Bahía de Hrafn | 16.32 | 0.97 | 146.32 | 12 |
| OBJ-F34901FBEEB0 | 11808 | NorseWatchTower_3 | NorseWatchTower | Bahía de Hrafn | 38.5 | 1.11 | 135.4 | 16 |
| OBJ-02A142CAB1E7 | 8054 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 35 | 0.91 | 138.5 | 10 |
| OBJ-592F36D80757 | 7480 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 28 | 0.9 | 143 | 10 |
| OBJ-1C67F1BC3167 | 7767 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 22 | 0.91 | 148.5 | 10 |
| OBJ-94B4DEDC651A | 12207 | DetailedNorseHearth | unidentified-geometry-cluster | Bahía de Hrafn | 25 | 0.92 | 148 | 21 |
| OBJ-4EF38F7E48DC | 11747 | FirewoodRack_3 | unidentified-geometry-cluster | Bahía de Hrafn | 23.3 | 0.92 | 149.2 | 9 |
| OBJ-704AABA25B55 | 12442 | IslandScoutCamp_3 | IslandScoutCamp | Bahía de Hrafn | 19.67 | 1.42 | 162.42 | 2 |
| OBJ-B8760C9720C7 | 9565 | IslandGarrisonOutpost_6 | IslandGarrisonOutpost | Cabo de Bruma | 285.32 | 4.2 | 154.82 | 11 |
| OBJ-BE5FDDEBB694 | — | NorseCoastalBeacon_12 | unregistered-structural-root | Cabo del Vigía | -45 | 4.86 | -465 | 5 |
| OBJ-BE41FDEC418F | 11073 | IslandGarrisonOutpost_12 | IslandGarrisonOutpost | Cabo del Vigía | -41.92 | 5.56 | -466.42 | 11 |
| OBJ-C81BE7E4141F | 10071 | IslandGarrisonOutpost_8 | IslandGarrisonOutpost | Costa de las Tormentas | 292.04 | 5.91 | -264.71 | 11 |
| OBJ-06B6F5E397E2 | 11537 | ForgeHammerStand_1 | blacksmith-forge | Costa de Skall | 126.95 | 0.92 | 12.35 | 5 |
| OBJ-EF02B103FDC1 | 11519 | NorseBlacksmithForge_1 | NorseBlacksmithForge | Costa de Skall | 128.2 | 0.92 | 12.1 | 5 |
| OBJ-37A1BA8A0933 | 12382 | IslandScoutCamp_1 | IslandScoutCamp | Costa de Skall | 126.69 | 0.81 | 31.94 | 2 |
| OBJ-08C829B390D5 | 4587 | WeatheredNorseHut | NorseHut | Costa de Skall | 129 | 0.91 | 19.5 | 10 |
| OBJ-C8261F4989E1 | 11487 | FirewoodRack_1 | unidentified-geometry-cluster | Costa de Skall | 130.3 | 0.92 | 20.2 | 9 |
| OBJ-DDEC62F8D0D5 | 11967 | DetailedNorseHearth | unidentified-geometry-cluster | Costa de Skall | 132 | 0.92 | 19 | 21 |
| OBJ-6D02204DEAC4 | 4300 | WeatheredNorseHut | NorseHut | Costa de Skall | 135 | 0.9 | 14 | 10 |
| OBJ-AFA35392FF3B | 12357 | IslandOutpost_1 | IslandOutpostCamp | Costa de Skall | 134.59 | 0.93 | 29.34 | 12 |
| OBJ-9E374D064FDC | 11548 | NorseWatchTower_1 | NorseWatchTower | Costa de Skall | 141.04 | 0.92 | 5.79 | 16 |
| OBJ-87B685C045C3 | 4874 | WeatheredNorseHut | NorseHut | Costa de Skall | 142 | 0.91 | 9.5 | 10 |
| OBJ-AC192DB4325D | 9315 | IslandGarrisonOutpost_5 | IslandGarrisonOutpost | Isla de las Cenizas | -141.87 | 5.15 | -125.12 | 11 |
| OBJ-51A9AB3A27B3 | 10567 | IslandGarrisonOutpost_10 | IslandGarrisonOutpost | Isla de los Juramentos | -470 | 5.66 | -310 | 11 |
| OBJ-AC1477A10C93 | 12626 | NorseThingstead_10 | unregistered-structural-root | Isla de los Juramentos | -470 | 5.66 | -310 | 5 |
| OBJ-FEC558B2BF4B | 11678 | NorseWatchTower_2 | NorseWatchTower | Isla de los Pinos | -121.5 | 0.98 | 37.4 | 16 |
| OBJ-6A3F7C23FB37 | 6460 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -125 | 0.91 | 40.5 | 10 |
| OBJ-6BAD2D36F7E2 | 5886 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -132 | 0.9 | 45 | 10 |
| OBJ-2C3B80325136 | 12387 | IslandOutpost_2 | IslandOutpostCamp | Isla de los Pinos | -129.43 | 0.92 | 51.32 | 12 |
| OBJ-BB97C5F9276F | 12087 | DetailedNorseHearth | unidentified-geometry-cluster | Isla de los Pinos | -135 | 0.92 | 50 | 21 |
| OBJ-AA1E7AA8185A | 11649 | NorseBlacksmithForge_2 | NorseBlacksmithForge | Isla de los Pinos | -138.8 | 0.92 | 43.1 | 5 |
| OBJ-47D4A82265C3 | 11667 | ForgeHammerStand_2 | blacksmith-forge | Isla de los Pinos | -140.05 | 0.92 | 43.35 | 5 |
| OBJ-1CCB78E9DA1D | 11617 | FirewoodRack_2 | unidentified-geometry-cluster | Isla de los Pinos | -136.7 | 0.92 | 51.2 | 9 |
| OBJ-F36B3D2A882B | 6173 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -138 | 0.91 | 50.5 | 10 |
| OBJ-E11252F31F10 | 12412 | IslandScoutCamp_2 | IslandScoutCamp | Isla de los Pinos | -132.83 | 2.34 | 66.67 | 2 |
| OBJ-0C9BCEA6BDB2 | 10819 | IslandGarrisonOutpost_11 | IslandGarrisonOutpost | Isla del Altar | 60 | 5.79 | 465 | 11 |
| OBJ-F26ACCE46B4F | 9817 | IslandGarrisonOutpost_7 | IslandGarrisonOutpost | Isla del Cuerno | -288.16 | 5.26 | 230.59 | 11 |
| OBJ-1BE747190DC7 | 2472 | PabloTheNamelessBody | unidentified-geometry-cluster | Isla del Cuervo | -47 | 2.05 | 8 | 104 |
| OBJ-D8F5376542B1 | 2471 | PabloTheNameless | unidentified-geometry-cluster | Isla del Cuervo | -47 | 2.05 | 8 | 105 |
| OBJ-12FFD11D37EC | 12817 | PoorNorseCastawayCamp | StarterCastawayCamp | Isla del Cuervo | -40 | 2.32 | 15.5 | 10 |
| OBJ-C247531CEDD0 | 12846 | DetailedNorseHearth | unidentified-geometry-cluster | Isla del Cuervo | -38.6 | 2.38 | 16.45 | 21 |
| OBJ-A12666A44B33 | 14400 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -18.935 | 3.557 | 18.734 | 5 |
| OBJ-D73A2085612F | 14220 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -24.933 | 2.164 | 26.262 | 5 |
| OBJ-5F8C6005CEDB | 13754 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 0.297 | 2.717 | 22.213 | 5 |
| OBJ-A34BAB4929F9 | 14113 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -2.335 | 2.369 | 27.34 | 5 |
| OBJ-F2B6D05B5956 | 12352 | IslandScoutCamp_0 | IslandScoutCamp | Isla del Cuervo | 10.15 | 3.63 | 7.9 | 2 |
| OBJ-D7807FEC7589 | 11389 | NorseBlacksmithForge_0 | NorseBlacksmithForge | Isla del Cuervo | 12.4 | 3.85 | -10.85 | 5 |
| OBJ-F368782170D3 | 11407 | ForgeHammerStand_0 | blacksmith-forge | Isla del Cuervo | 12.643 | 3.339 | -12.998 | 5 |
| OBJ-3128F72617C8 | 14050 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 14.985 | 3.113 | 2.9 | 5 |
| OBJ-4A5564DFA01F | 11357 | FirewoodRack_0 | unidentified-geometry-cluster | Isla del Cuervo | 15.99 | 1.05 | -5.15 | 9 |
| OBJ-FEF72E2F7FCC | 14276 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 12.951 | 1.828 | 23.132 | 5 |
| OBJ-432254C84961 | 11847 | DetailedNorseHearth | unidentified-geometry-cluster | Isla del Cuervo | 17.69 | 2.58 | -6.35 | 21 |
| OBJ-D8EA1CDC94A5 | 13935 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 15.015 | 2.572 | -25.849 | 5 |
| OBJ-9C7AA9EBD343 | 14339 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 21.18 | 2.221 | 3.462 | 5 |
| OBJ-889BEDFD9DF4 | 13875 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 20.112 | 1.782 | 13.747 | 5 |
| OBJ-036A3E25E0A3 | 2712 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 24.69 | 0.9 | -13.35 | 10 |
| OBJ-6161A7EFF0F4 | 13810 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 21.95 | 1.609 | -29.999 | 5 |
| OBJ-0F51934989E5 | 13994 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 26.806 | 1.501 | 13.688 | 5 |
| OBJ-5EDCB24AA147 | 2999 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 28.34 | 0.91 | -9.91 | 10 |
| OBJ-598337E729D6 | 3286 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 28.69 | 0.91 | -16.35 | 10 |
| OBJ-DD8BEB211B87 | 11418 | NorseWatchTower_0 | NorseWatchTower | Isla del Cuervo | 31.19 | 0.92 | -18.95 | 16 |
| OBJ-AB26485BD86A | 12327 | IslandOutpost_0 | IslandOutpostCamp | Isla del Cuervo | 33.05 | 1.01 | 6.05 | 12 |
| OBJ-1AB5339A52A5 | 9068 | IslandGarrisonOutpost_4 | IslandGarrisonOutpost | Islote del Hielo | 144.65 | 4.99 | -134.1 | 11 |
| OBJ-70508F45293B | 12447 | NorseGreatMeadHall_9 | NorseGreatHall | Skjoldheim | 468.2 | 4.46 | 98.6 | 17 |
| OBJ-3A3EA87350ED | 10317 | IslandGarrisonOutpost_9 | IslandGarrisonOutpost | Skjoldheim | 470 | 4.56 | 100 | 11 |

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
