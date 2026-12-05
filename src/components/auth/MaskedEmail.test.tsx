import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import styles from "./AuthForm.module.css";
import { SPACE_BEFORE_PUNCTUATION, heardText } from "./heard-text";
import { MaskedEmail } from "./MaskedEmail";

describe("MaskedEmail", () => {
  it("na tela o texto mascarado, escondido do leitor de tela; para ele, o texto falado", () => {
    expect(renderToStaticMarkup(<MaskedEmail value="fu***@ex***.com.br" />)).toBe(
      `<span class="${styles.maskedEmail}">` +
        '<span aria-hidden="true">fu***@ex***.com.br</span>' +
        `<span class="${styles.visuallyHidden}">f u, parte oculta, arroba e x, parte oculta, ponto com ponto br</span>` +
        "</span>",
    );
  });

  it("sem nada à mostra, o leitor de tela ouve que o endereço está oculto", () => {
    const html = renderToStaticMarkup(<MaskedEmail value="***" />);
    expect(html).toContain('<span aria-hidden="true">***</span>');
    expect(html).toContain(">endereço oculto</span>");
  });

  it.each(["?", "."])("a pontuação %s logo depois vai dentro dos dois textos, colada ao e-mail", (suffix) => {
    const html = renderToStaticMarkup(
      <p>
        Conta <MaskedEmail value="fu***@ex***.com" suffix={suffix} />
      </p>,
    );
    expect(html).toContain(`<span aria-hidden="true">fu***@ex***.com${suffix}</span>`);
    expect(heardText(html)).toBe(`Conta f u, parte oculta, arroba e x, parte oculta, ponto com${suffix}`);
    expect(heardText(html)).not.toMatch(SPACE_BEFORE_PUNCTUATION);
  });

  it("a pontuação solta depois do e-mail daria espaço antes dela (o que o teste acima evita)", () => {
    const html = renderToStaticMarkup(
      <p>
        Conta <MaskedEmail value="fu***@ex***.com" />?
      </p>,
    );
    expect(heardText(html)).toMatch(SPACE_BEFORE_PUNCTUATION);
  });
});
