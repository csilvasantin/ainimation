#!/usr/bin/env node
/* ============================================================================
 * sellar-version-json.mjs — version.json dice siempre qué commit está en vivo
 * ----------------------------------------------------------------------------
 * Desde el 1-dic-2026 ainimation.studio se publica sola en cada push a main
 * (publicar-pages.yml), pero version.json seguía siendo un sello a mano: nadie
 * lo volvió a escribir y la web se quedó en v.01.12.2026.r3.13:35 (git 16338f4)
 * aunque producción iba por 2c3a9061. La guardia de publicación no podía
 * comprobar que un PR fusionado estaba en la versión en vivo (#8376).
 *
 * Aquí el sello se GENERA en cada publicación, a partir del commit que se sube:
 *   · version   v.DD.MM.AAAA.rN.HH:MM (hora de Madrid); rN sube dentro del día
 *   · git       el commit publicado (GITHUB_SHA en Actions)
 *   · previousVersion / previousGit  lo que había antes
 *
 * El número rN se calcula mirando el sello anterior: el version.json del repo y,
 * si responde, el que está en vivo (--previo-url). Así no hace falta devolver
 * commits al repo y no hay bucles.
 *
 *   node scripts/sellar-version-json.mjs [--sha <sha>] [--previo-url <url>]
 *       [--return-tag <tag>] [--note <texto>] [--deployer <nombre>] [--out <fichero>]
 * ========================================================================== */
import { stampPageRevision } from './page-revision.mjs';
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (name, fallback = "") => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback;
};

const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8" }).trim();

export function partesMadrid(fecha = new Date()) {
  const f = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  const p = Object.fromEntries(f.formatToParts(fecha).map((x) => [x.type, x.value]));
  const off = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Madrid", timeZoneName: "longOffset" })
    .formatToParts(fecha).find((x) => x.type === "timeZoneName").value.replace("GMT", "") || "+00:00";
  return { dd: p.day, mm: p.month, yyyy: p.year, hh: p.hour, mi: p.minute, off };
}

export function leerVersion(v) {
  const m = /^v\.(\d{2})\.(\d{2})\.(\d{4})\.r(\d+)\.(\d{2}):(\d{2})$/.exec(String(v || ""));
  return m ? { dia: `${m[1]}.${m[2]}.${m[3]}`, r: Number(m[4]) } : null;
}

export function siguienteVersion(previos, fecha = new Date()) {
  const t = partesMadrid(fecha);
  const dia = `${t.dd}.${t.mm}.${t.yyyy}`;
  let r = 0;
  for (const p of previos) {
    const l = leerVersion(p && p.version);
    if (l && l.dia === dia) r = Math.max(r, l.r);
  }
  return `v.${dia}.r${r + 1}.${t.hh}:${t.mi}`;
}

function leerJson(ruta) {
  try { return JSON.parse(readFileSync(ruta, "utf8")); } catch { return null; }
}

async function leerEnVivo(url) {
  if (!url) return null;
  try {
    const sep = url.includes("?") ? "&" : "?";
    const res = await fetch(`${url}${sep}sello=${Date.now()}`, { headers: { "cache-control": "no-cache" }, signal: AbortSignal.timeout(10000) });
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
}

// Webmaster lee primero el sello de la portada. Generarlo con el mismo valor
// que version.json evita atribuir el punto de retorno a una versión anterior.
export function sellarPortada(html, version) {
  return stampPageRevision(html
    .replace(/(<meta name="admiranext-version" content=")[^"]*"/, '$1' + version + '"')
    .replace(/(<span data-admira-sello>)[^<]*/, '$1' + version));
}

async function main() {
  const salida = resolve(root, opt("--out", "version.json"));
  const repo = leerJson(join(root, "version.json"));
  const vivo = await leerEnVivo(opt("--previo-url", process.env.SELLO_PREVIO_URL || ""));
  // El sello anterior es el más reciente de los dos (repo o vivo).
  const candidatos = [repo, vivo].filter(Boolean);
  const previo = vivo && leerVersion(vivo.version) ? vivo : (repo || vivo || {});

  let sha = opt("--sha", process.env.GITHUB_SHA || "");
  if (!sha) sha = git("rev-parse", "HEAD");
  let full = sha;
  try { full = git("rev-parse", sha + "^{commit}"); } catch { /* sha fuera del clon: se usa tal cual */ }
  const corto = full.slice(0, 7);

  const ahora = new Date();
  const t = partesMadrid(ahora);
  const version = siguienteVersion(candidatos, ahora);

  let asunto = "";
  try { asunto = git("log", "-1", "--format=%s", full); } catch { /* sin historial */ }

  const deployer = opt("--deployer", "publicar-pages");
  const machine = "GitHub Actions";
  const sello = {
    version,
    deployer,
    machine,
    signature: `${deployer} · ${machine}`,
    git: full,
    gitShort: corto,
    gitFull: full,
    dirty: false,
    returnTag: opt("--return-tag", (repo && repo.returnTag) || ""),
    previousVersion: previo.version || "",
    previousGit: previo.gitFull || previo.git || "",
    note: opt("--note", asunto),
    sourceGit: full,
    preparedAt: `${t.yyyy}-${t.mm}-${t.dd}T${t.hh}:${t.mi}:00${t.off}`,
    deployedAt: ahora.toISOString(),
    generadoPor: "scripts/sellar-version-json.mjs",
  };
  if (!args.includes("--out")) {
    const home = join(root, "index.html");
    writeFileSync(home, sellarPortada(readFileSync(home, "utf8"), version));
  }
  writeFileSync(salida, JSON.stringify(sello, null, 2) + "\n");
  console.log(`✓ ${salida}: ${version} · git ${corto}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
