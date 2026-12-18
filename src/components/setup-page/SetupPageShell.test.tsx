import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PartsList } from "@/components/parts/PartsList";
import { ShareCardProvider } from "@/components/share/ShareCardProvider";
import { buildPartsList, partsCount } from "@/lib/parts/parts-list";
import { createEmptyScene, parseScene, type Scene } from "@/lib/scene/schema";
import { SetupPageShell } from "./SetupPageShell";

const MONITOR = { slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" } as const;
const PC = {
  slot: "pc",
  tamanho: "medio",
  estilo: "vidro",
  ventoinhas: 2,
  lateral: "fechada",
  cor: "#1e1f24",
  placa_de_video: { ventoinhas: 2, cor: "#f1f1f1" },
} as const;

function scene(itens: readonly unknown[] = [MONITOR, MONITOR]): Scene {
  const result = parseScene({ ...createEmptyScene(), itens });
  if (!result.ok) throw new Error(result.error);
  return result.scene;
}

/** O HTML do servidor: a primeira pintura, antes de qualquer JavaScript. */
function render(setupScene: Scene = scene()): string {
  const groups = buildPartsList(setupScene);
  return renderToStaticMarkup(
    <ShareCardProvider>
      <SetupPageShell
        account={<a href="/entrar">Entrar</a>}
        heading="Meu canto"
        notice={null}
        actions={<button type="button">Copiar link</button>}
        panelTools={null}
        panel={<PartsList groups={groups} />}
        partsCount={partsCount(groups)}
        scene={{ slug: "Vitrine002", scene: setupScene, manifest: null }}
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

/** O texto de um trecho de HTML, sem as tags. */
function textOf(html: string): string {
  return html.replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
}

/** Os grupos de rádio (pela legenda) dentro de um trecho. */
function groups(html: string): string[] {
  return [...html.matchAll(/<fieldset\b[^>]*><legend[^>]*>([^<]+)<\/legend>/g)].map((match) => match[1]!);
}

/** O botão do cabeçalho que mostra e esconde o painel (o que anuncia o atalho `\`). */
function headerToggle(html: string): string {
  return element(html, "button", /aria-keyshortcuts="\\"/);
}

describe("SetupPageShell: a primeira pintura", () => {
  it("o link abre com a cena na tela toda: painel fechado no computador, gaveta recolhida no celular", () => {
    const html = render();
    const root = html.slice(0, html.indexOf(">") + 1);
    expect(root).toContain('data-panels="escondidos"');
    expect(root).toContain('data-drawer="recolhida"');
  });

  it("no cabeçalho, depois da marca, o botão \"Peças do setup\" com a contagem, fechado, controla o painel", () => {
    const html = render();
    const header = element(html, "header", /class="[^"]*header/);
    const button = headerToggle(html);
    expect(header).toContain(button);
    expect(header.indexOf(button)).toBeGreaterThan(header.indexOf('aria-label="Setupscape"'));
    expect(header.indexOf(button)).toBeLessThan(header.indexOf("<legend"));

    const tag = openingTag(button, /aria-keyshortcuts/);
    expect(tag).toMatch(/^<button\b/);
    expect(attribute(tag, "aria-label")).toBeUndefined();
    expect(attribute(tag, "aria-expanded")).toBe("false");
    expect(attribute(tag, "title")).toBe("Mostrar as peças do setup (\\)");
    // Desk e monitores (2× conta como uma linha): 2 peças.
    expect(textOf(button).trim()).toBe("Peças do setup 2");
    expect(button).toMatch(/Peças do setup <span class="[^"]+">2<\/span>/);
    const panel = openingTag(html, new RegExp(`id="${attribute(tag, "aria-controls")}"`));
    expect(panel).toMatch(/^<aside\b/);
  });

  it("a contagem soma as linhas à mostra e as de dentro do PC", () => {
    const withPc = scene([MONITOR, PC]);
    const pc = buildPartsList(withPc).find((group) => group.id === "pc")!;
    expect(pc.inside.length).toBeGreaterThan(0);
    // Mesa, monitor, gabinete, placa de vídeo e as de dentro.
    const count = 4 + pc.inside.length;
    expect(textOf(headerToggle(render(withPc))).trim()).toBe(`Peças do setup ${count}`);
  });

  it("a alça da gaveta tem o mesmo rótulo com a contagem, recolhida, e controla o conteúdo dela", () => {
    const html = render();
    const panel = element(html, "aside", /aria-labelledby="/);
    const handle = element(panel, "button", /aria-controls="/);
    const tag = openingTag(handle, /aria-controls/);
    expect(attribute(tag, "aria-label")).toBeUndefined();
    expect(attribute(tag, "aria-expanded")).toBe("false");
    expect(textOf(handle).trim()).toBe("Peças do setup 2");
    const content = openingTag(html, new RegExp(`id="${attribute(tag, "aria-controls")}"`));
    expect(html.indexOf(content)).toBeGreaterThan(html.indexOf(tag));
    expect(html).not.toMatch(/(Abrir|Recolher) painel|(Esconder|Mostrar) painéis/);
  });

  it("sem peças, nem botão, nem painel, nem gaveta; vista e luz no cabeçalho e, para o celular, numa faixa fora da cena", () => {
    const empty = scene([]);
    expect(buildPartsList(empty)).toEqual([]);
    const html = render(empty);
    expect(html).not.toContain("<aside");
    expect(html).not.toContain("Peças do setup");
    expect(html).not.toMatch(/aria-keyshortcuts="\\"/);
    expect(groups(element(html, "header", /class="[^"]*header/))).toEqual(["Vista", "Luz"]);
    const main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
    expect(groups(main)).toEqual(["Vista", "Luz"]);
    expect(groups(element(html, "section", /aria-label="Cena 3D do setup"/))).toEqual([]);
  });

  it("o painel tem o nome do título dele, e o título do setup é o h1", () => {
    const html = render();
    const panel = /<aside\b[^>]*>/.exec(html)?.[0] ?? "";
    const title = openingTag(html, new RegExp(`id="${attribute(panel, "aria-labelledby")}"`));
    expect(title).toMatch(/^<h2\b/);
    expect(html).toMatch(/<h2\b[^>]*>Peças do setup<\/h2>/);
    expect(html).toMatch(/<h1\b[^>]*>Meu canto<\/h1>/);
  });

  it("cabeçalho e palco da cena ficam dentro da casca", () => {
    const html = render();
    for (const part of [/<header\b/, /aria-label="Cena 3D do setup"/, /<main\b/]) {
      expect(html, part.source).toMatch(part);
    }
  });
});

describe("SetupPageShell: vista e luz fora da cena", () => {
  it("vista e luz ficam no cabeçalho, antes do tema, com os atalhos", () => {
    const header = element(render(), "header", /class="[^"]*header/);
    expect(groups(header)).toEqual(["Vista", "Luz"]);
    expect(header.indexOf("<legend")).toBeLessThan(header.indexOf("Ativar tema escuro"));
    expect(header).toMatch(/aria-keyshortcuts="V"/);
    expect(header).toMatch(/aria-keyshortcuts="L"/);
  });

  it("vista e luz também ficam no painel, depois da lista, para a gaveta do celular; a qualidade, não", () => {
    const panel = element(render(), "aside", /aria-labelledby="/);
    expect(groups(panel)).toEqual(["Vista", "Luz"]);
    expect(panel.indexOf(">Vista<")).toBeGreaterThan(panel.indexOf("Monitor plano de 27"));
  });

  it("nada vai para o palco no HTML do servidor: nenhum botão nem grupo por cima da cena", () => {
    const stage = element(render(), "section", /aria-label="Cena 3D do setup"/);
    expect(groups(stage)).toEqual([]);
    expect(stage).not.toMatch(/<(button|input)\b/);
  });

  it("os atalhos anunciam a vista e a luz novas numa região de status, vazia de início", () => {
    expect(render()).toMatch(/<main\b[^>]*><p role="status" class="[^"]+"><\/p>/);
  });
});

describe("PartsList", () => {
  const groupsOf = (setupScene: Scene) => buildPartsList(setupScene);
  const html = renderToStaticMarkup(<PartsList groups={groupsOf(scene([MONITOR, MONITOR, PC]))} />);

  /** As linhas (a `dd` focável) com o texto de cada uma. */
  const rows = [...html.matchAll(/<dd\b[^>]*tabindex="0"[^>]*>([\s\S]*?)<\/dd>/g)].map((match) => ({
    tag: match[0].slice(0, match[0].indexOf(">") + 1),
    text: textOf(match[1]!),
  }));

  it("os grupos na ordem do que se vê, cada um na zona de cor do grupo do editor", () => {
    const sections = [...html.matchAll(/<section\b[^>]*data-accent="([^"]+)"[^>]*><h3[^>]*>([\s\S]*?)<\/h3>/g)].map(
      (match) => [textOf(match[2]!), match[1]],
    );
    expect(sections).toEqual([
      ["Mesa", "ambiente"],
      ["Monitor", "monitor"],
      ["PC", "pc"],
    ]);
  });

  it("a mesa vem primeiro, com o tipo, a medida e a cor da estrutura; o tampo é de madeira", () => {
    expect(rows[0]?.text).toBe("Mesa reta de 120 × 60 cm, estrutura branca120 × 60 cm");
    const tip = openingTag(html, new RegExp(`id="${attribute(rows[0]!.tag, "aria-describedby")}"`));
    const content = textOf(html.slice(html.indexOf(tip), html.indexOf("</dd>", html.indexOf(tip))));
    expect(content).toContain("tampo de madeira");
    expect(content).toContain("cor #f1f1f1");
  });

  it("a linha mostra o nome com o 2× e a medida, sem botão nem seta de expansão", () => {
    const row = rows.find((candidate) => candidate.text.includes("Monitor plano"));
    expect(row?.tag).toMatch(/^<dd\b/);
    expect(row?.tag).not.toContain("title=");
    const start = html.indexOf(row!.tag);
    const label = html.slice(start, html.indexOf("</dd>", start));
    expect(label).toContain("2× </span>Monitor plano de 27&quot; preto");
    expect(label).toContain("27&quot;</span>");
    expect(label).not.toContain("<svg");
  });

  it("a dica com o nome e a cor descreve a linha (hover e foco)", () => {
    const row = rows.find((candidate) => candidate.text.includes("Monitor plano"))!;
    const tip = openingTag(html, new RegExp(`id="${attribute(row.tag, "aria-describedby")}"`));
    expect(tip).toMatch(/^<dd\b/);
    expect(tip).toContain('role="tooltip"');
    const content = html.slice(html.indexOf(tip), html.indexOf("</dd>", html.indexOf(tip)));
    expect(content).toContain("Monitor plano de 27&quot; preto");
    expect(content).toContain("#1e1f24");
    expect(html).toMatch(/<dt\b[^>]*>Monitor<\/dt>/);
  });

  it("no PC, gabinete e placa de vídeo à mostra; as de dentro em \"Por dentro (N)\", fechado", () => {
    const pc = groupsOf(scene([PC])).find((group) => group.id === "pc")!;
    const pcSection = element(html, "section", /data-accent="pc"/);
    const shown = [...pcSection.matchAll(/<dt\b[^>]*>([^<]+)<\/dt>/g)].map((match) => match[1]);
    expect(shown.slice(0, 2)).toEqual(["Gabinete", "Placa de vídeo"]);

    const button = element(pcSection, "button", /aria-expanded=/);
    const tag = openingTag(button, /aria-expanded/);
    expect(tag).toMatch(/^<button\b[^>]*type="button"/);
    expect(attribute(tag, "aria-expanded")).toBe("false");
    expect(textOf(button)).toBe(`Por dentro (${pc.inside.length})`);
    const list = openingTag(pcSection, new RegExp(`id="${attribute(tag, "aria-controls")}"`));
    expect(list).toMatch(/^<dl\b[^>]*hidden=""/);
    const inside = pcSection.slice(pcSection.indexOf(list));
    expect([...inside.matchAll(/<dt\b[^>]*>([^<]+)<\/dt>/g)].map((match) => match[1])).toEqual(
      pc.inside.map((line) => line.categoryLabel),
    );
  });
});
