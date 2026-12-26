# EL SIN NOMBRE — Inspector único

- Una sola entrada ejecuta todas las comprobaciones y capturas.
- La inspección principal del mundo es de solo lectura: no mueve, oculta ni elimina construcciones.
- Las pruebas de reparación se ejecutan en un navegador de prueba independiente y desechable.
- Build: **0.6.404**
- Duración: **2442218 ms**

## Resultado de cada fase

| Fase | Estado | Duración | Código |
|---|---|---:|---:|
| Arranque del juego y modelo vikingo real | passed | 334984 ms | 0 |
| Texturas, carga y preparación de cámara | failed | 151816 ms | 2 |
| Cimentación, estructuras y simulación de reparación en entorno desechable | failed | 90166 ms | 2 |
| Referencias costeras, agua, visibilidad y capturas de entorno | failed | 110695 ms | 1 |
| Inventario completo, identidades y cámaras desde el agua | timed_out | 1207110 ms | — |
| Capturas visuales y diagnóstico de fauna terrestre | passed | 269838 ms | 0 |
| Lámina e informe visual de fauna | passed | 828 ms | 0 |
| Informe visual unificado de estructuras | passed | 3400 ms | 0 |
| Lámina de referencias costeras | failed | 50 ms | 1 |
| Comparación gráfica móvil S26 Ultra ANTES/DESPUÉS + FPS — cuatro fases horarias | failed | 273124 ms | 1 |
| Informe visual ANTES/DESPUÉS y mapas de diferencias | failed | 53 ms | 1 |
| Guardar capturas en el historial del Inspector | failed | 0 ms | 1 |

## Fauna 3D — capturas e informe

- Animales y aves detectados: **8**
- Vistas verificadas: **40**
- Avisos de geometría, rig, textura o animación: **0**
- Lámina: **artifacts/fauna-visual-captures/fauna-contact-sheet.jpg**
- Informe: **artifacts/fauna-visual-captures/fauna-inspection-report.md**

| Actor | Especie | Rig | Mallas visibles/total | Vértices skin | Huesos | Texturas | Clips | Dimensiones (m) |
|---|---|---|---:|---:|---:|---:|---:|---|
| RealSeagullActor_0 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.5793 × 0.2206 × 0.6622 |
| RealSeagullActor_1 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.5896 × 0.4914 × 0.3123 |
| RealSeagullActor_2 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.6063 × 0.4729 × 0.4643 |
| RealSeagullActor_3 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.6241 × 0.5129 × 0.3803 |
| RealSeagullActor_4 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.6392 × 0.5059 × 0.5124 |
| WildlifeActor_deer_0 | deer | Óseo | 7/7 | 4276 | 48 | 0 | 13 | 0.4733 × 1.3861 × 1.5201 |
| WildlifeActor_stag_1 | stag | Óseo | 6/6 | 4203 | 40 | 0 | 13 | 0.8412 × 1.7504 × 1.6307 |
| WildlifeActor_wolf_2 | wolf | Óseo | 4/4 | 3994 | 53 | 0 | 12 | 0.3232 × 0.7314 × 1.5637 |

## Inventario de estructuras

- Islas: **13**
- Objetos estructurales candidatos: **68**
- Cabañas registradas: **12**
- Campamentos: **8**
- Guarniciones: **9**
- Texturas pendientes detectadas: **1**
- Cámaras: **40 / 98**
- Fallos de cámara: **27**

## Comparación visual antes/después

- Fases capturadas: **0 / 4**
- Semilla compartida: **20261110**
- Informe: **artifacts/hrafn-before-after/report.md**

## Lista de estructuras detectadas

