import type { ReactNode } from "react";
import styles from "./SceneMessage.module.css";

interface SceneMessageProps {
  /** `status` para avisos de espera; `alert` para falhas. */
  role: "status" | "alert";
  children: ReactNode;
}

/** Aviso centralizado no lugar da cena 3D (carregando ou com falha). */
export function SceneMessage({ role, children }: SceneMessageProps) {
  return (
    <p className={styles.message} role={role}>
      {children}
    </p>
  );
}
