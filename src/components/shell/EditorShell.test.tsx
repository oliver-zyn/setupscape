import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EDITOR_GROUPS } from "@/lib/editor/groups";
import { createEmptyScene, type Scene } from "@/lib/scene/schema";
import { SceneStoreProvider } from "@/store/SceneStoreProvider";
import { EditorShell } from "./EditorShell";

/** O HTML do servidor: a primeira pintura, antes de qualquer JavaScript. */
function render(scene: Scene = createEmptyScene()): string {
  return renderToStaticMarkup(
    <SceneStoreProvider scene={scene}>
      <EditorShell
        baseStatus="none"
        account={<a href="/entrar">Entrar</a>}
        manifest={null}
        signedIn={false}
        galleryOnArrival={false}
      />
    </SceneStoreProvider>,
  );
}

/** A tag de abertura do primeiro elemento que casa com o padrão. */
function openingTag(html: string, pattern: RegExp): string {
  const tag = new RegExp(`<[a-z0-9]+\\b[^>]*${pattern.source}[^>]*>`).exec(html)?.[0];
  if (tag === undefined) throw new Error(`nenhuma tag com ${pattern.source}`);
  return tag;
}

/** O trecho entre a abertura de um elemento e o fechamento dele (sem aninhar a mesma tag). */
function element(html: string, tag: string, attribute: RegExp): string {
  const start = html.indexOf(openingTag(html, attribute));
  return html.slice(start, html.indexOf(`</${tag}>`, start) + tag.length + 3);
}

/** Os botões de alternância de um grupo da barra da câmera: nome e se está apertado. */
function toggles(html: string, group: string): [string, boolean][] {
  const start = html.indexOf(openingTag(html, new RegExp(`aria-label="${group}"`)));
  const end = html.indexOf("</div>", start);
  return [...html.slice(start, end).matchAll(/<button\b([^>]*)>(.*?)<\/button>/g)].map((match) => {
    const label = /aria-label="([^"]+)"/.exec(match[1]!)?.[1] ?? match[2]!.replace(/<[^>]+>/g, "");
    return [label, /aria-pressed="true"/.test(match[1]!)];
  });
}

const WITH_PC: Scene = {
  ...createEmptyScene(),
  itens: [{ slot: "pc", tamanho: "medio" }],
};

describe("EditorShell: a primeira pintura", () => {
  const html = render();
  const root = html.slice(0, html.indexOf(">") + 1);

  it("começa com o cartão fechado, a interface à mostra e a zona neutra", () => {
    expect(root).toMatch(/^<div\b/);
    expect(root).toContain('data-card="fechado"');
    expect(root).toContain('data-view="editar"');
    expect(root).toContain('data-accent="neutro"');
    // A qualidade só se sabe no navegador.
    expect(root).not.toContain("data-movimento");
  });

  it("o cabeçalho tem Setups prontos, Visualizar (com o atalho), Ajustes, tema, conta e salvar, nessa ordem", () => {
    const header = element(html, "header", /class="[^"]*header/);
    const order = [
      "Setups prontos",
      "Visualizar",
      'aria-label="Ajustes"',
      "Ativar tema escuro",
      ">Entrar<",
      "Salvar",
    ].map((part) => header.indexOf(part));
    expect(order.every((at) => at >= 0), String(order)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(openingTag(header, /aria-keyshortcuts="\\"/)).toMatch(/^<button\b/);
  });

  it("a doca lista os grupos na ordem de montagem, cada um na zona dele, fechado", () => {
    const dock = element(html, "nav", /aria-label="Grupos"/);
    const buttons = [...dock.matchAll(/<button\b([^>]*)>.*?<span>([^<]+)<\/span><\/button>/g)];
    expect(buttons.map((match) => match[2])).toEqual(EDITOR_GROUPS.map((group) => group.label));
    for (const [index, group] of EDITOR_GROUPS.entries()) {
      const tag = buttons[index]![1]!;
      expect(tag, group.id).toContain(`data-accent="${group.zone}"`);
      expect(tag, group.id).toContain('aria-expanded="false"');
    }
  });

  it("a barra da câmera tem a vista (3/4 de início) e a luz; sem PC, nada de Por dentro", () => {
    expect(openingTag(html, /aria-label="Câmera"/)).toContain('role="group"');
    expect(toggles(html, "Vista")).toEqual([
      ["Frente", false],
      ["3/4 (três quartos)", true],
    ]);
    expect(toggles(html, "Luz").map(([label]) => label)).toEqual(["Dia", "Noite"]);
    expect(openingTag(html, /aria-label="Vista"/)).toContain('aria-keyshortcuts="V"');
    expect(openingTag(html, /aria-label="Luz"/)).toContain('aria-keyshortcuts="L"');
  });

  it("com um PC na cena, Por dentro entra na barra da câmera", () => {
    expect(toggles(render(WITH_PC), "Vista").map(([label]) => label)).toEqual([
      "Frente",
      "3/4 (três quartos)",
      "Por dentro do PC",
    ]);
  });

  it("o cartão fechado fica vazio e fora do foco; o botão Editar só existe no modo de visualização", () => {
    const card = openingTag(html, /aria-labelledby="[^"]+"[^>]*inert/);
    expect(card).toMatch(/^<section\b/);
    expect(html).not.toMatch(/>Editar</);
  });

  it("nada da interface vai para o palco no HTML do servidor: só o aviso de carregando", () => {
    const stage = element(html, "section", /aria-label="Cena 3D do setup"/);
    expect(stage).not.toMatch(/<(button|input)\b/);
  });

  it("os atalhos anunciam a vista e a luz novas numa região de status, vazia de início", () => {
    expect(html).toMatch(/<h1\b[^>]*>[^<]+<\/h1><p role="status" class="[^"]+"><\/p>/);
  });
});
