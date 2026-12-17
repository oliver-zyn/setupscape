"use client";

import { useId, useMemo, useState } from "react";
import { useModelManifest } from "@/components/groups/manifest-context";
import { useFitScene } from "@/components/groups/useFitScene";
import { ChoiceCards, ChoicePills } from "@/components/ui/ChoiceGroup";
import { blockReason, fullReason, type BlockReason, type Choice } from "@/components/ui/choice";
import { ColorSwatches } from "@/components/ui/ColorSwatches";
import { FieldHead, FieldNote } from "@/components/ui/Field";
import { PlusIcon } from "@/components/ui/icons";
import { MoreOptions } from "@/components/ui/MoreOptions";
import { RemoveButton } from "@/components/ui/Piece";
import { Row, Rows, RowTools } from "@/components/ui/Rows";
import { SwitchRow } from "@/components/ui/SwitchRow";
import { defaultItemColor, DEFAULT_ROOM_LIGHT_COLOR, ITEM_PALETTE } from "@/lib/panel/colors";
import { editErrorMessage } from "@/lib/panel/errors";
import { extraBlockedReason, extraHiddenNotice, SURFACE_LABELS } from "@/lib/panel/extras";
import { describeExtra } from "@/lib/pieces/describe";
import { EXTRA_TYPE_INFO, EXTRA_TYPES, extraVariantOf, hasVariants, type ExtraType } from "@/lib/pieces/options";
import { fixedPieceColor } from "@/lib/pieces/resolve";
import { assembleScene, roomDecorFit, wallShelfFit, type ExtraOutcome } from "@/lib/scene/assembly";
import { extraItems, extraSurface } from "@/lib/scene/edit";
import { extraPlaceOptions, extraVariantFit, hasPlaceChoice } from "@/lib/scene/extra-fit";
import { ROOM_DECOR_MODELS, type RoomDecorLayout } from "@/lib/scene/room-decor";
import { HEX_PANEL_FOLLOWS_ROOM, ROOM_DECOR_PIECES, type ItemOf, type RoomDecorPiece } from "@/lib/scene/schema";
import { SLOTS, type SceneSurface } from "@/lib/scene/slots";
import type { WallShelfBlocker } from "@/lib/scene/wall-shelf";
import { isMeasure } from "@/lib/ui/measure";
import { useSceneStore, useSceneStoreApi } from "@/store/SceneStoreProvider";
import { OwnLightColor } from "./OwnLightColor";
import styles from "./groups.module.css";

/** Quantas decorações a cena aceita. */
export const MAX_DECOR = SLOTS.extra.maxItems;

/** O texto do grupo vazio. */
export const EMPTY_DECOR_TEXT = `Plantas, pôsteres, luminárias e o que mais couber, até ${MAX_DECOR} na mesa, na prateleira e na parede.`;

/** Por que a prateleira não cabe na parede. */
export const SHELF_BLOCKED_REASONS: Readonly<Record<WallShelfBlocker, string>> = {
  poster: "Sem espaço na parede: o pôster ocupa o lugar da prateleira acima da mesa.",
  altura: "Os monitores sobem demais: não sobra parede para a prateleira acima deles.",
};

/** Por que o painel não cabe sob a prateleira (ela cabe). */
export const PANEL_BLOCKED_REASON =
  "Sem espaço sob a prateleira: os monitores, o braço e o pôster ocupam a parede dos dois lados.";

/** Por que a peça do quarto não cabe na cena (o tapete sempre cabe). */
export const DECOR_BLOCKED_REASONS: Readonly<Record<Exclude<RoomDecorPiece, "tapete">, string>> = {
  banquinho: "Sem espaço sob a mesa: o gaveteiro, o gabinete no chão e o que está embaixo dela ocupam o vão.",
  painel_ripado: "Sem espaço na parede atrás da mesa: o que encosta nela sobe demais para o painel ripado.",
};

const DECOR_TEXT: Readonly<Record<RoomDecorPiece, { name: string; where: string }>> = {
  tapete: { name: "Tapete felpudo", where: "No chão, sob a cadeira" },
  banquinho: { name: "Banquinho", where: "Sob a mesa" },
  painel_ripado: { name: "Painel ripado", where: "Na parede, atrás da mesa" },
};

