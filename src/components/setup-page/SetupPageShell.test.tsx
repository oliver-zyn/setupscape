import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PartsList } from "@/components/parts/PartsList";
import { ShareCardProvider } from "@/components/share/ShareCardProvider";
import type { PublicProduct } from "@/lib/catalog/api";
import { buildPartsList } from "@/lib/parts/parts-list";
import { createEmptyScene, parseScene } from "@/lib/scene/schema";
import type { PanelsState } from "@/lib/ui/panels";
import { SetupPageShell } from "./SetupPageShell";

const MONITOR: PublicProduct = {
  id: "monitor",
  categoria: "monitor",
  marca: "LG",
  nome: 'LG 27GN950-B UltraGear Gaming Monitor 27" 144Hz 4K',
  specs: { tamanho_pol: 27, resolucao: "3840x2160", taxa_hz: 144 },
  modelo_3d_id: null,
  params_3d: {},
};

function scene() {
  const result = parseScene({
    ...createEmptyScene(),
    itens: [
      { slot: "monitor", produto_id: "monitor", orientacao: "paisagem" },
      { slot: "monitor", produto_id: "monitor", orientacao: "paisagem" },
    ],
  });
  if (!result.ok) throw new Error(result.error);
  return result.scene;
}

/** O HTML do servidor: a primeira pintura, antes de qualquer JavaScript. */
function render(initialPanels: PanelsState): string {
  const setupScene = scene();
  const groups = buildPartsList(setupScene, (id) => (id === MONITOR.id ? MONITOR : undefined));
  return renderToStaticMarkup(
    <ShareCardProvider>
      <SetupPageShell
        initialPanels={initialPanels}
        account={<a href="/entrar">Entrar</a>}
        heading="Meu canto"
        notice={null}
        actions={<button type="button">Copiar link</button>}
        panelTools={null}
        panel={<PartsList groups={groups} />}
        scene={{ slug: "Vitrine002", scene: setupScene, products: [MONITOR], manifest: null }}
      />
    </ShareCardProvider>,
  );
}

/** A tag de abertura do primeiro elemento que casa com o padrão. */
function openingTag(html: string, pattern: RegExp): string {
  const tag = new RegExp(`<[a-z0-9]+\\b[^>]*${pattern.source}[^>]*>`).exec(html)?.[0];
  if (tag === undefined) throw new Error(`nenhuma tag com ${pattern.source}`);
  return tag;
}

function attribute(tag: string, name: string): string | undefined {
  return new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1];
}

/** O trecho entre a abertura de um elemento e o fechamento dele (sem aninhar a mesma tag). */
function element(html: string, tag: string, pattern: RegExp): string {
  const start = html.indexOf(openingTag(html, pattern));
  return html.slice(start, html.indexOf(`</${tag}>`, start) + tag.length + 3);
}

/** Os grupos de rádio (pela legenda) dentro de um trecho. */
function groups(html: string): string[] {
  return [...html.matchAll(/<fieldset\b[^>]*><legend[^>]*>([^<]+)<\/legend>/g)].map((match) => match[1]!);
}

describe("SetupPageShell: a primeira pintura segue a preferência dos painéis", () => {
  it.each([
    ["abertos", "true", "Esconder painéis"],
    ["escondidos", "false", "Mostrar painéis"],
  ] as const)("painel %s no computador; a gaveta do celular sempre recolhida", (state, expanded, toggleName) => {
    const html = render(state);
    const root = html.slice(0, html.indexOf(">") + 1);
    expect(root).toContain(`data-panels="${state}"`);
    expect(root).toContain('data-drawer="recolhida"');

    const toggle = openingTag(html, new RegExp(`aria-label="${toggleName}"`));
    expect(attribute(toggle, "aria-expanded")).toBe(expanded);
    const panel = openingTag(html, new RegExp(`id="${attribute(toggle, "aria-controls")}"`));
    expect(panel).toMatch(/^<aside\b/);

    // A alça tem nome próprio e não segue o cookie do editor.
    const handle = openingTag(html, /aria-label="Peças"/);
    expect(handle).toMatch(/^<button\b/);
    expect(attribute(handle, "aria-expanded")).toBe("false");
    const content = openingTag(html, new RegExp(`id="${attribute(handle, "aria-controls")}"`));
    expect(html.indexOf(content)).toBeGreaterThan(html.indexOf(panel));
    expect(html).not.toMatch(/(Abrir|Recolher) painel/);
  });

  it("o painel tem o nome do título dele, e o título do setup é o h1", () => {
    const html = render("abertos");
    const panel = /<aside\b[^>]*>/.exec(html)?.[0] ?? "";
    const title = openingTag(html, new RegExp(`id="${attribute(panel, "aria-labelledby")}"`));
    expect(title).toMatch(/^<h2\b/);
    expect(html).toMatch(/<h2\b[^>]*>Peças do setup<\/h2>/);
    expect(html).toMatch(/<h1\b[^>]*>Meu canto<\/h1>/);
  });

  it("cabeçalho, palco da cena e rodapé ficam dentro da casca", () => {
    const html = render("abertos");
    for (const part of [/<header\b/, /aria-label="Cena 3D do setup"/, /<footer\b/, /<main\b/]) {
      expect(html, part.source).toMatch(part);
    }
  });
});

