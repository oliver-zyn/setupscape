/** Contas, tokens de login e sessões. Token em texto aberto só passa por aqui; o disco guarda o SHA-256. */

/** Link de login vale 15 minutos e uma vez só. */
export const LOGIN_TOKEN_TTL_MS = 15 * 60 * 1000;

/** Sessão vale 30 dias a partir do login (sem renovação automática). */
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface User {
  /** UUID. */
  id: string;
  /** Normalizado: sem espaços nas pontas e em minúsculas. */
  email: string;
  criado_em: string;
}

export interface UserRepository {
  /** Normaliza o e-mail; lança AuthValidationError se não for válido. */
  findOrCreateByEmail(email: string): Promise<User>;
  /** null se não existe ou se o id não é um UUID. */
  getById(id: string): Promise<User | null>;
}

/** Token recém-criado: o único momento em que ele existe em texto aberto. */
export interface IssuedToken {
  token: string;
  expira_em: string;
}

export interface LoginTokenRequest {
  email: string;
  /** Caminho relativo para onde voltar depois do login (veja sanitizeReturnTo). */
  retorno: string | null;
  /** SHA-256 da chave do navegador que pediu o link, ou null: aí a confirmação só entra, sem oferecer guardar. */
  navegador_hash: string | null;
}

/** O pedido a gravar: sem `navegador_hash`, ele fica null. */
type NewLoginTokenRequest = Omit<LoginTokenRequest, "navegador_hash"> & {
  navegador_hash?: string | null;
};

export interface LoginTokenRepository {
  /** Lança AuthValidationError se o e-mail, o retorno ou o hash do navegador forem inválidos. */
  create(input: NewLoginTokenRequest): Promise<IssuedToken>;
  /** Uso único e atômico: apaga o token e devolve o pedido; null se não existe, já foi usado ou venceu. */
  consume(token: string): Promise<LoginTokenRequest | null>;
  /** O pedido sem gastar o token (a tela de confirmação, antes do clique); null como em `consume`. */
  peek(token: string): Promise<LoginTokenRequest | null>;
  deleteExpired(agora: Date): Promise<number>;
}

export interface SessionRepository {
  /** Lança AuthValidationError se o id não for um UUID. */
  create(userId: string): Promise<IssuedToken>;
  /** Dono da sessão, ou null se ela não existe ou venceu. */
  getUserId(token: string): Promise<string | null>;
  /** Apaga a sessão; não faz nada se ela não existe. */
  delete(token: string): Promise<void>;
  deleteExpired(agora: Date): Promise<number>;
}

export class AuthValidationError extends Error {
  override name = "AuthValidationError";
}

/** Vencido a partir de `expiraEm`, inclusive; data ilegível conta como vencida. */
export function isPastExpiry(expiraEm: string, agora: Date): boolean {
  const expiresAt = Date.parse(expiraEm);
  return Number.isNaN(expiresAt) || agora.getTime() >= expiresAt;
}
