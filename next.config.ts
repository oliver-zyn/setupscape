import type { NextConfig } from "next";

/** Arquivos lidos do disco em tempo de execução (manifesto dos modelos e catálogo). */
const MANIFEST_FILE = "./public/models/manifest.json";
const CATALOG_FILES = "./data/catalog/**/*";

const nextConfig: NextConfig = {
  // O build só rastreia os imports; estes arquivos são lidos com node:fs.
  outputFileTracingIncludes: {
    "/": [MANIFEST_FILE],
    "/s/\\[slug\\]": [MANIFEST_FILE, CATALOG_FILES],
    "/api/catalog/*": [CATALOG_FILES],
  },
  experimental: {
    serverActions: {
      // As actions recebem no máximo uma cena (16 KB); o padrão é 1 MB.
      bodySizeLimit: "64kb",
    },
  },
};

export default nextConfig;
