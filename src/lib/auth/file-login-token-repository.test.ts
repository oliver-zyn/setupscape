import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOGIN_TOKENS_FILE, createFileLoginTokenRepository } from "./file-login-token-repository";
import { AuthValidationError, LOGIN_TOKEN_TTL_MS } from "./repository";
import { TOKEN_PATTERN, generateToken, hashToken } from "./token";

const START = new Date("2026-12-04T12:00:00.000Z").getTime();
let now: number;
let dir: string;

function repository() {
  return createFileLoginTokenRepository({ dir, now: () => new Date(now), logger: { warn: () => {} } });
}

async function fileText(): Promise<string> {
  return readFile(path.join(dir, LOGIN_TOKENS_FILE), "utf8");
}

beforeEach(async () => {
  now = START;
  dir = await mkdtemp(path.join(tmpdir(), "setupscape-tokens-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("createFileLoginTokenRepository", () => {
  it("devolve o token uma vez e guarda só o hash, com e-mail normalizado e retorno", async () => {
    const issued = await repository().create({ email: "Dono@Example.com", retorno: "/s/abc" });
    expect(issued.token).toMatch(TOKEN_PATTERN);
    expect(issued.expira_em).toBe(new Date(START + LOGIN_TOKEN_TTL_MS).toISOString());
    expect(LOGIN_TOKEN_TTL_MS).toBe(15 * 60 * 1000);
    const text = await fileText();
    expect(text).not.toContain(issued.token);
    expect(JSON.parse(text)).toEqual({
      login_tokens: [
        {
          token_hash: hashToken(issued.token),
          email: "dono@example.com",
          retorno: "/s/abc",
          criado_em: new Date(START).toISOString(),
          expira_em: issued.expira_em,
        },
      ],
    });
  });

  it("uso único: a segunda tentativa devolve null", async () => {
    const { token } = await repository().create({ email: "a@example.com", retorno: null });
    expect(await repository().consume(token)).toEqual({ email: "a@example.com", retorno: null });
    expect(await repository().consume(token)).toBeNull();
    expect(JSON.parse(await fileText())).toEqual({ login_tokens: [] });
  });

  it("consumo simultâneo: só um vence", async () => {
    const { token } = await repository().create({ email: "a@example.com", retorno: null });
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        // Todas as instâncias no mesmo relógio falso: com o relógio real, o
        // token criado em START já estaria vencido depois das 12h15 de 4/12/2026.
        (i % 2 ? repository() : createFileLoginTokenRepository({ dir, now: () => new Date(now) })).consume(token),
      ),
    );
    expect(results.filter((result) => result !== null)).toHaveLength(1);
  });

  it("vale até um milissegundo antes de vencer", async () => {
    const { token } = await repository().create({ email: "a@example.com", retorno: null });
    now = START + LOGIN_TOKEN_TTL_MS - 1;
    expect(await repository().consume(token)).not.toBeNull();
  });

  it("no instante do vencimento já não vale, e o registro sai do arquivo", async () => {
    const { token } = await repository().create({ email: "a@example.com", retorno: null });
    now = START + LOGIN_TOKEN_TTL_MS;
    expect(await repository().consume(token)).toBeNull();
    expect(JSON.parse(await fileText())).toEqual({ login_tokens: [] });
  });

  it("token desconhecido ou fora do formato devolve null", async () => {
    await repository().create({ email: "a@example.com", retorno: null });
    expect(await repository().consume("a".repeat(43))).toBeNull();
    expect(await repository().consume("curto")).toBeNull();
    expect(await repository().consume(hashToken("x"))).toBeNull();
  });

  it("cada pedido gera um token diferente e os anteriores continuam valendo", async () => {
    const first = await repository().create({ email: "a@example.com", retorno: null });
    const second = await repository().create({ email: "a@example.com", retorno: null });
    expect(first.token).not.toBe(second.token);
    expect(await repository().consume(first.token)).not.toBeNull();
    expect(await repository().consume(second.token)).not.toBeNull();
  });

  it("criar ou consumir tira os vencidos; deleteExpired conta quantos saíram", async () => {
    await repository().create({ email: "velho@example.com", retorno: null });
    now = START + LOGIN_TOKEN_TTL_MS;
    await repository().create({ email: "novo@example.com", retorno: null });
    expect(JSON.parse(await fileText()).login_tokens).toHaveLength(1);
    expect(await repository().deleteExpired(new Date(now))).toBe(0);
    expect(await repository().deleteExpired(new Date(now + LOGIN_TOKEN_TTL_MS))).toBe(1);
  });

  it.each([
    ["e-mail inválido", { email: "nada", retorno: null }],
    ["retorno para outro domínio", { email: "a@example.com", retorno: "//evil.com" }],
    ["retorno absoluto", { email: "a@example.com", retorno: "https://evil.com" }],
  ])("recusa %s", async (_, input) => {
    await expect(repository().create(input)).rejects.toThrow(AuthValidationError);
  });
});

