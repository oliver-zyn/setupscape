import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PublicProduct } from "@/lib/catalog/api";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import type { DeskModelId } from "@/lib/scene/desks";
import { createEmptyScene, parseScene, type Scene, type SceneItem } from "@/lib/scene/schema";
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

function monitor(id: string, escala?: { x: number; y: number }, modelo = "monitor_27_flat"): PublicProduct {
  return {
    id,
    categoria: "monitor",
    nome: `Monitor ${id}`,
    marca: "Marca",
    specs: {},
    modelo_3d_id: modelo,
    params_3d: escala ? { escala } : {},
  };
}

const PRODUCTS = [
  monitor("m27"),
  monitor("m34", { x: 1.33, y: 0.99 }),
  monitor("m43", { x: 1.59, y: 1.59 }),
  monitor("m49", { x: 2, y: 1 }),
  monitor("m27c", undefined, "monitor_27_curved"),
  monitor("m34c", undefined, "monitor_ultrawide_curved"),
];

const SECOND_HIDDEN =
  "Não cabe ao lado do Monitor 1 nesta mesa e não aparece na cena. Troque um dos monitores, a orientação ou a mesa, ou remova este.";

const at = (produto_id: string, orientacao: MonitorOrientation = "paisagem"): SceneItem => ({
  slot: "monitor",
  produto_id,
  orientacao,
});

function sceneOn(desk: DeskModelId, ...itens: SceneItem[]): Scene {
  const empty = createEmptyScene();
  return { ...empty, mesa: { ...empty.mesa, modelo: desk }, itens };
}

function renderScene(scene: Scene, products: PublicProduct[] = PRODUCTS): string {
  return renderToStaticMarkup(
    <ModelManifestContext.Provider value={MANIFEST}>
      <SceneStoreProvider scene={scene} products={products}>
        <MonitorCards productsLoading={products.length === 0} />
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

function radio(html: string, value: MonitorOrientation): string[] {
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
    const html = render("desk_120", at("m27"));
    const button = addSecondButton(html);
    expect(button).toBeDefined();
    expect(button).not.toContain("aria-disabled");
    expect(html).not.toContain("não cabe ao lado nesta mesa");
  });

  it.each(["desk_120", "desk_160", "desk_l"] as const)(
    "com um 49\" na %s: o botão fica bloqueado, apontando o motivo em texto",
    (desk) => {
      const html = render(desk, at("m49"));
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
    const html = render("desk_160", at("m27"), at("m27", "retrato"));
    expect(addSecondButton(html)).toBeUndefined();
    expect(html).toContain("Remover segundo monitor");
    expect(html).toContain("do monitor 1");
    expect(html).toContain("do monitor 2");
    expect(radio(html, "retrato").filter((tag) => /\schecked/.test(tag))).toHaveLength(1);
  });

  it("par que deixou de caber (desk_160 para desk_140): o Monitor 2 avisa, ligado ao cartão", () => {
    expect(secondCard(render("desk_160", at("m43"), at("m43")))).not.toContain(SECOND_HIDDEN);
    const card = secondCard(render("desk_140", at("m43"), at("m43")));
    const section = /^<section [^>]*>/.exec(card)?.[0] ?? "";
    const describedBy = /aria-describedby="([^"]+)"/.exec(section)?.[1];
    expect(describedBy).toBeDefined();
    expect(card).toMatch(new RegExp(`<p id="${describedBy}" class="[^"]*">${SECOND_HIDDEN}</p>`));
    expect(card).toContain("Remover segundo monitor");
  });

  it("link da versão 1 com 2× 49\": o Monitor 2 avisa que não aparece na cena", () => {
    const empty = createEmptyScene();
    const result = parseScene({
      ...empty,
      versao: 1,
      mesa: { ...empty.mesa, modelo: "desk_160" },
      itens: [{ slot: "monitor", produto_id: "m49", quantidade: 2 }],
    });
    if (!result.ok) throw new Error(result.error);
    const html = renderScene(result.scene);
    expect(html).toContain(">Monitor 1</h3>");
    expect(secondCard(html)).toContain(SECOND_HIDDEN);
  });

  it("com as peças ainda carregando: o botão espera bloqueado, sem motivo nem aviso", () => {
    const one = renderScene(sceneOn("desk_120", at("m27")), []);
    expect(addSecondButton(one)).toContain('aria-disabled="true"');
    expect(addSecondButton(one)).not.toContain("aria-describedby");
    expect(one).not.toContain("não cabe");
    const pair = renderScene(sceneOn("desk_140", at("m43"), at("m43")), []);
    expect(pair).not.toContain(SECOND_HIDDEN);
  });

  it("ultrawide: Retrato bloqueado (aria-disabled, ainda focável), com o motivo ligado", () => {
    const html = render("desk_120", at("m34"));
    const [portrait] = radio(html, "retrato");
    expect(portrait).toContain('aria-disabled="true"');
    expect(portrait).not.toMatch(/\sdisabled/);
    const describedBy = /aria-describedby="([^"]+)"/.exec(portrait ?? "")?.[1];
    expect(describedBy).toBeDefined();
    expect(html).toMatch(new RegExp(`<p id="${describedBy}"[^>]*>Monitor ultrawide não fica em retrato\.</p>`));
  });

  it("curvo: Retrato bloqueado com o motivo do curvo; o ultrawide curvo fica com o do ultrawide", () => {
    const curved = render("desk_120", at("m27c"));
    expect(radio(curved, "retrato")[0]).toContain('aria-disabled="true"');
    expect(curved).toContain(">Monitor curvo não fica em retrato.</p>");
    const wide = render("desk_120", at("m34c"));
    expect(wide).toContain(">Monitor ultrawide não fica em retrato.</p>");
    expect(wide).not.toContain("curvo");
  });

  it("um 16:9 sozinho pode ir para retrato", () => {
    const html = render("desk_120", at("m27"));
    const [portrait] = radio(html, "retrato");
    expect(portrait).not.toMatch(/\sdisabled/);
    expect(portrait).not.toContain("aria-disabled");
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
    const html = render("desk_120", at("m27"));
    expect(html.match(/>Suporte</g)).toHaveLength(1);
    const { group, checked } = standGroup(html);
    expect(group).toContain('Suporte<span class="visually-hidden"> do monitor</span>');
    expect(group).toContain(">Pé</label>");
    expect(group).toContain(">Braço</label>");
    expect(checked).toEqual(["pe"]);
  });

  it("com o braço, Braço marcado; com dois monitores, um grupo só, que avisa valer para os dois", () => {
    const one = render("desk_120", { ...at("m27"), suporte: "braco" } as SceneItem);
    expect(standGroup(one).checked).toEqual(["braco"]);
    const two = render("desk_160", { ...at("m27"), suporte: "braco" } as SceneItem, { ...at("m27", "retrato"), suporte: "braco" } as SceneItem);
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
    const [screen, ...rest] = screenGroups(render("desk_120", at("m27")));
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
      { ...at("m27"), papel_de_parede: "floresta" } as SceneItem,
      { ...at("m27", "retrato"), papel_de_parede: "galaxia" } as SceneItem,
    );
    expect(screenGroups(html).map(({ name, checked }) => [name, checked])).toEqual([
      [" do monitor 1", ["floresta"]],
      [" do monitor 2", ["galaxia"]],
    ]);
  });
});
