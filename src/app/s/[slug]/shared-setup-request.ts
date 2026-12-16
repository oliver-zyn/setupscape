import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import { getSetupRepository } from "@/lib/server/repositories";
import { resolvePublicOrigin } from "@/lib/setups/public-origin";
import { loadSharedSetup } from "@/lib/setups/shared-setup";

/**
 * O setup do link, lido uma vez por pedido: a metadata (o título) e a página
 * usam a mesma leitura.
 */
export const getSharedSetup = cache((slug: string) => loadSharedSetup(slug, { setups: getSetupRepository() }));

/**
 * Origem pública dos links desta página (card, "Copiar link", prévia). Em
 * produção sem APP_URL lança AppUrlError: a página dá erro em vez de
 * espalhar um link com localhost.
 */
export async function getPublicOrigin(): Promise<string> {
  return resolvePublicOrigin(process.env, await headers());
}
