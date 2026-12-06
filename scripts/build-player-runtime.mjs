#!/usr/bin/env node
/* ============================================================================
 * build-player-runtime.mjs — los motores del player, como texto importable
 * ----------------------------------------------------------------------------
 * Una pieza publicada lleva DENTRO el motor de reglas (xpl-runtime.js) y el
 * intérprete de scripts (admingo.js): no puede depender de ainimation.studio
 * para reproducirse. El Studio los descarga al publicar (fetch); el Creador de
 * interactivos no puede: arma su HTML de forma síncrona, en el navegador, en
 * Node y en el Worker de entregas. Por eso este script los copia, tal cual, a
 * assets/admira-runtime.mjs como cadenas.
 *
 *   node scripts/build-player-runtime.mjs          regenera el módulo
 *   node scripts/build-player-runtime.mjs --check  falla si está desfasado
 *
 * Se regenera solo en `npm run stamp` (lo corren el sello y la publicación en
 * Pages) y en cloud-library/build-preview.mjs (el Worker). Un test vigila que
 * la copia del repo no se quede atrás de los ficheros fuente.
 * ========================================================================== */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const SOURCES = [
  ["XPL_RUNTIME_JS", "assets/xpl-runtime.js"],
  ["ADMINGO_JS", "assets/admingo.js"],
];
export const RUNTIME_MODULE = "assets/admira-runtime.mjs";

export function renderRuntimeModule(read = (path) => readFileSync(new URL(path, root), "utf8")) {
  const lines = [
    "// GENERADO por scripts/build-player-runtime.mjs a partir de los ficheros de abajo.",
    "// No lo edites a mano: cambia la fuente y ejecuta `npm run build:runtime`.",
  ];
  for (const [name, path] of SOURCES) {
    lines.push("", `// ${path}`, `export const ${name} = ${JSON.stringify(read(path))};`);
  }
  return lines.join("\n") + "\n";
}

export function buildRuntime({ check = false } = {}) {
  const target = new URL(RUNTIME_MODULE, root);
  const fresh = renderRuntimeModule();
  let current = "";
  try { current = readFileSync(target, "utf8"); } catch {}
  if (current === fresh) return { changed: false };
  if (check) return { changed: true, stale: true };
  writeFileSync(target, fresh);
  return { changed: true };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes("--check");
  const result = buildRuntime({ check });
  if (result.stale) {
    console.error(`✗ ${RUNTIME_MODULE} está desfasado: ejecuta npm run build:runtime y commitéalo.`);
    process.exit(1);
  }
  console.log(result.changed ? `✓ ${RUNTIME_MODULE} regenerado` : `✓ ${RUNTIME_MODULE} al día`);
}
