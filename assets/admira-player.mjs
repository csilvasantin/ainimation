/* ============================================================================
 * admira-player.mjs — EL reproductor de Admira Director (player único)
 * ----------------------------------------------------------------------------
 * Todo lo que sale del Studio hacia una pantalla pasa por aquí:
 *
 *   · PLAYER_JS  reproduce un plan de Director (Stage + Cast + Score + marcas,
 *                reglas XPL y scripts Admingo). Lo embebe «Publicar → Xperiencia»
 *                y lo que se emite desde el Stock.
 *   · KIOSK_JS   blindaje de quiosco, el MISMO para todos los reproductores
 *                publicados (también el del Creador de interactivos): pantalla
 *                siempre encendida, sin zoom ni menú contextual, pantalla
 *                completa en modo quiosco.
 *   · EXT_JS     puente con los sprites de Director (botón) y el miembro Carta.
 *   · playerDocument() arma el index.html autocontenido.
 *
 * Viven como TEXTO porque viajan dentro del HTML exportado: una pieza no puede
 * depender de ainimation.studio para reproducirse. Están escritos en ES5 (var,
 * function) a propósito: los players de las tiendas (WebView de Android,
 * Tizen, tablets MediaTek) no siempre traen un motor moderno.
 *
 * Contrato que lee el reproductor en el plan (todo opcional):
 *   idleReset  segundos sin tocar para volver al inicio (0 = nunca)
 *   kiosk      true = modo quiosco explícito (pantalla completa al primer toque)
 * Y en la URL: ?reposo=<s> manda sobre idleReset · ?kiosk=1|0 manda sobre kiosk.
 * ?zonas=1 dibuja el contorno de las zonas táctiles (para revisar una pieza).
 * En el Cast, fit: "contain" | "fill" | "cover" (por defecto cover, como el Studio)
 * y alt (texto alternativo de la imagen). En el Stage, anchor: <n> coloca el sprite
 * en % de la imagen VISIBLE del miembro n del Cast, no del Stage (zonas táctiles
 * sobre una foto); ariaLabel le da nombre accesible.
 * ========================================================================== */

export const PLAYER_VERSION = "player-2";

/* ---------------------------------------------------------------------------
 * KIOSK_JS — blindaje. Tres modos:
 *   kiosk  ?kiosk=1 o plan.kiosk: todo lo de «touch» + pantalla completa al
 *          primer toque y cursor oculto tras 3 s quieto.
 *   touch  automático en una pantalla táctil abierta como página principal
 *          (no en un iframe): pantalla siempre encendida, sin zoom, sin menú
 *          contextual, sin arrastrar imágenes ni seleccionar texto.
 *   off    ?kiosk=0, o un navegador de escritorio, o dentro de un iframe (el
 *          canal de admira.tv y las vistas previas ya gobiernan su pantalla).
 * Estado legible en window.ADMIRA_KIOSK para el soporte y los tests.
 * ------------------------------------------------------------------------- */
export const KIOSK_JS = String.raw`
(function () {
  "use strict";
  if (window.ADMIRA_KIOSK) return;
  var cfg = window.XP_KIOSK_CONFIG || null;
  if (!cfg) {
    try { var raw = document.getElementById("xp-plan"); cfg = raw ? { kiosk: JSON.parse(raw.textContent).kiosk } : {}; }
    catch (e) { cfg = {}; }
  }
  var q = new URLSearchParams(location.search);
  var isTop; try { isTop = window.top === window; } catch (e) { isTop = false; }
  var coarse = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches) || (navigator.maxTouchPoints || 0) > 0;
  var asked = q.get("kiosk");
  var mode = asked === "0" || cfg.kiosk === false ? "off"
    : asked === "1" || cfg.kiosk === true ? "kiosk"
    : isTop && coarse ? "touch" : "off";
  var state = { version: "kiosk-1", mode: mode, wakeLock: "off", fullscreen: false, blocked: 0, errors: 0 };
  window.ADMIRA_KIOSK = state;
  var root = document.documentElement;
  root.setAttribute("data-kiosk", mode);
  window.addEventListener("error", function () { state.errors += 1; });
  window.addEventListener("unhandledrejection", function () { state.errors += 1; });
  if (mode === "off") return;

  /* 1 · gestos que en un tótem solo estorban */
  var css = document.createElement("style");
  css.textContent = "html,body{touch-action:manipulation;overscroll-behavior:none;-webkit-tap-highlight-color:transparent;" +
    "-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}" +
    "input,textarea,select,[contenteditable]{-webkit-user-select:text;user-select:text;-webkit-touch-callout:default}" +
    "img,video{-webkit-user-drag:none}" +
    (mode === "kiosk" ? "html.ak-quiet,html.ak-quiet *{cursor:none!important}" : "");
  (document.head || root).appendChild(css);
  function block(event) { state.blocked += 1; event.preventDefault(); }
  document.addEventListener("contextmenu", block);
  document.addEventListener("dragstart", function (event) { var t = event.target; if (t && /^(IMG|VIDEO|A)$/.test(t.tagName)) block(event); });
  document.addEventListener("gesturestart", block);
  document.addEventListener("touchmove", function (event) { if (event.touches && event.touches.length > 1) block(event); }, { passive: false });
  document.addEventListener("wheel", function (event) { if (event.ctrlKey) block(event); }, { passive: false });
  document.addEventListener("keydown", function (event) {
    if ((event.ctrlKey || event.metaKey) && /^(\+|-|=|0)$/.test(event.key)) block(event);
  });

  /* 2 · la pantalla no se apaga mientras la pieza esté a la vista */
  var sentinel = null;
  function lock() {
    if (!navigator.wakeLock || !navigator.wakeLock.request) { state.wakeLock = "unsupported"; return; }
    if (sentinel || document.visibilityState !== "visible") return;
    navigator.wakeLock.request("screen").then(function (s) {
      sentinel = s; state.wakeLock = "on";
      s.addEventListener("release", function () { sentinel = null; state.wakeLock = "off"; });
    }).catch(function () { state.wakeLock = "denied"; });
  }
  lock();
  document.addEventListener("visibilitychange", lock);
  document.addEventListener("pointerdown", lock, true);   // hay navegadores que la piden tras un gesto

  if (mode !== "kiosk") return;

  /* 3 · pantalla completa al primer toque (y al siguiente, si alguien sale) */
  function full() {
    if (!isTop || document.fullscreenElement || document.webkitFullscreenElement) return;
    var request = root.requestFullscreen || root.webkitRequestFullscreen;
    if (!request) return;
    try { var p = request.call(root, { navigationUI: "hide" }); if (p && p.catch) p.catch(function () {}); } catch (e) {}
  }
  document.addEventListener("pointerdown", full, true);
  document.addEventListener("fullscreenchange", function () { state.fullscreen = !!document.fullscreenElement; });

  /* 4 · el cursor no se queda flotando en mitad de la pieza */
  var quiet = 0;
  function wake() {
    root.classList.remove("ak-quiet");
    clearTimeout(quiet);
    quiet = setTimeout(function () { root.classList.add("ak-quiet"); }, 3000);
  }
  document.addEventListener("pointermove", wake, true);
  wake();
})();
`;