/** Troca um caractere do meio do token, mantendo o formato. */
function tamper(token: string): string {
  const i = 20;
  return `${token.slice(0, i)}${token[i] === "A" ? "B" : "A"}${token.slice(i + 1)}`;
}

function record(token: string, change: Record<string, unknown> = {}) {
  return {
    token_hash: hashToken(token),
    email: "a@example.com",
    retorno: null,
    criado_em: new Date(START).toISOString(),
    expira_em: new Date(START + LOGIN_TOKEN_TTL_MS).toISOString(),
    ...change,
  };
}

describe("createFileLoginTokenRepository: uso único e concorrência", () => {
  it("dois consumes simultâneos do mesmo token: exatamente um recebe o pedido", async () => {
    const { token } = await repository().create({ email: "a@example.com", retorno: "/s/abc" });
    const [first, second] = await Promise.all([
      repository().consume(token),
      createFileLoginTokenRepository({ dir, now: () => new Date(now) }).consume(token),
    ]);
    const winners = [first, second].filter((result) => result !== null);
    expect(winners).toEqual([{ email: "a@example.com", retorno: "/s/abc" }]);
    expect(JSON.parse(await fileText())).toEqual({ login_tokens: [] });
  });

  it("criações simultâneas em instâncias diferentes não perdem registro", async () => {
    const issued = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        (i % 2 ? repository() : createFileLoginTokenRepository({ dir, now: () => new Date(now) })).create({
          email: `p${i}@example.com`,
          retorno: null,
        }),
      ),
    );
    expect(JSON.parse(await fileText()).login_tokens).toHaveLength(20);
    const consumed = await Promise.all(issued.map(({ token }) => repository().consume(token)));
    expect(consumed.map((result) => result?.email)).toEqual(
      Array.from({ length: 20 }, (_, i) => `p${i}@example.com`),
    );
  });

  it("token adulterado não entra e não gasta o verdadeiro", async () => {
    const { token } = await repository().create({ email: "a@example.com", retorno: null });
    expect(await repository().consume(tamper(token))).toBeNull();
    expect(await repository().consume(`${token} `)).toBeNull();
    expect(await repository().consume("")).toBeNull();
    expect(await repository().consume(token)).toEqual({ email: "a@example.com", retorno: null });
  });

  it("um token vencido consumido depois não volta a valer nem com o relógio para trás", async () => {
    const { token } = await repository().create({ email: "a@example.com", retorno: null });
    now = START + LOGIN_TOKEN_TTL_MS;
    expect(await repository().consume(token)).toBeNull();
    now = START;
    expect(await repository().consume(token)).toBeNull();
  });
});

