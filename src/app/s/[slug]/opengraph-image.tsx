import { ImageResponse } from "next/og";
import type { ReactNode } from "react";
import { getCatalogRepository, getSetupRepository } from "@/lib/server/repositories";
import type { CardPart } from "@/lib/share-card/card-parts";
import { CARD_BRAND, CARD_COLORS } from "@/lib/share-card/layout";
import { sharedSetupHeading } from "@/lib/share-card/metadata";
import {
  loadOgCardContent,
  OG_GENERIC_HEADLINE,
  OG_PARTS_LAYOUT,
} from "@/lib/share-card/og-card";
import { SITE_DESCRIPTION } from "@/lib/site";

export const alt = "Setup compartilhado no Setupscape, com as peças principais";
export const size = { width: OG_PARTS_LAYOUT.width, height: 630 };
export const contentType = "image/png";
/** Lê o setup a cada pedido: ele pode expirar ou mudar de cena. */
export const dynamic = "force-dynamic";

/** Uma hora em cache: o dono pode trocar as peças e o link sem conta expira. */
const CACHE_CONTROL = "public, max-age=3600";

/**
 * Prévia do link `/s/[slug]` em redes e mensagens: um card tipográfico, sem
 * WebGL, com a fonte padrão do `next/og` (nada baixado). Setup inexistente ou
 * expirado sai com a imagem genérica do site, nunca com erro.
 */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const content = await loadOgCardContent(slug, () => ({
    setups: getSetupRepository(),
    catalog: getCatalogRepository(),
  }));
  return new ImageResponse(
    content.kind === "setup" ? (
      <SetupCard title={content.title} parts={content.parts} />
    ) : (
      <GenericCard />
    ),
    { ...size, headers: { "cache-control": CACHE_CONTROL } },
  );
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        padding: `56px ${OG_PARTS_LAYOUT.paddingX}px`,
        background: CARD_COLORS.background,
        color: CARD_COLORS.text,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <div style={{ width: 22, height: 22, borderRadius: 6, background: CARD_COLORS.accent }} />
        <div style={{ fontSize: 36, color: CARD_COLORS.accent }}>{CARD_BRAND}</div>
      </div>
      {children}
    </div>
  );
}

/** O título dado ao setup (ou "Setup compartilhado") e as peças principais. */
function SetupCard({ title, parts }: { title: string | null; parts: readonly CardPart[] }) {
  return (
    <Frame>
      <div
        style={{
          marginTop: 28,
          flexShrink: 0,
          fontSize: 68,
          letterSpacing: -1.5,
          overflow: "hidden",
          whiteSpace: "nowrap",
          textOverflow: "ellipsis",
        }}
      >
        {sharedSetupHeading(title)}
      </div>
      {parts.length === 0 ? (
        <div style={{ marginTop: 20, fontSize: 32, color: CARD_COLORS.muted }}>
          {SITE_DESCRIPTION}
        </div>
      ) : (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            marginTop: 32,
            padding: `18px ${OG_PARTS_LAYOUT.panelPaddingX}px`,
            borderRadius: 24,
            border: `${OG_PARTS_LAYOUT.panelBorder}px solid ${CARD_COLORS.border}`,
            background: CARD_COLORS.surface,
          }}
        >
          {parts.map((part, index) => (
            <div
              key={index}
              style={{ display: "flex", alignItems: "center", minHeight: 58, padding: "2px 0" }}
            >
              <div
                style={{
                  width: OG_PARTS_LAYOUT.labelWidth,
                  marginRight: OG_PARTS_LAYOUT.labelGap,
                  flexShrink: 0,
                  fontSize: OG_PARTS_LAYOUT.labelSize,
                  color: CARD_COLORS.muted,
                }}
              >
                {part.label}
              </div>
              {/* Nome longo quebra em duas linhas; só o que nem assim cabe termina em "…". */}
              <div
                style={{
                  display: "block",
                  flex: 1,
                  fontSize: OG_PARTS_LAYOUT.nameSize,
                  lineHeight: OG_PARTS_LAYOUT.nameLineHeight,
                  lineClamp: OG_PARTS_LAYOUT.nameMaxLines,
                }}
              >
                {part.name}
              </div>
            </div>
          ))}
        </div>
      )}
    </Frame>
  );
}

function GenericCard() {
  return (
    <Frame>
      <div style={{ marginTop: 120, fontSize: 60, letterSpacing: -1.5 }}>
        {OG_GENERIC_HEADLINE}
      </div>
      <div style={{ marginTop: 24, fontSize: 34, color: CARD_COLORS.muted, maxWidth: 920 }}>
        {SITE_DESCRIPTION}
      </div>
    </Frame>
  );
}
