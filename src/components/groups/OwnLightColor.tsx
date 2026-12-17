"use client";

import { ColorSwatches } from "@/components/ui/ColorSwatches";
import { SwitchRow } from "@/components/ui/SwitchRow";
import { LIGHT_PALETTE } from "@/lib/panel/colors";

interface OwnLightColorProps {
  /** O nome do interruptor ("Cor de LED própria", "Cor própria da barra"). */
  label: string;
  /** De quem é a luz, para o leitor de tela ("do PC", "da barra de luz"). */
  of: string;
  /** Desligado, a peça segue a luz do quarto. */
  own: boolean;
  /** A cor própria escolhida; `null` é a padrão da peça. */
  color: string | null;
  defaultColor: string;
  onOwnChange: (own: boolean) => void;
  onChange: (hex: string) => void;
  /** Volta à cor padrão da peça; sem ele, toda amostra grava a cor. */
  onReset?: () => void;
}

/**
 * Toda luz do setup segue a luz do quarto por padrão. Ligado, este
 * interruptor dá à peça uma cor só dela, na paleta das luzes.
 */
export function OwnLightColor({
  label,
  of,
  own,
  color,
  defaultColor,
  onOwnChange,
  onChange,
  onReset,
}: OwnLightColorProps) {
  return (
    <>
      <SwitchRow
        label={label}
        hint={own ? "Uma cor só desta peça" : "Desligado, segue a luz do quarto"}
        checked={own}
        onChange={onOwnChange}
      />
      {own && (
        <ColorSwatches
          label="Cor da luz"
          spokenSuffix={of}
          palette={LIGHT_PALETTE}
          value={color}
          defaultColor={defaultColor}
          onChange={onChange}
          onReset={onReset}
        />
      )}
    </>
  );
}
