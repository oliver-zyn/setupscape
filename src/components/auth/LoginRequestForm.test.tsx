import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  LOGIN_REQUEST_ERRORS,
  LOGIN_SENT_HINT,
  type LoginRequestState,
} from "@/lib/auth/login-form";
import { SPACE_BEFORE_PUNCTUATION, heardText } from "./heard-text";
import { LoginRequestForm } from "./LoginRequestForm";

/** O que a action devolveu e se ela está em andamento (null: o de verdade). */
const action = vi.hoisted(() => ({
  state: null as LoginRequestState | null,
  pending: null as boolean | null,
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  const useActionState = (...args: Parameters<typeof actual.useActionState>) => {
    const [state, dispatch, pending] = actual.useActionState(...args);
    return [action.state ?? state, dispatch, action.pending ?? pending] as const;
  };
  return { ...actual, useActionState };
});

afterEach(() => {
  action.state = null;
  action.pending = null;
});

function render(returnTo: string | null = "/s/abc"): string {
  return renderToStaticMarkup(<LoginRequestForm returnTo={returnTo} />);
}

function attribute(tag: string, name: string): string | undefined {
  return new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
}

function field(html: string): string {
  const tag = /<input\b[^>]*type="email"[^>]*>/.exec(html)?.[0];
  if (tag === undefined) throw new Error("sem o campo de e-mail");
  return tag;
}

function submit(html: string): string {
  const match = /<button type="submit"[^>]*>[^<]*<\/button>/.exec(html)?.[0];
  if (match === undefined) throw new Error("sem o botão de enviar");
  return match;
}

/** O conteúdo da região de estado (entre a abertura e o fechamento do div). */
function status(html: string): string {
  return /<div role="status"[^>]*>(.*)<\/div><\/form>/.exec(html)?.[1] ?? "";
}

describe("LoginRequestForm: os estados do pedido do link", () => {
  it("parado: campo sem erro, botão principal 'Enviar link' e a região de estado vazia, já na página", () => {
    const html = render();
    expect(attribute(field(html), "aria-invalid")).toBeUndefined();
    expect(attribute(field(html), "aria-describedby")).toBeUndefined();
    expect(submit(html)).toContain(">Enviar link</button>");
    expect(submit(html)).not.toContain("aria-busy");
    expect(html).toContain('<div role="status"');
    expect(status(html)).toBe("");
    expect(html).not.toContain('role="alert"');
    expect(html).toContain('<input type="hidden" name="returnTo" value="/s/abc"/>');
  });

  it("sem retorno válido, não manda o campo de retorno", () => {
    expect(render(null)).not.toContain('name="returnTo"');
  });

  it("enviando: o botão fica ocupado (aria-busy) com 'Enviando...'", () => {
    action.pending = true;
    const button = submit(render());
    expect(button).toContain('aria-busy="true"');
    expect(button).toContain('aria-disabled="true"');
    expect(button).toContain(">Enviando...</button>");
  });

  it("enviado: diz para qual e-mail, mascarado, com o texto para o leitor de tela, e o botão vira 'Enviar de novo'", () => {
    action.state = { status: "accepted", email: "Fulano.Silva@Example.com" };
    const html = render();
    const sent = status(html);
    expect(sent).toContain("Mandamos o link para ");
    expect(sent).toContain('<span aria-hidden="true">fu***@ex***.com.</span>');
    expect(sent).toMatch(/<span class="[^"]*">f u, parte oculta, arroba e x, parte oculta, ponto com\.<\/span>/);
    // O ponto final vai dentro do texto falado: sem espaço antes dele no que o leitor de tela ouve.
    const heard = heardText(sent);
    expect(heard).toContain("Mandamos o link para f u, parte oculta, arroba e x, parte oculta, ponto com.");
    expect(heard).not.toMatch(SPACE_BEFORE_PUNCTUATION);
    expect(sent).toContain(LOGIN_SENT_HINT);
    // O e-mail inteiro só fica no campo, que a pessoa digitou.
    expect(sent).not.toContain("fulano.silva");
    expect(attribute(field(html), "value")).toBe("Fulano.Silva@Example.com");
    expect(submit(html)).toContain(">Enviar de novo</button>");
    expect(html).not.toContain('role="alert"');
  });

  it("e-mail recusado: o campo fica inválido e descrito pela mensagem, que é anunciada", () => {
    action.state = { status: "invalid_email", email: "fulano@localhost" };
    const html = render();
    const input = field(html);
    expect(attribute(input, "aria-invalid")).toBe("true");
    const errorId = attribute(input, "aria-describedby");
    expect(errorId).toBeTruthy();
    expect(html).toContain(`<p id="${errorId}" role="alert"`);
    expect(html).toContain(`>${LOGIN_REQUEST_ERRORS.invalid_email}</p>`);
    expect(status(html)).toBe("");
    expect(submit(html)).toContain(">Enviar link</button>");
  });

  it("envio que falhou: a mensagem fica presa ao campo, mas o e-mail não é marcado como errado", () => {
    action.state = { status: "send_failed", email: "fulano@example.com" };
    const html = render();
    const input = field(html);
    expect(attribute(input, "aria-invalid")).toBeUndefined();
    const errorId = attribute(input, "aria-describedby");
    expect(html).toContain(`<p id="${errorId}" role="alert"`);
    expect(html).toContain(`>${LOGIN_REQUEST_ERRORS.send_failed}</p>`);
  });

  it.each(Object.values(LOGIN_REQUEST_ERRORS))("o erro diz o que fazer, sem pedir desculpa: %s", (message) => {
    expect(message).not.toMatch(/desculp|perdão|lament/i);
    expect(message).toMatch(/(Digite|Tente)/);
  });
});
