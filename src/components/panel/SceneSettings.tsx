"use client";

import { useId } from "react";
import { CAMERA_VIEW_IDS, CAMERA_VIEWS, type CameraViewId } from "@/components/scene/camera";
import { useLightingPreference, useQualityChoice, type QualityChoice } from "@/components/scene/useViewPreferences";
import { SegmentedControl, type SegmentedOption } from "@/components/ui/SegmentedControl";
import { LIGHTING_LABELS, LIGHTING_MODES, type LightingMode } from "@/lib/scene/lighting";
import {
  QUALITY_PREFERENCE_LABELS,
  QUALITY_PREFERENCES,
  type QualityPreference,
} from "@/lib/scene/quality";
import { LIGHTING_SHORTCUT, VIEW_SHORTCUT } from "@/lib/ui/scene-shortcuts";
import { useViewStore } from "@/store/view-store";
import styles from "./SceneSettings.module.css";

const VIEW_OPTIONS: readonly SegmentedOption<CameraViewId>[] = CAMERA_VIEW_IDS.map((id) => ({
  value: id,
  label: CAMERA_VIEWS[id].label,
  spokenHint: CAMERA_VIEWS[id].spokenHint,
}));

const LIGHTING_OPTIONS: readonly SegmentedOption<LightingMode>[] = LIGHTING_MODES.map((mode) => ({
  value: mode,
  label: LIGHTING_LABELS[mode],
}));

/** "Automática" não cabe na pílula de quatro opções do painel: lá ela é "Auto". */
const QUALITY_OPTIONS: readonly SegmentedOption<QualityPreference>[] = QUALITY_PREFERENCES.map(
  (preference) => ({
    value: preference,
    label: preference === "auto" ? "Auto" : QUALITY_PREFERENCE_LABELS[preference],
  }),
);

interface SettingProps {
  /** Aparência da legenda: o rótulo de seção do painel, ou escondida (no cabeçalho). */
  legendClassName?: string;
  /** fill no painel (a largura toda), fit no cabeçalho. */
  layout?: "fill" | "fit";
}

interface ViewSettingProps extends SettingProps {
  value: CameraViewId;
  onChange: (view: CameraViewId) => void;
}

/** Frente ou 3/4. A vista mora na casca do editor (não é guardada); `V` alterna. */
export function ViewSetting({ value, onChange, ...look }: ViewSettingProps) {
  return (
    <SegmentedControl
      legend="Vista"
      options={VIEW_OPTIONS}
      value={value}
      onChange={onChange}
      shortcut={VIEW_SHORTCUT}
      {...look}
    />
  );
}

/** Dia ou noite, guardada no navegador e independente do tema do site; `L` alterna. */
export function LightingSetting(look: SettingProps) {
  const lighting = useLightingPreference();
  const setLighting = useViewStore((state) => state.setLighting);
  return (
    <SegmentedControl
      legend="Luz"
      options={LIGHTING_OPTIONS}
      value={lighting}
      onChange={setLighting}
      shortcut={LIGHTING_SHORTCUT}
      {...look}
    />
  );
}

/**
 * O texto de apoio da qualidade: o nível que o automático usa neste
 * aparelho, ou a queda para a Baixa depois de uma falha dos efeitos. Com um
 * nível fixo que vale, nada.
 */
export function qualityNote({ preference, deviceLevel, effectsFailed }: QualityChoice): string {
  if (effectsFailed) {
    return "Os efeitos falharam neste navegador; a cena está na Baixa.";
  }
  if (preference === "auto") {
    return `Neste aparelho, o automático usa a ${QUALITY_PREFERENCE_LABELS[deviceLevel]}.`;
  }
  return "";
}

/** Auto, Alta, Média ou Baixa, guardada no navegador. Só no painel (sem atalho). */
export function QualitySetting(look: SettingProps) {
  const noteId = useId();
  const quality = useQualityChoice();
  const setQuality = useViewStore((state) => state.setQuality);
  return (
    <div>
      <SegmentedControl
        legend="Qualidade"
        options={QUALITY_OPTIONS}
        value={quality.preference}
        onChange={setQuality}
        describedBy={noteId}
        {...look}
      />
      <p id={noteId} role="status" className={styles.note}>
        {qualityNote(quality)}
      </p>
    </div>
  );
}
