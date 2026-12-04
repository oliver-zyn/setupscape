import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CLAIM_SETUP_FIELD,
  CLAIM_SETUP_VALUE,
  CONFIRM_LOGIN_REFUSED_MESSAGE,
  type ConfirmLoginState,
} from "@/lib/auth/login-form";
import { ConfirmLoginForm } from "./ConfirmLoginForm";

/** Estado que a action devolveu (null: o estado inicial de verdade). */
const actionResult = vi.hoisted(() => ({ state: null as ConfirmLoginState | null }));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  const useActionState = (...args: Parameters<typeof actual.useActionState>) => {
    const [state, dispatch, pending] = actual.useActionState(...args);
    return [actionResult.state ?? state, dispatch, pending] as const;
  };
  return { ...actual, useActionState };
});

afterEach(() => {
  actionResult.state = null;
});

const TOKEN = "t".repeat(43);

function render(offerClaim: boolean): string {
  return renderToStaticMarkup(
    <ConfirmLoginForm token={TOKEN} maskedEmail="at***@ex***.com.br" offerClaim={offerClaim} />,
  );
}

/** Os botões do HTML: atributos de abertura e texto. */
function buttons(html: string): { attributes: string; text: string }[] {
  return [...html.matchAll(/<button\b([^>]*)>([^<]*)<\/button>/g)].map(([, attributes, text]) => ({
    attributes: attributes ?? "",
    text: text ?? "",
  }));
}

describe("ConfirmLoginForm", () => {
  it("sem setup para guardar: um botão Entrar, que não manda o campo de guardar", () => {
    const html = render(false);
    expect(html).toContain("Você vai entrar como <strong>at***@ex***.com.br</strong>");
    expect(html).toContain(`<input type="hidden" name="token" value="${TOKEN}"/>`);
    expect(buttons(html).map((button) => button.text)).toEqual(["Entrar"]);
    expect(html).not.toContain(`name="${CLAIM_SETUP_FIELD}"`);
    expect(html).not.toContain("<h2");
    expect(html).not.toContain("aria-labelledby");
  });

  it("com o setup salvo aqui: a pergunta com a conta mascarada dá nome ao formulário, e um botão para cada resposta", () => {
    const html = render(true);
    const title = /<h2 id="([^"]+)"[^>]*>Guardar este setup na conta at\*\*\*@ex\*\*\*\.com\.br\?<\/h2>/.exec(
      html,
    );
    expect(title).not.toBeNull();
    expect(html).toMatch(new RegExp(`<form[^>]*aria-labelledby="${title?.[1]}"`));

    const [claim, onlyLogin, ...rest] = buttons(html);
    expect(rest).toEqual([]);
    expect(claim?.text).toBe("Entrar e guardar o setup");
    expect(claim?.attributes).toContain('type="submit"');
    expect(claim?.attributes).toContain(`name="${CLAIM_SETUP_FIELD}"`);
    expect(claim?.attributes).toContain(`value="${CLAIM_SETUP_VALUE}"`);
    expect(onlyLogin?.text).toBe("Só entrar");
    expect(onlyLogin?.attributes).toContain('type="submit"');
    expect(onlyLogin?.attributes).not.toContain("name=");
    // O campo de guardar só existe no botão: nenhum campo oculto escolhe pela pessoa.
    expect(html.match(new RegExp(`name="${CLAIM_SETUP_FIELD}"`, "g"))).toHaveLength(1);
  });

  it.each([false, true])(
    "pedido recusado (offerClaim %s): mostra o aviso e deixa os mesmos botões para tentar de novo",
    (offerClaim) => {
      const before = buttons(render(offerClaim)).map((button) => button.text);
      actionResult.state = { status: "refused" };
      const html = render(offerClaim);
      expect(html).toContain(`<p role="alert"`);
      expect(html).toContain(CONFIRM_LOGIN_REFUSED_MESSAGE);
      expect(buttons(html).map((button) => button.text)).toEqual(before);
      expect(html).toContain(`<input type="hidden" name="token" value="${TOKEN}"/>`);
    },
  );

  it("antes de qualquer envio, o alerta fica vazio", () => {
    expect(render(true)).not.toContain(CONFIRM_LOGIN_REFUSED_MESSAGE);
    expect(render(false)).not.toContain(CONFIRM_LOGIN_REFUSED_MESSAGE);
  });
});