describe("createFileLoginTokenRepository: peekEmail", () => {
  it("lê o e-mail sem gastar o token nem mexer no arquivo", async () => {
    const { token } = await repository().create({ email: "Dono@Example.com", retorno: "/s/abc" });
    const before = await fileText();
    expect(await repository().peekEmail(token)).toBe("dono@example.com");
    expect(await repository().peekEmail(token)).toBe("dono@example.com");
    expect(await fileText()).toBe(before);
    expect(await repository().consume(token)).toEqual({ email: "dono@example.com", retorno: "/s/abc" });
  });

  it("depois do consumo devolve null", async () => {
    const { token } = await repository().create({ email: "a@example.com", retorno: null });
    await repository().consume(token);
    expect(await repository().peekEmail(token)).toBeNull();
  });

  it("vale até um milissegundo antes de vencer; no instante do vencimento, null", async () => {
    const { token } = await repository().create({ email: "a@example.com", retorno: null });
    now = START + LOGIN_TOKEN_TTL_MS - 1;
    expect(await repository().peekEmail(token)).toBe("a@example.com");
    now = START + LOGIN_TOKEN_TTL_MS;
    expect(await repository().peekEmail(token)).toBeNull();
  });

  it("token vencido continua no arquivo depois da leitura (quem limpa é a gravação)", async () => {
    const { token } = await repository().create({ email: "a@example.com", retorno: null });
    const before = await fileText();
    now = START + LOGIN_TOKEN_TTL_MS;
    expect(await repository().peekEmail(token)).toBeNull();
    expect(await fileText()).toBe(before);
  });

  it("token desconhecido, adulterado ou fora do formato devolve null", async () => {
    const { token } = await repository().create({ email: "a@example.com", retorno: null });
    expect(await repository().peekEmail(generateToken())).toBeNull();
    expect(await repository().peekEmail(tamper(token))).toBeNull();
    expect(await repository().peekEmail("curto")).toBeNull();
    expect(await repository().peekEmail(hashToken(token))).toBeNull();
    expect(await repository().consume(token)).not.toBeNull();
  });

  it("sem arquivo, devolve null e não cria o arquivo", async () => {
    expect(await repository().peekEmail(generateToken())).toBeNull();
    expect(await readdir(dir)).toEqual([]);
  });
});

