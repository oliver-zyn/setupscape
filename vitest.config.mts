import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // O pacote não está instalado: o Next resolve "server-only" no build.
      "server-only": fileURLToPath(new URL("./src/test/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.ts"],
    // Os testes do Postgres precisam do Docker: ficam no `npm run test:db` (vitest.db.config.mts).
    exclude: [...configDefaults.exclude, "**/*.db.test.ts"],
  },
});
