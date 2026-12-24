# EL SIN NOMBRE — Inspector único

- Una sola entrada ejecuta todas las comprobaciones y capturas.
- La inspección principal del mundo es de solo lectura: no mueve, oculta ni elimina construcciones.
- Las pruebas de reparación se ejecutan en un navegador de prueba independiente y desechable.
- Build: **0.6.409**
- Duración: **1355212 ms**

## Resultado de cada fase

| Fase | Estado | Duración | Código |
|---|---|---:|---:|
| Comparación gráfica móvil S26 Ultra ANTES/DESPUÉS + FPS — cuatro fases horarias | skipped | 0 ms | — |
| Informe visual ANTES/DESPUÉS y mapas de diferencias | skipped | 0 ms | — |
| Arranque del juego y modelo vikingo real | failed | 861639 ms | 1 |
| Texturas, carga y preparación de cámara | failed | 32670 ms | 2 |
| Cimentación, estructuras y simulación de reparación en entorno desechable | passed | 59660 ms | 0 |
| Referencias costeras, agua, visibilidad y capturas de entorno | failed | 97370 ms | 1 |
| Inventario completo, identidades y cámaras desde el agua | failed | 119249 ms | 1 |
| Capturas visuales y diagnóstico de fauna terrestre | passed | 183758 ms | 0 |
| Lámina e informe visual de fauna | passed | 532 ms | 0 |
| Informe visual unificado de estructuras | passed | 250 ms | 0 |
| Lámina de referencias costeras | failed | 36 ms | 1 |

## Fauna 3D — capturas e informe

- Animales y aves detectados: **8**
- Vistas verificadas: **40**
- Avisos de geometría, rig, textura o animación: **0**
- Lámina: **artifacts/fauna-visual-captures/fauna-contact-sheet.jpg**
- Informe: **artifacts/fauna-visual-captures/fauna-inspection-report.md**

| Actor | Especie | Rig | Mallas visibles/total | Vértices skin | Huesos | Texturas | Clips | Dimensiones (m) |
|---|---|---|---:|---:|---:|---:|---:|---|
| RealSeagullActor_0 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.5722 × 0.2025 × 0.665 |
| RealSeagullActor_1 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.5017 × 0.5075 × 0.6158 |
| RealSeagullActor_2 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.4367 × 0.5258 × 0.6465 |
| RealSeagullActor_3 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.4388 × 0.5069 × 0.6117 |
| RealSeagullActor_4 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.5704 × 0.5103 × 0.5797 |
| WildlifeActor_deer_0 | deer | Óseo | 7/7 | 4276 | 48 | 0 | 13 | 0.781 × 1.3408 × 1.5263 |
| WildlifeActor_stag_1 | stag | Óseo | 6/6 | 4203 | 40 | 0 | 13 | 1.2785 × 1.7839 × 1.7315 |
| WildlifeActor_wolf_2 | wolf | Óseo | 4/4 | 3994 | 53 | 0 | 12 | 0.3984 × 0.7199 × 1.5617 |

## Inventario de estructuras

- Islas: **13**
- Objetos estructurales candidatos: **65**
- Cabañas registradas: **12**
- Campamentos: **8**
- Guarniciones: **9**
- Texturas pendientes detectadas: **1**
- Cámaras: **0 / 98**
- Fallos de cámara: **98**

## Lista de estructuras detectadas

