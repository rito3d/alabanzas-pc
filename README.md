# MMM LED (alabanzas-pc)

Programa de la PC de la iglesia: Control y pantalla LED (alabanzas, Biblia, anuncios, saludos, fotos, videos, presentaciones y audios).

## Cómo se publica una actualización
1. Cambiar el número de `version` en `package.json` (por ejemplo `1.5.1`).
2. Subir los cambios a `main`.
3. GitHub arma el instalador solo (pestaña **Actions**) y lo deja en **Releases**.
4. La PC de la iglesia lo descarga sola y se instala al cerrar el programa.

Las alabanzas, recursos y ajustes se guardan aparte (Documentos), no se borran al actualizar.

## 1.18.0: Solo cronómetro (deja ver vMix)
- Botón **⏱ Solo cronómetro (deja ver vMix)** (o F7): en vez de la LED a pantalla completa, sale un cronómetro pequeño arriba a la derecha de la pantalla LED y debajo se sigue viendo vMix. La transmisión no cambia.
- El cronómetro se pone como siempre en ⏱ Cronómetro (aunque diga "Pantalla completa", aquí sale pequeño; "Oculto" lo esconde). No salen letras, versículos, avisos, fotos, videos ni audios.
- Con el modo activo, en ⏱ Cronómetro aparece **Tamaño en la esquina**: Pequeño, Normal, Grande y Muy grande. Cambia al momento y se recuerda.
- El programa recuerda el modo: al abrirlo otra vez empieza igual. **📺 Prender pantalla LED** vuelve a la LED normal.

## 1.17.0: los versículos de la app aparecen en Culto de hoy
- Un versículo agregado en la app de los celulares a un culto con fecha de hoy aparece en **Culto de hoy** (📱). No sale solo a la pantalla: tocarlo muestra el capítulo y un clic en el versículo lo proyecta. En un pasaje (8:28-30) se avanza con Siguiente ▶.
- Se usa la Reina-Valera 1960 si está agregada en esta PC; si no, la 1909. Con (LSG), la Louis Segond. Si la cita no se reconoce, se puede proyectar el texto que llegó del celular.
- Si lo cambian o borran en la app, aquí también. Si lo quitas de Hoy, no vuelve salvo que lo cambien en la app.

## 1.15.0: el Control ordenado en el celular
- Solo en el celular (hasta 820 px de ancho); en la PC no cambia nada. Archivos: `public/movil.css` y `public/movil.js`.
- Las secciones (En vivo, Hoy, Alabanzas, Biblia…) van en **una sola fila** que se desliza y se queda arriba al bajar. Antes eran 9 botones grandes en 3 filas.
- Abajo siempre se ve **qué hay en la LED** (tocarlo lleva a En vivo), con ◀ Anterior / ⬛ / Siguiente ▶. Ya no se repiten Anterior/Siguiente junto al título.
- Al tocar una alabanza, una foto o un capítulo, la página **baja sola hasta sus pantallas**.
- En Anuncios, "Dónde sale, cómo entra y tamaño" va en un desplegable.
- El selector 🎨 de estilo del Control pasa a la sección Efectos. Sin las manchas de color del fondo.

## 1.13.0: partes del culto de hoy
- La lista **Culto de hoy** ahora se separa por partes con su color: **Adoración**, **Coros**, **Ofrendas**, **Especiales** o una propia (Santa Cena, Niños…). Lo que viene de la app ya llega con Adoración/Coros.
- Botón **🏷** en cada alabanza para elegir la parte (o escribir una nueva). En el borde de una parte, ▲/▼ la pasa a la parte de al lado. Cada parte tiene ▲/▼ para moverla entera.
- La cuadrícula del centro (Hoy) también se ve separada por partes. Las partes valen para ese día y se guardan solo en la PC (estado.partesCulto / partesNombres); "Vaciar" las quita.

## 1.12.1: el mouse no se ve en la LED
- En la pantalla LED del programa el puntero del mouse ya no aparece nunca, aunque el mouse o el lápiz pase por esa pantalla.

## 1.12.0: 📺 prende y apaga en Anuncios y Saludos
- En la tarjeta que está en la LED, el 📺 se queda a la vista y en verde: tocarlo quita **solo ese** anuncio o saludo (en el muro, solo ese saludo). Los demás avisos siguen en pantalla.

## 1.11.0: 📖 Biblia en grande
- En el panel Biblia, el botón **📖 Ver en grande** abre una ventana casi a pantalla completa: los 66 libros en cuadros por grupos de color → capítulos en botones grandes → versículos en letra grande. Tocar un versículo lo pone en la LED; a la derecha se ve la LED en vivo. Flechas = siguiente/anterior, Esc = volver un paso. También se escribe la cita (Juan 3:16) y se cambia la Biblia. Archivos: `public/biblia-grande.js/.css`.

## 1.10.0: Vidrio lima y botones con vida
- Estilo nuevo del Control **🎨 Vidrio lima**: barra de la izquierda de vidrio con brillo verde que sigue al mouse, verde lima como color principal, letras Plus Jakarta Sans y JetBrains Mono (en `public/fuentes`). Se pone solo una vez; se puede volver a otro estilo con 🎨.
- `botones-vivos.css/js`: ⬛ Pantalla negra se **mantiene apretada** 0,8 s (la tecla B sigue al instante), la vista previa brilla en el borde mientras hay algo en la LED, brillo en los botones principales, onda en cada clic, y 📺 Abrir LED / 💾 Guardar giran y muestran ✔.

## Saludos desde Facebook (desde 1.6.0)
En **Saludos → 📘 Conectar Facebook** se pega un token de la app de Meta "MMM LED COMMENTS"
(Explorador de la API Graph, permisos `pages_show_list`, `pages_read_engagement`, `pages_read_user_content`).
Con el ID y la clave secreta de la app el permiso no vence (la clave secreta no se guarda).
El programa lee los comentarios del directo en vivo de la página y el encargado elige cuáles salen en pantalla.
El permiso queda solo en la PC, en `datos/facebook.json`.
