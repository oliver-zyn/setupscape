import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Raiz do projeto pela posição deste arquivo (scripts/..), não pelo diretório
 * de onde o comando foi chamado: os scripts apagam e gravam pastas.
 */
export const PROJECT_ROOT = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "..");

