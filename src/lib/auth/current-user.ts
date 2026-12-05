// Só servidor: lê o cookie da requisição. Use em Server Components, Server
// Actions e Route Handlers.
import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { getSessionRepository, getUserRepository } from "../server/repositories";
import { resolveSessionUser } from "./magic-link";
import type { User } from "./repository";
import { sessionCookieName } from "./session-cookie";
import { isTokenFormat } from "./token";

/**
 * Conta da sessão atual, ou null. Sem cookie de sessão (ou com um fora do
 * formato), devolve null sem abrir os repositórios: visitante anônimo não
 * depende de DATA_DIR. Memorizada por requisição (o cabeçalho e a página
 * podem chamar sem ler o disco duas vezes).
 */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(sessionCookieName(process.env))?.value;
  if (!isTokenFormat(token)) return null;
  return resolveSessionUser(token, {
    sessions: getSessionRepository(),
    users: getUserRepository(),
  });
});
