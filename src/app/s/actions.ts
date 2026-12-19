"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSetupImageStore, getSetupRepository } from "@/lib/server/repositories";
import {
  SCENE_FIELD,
  TITLE_FIELD,
  fitsInSceneLimit,
  readSaveTitle,
  type SaveSetupState,
} from "@/lib/setups/save-form";
import { getSaveLimiter } from "@/lib/setups/save-limit";
import { validateSceneForStorage } from "@/lib/setups/setup";
import { SETUP_IMAGE_FIELD, readSetupImageField } from "@/lib/setups/setup-image";
import { setupPath } from "@/lib/setups/share-path";

/**
 * "Salvar e compartilhar": grava a cena e o título como um setup novo e vai para o link, que não expira. Só o que
 * passa na validação conta no limite por IP. A imagem da prévia é opcional: sem ela, o setup é salvo igual.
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
  const image = await readSetupImageField(formData.get(SETUP_IMAGE_FIELD), (problem) =>
    console.warn(`[setups] imagem da prévia recusada (${problem}): o setup é salvo sem ela`),
  );

  const turn = getSaveLimiter().tryAcquire(await headers(), process.env);
  if (!turn.ok) {
    console.warn("[setups] salvar recusado pelo limite de links");
    return { status: "rate_limited", retryAfterSeconds: Math.ceil(turn.retryAfterMs / 1000) };
  }
  let slug: string;
  try {
    ({ slug } = await getSetupRepository().create({ cena: parsed.scene, titulo: title.titulo }));
  } catch (error) {
    turn.release();
    console.error("[setups] não deu para salvar o setup", error);
    return { status: "failed" };
  }
  if (image !== null) await saveSetupImage(slug, image);
  redirect(setupPath(slug));
}

/** Guarda a imagem da prévia; se falhar, o setup já salvo fica sem ela. */
async function saveSetupImage(slug: string, image: Uint8Array): Promise<void> {
  try {
    await getSetupImageStore().save(slug, image);
  } catch (error) {
    console.error("[setups] não deu para guardar a imagem da prévia", error);
  }
}
