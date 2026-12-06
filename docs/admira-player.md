# Player único · `assets/admira-player.mjs`

Un solo reproductor para todo lo que Admira Director publica hacia una pantalla, y
un solo blindaje de quiosco para todos los reproductores publicados.

| Pieza | Qué es | Quién lo usa |
|---|---|---|
| `PLAYER_JS` | Proyector de un plan de Director: Stage + Cast + Score, marcas, reglas XPL, scripts Admingo | «Publicar → Xperiencia» (`publish-xperiencia.js`), Vista responsive, lo que sale al Stock **y el Creador de interactivos** (tarjetas y zonas táctiles) |
| `KIOSK_JS` | Blindaje de quiosco | Todo documento de `playerDocument()` y, con `withKiosk`, la cafetería del Creador |
| `EXT_JS` | Puente con los sprites de botón y el miembro Carta (`kiosk-sprite.js`) | Solo si la pieza los usa (el Creador siempre: sus pantallas son botones) |
| `playerDocument()` | Arma el `index.html` autocontenido (con `csp` opcional) | `publish-xperiencia.js`, `interactive-player.mjs` |
| `withKiosk(html)` | Pone el blindaje a otro reproductor sin tocar su documento | La cafetería (`interactive-project.mjs`) |

Todo es **texto ES5** (`var`, `function`): viaja dentro del HTML exportado y tiene que
correr en los WebView de las tiendas (Android, Tizen, tablets MediaTek).

## Contrato del plan (todo opcional)

| Campo | URL | Efecto |
|---|---|---|
| `idleReset` (s, 0 = nunca, 5–3600) | `?reposo=N` (manda la URL) | Tras N s sin tocar **y solo si alguien tocó**, la pieza vuelve a su arranque: fotograma 1, textos y sprites como venían, carrito vacío, scripts Admingo y reglas XPL de cero |
| `kiosk: true` | `?kiosk=1` / `?kiosk=0` (manda la URL) | Modo quiosco explícito |

Ambos se fijan al publicar, en el diálogo «Publicar Xperiencia». El Creador pone
`idleReset` = el «reinicio» de su proyecto (10–300 s).

Además: `?zonas=1` dibuja el contorno de las zonas táctiles, para revisar una pieza.

| Campo | Dónde | Efecto |
|---|---|---|
| `fit` | Cast | `contain` · `fill` · `cover` (por defecto `cover`, como el Stage) |
| `alt` | Cast | Texto alternativo de la imagen |
| `anchor: n` | Stage | El sprite se coloca en % de la imagen **visible** del miembro `n` del Cast (con su `fit`), no del Stage: zonas táctiles sobre una foto, exactas en cualquier formato de pantalla. Hasta que la imagen carga, en % de su caja |
| `ariaLabel` | Stage y Cast | Nombre accesible |

Los sprites táctiles (`interactive`) son `role="button"` con `tabindex="0"`: se recorren
con Tab y se pulsan con Enter o espacio, como con el dedo.

## Blindaje (`window.ADMIRA_KIOSK`)

| Modo | Cuándo | Qué hace |
|---|---|---|
| `kiosk` | `?kiosk=1` o `plan.kiosk` | Todo lo de `touch` + pantalla completa al primer toque (y al siguiente si alguien sale) + cursor oculto tras 3 s |
| `touch` | Automático: pantalla táctil y página principal (no iframe) | Pantalla siempre encendida (Wake Lock, se recupera al volver a estar visible), sin zoom (pellizco, doble toque, Ctrl+rueda, Ctrl±), sin menú contextual, sin arrastrar imágenes ni seleccionar texto (salvo en campos) |
| `off` | `?kiosk=0`, escritorio, o dentro de un iframe | Nada: el canal de admira.tv y las vistas previas gobiernan su pantalla |

## Robustez

- **El bucle nunca se corta.** Antes, una excepción dentro del bucle paraba
  `requestAnimationFrame` y la pantalla se quedaba congelada para siempre.
