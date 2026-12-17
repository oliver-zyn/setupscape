import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import type { DeskModelId } from "@/lib/scene/desks";
import type { MonitorFormat } from "@/lib/pieces/options";
import { createEmptyScene, type Scene, type SceneItem } from "@/lib/scene/schema";
import type { MonitorOrientation } from "@/lib/scene/slots";
import { SceneStoreProvider } from "@/store/SceneStoreProvider";
import { ModelManifestContext } from "./manifest-context";
import { MonitorCards } from "./MonitorCards";

const MANIFEST: ModelManifest = (() => {
  const file = path.join(process.cwd(), "public", "models", "manifest.json");
  const result = parseModelManifest(JSON.parse(readFileSync(file, "utf8")) as unknown);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
})();

const SECOND_HIDDEN =
  "Não cabe ao lado do Monitor 1 nesta mesa e não aparece na cena. Troque o formato, o tamanho ou a orientação de um dos monitores, ou a mesa, ou remova este.";

/** Um monitor da cena pelo formato e pelas polegadas. */
const at = (
  formato: MonitorFormat,
  tamanho: number,
  orientacao: MonitorOrientation = "paisagem",
): SceneItem => ({ slot: "monitor", formato, tamanho, orientacao });

const flat27 = (orientacao: MonitorOrientation = "paisagem") => at("plano", 27, orientacao);

function sceneOn(desk: DeskModelId, ...itens: SceneItem[]): Scene {
  const empty = createEmptyScene();
  return { ...empty, mesa: { ...empty.mesa, modelo: desk }, itens };
}

function renderScene(scene: Scene): string {
  return renderToStaticMarkup(
    <ModelManifestContext.Provider value={MANIFEST}>
      <SceneStoreProvider scene={scene}>
        <MonitorCards />
      </SceneStoreProvider>
    </ModelManifestContext.Provider>,
  );
}

function render(desk: DeskModelId, ...itens: SceneItem[]): string {
  return renderScene(sceneOn(desk, ...itens));
}

/** O `<section>` do cartão "Monitor 2" e o resto do HTML a partir dele. */
function secondCard(html: string): string {
  const start = html.lastIndexOf("<section", html.indexOf(">Monitor 2</h3>"));
  return html.slice(start);
}

function addSecondButton(html: string): string | undefined {
  return /<button\b[^>]*>Adicionar segundo monitor<\/button>/.exec(html)?.[0];
}

function radio(html: string, value: string): string[] {
  return [...html.matchAll(/<input\b[^>]*>/g)]
    .map(([tag]) => tag)
    .filter((tag) => tag.includes(`value="${value}"`));
}

