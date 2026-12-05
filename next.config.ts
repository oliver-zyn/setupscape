import type { NextConfig } from "next";

/** Arquivos lidos do disco em tempo de execução (manifesto dos modelos e catálogo). */
const MANIFEST_FILE = "./public/models/manifest.json";
const CATALOG_FILES = "./data/catalog/**/*";
/** Fontes estáticas que a imagem do link (`opengraph-image.tsx`) lê do disco. */
const OG_FONT_FILES = "./src/app/fonts/*.ttf";

const nextConfig: NextConfig = {
  // O build só rastreia os imports; estes arquivos são lidos com node:fs.
  outputFileTracingIncludes: {
    "/": [MANIFEST_FILE],
    // As chaves são globs: os colchetes da rota escapados casam com o literal.
    "/s/\\[slug\\]": [MANIFEST_FILE, CATALOG_FILES],
    "/s/\\[slug\\]/**": [CATALOG_FILES, OG_FONT_FILES],
    "/api/catalog/*": [CATALOG_FILES],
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
