import { execSync } from "node:child_process";
import type { FullConfig } from "@playwright/test";

/** Setups que os testes abrem direto pelo link; vêm de e2e/vitrines.json. */
const VITRINES = ["Vitrine001", "Vitrine002"];

/** Rotas que o `next dev` compila na primeira visita: aquecidas antes dos testes. */
const WARM_UP_PATHS = ["/", "/entrar", "/api/catalog/search?categoria=monitor"];

/**
 * Roda antes dos testes, com o servidor já de pé (o `webServer` sobe antes):
 * grava as vitrines que faltam no DATA_DIR, confere que o servidor as enxerga
 * e aquece as rotas. O repositório em arquivo relê o setups.json a cada
 * consulta, então um servidor reaproveitado vê as vitrines na hora; se não vir,
 * ele usa outro DATA_DIR.
 */
export default async function globalSetup(config: FullConfig): Promise<void> {
  execSync("npm run --silent seed:vitrines", { stdio: "inherit" });

  const baseURL = config.projects[0]?.use.baseURL;
  if (!baseURL) throw new Error("playwright.config.ts sem baseURL");
  for (const slug of VITRINES) {
    const response = await fetch(new URL(`/s/${slug}`, baseURL));
    if (response.status !== 200) {
      throw new Error(
        `O servidor em ${baseURL} respondeu ${response.status} para /s/${slug}. ` +
          "Rode npm run seed:vitrines e reinicie o servidor (ele precisa usar o mesmo DATA_DIR).",
      );
    }
  }
  for (const warmUp of WARM_UP_PATHS) await fetch(new URL(warmUp, baseURL));
}
