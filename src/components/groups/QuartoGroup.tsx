"use client";

import { ToggleChips, type Chip } from "@/components/ui/Chips";
import { blockReason } from "@/components/ui/choice";
import { ColorSwatches } from "@/components/ui/ColorSwatches";
import { FieldNote } from "@/components/ui/Field";
import { MoreOptions } from "@/components/ui/MoreOptions";
import { Fields } from "@/components/ui/Piece";
import { Range } from "@/components/ui/Range";
import { SwitchRow } from "@/components/ui/SwitchRow";
import { DEFAULT_ROOM_LIGHT_COLOR, LIGHT_PALETTE, WALL_PALETTE } from "@/lib/panel/colors";
import type { LedStripPlace } from "@/lib/scene/led-strips";
import { monitorItems } from "@/lib/scene/monitors";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { OwnLightColor } from "./OwnLightColor";

/** Por que a fita atrás do monitor não liga. */
export const NO_MONITOR_REASON = "Sem monitor na cena: escolha um monitor para acender a fita atrás dele.";
/** A fita atrás do monitor acesa, mas o monitor saiu: ela fica guardada sem aparecer. */
export const HIDDEN_STRIP_NOTE = "Sem monitor na cena: a fita atrás do monitor não aparece.";
/** Por que a fita da prateleira não liga. */
export const NO_SHELF_REASON = "Sem prateleira na cena: ponha a prateleira (em Decoração) para acender a fita dela.";
/** A fita da prateleira acesa numa cena sem prateleira: ela fica guardada sem aparecer. */
export const HIDDEN_SHELF_STRIP_NOTE = "Sem prateleira na cena: a fita da prateleira não aparece.";

const STRIP_LABELS: Readonly<Record<LedStripPlace, string>> = {
  mesa: "Sob a mesa",
  monitor: "Atrás do monitor",
  prateleira: "Na prateleira",
};

/**
 * Grupo Quarto: a parede, a luz colorida (que tinge o quarto e todo LED que
 * a segue) e a cor dela; em "Mais opções", a intensidade e as fitas de LED.
 */
export function QuartoGroup() {
  const wall = useSceneStore((state) => state.scene.quarto.cor_parede);
  const ambient = useSceneStore((state) => state.scene.ambiente);
  const setWallColor = useSceneStore((state) => state.setWallColor);
  const setRoomLightColor = useSceneStore((state) => state.setRoomLightColor);
  const setIntensity = useSceneStore((state) => state.setRoomLightIntensity);
  const removeRoomLight = useSceneStore((state) => state.removeRoomLight);
  const percent = ambient ? Math.round(ambient.intensidade * 100) : null;

  return (
    <Fields>
      <ColorSwatches
        label="Parede"
        spokenSuffix="do quarto"
        palette={WALL_PALETTE}
        value={wall}
        defaultColor={wall}
        onChange={setWallColor}
      />
      <SwitchRow
        label="Luz colorida"
        hint={ambient ? "Tinge o quarto e todo LED do setup" : "Luz branca, de dia ou de noite"}
        checked={ambient !== undefined}
        onChange={(on) => (on ? setRoomLightColor(DEFAULT_ROOM_LIGHT_COLOR) : removeRoomLight())}
      />
      {ambient && (
        <ColorSwatches
          label="Cor da luz"
          spokenSuffix="do quarto"
          palette={LIGHT_PALETTE}
          value={ambient.cor}
          defaultColor={ambient.cor}
          onChange={setRoomLightColor}
        />
      )}
      <MoreOptions summary={<StripsSummary percent={percent} />} spokenSuffix="do quarto">
        {ambient && percent !== null && (
          <Range
            label="Intensidade"
            spokenSuffix="da luz do quarto"
            value={percent}
            onChange={(value) => setIntensity(value / 100)}
          />
        )}
        <LedStrips />
      </MoreOptions>
    </Fields>
  );
}

function StripsSummary({ percent }: { percent: number | null }) {
  const strips = useSceneStore((state) => state.scene.fitas);
  const count = (["mesa", "monitor", "prateleira"] as const).filter((place) => strips?.[place] === true).length;
  const parts = [
    percent === null ? null : `${percent}%`,
    count === 0 ? "sem fitas" : count === 1 ? "1 fita" : `${count} fitas`,
  ];
  return <>{parts.filter(Boolean).join(", ")}</>;
}

/**
 * "Fitas de LED": sob a mesa, atrás do monitor e na prateleira. Sem monitor
 * (ou sem prateleira), a fita de lá fica bloqueada com o motivo. Acesa,
 * qualquer fita segue a luz do quarto, ou uma cor própria.
 */
function LedStrips() {
  const strips = useSceneStore((state) => state.scene.fitas);
  const hasMonitor = useSceneStore((state) => monitorItems(state.scene).length > 0);
  const hasShelf = useSceneStore((state) => state.scene.prateleira !== undefined);
  const roomColor = useSceneStore((state) => state.scene.ambiente?.cor);
  const setStrip = useSceneStore((state) => state.setLedStrip);
  const setColor = useSceneStore((state) => state.setLedStripColor);
  const followRoomLight = useSceneStore((state) => state.followRoomLightWithStrips);
  const on = (place: LedStripPlace) => strips?.[place] === true;
  const anyOn = on("mesa") || on("monitor") || on("prateleira");
  const chips: Chip<LedStripPlace>[] = [
    { value: "mesa", label: STRIP_LABELS.mesa, pressed: on("mesa") },
    {
      value: "monitor",
      label: STRIP_LABELS.monitor,
      pressed: on("monitor"),
      blocked: blockReason("Precisa do monitor", hasMonitor ? null : NO_MONITOR_REASON),
    },
    {
      value: "prateleira",
      label: STRIP_LABELS.prateleira,
      pressed: on("prateleira"),
      blocked: blockReason("Precisa da prateleira", hasShelf ? null : NO_SHELF_REASON),
    },
  ];
  const hidden = [
    on("monitor") && !hasMonitor ? HIDDEN_STRIP_NOTE : null,
    on("prateleira") && !hasShelf ? HIDDEN_SHELF_STRIP_NOTE : null,
  ].filter((note): note is string => note !== null);

  return (
    <>
      <ToggleChips
        label="Fitas de LED"
        chips={chips}
        onChange={setStrip}
        notes={hidden.map((note) => (
          <FieldNote key={note}>{note}</FieldNote>
        ))}
      />
      {anyOn && (
        <OwnLightColor
          label="Cor própria das fitas"
          of="das fitas de LED"
          own={strips?.cor !== undefined}
          color={strips?.cor ?? null}
          defaultColor={roomColor ?? DEFAULT_ROOM_LIGHT_COLOR}
          onOwnChange={(own) => (own ? setColor(roomColor ?? DEFAULT_ROOM_LIGHT_COLOR) : followRoomLight())}
          onChange={setColor}
        />
      )}
    </>
  );
}
