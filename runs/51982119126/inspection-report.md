# EL SIN NOMBRE — Inspector único

- Una sola entrada ejecuta todas las comprobaciones y capturas.
- La inspección principal del mundo es de solo lectura: no mueve, oculta ni elimina construcciones.
- Las pruebas de reparación se ejecutan en un navegador de prueba independiente y desechable.
- Build: **0.6.404**
- Duración: **2323399 ms**

## Resultado de cada fase

| Fase | Estado | Duración | Código |
|---|---|---:|---:|
| Arranque del juego y modelo vikingo real | passed | 312386 ms | 0 |
| Texturas, carga y preparación de cámara | failed | 143546 ms | 2 |
| Cimentación, estructuras y simulación de reparación en entorno desechable | failed | 95222 ms | 2 |
| Referencias costeras, agua, visibilidad y capturas de entorno | failed | 85845 ms | 1 |
| Inventario completo, identidades y cámaras desde el agua | timed_out | 1207111 ms | — |
| Capturas visuales y diagnóstico de fauna terrestre | passed | 246990 ms | 0 |
| Lámina e informe visual de fauna | passed | 811 ms | 0 |
| Informe visual unificado de estructuras | passed | 3720 ms | 0 |
| Lámina de referencias costeras | failed | 45 ms | 1 |
| Comparación gráfica móvil S26 Ultra ANTES/DESPUÉS + FPS — cuatro fases horarias | failed | 227497 ms | 1 |
| Informe visual ANTES/DESPUÉS y mapas de diferencias | failed | 46 ms | 1 |
| Guardar capturas en el historial del Inspector | failed | 0 ms | 1 |

## Fauna 3D — capturas e informe

- Animales y aves detectados: **8**
- Vistas verificadas: **40**
- Avisos de geometría, rig, textura o animación: **0**
- Lámina: **artifacts/fauna-visual-captures/fauna-contact-sheet.jpg**
- Informe: **artifacts/fauna-visual-captures/fauna-inspection-report.md**

| Actor | Especie | Rig | Mallas visibles/total | Vértices skin | Huesos | Texturas | Clips | Dimensiones (m) |
|---|---|---|---:|---:|---:|---:|---:|---|
| RealSeagullActor_0 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.4286 × 0.201 × 0.5627 |
| RealSeagullActor_1 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.6213 × 0.5198 × 0.4982 |
| RealSeagullActor_2 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.5836 × 0.491 × 0.5125 |
| RealSeagullActor_3 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.4266 × 0.4788 × 0.6113 |
| RealSeagullActor_4 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.3847 × 0.4883 × 0.5886 |
| WildlifeActor_deer_0 | deer | Óseo | 7/7 | 4276 | 48 | 0 | 13 | 0.379 × 1.3347 × 1.4629 |
| WildlifeActor_stag_1 | stag | Óseo | 6/6 | 4203 | 40 | 0 | 13 | 0.8418 × 1.7686 × 1.5883 |
| WildlifeActor_wolf_2 | wolf | Óseo | 4/4 | 3994 | 53 | 0 | 12 | 0.3211 × 0.7562 × 1.568 |

## Inventario de estructuras

- Islas: **13**
- Objetos estructurales candidatos: **68**
- Cabañas registradas: **12**
- Campamentos: **8**
- Guarniciones: **9**
- Texturas pendientes detectadas: **1**
- Cámaras: **40 / 98**
- Fallos de cámara: **30**

## Comparación visual antes/después

- Fases capturadas: **0 / 4**
- Semilla compartida: **20261110**
- Informe: **artifacts/hrafn-before-after/report.md**

## Lista de estructuras detectadas