describe("MonitorCards", () => {
  it("sem monitor: nem o botão do segundo nem a orientação", () => {
    const html = render("desk_120");
    expect(addSecondButton(html)).toBeUndefined();
    expect(html).not.toContain("Orientação");
  });

  it("com um 27\": \"Adicionar segundo monitor\" livre, sem motivo", () => {
    const html = render("desk_120", flat27());
    const button = addSecondButton(html);
    expect(button).toBeDefined();
    expect(button).not.toContain("aria-disabled");
    expect(html).not.toContain("não cabe ao lado nesta mesa");
  });

  it.each(["desk_120", "desk_160", "desk_l"] as const)(
    "com um 49\" na %s: o botão fica bloqueado, apontando o motivo em texto",
    (desk) => {
      const html = render(desk, at("superwide_curvo", 49));
      const button = addSecondButton(html) ?? "";
      expect(button).toContain('aria-disabled="true"');
      const describedBy = /aria-describedby="([^"]+)"/.exec(button)?.[1];
      expect(describedBy).toBeDefined();
      expect(html).toMatch(
        new RegExp(`<p id="${describedBy}"[^>]*>Um segundo monitor igual não cabe ao lado nesta mesa\.</p>`),
      );
    },
  );

  it("com dois: os cartões viram Monitor 1 e Monitor 2, e o botão some", () => {
    const html = render("desk_160", flat27(), flat27("retrato"));
    expect(addSecondButton(html)).toBeUndefined();
    expect(html).toContain("Remover segundo monitor");
    expect(html).toContain("do monitor 1");
    expect(html).toContain("do monitor 2");
    expect(radio(html, "retrato").filter((tag) => /\schecked/.test(tag))).toHaveLength(1);
  });

  it("par que deixou de caber (desk_140 para desk_120): o Monitor 2 avisa, ligado ao cartão", () => {
    const wide = at("ultrawide_curvo", 38);
    expect(secondCard(render("desk_140", wide, wide))).not.toContain(SECOND_HIDDEN);
    const card = secondCard(render("desk_120", wide, wide));
    const section = /^<section [^>]*>/.exec(card)?.[0] ?? "";
    const describedBy = /aria-describedby="([^"]+)"/.exec(section)?.[1];
    expect(describedBy).toBeDefined();
    expect(card).toMatch(new RegExp(`<p id="${describedBy}" class="[^"]*">${SECOND_HIDDEN}</p>`));
    expect(card).toContain("Remover segundo monitor");
  });

  it("cena gravada com 2× 49\": o Monitor 2 avisa que não aparece na cena", () => {
    const html = render("desk_160", at("superwide_curvo", 49), at("superwide_curvo", 49));
    expect(html).toContain(">Monitor 1</h3>");
    expect(secondCard(html)).toContain(SECOND_HIDDEN);
  });

  it("ultrawide: Retrato bloqueado (aria-disabled, ainda focável), com o motivo ligado", () => {
    const html = render("desk_120", at("ultrawide_plano", 34));
    const [portrait] = radio(html, "retrato");
    expect(portrait).toContain('aria-disabled="true"');
    expect(portrait).not.toMatch(/\sdisabled/);
    const describedBy = /aria-describedby="([^"]+)"/.exec(portrait ?? "")?.[1];
    expect(describedBy).toBeDefined();
    expect(html).toMatch(new RegExp(`<p id="${describedBy}"[^>]*>Monitor ultrawide não fica em retrato\.</p>`));
  });

  it("curvo: Retrato bloqueado com o motivo do curvo; o ultrawide curvo fica com o do ultrawide", () => {
    const curved = render("desk_120", at("curvo", 27));
    expect(radio(curved, "retrato")[0]).toContain('aria-disabled="true"');
    expect(curved).toContain(">Monitor curvo não fica em retrato.</p>");
    const wide = render("desk_120", at("ultrawide_curvo", 34));
    expect(wide).toContain(">Monitor ultrawide não fica em retrato.</p>");
    expect(wide).not.toContain(">Monitor curvo não fica em retrato.</p>");
  });

  it("um plano sozinho pode ir para retrato", () => {
    const html = render("desk_120", flat27());
    const [portrait] = radio(html, "retrato");
    expect(portrait).not.toMatch(/\sdisabled/);
    expect(portrait).not.toContain("aria-disabled");
  });
});

describe("formato e tamanho do monitor", () => {
  /** O grupo de rádios com a legenda dada, do HTML. */
  function group(html: string, legend: string): string {
    const start = html.lastIndexOf("<fieldset", html.indexOf(`>${legend}<`));
    return html.slice(start, html.indexOf("</fieldset>", start));
  }

  function checked(fieldset: string): string[] {
    return [...fieldset.matchAll(/<input [^>]*>/g)]
      .map(([tag]) => tag)
      .filter((tag) => tag.includes(" checked"))
      .map((tag) => /value="([^"]+)"/.exec(tag)?.[1] ?? "");
  }

  it("o Formato lista os cinco, com o da cena marcado", () => {
    const formats = group(render("desk_160", at("curvo", 32)), "Formato");
    for (const label of ["Plano", "Curvo", "Ultrawide plano", "Ultrawide curvo", "Superwide curvo"]) {
      expect(formats).toContain(`/>${label}</label>`);
    }
    expect(checked(formats)).toEqual(["curvo"]);
  });

  it("o Tamanho lista as polegadas do formato, na mono, com a da cena marcada", () => {
    const sizes = group(render("desk_120", at("ultrawide_plano", 29)), "Tamanho");
    expect(radio(sizes, "29")).toHaveLength(1);
    expect(radio(sizes, "34")).toHaveLength(1);
    expect(radio(sizes, "27")).toHaveLength(0);
    expect(sizes).toMatch(/<span class="[^"]*">34&quot;<\/span><\/label>/);
    expect(checked(sizes)).toEqual(["29"]);
  });

  it("o superwide tem um tamanho só: sem o grupo Tamanho", () => {
    expect(render("desk_160", at("superwide_curvo", 49))).not.toContain(">Tamanho<");
  });

  it("com dois monitores, o formato que não cabe ao lado fica bloqueado, com o motivo ligado", () => {
    const html = render("desk_140", at("ultrawide_curvo", 38), at("ultrawide_curvo", 38));
    const formats = group(html, "Formato");
    const [superwide] = radio(formats, "superwide_curvo");
    expect(superwide).toContain('aria-disabled="true"');
    const describedBy = /aria-describedby="([^"]+)"/.exec(superwide ?? "")?.[1];
    expect(formats).toMatch(
      new RegExp(`<p id="${describedBy}"[^>]*>Maior do que cabe ao lado do outro monitor nesta mesa\\.</p>`),
    );
    expect(radio(formats, "plano")[0]).not.toContain("aria-disabled");
  });
});

