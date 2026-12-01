# MMM LED (alabanzas-pc)

Programa de la PC de la iglesia: Control y pantalla LED (alabanzas, Biblia, anuncios, saludos, fotos, videos, presentaciones y audios).

## Cómo se publica una actualización
1. Cambiar el número de `version` en `package.json` (por ejemplo `1.5.1`).
2. Subir los cambios y una etiqueta con ese número: `v1.5.1`.
3. GitHub arma el instalador solo (pestaña **Actions**) y lo deja en **Releases**.
4. La PC de la iglesia lo descarga sola y se instala al cerrar el programa.

Las alabanzas, recursos y ajustes se guardan aparte (Documentos), no se borran al actualizar.
