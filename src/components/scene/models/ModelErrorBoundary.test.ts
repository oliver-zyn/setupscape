import { afterEach, describe, expect, it, vi } from "vitest";
import { ModelErrorBoundary } from "./ModelErrorBoundary";

const PROPS = { modelId: "pc_case_mid", fallback: "caixa", children: "modelo" };

afterEach(() => {
  vi.restoreAllMocks();
});

describe("ModelErrorBoundary", () => {
  it("mostra o modelo enquanto nada falha", () => {
    const boundary = new ModelErrorBoundary(PROPS);
    expect(boundary.render()).toBe("modelo");
  });

  it("troca pelo substituto depois de uma falha", () => {
    const boundary = new ModelErrorBoundary(PROPS);
    boundary.state = ModelErrorBoundary.getDerivedStateFromError();
    expect(boundary.render()).toBe("caixa");
  });

  it("avisa no console qual modelo falhou, sem derrubar a cena", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = new Error("GLB corrompido");
    new ModelErrorBoundary(PROPS).componentDidCatch(error);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"pc_case_mid"'), error);
  });
});
