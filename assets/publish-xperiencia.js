/* ============================================================================
 * publish-xperiencia.js — B1 · «Publicar → Xperiencia»
 * ----------------------------------------------------------------------------
 * Hoy las Xperiencias vivas del ecosistema (xpaceos/xperiencias/sheldon,
 * batcueva, soledad) son HTML de 460-490 líneas ESCRITOS A MANO, uno a uno. No
 * hay herramienta de autoría: hay un agente tecleando. Esto lo cambia: el Studio
 * exporta una carpeta con la misma forma, lista para commitear o subir a Pages.
 *
 *   xperiencia-<slug>.zip
 *     ├── index.html   ← autocontenido: runtime XPL + reproductor + la pieza
 *     ├── plan.json    ← la pieza (cast, items del Stage, keyframes, marcas)
 *     └── rules.json   ← las reglas XPL, legibles y editables aparte
 *
 * AUTOCONTENIDO de verdad: el index.html no pide nada a ainimation.studio, así
 * que un kiosko sin internet (más allá de su media remota) lo reproduce igual.
 * Lo que NO viaja se dice al exportar, nunca se recorta en silencio.
 *
 * El reproductor embebido NO es el Studio: es el proyector. Sabe pintar los
 * items del Stage y el cast con src remoto, mover el tiempo y ejecutar las
 * reglas. Lo que el Studio hace y esto no (importar, dibujar, editar) no pinta
 * nada en una sala.
 * ========================================================================== */
