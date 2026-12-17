"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, type RefObject } from "react";
import {
  cameraKeyMove,
  DRAG_THRESHOLD_PX,
  dragTurn,
  markGestureMove,
  pinchZoom,
  wheelZoom,
  type CameraTurn,
} from "./camera-input";

/** Um ponto da janela, em px (`clientX`, `clientY`). */
export interface ClientPoint {
  x: number;
  y: number;
}

/** O que a câmera faz com a mão da pessoa. */
export interface CameraInputHandlers {
  turn: (turn: CameraTurn) => void;
  /** Aproxima (`factor` < 1) ou afasta para o ponto `at` da janela; `null`, o centro da imagem. */
  zoom: (factor: number, at: ClientPoint | null) => void;
}

/**
 * A mão da pessoa no canvas: arrastar com o botão esquerdo ou um dedo gira
 * (só depois de `DRAG_THRESHOLD_PX`: um clique continua clique; o gesto
 * que mexeu na câmera não termina em clique, `clickEndsGesture`), a roda
 * (também sobre os marcadores) e a pinça aproximam para onde apontam, e as
 * setas e `+`/`-` fazem o mesmo com o palco em foco (o `tabIndex` fica na
 * caixa do canvas). Gestos na interface por cima (cartão, folha, doca,
 * barra) não chegam aqui: a roda sobre o cartão rola o cartão. O canvas não
 * rola a página no toque.
 */
export function useCameraInput(handlers: RefObject<CameraInputHandlers>): void {
  const get = useThree((state) => state.get);

  useEffect(() => {
    const canvas = get().gl.domElement;
    const keyTarget = canvas.closest<HTMLElement>("[tabindex]") ?? canvas;
    // A roda vale também sobre os marcadores, que seguem a câmera na camada ao lado do canvas.
    const wheelTarget = keyTarget.parentElement ?? canvas;
    const pointers = new Map<number, ClientPoint>();
    /** Onde o ponteiro desceu, até o arrasto passar do limite do clique. */
    let pressed: ClientPoint | null = null;
    let dragging = false;
    /** A pinça: a abertura dos dedos no último passo e o ponto entre eles no começo. */
    let pinch: { spread: number; at: ClientPoint } | null = null;

    function twoFingers() {
      const [a, b] = [...pointers.values()];
      if (!a || !b) return null;
      return { spread: Math.hypot(a.x - b.x, a.y - b.y), at: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
    }

    /** Um dedo (ou o mouse) só, de novo: o arrasto recomeça do zero, com o limite do clique. */
    function restart() {
      const [rest] = [...pointers.values()];
      pressed = rest ?? null;
      dragging = false;
      pinch = pointers.size >= 2 ? twoFingers() : null;
    }

    function onPointerDown(event: PointerEvent) {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      canvas.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      // O primeiro toque de um gesto: o clique no fim dele volta a valer.
      if (pointers.size === 1) markGestureMove(canvas, false);
      restart();
    }

    function onPointerMove(event: PointerEvent) {
      const last = pointers.get(event.pointerId);
      if (!last) return;
      const now = { x: event.clientX, y: event.clientY };
      pointers.set(event.pointerId, now);
      if (pointers.size === 1) {
        if (dragging) {
          handlers.current.turn(dragTurn(now.x - last.x, now.y - last.y));
        } else if (pressed && Math.hypot(now.x - pressed.x, now.y - pressed.y) > DRAG_THRESHOLD_PX) {
          dragging = true;
          markGestureMove(canvas, true);
          handlers.current.turn(dragTurn(now.x - pressed.x, now.y - pressed.y));
        }
        return;
      }
      const fingers = twoFingers();
      if (!pinch || !fingers) return;
      markGestureMove(canvas, true);
      handlers.current.zoom(pinchZoom(pinch.spread, fingers.spread), pinch.at);
      pinch = { spread: fingers.spread, at: pinch.at };
    }

    function onPointerUp(event: PointerEvent) {
      if (!pointers.delete(event.pointerId)) return;
      restart();
    }

    function onWheel(event: WheelEvent) {
      event.preventDefault();
      handlers.current.zoom(wheelZoom(event.deltaY, event.deltaMode, event.ctrlKey), {
        x: event.clientX,
        y: event.clientY,
      });
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
      const move = cameraKeyMove(event.key);
      if (!move) return;
      event.preventDefault();
      if ("turn" in move) handlers.current.turn(move.turn);
      else handlers.current.zoom(move.zoom, null);
    }

    const touchAction = canvas.style.touchAction;
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    wheelTarget.addEventListener("wheel", onWheel, { passive: false });
    keyTarget.addEventListener("keydown", onKeyDown);
    return () => {
      canvas.style.touchAction = touchAction;
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      wheelTarget.removeEventListener("wheel", onWheel);
      keyTarget.removeEventListener("keydown", onKeyDown);
    };
  }, [get, handlers]);
}
