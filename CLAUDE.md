# CLAUDE.md — AInimation Studio

> **AInimation Studio** — the Director-style face of an AI video production engine.
> Live: https://www.ainimation.studio (GitHub Pages, repo `csilvasantin/ainimation`).

## Qué es
Sitio estático (GitHub Pages) que presenta **AInimation Studio**: un entorno de
autoría *"Admira Director, powered by AI"* — la metáfora clásica de Macromedia
Director (cast / stage / score / script) reconstruida para producción generativa
(imagen, vídeo, música, voz).

- `index.html` — landing (idea, formats, process, **engine**, contact).
- `studio.html` — la superficie de autoría (clon de Director en AI: menús,
  timeline/Score, Stage, Cast, modos Studio / Publicity / Digital Twin,
  export Markdown/JSON). Stage/Cast/Score, XPL y Admingo funcionan de verdad; la IA
  generativa del tablero y el render de vídeo siguen sin motor detrás.
- `assets/admira-player.mjs` — **player único**: el reproductor de todo lo que se
  publica (Xperiencias, Stock) y el blindaje de quiosco compartido con el Creador
  de interactivos. Contrato y robustez: `docs/admira-player.md`.
- `assets/` — `styles.css`, `app.js`, imágenes hero.

## El motor: OpenMontage
El "AI Director" se apoya en **OpenMontage** (https://github.com/calesthio/OpenMontage),
sistema agéntico open-source de producción de vídeo que se conduce desde un
asistente de código (Claude Code / Morfeo). 12 pipelines, camino sin API keys
(Piper + Archive.org/NASA/Wikimedia + Remotion / HyperFrames), vídeo real barato.

**Licencia — IMPORTANTE:** OpenMontage es **AGPLv3**. NO fusionar su código en
este repo (público) para no arrastrar copyleft a toda la web. OpenMontage se
mantiene como **motor separado** (instalado aparte, p.ej. `~/Claude/OpenMontage`);
a este repo solo llegan los **vídeos producidos** y la integración/branding propios.

## Modelo de capas Admira
AInimation.studio es la **capa marca (vida propia, filo)** emparejada con su
espejo de producción **admira.tv** (–1 día). Capa "Emitir/Animar". Ver la memoria
`admira-trilogy`.

## Deploy
Cada push a `main` publica en el proyecto «ainimation» de **Cloudflare Pages**
(`.github/workflows/publicar-pages.yml`), que es quien sirve `www.ainimation.studio`.
El CNAME de GitHub Pages sigue en el repo, pero la web no sale de ahí.
- **El `?v=` NO se toca a mano: lo pone el push.** `.github/workflows/stamp.yml`
  sella en cada push a `main` o a cualquier rama (y devuelve el commit del sello), y en
  los pull requests solo comprueba que la rama llegue sellada. El token es el sha del
  último commit que tocó `assets/`: cambia exactamente cuando cambian los assets
  y es el MISMO en todas las páginas.
- En local, si quieres adelantarlo: `npm run stamp` (o `npm run verify:stamp`
  para solo comprobar). Es un atajo, no una obligación — si se te olvida, el
  push lo arregla.
- Preview local: `python3 -m http.server 9134` → http://127.0.0.1:9134/
- HTTPS: el cert de Pages se aprovisiona solo tras fijar el custom domain; si
  `https_enforced` sigue en false, re-setear el cname vía API fuerza reintento.


## Registro (7-oct-2026)
La cola (`mcp/server/src/cola.js`) empuja cada pedido al registro de digitalavatar.ai/metricas. Campos opcionales del alta y reglas de `/demo pedido` (origen demo, demo_run, conv, t): `docs/registro-v1.md`.

## Audiencia / quiosco segmentado (8-oct-2026)
`xperiencias/kiosko-pedido/segmento.js` (`?seg=1`, `?simaud=` para QA) + face-api vendorizado en `assets/face-api/`
(solo detector + edad/género, sin reconocimiento). Worker: `mcp/server/src/audiencia.js` + D1 `kiosko-audiencia`
(binding AUDIENCIA_DB, migración `mcp/server/migrations/0001_audiencia.sql`). admira.tv guarda una copia del módulo en
`functions/audiencia/_audiencia.js`: si cambias uno, cambia el otro. Nunca imágenes ni embeddings; 90 días; QA solo en
`starbucks-qa`. Contrato: `docs/audiencia-v1.md`.
