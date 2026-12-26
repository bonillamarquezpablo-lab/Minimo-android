# EL SIN NOMBRE — Inspector único

- Una sola entrada ejecuta todas las comprobaciones y capturas.
- La inspección principal del mundo es de solo lectura: no mueve, oculta ni elimina construcciones.
- Las pruebas de reparación se ejecutan en un navegador de prueba independiente y desechable.
- Build: **0.6.409**
- Duración: **2058070 ms**

## Resultado de cada fase

| Fase | Estado | Duración | Código |
|---|---|---:|---:|
| Arranque del juego y modelo vikingo real | passed | 207711 ms | 0 |
| Texturas, carga y preparación de cámara | failed | 121495 ms | 2 |
| Cimentación, estructuras y simulación de reparación en entorno desechable | failed | 63685 ms | 2 |
| Referencias costeras, agua, visibilidad y capturas de entorno | failed | 60400 ms | 1 |
| Inventario completo, identidades y cámaras desde el agua | timed_out | 1207109 ms | — |
| Capturas visuales y diagnóstico de fauna terrestre | passed | 220138 ms | 0 |
| Lámina e informe visual de fauna | passed | 576 ms | 0 |
| Informe visual unificado de estructuras | passed | 3948 ms | 0 |
| Lámina de referencias costeras | failed | 34 ms | 1 |
| Comparación gráfica móvil S26 Ultra ANTES/DESPUÉS + FPS — cuatro fases horarias | failed | 172808 ms | 1 |
| Informe visual ANTES/DESPUÉS y mapas de diferencias | failed | 35 ms | 1 |
| Guardar capturas en el historial del Inspector | failed | 0 ms | 1 |

## Fauna 3D — capturas e informe

- Animales y aves detectados: **8**
- Vistas verificadas: **40**
- Avisos de geometría, rig, textura o animación: **0**
- Lámina: **artifacts/fauna-visual-captures/fauna-contact-sheet.jpg**
- Informe: **artifacts/fauna-visual-captures/fauna-inspection-report.md**

| Actor | Especie | Rig | Mallas visibles/total | Vértices skin | Huesos | Texturas | Clips | Dimensiones (m) |
|---|---|---|---:|---:|---:|---:|---:|---|
| RealSeagullActor_0 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.5957 × 0.2511 × 0.4802 |
| RealSeagullActor_1 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.4285 × 0.5093 × 0.6325 |
| RealSeagullActor_2 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.5051 × 0.4677 × 0.5981 |
| RealSeagullActor_3 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.5968 × 0.5116 × 0.5633 |
| RealSeagullActor_4 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.6284 × 0.5078 × 0.4704 |
| WildlifeActor_deer_0 | deer | Óseo | 7/7 | 4276 | 48 | 0 | 13 | 0.8135 × 1.3247 × 1.5184 |
| WildlifeActor_stag_1 | stag | Óseo | 6/6 | 4203 | 40 | 0 | 13 | 1.2836 × 1.7832 × 1.7487 |
| WildlifeActor_wolf_2 | wolf | Óseo | 4/4 | 3994 | 53 | 0 | 12 | 0.7049 × 0.7419 × 1.4418 |

## Inventario de estructuras

- Islas: **13**
- Objetos estructurales candidatos: **68**
- Cabañas registradas: **12**
- Campamentos: **8**
- Guarniciones: **9**
- Texturas pendientes detectadas: **1**
- Cámaras: **59 / 98**
- Fallos de cámara: **37**

## Comparación visual antes/después

- Fases capturadas: **0 / 4**
- Semilla compartida: **20261110**
- Informe: **artifacts/hrafn-before-after/report.md**

## Lista de estructuras detectadas