/* ---------------------------------------------------------------------------
 * PLAYER_JS — el proyector. Pinta los items del Stage y el Cast, mueve el
 * tiempo y ejecuta reglas y scripts. Lo que el Studio hace y esto no (editar,
 * dibujar, importar) no pinta nada en una sala.
 * ------------------------------------------------------------------------- */
export const PLAYER_JS = String.raw`
(function () {
  "use strict";
  var Q = new URLSearchParams(window.__XP_Q || location.search);
  var XP_LANG = (Q.get("lang") || navigator.language || "es").slice(0, 2) === "en" ? "en" : "es";
  document.documentElement.lang = XP_LANG;
  if (Q.get("zonas") === "1") document.documentElement.setAttribute("data-zonas", "");
  var plan  = JSON.parse(document.getElementById("xp-plan").textContent);
  var rules = JSON.parse(document.getElementById("xp-rules").textContent);
  var marks = plan.markers || [];
  var payment = plan.payment || null;
  var fps   = Number(plan.fps || 24);
  var total = Number(plan.totalFrames || 240);
  var stage = document.getElementById("stage");
  var EXT = window.XP_EXT || null;          // miembro Carta/Quiosco y sprites de Director (botón)
  if (plan.stage && plan.stage.w && plan.stage.h) {
    stage.style.aspectRatio = plan.stage.w + " / " + plan.stage.h;
    stage.style.width = "min(100vw, " + (100 * plan.stage.w / plan.stage.h).toFixed(3) + "vh)";
  }
  // Formatos (7-oct-2026): ?ajuste=fit (por defecto, letterbox) | fill (cubre el player, recorta bordes).
  // El anfitrión puede pasar ?formato=vertical|horizontal|cuadrado&w=&h=; aquí solo se anotan: el ajuste
  // real se calcula con el tamaño vivo del iframe, así que vale para cualquier player (tótem, pared, móvil).
  (function () {
    var ajuste = Q.get("ajuste") === "fill" ? "fill" : "fit";
    var ar = plan.stage && plan.stage.w && plan.stage.h ? plan.stage.w / plan.stage.h : 16 / 9;
    document.documentElement.dataset.ajuste = ajuste;
    if (Q.get("formato")) document.documentElement.dataset.formato = Q.get("formato");
    if (ajuste === "fill") stage.style.width = "max(100vw, " + (100 * ar).toFixed(3) + "vh)";
    window.XP_FORMATO = { ajuste: ajuste, formato: Q.get("formato") || "", stage: ar };
  })();
  if (EXT && EXT.init) EXT.init(plan, stage);

  /* --- salud: lo que el soporte necesita saber sin abrir la consola --- */
  var health = { version: "player-2", errors: 0, recovered: 0, resets: 0, lastError: "", lastReset: "", started: Date.now() };
  function post(event, extra) {
    if (window.parent === window) return;
    var msg = { source: "ainimation-xperiencia", event: event, title: plan.title || "" };
    for (var k in (extra || {})) msg[k] = extra[k];
    try { window.parent.postMessage(msg, "*"); } catch (e) {}
  }

  /* --- Payment: checkout alojado, nunca campos de tarjeta en la pieza. --- */
  var payLayer = null;
  function showPayment() {
    if (!payment || payment.enabled !== true || !/^https:\/\//i.test(payment.checkoutUrl || "")) return;
    if (!payLayer) {
      payLayer = document.createElement("section");
      payLayer.className = "xp-payment";
      var title = document.createElement("strong"); title.textContent = payment.label || "Pagar ahora";
      var amount = document.createElement("span");
      amount.textContent = Number(payment.amount || 0) > 0
        ? new Intl.NumberFormat(undefined,{style:"currency",currency:payment.currency||"EUR"}).format(payment.amount) : "Checkout seguro";
      var button = document.createElement("button"); button.type = "button"; button.textContent = payment.label || "Pagar ahora";
      button.addEventListener("click", function () {
        var message = { source:"ainimation-xperiencia", event:"payment", checkoutUrl:payment.checkoutUrl,
          provider:payment.provider||"hosted", amount:Number(payment.amount||0), currency:payment.currency||"EUR", title:plan.title||"" };
        var opened = window.open(payment.checkoutUrl,"_blank","noopener");
        message.opened = !!opened;
        if (window.parent !== window) window.parent.postMessage(message,"*");
      });
      payLayer.append(title, amount, button); stage.appendChild(payLayer);
    }
    payLayer.hidden = false; playing = false;
  }

  /* --- tiempo --- */
  var frame = 1, playing = true, until = null, last = 0;
  function goToFrame(f) { frame = Math.min(Math.max(Number(f) || 1, 1), total); paint(); }
  function markFrame(label) {
    for (var i = 0; i < marks.length; i += 1) if (marks[i].label === label) return marks[i].frame;
    return null;
  }

  /* --- keyframes: el MISMO modelo que el Studio ------------------------------
   * Porcentajes + opacidad + rotación + curva. La curva la pone el keyframe del
   * que se SALE (como en cualquier herramienta de animación). Sin keyframes, el
   * miembro está donde se colocó: stageX/Y/W/H en el Cast, x/y/w/h en el Stage. */
  var CURVES = {
    linear: function (t) { return t; },
    "ease-in": function (t) { return t * t; },
    "ease-out": function (t) { return 1 - (1 - t) * (1 - t); },
    "ease-in-out": function (t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  };
  function num(value, fallback) {
    if (value === null || value === undefined || value === "") return fallback;
    var n = Number(value); return isFinite(n) ? n : fallback;
  }
  function clamp(value, lo, hi) { return Math.min(Math.max(value, lo), hi); }
  function first() { for (var i = 0; i < arguments.length; i += 1) if (arguments[i] !== undefined && arguments[i] !== null && arguments[i] !== "") return arguments[i]; return undefined; }
  function placed(obj, index) {
    return {
      frame: num(obj.startFrame, 1),
      x: num(first(obj.stageX, obj.x), 16 + (index % 3) * 24),
      y: num(first(obj.stageY, obj.y), 54 + Math.floor(index / 3) * 18),
      w: num(first(obj.stageW, obj.w), 12),
      h: num(first(obj.stageH, obj.h), 10),
      opacity: clamp(num(obj.opacity, 1), 0, 1),
      rotation: clamp(num(obj.rotation, 0), -1440, 1440),
      easing: CURVES[obj.easing] ? obj.easing : "linear",
      color: obj.color || "", text: obj.text,
      fontWeight: obj.fontWeight, fontStyle: obj.fontStyle, textDecoration: obj.textDecoration,
      textAlign: obj.textAlign, fontSize: obj.fontSize
    };
  }
  var keyCache = typeof WeakMap === "function" ? new WeakMap() : null;
  function keysOf(obj, index) {
    var cached = keyCache && keyCache.get(obj);
    if (cached && cached.src === obj.keyframes) return cached.keys;
    var base = placed(obj, index);
    var list = obj.keyframes && obj.keyframes.length ? obj.keyframes : [base];
    var keys = list.map(function (kf) {
      return {
        frame: Math.max(1, num(kf.frame, base.frame)),
        x: num(kf.x, base.x), y: num(kf.y, base.y), w: num(kf.w, base.w), h: num(kf.h, base.h),
        opacity: clamp(num(kf.opacity, base.opacity), 0, 1),
        rotation: clamp(num(kf.rotation, base.rotation), -1440, 1440),
        easing: CURVES[kf.easing] ? kf.easing : base.easing,
        color: kf.color || base.color, text: first(kf.text, base.text),
        fontWeight: kf.fontWeight || base.fontWeight, fontStyle: kf.fontStyle || base.fontStyle,
        textDecoration: kf.textDecoration || base.textDecoration, textAlign: kf.textAlign || base.textAlign,
        fontSize: kf.fontSize || base.fontSize
      };
    }).sort(function (a, b) { return a.frame - b.frame; });
    if (keyCache) keyCache.set(obj, { src: obj.keyframes, keys: keys });
    return keys;
  }
  function at(obj, f, index) {
    var ks = keysOf(obj, index || 0);
    var prev = ks[0], next = ks[ks.length - 1];
    for (var i = 0; i < ks.length; i += 1) {
      if (ks[i].frame <= f) prev = ks[i];
      if (ks[i].frame >= f) { next = ks[i]; break; }
    }
    if (prev.frame === next.frame) return prev;
    var t = CURVES[prev.easing](clamp((f - prev.frame) / (next.frame - prev.frame), 0, 1));
    var mix = function (a, b) { return a + (b - a) * t; };
    return { x: mix(prev.x, next.x), y: mix(prev.y, next.y), w: mix(prev.w, next.w), h: mix(prev.h, next.h),
             opacity: mix(prev.opacity, next.opacity), rotation: mix(prev.rotation, next.rotation),
             color: prev.color || next.color, text: first(prev.text, next.text),
             fontWeight: prev.fontWeight || next.fontWeight, fontStyle: prev.fontStyle || next.fontStyle,
             textDecoration: prev.textDecoration || next.textDecoration, textAlign: prev.textAlign || next.textAlign,
             fontSize: prev.fontSize || next.fontSize };
  }

  /* --- pintado --- */
  var mediaUnlocked = false;
  document.addEventListener("pointerdown", function () { mediaUnlocked = true; }, {once:true});
  document.addEventListener("keydown", function () { mediaUnlocked = true; }, {once:true});
  var nodes = {};
  var hidden = {};
  var texts  = {};
  function ensure(id, make) { if (!nodes[id]) { nodes[id] = make(); stage.appendChild(nodes[id]); } return nodes[id]; }
  // Media que no carga (sin red, enlace caído): se oculta en vez de dejar el icono
  // roto en pantalla, y se reintenta cuando vuelve la conexión.
  function guardMedia(n, src) {
    n.addEventListener("error", function () { n.setAttribute("data-failed", "1"); n.style.visibility = "hidden"; });
    n.addEventListener(n.tagName === "IMG" ? "load" : "loadeddata", function () { n.removeAttribute("data-failed"); n.style.visibility = ""; });
    n.__src = src;
  }
  window.addEventListener("online", function () {
    for (var id in nodes) {
      var n = nodes[id];
      if (n.getAttribute("data-failed") !== "1" || !n.__src) continue;
      n.removeAttribute("src"); n.src = n.__src; if (n.load) n.load();
    }
  });

  function paintOne(obj, id, kind, index) {
    var start = Number(obj.startFrame || 1);
    var end   = start + Number(obj.durationFrames || total);
    var live  = frame >= start && frame < end && !hidden[obj.spriteName];
    var node = ensure(id, function () {
      var n = document.createElement(kind === "cast" ? (obj.mediaType === "video" ? "video" : obj.mediaType === "audio" ? "audio" : "img") : "div");
      if (kind === "cast") {
        guardMedia(n, obj.src);
        n.src = obj.src;
        if (obj.mediaType === "video") { n.muted = true; n.loop = true; n.playsInline = true; n.setAttribute("playsinline", ""); n.preload = "auto"; }
        if (n.tagName === "IMG") { n.alt = obj.alt || ""; n.draggable = false; n.decoding = "async"; }
        if (/^(contain|fill|cover)$/.test(obj.fit || "")) n.style.objectFit = obj.fit;
      }
      if (obj.mediaType === "audio") { n.dataset.sound = obj.spriteName || obj.name || obj.id; n.controls = true; n.setAttribute("aria-label", obj.name || "Audio"); }
      n.className = "xp-item";
      // Un sprite táctil es un botón también para el teclado y el lector de pantalla.
      if (obj.interactive) { n.dataset.sprite = obj.spriteName; n.classList.add("xp-hot"); n.setAttribute("role", "button"); n.tabIndex = 0; }
      if (obj.ariaLabel) n.setAttribute("aria-label", obj.ariaLabel);
      return n;
    });
    // "" y no "block": cada tipo conserva su display (el botón es flex para centrar el texto).
    node.style.display = live ? "" : "none";
    if (!live) { if (node.pause) node.pause(); return; }
    var k = at(obj, frame, index);
    if (kind === "item" && obj.anchor != null) k = anchorTo(Number(obj.anchor), k);
    if (kind === "cast" && node.play && (obj.mediaType === "video" || mediaUnlocked)) { if (node.paused && !node.ended) node.play().catch(function () {}); }
    node.style.left = k.x + "%"; node.style.top = k.y + "%";
    node.style.width = k.w + "%"; node.style.height = k.h + "%";
    node.style.opacity = k.opacity === 1 ? "" : String(k.opacity);
    node.style.transform = k.rotation ? "rotate(" + k.rotation + "deg)" : "";
    if (kind === "item" && EXT && EXT.paint && (obj.type === "button" || obj.type === "kiosk")) { EXT.paint(node, obj, texts); return; }
    if (kind === "item") {
      var type = obj.type || "rect-fill";
      var filled = /-fill$/.test(type);
      var oval = /^oval/.test(type);
      node.style.background = filled ? (k.color || "#c6f24e") : "transparent";
      node.style.border = filled ? "0" : "2px solid " + (k.color || "#c6f24e");
      node.style.borderRadius = oval ? "50%" : "0";
      if (type === "text") {
        node.style.background = "transparent"; node.style.border = "0";
        node.textContent = texts[obj.spriteName] != null ? texts[obj.spriteName] : ((obj.texts && obj.texts[XP_LANG]) || k.text || obj.text || "");
        node.style.color = k.color || "#f8f7f2";
        node.style.font = (k.fontStyle || "normal") + " " + (k.fontWeight || "850") + " " + (k.fontSize || "3vw") + "/1.15 system-ui, sans-serif";
        node.style.textAlign = k.textAlign || "left";
        node.style.textDecoration = k.textDecoration || "none";
      }
    }
  }

  // anchor: el sprite vive en % de la imagen del miembro del Cast tal como se VE (con su
  // fit), así una zona táctil cae siempre sobre lo mismo de la foto, sea cual sea el
  // formato de la pantalla. Hasta que la imagen carga (o si falla) se usa su caja.
  function anchorTo(index, k) {
    var member = (plan.cast || [])[index];
    if (!member) return k;
    var box = at(member, frame, index), node = nodes["cast:" + index];
    var cx = box.x, cy = box.y, cw = box.w, ch = box.h;
    var nw = node && (node.naturalWidth || node.videoWidth), nh = node && (node.naturalHeight || node.videoHeight);
    var ratio = stage.clientHeight ? stage.clientWidth / stage.clientHeight :
      (plan.stage && plan.stage.w && plan.stage.h ? plan.stage.w / plan.stage.h : 16 / 9);
    if (nw && nh && member.fit !== "fill" && box.w > 0 && box.h > 0) {
      // Unidades: el alto del Stage vale 100 y el ancho 100·ratio. contain = la imagen
      // entera dentro de la caja; cover (por defecto) = la caja entera cubierta.
      var a = nw / nh, bw = box.w * ratio, bh = box.h, wide = a > bw / bh, byWidth = wide !== (member.fit !== "contain");
      var uw = byWidth ? bw : bh * a, uh = byWidth ? bw / a : bh;
      cw = uw / ratio; ch = uh; cx = box.x + (box.w - cw) / 2; cy = box.y + (box.h - ch) / 2;
    }
    var out = {};
    for (var p in k) out[p] = k[p];
    out.x = cx + k.x * cw / 100; out.y = cy + k.y * ch / 100;
    out.w = k.w * cw / 100; out.h = k.h * ch / 100;
    return out;
  }

  // Un sprite que falla al pintarse no se lleva por delante a los demás: se
  // anota y el resto de la pieza sigue (es cosmético, no reinicia nada).
  function paintSafe(obj, id, kind, index) {
    try { paintOne(obj, id, kind, index); } catch (error) { fail(error, "pintar " + id, true); }
  }
  function paint() {
    (plan.stageItems || []).forEach(function (item, i) { paintSafe(item, "item:" + item.id, "item", i); });
    (plan.cast || []).forEach(function (member, i) {
      if (member && member.src) paintSafe(member, "cast:" + i, "cast", i);
    });
  }

  /* --- XPL: los mismos hechos y acciones del catálogo Director --- */
  var bus = { click: "", hover: "", marker: "" };
  var lastInput = Date.now(), seen = 0, touched = false;
  var world = {
    npcs: function () { return []; },
    fact: function (id) {
      var h = new Date().getHours();
      switch (id) {
        case "click": return bus.click;
        case "hover": return bus.hover;
        case "markerReached": return bus.marker;
        case "frame": return frame;
        case "idleSeconds": return (Date.now() - lastInput) / 1000;
        case "hour": return h;
        case "night": return h >= 21 || h < 7;
        case "weekend": var d = new Date().getDay(); return d === 0 || d === 6;
        case "dayPart": return h < 12 ? "morning" : h < 15 ? "noon" : h < 21 ? "afternoon" : "night";
        default: return EXT && EXT.fact ? EXT.fact(id) : undefined;
      }
    },
    act: function (id, value) {
      var f;
      switch (id) {
        case "goToMarker":  f = markFrame(value); if (f) { goToFrame(f); playing = true; } break;
        case "playSegment": f = markFrame(value); if (f) { until = f; playing = true; } break;
        case "showCast":    delete hidden[value]; break;
        case "hideCast":    hidden[value] = true; break;
        case "setText":     texts[value] = arguments[3] && arguments[3].value2 || ""; break;
        case "playSound":   var a = document.querySelector('[data-sound="' + value + '"]'); if (a) { a.currentTime = 0; var play = a.play(); if (play && play.catch) play.catch(function (error) { if (error.name !== "AbortError") throw error; }); } break;
        case "openUrl":     if (value) window.open(value, "_blank", "noopener"); break;
        case "stop":        playing = false; until = null; break;
        default:            if (EXT && EXT.act) EXT.act(id, value, arguments[3]);
      }
    }
  };

  // Admingo: los scripts viajan en plan.scripts y corren con el mismo intérprete que el Studio.
  // Se crean con una función porque «volver al inicio» los arranca de cero (al empezar la película).
  function makeVM() {
    if (!window.Admingo || !plan.scripts) return null;
    var vm = window.Admingo.createVM(plan.scripts, {
      fact: world.fact,
      act: function (id, v, v2) { if (id === "resetIdle") { lastInput = Date.now(); return; } world.act(id, v, null, { id: id, value: v, value2: v2 }); },
      frame: function () { return frame; },
      markers: function () { return marks; },
      goFrame: function (f) { goToFrame(f); seen = frame; },
      stay: function () { goToFrame(VM.stayFrame()); playing = false; until = null; seen = frame; },
      say: function (t) { window.Admingo.speak(t, XP_LANG); },
      log: function (m) { (window.__admingoLog = window.__admingoLog || []).push(m); if (m.level === "error") console.warn("[admingo]", m.es); },
      lang: function () { return XP_LANG; },
      spriteText: function (n) { var it = (plan.stageItems || []).filter(function (i) { return i.spriteName === n; })[0]; return it ? ((it.texts && it.texts[XP_LANG]) || it.text || "") : ""; }
    });
    window.__admingoVM = vm;
    if (vm.errors.length) console.warn("[admingo] errores:", vm.errors);
    return vm;
  }
  function makeEngine() {
    var e = window.XPL && window.XPL.createEngine ? window.XPL.createEngine(world) : null;
    if (e) e.setRules(VM ? VM.mergeRules(rules) : rules);
    return e;
  }
  var VM = makeVM();
  var engine = makeEngine();

  stage.addEventListener("pointerdown", function (event) {
    lastInput = Date.now(); touched = true;
    var hot = event.target.closest("[data-sprite]");
    if (hot) bus.click = hot.dataset.sprite;
    if (EXT && EXT.tap) { var name = EXT.tap(event.target); if (name) bus.click = name; }
  }, true);
  // Enter o espacio sobre un sprite táctil enfocado = tocarlo.
  stage.addEventListener("keydown", function (event) {
    lastInput = Date.now(); touched = true;
    if (event.key !== "Enter" && event.key !== " " && event.key !== "Spacebar") return;
    var hot = event.target.closest && event.target.closest("[data-sprite]");
    if (!hot) return;
    event.preventDefault();
    bus.click = hot.dataset.sprite;
  }, true);
  stage.addEventListener("pointermove", function (event) {
    var hot = event.target.closest("[data-sprite]");
    bus.hover = hot ? hot.dataset.sprite : "";
  }, true);

  /* --- volver al inicio -------------------------------------------------------
   * Un quiosco no puede quedarse a medias porque alguien se fue: tras idleReset
   * segundos sin tocar (o ?reposo=), la pieza vuelve a su estado de arranque —
   * fotograma 1, textos y sprites como venían, carrito vacío, scripts de cero.
   * Solo si alguien la tocó: el bucle de atracción no se reinicia a sí mismo. */
  var idleReset = num(Q.get("reposo"), num(plan.idleReset, 0));
  idleReset = idleReset > 0 ? clamp(idleReset, 5, 3600) : 0;
  function softReset(reason) {
    touched = false; lastInput = Date.now();
    hidden = {}; texts = {};
    until = null; playing = true; seen = 0; frame = 1; last = 0;
    bus.click = ""; bus.hover = ""; bus.marker = "";
    if (payLayer) payLayer.hidden = true;
    if (EXT && EXT.act) { try { EXT.act("clearCart"); } catch (e) {} }
    for (var id in nodes) {
      var n = nodes[id];
      if (n.pause) { try { n.pause(); n.currentTime = 0; } catch (e) {} }
    }
    VM = makeVM();
    engine = makeEngine();
    health.resets += 1; health.lastReset = reason;
    post("reset", { reason: reason });
    paint();
  }

  /* --- errores: la pieza no se congela por uno ---------------------------------
   * Antes, una excepción dentro del bucle cortaba requestAnimationFrame y la
   * pantalla se quedaba parada para siempre. Ahora el bucle sigue siempre. Si
   * los errores de LÓGICA (reglas, scripts) se repiten — 20 en un minuto — la
   * pieza vuelve al inicio, como mucho una vez por minuto; y si ni así (3 vueltas
   * en 10 minutos) recarga la página: solo con red, para no dejar la pantalla en
   * blanco, y como mucho una vez cada 10 minutos. Los de pintado son cosméticos:
   * se cuentan, no reinician. */
  var errorTimes = [], recoveries = [];
  function recentOnly(list, ms) { var t = Date.now(); while (list.length && t - list[0] > ms) list.shift(); return list; }
  function fail(error, where, cosmetic) {
    health.errors += 1;
    health.lastError = (where || "") + ": " + (error && error.message || String(error));
    if (window.console && (health.errors <= 5 || health.errors % 500 === 0)) console.warn("[xperiencia]", health.lastError);
    if (cosmetic) return;
    var now = Date.now();
    errorTimes.push(now);
    if (recentOnly(errorTimes, 60000).length < 20) return;
    if (recoveries.length && now - recoveries[recoveries.length - 1] < 60000) return;
    errorTimes = [];
    recoveries.push(now);
    health.recovered += 1;
    if (recentOnly(recoveries, 600000).length >= 3 && navigator.onLine !== false) {
      var stamp = 0;
      try { stamp = Number(sessionStorage.getItem("xp-reload") || 0); } catch (e) { stamp = Date.now(); }
      if (Date.now() - stamp > 600000) {
        try { sessionStorage.setItem("xp-reload", String(Date.now())); } catch (e) {}
        post("reload", { reason: health.lastError });
        location.reload();
        return;
      }
    }
    softReset("errores");
  }

  /* --- bucle --- */
  function step(ts) {
    if (playing && ts - last >= 1000 / fps) {
      last = ts;
      if (frame >= total && payment && payment.trigger !== "marker") showPayment();
      frame = frame >= total ? 1 : frame + 1;
      if (until && frame >= until) { until = null; playing = false; }
    }
    bus.marker = "";
    // Como en Director: «llega a la marca» cuando la reproducción ENTRA en ella; un salto
    // (go to marker) no cuenta, si no el bucle de reposo devolvía cada salto al inicio.
    for (var i = 0; i < marks.length; i += 1) {
      if (frame - seen === 1 && marks[i].frame > seen && marks[i].frame <= frame) bus.marker = marks[i].label;
    }
    if (bus.click) bus.marker = ""; // un toque del cliente manda sobre el bucle de la marca en el mismo tick
    if (payment && payment.trigger === "marker" && bus.marker === payment.marker) showPayment();
    seen = frame;
    if (VM) VM.tick({ click: bus.click, marker: bus.marker });
    if (engine) engine.tick();
    paint();
    bus.click = "";
    if (idleReset && touched && (Date.now() - lastInput) / 1000 >= idleReset) softReset("reposo");
  }
  function loop(ts) {
    try { step(ts); } catch (error) { bus.click = ""; fail(error, "bucle"); }
    requestAnimationFrame(loop);
  }
  paint();
  requestAnimationFrame(loop);

  /* --- la pieza anuncia cuánto dura ---------------------------------------
   * Quien la emite (el canal de admira.tv) no puede leer nada de dentro de un
   * iframe de otro dominio, así que la pieza lo DICE. Se repite un par de veces
   * por si el que escucha llega tarde; es un mensaje idempotente. Después late
   * cada 30 s: si el latido se para, la pieza se ha quedado colgada. */
  var segundos = Number(plan.durationSeconds) || 60;
  function anunciaDuracion() { post("duration", { seconds: segundos }); }
  anunciaDuracion();
  setTimeout(anunciaDuracion, 400);
  setTimeout(anunciaDuracion, 1500);
  setInterval(function () {
    post("heartbeat", { player: health.version, frame: frame, playing: playing, errors: health.errors,
      resets: health.resets, uptime: Math.round((Date.now() - health.started) / 1000) });
  }, 30000);

  window.XPERIENCIA = { goToFrame: goToFrame, frame: function () { return frame; },
    world: world, plan: plan, rules: rules, seconds: segundos, idleReset: idleReset,
    reset: function () { softReset("manual"); },
    health: function () {
      var k = window.ADMIRA_KIOSK || {};
      return { player: health.version, errors: health.errors, recovered: health.recovered, resets: health.resets,
        lastError: health.lastError, lastReset: health.lastReset, frame: frame, playing: playing,
        kiosk: k.mode || "off", wakeLock: k.wakeLock || "off", fullscreen: !!k.fullscreen };
    } };
})();
`;