(function () {
  "use strict";

  /* ---------------------------------------------------------------------------
   * ZIP mínimo (método «store»): sin dependencias y sin build. Una Xperiencia
   * son tres ficheros de texto; comprimirlos no compensa arrastrar una librería.
   * ------------------------------------------------------------------------- */
  const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i += 1) {
      let c = i;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[i] = c >>> 0;
    }
    return table;
  })();
  const crc32 = (bytes) => {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };

  function zip(files) {
    const encoder = new TextEncoder();
    const chunks = [];
    const central = [];
    let offset = 0;
    const u16 = (n) => [n & 0xff, (n >>> 8) & 0xff];
    const u32 = (n) => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];

    files.forEach(({ name, text }) => {
      const nameBytes = encoder.encode(name);
      const data = encoder.encode(text);
      const sum = crc32(data);
      // Sin fecha real: el ZIP queda reproducible (mismo contenido, mismo byte).
      const header = [...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0),
        ...u32(sum), ...u32(data.length), ...u32(data.length), ...u16(nameBytes.length), ...u16(0)];
      chunks.push(new Uint8Array(header), nameBytes, data);
      central.push({ name: nameBytes, sum, size: data.length, offset });
      offset += header.length + nameBytes.length + data.length;
    });

    const dir = [];
    central.forEach((entry) => {
      dir.push(...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0),
        ...u32(entry.sum), ...u32(entry.size), ...u32(entry.size), ...u16(entry.name.length),
        ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(entry.offset));
      dir.push(...entry.name);
    });
    const dirBytes = new Uint8Array(dir);
    const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0),
      ...u16(central.length), ...u16(central.length), ...u32(dirBytes.length), ...u32(offset), ...u16(0)]);
    return new Blob([...chunks, dirBytes, end], { type: "application/zip" });
  }

  /* ---------------------------------------------------------------------------
   * DURACIÓN. Una Xperiencia no dura lo que dura su timeline: el timeline es un
   * bucle de atracción de segundos, y lo que hay que decidir es cuánto tiempo le
   * pertenece la PANTALLA — cuánto aguanta el canal antes de seguir con la
   * siguiente pieza. Eso no se puede deducir del plan, así que se pregunta al
   * exportar y viaja DENTRO de la pieza: quien la emita no tiene que adivinarlo
   * ni que alguien lo teclee otra vez al dar de alta el item.
   * Un minuto por defecto: lo que tarda un transeúnte en acercarse, mirar, tocar
   * y leer lo que ha elegido.
   * ------------------------------------------------------------------------- */
  const SEGUNDOS_POR_DEFECTO = 60;
  const SEGUNDOS_MIN = 5;
  const SEGUNDOS_MAX = 600;

  const limitaSegundos = (valor) => {
    const n = Math.round(Number(valor));
    if (!Number.isFinite(n) || n <= 0) return SEGUNDOS_POR_DEFECTO;
    return Math.min(Math.max(n, SEGUNDOS_MIN), SEGUNDOS_MAX);
  };

  /* ---------------------------------------------------------------------------
   * El reproductor. Vive en assets/admira-player.mjs: es EL player de todo lo
   * que se publica (Xperiencias, Stock, Creador de interactivos), con el mismo
   * blindaje de quiosco. Se carga al publicar, no al abrir el Studio.
   * ------------------------------------------------------------------------- */
  let playerModule = null;
  const loadPlayer = () => (playerModule ||= import("./admira-player.mjs?v=player-2"));

  /* ---------------------------------------------------------------------------
   * VOLVER AL INICIO. Segundos sin tocar tras los que la pieza vuelve a su
   * arranque (0 = nunca). Un quiosco que se queda a medias porque alguien se fue
   * es un quiosco roto para el siguiente.
   * ------------------------------------------------------------------------- */
  const REPOSO_MAX = 3600;
  const limitaReposo = (valor) => {
    const n = Math.round(Number(valor));
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.min(Math.max(n, 5), REPOSO_MAX);
  };

  /* ---------------------------------------------------------------------------
   * Recogida de la pieza + exportación.
   * ------------------------------------------------------------------------- */
  const slugify = (text) => String(text || "xperiencia").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "xperiencia";

  function collect(planOverride) {
    const plan = planOverride || window.currentPlan?.();
    if (!plan) return null;
    const totalFrames = Math.max(24,Number(plan.totalFrames)||0,...(plan.cast||[]).map(x=>Number(x.startFrame||1)+Number(x.durationFrames||0)-1),...(plan.stageItems||[]).map(x=>Number(x.startFrame||1)+Number(x.durationFrames||0)-1), (plan.admiraPackage?24:Number(window.ainTransport?.totalFrames)||240));
    const dropped = [];
    const cast = (plan.cast || []).filter((member) => {
      if (!member?.src) return false;
      if (/^(https?:)?\/\//i.test(member.src)) return true;
      // Un data: URI viaja perfectamente dentro del HTML exportado — es justo
      // lo que hace autocontenida a la pieza (media generada del Cast IA
      // incluida). Lo que sigue sin poder salir es un blob:, que solo existe
      // en la sesión de este navegador.
      if (/^data:/i.test(member.src)) return true;
      dropped.push(member.name || "cast");   // blob: no sale de este navegador
      return false;
    });
    const payment = window.AINPayment?.clean(plan.payment) || plan.payment || null;
    return {
      dropped,
      piece: {
        title: plan.title || "Xperiencia",
        fps: Number(plan.packageFps)||24,
        totalFrames,
        // Cuánto le pertenece la pantalla, no cuánto dura el timeline.
        durationSeconds: limitaSegundos(plan.durationSeconds),
        markers: plan.markers || window.loadTimelineMarkers?.(totalFrames) || [],
        cast,
        stageItems: plan.stageItems || [],
        stage: plan.stage || null,
        menu: plan.menu || null,
        scripts: plan.scripts || null,
        payment: payment?.enabled && payment.checkoutUrl ? payment : null,
        // Contrato del player (admira-player.mjs): volver al inicio y modo quiosco.
        // Sin la casilla, «kiosk» no viaja: el player decide solo (táctil → blindado).
        // Un false explícito lo apagaría también en un tótem táctil.
        idleReset: limitaReposo(plan.idleReset),
        ...(plan.kiosk === true ? { kiosk: true } : {}),
      },
      rules: (plan.rules || []).filter((rule) => rule.enabled !== false),
    };
  }

  /* ---------------------------------------------------------------------------
   * EL DIÁLOGO DE PUBLICACIÓN. Se pregunta al exportar, no al dar de alta el item
   * en el catálogo: el nombre y la duración son decisiones de la PIEZA, y quien la
   * monta es quien sabe cómo se llama y cuánto hay que mirarla. Antes el título
   * era el del plan («The Last Signal» si nadie lo cambiaba) y el slug se deducía
   * de él sin que nadie lo viera; la animación llegaba al Stock con el nombre de
   * la plantilla.
   * Tres prompts encadenados serían tres ventanas del sistema para una sola
   * decisión, así que esto es un diálogo propio, con la carpeta de destino a la
   * vista mientras se escribe el nombre.
   * ------------------------------------------------------------------------- */
  const CLAVE_TOKEN = "ainimation-stock-token";
  const STOCK_APIS = [
    "https://api.pixeria.com/stock/interactive",
    "https://api.admira.store/stock/interactive",
  ];
  const BASE_PUBLICA = "https://www.ainimation.studio/xperiencias/";

  const leeToken = () => { try { return localStorage.getItem(CLAVE_TOKEN) || ""; } catch { return ""; } };
  const guardaToken = (v) => { try { localStorage.setItem(CLAVE_TOKEN, v); } catch {} };

  function dialogoPublicacion(plan) {
    return new Promise((resolve) => {
      const fondo = document.createElement("div");
      fondo.className = "xp-pub-fondo";
      fondo.innerHTML = `
        <form class="xp-pub" role="dialog" aria-modal="true" aria-labelledby="xp-pub-t">
          <h2 id="xp-pub-t">Publicar Xperiencia</h2>
          <label>Nombre de la animación
            <input name="nombre" type="text" maxlength="80" required autocomplete="off">
          </label>
          <p class="xp-pub-ruta">Carpeta: <code data-ruta>…</code></p>
          <label>Segundos en pantalla
            <input name="segundos" type="number" min="${SEGUNDOS_MIN}" max="${SEGUNDOS_MAX}" step="1" required>
          </label>
          <p class="xp-pub-nota">El canal la retira al acabar. Un minuto es lo que tarda
            alguien en acercarse, mirar, tocar y leer lo que ha elegido.</p>
          <label>Volver al inicio tras … s sin tocar (0 = nunca)
            <input name="reposo" type="number" min="0" max="${REPOSO_MAX}" step="1" required>
          </label>
          <label class="xp-pub-check">
            <input name="quiosco" type="checkbox">
            Modo quiosco: pantalla completa al primer toque, sin zoom ni menú, pantalla siempre encendida
          </label>
          <label class="xp-pub-check">
            <input name="stock" type="checkbox">
            Guardarla en pixeria.com/stock · categoría <b>animaciones</b>
          </label>
          <p class="xp-pub-nota" data-aviso></p>
          <div class="xp-pub-pie">
            <button type="button" data-cancelar>Cancelar</button>
            <button type="submit" class="xp-pub-ok">Publicar</button>
          </div>
        </form>`;

      const form = fondo.querySelector("form");
      const nombre = form.nombre, segundos = form.segundos, stock = form.stock;
      const reposo = form.reposo, quiosco = form.quiosco;
      const ruta = form.querySelector("[data-ruta]");
      const aviso = form.querySelector("[data-aviso]");

      nombre.value = plan.title && plan.title !== "The Last Signal" ? plan.title : "";
      segundos.value = String(limitaSegundos(plan.durationSeconds));
      reposo.value = String(limitaReposo(plan.idleReset));
      quiosco.checked = plan.kiosk === true;

      const pintaRuta = () => {
        const slug = slugify(nombre.value || "xperiencia");
        ruta.textContent = `xperiencias/${slug}/`;
        // El alta apunta a la URL pública: la pieza tiene que estar AHÍ para que
        // el canal la encuentre. Decirlo aquí evita dar de alta un enlace muerto.
        aviso.textContent = stock.checked
          ? `Pixeria guardará el HTML autocontenido y devolverá una URL lista para Admira.tv.`
          : "";
      };
      nombre.addEventListener("input", pintaRuta);
      stock.addEventListener("change", () => {
        if (stock.checked && !leeToken()) {
          const dicho = window.prompt(
            "Credencial para dar de alta en el Stock.\n" +
            "Se guarda solo en este navegador; nunca viaja al repositorio.");
          if (dicho) guardaToken(dicho.trim());
          else stock.checked = false;
        }
        pintaRuta();
      });
      pintaRuta();

      const cerrar = (valor) => { fondo.remove(); document.removeEventListener("keydown", esc); resolve(valor); };
      const esc = (e) => { if (e.key === "Escape") cerrar(null); };
      document.addEventListener("keydown", esc);
      form.querySelector("[data-cancelar]").addEventListener("click", () => cerrar(null));
      fondo.addEventListener("mousedown", (e) => { if (e.target === fondo) cerrar(null); });
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const texto = nombre.value.trim();
        if (!texto) { nombre.focus(); return; }
        cerrar({ nombre: texto, segundos: limitaSegundos(segundos.value), alStock: stock.checked,
          reposo: limitaReposo(reposo.value), quiosco: quiosco.checked });
      });

      document.body.appendChild(fondo);
      nombre.focus();
    });
  }

  // Alta en el catálogo. Vive aquí y no en el canal porque el Stock es el sitio
  // donde se BUSCAN las piezas; el canal solo las emite.
  async function altaEnStock({ nombre, slug, segundos, html, snapshot=window.currentPlan?.() }) {
    const token = leeToken();
    if (!token) return { ok: false, error: "sin credencial" };
    if(!snapshot)return{ok:false,error:'No se encuentra el proyecto para revisar.'};
    const preflight=await import('./admira-preflight.mjs?v=preflight-1');
    const inspection=preflight.inspectDirector(snapshot,{markers:window.loadTimelineMarkers?.(window.ainTransport?.totalFrames)||snapshot.markers||[],compileScripts:window.Admingo?.compileScripts});
    const review=await preflight.openPublicationReview({snapshot,getCurrent:()=>window.currentPlan?.(),inspection,kind:'interactive',makePreview:async()=>({html})});
    if(!review)return{ok:false,cancelled:true};
    review.setStatus('Publicando el interactivo en Admira…');
    const body = JSON.stringify({
      secret: token,
      url: `${BASE_PUBLICA}${slug}/`,
      slug,
      html,
      title: nombre,
      motor: "AInimation Studio",
      comment: `Xperiencia interactiva · ${segundos} s en pantalla.`,
      tags: ["dooh", "xperiencia", ...(html && /\"payment\"\s*:\s*\{/.test(html) ? ["payment"] : [])],
    });
    let lastError = "Pixeria no disponible";
    for (const endpoint of STOCK_APIS) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        const r = await fetch(endpoint, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body,
          signal: controller.signal,
        });
        clearTimeout(timer);
        const d = await r.json().catch(() => ({}));
        if (r.ok && d.ok) { review.close();return { ok: true, id: d.id, url: d.url, actualizado: d.actualizado }; }
        lastError = d.error || String(r.status);
        if (r.status < 500 && r.status !== 404) break;
      } catch (e) { lastError = String(e); }
    }
    review.fail(lastError);
    return { ok: false, error: lastError };
  }

  // Construye la pieza (sin diálogo ni descarga): la usan Publicar y la Vista responsive.
  async function build(planOverride) {
    const gathered = collect(planOverride);
    if (!gathered) return null;
    const { piece, rules, dropped } = gathered;
    const player = await loadPlayer();
    async function requiredRuntime(url) {
      const response=await fetch(url,{signal:AbortSignal.timeout(15000)});
      if(!response.ok||/text\/html/.test(response.headers.get('content-type')||''))throw Error('No se puede cargar el reproductor: '+url);
      const text=await response.text();if(!text.trim())throw Error('Reproductor vacío: '+url);return text;
    }
    let runtime = await requiredRuntime('assets/xpl-runtime.js');
    // Sprites de Director (botón / quiosco) y miembro Carta: viajan DENTRO de la pieza.
    const usesDirector = (piece.stageItems||[]).some((i) => i.type === "button" || i.type === "kiosk");
    // Admingo viaja dentro de la pieza (intérprete + scripts.admingo legible en el zip)
    const scripts = piece.scripts && (piece.scripts.movie || Object.keys(piece.scripts.frames || {}).length || Object.keys(piece.scripts.sprites || {}).length) ? piece.scripts : null;
    if (scripts) runtime += "\n" + await requiredRuntime("assets/admingo.js");
    if (usesDirector) {
      const [qr, kiosk] = await Promise.all(["assets/qrcode.min.js", "assets/kiosk-sprite.js"].map(requiredRuntime));
      runtime += "\n" + qr + "\n" + kiosk + "\n" + player.EXT_JS;
    }
    const planJson = JSON.stringify(piece, null, 2);
    const rulesJson = JSON.stringify(rules, null, 2);
    const exportedHtml = player.playerDocument({ title: piece.title, runtime, planJson, rulesJson });
    return { piece, rules, dropped, scripts, planJson, rulesJson, exportedHtml };
  }

  // Vista responsive (7-oct-2026): la pieza tal cual saldría, en varios players a la vez.
  async function previewHtml(query = "") {
    const b = await build(); if (!b) return null;
    return b.exportedHtml.replace("<head>", "<head><script>window.__XP_Q=" + JSON.stringify(query) + "<\/script>");
  }

  async function publish(button) {
    const plan = window.currentPlan?.();
    if (!plan) return null;
    const dicho = await dialogoPublicacion(plan);
    if (!dicho) return null;                          // cancelar el diálogo cancela la publicación
    // El nombre manda: es el título de la pieza, el de la carpeta y el que se verá
    // en el Stock. Se guarda en el plan para que la próxima exportación lo proponga.
    plan.title = dicho.nombre;
    plan.durationSeconds = dicho.segundos;
    plan.idleReset = dicho.reposo;
    plan.kiosk = dicho.quiosco;
    window.saveFilmPlan?.(plan);

    const built = await build(plan);
    if (!built) return null;
    const { piece, rules, dropped, scripts, planJson, rulesJson, exportedHtml } = built;
    const slug = slugify(piece.title);

    const blob = zip([
      { name: "index.html", text: exportedHtml },
      { name: "plan.json", text: planJson },
      { name: "rules.json", text: rulesJson },
      ...(piece.menu ? [{ name: "menu.json", text: JSON.stringify(piece.menu, null, 2) }] : []),
      ...(scripts && window.Admingo ? [{ name: "scripts.admingo", text: window.Admingo.toFile(scripts) }] : []),
    ]);

    const url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement("a"), { href: url, download: `xperiencia-${slug}.zip` });
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);

    // El alta en el catálogo va DESPUÉS de exportar: si el zip no sale, no se
    // registra nada. Un fallo aquí no invalida la exportación — se dice y ya.
    let stock = null;
    if (dicho.alStock) {
      stock = await altaEnStock({ nombre: piece.title, slug, segundos: piece.durationSeconds, html: exportedHtml, snapshot:plan });
      if (!stock.ok) console.warn("[xperiencia] no se pudo dar de alta en el Stock:", stock.error);
    }

    // Lo que no ha viajado se dice.
    if (dropped.length) console.warn("[xperiencia] media local que no viaja (impórtala desde el Stock):", dropped);
    if (!rules.length) console.warn("[xperiencia] la pieza no lleva reglas activas: será lineal, no interactiva.");
    if (button) {
      const original = button.textContent;
      button.textContent = dropped.length ? `✓ ${slug} (sin ${dropped.length} media)`
        : stock && stock.ok ? `✓ ${slug} · en el Stock`
        : stock ? `✓ ${slug} · Stock ✖`
        : `✓ ${slug} · ${piece.durationSeconds}s`;
      window.setTimeout(() => { button.textContent = original; }, 3200);
    }
    return { slug, dropped, rules: rules.length, bytes: blob.size, seconds: piece.durationSeconds, stock };
  }

  window.ainXperiencia = { publish, build, previewHtml, collect, zip, loadPlayer, dialogoPublicacion, altaEnStock, limitaSegundos, limitaReposo, slugify };

  function bind() {
    document.querySelector("[data-publish-xperiencia]")
      ?.addEventListener("click", (event) => publish(event.currentTarget));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();
})();
