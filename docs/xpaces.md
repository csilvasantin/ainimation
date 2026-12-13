# Xpaces · constructor de espacios IoT (13-dic-2026)

Página: /xpaces/ (noindex). Código: xpaces/core.mjs (catálogo, órdenes, modelo; sin DOM), xpaces/app.mjs (interfaz),
xpaces/xpaces.css. Pruebas: node --test tests/xpaces.test.mjs.

Un Xpace = una ubicación del registro (api.admira.store/locations) + los aparatos IoT que se arrastran a su suelo.
Se guarda en el navegador (localStorage xpaces:v1) y se exporta/importa en JSON. Guardarlo en el registro queda
pendiente: no hay API de escritura verificada para asignar ubicación a un aparato.

Layout: menú arriba, opciones a la derecha (ubicación, aparatos, control), avanzado a la izquierda (fuentes, cola,
estado en bruto) y línea de órdenes abajo (plegada en una línea; se estira arrastrando el borde; doble clic pliega;
recuerda la altura).

Arranca SIEMPRE en simulación: las órdenes se describen en la línea de órdenes y no salen. En vivo pide confirmación
global y por orden.

| Aparato | Estado (GET) | Control | En vivo |
|---|---|---|---|
| Cargador con tinta SY11-ab (eink-sy11-ab; el cargador y la tinta pequeña son el mismo aparato) | /signage/now?screen=eink-sy11-ab | POST /locations/cmd: follow, follow-galleon, follow-off, content-N, content-clear, refresh, standby, resume (puente MacStudio) | sí, con confirmación |
| Taza (PixelMug, Bubble CarlosGdG) | playertaza /api/mug-status, /api/store-binding | POST /api/store-binding (proyecto que sigue) | sí, con confirmación; texto libre pendiente (clave de editor) |
| Galaxy Z Fold8 (samsung-galaxy-fold-8-mupi) | /signage/now, /locations/devices, admira.tv /api/playlist | POST /locations/cmd: tag-X, standby, resume, sonido-on/off (player Android) | sí, con confirmación en cada orden (autorizado por Carlos el 13-dic-2026) |
