import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DrawerBar, DrawerTabPanel, tabAfterKey } from "./DrawerBar";

const TAB_IDS = {
  pecas: { tab: "aba-pecas", panel: "conteudo-pecas" },
  cena: { tab: "aba-cena", panel: "conteudo-cena" },
};

function renderBar(tab: "pecas" | "cena"): string {
  return renderToStaticMarkup(
    <DrawerBar
      open
      tab={tab}
      panelIds={{ pecas: "painel-pecas", cena: "painel-cena" }}
      tabIds={TAB_IDS}
      onToggle={() => {}}
      onTab={() => {}}
    />,
  );
}

describe("abas da gaveta", () => {
  it("cada aba tem id e aponta para o tabpanel dela, não para o aside", () => {
    const html = renderBar("cena");
    expect(html).toMatch(
      /<button id="aba-pecas" type="button" role="tab"[^>]*aria-selected="false" aria-controls="conteudo-pecas" tabindex="-1"/,
    );
    expect(html).toMatch(
      /<button id="aba-cena" type="button" role="tab"[^>]*aria-selected="true" aria-controls="conteudo-cena" tabindex="0"/,
    );
  });

  it("a alça mostra e esconde os dois painéis", () => {
    expect(renderBar("pecas")).toContain('aria-controls="painel-pecas painel-cena"');
  });

  it("na gaveta o conteúdo é o tabpanel nomeado pela aba; no computador, sem abas, só um bloco", () => {
    expect(
      renderToStaticMarkup(
        <DrawerTabPanel ids={TAB_IDS.cena} inDrawer>
          x
        </DrawerTabPanel>,
      ),
    ).toBe('<div id="conteudo-cena" role="tabpanel" aria-labelledby="aba-cena">x</div>');
    expect(
      renderToStaticMarkup(
        <DrawerTabPanel ids={TAB_IDS.cena} inDrawer={false}>
          x
        </DrawerTabPanel>,
      ),
    ).toBe('<div id="conteudo-cena">x</div>');
  });

  it("as setas passam de uma aba para a outra e Home e End vão às pontas", () => {
    expect(tabAfterKey("ArrowRight", "pecas")).toBe("cena");
    expect(tabAfterKey("ArrowRight", "cena")).toBe("pecas");
    expect(tabAfterKey("ArrowLeft", "pecas")).toBe("cena");
    expect(tabAfterKey("ArrowLeft", "cena")).toBe("pecas");
    expect(tabAfterKey("Home", "cena")).toBe("pecas");
    expect(tabAfterKey("End", "pecas")).toBe("cena");
  });

  it("outras teclas não trocam de aba", () => {
    for (const key of ["Enter", " ", "ArrowDown", "Tab", "constructor"]) {
      expect(tabAfterKey(key, "pecas"), key).toBeNull();
    }
  });
});
