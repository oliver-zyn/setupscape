import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createEmptyScene } from "@/lib/scene/schema";
import { SceneStoreProvider } from "@/store/SceneStoreProvider";
import { ScenePanel } from "./ScenePanel";
import { qualityNote } from "./SceneSettings";

/** O HTML do servidor: as preferências do navegador ainda não chegaram (valem os padrões). */
function render(): string {
  return renderToStaticMarkup(
    <SceneStoreProvider scene={createEmptyScene()}>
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
    const sections = labels.filter((label) => !/^legend:(Modelo da mesa|Cor da estrutura|Parede)$/.test(label));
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
    expect(html).toMatch(/<section [^>]*aria-labelledby="([^"]+)"><h3 id="\1"[^>]*>Quarto<\/h3>.*Parede.*<\/section>/);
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
