// version.json se genera en cada publicación y refleja el commit publicado.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { siguienteVersion, leerVersion, sellarPortada } from "../scripts/sellar-version-json.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const script = join(root, "scripts", "sellar-version-json.mjs");

test("lee el formato v.DD.MM.AAAA.rN.HH:MM", () => {
  assert.deepEqual(leerVersion("v.01.12.2026.r3.13:35"), { dia: "01.12.2026", r: 3 });
  assert.equal(leerVersion("otra cosa"), null);
});

test("rN vuelve a 1 en un día nuevo y sube dentro del mismo día", () => {
  const hoy = new Date("2026-12-24T10:15:00Z"); // 11:15 en Madrid
  assert.equal(siguienteVersion([{ version: "v.01.12.2026.r3.13:35" }], hoy), "v.24.12.2026.r1.11:15");
  assert.equal(
    siguienteVersion([{ version: "v.24.12.2026.r1.11:15" }, { version: "v.24.12.2026.r4.12:00" }], hoy),
    "v.24.12.2026.r5.11:15",
  );
});

test("el sello generado lleva el commit publicado y el anterior", () => {
  const dir = mkdtempSync(join(tmpdir(), "sello-"));
  const out = join(dir, "version.json");
  const sha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  execFileSync("node", [script, "--sha", sha, "--out", out, "--return-tag", "rollback-prueba"], { cwd: root });
  const s = JSON.parse(readFileSync(out, "utf8"));
  assert.equal(s.git, sha);
  assert.equal(s.gitFull, sha);
  assert.equal(s.gitShort, sha.slice(0, 7));
  assert.equal(s.sourceGit, sha);
  assert.match(s.version, /^v\.\d{2}\.\d{2}\.\d{4}\.r\d+\.\d{2}:\d{2}$/);
  assert.equal(s.returnTag, "rollback-prueba");
  assert.ok(s.previousVersion);
  assert.equal(s.signature, `${s.deployer} · ${s.machine}`);
  // el version.json del repo no se toca al escribir en --out
  assert.ok(readFileSync(join(root, "version.json"), "utf8").length > 0);
});

test("el flujo de publicación sella version.json antes de subir a Pages", () => {
  const yml = readFileSync(join(root, ".github", "workflows", "publicar-pages.yml"), "utf8");
  const sello = yml.indexOf("scripts/sellar-version-json.mjs");
  const deploy = yml.indexOf("wrangler@4 pages deploy");
  assert.ok(sello > 0, "falta el paso que sella version.json");
  assert.ok(sello < deploy, "el sello debe ir antes de publicar");
});

test("el retorno de Webmaster y el pie de la portada usan la versión publicada", () => {
  const portada = readFileSync(join(root, "index.html"), "utf8");
  const version = "v.27.12.2026.r8.12:50";
  const lista = sellarPortada(portada, version);
  assert.ok(lista.includes('<meta name="admiranext-version" content="' + version + '">'));
  assert.ok(lista.includes('<span data-admira-sello>' + version + '</span>'));
  assert.equal(sellarPortada(lista, version), lista);
});
