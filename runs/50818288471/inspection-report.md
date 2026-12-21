# EL SIN NOMBRE — Inspector único

- Una sola entrada ejecuta todas las comprobaciones y capturas.
- La inspección principal del mundo es de solo lectura: no mueve, oculta ni elimina construcciones.
- Las pruebas de reparación se ejecutan en un navegador de prueba independiente y desechable.
- Build: **0.6.409**
- Duración: **6372209 ms**

## Resultado de cada fase

| Fase | Estado | Duración | Código |
|---|---|---:|---:|
| Comparación gráfica móvil S26 Ultra ANTES/DESPUÉS + FPS — cuatro fases horarias | passed | 1319942 ms | 0 |
| Informe visual ANTES/DESPUÉS y mapas de diferencias | passed | 26987 ms | 0 |
| Arranque del juego y modelo vikingo real | failed | 930878 ms | 1 |
| Texturas, carga y preparación de cámara | passed | 163540 ms | 0 |
| Cimentación, estructuras y simulación de reparación en entorno desechable | passed | 77432 ms | 0 |
| Referencias costeras, agua, visibilidad y capturas de entorno | failed | 125018 ms | 1 |
| Inventario completo, identidades y cámaras desde el agua | passed | 3511027 ms | 0 |
| Capturas visuales y diagnóstico de fauna terrestre | passed | 208735 ms | 0 |
| Lámina e informe visual de fauna | passed | 693 ms | 0 |
| Informe visual unificado de estructuras | passed | 7437 ms | 0 |
| Lámina de referencias costeras | failed | 44 ms | 1 |

## Fauna 3D — capturas e informe

- Animales y aves detectados: **8**
- Vistas verificadas: **40**
- Avisos de geometría, rig, textura o animación: **0**
- Lámina: **artifacts/fauna-visual-captures/fauna-contact-sheet.jpg**
- Informe: **artifacts/fauna-visual-captures/fauna-inspection-report.md**

| Actor | Especie | Rig | Mallas visibles/total | Vértices skin | Huesos | Texturas | Clips | Dimensiones (m) |
|---|---|---|---:|---:|---:|---:|---:|---|
| RealSeagullActor_0 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.484 × 0.2011 × 0.6048 |
| RealSeagullActor_1 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.5895 × 0.521 × 0.5636 |
| RealSeagullActor_2 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.5367 × 0.5111 × 0.5976 |
| RealSeagullActor_3 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.2568 × 0.4944 × 0.5731 |
| RealSeagullActor_4 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.4099 × 0.4991 × 0.5879 |
| WildlifeActor_deer_0 | deer | Óseo | 7/7 | 4276 | 48 | 0 | 13 | 0.3782 × 1.3371 × 1.463 |
| WildlifeActor_stag_1 | stag | Óseo | 6/6 | 4203 | 40 | 0 | 13 | 0.8434 × 1.787 × 1.5691 |
| WildlifeActor_wolf_2 | wolf | Óseo | 4/4 | 3994 | 53 | 0 | 12 | 0.3273 × 0.7394 × 1.5683 |

## Inventario de estructuras

- Islas: **13**
- Objetos estructurales candidatos: **66**
- Cabañas registradas: **12**
- Campamentos: **8**
- Guarniciones: **9**
- Texturas pendientes detectadas: **1**
- Cámaras: **98 / 98**
- Fallos de cámara: **0**

## Comparación visual antes/después

- Fases capturadas: **4 / 4**
- Semilla compartida: **20261110**
- Informe: **artifacts/hrafn-before-after/report.md**

## Lista de estructuras detectadas

