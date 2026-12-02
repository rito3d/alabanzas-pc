# Guía: publicar la app de Meta "MMM LED COMMENTS"

Objetivo: que Facebook envíe el **nombre** de quien comenta en el directo de **Bethel Suiza**,
para que los saludos salgan con nombre en MMM LED sin que nadie escriba nada especial.

Todo lo que dice **COPIAR** se copia tal cual. Los textos para Meta están en inglés porque
la revisión de Meta se hace en inglés.

---

## Paso 0 — Activar la página web de privacidad (GitHub, 3 clics)

1. Abre **github.com/rito3d/alabanzas-pc** → pestaña **Settings** (Configuración).
2. A la izquierda: **Pages**.
3. En **Build and deployment → Source** elige **Deploy from a branch**.
   En **Branch** elige **main** y la carpeta **/docs** → **Save**.
4. Espera 1–2 minutos y abre estos enlaces para comprobar que se ven:
   - Política de privacidad: **https://rito3d.github.io/alabanzas-pc/privacidad.html**
   - Eliminación de datos: **https://rito3d.github.io/alabanzas-pc/eliminar-datos.html**
   - Página de la app: **https://rito3d.github.io/alabanzas-pc/**

---

## Paso 1 — Datos básicos de la app

developers.facebook.com → **Mis apps** → **MMM LED COMMENTS** → **Configuración de la app → Básica**

| Campo | Qué poner |
|---|---|
| Nombre visible | `MMM LED COMMENTS` (ya está) |
| Correo electrónico de contacto | `mmmsuiza777@gmail.com` |
| URL de la política de privacidad | `https://rito3d.github.io/alabanzas-pc/privacidad.html` |
| URL de las Condiciones del servicio (si lo pide) | `https://rito3d.github.io/alabanzas-pc/privacidad.html` |
| URL de las instrucciones de eliminación de datos | `https://rito3d.github.io/alabanzas-pc/eliminar-datos.html` |
| Ícono de la app (1024 × 1024) | descarga `docs/icono-meta.png` del repositorio (botón **Download raw**) y súbelo |
| Categoría | **Negocios y páginas** (Business and Pages) o **Utilidades** |

Abajo pulsa **Guardar cambios**.

---

## Paso 2 — Verificar la iglesia (Meta Business)

Meta suele pedir esto antes de dar acceso avanzado. Se hace en la cuenta comercial donde está
la app (la de la dirección `business_id=...`).

1. Abre **business.facebook.com/settings** → **Centro de seguridad** (Security Center).
2. En **Verificación del negocio** pulsa **Iniciar verificación**.
3. Datos:
   - Nombre legal: **Movimiento Misionero Mundial** (exactamente como aparece en el documento oficial de la iglesia en Suiza)
   - País: **Suiza** · Ciudad: **Ginebra** · la dirección del local
   - Correo: `mmmsuiza777@gmail.com`
4. Sube **un documento oficial** con el nombre y la dirección, por ejemplo:
   - extracto del Registro de Comercio (Registre du commerce / Handelsregister) o estatutos de la asociación,
   - o una factura de luz, internet o teléfono a nombre de la iglesia con la dirección.
5. Meta confirma por correo o por un código. Tarda de 1 a 10 días.

> Si la iglesia no está registrada en Suiza a su propio nombre, pregunta al pastor si la sede
> (Perú) tiene un documento para Suiza. Si no hay ninguno, escríbeme y buscamos otra forma.

---

## Paso 3 — Permisos y revisión de la app

1. En el menú de la app: **Casos de uso** → **Administrar todos los aspectos de tu página** → **Personalizar**.
2. Revisa que estén agregados **pages_show_list**, **pages_read_engagement** y **pages_read_user_content**.
3. En **pages_read_engagement** y **pages_read_user_content** pulsa **Solicitar acceso avanzado**
   (o ve a **Revisión de la app → Permisos y funciones** y busca cada uno).
4. Meta pide **una prueba de uso** de cada permiso antes de enviarlo: hay que usarlo al menos una vez.
   Ya lo hiciste al leer el directo de prueba en MMM LED. Si sale "0 llamadas", vuelve a hacer un
   directo corto y pulsa **▶ Leer el directo**; espera hasta 24 h a que Meta lo cuente.