describe("createFileLoginTokenRepository: peekEmail junto com consume", () => {
  /** Instâncias diferentes no mesmo arquivo e no mesmo relógio falso. */
  function instance(i: number) {
    return i % 3 === 0 ? repository() : createFileLoginTokenRepository({ dir, now: () => new Date(now) });
  }

  it("muitas leituras em volta do consumo: o consumo entra, e nenhuma leitura posterior vê o token", async () => {
    const { token } = await repository().create({ email: "dono@example.com", retorno: "/s/abc" });
    const order: string[] = [];
    const track = <T>(label: string, promise: Promise<T>) =>
      promise.then((value) => {
        order.push(label);
        return value;
      });
    const before = Array.from({ length: 25 }, (_, i) => track(`peek${i}`, instance(i).peekEmail(token)));
    const consumed = track("consume", instance(1).consume(token));
    const after = Array.from({ length: 25 }, (_, i) => track(`late${i}`, instance(i).peekEmail(token)));

    expect(await consumed).toEqual({ email: "dono@example.com", retorno: "/s/abc" });
    // A fila do arquivo atende na ordem dos pedidos: quem leu antes vê o
    // e-mail, quem leu depois do consumo vê null.
    expect(await Promise.all(before)).toEqual(Array(25).fill("dono@example.com"));
    expect(await Promise.all(after)).toEqual(Array(25).fill(null));
    const consumedAt = order.indexOf("consume");
    expect(order.slice(0, consumedAt).every((label) => label.startsWith("peek"))).toBe(true);
    expect(order.slice(consumedAt + 1).every((label) => label.startsWith("late"))).toBe(true);
    expect(JSON.parse(await fileText())).toEqual({ login_tokens: [] });
  });

  it("leituras e consumos misturados de vários tokens: cada token é consumido uma vez e nunca lido depois", async () => {
    const issued = await Promise.all(
      Array.from({ length: 8 }, (_, i) => repository().create({ email: `p${i}@example.com`, retorno: null })),
    );
    type Event = { kind: "peek" | "consume"; token: number; result: unknown };
    const events: Event[] = [];
    const calls: Promise<void>[] = [];
    for (let round = 0; round < 6; round += 1) {
      issued.forEach(({ token }, t) => {
        const kind = (round + t) % 3 === 2 ? "consume" : "peek";
        const repo = instance(round * 8 + t);
        const call = kind === "consume" ? repo.consume(token) : repo.peekEmail(token);
        calls.push(call.then((result) => void events.push({ kind, token: t, result })));
      });
    }
    await Promise.all(calls);

    issued.forEach((_, t) => {
      const mine = events.filter((event) => event.token === t);
      const winners = mine.filter((event) => event.kind === "consume" && event.result !== null);
      expect(winners).toEqual([{ kind: "consume", token: t, result: { email: `p${t}@example.com`, retorno: null } }]);
      const consumedAt = mine.indexOf(winners[0] as Event);
      mine.forEach((event, i) => {
        if (event.kind !== "peek") return;
        expect(event.result).toBe(i < consumedAt ? `p${t}@example.com` : null);
      });
    });
    expect(JSON.parse(await fileText())).toEqual({ login_tokens: [] });
  });

  it("uma leitura em andamento não segura o consumo de outra instância", async () => {
    const { token } = await repository().create({ email: "a@example.com", retorno: null });
    const peeks = Array.from({ length: 50 }, (_, i) => instance(i).peekEmail(token));
    const result = await createFileLoginTokenRepository({ dir, now: () => new Date(now) }).consume(token);
    expect(result).toEqual({ email: "a@example.com", retorno: null });
    await Promise.all(peeks);
    expect(await repository().peekEmail(token)).toBeNull();
    expect(await repository().consume(token)).toBeNull();
  });

  it("lido 1 ms antes de vencer e consumido no vencimento: não entra", async () => {
    const { token } = await repository().create({ email: "a@example.com", retorno: null });
    now = START + LOGIN_TOKEN_TTL_MS - 1;
    expect(await repository().peekEmail(token)).toBe("a@example.com");
    now = START + LOGIN_TOKEN_TTL_MS;
    expect(await repository().consume(token)).toBeNull();
    now = START;
    expect(await repository().peekEmail(token)).toBeNull();
  });
});

describe("createFileLoginTokenRepository: deleteExpired", () => {
  it("no instante exato do vencimento conta como vencido; 1 ms antes não", async () => {
    const { token } = await repository().create({ email: "a@example.com", retorno: null });
    expect(await repository().deleteExpired(new Date(START + LOGIN_TOKEN_TTL_MS - 1))).toBe(0);
    expect(await repository().consume(token)).not.toBeNull();
    await repository().create({ email: "b@example.com", retorno: null });
    expect(await repository().deleteExpired(new Date(START + LOGIN_TOKEN_TTL_MS))).toBe(1);
    expect(JSON.parse(await fileText())).toEqual({ login_tokens: [] });
  });

  it("tira só os vencidos e mantém os válidos consumíveis", async () => {
    await repository().create({ email: "velho@example.com", retorno: null });
    now = START + 10 * 60 * 1000;
    const fresh = await repository().create({ email: "novo@example.com", retorno: null });
    expect(await repository().deleteExpired(new Date(START + LOGIN_TOKEN_TTL_MS))).toBe(1);
    expect(await repository().consume(fresh.token)).toEqual({ email: "novo@example.com", retorno: null });
  });

  it("sem arquivo, devolve 0 e não cria o arquivo (consume também não)", async () => {
    expect(await repository().deleteExpired(new Date(START))).toBe(0);
    expect(await repository().consume(generateToken())).toBeNull();
    expect(await readdir(dir)).toEqual([]);
  });
});

