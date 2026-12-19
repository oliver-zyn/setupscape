import type { NextConfig } from "next";

/** Arquivo lido do disco em tempo de execução: o manifesto dos modelos. */
const MANIFEST_FILE = "./public/models/manifest.json";
/** Fontes estáticas que a imagem do link (`opengraph-image.tsx`) lê do disco. */
const OG_FONT_FILES = "./src/app/fonts/*.ttf";

const nextConfig: NextConfig = {
  // Para a imagem Docker: `.next/standalone` leva só o servidor e as dependências que ele usa.
  output: "standalone",
  // O driver do Postgres fica fora do bundle e vai como pacote para o standalone.
  serverExternalPackages: ["postgres"],
  // O build só rastreia os imports; estes arquivos são lidos com node:fs.
  outputFileTracingIncludes: {
    "/": [MANIFEST_FILE],
    // As chaves são globs: os colchetes da rota escapados casam com o literal.
    "/s/\\[slug\\]": [MANIFEST_FILE],
    "/s/\\[slug\\]/**": [OG_FONT_FILES],
  },
  experimental: {
    serverActions: {
      // O salvar recebe a cena (até 16 KB), o título e a imagem da prévia (até
      // 300 KB, `SETUP_IMAGE_MAX_BYTES`), mais a sobra do multipart; o padrão é 1 MB.
      bodySizeLimit: "360kb",
    },
  },
};

export default nextConfig;
