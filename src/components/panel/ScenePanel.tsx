import type { CameraViewId } from "@/components/scene/camera";
import { DeskCard } from "./DeskCard";
import { RoomColors } from "./RoomColors";
import { LightingSetting, QualitySetting, ViewSetting } from "./SceneSettings";
import styles from "./ScenePanel.module.css";

interface ScenePanelProps {
  /** A zona da casca é o `ambiente`: a pessoa está mexendo aqui. */
  active: boolean;
  /** A vista da câmera, que mora na casca do editor. */
  view: CameraViewId;
  onViewChange: (view: CameraViewId) => void;
}

/**
 * Conteúdo do painel direito, "Cena": VISTA, LUZ, QUALIDADE, MESA e QUARTO,
 * cada seção com o rótulo e o controle logo abaixo. É o único lugar da
 * qualidade; vista e luz também ficam no cabeçalho com os painéis escondidos.
 * O ponto do rótulo é sempre da zona `ambiente`, a deste painel: anel em
 * repouso, cheio quando a casca acende nela.
 */
export function ScenePanel({ active, view, onViewChange }: ScenePanelProps) {
  return (
    <div className={styles.panel}>
      <h2 className={styles.title} data-accent="ambiente">
        <span className={styles.dot} data-cheio={active} aria-hidden="true" />
        Cena
      </h2>
      <ViewSetting legendClassName={styles.label} value={view} onChange={onViewChange} />
      <LightingSetting legendClassName={styles.label} />
      <QualitySetting legendClassName={styles.label} />
      <DeskCard />
      <RoomColors />
    </div>
  );
}
