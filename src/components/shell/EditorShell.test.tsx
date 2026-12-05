import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createEmptyScene } from "@/lib/scene/schema";
import { SLOT_GROUPS } from "@/lib/scene/slots";
import { SceneStoreProvider } from "@/store/SceneStoreProvider";
import { EditorShell } from "./EditorShell";

/** O HTML do servidor: a primeira pintura, antes de qualquer JavaScript. */
function render(): string {
  return renderToStaticMarkup(
    <SceneStoreProvider scene={createEmptyScene()}>
      <EditorShell
        initialPanels="abertos"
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
      expect(row, group.id).toContain('aria-pressed="false"');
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
