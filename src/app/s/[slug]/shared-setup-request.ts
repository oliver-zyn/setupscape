import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import { getSetupRepository } from "@/lib/server/repositories";
import { resolvePublicOrigin } from "@/lib/setups/public-origin";
import { loadSharedSetup } from "@/lib/setups/shared-setup";

/** O setup do link, lido uma vez por pedido para a metadata e a página. */
export const getSharedSetup = cache((slug: string) => loadSharedSetup(slug, { setups: getSetupRepository() }));

/** Origem pública dos links desta página; sem APP_URL em produção, lança em vez de espalhar localhost. */
export async function getPublicOrigin(): Promise<string> {
  return resolvePublicOrigin(process.env, await headers());
}
