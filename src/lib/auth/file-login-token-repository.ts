// Só servidor: grava em disco com node:fs. Adaptador de desenvolvimento, para
// um único processo; em produção entra o Postgres.
import "server-only";
import * as z from "zod";
import { normalizeEmail } from "./email";
import { createJsonListFile } from "../server/json-list-file";
import {
  AuthValidationError,
  LOGIN_TOKEN_TTL_MS,
  isPastExpiry,
  type LoginTokenRepository,
  type LoginTokenRequest,
} from "./repository";
import { sanitizeReturnTo } from "./return-to";
import { TOKEN_HASH_PATTERN, generateToken, hashToken, isTokenFormat } from "./token";

export const LOGIN_TOKENS_FILE = "login-tokens.json";

export interface FileLoginTokenRepositoryOptions {
  /** Pasta já validada (veja resolveDataDir). O arquivo é `<dir>/login-tokens.json`. */
  dir: string;
  now?: () => Date;
  logger?: Pick<Console, "warn">;
}

const LoginTokenSchema = z.object({
  token_hash: z.string().regex(TOKEN_HASH_PATTERN),
  email: z.string().refine((email) => normalizeEmail(email) === email, "e-mail não normalizado"),
  retorno: z
    .string()
    .refine((retorno) => sanitizeReturnTo(retorno) === retorno, "retorno inválido")
    .nullable(),
  // Tokens gravados antes deste campo continuam valendo, só sem a chave do navegador.
  navegador_hash: z.string().regex(TOKEN_HASH_PATTERN).nullable().default(null),
  criado_em: z.iso.datetime(),
  expira_em: z.iso.datetime(),
});

type LoginTokenRecord = z.infer<typeof LoginTokenSchema>;

function toRequest(record: LoginTokenRecord): LoginTokenRequest {
  return { email: record.email, retorno: record.retorno, navegador_hash: record.navegador_hash };
}

/**
 * Tokens de login em `{ "login_tokens": [...] }`, só com o hash. Toda
 * gravação aproveita para tirar os vencidos.
 */
export function createFileLoginTokenRepository(
  options: FileLoginTokenRepositoryOptions,
): LoginTokenRepository {
  const now = options.now ?? (() => new Date());
  const store = createJsonListFile<LoginTokenRecord>({
    dir: options.dir,
    fileName: LOGIN_TOKENS_FILE,
    listKey: "login_tokens",
    schema: LoginTokenSchema,
    uniqueKeys: (record) => [record.token_hash],
    now,
    logger: options.logger ?? console,
  });

  const valid = (records: LoginTokenRecord[], at: Date) =>
    records.filter((record) => !isPastExpiry(record.expira_em, at));

  return {
    async create(input) {
      const email = normalizeEmail(input.email);
      if (email === null) throw new AuthValidationError("e-mail inválido");
      const retorno = input.retorno === null ? null : sanitizeReturnTo(input.retorno);
      if (input.retorno !== null && retorno === null) {
        throw new AuthValidationError("retorno precisa ser um caminho relativo do site");
      }
      const navegador_hash = input.navegador_hash ?? null;
      if (navegador_hash !== null && !TOKEN_HASH_PATTERN.test(navegador_hash)) {
        throw new AuthValidationError("hash do navegador precisa ser um SHA-256 em hexadecimal");
      }
      const token = generateToken();
      return store.run(async (state) => {
        const at = now();
        const expira_em = new Date(at.getTime() + LOGIN_TOKEN_TTL_MS).toISOString();
        state.items = valid(state.items, at);
        state.items.push({
          token_hash: hashToken(token),
          email,
          retorno,
          navegador_hash,
          criado_em: at.toISOString(),
          expira_em,
        });
        await store.save(state);
        return { token, expira_em };
      });
    },

    async consume(token) {
      if (!isTokenFormat(token)) return null;
      const hash = hashToken(token);
      return store.run(async (state) => {
        const record = state.items.find((item) => item.token_hash === hash);
        if (!record) return null;
        const at = now();
        state.items = valid(
          state.items.filter((item) => item !== record),
          at,
        );
        await store.save(state);
        return isPastExpiry(record.expira_em, at) ? null : toRequest(record);
      });
    },

    async peek(token) {
      if (!isTokenFormat(token)) return null;
      const hash = hashToken(token);
      return store.run(async (state) => {
        const record = state.items.find((item) => item.token_hash === hash);
        return record && !isPastExpiry(record.expira_em, now()) ? toRequest(record) : null;
      });
    },

    async deleteExpired(agora) {
      return store.run(async (state) => {
        const kept = valid(state.items, agora);
        const removed = state.items.length - kept.length;
        if (removed > 0) await store.save({ items: kept, ignored: state.ignored });
        return removed;
      });
    },
  };
}
