// Só servidor: grava em disco com node:fs. Adaptador de desenvolvimento, para
// um único processo; em produção entra o Postgres.
import "server-only";
import { randomUUID } from "node:crypto";
import * as z from "zod";
import { normalizeEmail } from "./email";
import { createJsonListFile } from "../server/json-list-file";
import { AuthValidationError, type User, type UserRepository } from "./repository";

export const USERS_FILE = "users.json";

export interface FileUserRepositoryOptions {
  /** Pasta já validada (veja resolveDataDir). O arquivo é `<dir>/users.json`. */
  dir: string;
  now?: () => Date;
  logger?: Pick<Console, "warn">;
}

const UserIdSchema = z.uuid();

const UserSchema: z.ZodType<User> = z.object({
  id: UserIdSchema,
  email: z.string().refine((email) => normalizeEmail(email) === email, "e-mail não normalizado"),
  criado_em: z.iso.datetime(),
});

/** Contas em `{ "users": [...] }`; o e-mail normalizado é único. */
export function createFileUserRepository(options: FileUserRepositoryOptions): UserRepository {
  const now = options.now ?? (() => new Date());
  const store = createJsonListFile({
    dir: options.dir,
    fileName: USERS_FILE,
    listKey: "users",
    schema: UserSchema,
    uniqueKeys: (user) => [`id:${user.id}`, `email:${user.email}`],
    now,
    logger: options.logger ?? console,
  });

  return {
    async findOrCreateByEmail(input) {
      const email = normalizeEmail(input);
      if (email === null) throw new AuthValidationError("e-mail inválido");
      return store.run(async (state) => {
        const existing = state.items.find((user) => user.email === email);
        if (existing) return existing;
        const user: User = { id: randomUUID(), email, criado_em: now().toISOString() };
        state.items.push(user);
        await store.save(state);
        return user;
      });
    },

    async getById(id) {
      if (!UserIdSchema.safeParse(id).success) return null;
      return store.run(async (state) => state.items.find((user) => user.id === id) ?? null);
    },
  };
}
