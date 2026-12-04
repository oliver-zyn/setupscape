/**
 * Grava em DATA_DIR/setups.json as vitrines que os testes de ponta a ponta
 * abrem (/s/Vitrine001 e /s/Vitrine002), copiadas de e2e/vitrines.json. Só
 * acrescenta as que faltam: rodar de novo não muda nada.
 *
 * Os registros vão como estão no JSON, sem passar pela migração: a
 * Vitrine001 continua uma cena versão 1 da rodada 1 gravada em disco, que é o
 * caso do teste do link antigo. Como o repositório não escolhe slug, o
 * registro entra pelo mesmo arquivo e pela mesma fila do repositório em
 * arquivo, e no fim o próprio repositório precisa achar cada vitrine.
 *
 * As vitrines têm um dono fixo e neutro (`setupscape-vitrines`), sem conta de
 * verdade, para não expirarem.
 *
 * DATA_DIR: a do ambiente ou, se ela não estiver definida, a do .env.local.
 * Roda com scripts/tsconfig.server.json, que resolve o import "server-only".
 *
 * Uso: npm run seed:vitrines
 */
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { resolveDataDir } from "../src/lib/server/data-dir";
import { enqueueForFile, readTextIfExists, writeFileAtomic } from "../src/lib/server/file-store";
import { SETUPS_FILE, createFileSetupRepository } from "../src/lib/setups/file-repository";
import { parseStoredSetup } from "../src/lib/setups/setup";
import { PROJECT_ROOT } from "./paths";

const VITRINES_FILE = path.join(PROJECT_ROOT, "e2e", "vitrines.json");
const UTF8_BOM = "﻿";

interface RawSetup {
  id?: unknown;
  slug?: unknown;
}

/** Como no Next, o que já está no ambiente vale mais que o .env.local. */
function loadLocalEnv(): void {
  const file = path.join(PROJECT_ROOT, ".env.local");
  if (existsSync(file)) process.loadEnvFile(file);
}

async function readVitrines(): Promise<RawSetup[]> {
  const { setups } = JSON.parse(await readFile(VITRINES_FILE, "utf8")) as { setups: RawSetup[] };
  for (const raw of setups) {
    const result = parseStoredSetup(raw);
    if (!result.ok) throw new Error(`vitrine inválida em ${VITRINES_FILE}: ${result.error}`);
  }
  return setups;
}

/** Acrescenta ao arquivo as vitrines cujo slug ainda não existe e devolve os slugs gravados. */
async function addMissing(file: string, vitrines: RawSetup[]): Promise<string[]> {
  return enqueueForFile(file, async () => {
    const text = await readTextIfExists(file);
    const json: { setups?: unknown } =
      text === null ? { setups: [] } : JSON.parse(text.startsWith(UTF8_BOM) ? text.slice(1) : text);
    if (!Array.isArray(json.setups)) throw new Error(`${file} não tem a lista "setups"`);
    const stored = json.setups as RawSetup[];
    const missing = vitrines.filter((vitrine) => !stored.some((setup) => setup?.slug === vitrine.slug));
    for (const vitrine of missing) {
      if (stored.some((setup) => setup?.id === vitrine.id)) {
        throw new Error(`${file} já tem outro setup com o id ${String(vitrine.id)}`);
      }
    }
    if (missing.length > 0) {
      await writeFileAtomic(file, `${JSON.stringify({ ...json, setups: [...stored, ...missing] }, null, 2)}\n`);
    }
    return missing.map((vitrine) => String(vitrine.slug));
  });
}

async function main(): Promise<void> {
  process.chdir(PROJECT_ROOT);
  loadLocalEnv();
  const dir = resolveDataDir(process.env.DATA_DIR, PROJECT_ROOT);
  const vitrines = await readVitrines();
  const added = await addMissing(path.join(dir, SETUPS_FILE), vitrines);

  const repository = createFileSetupRepository({ dir });
  for (const vitrine of vitrines) {
    if (!(await repository.getBySlug(String(vitrine.slug)))) {
      throw new Error(`o repositório não abre a vitrine ${String(vitrine.slug)} em ${dir}`);
    }
  }
  const kept = vitrines.length - added.length;
  console.log(
    added.length > 0
      ? `Vitrines gravadas em ${dir}: ${added.join(", ")}${kept > 0 ? ` (${kept} já existia)` : ""}.`
      : `As ${vitrines.length} vitrines já estavam em ${dir}.`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
