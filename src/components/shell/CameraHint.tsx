"use client";

import { useMediaQuery } from "@/components/scene/marker-hooks";
import styles from "./CameraHint.module.css";

/** No toque, a pinça; com mouse ou touchpad, a roda. */
const TOUCH_QUERY = "(pointer: coarse)";

interface CameraHintProps {
  className?: string;
}

/** A dica da câmera livre, uma vez por navegador. Não pega o ponteiro: o arrasto passa para a cena. */
export function CameraHint({ className }: CameraHintProps) {
  const touch = useMediaQuery(TOUCH_QUERY);
  return (
    <p className={className ? `${styles.hint} ${className}` : styles.hint} data-testid="dica-da-camera">
      Arraste para girar · {touch ? "pince" : "role"} para aproximar
    </p>
  );
}