describe("createFileLoginTokenRepository: arquivo em disco", () => {
  it("persiste entre instâncias: criado numa, consumido em outra criada depois", async () => {
    const { token } = await createFileLoginTokenRepository({ dir, now: () => new Date(now) }).create({
      email: "a@example.com",
      retorno: "/s/abc",
    });
    const later = createFileLoginTokenRepository({ dir, now: () => new Date(now) });
    expect(await later.consume(token)).toEqual({ email: "a@example.com", retorno: "/s/abc" });
  });

  it("nenhum token em texto puro em nenhum arquivo da pasta, e sem temporários sobrando", async () => {
    const tokens: string[] = [];
    for (let i = 0; i < 5; i += 1) {
      tokens.push((await repository().create({ email: `p${i}@example.com`, retorno: "/s/abc" })).token);
    }
    await repository().consume(tokens[0] ?? "");
    const files = await readdir(dir);
    expect(files).toEqual([LOGIN_TOKENS_FILE]);
    const text = await fileText();
    for (const token of tokens) expect(text).not.toContain(token);
    const stored = JSON.parse(text).login_tokens as { token_hash: string }[];
    expect(stored.map((item) => item.token_hash)).toEqual(tokens.slice(1).map(hashToken));
  });

  it("JSON corrompido: guarda à parte, recomeça vazio e volta a funcionar", async () => {
    const warn = vi.fn<(message: string) => void>();
    await writeFile(path.join(dir, LOGIN_TOKENS_FILE), "{ quebrado");
    const repo = createFileLoginTokenRepository({ dir, now: () => new Date(now), logger: { warn } });
    expect(await repo.consume(generateToken())).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("estava ilegível"));
    const files = await readdir(dir);
    expect(files.some((file) => file.startsWith("login-tokens.corrompido-"))).toBe(true);
    const { token } = await repo.create({ email: "a@example.com", retorno: null });
    expect(await repo.consume(token)).not.toBeNull();
  });

  it.each([
    ["lista solta", "[]"],
    ["null", "null"],
    ["lista com outro nome", '{"tokens": []}'],
    ["lista que não é lista", '{"login_tokens": "x"}'],
  ])("JSON válido no formato errado (%s) também vai para quarentena", async (_, content) => {
    await writeFile(path.join(dir, LOGIN_TOKENS_FILE), content);
    expect(await repository().deleteExpired(new Date(START))).toBe(0);
    const files = await readdir(dir);
    expect(files.some((file) => file.startsWith("login-tokens.corrompido-"))).toBe(true);
  });

  it.each([
    ["retorno para outro domínio", { retorno: "//evil.com" }],
    ["retorno absoluto", { retorno: "https://evil.com" }],
    ["e-mail fora do normal", { email: "A@Example.com" }],
    ["vencimento ilegível", { expira_em: "amanhã" }],
    ["hash fora do formato", { token_hash: "abc" }],
  ])("registro adulterado no arquivo (%s) é ignorado e não entra", async (_, change) => {
    const token = generateToken();
    const warn = vi.fn<(message: string) => void>();
    await writeFile(
      path.join(dir, LOGIN_TOKENS_FILE),
      JSON.stringify({ login_tokens: [record(token, change)] }),
    );
    const repo = createFileLoginTokenRepository({ dir, now: () => new Date(now), logger: { warn } });
    expect(await repo.consume(token)).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("1 registro(s)"));
  });

  it("registros ignorados continuam no arquivo depois de create, consume e deleteExpired", async () => {
    const bad = record(generateToken(), { retorno: "//evil.com" });
    await writeFile(path.join(dir, LOGIN_TOKENS_FILE), JSON.stringify({ login_tokens: [bad] }));
    const { token } = await repository().create({ email: "a@example.com", retorno: null });
    await repository().consume(token);
    await repository().create({ email: "b@example.com", retorno: null });
    await repository().deleteExpired(new Date(START + LOGIN_TOKEN_TTL_MS));
    expect(JSON.parse(await fileText()).login_tokens).toEqual([bad]);
  });
});