| Código | ID interno | Nombre | Tipo | Isla | X | Y | Z | Mallas |
|---|---:|---|---|---|---:|---:|---:|---:|
| OBJ-244AAE95BB7F | 11793 | ForgeHammerStand_3 | blacksmith-forge | Bahía de Hrafn | 19.95 | 0.92 | 141.35 | 5 |
| OBJ-1CA5E2BE5B8C | 11775 | NorseBlacksmithForge_3 | NorseBlacksmithForge | Bahía de Hrafn | 21.2 | 0.92 | 141.1 | 5 |
| OBJ-D15CE8EA3AAC | 12413 | IslandOutpost_3 | IslandOutpostCamp | Bahía de Hrafn | 16.32 | 0.97 | 146.32 | 12 |
| OBJ-2DE5BBFB3138 | 11804 | NorseWatchTower_3 | NorseWatchTower | Bahía de Hrafn | 38.5 | 1.11 | 135.4 | 16 |
| OBJ-3889F066EAC1 | 8050 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 35 | 0.91 | 138.5 | 10 |
| OBJ-56F9E392E168 | 7476 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 28 | 0.9 | 143 | 10 |
| OBJ-A1DB96AB90CE | 7763 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 22 | 0.91 | 148.5 | 10 |
| OBJ-349668787596 | 12203 | DetailedNorseHearth | unidentified-geometry-cluster | Bahía de Hrafn | 25 | 0.92 | 148 | 21 |
| OBJ-8004FE19EE52 | 11743 | FirewoodRack_3 | unidentified-geometry-cluster | Bahía de Hrafn | 23.3 | 0.92 | 149.2 | 9 |
| OBJ-EBFBDE67773C | 12438 | IslandScoutCamp_3 | IslandScoutCamp | Bahía de Hrafn | 19.67 | 1.42 | 162.42 | 2 |
| OBJ-781C57BB9A3D | 9561 | IslandGarrisonOutpost_6 | IslandGarrisonOutpost | Cabo de Bruma | 285.32 | 4.2 | 154.82 | 11 |
| OBJ-BE5FDDEBB694 | — | NorseCoastalBeacon_12 | unregistered-structural-root | Cabo del Vigía | -45 | 4.86 | -465 | 5 |
| OBJ-275470D958CB | 11069 | IslandGarrisonOutpost_12 | IslandGarrisonOutpost | Cabo del Vigía | -41.92 | 5.56 | -466.42 | 11 |
| OBJ-494D66A75370 | 10067 | IslandGarrisonOutpost_8 | IslandGarrisonOutpost | Costa de las Tormentas | 292.04 | 5.91 | -264.71 | 11 |
| OBJ-A48CF3458AB6 | 11533 | ForgeHammerStand_1 | blacksmith-forge | Costa de Skall | 126.95 | 0.92 | 12.35 | 5 |
| OBJ-E56E80DD6198 | 11515 | NorseBlacksmithForge_1 | NorseBlacksmithForge | Costa de Skall | 128.2 | 0.92 | 12.1 | 5 |
| OBJ-844DDCE110FF | 12378 | IslandScoutCamp_1 | IslandScoutCamp | Costa de Skall | 126.69 | 0.81 | 31.94 | 2 |
| OBJ-13787384491E | 4583 | WeatheredNorseHut | NorseHut | Costa de Skall | 129 | 0.91 | 19.5 | 10 |
| OBJ-4809869EBD36 | 11483 | FirewoodRack_1 | unidentified-geometry-cluster | Costa de Skall | 130.3 | 0.92 | 20.2 | 9 |
| OBJ-62CF08FB5D46 | 11963 | DetailedNorseHearth | unidentified-geometry-cluster | Costa de Skall | 132 | 0.92 | 19 | 21 |
| OBJ-F2A0EEC54DAA | 4296 | WeatheredNorseHut | NorseHut | Costa de Skall | 135 | 0.9 | 14 | 10 |
| OBJ-43C6BFA6D187 | 12353 | IslandOutpost_1 | IslandOutpostCamp | Costa de Skall | 134.59 | 0.93 | 29.34 | 12 |
| OBJ-A6F7C5565A54 | 11544 | NorseWatchTower_1 | NorseWatchTower | Costa de Skall | 141.04 | 0.92 | 5.79 | 16 |
| OBJ-81CA7EB39E16 | 4870 | WeatheredNorseHut | NorseHut | Costa de Skall | 142 | 0.91 | 9.5 | 10 |
| OBJ-9D548675107F | 9311 | IslandGarrisonOutpost_5 | IslandGarrisonOutpost | Isla de las Cenizas | -141.87 | 5.15 | -125.12 | 11 |
| OBJ-10FC7EBBBDDF | 10563 | IslandGarrisonOutpost_10 | IslandGarrisonOutpost | Isla de los Juramentos | -470 | 5.66 | -310 | 11 |
| OBJ-262E033EA641 | 12622 | NorseThingstead_10 | unregistered-structural-root | Isla de los Juramentos | -470 | 5.66 | -310 | 5 |
| OBJ-152434AA3BE5 | 11674 | NorseWatchTower_2 | NorseWatchTower | Isla de los Pinos | -121.5 | 0.98 | 37.4 | 16 |
| OBJ-E34F4C1AA267 | 6456 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -125 | 0.91 | 40.5 | 10 |
| OBJ-2AC77F90B942 | 5882 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -132 | 0.9 | 45 | 10 |
| OBJ-198A810DA3DC | 12383 | IslandOutpost_2 | IslandOutpostCamp | Isla de los Pinos | -129.43 | 0.92 | 51.32 | 12 |
| OBJ-FDCA8AA90DF0 | 12083 | DetailedNorseHearth | unidentified-geometry-cluster | Isla de los Pinos | -135 | 0.92 | 50 | 21 |
| OBJ-14DAE82D8DD5 | 11645 | NorseBlacksmithForge_2 | NorseBlacksmithForge | Isla de los Pinos | -138.8 | 0.92 | 43.1 | 5 |
| OBJ-50602C3DD6B4 | 11663 | ForgeHammerStand_2 | blacksmith-forge | Isla de los Pinos | -140.05 | 0.92 | 43.35 | 5 |
| OBJ-5BE04B678BC4 | 11613 | FirewoodRack_2 | unidentified-geometry-cluster | Isla de los Pinos | -136.7 | 0.92 | 51.2 | 9 |
| OBJ-84C528423DB2 | 6169 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -138 | 0.91 | 50.5 | 10 |
| OBJ-20E0194195CD | 12408 | IslandScoutCamp_2 | IslandScoutCamp | Isla de los Pinos | -132.83 | 2.34 | 66.67 | 2 |
| OBJ-5248638F0F37 | 10815 | IslandGarrisonOutpost_11 | IslandGarrisonOutpost | Isla del Altar | 60 | 5.79 | 465 | 11 |
| OBJ-64FDE66B6AB2 | 9813 | IslandGarrisonOutpost_7 | IslandGarrisonOutpost | Isla del Cuerno | -288.16 | 5.26 | 230.59 | 11 |
| OBJ-41D303D3729A | 2468 | PabloTheNamelessBody | unidentified-geometry-cluster | Isla del Cuervo | -47 | 2.05 | 8 | 104 |
| OBJ-8832A1EA4B76 | 2467 | PabloTheNameless | unidentified-geometry-cluster | Isla del Cuervo | -47 | 2.05 | 8 | 105 |
| OBJ-9321B1A48D26 | 12813 | PoorNorseCastawayCamp | StarterCastawayCamp | Isla del Cuervo | -40 | 2.32 | 15.5 | 10 |
| OBJ-24E579125230 | 12842 | DetailedNorseHearth | unidentified-geometry-cluster | Isla del Cuervo | -38.6 | 2.38 | 16.45 | 21 |
| OBJ-E181CD85FAC6 | 13815 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -27.855 | 2.808 | 19.182 | 5 |
| OBJ-DF2FDB10D0B2 | 14186 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -19.067 | 3.374 | 20.226 | 5 |
| OBJ-6839764F98FE | 13880 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -18.561 | 2.206 | 27.923 | 5 |
| OBJ-33059DBF3187 | 14248 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -1.539 | 3.625 | 16.291 | 5 |
| OBJ-2EE26CF93979 | 12348 | IslandScoutCamp_0 | IslandScoutCamp | Isla del Cuervo | 10.15 | 3.63 | 7.9 | 2 |
| OBJ-7130C7F3FDDF | 14125 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 5.939 | 2.171 | 22.616 | 5 |
| OBJ-AA403D2C1934 | 14375 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 5.221 | 3.667 | -26.701 | 5 |
| OBJ-5C320B8B1576 | 14002 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 0.828 | 3.784 | -34.772 | 5 |
| OBJ-F88B6114CE0F | 11385 | NorseBlacksmithForge_0 | NorseBlacksmithForge | Isla del Cuervo | 11.65 | 3.57 | -14.6 | 5 |
| OBJ-ACE4EF594BE0 | 13939 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 5.271 | 3.502 | -31.032 | 5 |
| OBJ-60BB3B12C73B | 11403 | ForgeHammerStand_0 | blacksmith-forge | Isla del Cuervo | 12.643 | 3.339 | -12.998 | 5 |
| OBJ-2F25E0D37ECC | 14064 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 11.06 | 2.023 | 22.622 | 5 |
| OBJ-6BAFECFB050B | 11353 | FirewoodRack_0 | unidentified-geometry-cluster | Isla del Cuervo | 15.99 | 1.05 | -5.15 | 9 |
| OBJ-24900A5CDAA0 | 11843 | DetailedNorseHearth | unidentified-geometry-cluster | Isla del Cuervo | 17.69 | 2.58 | -6.35 | 21 |
| OBJ-FCB4A8D2D249 | 13750 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 7.429 | 1.44 | 36.383 | 5 |
| OBJ-5C0943DF2ABC | 14313 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 17.377 | 2.15 | -27.17 | 5 |
| OBJ-68078CDE960A | 2995 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 21.59 | 0.91 | -17.41 | 10 |
| OBJ-86868ABFCB48 | 2708 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 24.69 | 0.9 | -13.35 | 10 |
| OBJ-5547F1915F61 | 14430 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 24.583 | 1.689 | 13.995 | 5 |
| OBJ-113588CFE04B | 3282 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 28.69 | 0.91 | -16.35 | 10 |
| OBJ-5DDDE511A0E6 | 11414 | NorseWatchTower_0 | NorseWatchTower | Isla del Cuervo | 31.19 | 0.92 | -18.95 | 16 |
| OBJ-E8F345844610 | 12323 | IslandOutpost_0 | IslandOutpostCamp | Isla del Cuervo | 33.05 | 1.01 | 6.05 | 12 |
| OBJ-25C83AEEBB56 | 9064 | IslandGarrisonOutpost_4 | IslandGarrisonOutpost | Islote del Hielo | 144.65 | 4.99 | -134.1 | 11 |
| OBJ-E9CED7AFB0D0 | 12443 | NorseGreatMeadHall_9 | NorseGreatHall | Skjoldheim | 468.2 | 4.46 | 98.6 | 17 |
| OBJ-29A6D99CF04A | 10313 | IslandGarrisonOutpost_9 | IslandGarrisonOutpost | Skjoldheim | 470 | 4.56 | 100 | 11 |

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