| Código | ID interno | Nombre | Tipo | Isla | X | Y | Z | Mallas |
|---|---:|---|---|---|---:|---:|---:|---:|
| OBJ-A550FCA3F693 | 11796 | ForgeHammerStand_3 | blacksmith-forge | Bahía de Hrafn | 19.95 | 0.92 | 141.35 | 5 |
| OBJ-0BC181680048 | 11778 | NorseBlacksmithForge_3 | NorseBlacksmithForge | Bahía de Hrafn | 21.2 | 0.92 | 141.1 | 5 |
| OBJ-C2BD7AC7A571 | 12416 | IslandOutpost_3 | IslandOutpostCamp | Bahía de Hrafn | 16.32 | 0.97 | 146.32 | 12 |
| OBJ-EA3E177B12C4 | 11807 | NorseWatchTower_3 | NorseWatchTower | Bahía de Hrafn | 38.5 | 1.11 | 135.4 | 16 |
| OBJ-97B2EF79529C | 8053 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 35 | 0.91 | 138.5 | 10 |
| OBJ-6D4BA13EF0F0 | 7479 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 28 | 0.9 | 143 | 10 |
| OBJ-345097DFD6A9 | 7766 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 22 | 0.91 | 148.5 | 10 |
| OBJ-022252AC401B | 12206 | DetailedNorseHearth | unidentified-geometry-cluster | Bahía de Hrafn | 25 | 0.92 | 148 | 21 |
| OBJ-E755D1F4EE57 | 11746 | FirewoodRack_3 | unidentified-geometry-cluster | Bahía de Hrafn | 23.3 | 0.92 | 149.2 | 9 |
| OBJ-951373C7C99F | 12441 | IslandScoutCamp_3 | IslandScoutCamp | Bahía de Hrafn | 19.67 | 1.42 | 162.42 | 2 |
| OBJ-8CE775128754 | 9564 | IslandGarrisonOutpost_6 | IslandGarrisonOutpost | Cabo de Bruma | 285.32 | 4.2 | 154.82 | 11 |
| OBJ-BE5FDDEBB694 | — | NorseCoastalBeacon_12 | unregistered-structural-root | Cabo del Vigía | -45 | 4.86 | -465 | 5 |
| OBJ-340CC172E3C0 | 11072 | IslandGarrisonOutpost_12 | IslandGarrisonOutpost | Cabo del Vigía | -41.92 | 5.56 | -466.42 | 11 |
| OBJ-85C599326C0B | 10070 | IslandGarrisonOutpost_8 | IslandGarrisonOutpost | Costa de las Tormentas | 292.04 | 5.91 | -264.71 | 11 |
| OBJ-491D21401AE3 | 11536 | ForgeHammerStand_1 | blacksmith-forge | Costa de Skall | 126.95 | 0.92 | 12.35 | 5 |
| OBJ-DD381773A1DE | 11518 | NorseBlacksmithForge_1 | NorseBlacksmithForge | Costa de Skall | 128.2 | 0.92 | 12.1 | 5 |
| OBJ-97EB5BEE1D7C | 12381 | IslandScoutCamp_1 | IslandScoutCamp | Costa de Skall | 126.69 | 0.81 | 31.94 | 2 |
| OBJ-E5EFD4491F41 | 4586 | WeatheredNorseHut | NorseHut | Costa de Skall | 129 | 0.91 | 19.5 | 10 |
| OBJ-5D3A352A69CE | 11486 | FirewoodRack_1 | unidentified-geometry-cluster | Costa de Skall | 130.3 | 0.92 | 20.2 | 9 |
| OBJ-7ABA2602CD4A | 11966 | DetailedNorseHearth | unidentified-geometry-cluster | Costa de Skall | 132 | 0.92 | 19 | 21 |
| OBJ-64366D72174C | 4299 | WeatheredNorseHut | NorseHut | Costa de Skall | 135 | 0.9 | 14 | 10 |
| OBJ-A9DA675DA15B | 12356 | IslandOutpost_1 | IslandOutpostCamp | Costa de Skall | 134.59 | 0.93 | 29.34 | 12 |
| OBJ-763DD326822B | 11547 | NorseWatchTower_1 | NorseWatchTower | Costa de Skall | 141.04 | 0.92 | 5.79 | 16 |
| OBJ-ABD0B4A61B83 | 4873 | WeatheredNorseHut | NorseHut | Costa de Skall | 142 | 0.91 | 9.5 | 10 |
| OBJ-7760BB63C8F7 | 9314 | IslandGarrisonOutpost_5 | IslandGarrisonOutpost | Isla de las Cenizas | -141.87 | 5.15 | -125.12 | 11 |
| OBJ-779C96B7F82C | 10566 | IslandGarrisonOutpost_10 | IslandGarrisonOutpost | Isla de los Juramentos | -470 | 5.66 | -310 | 11 |
| OBJ-0F955E2B9C2B | 12625 | NorseThingstead_10 | unregistered-structural-root | Isla de los Juramentos | -470 | 5.66 | -310 | 5 |
| OBJ-B29BD9B05915 | 11677 | NorseWatchTower_2 | NorseWatchTower | Isla de los Pinos | -121.5 | 0.98 | 37.4 | 16 |
| OBJ-3EAA34F6067D | 6459 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -125 | 0.91 | 40.5 | 10 |
| OBJ-FFCD4A6CF08B | 5885 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -132 | 0.9 | 45 | 10 |
| OBJ-DB0CA925E9E2 | 12386 | IslandOutpost_2 | IslandOutpostCamp | Isla de los Pinos | -129.43 | 0.92 | 51.32 | 12 |
| OBJ-45166A59161D | 12086 | DetailedNorseHearth | unidentified-geometry-cluster | Isla de los Pinos | -135 | 0.92 | 50 | 21 |
| OBJ-7A22B7A5C3A3 | 11648 | NorseBlacksmithForge_2 | NorseBlacksmithForge | Isla de los Pinos | -138.8 | 0.92 | 43.1 | 5 |
| OBJ-4CF42B97799F | 11666 | ForgeHammerStand_2 | blacksmith-forge | Isla de los Pinos | -140.05 | 0.92 | 43.35 | 5 |
| OBJ-FFD96EFBE513 | 11616 | FirewoodRack_2 | unidentified-geometry-cluster | Isla de los Pinos | -136.7 | 0.92 | 51.2 | 9 |
| OBJ-A9C1F4744B82 | 6172 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -138 | 0.91 | 50.5 | 10 |
| OBJ-7930D784957B | 12411 | IslandScoutCamp_2 | IslandScoutCamp | Isla de los Pinos | -132.83 | 2.34 | 66.67 | 2 |
| OBJ-B7D20E644FD3 | 10818 | IslandGarrisonOutpost_11 | IslandGarrisonOutpost | Isla del Altar | 60 | 5.79 | 465 | 11 |
| OBJ-73B588185B24 | 9816 | IslandGarrisonOutpost_7 | IslandGarrisonOutpost | Isla del Cuerno | -288.16 | 5.26 | 230.59 | 11 |
| OBJ-9795A5B1A5D7 | 2471 | PabloTheNamelessBody | unidentified-geometry-cluster | Isla del Cuervo | -47 | 2.05 | 8 | 104 |
| OBJ-F4F8E30E2BF6 | 2470 | PabloTheNameless | unidentified-geometry-cluster | Isla del Cuervo | -47 | 2.05 | 8 | 105 |
| OBJ-0B5BADBADDD8 | 12816 | PoorNorseCastawayCamp | StarterCastawayCamp | Isla del Cuervo | -40 | 2.32 | 15.5 | 10 |
| OBJ-F07AFE2F25EB | 12845 | DetailedNorseHearth | unidentified-geometry-cluster | Isla del Cuervo | -38.6 | 2.38 | 16.45 | 21 |
| OBJ-A5FA12C2228B | 14166 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -28.153 | 2.119 | 23.747 | 5 |
| OBJ-AF0C16351F88 | 14339 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -12.625 | 3.532 | 19.765 | 5 |
| OBJ-342C1E07C722 | 13989 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -3.211 | 2.462 | 25.105 | 5 |
| OBJ-23F070CBCCF9 | 14395 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 3.004 | 3.264 | 18.669 | 5 |
| OBJ-1DA2DA9A1196 | 14044 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 4.244 | 3.597 | 16.601 | 5 |
| OBJ-8AB42593BE4A | 12351 | IslandScoutCamp_0 | IslandScoutCamp | Isla del Cuervo | 10.15 | 3.63 | 7.9 | 2 |
| OBJ-AA338F9C36CF | 11388 | NorseBlacksmithForge_0 | NorseBlacksmithForge | Isla del Cuervo | 11.65 | 3.57 | -14.6 | 5 |
| OBJ-EC5AF9D5C3F8 | 11406 | ForgeHammerStand_0 | blacksmith-forge | Isla del Cuervo | 12.643 | 3.339 | -12.998 | 5 |
| OBJ-86B6A3C989C9 | 11356 | FirewoodRack_0 | unidentified-geometry-cluster | Isla del Cuervo | 15.99 | 1.05 | -5.15 | 9 |
| OBJ-6DAB917507A0 | 13753 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 17.47 | 2.69 | -0.053 | 4 |
| OBJ-A4AAD25EE1A9 | 11846 | DetailedNorseHearth | unidentified-geometry-cluster | Isla del Cuervo | 17.69 | 2.58 | -6.35 | 21 |
| OBJ-6C82889B7F62 | 14225 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 18.273 | 2.388 | 9.311 | 5 |
| OBJ-6B10243EBFF0 | 2998 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 21.59 | 0.91 | -17.41 | 10 |
| OBJ-95AED47D3D31 | 2711 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 24.69 | 0.9 | -13.35 | 10 |
| OBJ-ABE20EBAABA7 | 13870 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 29.154 | 1.302 | 1.349 | 5 |
| OBJ-8F4323DF9E8D | 13817 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 28.376 | 1.168 | 11.338 | 5 |
| OBJ-8E6FB9479F1F | 3285 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 28.69 | 0.91 | -16.35 | 10 |
| OBJ-CA510EE27CD1 | 11417 | NorseWatchTower_0 | NorseWatchTower | Isla del Cuervo | 31.19 | 0.92 | -18.95 | 16 |
| OBJ-2086AC486FB4 | 12326 | IslandOutpost_0 | IslandOutpostCamp | Isla del Cuervo | 33.05 | 1.01 | 6.05 | 12 |
| OBJ-AD958BAD4B3A | 14105 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 34.463 | 1.041 | -0.52 | 5 |
| OBJ-F658DCEE1213 | 9067 | IslandGarrisonOutpost_4 | IslandGarrisonOutpost | Islote del Hielo | 144.65 | 4.99 | -134.1 | 11 |
| OBJ-24B152273EB6 | 12446 | NorseGreatMeadHall_9 | NorseGreatHall | Skjoldheim | 468.2 | 4.46 | 98.6 | 17 |
| OBJ-3F07A1ECD6AF | 10316 | IslandGarrisonOutpost_9 | IslandGarrisonOutpost | Skjoldheim | 470 | 4.56 | 100 | 11 |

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
