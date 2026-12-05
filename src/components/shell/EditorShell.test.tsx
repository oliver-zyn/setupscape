import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createEmptyScene } from "@/lib/scene/schema";
import { SLOT_GROUPS } from "@/lib/scene/slots";
import type { PanelsState } from "@/lib/ui/panels";
import { SceneStoreProvider } from "@/store/SceneStoreProvider";
import { EditorShell } from "./EditorShell";

/** O HTML do servidor: a primeira pintura, antes de qualquer JavaScript. */
function render(initialPanels: PanelsState = "abertos"): string {
  return renderToStaticMarkup(
    <SceneStoreProvider scene={createEmptyScene()}>
      <EditorShell
        initialPanels={initialPanels}
        baseStatus="none"
        account={<a href="/entrar">Entrar</a>}
        manifest={null}
        signedIn={false}
      />
    </SceneStoreProvider>,
  );
}

/** A tag de abertura do primeiro elemento que casa com o padrão. */
function openingTag(html: string, pattern: RegExp): string {
  const tag = new RegExp(`<[a-z0-9]+\\b[^>]*${pattern.source}[^>]*>`).exec(html)?.[0];
  if (tag === undefined) {
    throw new Error(`nenhuma tag com ${pattern.source}`);
  }
  return tag;
}

describe("EditorShell e a luz por zona", () => {
  const html = render();
  const root = html.slice(0, html.indexOf(">") + 1);

  it("a casca começa na zona neutra, sem a troca direta (a qualidade só se sabe no navegador)", () => {
    expect(root).toMatch(/^<div\b/);
    expect(root).toContain('data-accent="neutro"');
    expect(root).not.toContain("data-movimento");
  });

  it("a zona da casca chega ao cabeçalho, ao popover de salvar e aos dois painéis", () => {
    // Entre a tag da raiz e o fim dela (depois, só o script de formulário do React).
    const inside = html.slice(root.length, html.lastIndexOf("</div>"));
    for (const part of [
      /<header\b/,
      /role="dialog"[^>]*aria-labelledby/,
      /aria-label="Painel do setup"/,
      /aria-label="Cena"/,
      /<footer\b/,
    ]) {
      expect(inside, part.source).toMatch(part);
    }
  });

  it("cada linha de grupo mora na zona do próprio grupo, fechada", () => {
    for (const group of SLOT_GROUPS) {
      const row = openingTag(html, new RegExp(`data-accent="${group.id}"`));
      expect(row, group.id).toMatch(/^<button\b/);
      expect(row, group.id).toContain('aria-expanded="false"');
    }
  });

  it("o rótulo do painel da cena mora no ambiente, com o ponto vazio", () => {
    const title = openingTag(html, /data-accent="ambiente"/);
    expect(title).toMatch(/^<h2\b/);
    const label = html.slice(html.indexOf(title), html.indexOf("</h2>", html.indexOf(title)));
    expect(label).toContain('data-cheio="false"');
    expect(label).toContain("Cena");
  });

  it("a coluna do seletor de peça fica entre o painel de peças e o da cena, vazia na primeira pintura", () => {
    const left = html.indexOf('aria-label="Painel do setup"');
    const right = html.indexOf('aria-label="Cena"');
    const between = html.slice(html.indexOf("</aside>", left), right);
    expect(between).toMatch(/<\/aside><div id="[^"]+" class="[^"]+"><\/div><aside\b/);
  });
});

/** O trecho entre a abertura de um elemento e o fechamento dele (sem aninhar a mesma tag). */
function element(html: string, tag: string, attribute: RegExp): string {
  const start = html.indexOf(openingTag(html, attribute));
  return html.slice(start, html.indexOf(`</${tag}>`, start) + tag.length + 3);
}

/** Os grupos de rádio (pela legenda) dentro de um trecho. */
function groups(html: string): string[] {
  return [...html.matchAll(/<fieldset\b[^>]*><legend[^>]*>([^<]+)<\/legend>/g)].map((match) => match[1]!);
}

describe("EditorShell e os controles da cena", () => {
  it("com os painéis à mostra, vista, luz e qualidade ficam no painel da cena, e o cabeçalho não tem nenhum", () => {
    const html = render("abertos");
    expect(groups(element(html, "header", /class="[^"]*header/))).toEqual([]);
    expect(groups(element(html, "aside", /aria-label="Cena"/))).toEqual(
      expect.arrayContaining(["Vista", "Luz", "Qualidade"]),
    );
  });

  it("com os painéis escondidos, vista e luz vão ao cabeçalho, antes do tema; a qualidade fica só no painel", () => {
    const html = render("escondidos");
    const header = element(html, "header", /class="[^"]*header/);
    expect(groups(header)).toEqual(["Vista", "Luz"]);
    expect(header.indexOf("<legend")).toBeLessThan(header.indexOf("Ativar tema escuro"));
    expect(header).toMatch(/aria-keyshortcuts="V"/);
    expect(header).toMatch(/aria-keyshortcuts="L"/);
    expect(groups(element(html, "aside", /aria-label="Cena"/))).toContain("Qualidade");
  });

  it("nada da cena vai para o palco no HTML do servidor: só o aviso de carregando", () => {
    const stage = element(render(), "section", /aria-label="Cena 3D do setup"/);
    expect(groups(stage)).toEqual([]);
    expect(stage).not.toMatch(/<(button|input)\b/);
  });

  it("cada aba da gaveta aponta para o conteúdo do painel dela, dentro do aside", () => {
    const html = render();
    for (const [tab, aside] of [
      ["Peças", "Painel do setup"],
      ["Cena", "Cena"],
    ] as const) {
      const button = new RegExp(
        `<button id="([^"]+)" type="button" role="tab"[^>]*aria-controls="([^"]+)"[^>]*>${tab}</button>`,
      ).exec(html);
      expect(button, tab).not.toBeNull();
      const content = openingTag(html, new RegExp(`id="${button![2]}"`));
      const asideStart = html.indexOf(openingTag(html, new RegExp(`aria-label="${aside}"`)));
      const asideEnd = html.indexOf("</aside>", asideStart);
      const at = html.indexOf(content);
      expect(at > asideStart && at < asideEnd, tab).toBe(true);
      // No servidor vale o computador, sem abas: o conteúdo só vira tabpanel na gaveta.
      expect(content, tab).not.toContain("tabpanel");
    }
  });

  it("os atalhos anunciam a vista e a luz novas numa região de status, vazia de início", () => {
    expect(render()).toMatch(/<h1\b[^>]*>[^<]+<\/h1><p role="status" class="[^"]+"><\/p>/);
  });
});
