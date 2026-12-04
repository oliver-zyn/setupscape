import { describe, expect, it } from "vitest";
import { shortSetupLink } from "./short-link";

const SLUG = "Ab3dE9xYz1";

describe("shortSetupLink", () => {
  it.each([
    ["https://setupscape.app", "setupscape.app/s/Ab3dE9xYz1"],
    ["http://setupscape.app", "setupscape.app/s/Ab3dE9xYz1"],
    ["https://www.setupscape.app", "setupscape.app/s/Ab3dE9xYz1"],
    ["http://WWW.SetupScape.App", "setupscape.app/s/Ab3dE9xYz1"],
    ["https://setupscape.app/", "setupscape.app/s/Ab3dE9xYz1"],
  ])("%s → %s (sem protocolo nem www)", (origin, expected) => {
    expect(shortSetupLink(origin, SLUG)).toBe(expected);
  });

  it("mantém porta fora do padrão e some com a porta padrão", () => {
    expect(shortSetupLink("http://localhost:3210", SLUG)).toBe("localhost:3210/s/Ab3dE9xYz1");
    expect(shortSetupLink("https://www.setupscape.app:8443", SLUG)).toBe(
      "setupscape.app:8443/s/Ab3dE9xYz1",
    );
    expect(shortSetupLink("https://setupscape.app:443", SLUG)).toBe("setupscape.app/s/Ab3dE9xYz1");
    expect(shortSetupLink("http://setupscape.app:80", SLUG)).toBe("setupscape.app/s/Ab3dE9xYz1");
  });

  it("ignora caminho, busca e âncora da origem (APP_URL com caminho)", () => {
    expect(shortSetupLink("https://setupscape.app/base/app/?x=1#topo", SLUG)).toBe(
      "setupscape.app/s/Ab3dE9xYz1",
    );
  });

  it("só tira www. do começo do host", () => {
    expect(shortSetupLink("https://wwwsetup.app", SLUG)).toBe("wwwsetup.app/s/Ab3dE9xYz1");
    expect(shortSetupLink("https://app.www.setupscape.app", SLUG)).toBe(
      "app.www.setupscape.app/s/Ab3dE9xYz1",
    );
  });

  it("não deixa usuário e senha da origem aparecerem no card", () => {
    expect(shortSetupLink("https://user:senha@setupscape.app", SLUG)).toBe(
      "setupscape.app/s/Ab3dE9xYz1",
    );
  });
});