| Código | ID interno | Nombre | Tipo | Isla | X | Y | Z | Mallas |
|---|---:|---|---|---|---:|---:|---:|---:|
| OBJ-477CAD6CA62B | 11786 | ForgeHammerStand_3 | blacksmith-forge | Bahía de Hrafn | 19.95 | 0.92 | 141.35 | 5 |
| OBJ-C010B7C91BA3 | 11768 | NorseBlacksmithForge_3 | NorseBlacksmithForge | Bahía de Hrafn | 21.2 | 0.92 | 141.1 | 5 |
| OBJ-B2075777BD9B | 12406 | IslandOutpost_3 | IslandOutpostCamp | Bahía de Hrafn | 16.32 | 0.97 | 146.32 | 12 |
| OBJ-576EE4E15E65 | 11797 | NorseWatchTower_3 | NorseWatchTower | Bahía de Hrafn | 38.5 | 1.11 | 135.4 | 16 |
| OBJ-C02FF54305EF | 8043 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 35 | 0.91 | 138.5 | 10 |
| OBJ-ACA9BA1B9C15 | 7469 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 28 | 0.9 | 143 | 10 |
| OBJ-6652E3390DA3 | 7756 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 22 | 0.91 | 148.5 | 10 |
| OBJ-F0A163BF20AA | 12196 | DetailedNorseHearth | unidentified-geometry-cluster | Bahía de Hrafn | 25 | 0.92 | 148 | 21 |
| OBJ-B699147AE446 | 11736 | FirewoodRack_3 | unidentified-geometry-cluster | Bahía de Hrafn | 23.3 | 0.92 | 149.2 | 9 |
| OBJ-3B3C49D6EC02 | 12431 | IslandScoutCamp_3 | IslandScoutCamp | Bahía de Hrafn | 19.67 | 1.42 | 162.42 | 2 |
| OBJ-7D7F1D40ABEE | 9554 | IslandGarrisonOutpost_6 | IslandGarrisonOutpost | Cabo de Bruma | 285.32 | 4.2 | 154.82 | 11 |
| OBJ-BE5FDDEBB694 | — | NorseCoastalBeacon_12 | unregistered-structural-root | Cabo del Vigía | -45 | 4.86 | -465 | 5 |
| OBJ-EDEB7FBECA47 | 11062 | IslandGarrisonOutpost_12 | IslandGarrisonOutpost | Cabo del Vigía | -41.92 | 5.56 | -466.42 | 11 |
| OBJ-E92C14B0AEA8 | 10060 | IslandGarrisonOutpost_8 | IslandGarrisonOutpost | Costa de las Tormentas | 292.04 | 5.91 | -264.71 | 11 |
| OBJ-FE0483F88D35 | 11526 | ForgeHammerStand_1 | blacksmith-forge | Costa de Skall | 126.95 | 0.92 | 12.35 | 5 |
| OBJ-BACBEF00CD38 | 11508 | NorseBlacksmithForge_1 | NorseBlacksmithForge | Costa de Skall | 128.2 | 0.92 | 12.1 | 5 |
| OBJ-13A4E64BECD6 | 12371 | IslandScoutCamp_1 | IslandScoutCamp | Costa de Skall | 126.69 | 0.81 | 31.94 | 2 |
| OBJ-01AB0D32EC80 | 4576 | WeatheredNorseHut | NorseHut | Costa de Skall | 129 | 0.91 | 19.5 | 10 |
| OBJ-CD78BB78A5F7 | 11476 | FirewoodRack_1 | unidentified-geometry-cluster | Costa de Skall | 130.3 | 0.92 | 20.2 | 9 |
| OBJ-AECDE1C1885A | 11956 | DetailedNorseHearth | unidentified-geometry-cluster | Costa de Skall | 132 | 0.92 | 19 | 21 |
| OBJ-FC463A12B6D8 | 4289 | WeatheredNorseHut | NorseHut | Costa de Skall | 135 | 0.9 | 14 | 10 |
| OBJ-601CC047D200 | 12346 | IslandOutpost_1 | IslandOutpostCamp | Costa de Skall | 134.59 | 0.93 | 29.34 | 12 |
| OBJ-0CDEF58D1C38 | 11537 | NorseWatchTower_1 | NorseWatchTower | Costa de Skall | 141.04 | 0.92 | 5.79 | 16 |
| OBJ-EFC1B3E2EDEA | 4863 | WeatheredNorseHut | NorseHut | Costa de Skall | 142 | 0.91 | 9.5 | 10 |
| OBJ-2860D7E83CF5 | 9304 | IslandGarrisonOutpost_5 | IslandGarrisonOutpost | Isla de las Cenizas | -141.87 | 5.15 | -125.12 | 11 |
| OBJ-542CF5A0D06E | 10556 | IslandGarrisonOutpost_10 | IslandGarrisonOutpost | Isla de los Juramentos | -470 | 5.66 | -310 | 11 |
| OBJ-1A13CE6DBC70 | 12615 | NorseThingstead_10 | unregistered-structural-root | Isla de los Juramentos | -470 | 5.66 | -310 | 5 |
| OBJ-1659584017B9 | 11667 | NorseWatchTower_2 | NorseWatchTower | Isla de los Pinos | -121.5 | 0.98 | 37.4 | 16 |
| OBJ-0244BDEFC5D6 | 6449 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -125 | 0.91 | 40.5 | 10 |
| OBJ-41216F1002DE | 5875 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -132 | 0.9 | 45 | 10 |
| OBJ-66AFD7674D7B | 12376 | IslandOutpost_2 | IslandOutpostCamp | Isla de los Pinos | -129.43 | 0.92 | 51.32 | 12 |
| OBJ-846BF38FA76B | 12076 | DetailedNorseHearth | unidentified-geometry-cluster | Isla de los Pinos | -135 | 0.92 | 50 | 21 |
| OBJ-0185ABD56D50 | 11638 | NorseBlacksmithForge_2 | NorseBlacksmithForge | Isla de los Pinos | -138.8 | 0.92 | 43.1 | 5 |
| OBJ-6D41E9ADF227 | 11656 | ForgeHammerStand_2 | blacksmith-forge | Isla de los Pinos | -140.05 | 0.92 | 43.35 | 5 |
| OBJ-BBEA068D06FE | 11606 | FirewoodRack_2 | unidentified-geometry-cluster | Isla de los Pinos | -136.7 | 0.92 | 51.2 | 9 |
| OBJ-A154F276D64E | 6162 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -138 | 0.91 | 50.5 | 10 |
| OBJ-96BBD91B25EE | 12401 | IslandScoutCamp_2 | IslandScoutCamp | Isla de los Pinos | -132.83 | 2.34 | 66.67 | 2 |
| OBJ-CDBF24ED5583 | 10808 | IslandGarrisonOutpost_11 | IslandGarrisonOutpost | Isla del Altar | 60 | 5.79 | 465 | 11 |
| OBJ-04E2F6159800 | 9806 | IslandGarrisonOutpost_7 | IslandGarrisonOutpost | Isla del Cuerno | -288.16 | 5.26 | 230.59 | 11 |
| OBJ-FDD4F6BA0A46 | 2461 | PabloTheNamelessBody | unidentified-geometry-cluster | Isla del Cuervo | -47 | 2.05 | 8 | 104 |
| OBJ-A8515E5E3429 | 2460 | PabloTheNameless | unidentified-geometry-cluster | Isla del Cuervo | -47 | 2.05 | 8 | 105 |
| OBJ-5381B5024E51 | 12806 | PoorNorseCastawayCamp | StarterCastawayCamp | Isla del Cuervo | -40 | 2.32 | 15.5 | 10 |
| OBJ-A377E7BFEFB9 | 14340 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -33.732 | 3.654 | 11.801 | 5 |
| OBJ-EAF9BD5D2361 | 12835 | DetailedNorseHearth | unidentified-geometry-cluster | Isla del Cuervo | -38.6 | 2.38 | 16.45 | 21 |
| OBJ-B7D57A502803 | 14094 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -20.827 | 3.698 | 17.553 | 5 |
| OBJ-1F6FF2542E1F | 14281 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -10.471 | 3.762 | 19.352 | 5 |
| OBJ-89CC011441F8 | 14218 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -11.045 | 2.942 | 23.705 | 5 |
| OBJ-264B35BB7254 | 13930 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -15.866 | 1.858 | 30.002 | 5 |
| OBJ-0A327C4D7489 | 13983 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -5.201 | 3.552 | 17.285 | 5 |
| OBJ-1FA755ED2AEA | 14157 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 0.932 | 2.501 | 26.837 | 5 |
| OBJ-0E902B0203D7 | 12341 | IslandScoutCamp_0 | IslandScoutCamp | Isla del Cuervo | 10.15 | 3.63 | 7.9 | 2 |
| OBJ-79FD80180CB8 | 14401 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 4.815 | 1.939 | 29.641 | 4 |
| OBJ-ABD0C93113C8 | 11378 | NorseBlacksmithForge_0 | NorseBlacksmithForge | Isla del Cuervo | 11.65 | 3.57 | -14.6 | 5 |
| OBJ-2440A792B55A | 13802 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 9.336 | 3.607 | -23.683 | 5 |
| OBJ-C2BB108F77A9 | 11396 | ForgeHammerStand_0 | blacksmith-forge | Isla del Cuervo | 12.643 | 3.339 | -12.998 | 5 |
| OBJ-3B90DB7D19F4 | 11346 | FirewoodRack_0 | unidentified-geometry-cluster | Isla del Cuervo | 15.99 | 1.05 | -5.15 | 9 |
| OBJ-3DB618B0DCCE | 11836 | DetailedNorseHearth | unidentified-geometry-cluster | Isla del Cuervo | 17.69 | 2.58 | -6.35 | 21 |
| OBJ-E4ADCBE0ECBE | 13861 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 17.754 | 2.364 | 11.594 | 5 |
| OBJ-150B70FE1B99 | 14036 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 14.481 | 2.625 | -25.954 | 5 |
| OBJ-89BD4FDD1BD9 | 2701 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 24.69 | 0.9 | -13.35 | 10 |
| OBJ-9DEA099EB94E | 2988 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 28.34 | 0.91 | -9.91 | 10 |
| OBJ-B770A94B4F6D | 3275 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 28.69 | 0.91 | -16.35 | 10 |
| OBJ-52C4975A8EDE | 11407 | NorseWatchTower_0 | NorseWatchTower | Isla del Cuervo | 31.19 | 0.92 | -18.95 | 16 |
| OBJ-7F83EEA2480C | 12316 | IslandOutpost_0 | IslandOutpostCamp | Isla del Cuervo | 33.05 | 1.01 | 6.05 | 12 |
| OBJ-0DA955CFDF82 | 13743 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 35.665 | 1.005 | 5.028 | 5 |
| OBJ-D4D18D99747D | 9057 | IslandGarrisonOutpost_4 | IslandGarrisonOutpost | Islote del Hielo | 144.65 | 4.99 | -134.1 | 11 |
| OBJ-446DAE428990 | 12436 | NorseGreatMeadHall_9 | NorseGreatHall | Skjoldheim | 468.2 | 4.46 | 98.6 | 17 |
| OBJ-46A439C0076E | 10306 | IslandGarrisonOutpost_9 | IslandGarrisonOutpost | Skjoldheim | 470 | 4.56 | 100 | 11 |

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
