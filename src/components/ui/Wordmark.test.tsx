import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Wordmark, WordmarkName } from "./Wordmark";
import styles from "./Wordmark.module.css";

describe("Wordmark", () => {
  const html = renderToStaticMarkup(<Wordmark />);

  it("é o link para o início, com o nome acessível Setupscape", () => {
    expect(html).toMatch(/^<a [^>]*href="\/"/);
    expect(html).toMatch(/^<a [^>]*aria-label="Setupscape"/);
  });

  it("mostra o nome em minúsculas, no texto e não só no CSS", () => {
    expect(html).toContain(`<span class="${styles.name}">setupscape<`);
  });

  it("o filete de LED fica dentro do nome e escondido do leitor de tela", () => {
    expect(html).toContain(`<span class="${styles.led}" aria-hidden="true"></span></span></a>`);
  });

  it("sem ícone ao lado: só o nome e o filete", () => {
    expect(html).not.toContain("<svg");
    expect(html).not.toContain("<img");
  });

  it("no cabeçalho, o filete fica parado (sem a marca do carregamento)", () => {
    expect(html).not.toContain("data-carregando");
  });
});

describe("WordmarkName no carregamento da cena", () => {
  it("marca o nome para o filete pulsar, com o mesmo desenho do cabeçalho", () => {
    const html = renderToStaticMarkup(<WordmarkName loading />);
    expect(html).toBe(
      `<span class="${styles.name}" data-carregando="true">setupscape<span class="${styles.led}" aria-hidden="true"></span></span>`,
    );
  });
});