- **Un sprite que falla al pintarse** se aísla: el resto se sigue pintando y no se
  reinicia nada.
- **Errores de lógica** (reglas, scripts): con 20 en un minuto, la pieza vuelve al
  inicio, como mucho una vez por minuto. Con 3 vueltas en 10 minutos, recarga la
  página, solo si hay red y como mucho una vez cada 10 minutos.
- **Media que no carga** (sin red, enlace caído): se oculta en vez de dejar el icono
  roto y se reintenta con el evento `online`.
- **Latido**: dentro de un iframe, la pieza envía `postMessage({source:"ainimation-xperiencia",
  event:"heartbeat", player, frame, playing, errors, resets, uptime})` cada 30 s, además de
  `duration`, `reset` y `reload`. Si el latido se para, la pieza está colgada.
- **Salud**: `window.XPERIENCIA.health()` devuelve player, errores, recuperaciones,
  vueltas al inicio, último error, fotograma, modo quiosco, wake lock y pantalla completa.

## Paridad con el Studio

La interpolación es la del Studio (`interpolateStageKeyframe` en `app.js`):

- La curva (`linear`, `ease-in`, `ease-out`, `ease-in-out`) la pone el keyframe del que
  se **sale**.
- Se interpolan opacidad y rotación (en grados sin normalizar: 0 → 360 es una vuelta).
- Un miembro del Cast sin keyframes está donde se colocó (`stageX/Y/W/H`).
- Las imágenes y los vídeos se encajan con `object-fit: cover`, como en el Stage.

Diferencia consciente: el Studio limita el tamaño de los miembros del Cast al 80 %
mientras se edita, y el player no, para que un fondo al 100 % salga a sangre.

## El Creador de interactivos

`playerHtml()` (`interactive-project.mjs`) arma la pieza con `interactive-player.mjs`:
el proyecto pasa por `directorPlan()` (`interactive-plan.mjs`, el mismo plan que abre
«Afinar en Director») y se reproduce con este player, bajo la CSP estricta del Creador
(`default-src 'none'`, solo `data:` para imágenes). Lo usan la vista previa, la
descarga, el paquete de formatos y las entregas del Worker. Al reproducir (no se guarda
en el proyecto): el fondo va debajo de la imagen, la imagen se ve entera (`contain`),
las zonas táctiles se anclan a ella sin texto encima y, en «zonas táctiles», el título
y el aviso de recreación van en franjas fuera de la foto. La cafetería sigue con su
aplicación propia (`cafeteriaHtml`) y el mismo blindaje.

Los motores viajan dentro como texto: `assets/admira-runtime.mjs` es **generado**
(`npm run build:runtime`) a partir de `xpl-runtime.js` y `admingo.js`. Lo regeneran
`npm run stamp` (sello y publicación en Pages) y `cloud-library/build-preview.mjs`
(Worker); un test falla si la copia del repo se queda atrás. Se importa **sin `?v=`**
para que el service worker nunca sirva un motor viejo.

## Versionado

Lo cachea el service worker (caché primero para `/assets/?v=`). **Si cambias este
fichero, sube `PLAYER_VERSION`, el `health.version` de `PLAYER_JS` y el `?v=player-N`
de sus imports** (`publish-xperiencia.js`, `interactive-project.mjs`,
`interactive-player.mjs`).

## Pendiente (siguiente paso del player único)

- **El Director pinta la imagen del Creador con `cover`** y las zonas en % del Stage
  (no de la foto): al afinar en Director se ve distinto de lo que reproduce el player.
- **Proyector del Studio (`?play=1`) → mismo pintado.**
- **Entrega en un player físico** (admira.tv → tótem real), con el latido como
  acuse de reproducción.

Tests: `node --test tests/admira-player.test.mjs` (los casos de navegador usan
Chrome sin ventana).
