import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createEmptyScene } from "@/lib/scene/schema";
import { SLOT_GROUPS, type SlotGroupId } from "@/lib/scene/slots";
import { SceneStoreProvider } from "@/store/SceneStoreProvider";
import { SlotPanel } from "./SlotPanel";

function render(selectedGroup: SlotGroupId | null): string {
  return renderToStaticMarkup(
    <SceneStoreProvider scene={createEmptyScene()}>
      <SlotPanel
        selectedGroup={selectedGroup}
        products={{ status: "ready", error: null, retry: () => {} }}
      />
    </SceneStoreProvider>,
  );
}

/** As linhas da lista "Peças", na ordem: zona e se está aberta. */
function rows(html: string): { zone: string; pressed: string }[] {
  return [...html.matchAll(/<button\b[^>]*data-accent="([a-z]+)"[^>]*aria-pressed="(true|false)"/g)].map(
    ([, zone, pressed]) => ({ zone: zone ?? "", pressed: pressed ?? "" }),
  );
}

describe("SlotPanel", () => {
  it("lista os grupos na ordem, cada um na zona dele, nenhum aberto", () => {
    const html = render(null);
    expect(rows(html)).toEqual(SLOT_GROUPS.map((group) => ({ zone: group.id, pressed: "false" })));
    expect(html).toMatch(/<ul\b[^>]*aria-labelledby="[^"]+"/);
    expect(html).not.toContain("Fechar grupo");
  });

  it.each(SLOT_GROUPS.map((group) => group.id))("com %s aberto, só a linha dele fica pressionada", (id) => {
    const html = render(id);
    expect(rows(html)).toEqual(
      SLOT_GROUPS.map((group) => ({ zone: group.id, pressed: String(group.id === id) })),
    );
    expect(html).toContain("Fechar grupo");
  });
});
