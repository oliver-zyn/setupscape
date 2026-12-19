import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/** `npm run test:db`: os testes contra um Postgres de verdade, que o Docker sobe (veja postgres-global-setup.ts). */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./src/test/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.db.test.ts"],
    globalSetup: ["./src/test/postgres-global-setup.ts"],
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
