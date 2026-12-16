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
      (label) =>
        !/^legend:(Modelo da mesa|Cor da estrutura|Parede|Cor da luz do quarto|Fitas de LED|Cor das fitas|Prateleira|Decoração)$/.test(label),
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

describe("fitas de LED no painel", () => {
  const withMonitor = (fitas?: Scene["fitas"]): Scene => ({
    ...createEmptyScene(),
    ...(fitas ? { fitas } : {}),
    itens: [{ slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" }],
  });

  /** Os interruptores do grupo: rótulo, ligado e os atributos do `input`. */
  function switches(group: string): { label: string; checked: boolean; attributes: string }[] {
    return [...group.matchAll(/<input type="checkbox" role="switch"([^>]*)\/><span[^>]*aria-hidden="true"><\/span>([^<]+)<\/label>/g)].map(
      ([, attributes = "", label = ""]) => ({ label, checked: attributes.includes('checked=""'), attributes }),
    );
  }

  it("vem depois da cor da luz do quarto, na seção QUARTO, com os interruptores apagados", () => {
    const html = render(withMonitor());
    expect(html).toMatch(/>Quarto<\/h3>.*Cor da luz do quarto.*<legend[^>]*>Fitas de LED<\/legend>.*<\/section>/);
    const group = fieldset(html, "Fitas de LED");
    const all = switches(group);
    expect(all.map(({ label, checked }) => [label, checked])).toEqual([
      ["Sob a mesa", false],
      ["Atrás do monitor", false],
      ["Na prateleira", false],
    ]);
    expect(all.slice(0, 2).map(({ attributes }) => attributes).join("")).not.toContain("aria-disabled");
    expect(html).not.toContain("Cor das fitas");
  });

  it("sem prateleira, \"Na prateleira\" fica bloqueado com o motivo; com ela, liga", () => {
    const blocked = switches(fieldset(render(withMonitor()), "Fitas de LED"))[2];
    expect(blocked?.attributes).toContain('aria-disabled="true"');
    const reasonId = /aria-describedby="([^"]+)"/.exec(blocked?.attributes ?? "")?.[1];
    const group = fieldset(render(withMonitor()), "Fitas de LED");
    expect(group).toMatch(new RegExp(`<p id="${reasonId}"[^>]*>Sem prateleira na cena: ponha a prateleira para acender a fita na borda dela.</p>`));
    const free = switches(fieldset(render({ ...withMonitor({ prateleira: true }), prateleira: {} }), "Fitas de LED"))[2];
    expect(free).toMatchObject({ label: "Na prateleira", checked: true });
    expect(free?.attributes).not.toContain("aria-disabled");
  });

  it("sem monitor, \"Atrás do monitor\" fica bloqueado com o motivo ligado a ele, e \"Sob a mesa\" não", () => {
    const group = fieldset(render(), "Fitas de LED");
    const [desk, monitor] = switches(group);
    expect(desk?.attributes).not.toContain("aria-disabled");
    expect(monitor?.attributes).toContain('aria-disabled="true"');
    const reasonId = /aria-describedby="([^"]+)"/.exec(monitor?.attributes ?? "")?.[1];
    expect(group).toContain(`<p id="${reasonId}"`);
    expect(group).toContain("Sem monitor na cena: escolha um monitor para acender a fita atrás dele.");
  });

  it("acesa atrás do monitor que saiu da cena, ainda apaga (sem bloqueio) e avisa que não aparece", () => {
    const scene: Scene = { ...createEmptyScene(), fitas: { monitor: true } };
    const group = fieldset(render(scene), "Fitas de LED");
    const [, monitor] = switches(group);
    expect(monitor?.checked).toBe(true);
    expect(monitor?.attributes).not.toContain("aria-disabled");
    const noteId = /aria-describedby="([^"]+)"/.exec(monitor?.attributes ?? "")?.[1];
    expect(group).toContain(`<p id="${noteId}"`);
    expect(group).toContain("Sem monitor na cena: esta fita não aparece.");
  });

  it("com fita acesa, a cor das fitas segue a luz do quarto até escolher outra", () => {
    const html = render(withMonitor({ mesa: true }));
    expect(switches(fieldset(html, "Fitas de LED")).map(({ checked }) => checked)).toEqual([true, false, false]);
    const color = fieldset(html, "Cor das fitas");
    expect(color).toMatch(/<button type="button"[^>]*aria-pressed="true"[^>]*>Seguir a luz do quarto<\/button>/);
    expect(color).toContain('aria-label="Roxo"');
  });

  it("com cor própria, a amostra dela fica escolhida", () => {
    const color = fieldset(render(withMonitor({ monitor: true, cor: "#ff4fa8" })), "Cor das fitas");
    expect(color).toMatch(/aria-pressed="true" aria-label="Rosa"/);
    expect(color).toMatch(/aria-pressed="false"[^>]*>Seguir a luz do quarto/);
  });
});

describe("prateleira no painel", () => {
  /** Da legenda "Prateleira" ao fim da seção QUARTO (o grupo tem as cores dentro). */
  function shelfGroup(scene: Scene): string {
    const html = render(scene);
    const start = html.indexOf(">Prateleira</legend>");
    if (start < 0) throw new Error("sem o grupo Prateleira");
    return html.slice(start, html.indexOf("</section>", start));
  }
  const withShelf = (prateleira: NonNullable<Scene["prateleira"]>): Scene => ({ ...createEmptyScene(), prateleira });

  it("vem depois das fitas, com o interruptor apagado e livre numa parede vazia, sem cores nem painel", () => {
    const html = render();
    expect(html).toMatch(/<legend[^>]*>Fitas de LED<\/legend>.*<legend[^>]*>Prateleira<\/legend>.*<\/section>/);
    const group = shelfGroup(createEmptyScene());
    expect(group).toMatch(/<input type="checkbox" role="switch"\/><span[^>]*><\/span>Prateleira na parede<\/label>/);
    expect(group).not.toContain("aria-disabled");
    expect(group).not.toContain("Cor da prateleira");
    expect(group).not.toContain("Painel hexagonal de LED");
  });

  it("com a prateleira, mostra a cor dela e o interruptor do painel, apagado", () => {
    const group = shelfGroup(withShelf({}));
    expect(group).toMatch(/role="switch" checked=""[^>]*\/><span[^>]*><\/span>Prateleira na parede/);
    expect(group).toContain(">Cor da prateleira</legend>");
    expect(group).toMatch(/role="switch"\/><span[^>]*><\/span>Painel hexagonal de LED/);
    expect(group).not.toContain("Cor do painel");
  });

  it("com o painel, a cor dele segue a luz do quarto até escolher outra", () => {
    expect(shelfGroup(withShelf({ painel: true }))).toMatch(
      /Cor do painel<\/legend>.*aria-pressed="true"[^>]*>Seguir a luz do quarto</,
    );
    const own = shelfGroup(withShelf({ painel: true, cor_painel: "#ff4fa8" }));
    expect(own).toMatch(/aria-pressed="true" aria-label="Rosa"/);
    expect(own).toMatch(/aria-pressed="false"[^>]*>Seguir a luz do quarto/);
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
