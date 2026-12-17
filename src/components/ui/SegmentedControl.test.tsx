import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SegmentedControl } from "./SegmentedControl";

const OPTIONS = [
  { value: "frontal", label: "Frente" },
  { value: "tres_quartos", label: "3/4", spokenHint: "três quartos" },
] as const;

function render(
  props: { shortcut?: string; layout?: "fill" | "fit"; describedBy?: string; value?: "frontal" | "tres_quartos" | null } = {},
) {
  return renderToStaticMarkup(
    <SegmentedControl
      legend="Vista"
      legendClassName="rotulo"
      options={OPTIONS}
      value="tres_quartos"
      onChange={() => {}}
      {...props}
    />,
  );
}

describe("SegmentedControl", () => {
  it("é um grupo de rádios nativos com o mesmo nome, nomeado pela legenda", () => {
    const html = render();
    expect(html).toMatch(/^<fieldset\b[^>]*><legend class="rotulo">Vista<\/legend>/);
    const names = [...html.matchAll(/<input type="radio" name="([^"]+)"/g)].map((match) => match[1]);
    expect(names).toHaveLength(2);
    expect(new Set(names).size).toBe(1);
  });

  it("marca só a opção escolhida", () => {
    const html = render();
    expect(html).toMatch(/<input type="radio" name="[^"]+" value="frontal"\/>/);
    expect(html).toMatch(/<input type="radio" name="[^"]+" checked="" value="tres_quartos"\/>/);
  });

  it("sem valor (a câmera saiu das vistas fixas), nenhuma opção fica marcada", () => {
    const html = render({ value: null });
    expect(html).not.toContain("checked");
    expect(html.match(/<input type="radio"/g)).toHaveLength(2);
  });

  it("o rótulo abreviado ganha o complemento falado, e a cópia em negrito fica fora do nome", () => {
    const html = render();
    expect(html).toMatch(/<span class="visually-hidden"> \(três quartos\)<\/span><\/label>/);
    expect(html).toMatch(/<span class="[^"]*bold[^"]*" aria-hidden="true">3\/4<\/span>/);
    // "Frente" não tem complemento.
    expect(html.match(/visually-hidden/g)).toHaveLength(1);
  });

  it("o atalho vai no aria-keyshortcuts e no title do grupo", () => {
    const html = render({ shortcut: "V" });
    expect(html).toMatch(/^<fieldset\b[^>]*aria-keyshortcuts="V"[^>]*title="Vista \(V\)"/);
    expect(render()).not.toContain("aria-keyshortcuts");
  });

  it("ocupa a largura toda no painel e o tamanho das opções no cabeçalho", () => {
    expect(render()).toContain('data-layout="fill"');
    expect(render({ layout: "fit" })).toContain('data-layout="fit"');
  });

  it("liga o texto de apoio ao grupo", () => {
    expect(render({ describedBy: "nota" })).toMatch(/^<fieldset\b[^>]*aria-describedby="nota"/);
  });
});
