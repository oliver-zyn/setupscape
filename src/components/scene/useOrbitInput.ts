"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, type RefObject } from "react";
import { orbitByDrag, orbitByKey, orbitByZoom, wheelScale, type InteriorOrbit } from "./interior-camera";

/**
 * O giro em volta do gabinete no "Ver por dentro", pelo canvas: arrastar
 * (mouse ou um dedo) gira, a roda e a pinça aproximam, as setas e `+`/`-`
 * fazem o mesmo com o palco em foco (o `tabIndex` fica na caixa do canvas). Muda só a órbita (`orbit.current`) e
 * pede um quadro; a câmera lê a órbita no quadro seguinte. Desligado, não
 * escuta nada e o canvas volta a rolar a página no toque.
 */
export function useOrbitInput(enabled: boolean, orbit: RefObject<InteriorOrbit>): void {
  const get = useThree((state) => state.get);
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    if (!enabled) return;
    const canvas = get().gl.domElement;
    const keyTarget = canvas.closest<HTMLElement>("[tabindex]") ?? canvas;
    const pointers = new Map<number, { x: number; y: number }>();
    let pinch: number | null = null;

    function update(next: InteriorOrbit | null) {
      if (!next) return false;
      orbit.current = next;
      invalidate();
      return true;
    }

    function spread(): number | null {
      const [a, b] = [...pointers.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : null;
    }

    function onPointerDown(event: PointerEvent) {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      canvas.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      pinch = spread();
    }

    function onPointerMove(event: PointerEvent) {
      const last = pointers.get(event.pointerId);
      if (!last) return;
      const now = { x: event.clientX, y: event.clientY };
      pointers.set(event.pointerId, now);
      if (pointers.size === 1) {
        update(orbitByDrag(orbit.current, now.x - last.x, now.y - last.y));
        return;
      }
      const current = spread();
      if (pinch && current) {
        update(orbitByZoom(orbit.current, current / pinch));
      }
      pinch = current;
    }

    function onPointerUp(event: PointerEvent) {
      pointers.delete(event.pointerId);
      pinch = spread();
    }

    function onWheel(event: WheelEvent) {
      event.preventDefault();
      update(orbitByZoom(orbit.current, wheelScale(event.deltaY)));
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (update(orbitByKey(orbit.current, event.key))) {
        event.preventDefault();
      }
    }

    const touchAction = canvas.style.touchAction;
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    keyTarget.addEventListener("keydown", onKeyDown);
    return () => {
      canvas.style.touchAction = touchAction;
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("wheel", onWheel);
      keyTarget.removeEventListener("keydown", onKeyDown);
    };
  }, [enabled, get, orbit, invalidate]);
}
