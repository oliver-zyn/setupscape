/**
 * Varredura dos gabinetes de data/catalog/pc_case.json: quantos há por tipo,
 * frente e modelo 3D, quantos por número de ventoinhas no nome, as torres
 * médias que ficaram sem nenhuma pista de frente (continuam no pc_case_mid)
 * e a lista de todos os gabinetes que saíram do modelo único de antes
 * (pc_case_mid). Serve para achar o que corrigir em data/catalog/overrides.json
 * com specs.tipo, specs.frente ou specs.ventoinhas_frontais.
 *
 * Uso: npx tsx scripts/case-types.ts
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { formatCaseSurvey, surveyCaseTypes } from "../src/lib/catalog/case-type";
import { CATALOG_DIR, importedFileName } from "../src/lib/catalog/files";
import { CatalogFileSchema } from "../src/lib/catalog/product";
import { BASE_CASE_MODEL } from "../src/lib/models/case-models";
import { PROJECT_ROOT } from "./paths";

/** Sem pista é a maioria: a lista mostra só os primeiros. */
const NO_HINT_SAMPLE = 30;

const file = path.join(PROJECT_ROOT, CATALOG_DIR, importedFileName("pc_case"));
const { produtos } = CatalogFileSchema.parse(JSON.parse(readFileSync(file, "utf8")));
const survey = surveyCaseTypes(produtos);

console.log(`Gabinetes: ${produtos.length}. Por tipo: ${formatCaseSurvey(survey)}.`);
console.log("\nTipo, frente e modelo:");
for (const { tipo, frente, modelo, gabinetes } of survey.classes) {
  console.log(`${String(gabinetes).padStart(5)}  ${tipo.padEnd(18)} ${frente.padEnd(10)} ${modelo}`);
}
console.log("\nVentoinhas frontais pelo nome:");
for (const [fans, total] of Object.entries(survey.ventoinhas).sort(([a], [b]) => a.localeCompare(b))) {
  console.log(`${String(total).padStart(5)}  ${fans}`);
}
const sample = survey.semPista.slice(0, NO_HINT_SAMPLE);
console.log(
  `\nTorres médias sem pista de frente (${survey.semPista.length}, ficam no ${BASE_CASE_MODEL}; ` +
    `${sample.length} primeiros; id, nome):`,
);
for (const { id, nome } of sample) console.log(`${id}  ${nome}`);
console.log(`\nMudaram de modelo (${survey.mudaramDeModelo.length}; id, nome, de → para):`);
for (const { id, nome, modelo } of survey.mudaramDeModelo) {
  console.log(`${id}  ${nome}  ${BASE_CASE_MODEL} → ${modelo}`);
}
