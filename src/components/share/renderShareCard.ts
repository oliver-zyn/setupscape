import type { CardPart } from "@/lib/share-card/card-parts";
import type { ShareCardFormat } from "@/lib/share-card/formats";
import {
  CARD_COLORS,
  layoutShareCard,
  type CardRect,
  type ShareCardLayout,
} from "@/lib/share-card/layout";
import type { SceneSnapshot } from "@/components/scene/SceneCapture";

interface RenderShareCardInput {
  format: ShareCardFormat;
  /** Título do setup, abaixo da marca; null sem título. */
  title: string | null;
  parts: readonly CardPart[];
  /** Link curto que aparece no rodapé. */
  link: string;
  snapshot: SceneSnapshot;
}

/** Compõe o card num canvas 2D (marca, título, cena capturada, peças e link) e devolve o PNG. */
export async function renderShareCard({
  format,
  title,
  parts,
  link,
  snapshot,
}: RenderShareCardInput): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = format.width;
  canvas.height = format.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("O navegador não deu um canvas 2D para o card.");

  const layout = layoutShareCard(format, { title, parts, link }, (text, font) => {
    context.font = font;
    return context.measureText(text).width;
  });
  const scene = snapshot(layout.scene.width, layout.scene.height);
  drawShareCard(context, layout, scene);
  return toPngBlob(canvas);
}

function drawShareCard(
  context: CanvasRenderingContext2D,
  layout: ShareCardLayout,
  scene: CanvasImageSource,
): void {
  context.fillStyle = CARD_COLORS.background;
  context.fillRect(0, 0, layout.width, layout.height);

  const { x, y, width, height } = layout.scene;
  context.save();
  roundedPath(context, layout.scene);
  context.clip();
  context.drawImage(scene, x, y, width, height);
  context.restore();
  roundedPath(context, layout.scene);
  strokeBorder(context);

  if (layout.panel) {
    roundedPath(context, layout.panel);
    context.fillStyle = CARD_COLORS.surface;
    context.fill();
    strokeBorder(context);
  }

  context.textAlign = "left";
  context.textBaseline = "middle";
  for (const text of layout.texts) {
    context.font = text.font;
    context.fillStyle = text.color;
    context.fillText(text.text, text.x, text.y);
  }
}

function roundedPath(context: CanvasRenderingContext2D, rect: CardRect): void {
  context.beginPath();
  context.roundRect(rect.x, rect.y, rect.width, rect.height, rect.radius);
}

function strokeBorder(context: CanvasRenderingContext2D): void {
  context.lineWidth = 2;
  context.strokeStyle = CARD_COLORS.border;
  context.stroke();
}

function toPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("O navegador não conseguiu gerar o PNG do card."));
    }, "image/png");
  });
}
