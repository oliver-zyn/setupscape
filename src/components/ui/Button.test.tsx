import { readFileSync } from "node:fs";
import type { MouseEvent, ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Button, ButtonLink, buttonClassName, type ButtonProps } from "./Button";
import styles from "./Button.module.css";

const ICON = <svg aria-hidden="true" />;

/** O `disabled` nativo, e não o `aria-disabled`. */
const NATIVE_DISABLED = /\sdisabled=""/;

/** As classes do primeiro elemento do HTML. */
function classesOf(html: string): string[] {
  return /class="([^"]*)"/.exec(html)?.[1]?.split(" ") ?? [];
}

/** O `onClick` que o `<button>` recebe, sem montar a árvore. */
function clickHandler(props: ButtonProps) {
  const element = Button(props) as ReactElement<{ onClick?: (event: MouseEvent) => void }>;
  return element.props.onClick;
}

function fakeClick() {
  return { preventDefault: vi.fn() } as unknown as MouseEvent & { preventDefault: () => void };
}

describe("Button", () => {
  it("sem variante nem tamanho: secundário, normal e type=button", () => {
    const html = renderToStaticMarkup(<Button>Copiar link</Button>);
    expect(html).toMatch(/^<button type="button"/);
    expect(classesOf(html)).toEqual([styles.button, styles.secondary]);
    expect(html).toContain(">Copiar link</button>");
  });

  it.each(["primary", "secondary", "ghost"] as const)("variante %s ganha a classe dela", (variant) => {
    const html = renderToStaticMarkup(<Button variant={variant}>Salvar</Button>);
    expect(classesOf(html)).toEqual([styles.button, styles[variant]]);
  });

  it("compacto ganha a classe do tamanho, e a classe de quem usa vem por último", () => {
    const html = renderToStaticMarkup(
      <Button variant="ghost" size="compact" className="extra">
        Cancelar
      </Button>,
    );
    expect(classesOf(html)).toEqual([styles.button, styles.ghost, styles.compact, "extra"]);
  });

  it("envia o formulário só quando pedido, levando name e value", () => {
    const html = renderToStaticMarkup(
      <Button type="submit" name="guardar" value="1">
        Entrar
      </Button>,
    );
    expect(html).toContain('type="submit"');
    expect(html).toContain('name="guardar"');
    expect(html).toContain('value="1"');
  });

  it("desabilitado: o atributo nativo, sem aria-busy", () => {
    const html = renderToStaticMarkup(<Button disabled>Criar link</Button>);
    expect(html).toMatch(NATIVE_DISABLED);
    expect(html).not.toContain("aria-busy");
    expect(html).not.toContain("aria-disabled");
  });

  it("bloqueado com aria-disabled: continua focável (sem disabled) e diz que está bloqueado", () => {
    const html = renderToStaticMarkup(<Button aria-disabled>Adicionar</Button>);
    expect(html).toContain('aria-disabled="true"');
    expect(html).not.toMatch(NATIVE_DISABLED);
  });

  it("carregando: troca o texto, marca aria-busy e aria-disabled e continua focável", () => {
    const html = renderToStaticMarkup(
      <Button variant="primary" loading loadingText="Criando link…">
        Criar link
      </Button>,
    );
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('aria-disabled="true"');
    expect(html).not.toMatch(NATIVE_DISABLED);
    expect(html).toContain(">Criando link…</button>");
    expect(html).not.toContain("Criar link<");
  });

  it("carregando sem texto próprio: mantém o texto", () => {
    const html = renderToStaticMarkup(<Button loading>Copiar link</Button>);
    expect(html).toContain(">Copiar link</button>");
  });

  it("carregando: o clique não chega a quem usa nem envia o formulário", () => {
    const onClick = vi.fn();
    const event = fakeClick();
    clickHandler({ children: "Enviar link", type: "submit", loading: true, onClick })?.(event);
    expect(onClick).not.toHaveBeenCalled();
    expect(event.preventDefault).toHaveBeenCalled();
  });

  it("fora do carregando, o clique é de quem usa", () => {
    const onClick = vi.fn();
    expect(clickHandler({ children: "Enviar link", onClick })).toBe(onClick);
  });

  it("com ícone e texto: o ícone fica escondido do leitor de tela, antes do texto", () => {
    const html = renderToStaticMarkup(<Button icon={ICON}>Menu</Button>);
    expect(html).toMatch(/<span class="[^"]+" aria-hidden="true"><svg aria-hidden="true"><\/svg><\/span>Menu<\/button>$/);
    expect(classesOf(html)).not.toContain(styles.iconOnly);
  });

  it("só com ícone: quadrado, com o nome no aria-label", () => {
    const html = renderToStaticMarkup(<Button variant="ghost" icon={ICON} aria-label="Esconder painéis" />);
    expect(html).toContain('aria-label="Esconder painéis"');
    expect(classesOf(html)).toEqual([styles.button, styles.ghost, styles.iconOnly]);
  });

  it("só com ícone e sem aria-label: não compila e não monta", () => {
    const withoutLabel = () =>
      // @ts-expect-error botão só com ícone exige aria-label
      renderToStaticMarkup(<Button icon={ICON} />);
    expect(withoutLabel).toThrow("aria-label");
    expect(() => renderToStaticMarkup(<Button icon={ICON} aria-label=" " />)).toThrow("aria-label");
  });
});

describe("ButtonLink", () => {
  it("é um link com o mesmo visual do botão", () => {
    const html = renderToStaticMarkup(
      <ButtonLink href="/?base=abc" variant="primary">
        Montar o meu
      </ButtonLink>,
    );
    expect(html).toMatch(/^<a /);
    expect(html).toContain('href="/?base=abc"');
    expect(classesOf(html)).toEqual([styles.button, styles.primary]);
    expect(html).toContain(">Montar o meu</a>");
    expect(html).not.toContain("type=");
  });

  it("as classes do link são as mesmas do botão", () => {
    const link = renderToStaticMarkup(
      <ButtonLink href="/entrar" variant="ghost" size="compact">
        Entrar
      </ButtonLink>,
    );
    const button = renderToStaticMarkup(
      <Button variant="ghost" size="compact">
        Entrar
      </Button>,
    );
    expect(classesOf(link)).toEqual(classesOf(button));
  });
});

describe("buttonClassName", () => {
  it("dá o visual a um elemento próprio, como o botão de tema", () => {
    expect(buttonClassName({ variant: "ghost", iconOnly: true }).split(" ")).toEqual([
      styles.button,
      styles.ghost,
      styles.iconOnly,
    ]);
  });
});

describe("primário único", () => {
  const css = readFileSync(new URL("./Button.module.css", import.meta.url), "utf8");
  const primary = (/\.primary \{[^}]*\}/.exec(css) ?? [""])[0];

  it("usa sempre o ciano da marca, e não o acento da zona (a /s não tem zona)", () => {
    expect(primary).toContain("--primary: var(--color-zone-monitor)");
    expect(primary).toContain("background-color: var(--primary)");
    expect(primary).not.toMatch(/var\(--accent/);
  });

  it("o brilho, o hover e o pressionado saem da mesma cor", () => {
    expect(css).toContain("--button-glow: var(--primary-glow), var(--primary-glow)");
    expect(css).toMatch(/--button-glow: var\(--glow-primary-shape\) color-mix\(in srgb, var\(--primary\)/);
    expect(css).not.toContain("--glow-primary-hover");
  });
});
