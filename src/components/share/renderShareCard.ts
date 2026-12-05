import type { SceneSnapshot } from "@/components/scene/SceneCapture";
import type { CardPart } from "@/lib/share-card/card-parts";
import {
  CARD_COLORS,
  CARD_FALLBACK_FAMILY,
  CARD_LED_GLOW_ALPHA,
  CARD_TYPE,
  cardFont,
  rgba,
  vignetteEllipse,
} from "@/lib/share-card/card-style";
import type { ShareCardFormat } from "@/lib/share-card/formats";
import {
  layoutShareCard,
  type CardBox,
  type CardScene,
  type CardText,
  type ShareCardLayout,
} from "@/lib/share-card/layout";

interface RenderShareCardInput {
  format: ShareCardFormat;
  /** Título do setup; null sem título. */
  title: string | null;
  parts: readonly CardPart[];
  /** Link curto que aparece no rodapé. */
  link: string;
  snapshot: SceneSnapshot;
}

/** Variável que o `next/font` põe no `<html>` com a família da Archivo. */
const ARCHIVO_VARIABLE = "--font-archivo";

/**
 * Compõe o card num canvas 2D, no visual do site (fundo escuro com
 * vinheta, marca com o filete de LED, cena, peças e link), na mesma Archivo
 * da página, e devolve o PNG.
 */
export async function renderShareCard({
  format,
  title,
  parts,
  link,
  snapshot,
}: RenderShareCardInput): Promise<Blob> {
  const family = await loadCardFonts();
  const canvas = document.createElement("canvas");
  canvas.width = format.width;
  canvas.height = format.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("O navegador não deu um canvas 2D para o card.");

  const layout = layoutShareCard(
    format,
    { title, parts, link },
    (text, font) => {
      context.font = font;
      context.letterSpacing = "0px";
      return context.measureText(text).width;
    },
    family,
  );
  const scene = snapshot(layout.scene.width, layout.scene.height, layout.scene.fade);
  drawShareCard(context, layout, scene);
  return toPngBlob(canvas);
}

/**
 * A família da Archivo na página, já carregada em cada largura e peso do
 * card: o canvas não espera a fonte sozinho e desenharia na de reserva.
 */
async function loadCardFonts(): Promise<string> {
  const family =
    getComputedStyle(document.documentElement).getPropertyValue(ARCHIVO_VARIABLE).trim() ||
    CARD_FALLBACK_FAMILY;
  await Promise.all(
    Object.keys(CARD_TYPE).map((role) =>
      document.fonts.load(cardFont(role as keyof typeof CARD_TYPE, 32, family), "setupscape"),
    ),
  );
  return family;
}

function drawShareCard(
  context: CanvasRenderingContext2D,
  layout: ShareCardLayout,
  scene: CanvasImageSource,
): void {
  context.fillStyle = CARD_COLORS.background;
  context.fillRect(0, 0, layout.width, layout.height);

  const { x, y, width, height } = layout.scene;
  context.drawImage(scene, x, y, width, height);
  drawVignette(context, layout.scene);
  drawFades(context, layout.scene);
  drawVignette(context, { x: 0, y: 0, width: layout.width, height: layout.height });

  drawLed(context, layout);
  for (const dot of layout.dots) {
    context.beginPath();
    context.arc(dot.x, dot.y, dot.radius, 0, Math.PI * 2);
    context.fillStyle = dot.color;
    context.fill();
  }
  context.textAlign = "left";
  context.textBaseline = "middle";
  for (const text of layout.texts) drawText(context, text);
}

/** A vinheta do palco: elipse transparente até 40% e escura nos cantos da área. */
function drawVignette(context: CanvasRenderingContext2D, area: CardBox): void {
  const { cx, cy, rx, ry } = vignetteEllipse(area.width, area.height);
  context.save();
  context.translate(area.x + cx, area.y + cy);
  context.scale(rx, ry);
  const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1);
  gradient.addColorStop(0.4, rgba(CARD_COLORS.vignette, 0));
  gradient.addColorStop(1, rgba(CARD_COLORS.vignette));
  context.fillStyle = gradient;
  context.fillRect(-cx / rx, -cy / ry, area.width / rx, area.height / ry);
  context.restore();
}

/** As faixas em que a cena se funde no fundo: a cor do fundo na borda, transparente para dentro. */
function drawFades(context: CanvasRenderingContext2D, scene: CardScene): void {
  const { x, y, width, height, fade } = scene;
  const bands: [number, number, number, number, number, number, number, number][] = [
    [x, y, width, fade.top, x, y + fade.top, x, y],
    [x, y + height - fade.bottom, width, fade.bottom, x, y + height - fade.bottom, x, y + height],
    [x, y, fade.left, height, x + fade.left, y, x, y],
    [x + width - fade.right, y, fade.right, height, x + width - fade.right, y, x + width, y],
  ];
  for (const [left, top, bandWidth, bandHeight, fromX, fromY, toX, toY] of bands) {
    if (bandWidth <= 0 || bandHeight <= 0) continue;
    const gradient = context.createLinearGradient(fromX, fromY, toX, toY);
    gradient.addColorStop(0, rgba(CARD_COLORS.background, 0));
    gradient.addColorStop(1, rgba(CARD_COLORS.background));
    context.fillStyle = gradient;
    context.fillRect(left, top, bandWidth, bandHeight);
  }
}

/** O filete de LED, com o brilho do acento (`--glow-led`). */
function drawLed(context: CanvasRenderingContext2D, { led }: ShareCardLayout): void {
  context.save();
  context.shadowColor = rgba(led.color, CARD_LED_GLOW_ALPHA);
  context.shadowBlur = led.glow;
  context.beginPath();
  context.roundRect(led.x, led.y, led.width, led.height, led.height / 2);
  context.fillStyle = led.color;
  context.fill();
  context.restore();
}

/** Uma linha: com espaçamento entre letras (rótulos) e inclinada em volta do meio (marca). */
function drawText(context: CanvasRenderingContext2D, text: CardText): void {
  context.save();
  context.font = text.font;
  context.letterSpacing = `${text.tracking}px`;
  context.fillStyle = text.color;
  if (text.skew !== 0) {
    context.translate(0, text.y);
    context.transform(1, 0, Math.tan((text.skew * Math.PI) / 180), 1, 0, 0);
    context.fillText(text.text, text.x, 0);
  } else {
    context.fillText(text.text, text.x, text.y);
  }
  context.restore();
}

function toPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("O navegador não conseguiu gerar o PNG do card."));
    }, "image/png");
  });
}
