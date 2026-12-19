import { SceneWorkspace } from "@/components/scene/SceneWorkspace";
import { loadModelManifest } from "@/lib/models/manifest.server";
import { EDITOR_PRESETS } from "@/lib/presets/presets";
import { getSetupRepository } from "@/lib/server/repositories";
import { BASE_PARAM } from "@/lib/setups/share-path";
import { loadBaseScene } from "@/lib/setups/shared-setup";

/** O editor; com `?base=<slug>`, abre com uma cópia da cena desse setup (salvar sempre cria um novo). */
export default async function HomePage({ searchParams }: PageProps<"/">) {
  const base = (await searchParams)[BASE_PARAM];
  const [manifest, start] = await Promise.all([loadModelManifest(), loadBaseScene(base, getSetupRepository)]);

  return (
    <SceneWorkspace
      key={start.status === "copied" ? start.slug : start.status}
      scene={start.scene}
      manifest={manifest}
      baseStatus={start.status}
      presets={EDITOR_PRESETS}
    />
  );
}
