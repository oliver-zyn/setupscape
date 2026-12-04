/**
 * Varredura das cadeiras de data/catalog/chair.json: quantas há por tipo e a
 * lista das que ficaram sem tipo (usam o modelo gamer). Serve para achar o
 * que corrigir em data/catalog/overrides.json com specs.tipo.
 *
 * Uso: npx tsx scripts/chair-types.ts
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { formatChairSurvey, surveyChairTypes } from "../src/lib/catalog/chair-type";
import { CATALOG_DIR, importedFileName } from "../src/lib/catalog/files";
import { CatalogFileSchema } from "../src/lib/catalog/product";
import { PROJECT_ROOT } from "./paths";

const file = path.join(PROJECT_ROOT, CATALOG_DIR, importedFileName("chair"));
const { produtos } = CatalogFileSchema.parse(JSON.parse(readFileSync(file, "utf8")));
const survey = surveyChairTypes(produtos);

console.log(`Cadeiras: ${produtos.length}. Por tipo: ${formatChairSurvey(survey)}.`);
console.log("Sem tipo (id, nome):");
for (const { id, nome } of survey.semTipo) console.log(`${id}  ${nome}`);
