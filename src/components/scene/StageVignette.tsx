import styles from "./StageVignette.module.css";

/**
 * A vinheta do palco (decoração): o holofote no espaço livre, por cima do canvas e por baixo dos marcadores. Só
 * CSS, para ficar fora da captura do card.
 */
export function StageVignette({ testId }: { testId: string }) {
  return <div className={styles.vignette} aria-hidden="true" data-testid={testId} />;
}
