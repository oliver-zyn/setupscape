import { setupPath } from "@/lib/setups/share-path";

/**
 * O link do setup para ler na imagem: sem protocolo nem "www."
 * ("setupscape.app/s/Ab3dE9xYz1"). `origin` é a origem pública do site
 * (APP_URL, veja `resolvePublicOrigin`), nunca a da barra do navegador.
 */
export function shortSetupLink(origin: string, slug: string): string {
  const host = new URL(origin).host.replace(/^www\./i, "");
  return `${host}${setupPath(slug)}`;
}
