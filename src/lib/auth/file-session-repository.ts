// Só servidor: grava em disco com node:fs. Adaptador de desenvolvimento, para
// um único processo; em produção entra o Postgres.
import "server-only";
import * as z from "zod";
import { createJsonListFile } from "../server/json-list-file";
import {
  AuthValidationError,
  SESSION_TTL_MS,
  isPastExpiry,
  type SessionRepository,
} from "./repository";
import { TOKEN_HASH_PATTERN, generateToken, hashToken, isTokenFormat } from "./token";

export const SESSIONS_FILE = "sessions.json";

export interface FileSessionRepositoryOptions {
  /** Pasta já validada (veja resolveDataDir). O arquivo é `<dir>/sessions.json`. */
  dir: string;
  now?: () => Date;
  logger?: Pick<Console, "warn">;
}

const SessionSchema = z.object({
  token_hash: z.string().regex(TOKEN_HASH_PATTERN),
  user_id: z.uuid(),
  criado_em: z.iso.datetime(),
  expira_em: z.iso.datetime(),
});

type SessionRecord = z.infer<typeof SessionSchema>;

/**
 * Sessões em `{ "sessions": [...] }`, só com o hash do token. Toda gravação
 * aproveita para tirar as vencidas.
 */
export function createFileSessionRepository(
  options: FileSessionRepositoryOptions,
): SessionRepository {
  const now = options.now ?? (() => new Date());
  const store = createJsonListFile<SessionRecord>({
    dir: options.dir,
    fileName: SESSIONS_FILE,
    listKey: "sessions",
    schema: SessionSchema,
    uniqueKeys: (record) => [record.token_hash],
    now,
    logger: options.logger ?? console,
  });

  const valid = (records: SessionRecord[], at: Date) =>
    records.filter((record) => !isPastExpiry(record.expira_em, at));

  return {
    async create(userId) {
      if (!z.uuid().safeParse(userId).success) {
        throw new AuthValidationError("id de usuário inválido");
      }
      const token = generateToken();
      return store.run(async (state) => {
        const at = now();
        const expira_em = new Date(at.getTime() + SESSION_TTL_MS).toISOString();
        state.items = valid(state.items, at);
        state.items.push({
          token_hash: hashToken(token),
          user_id: userId,
          criado_em: at.toISOString(),
          expira_em,
        });
        await store.save(state);
        return { token, expira_em };
      });
    },

    async getUserId(token) {
      if (!isTokenFormat(token)) return null;
      const hash = hashToken(token);
      return store.run(async (state) => {
        const record = state.items.find((item) => item.token_hash === hash);
        return record && !isPastExpiry(record.expira_em, now()) ? record.user_id : null;
      });
    },

    async delete(token) {
      if (!isTokenFormat(token)) return;
      const hash = hashToken(token);
      await store.run(async (state) => {
        const kept = state.items.filter((item) => item.token_hash !== hash);
        if (kept.length !== state.items.length) {
          await store.save({ items: kept, ignored: state.ignored });
        }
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
