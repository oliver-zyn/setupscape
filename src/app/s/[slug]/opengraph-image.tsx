import { headers } from "next/headers";
import { ImageResponse } from "next/og";
import {
  getCatalogRepository,
  getSetupImageStore,
  getSetupRepository,
} from "@/lib/server/repositories";
import {
  CARD_COLORS,
  CARD_LED_GLOW_ALPHA,
  CARD_TYPE,
  CARD_VIGNETTE,
  cardColorChannels,
  rgba,
  vignetteEllipse,
} from "@/lib/share-card/card-style";
import { OG_CARD_FORMAT } from "@/lib/share-card/formats";
import {
  layoutShareCard,
  type CardBox,
  type CardScene,
  type ShareCardContent,
  type ShareCardLayout,
} from "@/lib/share-card/layout";
import { sharedSetupHeading } from "@/lib/share-card/metadata";
import {
  loadOgCardContent,
  OG_GENERIC_HEADLINE,
  OG_GENERIC_LINK_PREFIX,
  type OgCardContent,
} from "@/lib/share-card/og-card";
import { loadOgFonts, type OgFonts } from "@/lib/share-card/og-fonts";
import { shortSetupLink } from "@/lib/share-card/short-link";
import { resolvePublicOrigin } from "@/lib/setups/public-origin";
import { SETUP_IMAGE_TYPE } from "@/lib/setups/setup-image";
import { SITE_DESCRIPTION } from "@/lib/site";

export const alt = "Setup compartilhado no Setupscape, com as peças principais";
export const size = { width: OG_CARD_FORMAT.width, height: OG_CARD_FORMAT.height };
export const contentType = "image/png";
/** Lê o setup a cada pedido: ele pode expirar ou mudar de cena. */
export const dynamic = "force-dynamic";

/** Uma hora em cache: o dono pode trocar as peças e o link sem conta expira. */
const CACHE_CONTROL = "public, max-age=3600";

/**
 * Prévia do link `/s/[slug]` em redes e mensagens, no visual do card: fundo
 * escuro com vinheta, a cena à esquerda (a imagem guardada ao salvar) e a
 * marca, o título, as peças e o link à direita, nas instâncias estáticas da
 * Archivo (nada baixado). Sem a imagem da cena (setups antigos, vitrines,
 * falha na captura ou imagem que não abre), o lugar dela traz o título
 * grande. Setup inexistente ou expirado sai com a imagem genérica do site,
 * no mesmo visual, nunca com erro.
 */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [content, origin, fonts] = await Promise.all([
    loadOgCardContent(slug, () => ({
      setups: getSetupRepository(),
      catalog: getCatalogRepository(),
      images: getSetupImageStore(),
    })),
    publicOrigin(),
    loadOgFonts(),
  ]);
  if (content.kind === "setup" && content.image !== null) {
    try {
      // Desenhado aqui, e não no envio: imagem que o decodificador recusa cai no card sem ela.
      return await rendered(cardContent(content, slug, origin, true), fonts, content.image);
    } catch (error) {
      console.error("Imagem Open Graph: não deu para desenhar com a imagem da cena", error);
    }
  }
  return render(cardContent(content, slug, origin, false), fonts, null);
}

/** Origem pública dos links (APP_URL); sem ela em produção, a prévia sai sem o link. */
async function publicOrigin(): Promise<string | null> {
  try {
    return resolvePublicOrigin(process.env, await headers());
  } catch (error) {
    console.error("Imagem Open Graph: sem origem pública para o link", error);
    return null;
  }
}

/** O texto do card: com a imagem, o título vai na coluna; sem ela, grande no lugar da cena. */
function cardContent(
  content: OgCardContent,
  slug: string,
  origin: string | null,
  withImage: boolean,
): ShareCardContent {
  if (content.kind === "generic") {
    return {
      heading: OG_GENERIC_HEADLINE,
      parts: [],
      description: SITE_DESCRIPTION,
      link: origin === null ? null : new URL(origin).host.replace(/^www\./i, ""),
      linkPrefix: OG_GENERIC_LINK_PREFIX,
    };
  }
  return {
    title: content.title,
    heading: withImage ? null : sharedSetupHeading(content.title),
    parts: content.parts,
    description: content.parts.length === 0 ? SITE_DESCRIPTION : null,
    link: origin === null ? null : shortSetupLink(origin, slug),
  };
}

function render(content: ShareCardContent, fonts: OgFonts, image: Uint8Array | null): ImageResponse {
  const layout = layoutShareCard(OG_CARD_FORMAT, content, fonts.measure);
  return new ImageResponse(<OgCard layout={layout} image={image} />, {
    ...size,
    fonts: fonts.fonts,
    headers: { "cache-control": CACHE_CONTROL },
  });
}

