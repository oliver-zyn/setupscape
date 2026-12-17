"use client";

import { useEffect, useMemo, useRef } from "react";
import { useModelManifest } from "@/components/groups/manifest-context";
import { ChoiceCards, ChoicePills } from "@/components/ui/ChoiceGroup";
import type { Choice } from "@/components/ui/choice";
import { ColorSwatches } from "@/components/ui/ColorSwatches";
import { FieldNote } from "@/components/ui/Field";
import { PlusIcon } from "@/components/ui/icons";
import { MoreOptions } from "@/components/ui/MoreOptions";
import { AddList, Piece, SoftButton } from "@/components/ui/Piece";
import { SwitchRow } from "@/components/ui/SwitchRow";
import { KEYBOARD_FORMAT_LABELS, KEYBOARD_FORMATS, type KeyboardFormat } from "@/lib/models/keyboard-layouts";
import { defaultItemColor, ITEM_PALETTE } from "@/lib/panel/colors";
import { describeDeskmat, describeKeyboard, describeMouse } from "@/lib/pieces/describe";
import { DESKMAT_SIZE_INFO, DESKMAT_SIZES, type DeskmatSize } from "@/lib/pieces/options";
import { deskmatPiece, fixedPieceColor } from "@/lib/pieces/resolve";
import { wristRestFit } from "@/lib/scene/assembly";
import { boxSizeOf } from "@/lib/scene/assembly-body";
import { DESKMAT_PATTERN_LABELS, drawDeskmatPattern, normalizeDeskmatColor } from "@/lib/scene/deskmat-pattern";
import type { MainSlotId } from "@/lib/scene/edit";
import type { ItemOf } from "@/lib/scene/schema";
import { DESKMAT_PATTERNS, type DeskmatPattern } from "@/lib/scene/slots";
import type { WristRestBlocker } from "@/lib/scene/wrist-rest";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { KeyboardArt } from "./art";

/** Por que o apoio de pulso não cabe: o motivo curto à mostra e a frase inteira. */
const WRIST_REST_REASONS: Readonly<Record<WristRestBlocker, { reason: string; detail: string }>> = {
  sem_teclado: {
    reason: "Precisa do teclado",
    detail: "O apoio de pulso aparece quando o teclado estiver na cena.",
  },
  espaco: {
    reason: "Não cabe nesta mesa",
    detail: "Sem espaço na frente do teclado: o apoio passaria da borda da frente da mesa.",
  },
};

const KEYBOARD_CHOICES: readonly Choice<KeyboardFormat>[] = KEYBOARD_FORMATS.map((value) => ({
  value,
  label: KEYBOARD_FORMAT_LABELS[value],
}));

const DESKMAT_CHOICES: readonly Choice<DeskmatSize>[] = DESKMAT_SIZES.map((value) => {
  const { kind, widthCm, depthCm } = DESKMAT_SIZE_INFO[value];
  return kind === "Mousepad"
    ? { value, label: "Mousepad", spoken: `Mousepad, ${widthCm} por ${depthCm} centímetros` }
    : { value, label: `${widthCm} cm`, spoken: `${widthCm} por ${depthCm} centímetros`, measure: true };
});

const PATTERN_CHOICES: readonly Choice<DeskmatPattern>[] = DESKMAT_PATTERNS.map((value) => ({
  value,
  label: DESKMAT_PATTERN_LABELS[value],
}));

type PeripheralSlot = Extract<MainSlotId, "teclado" | "mouse" | "tapete">;

const ADD_LABELS: Readonly<Record<PeripheralSlot, string>> = {
  teclado: "Adicionar teclado",
  mouse: "Adicionar mouse",
  tapete: "Adicionar tapete de mesa",
};

function useSlotItem<S extends PeripheralSlot>(slot: S): ItemOf<S> | null {
  return useSceneStore((state) => {
    const item = state.scene.itens.find((candidate) => candidate.slot === slot);
    return (item as ItemOf<S> | undefined) ?? null;
  });
}

/**
 * Grupo Periféricos: o teclado (formato, cor e, em "Mais opções", o apoio
 * de pulso), o mouse (cor) e o tapete de mesa (tamanho, cor e, em "Mais
 * opções", o desenho). Peça que não está na cena vira um botão de pôr.
 */
