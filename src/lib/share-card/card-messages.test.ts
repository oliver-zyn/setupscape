import { describe, expect, it } from "vitest";
import { cardHint, cardStatusMessage, type CardStatus } from "./card-messages";

const READY = "PNG com a cena na vista e na luz escolhidas, as peças principais e o link.";

describe("cardHint", () => {
  it("pronto: diz o que o card traz", () => {
    expect(cardHint({ snapshotReady: true, sceneFailed: false })).toBe(READY);
  });

  it("sem captura ainda: pede para esperar a cena carregar", () => {
    expect(cardHint({ snapshotReady: false, sceneFailed: false })).toBe(
      "O card usa a cena 3D: espere ela carregar.",
    );
  });

  it("cena que falhou: diz que o card precisa dela, em vez de pedir para esperar", () => {
    const hint = cardHint({ snapshotReady: false, sceneFailed: true });
    expect(hint).toBe("O card precisa da cena 3D, que não abriu neste navegador.");
    expect(hint).not.toContain("espere");
  });

  it("com a captura de volta, vale o texto de pronto", () => {
    expect(cardHint({ snapshotReady: true, sceneFailed: true })).toBe(READY);
  });
});

describe("cardStatusMessage", () => {
  const slug = "Ab3dE9xYz1";

  it("gerando: anuncia o formato, e a dica continua a de pronto", () => {
    const generating: CardStatus = { kind: "generating", format: "story" };
    expect(cardStatusMessage(generating, slug)).toBe("Gerando o card (story)…");
    expect(cardHint({ snapshotReady: true, sceneFailed: false })).toBe(READY);
  });

  it("baixado: diz o nome do arquivo", () => {
    expect(cardStatusMessage({ kind: "done", format: "feed" }, slug)).toBe(
      "Card baixado: setupscape-Ab3dE9xYz1-feed.png.",
    );
  });

  it("parado ou com erro: a região de status fica vazia (o erro vai no alerta)", () => {
    expect(cardStatusMessage({ kind: "idle" }, slug)).toBe("");
    expect(cardStatusMessage({ kind: "error" }, slug)).toBe("");
  });
});
