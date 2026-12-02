# Dónde nos quedamos (2 dic 2026)

Sesión: https://claude.ai/code/session_01JKWXu83X5C7RkvQXWY5GDj (se puede reabrir desde la lista de sesiones)

## Hecho
- **1.6.0** publicada (en `main` y en Releases): saludos desde los comentarios del directo de Facebook.
  - `facebook.js` (servidor), sección 💬 Saludos del Control, permiso guardado solo en la PC (`datos/facebook.json`).
  - Probado con un Facebook simulado y con un directo real: conecta a la página **Bethel Suiza** y los comentarios llegan.
- Páginas públicas para Meta en `docs/` (privacidad, eliminación de datos, ícono 1024) y la guía `GUIA-META.md`.

## Problema abierto
Los comentarios llegan **"sin nombre"** mientras la app de Meta (MMM LED COMMENTS) esté "Sin publicar".
Solución: publicar la app (Meta aprueba `pages_read_engagement` y `pages_read_user_content`).
El usuario NO quiere que los hermanos escriban nada especial: descartada la idea de sacar el nombre del texto.

## Pendiente (lo hace el usuario, con GUIA-META.md)
1. GitHub → Settings → Pages → main → /docs (activar las páginas de privacidad).
2. Meta: pegar enlaces e ícono en Configuración de la app → Básica.
3. Verificar la iglesia (Movimiento Misionero Mundial, Ginebra) con un documento oficial.
4. Pedir acceso avanzado a los permisos + grabar el video (guion en la guía) + enviar a revisión.
5. Al aprobar: Publicar la app y en MMM LED ⚙ → Volver a conectar (token nuevo + clave secreta).

## Ideas para después
- Si un comentario no trae nombre, mostrar solo el mensaje (sin "Desde Facebook").
- Opción de que los saludos salgan solos en pantalla uno tras otro (el usuario pidió "automático"; hoy pasan solos a la cola pero hay que pulsar "Siguiente saludo").

## Datos
- Iglesia: Movimiento Misionero Mundial (sede en Perú). Canal digital: Bethel Suiza. Ginebra, Suiza.
- Correo de contacto público: mmmsuiza777@gmail.com
- App de Meta: MMM LED COMMENTS, ID 1003784072799129.
