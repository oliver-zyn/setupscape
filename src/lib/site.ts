import {
  OPENDB_COMMIT,
  OPENDB_COMMIT_SHORT,
  OPENDB_LICENSE,
  OPENDB_REPOSITORY,
} from "@/lib/catalog/opendb";

export const SITE_NAME = "Setupscape";

export const SITE_DESCRIPTION =
  "Monte o setup dos sonhos em um quarto 3D, escolha as peças e compartilhe por link ou imagem.";

/** Atribuição da base de peças (ODC-By), com o commit exato de onde veio. */
export const CATALOG_ATTRIBUTION = {
  source: {
    name: `buildcores-open-db (commit ${OPENDB_COMMIT_SHORT})`,
    url: `${OPENDB_REPOSITORY}/tree/${OPENDB_COMMIT}`,
    repository: OPENDB_REPOSITORY,
    commit: OPENDB_COMMIT,
  },
  license: {
    name: OPENDB_LICENSE.name,
    url: OPENDB_LICENSE.url,
  },
} as const;
