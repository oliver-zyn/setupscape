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

describe("SetupPageShell: a primeira pintura segue a preferência dos painéis", () => {
  it.each([
    ["abertos", "true", "Esconder painéis", "Recolher painel"],
    ["escondidos", "false", "Mostrar painéis", "Abrir painel"],
  ] as const)("painéis %s", (state, expanded, toggleName, handleName) => {
    const html = render(state);
    expect(html.slice(0, html.indexOf(">") + 1)).toContain(`data-panels="${state}"`);

    const toggle = openingTag(html, new RegExp(`aria-label="${toggleName}"`));
    expect(attribute(toggle, "aria-expanded")).toBe(expanded);
    const panel = openingTag(html, new RegExp(`id="${attribute(toggle, "aria-controls")}"`));
    expect(panel).toMatch(/^<aside\b/);

    const handle = openingTag(html, new RegExp(`aria-label="${handleName}"`));
    expect(attribute(handle, "aria-expanded")).toBe(expanded);
    const body = openingTag(html, new RegExp(`id="${attribute(handle, "aria-controls")}"`));
    expect(html.indexOf(body)).toBeGreaterThan(html.indexOf(panel));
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