export function PerifericosGroup() {
  const keyboard = useSlotItem("teclado");
  const mouse = useSlotItem("mouse");
  const deskmat = useSlotItem("tapete");
  const addSlotItem = useSceneStore((state) => state.addSlotItem);
  const missing = (["teclado", "mouse", "tapete"] as const).filter(
    (slot) => ({ teclado: keyboard, mouse, tapete: deskmat })[slot] === null,
  );
  const addsRef = useRef<HTMLDivElement>(null);
  const missingKey = missing.join(" ");
  const previousMissing = useRef(missingKey);

  // Tirada uma peça, o foco vai para o botão de pôr ela de volta (o "Remover"
  // sumiu). Os botões seguem a ordem de `missing`.
  useEffect(() => {
    const before = previousMissing.current.split(" ");
    const now = missingKey === "" ? [] : missingKey.split(" ");
    const removed = now.findIndex((slot) => !before.includes(slot));
    if (removed >= 0) addsRef.current?.querySelectorAll<HTMLButtonElement>("button")[removed]?.focus();
    previousMissing.current = missingKey;
  }, [missingKey]);

  return (
    <>
      {keyboard && <KeyboardPiece item={keyboard} />}
      {mouse && <MousePiece item={mouse} />}
      {deskmat && <DeskmatPiece item={deskmat} />}
      {missing.length > 0 && (
        <AddList ref={addsRef}>
          {missing.map((slot) => (
            <SoftButton key={slot} icon={<PlusIcon />} wide onClick={() => addSlotItem(slot)}>
              {ADD_LABELS[slot]}
            </SoftButton>
          ))}
        </AddList>
      )}
    </>
  );
}

function KeyboardPiece({ item }: { item: ItemOf<"teclado"> }) {
  const setKeyboardFormat = useSceneStore((state) => state.setKeyboardFormat);
  const setSlotColor = useSceneStore((state) => state.setSlotColor);
  const removeSlotItem = useSceneStore((state) => state.removeSlotItem);
  return (
    <Piece name="Teclado" summary={describeKeyboard(item).name} onRemove={() => removeSlotItem("teclado")}>
      <ChoiceCards<KeyboardFormat>
        label="Formato"
        spokenSuffix="do teclado"
        choices={KEYBOARD_CHOICES}
        value={item.formato}
        onChange={setKeyboardFormat}
        art={(formato) => <KeyboardArt format={formato} />}
        columns={3}
      />
      <ColorSwatches
        label="Cor"
        spokenSuffix="do teclado"
        palette={ITEM_PALETTE}
        value={item.cor ?? null}
        defaultColor={defaultItemColor(item)}
        onChange={(cor) => setSlotColor("teclado", cor)}
        onReset={() => setSlotColor("teclado", null)}
      />
      <MoreOptions summary={item.apoio_pulso ? "Com apoio de pulso" : "Sem apoio de pulso"} spokenSuffix="do teclado">
        <WristRest request={item.apoio_pulso} />
      </MoreOptions>
    </Piece>
  );
}

/**
 * "Apoio de pulso": se não cabe na mesa, o interruptor fica parado e diz
 * por quê. Se o apoio ligado deixa de caber (outra mesa, outro teclado), ele
 * continua ligado (dá para tirar) e o aviso diz que não aparece.
 */
function WristRest({ request }: { request: ItemOf<"teclado">["apoio_pulso"] }) {
  const scene = useSceneStore((state) => state.scene);
  const manifest = useModelManifest();
  const setWristRest = useSceneStore((state) => state.setWristRest);
  const setColor = useSceneStore((state) => state.setWristRestColor);
  const resetColor = useSceneStore((state) => state.resetWristRestColor);
  const blocker = useMemo(() => wristRestFit(scene, manifest).blocker, [scene, manifest]);
  const on = request !== undefined;
  const reason = blocker === null ? null : WRIST_REST_REASONS[blocker];
  return (
    <>
      <SwitchRow
        label="Apoio de pulso"
        hint={on ? "Na frente do teclado" : "Uma almofada na frente do teclado"}
        checked={on}
        onChange={setWristRest}
        blocked={!on && reason ? reason.detail : null}
      />
      <div role="status">
        {on && reason ? <FieldNote>O apoio de pulso não aparece. {reason.detail}</FieldNote> : null}
      </div>
      {on && (
        <ColorSwatches
          label="Cor do apoio"
          spokenSuffix="de pulso"
          palette={ITEM_PALETTE}
          value={request.cor ?? null}
          defaultColor={fixedPieceColor("wrist_rest")}
          onChange={setColor}
          onReset={resetColor}
        />
      )}
    </>
  );
}