5. Rellena el formulario de cada permiso con los textos de abajo y sube el video (Paso 4).

### COPIAR — Descripción de la app (si la pide)

```
MMM LED is the in-house LED screen software of the Movimiento Misionero Mundial church in Geneva,
Switzerland. During our services we broadcast live on our own Facebook Page "Bethel Suiza".
The app reads the comments posted on our live videos so that the screen operator can choose
greetings from viewers and display them on the church LED screen and on our broadcast
(e.g. "Maria — Blessings to the whole church!"). The app is only used with our own Page,
by our own staff, on one church computer. Comments are kept only in memory during the service
and are never stored, shared or used for any other purpose.
```

### COPIAR — pages_read_engagement

```
We use pages_read_engagement to find the live video that is currently broadcasting on our own
Page (Bethel Suiza) via /{page-id}/live_videos, and to read the comments posted on that live video
via /{live-video-id}/comments. The comments appear in a list in our church's screen-control
software (MMM LED). The operator chooses which greetings to show on the LED screen in the church
and on the broadcast. Nothing is posted back to Facebook and no data is stored after the service.
```

### COPIAR — pages_read_user_content

```
Our viewers send greetings to the church by commenting on our live videos. Without
pages_read_user_content the comments arrive without the commenter's name, so the greeting
cannot be shown properly. We use this permission only to read the public name of the person who
commented together with the comment text on live videos of our own Page (Bethel Suiza), so that
the screen operator can display "Name — greeting" on the church LED screen and broadcast.
The name is shown exactly as it appears publicly on the video, is kept only in memory during the
service, and is never stored, shared or used for any other purpose.
```

### COPIAR — Instrucciones para el revisor (si las pide)

```
The app is a desktop program used only inside our church; it is not available to the public.
The screen recording shows the complete flow: (1) connecting the Page Bethel Suiza with a Page
access token, (2) pressing "Read the live video", (3) a comment written on the live video appearing
in the list, and (4) the operator showing it on the LED screen. The interface is in Spanish:
"Conectar Facebook" = Connect Facebook, "Leer el directo" = Read the live video,
"Comentarios de Facebook" = Facebook comments, "Mostrar" = Show on screen.
```

---

## Paso 4 — Grabar el video (1 a 2 minutos)

Graba la pantalla de la PC con **Win + Alt + R** (Xbox Game Bar) o con OBS. Sin sonido está bien.
Ten abierta la pantalla LED (o su vista) para que se vea el resultado.

1. **(0:00)** Muestra MMM LED abierto en **💬 Saludos**.
2. **(0:10)** Pulsa **⚙ → Volver a conectar** y enseña la ventana **Conectar Facebook**
   (se puede mostrar el Explorador de la API Graph sacando el token con los 3 permisos
   y eligiendo la página **Bethel Suiza**). **No muestres la clave secreta.**
3. **(0:40)** Empieza un directo de prueba en Bethel Suiza (puede ser "Solo yo").
4. **(0:50)** En MMM LED pulsa **▶ Leer el directo**: se ve "● Leyendo el directo".
5. **(1:00)** Desde el celular escribe un comentario en el directo, por ejemplo *"¡Bendiciones desde Ginebra!"*.
6. **(1:05)** Se ve aparecer el comentario en **Comentarios de Facebook**.
7. **(1:10)** Pulsa **💬** y muestra el saludo en la pantalla LED / vista previa.
8. **(1:20)** Pulsa **⏸ Detener**. Fin.

Guarda el video como **MP4** y súbelo en el formulario de cada permiso.

---

## Paso 5 — Enviar y publicar

1. **Revisión de la app → Solicitudes** → **Enviar a revisión**.
2. Espera la respuesta de Meta (suele ser de unos días a 2 semanas). Si piden cambios, mándame
   el mensaje exacto y te digo qué responder.
3. Cuando esté **aprobado**: menú izquierdo **Publicar** → **Publicar** (la app pasa de
   "Sin publicar" a "Publicada").
4. En MMM LED: **Saludos → ⚙ → Volver a conectar** (con token nuevo + clave secreta).
   Desde ahí los comentarios llegan **con el nombre**.

---

### Si algo no coincide con lo que ves en Meta

Meta cambia sus pantallas a menudo. Si un botón no está donde dice esta guía, haz una captura
y mándamela.
