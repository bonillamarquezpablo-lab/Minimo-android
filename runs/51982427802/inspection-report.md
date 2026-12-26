# EL SIN NOMBRE — Inspector único

- Una sola entrada ejecuta todas las comprobaciones y capturas.
- La inspección principal del mundo es de solo lectura: no mueve, oculta ni elimina construcciones.
- Las pruebas de reparación se ejecutan en un navegador de prueba independiente y desechable.
- Build: **0.6.409**
- Duración: **2279948 ms**

## Resultado de cada fase

| Fase | Estado | Duración | Código |
|---|---|---:|---:|
| Arranque del juego y modelo vikingo real | passed | 277400 ms | 0 |
| Texturas, carga y preparación de cámara | failed | 142160 ms | 2 |
| Cimentación, estructuras y simulación de reparación en entorno desechable | failed | 84895 ms | 2 |
| Referencias costeras, agua, visibilidad y capturas de entorno | failed | 97261 ms | 1 |
| Inventario completo, identidades y cámaras desde el agua | timed_out | 1207111 ms | — |
| Capturas visuales y diagnóstico de fauna terrestre | passed | 242093 ms | 0 |
| Lámina e informe visual de fauna | passed | 777 ms | 0 |
| Informe visual unificado de estructuras | passed | 3547 ms | 0 |
| Lámina de referencias costeras | failed | 46 ms | 1 |
| Comparación gráfica móvil S26 Ultra ANTES/DESPUÉS + FPS — cuatro fases horarias | failed | 224439 ms | 1 |
| Informe visual ANTES/DESPUÉS y mapas de diferencias | failed | 44 ms | 1 |
| Guardar capturas en el historial del Inspector | failed | 0 ms | 1 |

## Fauna 3D — capturas e informe

- Animales y aves detectados: **8**
- Vistas verificadas: **40**
- Avisos de geometría, rig, textura o animación: **0**
- Lámina: **artifacts/fauna-visual-captures/fauna-contact-sheet.jpg**
- Informe: **artifacts/fauna-visual-captures/fauna-inspection-report.md**

| Actor | Especie | Rig | Mallas visibles/total | Vértices skin | Huesos | Texturas | Clips | Dimensiones (m) |
|---|---|---|---:|---:|---:|---:|---:|---|
| RealSeagullActor_0 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.6793 × 0.1934 × 0.6834 |
| RealSeagullActor_1 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.6072 × 0.5141 × 0.4546 |
| RealSeagullActor_2 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.6075 × 0.5072 × 0.4621 |
| RealSeagullActor_3 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.581 × 0.5013 × 0.3364 |
| RealSeagullActor_4 | gull | Vuelo 9/9 · activo | 1/1 | 8982 | 80 | 0 | 4 | 0.5873 × 0.492 × 0.3087 |
| WildlifeActor_deer_0 | deer | Óseo | 7/7 | 4276 | 48 | 0 | 13 | 0.4797 × 1.3764 × 1.4919 |
| WildlifeActor_stag_1 | stag | Óseo | 6/6 | 4203 | 40 | 0 | 13 | 0.8391 × 1.7339 × 1.6184 |
| WildlifeActor_wolf_2 | wolf | Óseo | 4/4 | 3994 | 53 | 0 | 12 | 0.3236 × 0.7292 × 1.5677 |

## Inventario de estructuras

- Islas: **13**
- Objetos estructurales candidatos: **65**
- Cabañas registradas: **12**
- Campamentos: **8**
- Guarniciones: **9**
- Texturas pendientes detectadas: **1**
- Cámaras: **39 / 98**
- Fallos de cámara: **30**

## Comparación visual antes/después

- Fases capturadas: **0 / 4**
- Semilla compartida: **20261110**
- Informe: **artifacts/hrafn-before-after/report.md**

## Lista de estructuras detectadas

