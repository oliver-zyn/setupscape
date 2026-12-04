import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Wordmark } from "./Wordmark";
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
});