| Código | ID interno | Nombre | Tipo | Isla | X | Y | Z | Mallas |
|---|---:|---|---|---|---:|---:|---:|---:|
| OBJ-F3EDF93EF2A8 | 11785 | ForgeHammerStand_3 | blacksmith-forge | Bahía de Hrafn | 19.95 | 0.92 | 141.35 | 5 |
| OBJ-162C0DBF067A | 11767 | NorseBlacksmithForge_3 | NorseBlacksmithForge | Bahía de Hrafn | 21.2 | 0.92 | 141.1 | 5 |
| OBJ-B4E92AE6FB87 | 12405 | IslandOutpost_3 | IslandOutpostCamp | Bahía de Hrafn | 16.32 | 0.97 | 146.32 | 12 |
| OBJ-2B910683326B | 11796 | NorseWatchTower_3 | NorseWatchTower | Bahía de Hrafn | 38.5 | 1.11 | 135.4 | 16 |
| OBJ-27ADC117A5A3 | 8042 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 35 | 0.91 | 138.5 | 10 |
| OBJ-2080477E31B4 | 7468 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 28 | 0.9 | 143 | 10 |
| OBJ-A67DCED1B373 | 7755 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 22 | 0.91 | 148.5 | 10 |
| OBJ-22782ECDE831 | 12195 | DetailedNorseHearth | unidentified-geometry-cluster | Bahía de Hrafn | 25 | 0.92 | 148 | 21 |
| OBJ-51BD02A2AA11 | 11735 | FirewoodRack_3 | unidentified-geometry-cluster | Bahía de Hrafn | 23.3 | 0.92 | 149.2 | 9 |
| OBJ-F30AEA3849A1 | 12430 | IslandScoutCamp_3 | IslandScoutCamp | Bahía de Hrafn | 19.67 | 1.42 | 162.42 | 2 |
| OBJ-008C4C3E9739 | 9553 | IslandGarrisonOutpost_6 | IslandGarrisonOutpost | Cabo de Bruma | 285.32 | 4.2 | 154.82 | 11 |
| OBJ-BE5FDDEBB694 | — | NorseCoastalBeacon_12 | unregistered-structural-root | Cabo del Vigía | -45 | 4.86 | -465 | 5 |
| OBJ-D1A36A05A1C0 | 11061 | IslandGarrisonOutpost_12 | IslandGarrisonOutpost | Cabo del Vigía | -41.92 | 5.56 | -466.42 | 11 |
| OBJ-11BF928DEAE3 | 10059 | IslandGarrisonOutpost_8 | IslandGarrisonOutpost | Costa de las Tormentas | 292.04 | 5.91 | -264.71 | 11 |
| OBJ-9209D5F4110E | 11525 | ForgeHammerStand_1 | blacksmith-forge | Costa de Skall | 126.95 | 0.92 | 12.35 | 5 |
| OBJ-CA376AFFD12B | 11507 | NorseBlacksmithForge_1 | NorseBlacksmithForge | Costa de Skall | 128.2 | 0.92 | 12.1 | 5 |
| OBJ-A3140CB874C6 | 12370 | IslandScoutCamp_1 | IslandScoutCamp | Costa de Skall | 126.69 | 0.81 | 31.94 | 2 |
| OBJ-BF45B4798EA4 | 4575 | WeatheredNorseHut | NorseHut | Costa de Skall | 129 | 0.91 | 19.5 | 10 |
| OBJ-4C39CDC26E9E | 11475 | FirewoodRack_1 | unidentified-geometry-cluster | Costa de Skall | 130.3 | 0.92 | 20.2 | 9 |
| OBJ-27D174ECA383 | 11955 | DetailedNorseHearth | unidentified-geometry-cluster | Costa de Skall | 132 | 0.92 | 19 | 21 |
| OBJ-706D1EB716BD | 4288 | WeatheredNorseHut | NorseHut | Costa de Skall | 135 | 0.9 | 14 | 10 |
| OBJ-567D2B4A5ED6 | 12345 | IslandOutpost_1 | IslandOutpostCamp | Costa de Skall | 134.59 | 0.93 | 29.34 | 12 |
| OBJ-F229B6C7FC57 | 11536 | NorseWatchTower_1 | NorseWatchTower | Costa de Skall | 141.04 | 0.92 | 5.79 | 16 |
| OBJ-4B3295C1A27D | 4862 | WeatheredNorseHut | NorseHut | Costa de Skall | 142 | 0.91 | 9.5 | 10 |
| OBJ-A79E98201B3B | 9303 | IslandGarrisonOutpost_5 | IslandGarrisonOutpost | Isla de las Cenizas | -141.87 | 5.15 | -125.12 | 11 |
| OBJ-283D7A950795 | 10555 | IslandGarrisonOutpost_10 | IslandGarrisonOutpost | Isla de los Juramentos | -470 | 5.66 | -310 | 11 |
| OBJ-FF099EA96638 | 12614 | NorseThingstead_10 | unregistered-structural-root | Isla de los Juramentos | -470 | 5.66 | -310 | 5 |
| OBJ-7FCD42481C8A | 11666 | NorseWatchTower_2 | NorseWatchTower | Isla de los Pinos | -121.5 | 0.98 | 37.4 | 16 |
| OBJ-C1D887910107 | 6448 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -125 | 0.91 | 40.5 | 10 |
| OBJ-C7DF049F5D98 | 5874 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -132 | 0.9 | 45 | 10 |
| OBJ-42A0D230F195 | 12375 | IslandOutpost_2 | IslandOutpostCamp | Isla de los Pinos | -129.43 | 0.92 | 51.32 | 12 |
| OBJ-AA44BE7F2C5E | 12075 | DetailedNorseHearth | unidentified-geometry-cluster | Isla de los Pinos | -135 | 0.92 | 50 | 21 |
| OBJ-2EBB119A14FA | 11637 | NorseBlacksmithForge_2 | NorseBlacksmithForge | Isla de los Pinos | -138.8 | 0.92 | 43.1 | 5 |
| OBJ-00C6D5B96F7E | 11655 | ForgeHammerStand_2 | blacksmith-forge | Isla de los Pinos | -140.05 | 0.92 | 43.35 | 5 |
| OBJ-81A357C08367 | 11605 | FirewoodRack_2 | unidentified-geometry-cluster | Isla de los Pinos | -136.7 | 0.92 | 51.2 | 9 |
| OBJ-607BEF3DD9DE | 6161 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -138 | 0.91 | 50.5 | 10 |
| OBJ-0797F339DEB9 | 12400 | IslandScoutCamp_2 | IslandScoutCamp | Isla de los Pinos | -132.83 | 2.34 | 66.67 | 2 |
| OBJ-F644B49A706C | 10807 | IslandGarrisonOutpost_11 | IslandGarrisonOutpost | Isla del Altar | 60 | 5.79 | 465 | 11 |
| OBJ-5B5A2E40C046 | 9805 | IslandGarrisonOutpost_7 | IslandGarrisonOutpost | Isla del Cuerno | -288.16 | 5.26 | 230.59 | 11 |
| OBJ-DFAF179B0CFF | 2460 | PabloTheNamelessBody | unidentified-geometry-cluster | Isla del Cuervo | -47 | 2.05 | 8 | 104 |
| OBJ-C3647FCC8889 | 2459 | PabloTheNameless | unidentified-geometry-cluster | Isla del Cuervo | -47 | 2.05 | 8 | 105 |
| OBJ-033EFDF888AD | 12805 | PoorNorseCastawayCamp | StarterCastawayCamp | Isla del Cuervo | -40 | 2.32 | 15.5 | 10 |
| OBJ-566CAB944F67 | 12834 | DetailedNorseHearth | unidentified-geometry-cluster | Isla del Cuervo | -38.6 | 2.38 | 16.45 | 21 |
| OBJ-4C4630036FB2 | 14060 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -21.876 | 3.503 | 18.506 | 5 |
| OBJ-969D5822471C | 14352 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -16.942 | 3.296 | 21.231 | 5 |
| OBJ-9AB4326F7357 | 14414 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -13.819 | 3.758 | 17.462 | 5 |
| OBJ-DA0EB81938B5 | 14290 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -5.717 | 3.313 | 19.782 | 5 |
| OBJ-21D2C8C71CF1 | 13742 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 1.72 | 3.046 | 20.13 | 5 |
| OBJ-A2FC5F9204DF | 12340 | IslandScoutCamp_0 | IslandScoutCamp | Isla del Cuervo | 10.15 | 3.63 | 7.9 | 2 |
| OBJ-5DBC252E7D8E | 11377 | NorseBlacksmithForge_0 | NorseBlacksmithForge | Isla del Cuervo | 11.65 | 3.57 | -14.6 | 5 |
| OBJ-40E063ECD69F | 13997 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 7.4 | 1.782 | 25.243 | 5 |
| OBJ-09F718FF974A | 14226 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 9.035 | 3.666 | -23.424 | 5 |
| OBJ-FB1F82D40362 | 11395 | ForgeHammerStand_0 | blacksmith-forge | Isla del Cuervo | 12.643 | 3.339 | -12.998 | 5 |
| OBJ-D8C4D83AFFC2 | 11345 | FirewoodRack_0 | unidentified-geometry-cluster | Isla del Cuervo | 15.99 | 1.05 | -5.15 | 9 |
| OBJ-3EA0CF12962F | 11835 | DetailedNorseHearth | unidentified-geometry-cluster | Isla del Cuervo | 17.69 | 2.58 | -6.35 | 21 |
| OBJ-1B468D6531CE | 13938 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 6.504 | 1.492 | 36.004 | 5 |
| OBJ-4C0D753D66D9 | 14169 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 18.671 | 1.943 | 14.676 | 5 |
| OBJ-FCEB466C0576 | 13803 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 14.471 | 2.313 | -30.351 | 5 |
| OBJ-07F4675F73E3 | 2987 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 21.59 | 0.91 | -17.41 | 10 |
| OBJ-CE3F14C84AB2 | 13869 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 20.537 | 1.436 | -26.48 | 5 |
| OBJ-AF8C6A918DF8 | 2700 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 24.69 | 0.9 | -13.35 | 10 |
| OBJ-4EBE96BD9435 | 14113 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 23.359 | 1.722 | 18.497 | 5 |
| OBJ-5D0D6004FABE | 3274 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 28.69 | 0.91 | -16.35 | 10 |
| OBJ-B87F7E04382E | 11406 | NorseWatchTower_0 | NorseWatchTower | Isla del Cuervo | 31.19 | 0.92 | -18.95 | 16 |
| OBJ-E1E1BC812E1A | 12315 | IslandOutpost_0 | IslandOutpostCamp | Isla del Cuervo | 33.05 | 1.01 | 6.05 | 12 |
| OBJ-1FBFD5BFE4B3 | 9056 | IslandGarrisonOutpost_4 | IslandGarrisonOutpost | Islote del Hielo | 144.65 | 4.99 | -134.1 | 11 |
| OBJ-F5B91B17BF53 | 12435 | NorseGreatMeadHall_9 | NorseGreatHall | Skjoldheim | 468.2 | 4.46 | 98.6 | 17 |
| OBJ-61A1AA27815D | 10305 | IslandGarrisonOutpost_9 | IslandGarrisonOutpost | Skjoldheim | 470 | 4.56 | 100 | 11 |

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
- artifacts/hrafn-before-after/manifest.json
- artifacts/hrafn-before-after/report.md
- artifacts/hrafn-before-after/before/
- artifacts/hrafn-before-after/after/
- artifacts/hrafn-before-after/comparison-dawn.jpg
- artifacts/hrafn-before-after/comparison-noon.jpg
- artifacts/hrafn-before-after/comparison-dusk.jpg
- artifacts/hrafn-before-after/comparison-midnight.jpg
- artifacts/hrafn-before-after/difference-dawn.png
- artifacts/hrafn-before-after/difference-noon.png
- artifacts/hrafn-before-after/difference-dusk.png
- artifacts/hrafn-before-after/difference-midnight.png

## Observaciones

- Cada estructura conserva su código, nombre, ID interno si está disponible, isla, coordenadas y geometría.
- Las estructuras que no se puedan clasificar quedan como candidatas pendientes; no se descartan silenciosamente.
- Un resultado fallido o incompleto se conserva en el informe y en el manifiesto.