function MousePiece({ item }: { item: ItemOf<"mouse"> }) {
  const setSlotColor = useSceneStore((state) => state.setSlotColor);
  const removeSlotItem = useSceneStore((state) => state.removeSlotItem);
  return (
    <Piece name="Mouse" summary={describeMouse(item).name} onRemove={() => removeSlotItem("mouse")}>
      <ColorSwatches
        label="Cor"
        spokenSuffix="do mouse"
        palette={ITEM_PALETTE}
        value={item.cor ?? null}
        defaultColor={defaultItemColor(item)}
        onChange={(cor) => setSlotColor("mouse", cor)}
        onReset={() => setSlotColor("mouse", null)}
      />
    </Piece>
  );
}

function DeskmatPiece({ item }: { item: ItemOf<"tapete"> }) {
  const setDeskmatSize = useSceneStore((state) => state.setDeskmatSize);
  const setDeskmatPattern = useSceneStore((state) => state.setDeskmatPattern);
  const setSlotColor = useSceneStore((state) => state.setSlotColor);
  const removeSlotItem = useSceneStore((state) => state.removeSlotItem);
  const { kind, widthCm, depthCm } = DESKMAT_SIZE_INFO[item.tamanho];
  const pattern = item.desenho ?? "liso";
  const mat = matOf(item);
  return (
    <Piece name="Tapete de mesa" summary={describeDeskmat(item).name} onRemove={() => removeSlotItem("tapete")}>
      <ChoicePills<DeskmatSize>
        label="Tamanho"
        spokenSuffix="do tapete"
        valueLabel={kind === "Mousepad" ? `Mousepad, ${widthCm} × ${depthCm} cm` : `${widthCm} × ${depthCm} cm`}
        choices={DESKMAT_CHOICES}
        value={item.tamanho}
        onChange={setDeskmatSize}
      />
      <ColorSwatches
        label="Cor"
        spokenSuffix="do tapete"
        palette={ITEM_PALETTE}
        value={item.cor ?? null}
        defaultColor={defaultItemColor(item)}
        onChange={(cor) => setSlotColor("tapete", cor)}
        onReset={() => setSlotColor("tapete", null)}
      />
      <MoreOptions summary={DESKMAT_PATTERN_LABELS[pattern]} spokenSuffix="do tapete">
        <ChoiceCards<DeskmatPattern>
          label="Desenho"
          spokenSuffix="do tapete"
          choices={PATTERN_CHOICES}
          value={pattern}
          onChange={setDeskmatPattern}
          art={(choice) => <PatternThumbnail choice={choice} {...mat} />}
          columns={3}
          size="screen"
        />
      </MoreOptions>
    </Piece>
  );
}

/** A cor e a largura e o fundo reais do tapete: o modelo-base com a escala do tamanho. */
function matOf(item: Pick<ItemOf<"tapete">, "tamanho" | "cor">): { color: string; width: number; depth: number } {
  const { params } = deskmatPiece(item);
  const [width, , depth] = boxSizeOf("deskmat");
  return {
    color: normalizeDeskmatColor(params.cor),
    width: width * (params.escala?.x ?? 1),
    depth: depth * (params.escala?.z ?? 1),
  };
}

/** A miniatura tem o dobro da largura em que aparece, para ficar nítida. */
const THUMBNAIL_WIDTH = 128;

/** Miniatura decorativa do desenho, na cor e na proporção do tapete. */
function PatternThumbnail({
  choice,
  color,
  width,
  depth,
}: {
  choice: DeskmatPattern;
  color: string;
  width: number;
  depth: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const height = Math.max(1, Math.round((THUMBNAIL_WIDTH * depth) / width));
  useEffect(() => {
    const context = canvasRef.current?.getContext("2d");
    if (!context) return;
    if (choice === "liso") {
      context.fillStyle = color;
      context.fillRect(0, 0, THUMBNAIL_WIDTH, height);
    } else {
      drawDeskmatPattern(context, { theme: choice, color, width, depth }, THUMBNAIL_WIDTH, height);
    }
  }, [choice, color, width, depth, height]);
  return <canvas ref={canvasRef} width={THUMBNAIL_WIDTH} height={height} />;
}
