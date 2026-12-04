"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { isSameOriginRequest } from "@/lib/auth/request-origin";
import { getSetupRepository } from "@/lib/server/repositories";
import {
  claimWithEditCookie,
  editCookieName,
  editCookieOptions,
  editCookiesToDrop,
} from "@/lib/setups/edit-cookie";
import {
  SCENE_FIELD,
  TITLE_FIELD,
  fitsInSceneLimit,
  readSaveTitle,
  type ClaimSetupState,
  type SaveSetupState,
} from "@/lib/setups/save-form";
import { validateSceneForStorage } from "@/lib/setups/setup";
import { setupPath } from "@/lib/setups/share-path";

/**
 * Botão "Salvar e compartilhar": grava a cena (e o título opcional, fora da
 * cena) como um setup novo e vai para o link público. O título passa pela
 * mesma regra do navegador; o tamanho da cena é conferido antes do
 * JSON.parse. Com sessão, o
 * setup é da conta e não expira; sem sessão, expira em 7 dias e o segredo de
 * edição vai para um cookie httpOnly deste navegador (nunca na URL nem no HTML).
 * O navegador guarda no máximo MAX_EDIT_COOKIES segredos: os mais antigos saem.
 */
export async function saveSetupAction(
  _previous: SaveSetupState,
  formData: FormData,
): Promise<SaveSetupState> {
  const title = readSaveTitle(formData.get(TITLE_FIELD));
  if (!title.ok) return { status: title.status };
  const raw = formData.get(SCENE_FIELD);
  if (typeof raw !== "string") return { status: "invalid" };
  if (!fitsInSceneLimit(raw)) return { status: "too_large" };

  let input: unknown;
  try {
    input = JSON.parse(raw);
  } catch {
    return { status: "invalid" };
  }
  const parsed = validateSceneForStorage(input);
  if (!parsed.ok) return { status: "invalid" };
  if (parsed.scene.itens.length === 0) return { status: "empty" };

  const user = await getCurrentUser();
  let slug: string;
  try {
    const { setup, segredo } = await getSetupRepository().create({
      cena: parsed.scene,
      dono_id: user?.id ?? null,
      titulo: title.titulo,
    });
    slug = setup.slug;
    const cookieName = editCookieName(slug);
    if (segredo !== null && setup.expira_em !== null && cookieName !== null) {
      const jar = await cookies();
      for (const name of editCookiesToDrop(jar.getAll().map((cookie) => cookie.name))) {
        jar.delete(name);
      }
      jar.set(cookieName, segredo, editCookieOptions(setup.expira_em, process.env.NODE_ENV));
    }
  } catch (error) {
    console.error("[setups] não deu para salvar o setup", error);
    return { status: "failed" };
  }
  redirect(setupPath(slug));
}

/**
 * Botão "Guardar na minha conta" de `/s/[slug]`: assume o setup sem dono com
 * o segredo do cookie deste navegador e apaga o cookie (apagar um cookie numa
 * action já faz o Next renderizar a página de novo, sem o aviso de expiração).
 * Pedido que não vem de uma página do site é recusado sem mexer em nada.
 */
export async function claimSetupAction(slug: string): Promise<ClaimSetupState> {
  if (!isSameOriginRequest(await headers(), process.env)) {
    console.warn("[setups] guardar na conta recusado: o pedido não veio de uma página do site");
    return { status: "refused" };
  }
  // A action é chamável de fora com qualquer argumento: só texto segue.
  if (typeof slug !== "string") return { status: "no_secret" };
  const user = await getCurrentUser();
  if (!user) return { status: "signed_out" };
  try {
    const status = await claimWithEditCookie({
      jar: await cookies(),
      slug,
      donoId: user.id,
      setups: getSetupRepository(),
    });
    return { status };
  } catch (error) {
    console.error("[setups] não deu para guardar o setup na conta", error);
    return { status: "failed" };
  }
}