/* ---------------------------------------------------------------------------
 * EXT_JS — puente del reproductor con los sprites de Director: botón (texto
 * sobre color, en unidades del Stage) y quiosco (AINKiosk, miembro Carta).
 * Solo viaja si la pieza los usa.
 * ------------------------------------------------------------------------- */
export const EXT_JS = String.raw`
(function () {
  var XP_LANG = (new URLSearchParams(location.search).get("lang") || navigator.language || "es").slice(0, 2) === "en" ? "en" : "es";
  var K = null, plan = null, stage = null;
  function post(event, extra) {
    var msg = { source: "ainimation-xperiencia", piece: plan && plan.title, event: event, order: K && K.state.order };
    for (var k in (extra || {})) msg[k] = extra[k];
    (window.__xpEvents = window.__xpEvents || []).push(msg);
    try { if (window.parent !== window) window.parent.postMessage(msg, "*"); } catch (e) {}
  }
  var overlay = null;
  function openCheckout(url) {
    if (!overlay) { overlay = document.createElement("div"); overlay.className = "xp-checkout"; overlay.innerHTML = '<iframe title="Checkout simulado"></iframe><button type="button" aria-label="Cerrar">✕</button>';
      overlay.querySelector("button").onclick = function () { overlay.hidden = true; }; stage.appendChild(overlay); }
    overlay.querySelector("iframe").src = url + "&embed=1"; overlay.hidden = false;
  }
  setInterval(function () { if (!K) return; var o = K.state.order; if (o && o.number && !o.posted) { o.posted = true; if (overlay) overlay.hidden = true; if (o.status === "paid-simulated") post("payment", { status: "paid" }); post("order", { status: o.status }); } }, 200);
  window.XP_EXT = {
    init: function (p, s) {
      plan = p; stage = s; stage.style.containerType = "inline-size";
      var css = document.createElement("style"); css.textContent = (window.AINKiosk ? window.AINKiosk.CSS : "") +
        ".xp-btn{display:flex;align-items:center;padding:0 .4em;line-height:1.1;text-align:center;font-family:Inter,system-ui,sans-serif;white-space:pre-wrap;overflow:hidden}.aink,.aink *{color:#1e2a25}.aink-cta,.aink-opt.on{color:#fff!important}.aink-cta.alt{color:#1e2a25!important}.xp-checkout{position:absolute;inset:0;z-index:60;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center}.xp-checkout[hidden]{display:none}.xp-checkout iframe{width:86%;height:80%;border:0;border-radius:16px;background:#fff}.xp-checkout button{position:absolute;top:8%;right:5%;width:2.4em;height:2.4em;border-radius:50%;border:0;background:#fff}";
      document.head.appendChild(css);
      if (window.AINKiosk) K = window.AINKiosk.create({ menu: p.menu, base: (p.menu && p.menu.imageBase) || "", lang: XP_LANG, emit: post, openCheckout: openCheckout, deferAdd: function (n) { return !!(window.__admingoVM && window.__admingoVM.defersAdd(n)); } });
      var q = new URLSearchParams(location.search); if (K && q.get("lang")) K.setLang(q.get("lang"));
    },
    paint: function (node, obj, texts) {
      node.style.zIndex = "2";
      if (obj.type === "button") {
        node.className = "xp-item xp-btn" + (obj.interactive ? " xp-hot" : "");
        if (obj.interactive) node.dataset.sprite = obj.spriteName;
        node.style.background = obj.color || "transparent"; node.style.color = obj.textColor || "#fff";
        node.style.fontSize = Number(obj.fontSize || 4) + "cqw"; node.style.borderRadius = Number(obj.radius == null ? 2 : obj.radius) + "cqw";
        node.style.fontWeight = obj.bold === false ? "500" : "800"; node.style.justifyContent = obj.align === "left" ? "flex-start" : "center";
        var txt = texts[obj.spriteName] != null ? texts[obj.spriteName] : ((obj.texts && obj.texts[XP_LANG]) || obj.text || "");
        if (node.textContent !== txt) node.textContent = txt;
      } else if (K) { node.dataset.kiosk = obj.id; K.render(node, obj, true); }
    },
    tap: function (target) {
      var node = target.closest && target.closest("[data-kiosk]"); if (!node || !K) return "";
      var obj = (plan.stageItems || []).filter(function (i) { return i.id === node.dataset.kiosk; })[0];
      return obj ? K.tap(target, obj) : "";
    },
    fact: function (id) { return K ? K.fact(id) : undefined; },
    act: function (id, value, action) { if (!K) return; K.act(id, value, action); if (id === "clearCart" && overlay) overlay.hidden = true; }
  };
})();
`;

