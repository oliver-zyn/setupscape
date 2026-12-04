/**
 * Contas, tokens de login e sessões. Hoje com adaptadores em arquivo
 * (file-*-repository.ts); um adaptador de Postgres implementa as mesmas
 * interfaces quando houver credenciais. Tokens em texto aberto só entram e
 * saem por aqui: o armazenamento guarda o SHA-256 (veja token.ts).
 */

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
  /**
   * SHA-256 da chave do navegador que pediu o link (veja login-browser.ts),
   * ou null: sem ela, a confirmação só entra, sem oferecer guardar setup.
   */
  navegador_hash: string | null;
}

/** O pedido a gravar: sem `navegador_hash`, ele fica null. */
export type NewLoginTokenRequest = Omit<LoginTokenRequest, "navegador_hash"> & {
  navegador_hash?: string | null;
};

export interface LoginTokenRepository {
  /** Lança AuthValidationError se o e-mail, o retorno ou o hash do navegador forem inválidos. */
  create(input: NewLoginTokenRequest): Promise<IssuedToken>;
  /**
   * Uso único e atômico: apaga o token e devolve o pedido. null se o token
   * não existe, já foi usado ou venceu.
   */
  consume(token: string): Promise<LoginTokenRequest | null>;
  /**
   * O pedido, sem gastar o token nem gravar nada: para a tela de confirmação
   * mostrar a conta e a escolha de guardar o setup antes do clique. null nos
   * mesmos casos de `consume`.
   */
  peek(token: string): Promise<LoginTokenRequest | null>;
  /** Apaga os vencidos e devolve quantos saíram. */
  deleteExpired(agora: Date): Promise<number>;
}

export interface SessionRepository {
  /** Lança AuthValidationError se o id não for um UUID. */
  create(userId: string): Promise<IssuedToken>;
  /** Dono da sessão, ou null se ela não existe ou venceu. */
  getUserId(token: string): Promise<string | null>;
  /** Apaga a sessão; não faz nada se ela não existe. */
  delete(token: string): Promise<void>;
  /** Apaga as vencidas e devolve quantas saíram. */
  deleteExpired(agora: Date): Promise<number>;
}

export class AuthValidationError extends Error {
  override name = "AuthValidationError";
}

/**
 * Vencido a partir do instante `expiraEm`, inclusive: um milissegundo antes
 * ainda vale. Data ilegível conta como vencida.
 */
export function isPastExpiry(expiraEm: string, agora: Date): boolean {
  const expiresAt = Date.parse(expiraEm);
  return Number.isNaN(expiresAt) || agora.getTime() >= expiresAt;
}
