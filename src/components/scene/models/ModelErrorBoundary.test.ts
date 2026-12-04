import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MODEL_RETRY_DELAY_MS,
  MODEL_RETRY_LIMIT,
  ModelErrorBoundary,
} from "./ModelErrorBoundary";

const clearModelGltf = vi.hoisted(() => vi.fn());
vi.mock("./gltf", () => ({ clearModelGltf }));

const PROPS = {
  modelId: "pc_case_mid",
  url: "/models/pc_case_mid.glb",
  fallback: "caixa",
  children: "modelo",
};

/** Boundary que acabou de pegar uma falha, como o React faz. */
function failedBoundary(retries = 0) {
  const boundary = new ModelErrorBoundary(PROPS);
  boundary.state = { ...ModelErrorBoundary.getDerivedStateFromError(), retries };
  const setState = vi.spyOn(boundary, "setState").mockImplementation(() => {});
  boundary.componentDidCatch(new Error("falha de rede"));
  return { boundary, setState };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  clearModelGltf.mockReset();
});

describe("ModelErrorBoundary", () => {
  it("mostra o modelo enquanto nada falha", () => {
    const boundary = new ModelErrorBoundary(PROPS);
    expect(boundary.render()).toBe("modelo");
  });

  it("troca pelo substituto depois de uma falha", () => {
    const { boundary } = failedBoundary();
    expect(boundary.render()).toBe("caixa");
  });

  it("avisa no console qual modelo falhou, sem derrubar a cena", () => {
    const error = new Error("GLB corrompido");
    const boundary = new ModelErrorBoundary(PROPS);
    vi.spyOn(boundary, "setState").mockImplementation(() => {});
    boundary.componentDidCatch(error);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('"pc_case_mid"'), error);
  });

  it("tira a falha do cache do GLB, para a próxima tentativa baixar de novo", () => {
    failedBoundary();
    expect(clearModelGltf).toHaveBeenCalledWith("/models/pc_case_mid.glb");
  });

  it("tenta de novo depois de uma espera, com mais espera a cada vez", () => {
    const first = failedBoundary(0);
    vi.advanceTimersByTime(MODEL_RETRY_DELAY_MS - 1);
    expect(first.setState).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(first.setState).toHaveBeenCalledWith({ failed: false, retries: 1 });

    const second = failedBoundary(1);
    vi.advanceTimersByTime(MODEL_RETRY_DELAY_MS * 2 - 1);
    expect(second.setState).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(second.setState).toHaveBeenCalledWith({ failed: false, retries: 2 });
  });

  it("desiste depois do limite e fica no substituto", () => {
    const { boundary, setState } = failedBoundary(MODEL_RETRY_LIMIT);
    vi.runAllTimers();
    expect(setState).not.toHaveBeenCalled();
    expect(boundary.render()).toBe("caixa");
  });

  it("não tenta de novo depois de sair da cena", () => {
    const { boundary, setState } = failedBoundary();
    boundary.componentWillUnmount();
    vi.runAllTimers();
    expect(setState).not.toHaveBeenCalled();
  });
});
