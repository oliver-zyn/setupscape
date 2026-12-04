/**
 * Varredura dos teclados de data/catalog/keyboard.json: quantos há por layout
 * e a lista dos que ficaram sem layout (usam o modelo completo). Serve para
 * achar o que corrigir em data/catalog/overrides.json com specs.layout.
 *
 * Uso: npx tsx scripts/keyboard-layouts.ts
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { CATALOG_DIR, importedFileName } from "../src/lib/catalog/files";
import { formatSurvey, surveyKeyboardLayouts } from "../src/lib/catalog/keyboard-layout";
import { CatalogFileSchema } from "../src/lib/catalog/product";
import { PROJECT_ROOT } from "./paths";

const file = path.join(PROJECT_ROOT, CATALOG_DIR, importedFileName("keyboard"));
const { produtos } = CatalogFileSchema.parse(JSON.parse(readFileSync(file, "utf8")));
const survey = surveyKeyboardLayouts(produtos);

console.log(`Teclados: ${produtos.length}. Por layout: ${formatSurvey(survey)}.`);
console.log("Sem layout (id, nome):");
for (const { id, nome } of survey.semLayout) console.log(`${id}  ${nome}`);