const SURFACE_PHRASES: Readonly<Record<SceneSurface, string>> = {
  mesa: "Na mesa",
  prateleira: "Na prateleira",
  chao: "No chão",
  parede: "Na parede",
};

/** A peça do quarto pedida (ou a pedir) não tem lugar na cena; o motivo, ou `null` se cabe. */
export function decorBlockedReason(piece: RoomDecorPiece, layout: RoomDecorLayout): string | null {
  if (piece === "banquinho" && layout.stool === null) return DECOR_BLOCKED_REASONS.banquinho;
  if (piece === "painel_ripado" && layout.slatPanel === null) return DECOR_BLOCKED_REASONS.painel_ripado;
  return null;
}

/**
 * Chave do React: o `id` do extra, que não muda quando outro sai. Sem id
 * (cenas de antes dele), o tipo e quantos dele vêm antes.
 */
function extraKey(extras: readonly ItemOf<"extra">[], index: number): string {
  const extra = extras[index];
  if (extra?.id !== undefined) return `id-${extra.id}`;
  const before = extras.slice(0, index).filter((other) => other.tipo === extra?.tipo).length;
  return `${extra?.tipo ?? "extra"}-${before + 1}`;
}

/**
 * Grupo Decoração: as decorações da cena (as de mesa, prateleira, chão e
 * parede, a prateleira e as peças do quarto), uma linha cada, que abre a
 * cor, o estilo e "Onde fica"; e "Adicionar decoração", com a contagem. O
 * que não cabe fica com o motivo.
 */
export function DecoracaoGroup() {
  const scene = useSceneStore((state) => state.scene);
  const fitScene = useFitScene();
  const manifest = useModelManifest();
  const [open, setOpen] = useState<string[]>([]);
  const extras = extraItems(scene);
  const outcomes = useMemo(() => assembleScene(fitScene, manifest).extras, [fitScene, manifest]);
  const decorLayout = useMemo(() => roomDecorFit(scene, manifest), [scene, manifest]);
  const shelfOn = scene.prateleira !== undefined;
  const decorOn = ROOM_DECOR_PIECES.filter((piece) => scene.decoracao?.[piece] !== undefined);
  const empty = extras.length === 0 && !shelfOn && decorOn.length === 0;

  return (
    <div className={styles.stack}>
      {empty ? (
        <p className={styles.lead}>{EMPTY_DECOR_TEXT}</p>
      ) : (
        <Rows value={open} onValueChange={setOpen}>
          {extras.map((extra, index) => (
            <ExtraRow
              key={extraKey(extras, index)}
              rowKey={extraKey(extras, index)}
              index={index}
              item={extra}
              outcome={outcomes.find((outcome) => outcome.index === index)}
            />
          ))}
          {shelfOn && <ShelfRow />}
          {decorOn.map((piece) => (
            <DecorRow key={piece} piece={piece} reason={decorBlockedReason(piece, decorLayout)} />
          ))}
        </Rows>
      )}
      <AddDecor
        count={extras.length}
        decorLayout={decorLayout}
        onAdded={(key) => setOpen([key])}
      />
    </div>
  );
}

interface ExtraRowProps {
  rowKey: string;
  index: number;
  item: ItemOf<"extra">;
  /** Onde a cena montada pôs o extra, ou por que ele não aparece. */
  outcome: ExtraOutcome | undefined;
}

