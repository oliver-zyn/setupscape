/**
 * Varredura dos monitores de data/catalog/monitor.json: quantos há por
 * proporção, curvatura e modelo 3D, a lista dos ultrawides (21:9 e 32:9) que
 * ficaram planos só pelo padrão (sem pista no nome, fora da tabela de linhas
 * de monitor-class.ts e sem specs.curvo em overrides.json) e a dos monitores
 * que saíram do modelo único de antes (monitor_27_flat). Serve para achar o
 * que corrigir em data/catalog/overrides.json com specs.curvo.
 *
 * Uso: npx tsx scripts/monitor-classes.ts
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { CATALOG_DIR, OVERRIDES_FILE, importedFileName } from "../src/lib/catalog/files";
import { formatMonitorSurvey, surveyMonitorClasses } from "../src/lib/catalog/monitor-class";
import { OverridesFileSchema } from "../src/lib/catalog/overrides";
import { CatalogFileSchema } from "../src/lib/catalog/product";
import { BASE_MONITOR_MODEL } from "../src/lib/models/monitor-models";
import { PROJECT_ROOT } from "./paths";

function readCatalog(name: string): unknown {
  return JSON.parse(readFileSync(path.join(PROJECT_ROOT, CATALOG_DIR, name), "utf8"));
}

const { produtos } = CatalogFileSchema.parse(readCatalog(importedFileName("monitor")));
const { overrides } = OverridesFileSchema.parse(readCatalog(OVERRIDES_FILE));
const curvoCorrigido = new Set(
  Object.entries(overrides)
    .filter(([, override]) => override.specs !== undefined && Object.hasOwn(override.specs, "curvo"))
    .map(([id]) => id),
);
const survey = surveyMonitorClasses(produtos, curvoCorrigido);

console.log(`Monitores: ${produtos.length}. Por classe: ${formatMonitorSurvey(survey)}.`);
console.log("\nProporção, curvo e modelo:");
for (const { proporcao, curvo, modelo, monitores } of survey.classes) {
  console.log(`${String(monitores).padStart(5)}  ${proporcao.padEnd(8)} ${curvo ? "curvo" : "plano"}  ${modelo}`);
}
console.log(`\nUltrawides planos só pelo padrão (${survey.ultrawidesPeloPadrao.length}; id, nome):`);
for (const { id, nome } of survey.ultrawidesPeloPadrao) console.log(`${id}  ${nome}`);
console.log(`\nMudaram de modelo (${survey.mudaramDeModelo.length}; id, nome, de → para):`);
for (const { id, nome, modelo } of survey.mudaramDeModelo) {
  console.log(`${id}  ${nome}  ${BASE_MONITOR_MODEL} → ${modelo}`);
}