| Código | ID interno | Nombre | Tipo | Isla | X | Y | Z | Mallas |
|---|---:|---|---|---|---:|---:|---:|---:|
| OBJ-B10E280F6AD3 | 11809 | ForgeHammerStand_3 | blacksmith-forge | Bahía de Hrafn | 19.95 | 0.92 | 141.35 | 5 |
| OBJ-5995FFA009B3 | 11791 | NorseBlacksmithForge_3 | NorseBlacksmithForge | Bahía de Hrafn | 21.2 | 0.92 | 141.1 | 5 |
| OBJ-CD5985251B35 | 12429 | IslandOutpost_3 | IslandOutpostCamp | Bahía de Hrafn | 16.32 | 0.97 | 146.32 | 12 |
| OBJ-7B0DAF88FA51 | 11820 | NorseWatchTower_3 | NorseWatchTower | Bahía de Hrafn | 38.5 | 1.11 | 135.4 | 16 |
| OBJ-08AA27412380 | 8066 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 35 | 0.91 | 138.5 | 10 |
| OBJ-6F41E8A54745 | 7492 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 28 | 0.9 | 143 | 10 |
| OBJ-7FC43826ED48 | 7779 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 22 | 0.91 | 148.5 | 10 |
| OBJ-DF4C82B0818E | 12219 | DetailedNorseHearth | unidentified-geometry-cluster | Bahía de Hrafn | 25 | 0.92 | 148 | 21 |
| OBJ-DE25950FE686 | 11759 | FirewoodRack_3 | unidentified-geometry-cluster | Bahía de Hrafn | 23.3 | 0.92 | 149.2 | 9 |
| OBJ-DBA0B98BB538 | 12454 | IslandScoutCamp_3 | IslandScoutCamp | Bahía de Hrafn | 19.67 | 1.42 | 162.42 | 2 |
| OBJ-7670F99A0412 | 9577 | IslandGarrisonOutpost_6 | IslandGarrisonOutpost | Cabo de Bruma | 285.32 | 4.2 | 154.82 | 11 |
| OBJ-BE5FDDEBB694 | — | NorseCoastalBeacon_12 | unregistered-structural-root | Cabo del Vigía | -45 | 4.86 | -465 | 5 |
| OBJ-6AEF9EA78202 | 11085 | IslandGarrisonOutpost_12 | IslandGarrisonOutpost | Cabo del Vigía | -41.92 | 5.56 | -466.42 | 11 |
| OBJ-80AD7319A43B | 10083 | IslandGarrisonOutpost_8 | IslandGarrisonOutpost | Costa de las Tormentas | 292.04 | 5.91 | -264.71 | 11 |
| OBJ-D3C3E79DFCC1 | 11549 | ForgeHammerStand_1 | blacksmith-forge | Costa de Skall | 126.95 | 0.92 | 12.35 | 5 |
| OBJ-6AA8ED3BD867 | 11531 | NorseBlacksmithForge_1 | NorseBlacksmithForge | Costa de Skall | 128.2 | 0.92 | 12.1 | 5 |
| OBJ-918D5CF84D30 | 12394 | IslandScoutCamp_1 | IslandScoutCamp | Costa de Skall | 126.69 | 0.81 | 31.94 | 2 |
| OBJ-A610DDA70E3C | 4599 | WeatheredNorseHut | NorseHut | Costa de Skall | 129 | 0.91 | 19.5 | 10 |
| OBJ-2E4CEAA01D77 | 11499 | FirewoodRack_1 | unidentified-geometry-cluster | Costa de Skall | 130.3 | 0.92 | 20.2 | 9 |
| OBJ-AFCB6C9B1962 | 11979 | DetailedNorseHearth | unidentified-geometry-cluster | Costa de Skall | 132 | 0.92 | 19 | 21 |
| OBJ-0000B13B951F | 4312 | WeatheredNorseHut | NorseHut | Costa de Skall | 135 | 0.9 | 14 | 10 |
| OBJ-E7A77738D871 | 12369 | IslandOutpost_1 | IslandOutpostCamp | Costa de Skall | 134.59 | 0.93 | 29.34 | 12 |
| OBJ-254CA86F08CF | 11560 | NorseWatchTower_1 | NorseWatchTower | Costa de Skall | 141.04 | 0.92 | 5.79 | 16 |
| OBJ-B16C23485CC6 | 4886 | WeatheredNorseHut | NorseHut | Costa de Skall | 142 | 0.91 | 9.5 | 10 |
| OBJ-034E7FBB38E5 | 9327 | IslandGarrisonOutpost_5 | IslandGarrisonOutpost | Isla de las Cenizas | -141.87 | 5.15 | -125.12 | 11 |
| OBJ-D4A0ADA0E499 | 10579 | IslandGarrisonOutpost_10 | IslandGarrisonOutpost | Isla de los Juramentos | -470 | 5.66 | -310 | 11 |
| OBJ-EFC6E7921307 | 12638 | NorseThingstead_10 | unregistered-structural-root | Isla de los Juramentos | -470 | 5.66 | -310 | 5 |
| OBJ-19D9A5B4BA8B | 11690 | NorseWatchTower_2 | NorseWatchTower | Isla de los Pinos | -121.5 | 0.98 | 37.4 | 16 |
| OBJ-3385D658660E | 6472 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -125 | 0.91 | 40.5 | 10 |
| OBJ-73ACB241E656 | 5898 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -132 | 0.9 | 45 | 10 |
| OBJ-3E1841CFE83D | 12399 | IslandOutpost_2 | IslandOutpostCamp | Isla de los Pinos | -129.43 | 0.92 | 51.32 | 12 |
| OBJ-6AA2ED7D891B | 12099 | DetailedNorseHearth | unidentified-geometry-cluster | Isla de los Pinos | -135 | 0.92 | 50 | 21 |
| OBJ-16D41430DDFE | 11661 | NorseBlacksmithForge_2 | NorseBlacksmithForge | Isla de los Pinos | -138.8 | 0.92 | 43.1 | 5 |
| OBJ-EEA053ECE136 | 11679 | ForgeHammerStand_2 | blacksmith-forge | Isla de los Pinos | -140.05 | 0.92 | 43.35 | 5 |
| OBJ-796FE02F8A8A | 11629 | FirewoodRack_2 | unidentified-geometry-cluster | Isla de los Pinos | -136.7 | 0.92 | 51.2 | 9 |
| OBJ-ED0F2DB19BAB | 6185 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -138 | 0.91 | 50.5 | 10 |
| OBJ-194BE7BE7730 | 12424 | IslandScoutCamp_2 | IslandScoutCamp | Isla de los Pinos | -132.83 | 2.34 | 66.67 | 2 |
| OBJ-F7419C2339B7 | 10831 | IslandGarrisonOutpost_11 | IslandGarrisonOutpost | Isla del Altar | 60 | 5.79 | 465 | 11 |
| OBJ-747F20EA4A9B | 9829 | IslandGarrisonOutpost_7 | IslandGarrisonOutpost | Isla del Cuerno | -288.16 | 5.26 | 230.59 | 11 |
| OBJ-21ADBABEE7A1 | 2484 | PabloTheNamelessBody | unidentified-geometry-cluster | Isla del Cuervo | -47 | 2.05 | 8 | 104 |
| OBJ-4966F1B59822 | 2483 | PabloTheNameless | unidentified-geometry-cluster | Isla del Cuervo | -47 | 2.05 | 8 | 105 |
| OBJ-A813435B5047 | 12829 | PoorNorseCastawayCamp | StarterCastawayCamp | Isla del Cuervo | -40 | 2.32 | 15.5 | 10 |
| OBJ-CE483A13BA8F | 12858 | DetailedNorseHearth | unidentified-geometry-cluster | Isla del Cuervo | -38.6 | 2.38 | 16.45 | 21 |
| OBJ-97DA26B71558 | 14020 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -18.921 | 3.583 | 18.586 | 5 |
| OBJ-607C8383C379 | 13766 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 4.735 | 3.483 | 15.323 | 5 |
| OBJ-CFE25873ED11 | 13827 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 8.298 | 3.173 | 13.506 | 5 |
| OBJ-69C5272C60CF | 12364 | IslandScoutCamp_0 | IslandScoutCamp | Isla del Cuervo | 10.15 | 3.63 | 7.9 | 2 |
| OBJ-13A6594C86EB | 11401 | NorseBlacksmithForge_0 | NorseBlacksmithForge | Isla del Cuervo | 12.4 | 3.85 | -10.85 | 5 |
| OBJ-CD72717FA81D | 11419 | ForgeHammerStand_0 | blacksmith-forge | Isla del Cuervo | 12.643 | 3.339 | -12.998 | 5 |
| OBJ-73C9B63F9330 | 11369 | FirewoodRack_0 | unidentified-geometry-cluster | Isla del Cuervo | 15.99 | 1.05 | -5.15 | 9 |
| OBJ-1E8554596587 | 11859 | DetailedNorseHearth | unidentified-geometry-cluster | Isla del Cuervo | 17.69 | 2.58 | -6.35 | 21 |
| OBJ-8093703CE6E1 | 13951 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 12.629 | 2.788 | -27.524 | 5 |
| OBJ-4E339CDFD473 | 14374 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 18.599 | 1.86 | -10.347 | 5 |
| OBJ-5504C22671F0 | 14311 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 18.542 | 2.006 | 14.28 | 5 |
| OBJ-19688BE0A0B0 | 14251 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 21.037 | 2.378 | 6.419 | 5 |
| OBJ-9B440372CF01 | 3011 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 21.59 | 0.91 | -17.41 | 10 |
| OBJ-A18196FDD9BA | 2724 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 24.69 | 0.9 | -13.35 | 10 |
| OBJ-19AEBD902817 | 14188 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 18.995 | 0.939 | 30.158 | 5 |
| OBJ-63DDF3D6D921 | 13893 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 24.712 | 1.674 | 14.033 | 5 |
| OBJ-049D902A932F | 3298 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 28.69 | 0.91 | -16.35 | 10 |
| OBJ-520C0936D2DC | 11430 | NorseWatchTower_0 | NorseWatchTower | Isla del Cuervo | 31.19 | 0.92 | -18.95 | 16 |
| OBJ-E7C5D4CC087B | 12339 | IslandOutpost_0 | IslandOutpostCamp | Isla del Cuervo | 33.05 | 1.01 | 6.05 | 12 |
| OBJ-3472AC567A91 | 9080 | IslandGarrisonOutpost_4 | IslandGarrisonOutpost | Islote del Hielo | 144.65 | 4.99 | -134.1 | 11 |
| OBJ-45B0D8423AFF | 12459 | NorseGreatMeadHall_9 | NorseGreatHall | Skjoldheim | 468.2 | 4.46 | 98.6 | 17 |
| OBJ-D17EEF4D4009 | 10329 | IslandGarrisonOutpost_9 | IslandGarrisonOutpost | Skjoldheim | 470 | 4.56 | 100 | 11 |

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
