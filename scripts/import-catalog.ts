/**
 * Gera data/catalog a partir da base baixada em .data/opendb (veja seed.ts).
 * Os caminhos partem da pasta deste script, não do diretório atual.
 *
 * Uso: npm run seed:catalog
 */
import { PROJECT_ROOT } from "./paths";
import { SeedError, runSeed } from "./seed";

try {
  runSeed({ root: PROJECT_ROOT });
} catch (error) {
  if (!(error instanceof SeedError)) throw error;
  console.error(`Erro: ${error.message}`);
  process.exit(1);
}
