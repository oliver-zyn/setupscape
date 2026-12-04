import { DeskCard } from "./DeskCard";
import { RoomColors } from "./RoomColors";
import panel from "./panel.module.css";
import styles from "./ScenePanel.module.css";

interface ScenePanelProps {
  /** A zona da casca é o `ambiente`: a pessoa está mexendo aqui. */
  active: boolean;
}

/**
 * Conteúdo do painel direito, "Cena": as cores do quarto e a mesa. Vista,
 * luz e qualidade entram aqui na T64; por ora ficam sobre a cena. O ponto do
 * rótulo é sempre da zona `ambiente`, a deste painel: anel em repouso, cheio
 * quando a casca acende nela.
 */
export function ScenePanel({ active }: ScenePanelProps) {
  return (
    <div className={panel.cards}>
      <h2 className={styles.title} data-accent="ambiente">
        <span className={styles.dot} data-cheio={active} aria-hidden="true" />
        Cena
      </h2>
      <RoomColors />
      <DeskCard />
    </div>
  );
}