const escapeHtml = (text) => String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const LINE_SEP = String.fromCharCode(0x2028), PARA_SEP = String.fromCharCode(0x2029);
const escapeJson = (text) => String(text).replace(/</g, "\\u003c").split(LINE_SEP).join("\\u2028").split(PARA_SEP).join("\\u2029");

/* ---------------------------------------------------------------------------
 * El index.html autocontenido. `runtime` es el texto de xpl-runtime.js (+
 * admingo.js, kiosk-sprite.js y EXT_JS si la pieza los usa): quien publica lo
 * reúne, aquí solo se envuelve.
 * ------------------------------------------------------------------------- */
export function playerDocument({ title, runtime = "", planJson, rulesJson, csp = "" }) {
  const safeTitle = escapeHtml(title || "Xperiencia");
  // Dentro de comillas dobles basta con escapar & " < >: la política lleva comillas simples ('none').
  const policy = csp ? `\n    <meta http-equiv="Content-Security-Policy" content="${String(csp).replace(/[&"<>]/g, (c) => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" })[c])}" />` : "";
  const code = (text) => String(text).replace(/<\/script/gi, "<\\/script");
  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />${policy}
    <meta name="generator" content="AInimation Studio · Admira Director ${PLAYER_VERSION}" />
    <title>${safeTitle}</title>
    <meta name="theme-color" content="#05070c" />
    <!-- Xperiencia generada por AInimation Studio (Publicar → Xperiencia).
         Autocontenida: no pide nada a ainimation.studio. Se despliega dejando
         esta carpeta en xpaceos/xperiencias/<slug>/ o en cualquier Pages.
         Modo quiosco: ?kiosk=1 · volver al inicio tras N s sin tocar: ?reposo=N -->
    <style>
      *{box-sizing:border-box} html,body{height:100%}
      body{margin:0;background:#05070c;color:#f8f7f2;font:16px/1.4 system-ui,-apple-system,sans-serif;
        display:grid;place-items:center;overflow:hidden;cursor:default}
      #stage{position:relative;width:min(100vw,177.78vh);aspect-ratio:16/9;background:#0f1115;overflow:hidden}
      .xp-item{position:absolute;transform-origin:center}
      img.xp-item,video.xp-item{object-fit:cover}
      .xp-hot{cursor:pointer}
      .xp-hot:focus{outline:0}
      .xp-hot:focus-visible{outline:3px solid #fff;outline-offset:-3px;box-shadow:inset 0 0 0 6px rgba(5,7,12,.7)}
      [data-zonas] .xp-hot{outline:2px dashed #39ff14;outline-offset:-2px;box-shadow:inset 0 0 0 999px rgba(57,255,20,.16)}
      .xp-payment{position:absolute;inset:0;z-index:50;display:grid;place-content:center;justify-items:center;gap:1rem;text-align:center;background:rgba(5,7,12,.88);backdrop-filter:blur(12px)}
      .xp-payment strong{font-size:clamp(2rem,5vw,5rem)}.xp-payment span{font-size:clamp(1rem,2vw,2rem);opacity:.8}
      .xp-payment button{border:0;border-radius:999px;padding:.9em 1.5em;background:#c6f24e;color:#10231f;font:800 clamp(1rem,2vw,2rem)/1 system-ui;cursor:pointer}
      @media (prefers-reduced-motion:reduce){.xp-item{transition:none}}
    </style>
  </head>
  <body>
    <main id="stage" aria-label="${safeTitle}"></main>
    <script type="application/json" id="xp-plan">${escapeJson(planJson)}<\/script>
    <script type="application/json" id="xp-rules">${escapeJson(rulesJson)}<\/script>
    <script>${code(KIOSK_JS)}<\/script>
    <script>${code(runtime)}<\/script>
    <script>${code(PLAYER_JS)}<\/script>
  </body>
</html>
`;
}

/* ---------------------------------------------------------------------------
 * Para reproductores que no son este (el Creador de interactivos, la
 * cafetería): les pone el mismo blindaje sin tocar el resto del documento.
 * Entra DENTRO de su último <script> (no añade etiquetas: esos documentos
 * vigilan que solo haya un script, para que un texto no pueda cerrarlo y abrir
 * otro), envuelto en try/catch: un fallo del blindaje nunca tumba al
 * reproductor que va detrás. `config` viaja como window.XP_KIOSK_CONFIG.
 * ------------------------------------------------------------------------- */
export function withKiosk(html, config) {
  const pre = config ? `window.XP_KIOSK_CONFIG=${escapeJson(JSON.stringify(config))};` : "";
  const code = `try{${pre}${KIOSK_JS.replace(/<\/script/gi, "<\\/script")}}catch(e){}\n`;
  const at = html.lastIndexOf("<script>");
  if (at >= 0) return html.slice(0, at + 8) + code + html.slice(at + 8);
  const end = html.lastIndexOf("</html>");
  const tag = `<script>${code}</script>`;
  return end >= 0 ? html.slice(0, end) + tag + html.slice(end) : html + tag;
}
