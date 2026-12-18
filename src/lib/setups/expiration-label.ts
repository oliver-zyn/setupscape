/** Fuso dos textos de data do site: o público é brasileiro. */
const SITE_TIME_ZONE = "America/Sao_Paulo";

const EXPIRATION_FORMAT = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: SITE_TIME_ZONE,
});

/** "11 de dezembro de 2026 às 12:30", no horário de Brasília; feita no servidor para não mudar na hidratação. */
export function formatExpirationDate(expiraEm: string): string | null {
  const time = Date.parse(expiraEm);
  return Number.isNaN(time) ? null : EXPIRATION_FORMAT.format(time);
}

/** Quando a data não dá para ler: o aviso continua, sem a data exata. */
export const EXPIRATION_FALLBACK_LABEL = "7 dias a partir de quando foi salvo";

/** O que vem depois de "Este link expira em"; null para setup com dono. */
export function expirationLabel(expiraEm: string | null): string | null {
  if (expiraEm === null) return null;
  return formatExpirationDate(expiraEm) ?? EXPIRATION_FALLBACK_LABEL;
}