/** Desenha até o fim antes de responder: um erro do desenho ainda pode ser tratado. */
async function rendered(
  content: ShareCardContent,
  fonts: OgFonts,
  image: Uint8Array,
): Promise<Response> {
  const body = await render(content, fonts, image).arrayBuffer();
  return new Response(body, {
    headers: { "content-type": contentType, "cache-control": CACHE_CONTROL },
  });
}

function OgCard({ layout, image }: { layout: ShareCardLayout; image: Uint8Array | null }) {
  const { scene, led } = layout;
  const card: CardBox = { x: 0, y: 0, width: layout.width, height: layout.height };
  return (
    <div
      style={{
        display: "flex",
        position: "relative",
        width: layout.width,
        height: layout.height,
        background: CARD_COLORS.background,
      }}
    >
      {image === null ? (
        <div style={{ ...box(scene), background: CARD_COLORS.raised }} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- o ImageResponse só desenha <img>
        <img
          src={`data:${SETUP_IMAGE_TYPE};base64,${Buffer.from(image).toString("base64")}`}
          width={scene.width}
          height={scene.height}
          alt=""
          style={box(scene)}
        />
      )}
      <Vignette area={scene} />
      {fades(scene)}
      <Vignette area={card} />
      <div
        style={{
          ...box(led),
          borderRadius: led.height,
          background: led.color,
          boxShadow: `0 0 ${led.glow}px ${rgba(led.color, CARD_LED_GLOW_ALPHA)}`,
        }}
      />
      {layout.dots.map((dot, index) => (
        <div
          key={`ponto-${index}`}
          style={{
            ...box({ x: dot.x - dot.radius, y: dot.y - dot.radius, width: dot.radius * 2, height: dot.radius * 2 }),
            borderRadius: dot.radius,
            background: dot.color,
          }}
        />
      ))}
      {layout.texts.map((text, index) => (
        <div
          key={`texto-${index}`}
          style={{
            position: "absolute",
            left: text.x,
            top: text.y - text.lineHeight / 2,
            height: text.lineHeight,
            display: "flex",
            alignItems: "center",
            fontFamily: CARD_TYPE[text.role].ogFamily,
            fontSize: text.size,
            lineHeight: `${text.lineHeight}px`,
            letterSpacing: text.tracking,
            color: text.color,
            whiteSpace: "nowrap",
            ...(text.skew === 0 ? {} : { transform: `skewX(${text.skew}deg)` }),
          }}
        >
          {text.text}
        </div>
      ))}
    </div>
  );
}

function box({ x, y, width, height }: CardBox) {
  return { position: "absolute", left: x, top: y, width, height } as const;
}

/**
 * A vinheta do palco na área, com a mesma elipse do canvas. Vai como SVG
 * numa imagem: o `radial-gradient` do `ImageResponse` ignora a transparência
 * das paradas e escureceria a área toda.
 */
function Vignette({ area }: { area: CardBox }) {
  const { cx, cy, rx, ry } = vignetteEllipse(area.width, area.height);
  const { r, g, b, a } = cardColorChannels(CARD_COLORS.vignette);
  const color = `rgb(${r},${g},${b})`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${area.width}" height="${area.height}">` +
    `<defs><radialGradient id="v" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" ` +
    `gradientTransform="translate(${cx} ${cy}) scale(${rx} ${ry})">` +
    `<stop offset="${CARD_VIGNETTE.clearUntil}" stop-color="${color}" stop-opacity="0"/>` +
    `<stop offset="1" stop-color="${color}" stop-opacity="${a}"/>` +
    `</radialGradient></defs><rect width="${area.width}" height="${area.height}" fill="url(#v)"/></svg>`;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- o ImageResponse só desenha <img>
    <img
      src={`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`}
      width={area.width}
      height={area.height}
      alt=""
      style={box(area)}
    />
  );
}

/** As faixas em que a cena se funde no fundo (cor do fundo na borda, transparente para dentro). */
function fades(scene: CardScene) {
  const solid = rgba(CARD_COLORS.background);
  const clear = rgba(CARD_COLORS.background, 0);
  const { top, right, bottom, left } = scene.fade;
  const bands = [
    { size: top, area: { ...scene, height: top }, to: "to top" },
    { size: bottom, area: { ...scene, y: scene.y + scene.height - bottom, height: bottom }, to: "to bottom" },
    { size: left, area: { ...scene, width: left }, to: "to left" },
    { size: right, area: { ...scene, x: scene.x + scene.width - right, width: right }, to: "to right" },
  ];
  return bands
    .filter((band) => band.size > 0)
    .map((band) => (
      <div
        key={band.to}
        style={{ ...box(band.area), backgroundImage: `linear-gradient(${band.to}, ${clear}, ${solid})` }}
      />
    ));
}
