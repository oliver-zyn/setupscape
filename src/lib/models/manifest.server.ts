import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseModelManifest, type ModelManifest } from "./manifest";

/** Caminho fixo: o build rastreia só este arquivo, não o projeto inteiro. */
const MANIFEST_PATH = path.join(
  process.cwd(),
  "public",
  "models",
  "manifest.json",
);

const FALLBACK_NOTE = "a cena segue só com caixas genéricas";

/**
 * Lê e valida `public/models/manifest.json` no servidor. Sem arquivo, com
 * JSON quebrado ou fora do contrato, registra o motivo e devolve `null`: a
 * cena não cai por causa dos modelos.
 */
export async function loadModelManifest(): Promise<ModelManifest | null> {
  let text: string;
  try {
    text = await readFile(MANIFEST_PATH, "utf8");
  } catch (error) {
    console.warn(
      `[modelos] manifesto não encontrado em ${MANIFEST_PATH} (${errorMessage(error)}); ${FALLBACK_NOTE}`,
    );
    return null;
  }

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    console.error(
      `[modelos] manifesto com JSON inválido em ${MANIFEST_PATH} (${errorMessage(error)}); ${FALLBACK_NOTE}`,
    );
    return null;
  }

  const result = parseModelManifest(json);
  if (!result.ok) {
    console.error(
      `[modelos] manifesto fora do contrato em ${MANIFEST_PATH}: ${result.error}; ${FALLBACK_NOTE}`,
    );
    return null;
  }
  return result.manifest;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