describe("suporte do monitor (T82)", () => {
  /** O grupo "Suporte do monitor" e os rádios dele, do HTML. */
  function standGroup(html: string): { group: string; checked: string[] } {
    const start = html.lastIndexOf("<fieldset", html.indexOf(">Suporte<"));
    const group = html.slice(start, html.indexOf("</fieldset>", start));
    const checked = [...group.matchAll(/<input [^>]*>/g)]
      .map(([tag]) => tag)
      .filter((tag) => tag.includes(" checked"))
      .map((tag) => /value="([^"]+)"/.exec(tag)?.[1] ?? "");
    return { group, checked };
  }

  it("sem monitor, não aparece", () => {
    expect(render("desk_120")).not.toContain(">Suporte<");
  });

  it("um grupo só, com o nome \"Suporte do monitor\" e Pé marcado na cena antiga", () => {
    const html = render("desk_120", flat27());
    expect(html.match(/>Suporte</g)).toHaveLength(1);
    const { group, checked } = standGroup(html);
    expect(group).toContain('Suporte<span class="visually-hidden"> do monitor</span>');
    expect(group).toContain(">Pé</label>");
    expect(group).toContain(">Braço</label>");
    expect(checked).toEqual(["pe"]);
  });

  it("com o braço, Braço marcado; com dois monitores, um grupo só, que avisa valer para os dois", () => {
    const one = render("desk_120", { ...flat27(), suporte: "braco" } as SceneItem);
    expect(standGroup(one).checked).toEqual(["braco"]);
    const two = render("desk_160", { ...flat27(), suporte: "braco" } as SceneItem, { ...flat27("retrato"), suporte: "braco" } as SceneItem);
    expect(two.match(/>Suporte</g)).toHaveLength(1);
    const { group, checked } = standGroup(two);
    expect(checked).toEqual(["braco"]);
    const hint = /aria-describedby="([^"]+)"/.exec(group)?.[1];
    expect(two).toMatch(new RegExp(`<p id="${hint}"[^>]*>Vale para os dois monitores\.</p>`));
  });
});

describe("tela do monitor (T88)", () => {
  /** Os grupos de rádio da tela, cada um com o nome para o leitor e o valor marcado. */
  function screenGroups(html: string): { name: string; checked: string[]; group: string }[] {
    return [...html.matchAll(/<fieldset\b[\s\S]*?<\/fieldset>/g)]
      .map(([group]) => group)
      .filter((group) => group.includes(">Tela<"))
      .map((group) => ({
        group,
        name: /Tela<span class="visually-hidden">([^<]+)<\/span>/.exec(group)?.[1] ?? "",
        checked: [...group.matchAll(/<input [^>]*>/g)]
          .map(([tag]) => tag)
          .filter((tag) => tag.includes(" checked"))
          .map((tag) => /value="([^"]+)"/.exec(tag)?.[1] ?? ""),
      }));
  }

  it("um monitor: o grupo \"Tela do monitor\" com Padrão e os cinco temas, miniaturas decorativas", () => {
    const [screen, ...rest] = screenGroups(render("desk_120", flat27()));
    expect(rest).toHaveLength(0);
    expect(screen?.name).toBe(" do monitor");
    expect(screen?.checked).toEqual(["padrao"]);
    for (const label of ["Padrão", "Floresta", "Galáxia", "Abstrato", "Escuro", "Jogo"]) {
      expect(screen?.group).toContain(`aria-hidden="true"></canvas>${label}</label>`);
    }
  });

  it("dois monitores: um grupo por cartão, cada um com o seu papel marcado", () => {
    const html = render(
      "desk_160",
      { ...flat27(), papel_de_parede: "floresta" } as SceneItem,
      { ...flat27("retrato"), papel_de_parede: "galaxia" } as SceneItem,
    );
    expect(screenGroups(html).map(({ name, checked }) => [name, checked])).toEqual([
      [" do monitor 1", ["floresta"]],
      [" do monitor 2", ["galaxia"]],
    ]);
  });
});
