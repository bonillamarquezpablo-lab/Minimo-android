# Límites del repositorio — EL SIN NOMBRE

Este repositorio contiene exclusivamente el videojuego web 3D **EL SIN NOMBRE**, construido con Babylon.js: runtime del mundo, islas, NPC, fauna, Inspector Center, recursos 3D, Service Worker, pruebas de aceptación y publicación mediante GitHub Pages.

## Proyecto separado: Mínimo Android

La aplicación Android **Mínimo** vive en otro repositorio:
https://github.com/bonillamarquezpablo-lab/00157916

Su proyecto Gradle, código Kotlin/Jetpack Compose, catálogo de tiendas, búsqueda de productos, precios e historial pertenecen únicamente a ese repositorio. No se deben copiar aquí.

## Protección automática

`tools/check_repository_boundary.py` verifica los archivos versionados y falla si aparecen en este repositorio un proyecto Gradle/Android, un manifiesto Android o fuentes Kotlin de la aplicación. El workflow `.github/workflows/repository-boundary-check.yml` ejecuta la comprobación en cada PR y en los cambios de `main`.

La regla no toca el motor, la calidad gráfica ni los sistemas del videojuego. Solo evita futuras incorporaciones accidentales de archivos de la app Android.