function ExtraRow({ rowKey, index, item, outcome }: ExtraRowProps) {
  const fitScene = useFitScene();
  const manifest = useModelManifest();
  const setExtraColor = useSceneStore((state) => state.setExtraColor);
  const setExtraSurface = useSceneStore((state) => state.setExtraSurface);
  const setExtraVariant = useSceneStore((state) => state.setExtraVariant);
  const removeExtra = useSceneStore((state) => state.removeExtra);
  const [error, setError] = useState<string | null>(null);
  const info = EXTRA_TYPE_INFO[item.tipo];
  const name = describeExtra(item).name;
  const surface = extraSurface(item);
  const places = useMemo(
    () => (hasPlaceChoice(item) ? extraPlaceOptions(fitScene, index, manifest) : []),
    [fitScene, manifest, index, item],
  );
  const variantBlocks = useMemo(() => {
    const blocks: Record<string, string> = {};
    if (!hasVariants(item.tipo)) return blocks;
    for (const variant of info.variants) {
      const fit = extraVariantFit(fitScene, index, variant.id, manifest);
      if (fit.blocked !== null) blocks[variant.id] = fit.blocked;
    }
    return blocks;
  }, [fitScene, manifest, index, item.tipo, info.variants]);
  const hidden = outcome?.blocker
    ? extraHiddenNotice(name, outcome.superficie, outcome.blocker, hasPlaceChoice(item))
    : null;

  function attempt(change: () => void) {
    try {
      change();
      setError(null);
    } catch (caught) {
      setError(editErrorMessage(caught));
    }
  }

  const variantChoices: Choice<string>[] = info.variants.map((variant) => ({
    value: variant.id,
    label: variant.label,
    measure: isMeasure(variant.label),
    blocked: blockReason("Não cabe", variantBlocks[variant.id] ?? null),
  }));
  const variant = extraVariantOf(item.tipo, item.variante).id;
  const variantLabel = info.variantLabel ?? "Estilo";

  return (
    <Row
      value={rowKey}
      name={name}
      summary={hidden ? "Não aparece na cena" : SURFACE_PHRASES[surface]}
      dot={item.cor ?? defaultItemColor(item)}
    >
      <div role="status">{hidden ? <FieldNote>{hidden}</FieldNote> : null}</div>
      {hasVariants(item.tipo) &&
        (variantChoices.length > 4 ? (
          <ChoiceCards
            label={variantLabel}
            spokenSuffix={`de ${name}`}
            choices={variantChoices}
            value={variant}
            onChange={(next) => attempt(() => setExtraVariant(index, next, manifest))}
            art={(id) => <PosterArt scale={info.variants.find((option) => option.id === id)?.escala?.x ?? 1} />}
            columns={5}
          />
        ) : (
          <ChoicePills
            label={variantLabel}
            spokenSuffix={`de ${name}`}
            choices={variantChoices}
            value={variant}
            onChange={(next) => attempt(() => setExtraVariant(index, next, manifest))}
          />
        ))}
      <ColorSwatches
        label="Cor"
        spokenSuffix={`de ${name}`}
        palette={ITEM_PALETTE}
        value={item.cor ?? null}
        defaultColor={defaultItemColor(item)}
        onChange={(cor) => setExtraColor(index, cor)}
        onReset={() => setExtraColor(index, null)}
      />
      {places.length > 1 && (
        <MoreOptions summary={SURFACE_LABELS[surface]} spokenSuffix={`de ${name}`}>
          <ChoicePills<SceneSurface>
            label="Onde fica"
            spokenSuffix={`de ${name}`}
            choices={places.map(({ superficie, blocker }) => ({
              value: superficie,
              label: SURFACE_LABELS[superficie],
              blocked: blockReason(
                "Não cabe",
                blocker === null ? null : extraBlockedReason(superficie, blocker),
              ),
            }))}
            value={surface}
            onChange={(next) => attempt(() => setExtraSurface(index, next, manifest))}
          />
        </MoreOptions>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <RowTools>
        <RemoveButton label={`Remover ${name}`} onClick={() => removeExtra(index)} />
      </RowTools>
    </Row>
  );
}

/** O pôster no tamanho dele, perto dos outros: o A3 é a medida. */
function PosterArt({ scale }: { scale: number }) {
  const width = 13 * scale;
  const height = 18 * scale;
  return (
    <svg viewBox="0 0 40 30" aria-hidden="true">
      <rect
        x={20 - width / 2}
        y={15 - height / 2}
        width={width}
        height={height}
        rx="1"
        fill="var(--color-art-screen)"
        stroke="var(--color-art-line)"
        strokeWidth="1.2"
      />
    </svg>
  );
}

/** A prateleira na parede: a cor e o painel hexagonal de LED, que segue a luz do quarto. */
function ShelfRow() {
  const scene = useSceneStore((state) => state.scene);
  const manifest = useModelManifest();
  const shelf = useSceneStore((state) => state.scene.prateleira);
  const roomColor = useSceneStore((state) => state.scene.ambiente?.cor);
  const setWallShelf = useSceneStore((state) => state.setWallShelf);
  const setShelfColor = useSceneStore((state) => state.setWallShelfColor);
  const resetShelfColor = useSceneStore((state) => state.resetWallShelfColor);
  const setHexPanel = useSceneStore((state) => state.setHexPanel);
  const setPanelColor = useSceneStore((state) => state.setHexPanelColor);
  const followRoomLight = useSceneStore((state) => state.followRoomLightWithHexPanel);
  const { shelfBlocker, panelBlocker } = useMemo(() => wallShelfFit(scene, manifest), [scene, manifest]);
  if (!shelf) return null;
  const color = shelf.cor ?? fixedPieceColor("wall_shelf");
  const panelOn = shelf.painel === true;
  const panelBlocked = !panelOn && panelBlocker === "espaco";
  const ownPanel = shelf.cor_painel !== undefined && shelf.cor_painel !== HEX_PANEL_FOLLOWS_ROOM;
  const hidden =
    shelfBlocker !== null
      ? `A prateleira não aparece. ${SHELF_BLOCKED_REASONS[shelfBlocker]}`
      : panelOn && panelBlocker === "espaco"
        ? `O painel hexagonal não aparece. ${PANEL_BLOCKED_REASON}`
        : null;

  return (
    <Row
      value="prateleira"
      name="Prateleira"
      summary={hidden && shelfBlocker !== null ? "Não aparece na cena" : "Na parede, acima da mesa"}
      dot={color}
    >
      <div role="status">{hidden ? <FieldNote>{hidden}</FieldNote> : null}</div>
      <ColorSwatches
        label="Cor"
        spokenSuffix="da prateleira"
        palette={ITEM_PALETTE}
        value={shelf.cor ?? null}
        defaultColor={fixedPieceColor("wall_shelf")}
        onChange={setShelfColor}
        onReset={resetShelfColor}
      />
      <SwitchRow
        label="Painel hexagonal de LED"
        hint={panelOn ? "Sob a prateleira" : "Uma luz em colmeia sob a prateleira"}
        checked={panelOn}
        onChange={setHexPanel}
        blocked={panelBlocked ? PANEL_BLOCKED_REASON : null}
      />
      {panelOn && (
        <OwnLightColor
          label="Cor própria do painel"
          of="do painel hexagonal"
          own={ownPanel}
          color={ownPanel ? (shelf.cor_painel ?? null) : null}
          defaultColor={roomColor ?? DEFAULT_ROOM_LIGHT_COLOR}
          onOwnChange={(own) => (own ? setPanelColor(roomColor ?? DEFAULT_ROOM_LIGHT_COLOR) : followRoomLight())}
          onChange={setPanelColor}
        />
      )}
      <RowTools>
        <RemoveButton label="Remover prateleira" onClick={() => setWallShelf(false)} />
      </RowTools>
    </Row>
  );
}

function DecorRow({ piece, reason }: { piece: RoomDecorPiece; reason: string | null }) {
  const request = useSceneStore((state) => state.scene.decoracao?.[piece]);
  const setRoomDecor = useSceneStore((state) => state.setRoomDecor);
  const setColor = useSceneStore((state) => state.setRoomDecorColor);
  const resetColor = useSceneStore((state) => state.resetRoomDecorColor);
  if (request === undefined) return null;
  const text = DECOR_TEXT[piece];
  const defaultColor = fixedPieceColor(ROOM_DECOR_MODELS[piece]);
  return (
    <Row
      value={piece}
      name={text.name}
      summary={reason ? "Não aparece na cena" : text.where}
      dot={request.cor ?? defaultColor}
    >
      <div role="status">{reason ? <FieldNote>{`${text.name} não aparece. ${reason}`}</FieldNote> : null}</div>
      <ColorSwatches
        label="Cor"
        spokenSuffix={`do ${text.name.toLowerCase()}`}
        palette={ITEM_PALETTE}
        value={request.cor ?? null}
        defaultColor={defaultColor}
        onChange={(cor) => setColor(piece, cor)}
        onReset={() => resetColor(piece)}
      />
      <RowTools>
        <RemoveButton label={`Remover ${text.name.toLowerCase()}`} onClick={() => setRoomDecor(piece, false)} />
      </RowTools>
    </Row>
  );
}

interface AddOption {
  key: string;
  label: string;
  blocked: BlockReason | null;
  add: () => string | null;
}

interface AddDecorProps {
  count: number;
  decorLayout: RoomDecorLayout;
  /** A linha da peça que entrou, para abrir. */
  onAdded: (rowKey: string) => void;
}

/**
 * "Adicionar decoração": um botão por tipo (o estilo e o tamanho se escolhem
 * depois, na linha dela), e a prateleira e as peças do quarto que ainda não
 * estão na cena. A contagem diz quantas decorações cabem; a regra só aparece
 * quando a cena chega ao limite.
 */
function AddDecor({ count, decorLayout, onAdded }: AddDecorProps) {
  const labelId = useId();
  const reasonId = useId();
  const scene = useSceneStore((state) => state.scene);
  const manifest = useModelManifest();
  const addExtra = useSceneStore((state) => state.addExtra);
  const setWallShelf = useSceneStore((state) => state.setWallShelf);
  const setRoomDecor = useSceneStore((state) => state.setRoomDecor);
  const store = useSceneStoreApi();
  const [error, setError] = useState<string | null>(null);
  const shelfBlocker = useMemo(() => wallShelfFit(scene, manifest).shelfBlocker, [scene, manifest]);
  const full = count >= MAX_DECOR;
  const limit = blockReason(
    "Limite da cena",
    full ? `A cena já tem ${MAX_DECOR} decorações: tire uma antes de pôr outra.` : null,
  );

  const extraOptions: AddOption[] = EXTRA_TYPES.map((tipo: ExtraType) => ({
    key: tipo,
    label: EXTRA_TYPE_INFO[tipo].label,
    blocked: limit,
    add: () => {
      addExtra({ tipo }, undefined, manifest);
      return null;
    },
  }));
  const roomOptions: AddOption[] = [];
  if (scene.prateleira === undefined) {
    roomOptions.push({
      key: "prateleira",
      label: "Prateleira",
      blocked: blockReason("Não cabe na parede", shelfBlocker === null ? null : SHELF_BLOCKED_REASONS[shelfBlocker]),
      add: () => {
        setWallShelf(true);
        return "prateleira";
      },
    });
  }
  for (const piece of ROOM_DECOR_PIECES) {
    if (scene.decoracao?.[piece] !== undefined) continue;
    roomOptions.push({
      key: piece,
      label: DECOR_TEXT[piece].name,
      blocked: blockReason("Não cabe", decorBlockedReason(piece, decorLayout)),
      add: () => {
        setRoomDecor(piece, true);
        return piece;
      },
    });
  }
  const options = [...extraOptions, ...roomOptions];
  const blocked = options.filter((option) => option.blocked);

  function choose(option: AddOption) {
    if (option.blocked) return;
    try {
      const rowKey = option.add();
      setError(null);
      const extras = extraItems(store.getState().scene);
      onAdded(rowKey ?? extraKey(extras, extras.length - 1));
    } catch (caught) {
      setError(editErrorMessage(caught));
    }
  }

  return (
    <section className={styles.add} aria-labelledby={labelId}>
      <FieldHead
        labelId={labelId}
        label="Adicionar decoração"
        value={
          <span className={styles.counter}>
            {count} de {MAX_DECOR}
          </span>
        }
      />
      <div className={styles.addList}>
        {options.map((option) => (
          <button
            key={option.key}
            type="button"
            className={styles.addChip}
            aria-disabled={option.blocked ? true : undefined}
            aria-describedby={option.blocked ? `${reasonId}-${option.key}` : undefined}
            data-blocked={option.blocked ? "" : undefined}
            onClick={() => choose(option)}
          >
            <PlusIcon />
            {option.label}
          </button>
        ))}
      </div>
      {blocked.map((option) => (
        <span key={option.key} id={`${reasonId}-${option.key}`} hidden>
          {option.blocked ? fullReason(option.blocked) : null}
        </span>
      ))}
      {full && <FieldNote>{limit ? fullReason(limit) : null}</FieldNote>}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
