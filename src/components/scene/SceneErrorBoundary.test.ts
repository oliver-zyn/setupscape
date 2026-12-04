import { Fragment, isValidElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useViewStore } from "@/store/view-store";
import { fallBackToLowQuality } from "./scene-quality";
import { SceneErrorBoundary } from "./SceneErrorBoundary";
import { SceneMessage } from "./SceneMessage";

/** Boundary que acabou de pegar uma falha, como o React faz. */
function failedBoundary(props: Partial<ConstructorParameters<typeof SceneErrorBoundary>[0]> = {}) {
  const boundary = new SceneErrorBoundary({ children: "cena", ...props });
  boundary.state = { ...boundary.state, ...SceneErrorBoundary.getDerivedStateFromError() };
  const setState = vi.spyOn(boundary, "setState").mockImplementation(() => {});
  boundary.componentDidCatch();
  return { boundary, setState };
}

afterEach(() => {
  vi.restoreAllMocks();
  useViewStore.getState().setQuality("auto");
});

describe("SceneErrorBoundary", () => {
  it("na primeira falha com efeitos, cai para o baixo e monta a cena de novo", () => {
    const onError = vi.fn();
    const { setState } = failedBoundary({ onFallback: () => true, onError });
    expect(setState).toHaveBeenCalledOnce();
    const update = setState.mock.calls[0]?.[0] as (state: { attempt: number }) => object;
    expect(update({ attempt: 0 })).toEqual({ failed: false, attempt: 1 });
    expect(onError).not.toHaveBeenCalled();
  });

  it("sem para onde cair, mostra o aviso e avisa quem depende da cena", () => {
    const onError = vi.fn();
    const { boundary, setState } = failedBoundary({ onFallback: () => false, onError });
    expect(setState).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledOnce();
    expect(boundary.state.failed).toBe(true);
  });
});

describe("queda para o nível baixo", () => {
  it("cai uma vez só: no baixo, não há para onde cair", () => {
    // Fora do navegador o aparelho conta como médio.
    expect(fallBackToLowQuality()).toBe(true);
    expect(useViewStore.getState().effectsFailed).toBe(true);
    expect(fallBackToLowQuality()).toBe(false);
  });

  it("quem já escolheu o baixo não tem para onde cair", () => {
    useViewStore.getState().setQuality("low");
    expect(fallBackToLowQuality()).toBe(false);
    expect(useViewStore.getState().effectsFailed).toBe(false);
  });

  it("escolher a qualidade de novo tira a queda", () => {
    useViewStore.getState().markEffectsFailed();
    useViewStore.getState().setQuality("high");
    expect(useViewStore.getState().effectsFailed).toBe(false);
  });
});

type BoundaryState = SceneErrorBoundary["state"];

/**
 * Boundary de verdade, com o setState aplicado na hora (sem React): cada
 * `fail` faz o que o React faz quando a cena lança.
 */
function liveBoundary(props: Partial<ConstructorParameters<typeof SceneErrorBoundary>[0]> = {}) {
  const boundary = new SceneErrorBoundary({ children: "cena", ...props });
  vi.spyOn(boundary, "setState").mockImplementation((update) => {
    const patch =
      typeof update === "function"
        ? (update as (state: BoundaryState) => Partial<BoundaryState>)(boundary.state)
        : update;
    boundary.state = { ...boundary.state, ...patch };
  });
  const fail = () => {
    boundary.state = { ...boundary.state, ...SceneErrorBoundary.getDerivedStateFromError() };
    boundary.componentDidCatch();
  };
  return { boundary, fail };
}

describe("SceneErrorBoundary com a queda de verdade", () => {
  it("cai para o baixo uma vez; se falhar também no baixo, mostra o aviso", () => {
    const onError = vi.fn();
    const { boundary, fail } = liveBoundary({ onError });

    fail();
    expect(boundary.state).toEqual({ failed: false, attempt: 1 });
    expect(useViewStore.getState().effectsFailed).toBe(true);
    expect(onError).not.toHaveBeenCalled();

    fail();
    expect(boundary.state).toEqual({ failed: true, attempt: 1 });
    expect(onError).toHaveBeenCalledOnce();

    // Uma terceira falha não tenta de novo nem cai mais.
    fail();
    expect(boundary.state.attempt).toBe(1);
  });

  it("vale também para quem escolheu a Alta ou a Média", () => {
    for (const preference of ["high", "medium"] as const) {
      useViewStore.getState().setQuality(preference);
      const onError = vi.fn();
      const { boundary, fail } = liveBoundary({ onError });
      fail();
      expect(boundary.state.failed, preference).toBe(false);
      fail();
      expect(boundary.state.failed, preference).toBe(true);
      expect(onError, preference).toHaveBeenCalledOnce();
    }
  });

  it("quem já está na Baixa vê o aviso na primeira falha, sem nova tentativa", () => {
    useViewStore.getState().setQuality("low");
    const onError = vi.fn();
    const { boundary, fail } = liveBoundary({ onError });
    fail();
    expect(boundary.state).toEqual({ failed: true, attempt: 0 });
    expect(onError).toHaveBeenCalledOnce();
    expect(useViewStore.getState().effectsFailed).toBe(false);
  });

  it("monta a cena do zero a cada tentativa e, na falha, mostra o aviso como alerta", () => {
    const { boundary, fail } = liveBoundary();
    const first = boundary.render();
    expect(isValidElement(first) && first.type === Fragment).toBe(true);
    expect(isValidElement(first) ? first.key : null).toBe("0");

    fail();
    const retried = boundary.render();
    expect(isValidElement(retried) ? retried.key : null).toBe("1");

    fail();
    const warning = boundary.render();
    expect(isValidElement(warning) && warning.type === SceneMessage).toBe(true);
    expect(isValidElement<{ role: string }>(warning) ? warning.props.role : null).toBe("alert");
  });
});