| Código | ID interno | Nombre | Tipo | Isla | X | Y | Z | Mallas |
|---|---:|---|---|---|---:|---:|---:|---:|
| OBJ-625051DCBAF7 | 11787 | ForgeHammerStand_3 | blacksmith-forge | Bahía de Hrafn | 19.95 | 0.92 | 141.35 | 5 |
| OBJ-2DC9DF4928CB | 11769 | NorseBlacksmithForge_3 | NorseBlacksmithForge | Bahía de Hrafn | 21.2 | 0.92 | 141.1 | 5 |
| OBJ-8A9BE4F59365 | 12407 | IslandOutpost_3 | IslandOutpostCamp | Bahía de Hrafn | 16.32 | 0.97 | 146.32 | 12 |
| OBJ-5D37D6A395F3 | 11798 | NorseWatchTower_3 | NorseWatchTower | Bahía de Hrafn | 38.5 | 1.11 | 135.4 | 16 |
| OBJ-6BED4EAABFCC | 8044 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 35 | 0.91 | 138.5 | 10 |
| OBJ-0D70DB07E42F | 7470 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 28 | 0.9 | 143 | 10 |
| OBJ-53EB6C5D853B | 7757 | WeatheredNorseHut | NorseHut | Bahía de Hrafn | 22 | 0.91 | 148.5 | 10 |
| OBJ-B0D0DECAE7DA | 12197 | DetailedNorseHearth | unidentified-geometry-cluster | Bahía de Hrafn | 25 | 0.92 | 148 | 21 |
| OBJ-D451A623F06D | 11737 | FirewoodRack_3 | unidentified-geometry-cluster | Bahía de Hrafn | 23.3 | 0.92 | 149.2 | 9 |
| OBJ-5A28B552E34F | 12432 | IslandScoutCamp_3 | IslandScoutCamp | Bahía de Hrafn | 19.67 | 1.42 | 162.42 | 2 |
| OBJ-2008A8E4C298 | 9555 | IslandGarrisonOutpost_6 | IslandGarrisonOutpost | Cabo de Bruma | 285.32 | 4.2 | 154.82 | 11 |
| OBJ-BE5FDDEBB694 | — | NorseCoastalBeacon_12 | unregistered-structural-root | Cabo del Vigía | -45 | 4.86 | -465 | 5 |
| OBJ-E2093F659514 | 11063 | IslandGarrisonOutpost_12 | IslandGarrisonOutpost | Cabo del Vigía | -41.92 | 5.56 | -466.42 | 11 |
| OBJ-0B66961B460B | 10061 | IslandGarrisonOutpost_8 | IslandGarrisonOutpost | Costa de las Tormentas | 292.04 | 5.91 | -264.71 | 11 |
| OBJ-ACC0695B4E41 | 11527 | ForgeHammerStand_1 | blacksmith-forge | Costa de Skall | 126.95 | 0.92 | 12.35 | 5 |
| OBJ-6D08E2050352 | 11509 | NorseBlacksmithForge_1 | NorseBlacksmithForge | Costa de Skall | 128.2 | 0.92 | 12.1 | 5 |
| OBJ-65CFCDEA9390 | 12372 | IslandScoutCamp_1 | IslandScoutCamp | Costa de Skall | 126.69 | 0.81 | 31.94 | 2 |
| OBJ-EA398655713D | 4577 | WeatheredNorseHut | NorseHut | Costa de Skall | 129 | 0.91 | 19.5 | 10 |
| OBJ-AB0ED1AB7398 | 11477 | FirewoodRack_1 | unidentified-geometry-cluster | Costa de Skall | 130.3 | 0.92 | 20.2 | 9 |
| OBJ-85DB97ACFA92 | 11957 | DetailedNorseHearth | unidentified-geometry-cluster | Costa de Skall | 132 | 0.92 | 19 | 21 |
| OBJ-8E7B2C11FC94 | 4290 | WeatheredNorseHut | NorseHut | Costa de Skall | 135 | 0.9 | 14 | 10 |
| OBJ-DC7311790D77 | 12347 | IslandOutpost_1 | IslandOutpostCamp | Costa de Skall | 134.59 | 0.93 | 29.34 | 12 |
| OBJ-388AFEC845D5 | 11538 | NorseWatchTower_1 | NorseWatchTower | Costa de Skall | 141.04 | 0.92 | 5.79 | 16 |
| OBJ-45C25FF9FA9A | 4864 | WeatheredNorseHut | NorseHut | Costa de Skall | 142 | 0.91 | 9.5 | 10 |
| OBJ-FADA17084E96 | 9305 | IslandGarrisonOutpost_5 | IslandGarrisonOutpost | Isla de las Cenizas | -141.87 | 5.15 | -125.12 | 11 |
| OBJ-3E274428D593 | 10557 | IslandGarrisonOutpost_10 | IslandGarrisonOutpost | Isla de los Juramentos | -470 | 5.66 | -310 | 11 |
| OBJ-E188CD7D4437 | 12616 | NorseThingstead_10 | unregistered-structural-root | Isla de los Juramentos | -470 | 5.66 | -310 | 5 |
| OBJ-F0EF5B6A6D71 | 11668 | NorseWatchTower_2 | NorseWatchTower | Isla de los Pinos | -121.5 | 0.98 | 37.4 | 16 |
| OBJ-C8003DD0971A | 6450 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -125 | 0.91 | 40.5 | 10 |
| OBJ-890CF45B7982 | 5876 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -132 | 0.9 | 45 | 10 |
| OBJ-D700A5CABE96 | 12377 | IslandOutpost_2 | IslandOutpostCamp | Isla de los Pinos | -129.43 | 0.92 | 51.32 | 12 |
| OBJ-9A826BB6FBA4 | 12077 | DetailedNorseHearth | unidentified-geometry-cluster | Isla de los Pinos | -135 | 0.92 | 50 | 21 |
| OBJ-7934B2219FA5 | 11639 | NorseBlacksmithForge_2 | NorseBlacksmithForge | Isla de los Pinos | -138.8 | 0.92 | 43.1 | 5 |
| OBJ-1BFC03DDBABB | 11657 | ForgeHammerStand_2 | blacksmith-forge | Isla de los Pinos | -140.05 | 0.92 | 43.35 | 5 |
| OBJ-CD6864A914C5 | 11607 | FirewoodRack_2 | unidentified-geometry-cluster | Isla de los Pinos | -136.7 | 0.92 | 51.2 | 9 |
| OBJ-8B5911954BC0 | 6163 | WeatheredNorseHut | NorseHut | Isla de los Pinos | -138 | 0.91 | 50.5 | 10 |
| OBJ-71EFED7AB0C7 | 12402 | IslandScoutCamp_2 | IslandScoutCamp | Isla de los Pinos | -132.83 | 2.34 | 66.67 | 2 |
| OBJ-2DC38F7C81B4 | 10809 | IslandGarrisonOutpost_11 | IslandGarrisonOutpost | Isla del Altar | 60 | 5.79 | 465 | 11 |
| OBJ-F676A0008E43 | 9807 | IslandGarrisonOutpost_7 | IslandGarrisonOutpost | Isla del Cuerno | -288.16 | 5.26 | 230.59 | 11 |
| OBJ-FC297EF2888A | 2462 | PabloTheNamelessBody | unidentified-geometry-cluster | Isla del Cuervo | -47 | 2.05 | 8 | 104 |
| OBJ-123CB2387E85 | 2461 | PabloTheNameless | unidentified-geometry-cluster | Isla del Cuervo | -47 | 2.05 | 8 | 105 |
| OBJ-64DE74A939C2 | 12807 | PoorNorseCastawayCamp | StarterCastawayCamp | Isla del Cuervo | -40 | 2.32 | 15.5 | 10 |
| OBJ-89FBD4A1DC91 | 12836 | DetailedNorseHearth | unidentified-geometry-cluster | Isla del Cuervo | -38.6 | 2.38 | 16.45 | 21 |
| OBJ-D9A847188785 | 14294 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -20.13 | 3.372 | 19.792 | 5 |
| OBJ-C3CD015A4A9A | 14225 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -22.403 | 2.108 | 28.852 | 5 |
| OBJ-95AA8463BF09 | 13865 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | -13.322 | 3.631 | 18.871 | 5 |
| OBJ-716B2AAEA82D | 13932 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 3.478 | 2.354 | 23.672 | 5 |
| OBJ-04F2F7D3A96A | 12342 | IslandScoutCamp_0 | IslandScoutCamp | Isla del Cuervo | 10.15 | 3.63 | 7.9 | 2 |
| OBJ-C5F372C8DE6D | 11379 | NorseBlacksmithForge_0 | NorseBlacksmithForge | Isla del Cuervo | 11.65 | 3.57 | -14.6 | 5 |
| OBJ-95CF9C8CC5F2 | 11397 | ForgeHammerStand_0 | blacksmith-forge | Isla del Cuervo | 12.643 | 3.339 | -12.998 | 5 |
| OBJ-C766C30FB784 | 14109 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 11.542 | 3.171 | -23.834 | 5 |
| OBJ-AE204D8FFAE5 | 11347 | FirewoodRack_0 | unidentified-geometry-cluster | Isla del Cuervo | 15.99 | 1.05 | -5.15 | 9 |
| OBJ-B7A880B19C57 | 11837 | DetailedNorseHearth | unidentified-geometry-cluster | Isla del Cuervo | 17.69 | 2.58 | -6.35 | 21 |
| OBJ-54D8F3CE8987 | 14352 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 14.303 | 1.775 | 22.771 | 5 |
| OBJ-092FB720AEAE | 2989 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 21.59 | 0.91 | -17.41 | 10 |
| OBJ-2EB224753890 | 13802 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 19.808 | 1.775 | -28.355 | 5 |
| OBJ-456C881C48BA | 2702 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 24.69 | 0.9 | -13.35 | 10 |
| OBJ-8D5898C62415 | 13996 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 28.167 | 1.222 | 11.775 | 5 |
| OBJ-F72241456EB0 | 3276 | WeatheredNorseHut | NorseHut | Isla del Cuervo | 28.69 | 0.91 | -16.35 | 10 |
| OBJ-D34CDB7CE1C5 | 11408 | NorseWatchTower_0 | NorseWatchTower | Isla del Cuervo | 31.19 | 0.92 | -18.95 | 16 |
| OBJ-F19A6EAB6CC7 | 12317 | IslandOutpost_0 | IslandOutpostCamp | Isla del Cuervo | 33.05 | 1.01 | 6.05 | 12 |
| OBJ-6DCF46A7638D | 14049 | NaturalBroadleafShrub | unidentified-geometry-cluster | Isla del Cuervo | 34.744 | 0.993 | 0.799 | 5 |
| OBJ-FBCE1C47F54D | 9058 | IslandGarrisonOutpost_4 | IslandGarrisonOutpost | Islote del Hielo | 144.65 | 4.99 | -134.1 | 11 |
| OBJ-8920D9BC371A | 12437 | NorseGreatMeadHall_9 | NorseGreatHall | Skjoldheim | 468.2 | 4.46 | 98.6 | 17 |
| OBJ-F93C452ED777 | 10307 | IslandGarrisonOutpost_9 | IslandGarrisonOutpost | Skjoldheim | 470 | 4.56 | 100 | 11 |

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
