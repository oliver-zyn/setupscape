import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createEmptyScene, type Scene } from "@/lib/scene/schema";
import { SceneStoreProvider } from "@/store/SceneStoreProvider";
import { ScenePanel } from "./ScenePanel";
import { qualityNote } from "./SceneSettings";

/** O HTML do servidor: as preferências do navegador ainda não chegaram (valem os padrões). */
function render(scene: Scene = createEmptyScene()): string {
  return renderToStaticMarkup(
    <SceneStoreProvider scene={scene}>
      <ScenePanel active={false} view="frontal" onViewChange={() => {}} />
    </SceneStoreProvider>,
  );
}

/** O trecho de um grupo, da abertura do `fieldset` com a legenda até o fechamento. */
function fieldset(html: string, legend: string): string {
  const match = new RegExp(`<fieldset\\b[^>]*><legend[^>]*>${legend}</legend>.*?</fieldset>`).exec(html);
  if (!match) throw new Error(`sem o grupo ${legend}`);
  return match[0];
}

function checkedLabel(group: string): string | undefined {
  return /<input type="radio" name="[^"]+" checked="" value="[^"]+"\/><span[^>]*><span>([^<]+)<\/span>/.exec(group)?.[1];
}

describe("painel da cena", () => {
  const html = render();

  it("tem as seções VISTA, LUZ, QUALIDADE, MESA e QUARTO, nessa ordem, depois do título", () => {
    const labels = [...html.matchAll(/<(h2|h3|legend)\b[^>]*>(?:<span[^>]*><\/span>)?([^<]+)</g)].map(
      (match) => `${match[1]}:${match[2]}`,
    );
    const sections = labels.filter(
      (label) => !/^legend:(Modelo da mesa|Cor da estrutura|Parede|Cor da luz do quarto)$/.test(label),
    );
    expect(sections).toEqual([
      "h2:Cena",
      "legend:Vista",
      "legend:Luz",
      "legend:Qualidade",
      "h3:Mesa",
      "h3:Quarto",
    ]);
  });

  it("a vista vem da casca; luz e qualidade começam nos padrões até o navegador dizer as guardadas", () => {
    expect(checkedLabel(fieldset(html, "Vista"))).toBe("Frente");
    expect(checkedLabel(fieldset(html, "Luz"))).toBe("Dia");
    expect(checkedLabel(fieldset(html, "Qualidade"))).toBe("Auto");
  });

  it("vista e luz anunciam os atalhos V e L; a qualidade não tem atalho", () => {
    expect(fieldset(html, "Vista")).toMatch(/^<fieldset\b[^>]*aria-keyshortcuts="V"[^>]*title="Vista \(V\)"/);
    expect(fieldset(html, "Luz")).toMatch(/^<fieldset\b[^>]*aria-keyshortcuts="L"[^>]*title="Luz \(L\)"/);
    expect(fieldset(html, "Qualidade")).not.toContain("aria-keyshortcuts");
  });

  it("a qualidade tem as quatro opções e o texto de apoio ligado a ela", () => {
    const group = fieldset(html, "Qualidade");
    const options = [...group.matchAll(/<span>([^<]+)<\/span><span[^>]*aria-hidden/g)].map((match) => match[1]);
    expect(options).toEqual(["Auto", "Alta", "Média", "Baixa"]);
    const noteId = /aria-describedby="([^"]+)"/.exec(group)?.[1];
    expect(html).toContain(`<p id="${noteId}" role="status"`);
    expect(html).toContain("Neste aparelho, o automático usa a Média.");
  });

  it("MESA e QUARTO são regiões nomeadas pelo título, com os controles dentro", () => {
    expect(html).toMatch(/<section [^>]*aria-labelledby="([^"]+)"><h3 id="\1"[^>]*>Mesa<\/h3>.*Modelo da mesa.*Cor da estrutura.*<\/section>/);
    expect(html).toMatch(
      /<section [^>]*aria-labelledby="([^"]+)"><h3 id="\1"[^>]*>Quarto<\/h3>.*Parede.*Cor da luz do quarto.*<\/section>/,
    );
  });
});

describe("luz colorida do quarto no painel", () => {
  const PALETTE = ["Roxo", "Azul", "Ciano", "Rosa", "Vermelho", "Verde", "Âmbar", "Branco quente"];

  /** Os botões do grupo, na ordem: o rótulo (texto ou `aria-label`) e se está escolhido. */
  function buttons(group: string): [string, string][] {
    return [...group.matchAll(/<button\b([^>]*)>([^<]*)<\/button>/g)].map(([, attributes = "", text = ""]) => [
      /aria-label="([^"]+)"/.exec(attributes)?.[1] ?? text,
      /aria-pressed="([^"]+)"/.exec(attributes)?.[1] ?? "",
    ]);
  }

  it("sem luz colorida: a primeira opção está escolhida, a paleta vem depois e não há intensidade", () => {
    const html = render();
    const group = fieldset(html, "Cor da luz do quarto");
    expect(buttons(group)).toEqual([
      ["Sem luz colorida", "true"],
      ...PALETTE.map((label): [string, string] => [label, "false"]),
    ]);
    expect(group).toMatch(/<label for="([^"]+)"[^>]*>Outra cor<\/label><input id="\1" type="color"/);
    expect(html).not.toContain("Intensidade");
  });

  it("com roxo a 70%: o roxo escolhido e a intensidade com rótulo, valor falado e visível", () => {
    const html = render({ ...createEmptyScene(), ambiente: { cor: "#9050ff", intensidade: 0.7 } });
    const pressed = buttons(fieldset(html, "Cor da luz do quarto")).filter(([, state]) => state === "true");
    expect(pressed).toEqual([["Roxo", "true"]]);
    const slider =
      /<label for="([^"]+)"[^>]*>Intensidade<\/label><span[^>]*aria-hidden="true">70%<\/span><\/div><input id="\1"([^>]*)\/>/.exec(
        html,
      );
    expect(slider).not.toBeNull();
    const attributes = slider?.[2] ?? "";
    expect(attributes).toContain('type="range"');
    expect(attributes).toContain('min="0"');
    expect(attributes).toContain('max="100"');
    expect(attributes).toContain('value="70"');
    expect(attributes).toContain('aria-valuetext="70%"');
  });

  it("cor livre fora da paleta: nenhuma amostra escolhida, o círculo da cor livre aceso com ela", () => {
    const html = render({ ...createEmptyScene(), ambiente: { cor: "#123456", intensidade: 0.25 } });
    const group = fieldset(html, "Cor da luz do quarto");
    expect(buttons(group).every(([, state]) => state === "false")).toBe(true);
    expect(group).toMatch(/data-active="true"><label[^>]*>Outra cor<\/label><input [^>]*value="#123456"/);
    expect(html).toContain('aria-valuetext="25%"');
  });
});

describe("texto de apoio da qualidade", () => {
  it("no automático, diz o nível que ele usa neste aparelho", () => {
    expect(
      qualityNote({ preference: "auto", deviceLevel: "high", level: "high", effectsFailed: false }),
    ).toBe("Neste aparelho, o automático usa a Alta.");
  });

  it("com um nível fixo, nada", () => {
    expect(qualityNote({ preference: "medium", deviceLevel: "high", level: "medium", effectsFailed: false })).toBe("");
  });

  it("depois de uma falha dos efeitos, diz que a cena caiu para a Baixa", () => {
    for (const preference of ["auto", "high"] as const) {
      expect(qualityNote({ preference, deviceLevel: "high", level: "low", effectsFailed: true })).toBe(
        "Os efeitos falharam neste navegador; a cena está na Baixa.",
      );
    }
  });
});
