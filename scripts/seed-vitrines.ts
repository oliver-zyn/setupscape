/**
 * Grava em DATA_DIR/setups.json os setups que os testes de ponta a ponta
 * abrem pelo link, copiados de e2e/vitrines.json:
 *
 * - `setups`: as vitrines (/s/Vitrine001, /s/Vitrine002 e a /s/Vitrine003, sem
 *   peças), cenas válidas da versão atual que o repositório precisa abrir;
 * - `antigas`: setups gravados por versões antigas do site (a Antiga0001 é a
 *   Vitrine001 da primeira versão, com ids de produto), que o site trata como link
 *   que não existe mais, sem quebrar.
 *
 * Acrescenta os que faltam e troca a cópia gravada de um que mudou no JSON
 * (só se for o mesmo setup, pelo id); rodar de novo não muda nada. Os
 * registros vão como estão no JSON, pelo mesmo arquivo e pela mesma fila do
 * repositório em arquivo, e no fim o próprio repositório precisa abrir cada
 * vitrine e não abrir nenhuma antiga.
 *
 * Todos têm um dono fixo e neutro (`setupscape-vitrines`), sem conta de
 * verdade, para não expirarem.
 *
 * DATA_DIR: a do ambiente ou, se ela não estiver definida, a do .env.local.
 * Roda com scripts/tsconfig.server.json, que resolve o import "server-only".
 *
 * Uso: npm run seed:vitrines
 */
import { isDeepStrictEqual } from "node:util";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { resolveDataDir } from "../src/lib/server/data-dir";
import { enqueueForFile, readTextIfExists, writeFileAtomic } from "../src/lib/server/file-store";
import { SETUPS_FILE, createFileSetupRepository } from "../src/lib/setups/file-repository";
import { parseStoredSetup } from "../src/lib/setups/setup";
import { isValidSlug } from "../src/lib/setups/slug";
import { PROJECT_ROOT } from "./paths";

const VITRINES_FILE = path.join(PROJECT_ROOT, "e2e", "vitrines.json");
const UTF8_BOM = "﻿";

interface RawSetup {
  id?: unknown;
  slug?: unknown;
}

interface Fixtures {
  vitrines: RawSetup[];
  antigas: RawSetup[];
}

/** Como no Next, o que já está no ambiente vale mais que o .env.local. */
function loadLocalEnv(): void {
  const file = path.join(PROJECT_ROOT, ".env.local");
  if (existsSync(file)) process.loadEnvFile(file);
}

async function readFixtures(): Promise<Fixtures> {
  const json = JSON.parse(await readFile(VITRINES_FILE, "utf8")) as { setups: RawSetup[]; antigas?: RawSetup[] };
  const vitrines = json.setups;
  const antigas = json.antigas ?? [];
  for (const raw of vitrines) {
    const result = parseStoredSetup(raw);
    if (!result.ok) throw new Error(`vitrine inválida em ${VITRINES_FILE}: ${result.error}`);
  }
  for (const raw of antigas) {
    if (!isValidSlug(raw.slug)) throw new Error(`setup antigo sem slug válido em ${VITRINES_FILE}`);
    if (parseStoredSetup(raw).ok) {
      throw new Error(`o setup antigo ${raw.slug} de ${VITRINES_FILE} é uma cena válida da versão atual`);
    }
  }
  return { vitrines, antigas };
}

/**
 * Acrescenta ao arquivo os setups cujo slug ainda não existe, troca os que
 * mudaram no JSON e devolve os slugs gravados.
 */
async function upsert(file: string, setups: RawSetup[]): Promise<string[]> {
  return enqueueForFile(file, async () => {
    const text = await readTextIfExists(file);
    const json: { setups?: unknown } =
      text === null ? { setups: [] } : JSON.parse(text.startsWith(UTF8_BOM) ? text.slice(1) : text);
    if (!Array.isArray(json.setups)) throw new Error(`${file} não tem a lista "setups"`);
    const stored = [...(json.setups as RawSetup[])];
    const written: string[] = [];
    for (const setup of setups) {
      const index = stored.findIndex((other) => other?.slug === setup.slug);
      const current = stored[index];
      if (current !== undefined) {
        if (isDeepStrictEqual(current, setup)) continue;
        if (current.id !== setup.id) {
          throw new Error(`${file} já tem outro setup com o slug ${String(setup.slug)}`);
        }
        stored[index] = setup;
      } else {
        if (stored.some((other) => other?.id === setup.id)) {
          throw new Error(`${file} já tem outro setup com o id ${String(setup.id)}`);
        }
        stored.push(setup);
      }
      written.push(String(setup.slug));
    }
    if (written.length > 0) {
      await writeFileAtomic(file, `${JSON.stringify({ ...json, setups: stored }, null, 2)}\n`);
    }
    return written;
  });
}

async function main(): Promise<void> {
  process.chdir(PROJECT_ROOT);
  loadLocalEnv();
  const dir = resolveDataDir(process.env.DATA_DIR, PROJECT_ROOT);
  const { vitrines, antigas } = await readFixtures();
  const all = [...vitrines, ...antigas];
  const written = await upsert(path.join(dir, SETUPS_FILE), all);

  const repository = createFileSetupRepository({ dir });
  for (const vitrine of vitrines) {
    if (!(await repository.getBySlug(String(vitrine.slug)))) {
      throw new Error(`o repositório não abre a vitrine ${String(vitrine.slug)} em ${dir}`);
    }
  }
  for (const antiga of antigas) {
    if (await repository.getBySlug(String(antiga.slug))) {
      throw new Error(`o repositório abriu o setup antigo ${String(antiga.slug)} em ${dir}`);
    }
  }
  const kept = all.length - written.length;
  console.log(
    written.length > 0
      ? `Setups de teste gravados em ${dir}: ${written.join(", ")}${kept > 0 ? ` (${kept} já estava${kept > 1 ? "m" : ""} em dia)` : ""}.`
      : `Os ${all.length} setups de teste já estavam em ${dir}.`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