describe("SetupPageShell: vista, luz e qualidade fora da cena", () => {
  it.each(["abertos", "escondidos"] as const)(
    "com o painel %s, vista e luz ficam no cabeçalho, antes do tema, com os atalhos",
    (state) => {
      const header = element(render(state), "header", /class="[^"]*header/);
      expect(groups(header)).toEqual(["Vista", "Luz"]);
      expect(header.indexOf("<legend")).toBeLessThan(header.indexOf("Ativar tema escuro"));
      expect(header).toMatch(/aria-keyshortcuts="V"/);
      expect(header).toMatch(/aria-keyshortcuts="L"/);
    },
  );

  it("a qualidade fica no painel, depois da lista; vista e luz também, para a gaveta do celular", () => {
    const panel = element(render("abertos"), "aside", /aria-labelledby="/);
    expect(groups(panel)).toEqual(["Vista", "Luz", "Qualidade"]);
    expect(panel.indexOf(">Vista<")).toBeGreaterThan(panel.indexOf("LG 27GN950-B UltraGear"));
  });

  it("nada vai para o palco no HTML do servidor: nenhum botão nem grupo por cima da cena", () => {
    const stage = element(render("abertos"), "section", /aria-label="Cena 3D do setup"/);
    expect(groups(stage)).toEqual([]);
    expect(stage).not.toMatch(/<(button|input)\b/);
  });

  it("os atalhos anunciam a vista e a luz novas numa região de status, vazia de início", () => {
    expect(render("abertos")).toMatch(/<main\b[^>]*><p role="status" class="[^"]+"><\/p>/);
  });
});

describe("PartsList na página do setup", () => {
  const html = render("abertos");

  it("cada grupo mora na zona de cor de mesmo nome", () => {
    expect(openingTag(html, /data-accent="monitor"/)).toMatch(/^<section\b/);
  });

  it("a linha mostra o nome curto com o 2× e a medida, sem botão nem seta de expansão", () => {
    const row = openingTag(html, /aria-describedby="[^"]*"/);
    expect(row).toMatch(/^<dd\b/);
    expect(row).toContain('tabindex="0"');
    expect(row).not.toContain("title=");
    const label = html.slice(html.indexOf(row), html.indexOf("</dd>", html.indexOf(row)));
    expect(label).toContain("2× </span>LG 27GN950-B UltraGear");
    expect(label).toContain("27&quot;</span>");
    expect(label).not.toContain("<svg");
  });

  it("a dica com o nome completo e as specs descreve a linha (hover e foco)", () => {
    const row = openingTag(html, /aria-describedby="[^"]*"/);
    const tip = openingTag(html, new RegExp(`id="${attribute(row, "aria-describedby")}"`));
    expect(tip).toMatch(/^<dd\b/);
    expect(tip).toContain('role="tooltip"');
    const content = html.slice(html.indexOf(tip), html.indexOf("</dd>", html.indexOf(tip)));
    expect(content).toContain("LG 27GN950-B UltraGear Gaming Monitor 27&quot; 144Hz 4K");
    expect(content).toContain('aria-label="Especificações"');
    expect(html).toMatch(/<dt\b[^>]*>Monitor<\/dt>/);
  });
});
