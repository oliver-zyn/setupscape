"use client";

import { CAMERA_VIEW_IDS, CAMERA_VIEWS, type CameraViewId } from "@/components/scene/camera-views";
import type { QualityChoice } from "@/components/scene/useViewPreferences";
import { SegmentedControl, type SegmentedOption } from "@/components/ui/SegmentedControl";
import { LIGHTING_LABELS, LIGHTING_MODES, type LightingMode } from "@/lib/scene/lighting-mode";
import { QUALITY_PREFERENCE_LABELS } from "@/lib/scene/quality";
import { LIGHTING_SHORTCUT, VIEW_SHORTCUT } from "@/lib/ui/scene-shortcuts";

const VIEW_OPTIONS: readonly SegmentedOption<CameraViewId>[] = CAMERA_VIEW_IDS.map((id) => ({
  value: id,
  label: CAMERA_VIEWS[id].label,
  spokenHint: CAMERA_VIEWS[id].spokenHint,
}));

const LIGHTING_OPTIONS: readonly SegmentedOption<LightingMode>[] = LIGHTING_MODES.map((mode) => ({
  value: mode,
  label: LIGHTING_LABELS[mode],
}));

interface SettingProps {
  /** Aparência da legenda: o rótulo de seção do painel, ou escondida (no cabeçalho). */
  legendClassName?: string;
  /** fill no painel (a largura toda), fit no cabeçalho. */
  layout?: "fill" | "fit";
}

interface ViewSettingProps extends SettingProps {
  /** A vista marcada; `null` depois que a pessoa gira ou aproxima a câmera (escolher uma volta para ela). */
  value: CameraViewId | null;
  onChange: (view: CameraViewId) => void;
}

/** Frente ou 3/4, os pontos de partida da câmera. A vista mora na casca (não é guardada); `V` alterna. */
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

interface LightingSettingProps extends SettingProps {
  value: LightingMode;
  onChange: (lighting: LightingMode) => void;
}

/** Dia ou noite; `L` alterna. Quem usa decide de onde vem (o setup, a preferência). */
export function LightingSetting({ value, onChange, ...look }: LightingSettingProps) {
  return (
    <SegmentedControl
      legend="Luz"
      options={LIGHTING_OPTIONS}
      value={value}
      onChange={onChange}
      shortcut={LIGHTING_SHORTCUT}
      {...look}
    />
  );
}

/**
 * O texto de apoio da qualidade: o nível que o automático usa neste
 * aparelho, ou a queda para a Baixa depois de uma falha dos efeitos. Com um
 * nível fixo que vale, o que cada nível faz.
 */
export function qualityNote({ preference, deviceLevel, effectsFailed }: QualityChoice): string {
  if (effectsFailed) {
    return "Os efeitos falharam neste navegador; a cena está na Baixa.";
  }
  if (preference === "auto") {
    return `No Auto, a cena se ajusta ao aparelho. Aqui, ela usa a ${QUALITY_PREFERENCE_LABELS[deviceLevel]}.`;
  }
  return "";
}
