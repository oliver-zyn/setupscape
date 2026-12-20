import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "node_modules/**",
    "public/**",
    "tools/blender/**",
    ".data/**",
    "test-results/**",
    "playwright-report/**",
    "blob-report/**",
    "next-env.d.ts",
  ]),
  // O ImageResponse só desenha <img>. A regra já isenta essas rotas, mas não no Windows: ela só troca a primeira "\"
  // do caminho. Desligada aqui, o lint dá o mesmo resultado nos dois sistemas.
  {
    files: ["src/app/**/opengraph-image.tsx"],
    rules: { "@next/next/no-img-element": "off" },
  },
]);

export default eslintConfig;
