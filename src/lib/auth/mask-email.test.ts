import { describe, expect, it } from "vitest";
import {
  HIDDEN_PART,
  SPOKEN_HIDDEN_EMAIL,
  SPOKEN_HIDDEN_PART,
  maskEmail,
  spokenMaskedEmail,
} from "./mask-email";

describe("maskEmail", () => {
  it.each([
    ["fulano@example.com", "fu***@ex***.com"],
    ["Fulano@Example.COM", "fu***@ex***.com"],
    ["  fulano@example.com ", "fu***@ex***.com"],
    ["ana@gmail.com", "an***@gm***.com"],
    ["joao.silva+setup@outlook.com", "jo***@ou***.com"],
  ])("comum: %s vira %s", (email, masked) => {
    expect(maskEmail(email)).toBe(masked);
  });

  it.each([
    ["a@example.com", "***@ex***.com"],
    ["ab@example.com", "a***@ex***.com"],
    ["abc@example.com", "ab***@ex***.com"],
  ])("usuário curto esconde pelo menos uma letra: %s vira %s", (email, masked) => {
    expect(maskEmail(email)).toBe(masked);
  });

  it.each([
    ["dono@x.io", "do***@***.io"],
    ["dono@xy.io", "do***@x***.io"],
  ])("domínio curto esconde pelo menos uma letra: %s vira %s", (email, masked) => {
    expect(maskEmail(email)).toBe(masked);
  });

  it.each([
    ["maria@empresa.com.br", "ma***@em***.com.br"],
    ["maria@uol.com.br", "ma***@uo***.com.br"],
    ["fulano@prefeitura.gov.br", "fu***@pr***.gov.br"],
    ["fulano@bbc.co.uk", "fu***@bb***.co.uk"],
    ["fulano@empresa.com.au", "fu***@em***.com.au"],
  ])("TLD composto aparece inteiro: %s vira %s", (email, masked) => {
    expect(maskEmail(email)).toBe(masked);
  });

  it.each([
    ["joao@mail.empresa.com.br", "jo***@ma***.com.br"],
    ["joao@a.b.c.example.com", "jo***@***.com"],
    ["joao@eu.mail.example.org", "jo***@e***.org"],
  ])("subdomínios somem dentro do ***: %s vira %s", (email, masked) => {
    expect(maskEmail(email)).toBe(masked);
  });

  it.each([
    ["país sem segundo nível conhecido", "fulano@empresa.io.br", "fu***@em***.br"],
    ["segundo nível sob TLD de 3 letras", "fulano@empresa.com.net", "fu***@em***.net"],
    ["domínio que é só o segundo nível", "fulano@com.br", "fu***@co***.br"],
  ])("TLD simples (%s)", (_, email, masked) => {
    expect(maskEmail(email)).toBe(masked);
  });

  it.each([
    ["texto qualquer", "não é e-mail"],
    ["sem domínio", "fulano@"],
    ["sem usuário", "@example.com"],
    ["sem TLD", "fulano@localhost"],
    ["dois @", "fulano@empresa@example.com"],
    ["vazio", ""],
    ["enorme", `${"a".repeat(300)}@example.com`],
  ])("fora do formato (%s) vira só ***, sem nada do original", (_, text) => {
    expect(maskEmail(text)).toBe(HIDDEN_PART);
  });

  it.each([
    "a@b.co",
    "ab@cd.com.br",
    "fulano@example.com",
    "joao@mail.empresa.com.br",
  ])("nunca devolve o e-mail inteiro nem o usuário ou o domínio inteiros: %s", (email) => {
    const masked = maskEmail(email);
    const [user = "", domain = ""] = email.split("@");
    expect(masked).not.toContain(email);
    expect(masked).not.toContain(`${user}@`);
    expect(masked).not.toContain(`@${domain}`);
    expect(masked).toContain(HIDDEN_PART);
  });

  it.each([
    ["+tag no fim", "fulano+setup@example.com", "fu***@ex***.com"],
    ["+tag logo no começo", "+tag@example.com", "+t***@ex***.com"],
    ["+ na segunda letra", "a+b@example.com", "a+***@ex***.com"],
    ["ponto depois da primeira letra", "j.silva@example.com", "j.***@ex***.com"],
    ["vários pontos", "joao.da.silva@example.com", "jo***@ex***.com"],
    ["usuário de 3 letras com ponto", "a.b@example.com", "a.***@ex***.com"],
    ["usuário de 3 letras em maiúsculas", "ABC@EXAMPLE.COM", "ab***@ex***.com"],
    ["tudo misturado", "JoAo.SiLvA+Tag@MaIl.EmPrEsA.CoM.Br", "jo***@ma***.com.br"],
    ["espaços, tab e quebra de linha nas pontas", "\t  Fulano@Example.com \n", "fu***@ex***.com"],
  ])("usuário com %s: %s vira %s", (_, email, masked) => {
    expect(maskEmail(email)).toBe(masked);
  });

  it.each([
    ["acento no usuário", "joão@example.com"],
    ["acento no usuário em maiúsculas", "JOÃO@EXAMPLE.COM"],
    ["acento no domínio", "fulano@exämple.com"],
    ["domínio em outro alfabeto", "fulano@пример.рф"],
    ["espaço no meio", "ful ano@example.com"],
    ["ponto no começo do usuário", ".joao@example.com"],
    ["ponto no fim do usuário", "joao.@example.com"],
    ["dois pontos seguidos", "jo..ao@example.com"],
    ["domínio começando com hífen", "fulano@-empresa.com"],
  ])("fora do formato aceito no login (%s) vira só ***", (_, email) => {
    expect(maskEmail(email)).toBe(HIDDEN_PART);
  });

  it("domínio IDN já em punycode é tratado como qualquer outro", () => {
    expect(maskEmail("fulano@xn--exmple-cua.com")).toBe("fu***@xn***.com");
    expect(maskEmail("fulano@mail.xn--exmple-cua.com.br")).toBe("fu***@ma***.com.br");
  });

  it.each([
    ["hífen no meio", "fulano@minha-empresa.com.br", "fu***@mi***.com.br"],
    ["hífen na segunda letra", "fulano@a-b.com", "fu***@a-***.com"],
    ["hífen no fim do rótulo curto", "fulano@x-.com", "fu***@x***.com"],
    ["hífen em subdomínio", "fulano@mail-1.empresa-x.com", "fu***@ma***.com"],
  ])("domínio com %s: %s vira %s", (_, email, masked) => {
    expect(maskEmail(email)).toBe(masked);
  });

  it.each([
    // O segundo nível genérico sob um rótulo de 2 letras conta como TLD
    // composto mesmo quando o "país" não existe; o rótulo do domínio continua
    // escondido, e só palavras genéricas ficam à mostra.
    ["rótulo de 1 letra antes", "fulano@x.com.zz", "fu***@***.com.zz"],
    ["nome antes", "fulano@empresa.com.zz", "fu***@em***.com.zz"],
    ["net sob 2 letras", "fulano@empresa.net.co", "fu***@em***.net.co"],
    ["só dois rótulos", "fulano@com.zz", "fu***@co***.zz"],
    ["segundo nível desconhecido", "fulano@empresa.xyz.br", "fu***@em***.br"],
    ["último rótulo de 3 letras", "fulano@empresa.com.brr", "fu***@em***.brr"],
  ])("TLD composto falso (%s): %s vira %s", (_, email, masked) => {
    expect(maskEmail(email)).toBe(masked);
  });

  it("o tamanho do usuário não aparece: usuários de 3 a 64 letras com o mesmo começo dão o mesmo texto", () => {
    const outputs = new Set(
      Array.from({ length: 62 }, (_, i) => maskEmail(`ab${"c".repeat(i + 1)}@example.com`)),
    );
    expect([...outputs]).toEqual(["ab***@ex***.com"]);
  });

  it("o usuário só reaparece onde o TLD público coincide com ele", () => {
    // "com" está no usuário e no TLD: o que aparece é o TLD, não o usuário.
    expect(maskEmail("comercial@empresa.com.br")).toBe("co***@em***.com.br");
  });
});

/** Gerador determinístico (mulberry32): a varredura é a mesma em toda rodada. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(random: () => number, items: readonly T[]): T {
  return items[Math.floor(random() * items.length)] as T;
}

function word(random: () => number, alphabet: string, min: number, max: number): string {
  const length = min + Math.floor(random() * (max - min + 1));
  return Array.from({ length }, () => pick(random, [...alphabet])).join("");
}

function runsOf3(text: string): string[] {
  return Array.from({ length: Math.max(0, text.length - 2) }, (_, i) => text.slice(i, i + 3));
}

const USER_CHARS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._+-'";
const LABEL_CHARS = "abcdefghijklmnopqrstuvwxyz0123456789-";
const TLDS = ["com", "br", "io", "org", "zz", "com.br", "co.uk", "gov.br", "net.co", "com.zz"];

describe("maskEmail: varredura", () => {
  it("nunca devolve 3 caracteres seguidos do usuário nem da parte escondida do domínio", () => {
    const random = seeded(47);
    let checked = 0;
    for (let i = 0; i < 5000; i += 1) {
      const user = word(random, USER_CHARS, 1, 24);
      const labels = Array.from({ length: 1 + Math.floor(random() * 3) }, () =>
        word(random, LABEL_CHARS, 1, 12),
      );
      const raw = `${random() < 0.2 ? "  " : ""}${user}@${labels.join(".")}.${pick(random, TLDS)}`;
      const normalized = raw.trim().toLowerCase();
      const masked = maskEmail(raw);
      if (masked === HIDDEN_PART) continue;
      checked += 1;

      const at = normalized.lastIndexOf("@");
      const normalizedUser = normalized.slice(0, at);
      const domain = normalized.slice(at + 1);
      // O que vem depois do último *** é o TLD à mostra: tem de ser o fim do domínio.
      const visibleSuffix = masked.slice(masked.lastIndexOf(HIDDEN_PART) + HIDDEN_PART.length);
      expect(visibleSuffix.startsWith(".")).toBe(true);
      expect(domain.endsWith(visibleSuffix)).toBe(true);
      const hiddenDomain = domain.slice(0, domain.length - visibleSuffix.length);
      const head = masked.slice(0, masked.length - visibleSuffix.length);

      for (const run of runsOf3(normalizedUser)) expect(head).not.toContain(run);
      for (const run of runsOf3(hiddenDomain)) expect(head).not.toContain(run);
      // Fora do TLD público, nenhum trecho de 3 do usuário em lugar nenhum.
      for (const run of runsOf3(normalizedUser)) {
        if (!visibleSuffix.includes(run)) expect(masked).not.toContain(run);
      }
      expect(masked).toBe(masked.toLowerCase());
      expect(masked).toBe(maskEmail(normalized));
    }
    // A varredura precisa ter olhado e-mails de verdade, não só descartes.
    expect(checked).toBeGreaterThan(2000);
  });
});

describe("spokenMaskedEmail: o e-mail mascarado para o leitor de tela", () => {
  it.each([
    ["fu***@ex***.com", "f u, parte oculta, arroba e x, parte oculta, ponto com"],
    ["jo***@ma***.com.br", "j o, parte oculta, arroba m a, parte oculta, ponto com ponto br"],
    ["fu***@bb***.co.uk", "f u, parte oculta, arroba b b, parte oculta, ponto co ponto uk"],
    ["e2***@ex***.test", "e 2, parte oculta, arroba e x, parte oculta, ponto test"],
  ])("comum: %s vira \"%s\"", (masked, spoken) => {
    expect(spokenMaskedEmail(masked)).toBe(spoken);
  });

  it.each([
    ["usuário de 1 letra", "***@ex***.com", "parte oculta, arroba e x, parte oculta, ponto com"],
    ["domínio de 1 letra", "do***@***.io", "d o, parte oculta, arroba parte oculta, ponto io"],
    ["ponto no começo do usuário", "j.***@ex***.com", "j ponto, parte oculta, arroba e x, parte oculta, ponto com"],
    ["mais no usuário", "+t***@ex***.com", "mais t, parte oculta, arroba e x, parte oculta, ponto com"],
    ["hífen no domínio", "fu***@a-***.com", "f u, parte oculta, arroba a hífen, parte oculta, ponto com"],
    ["sublinhado e apóstrofo", "_'***@ex***.com", "sublinhado apóstrofo, parte oculta, arroba e x, parte oculta, ponto com"],
  ])("%s: %s vira \"%s\"", (_, masked, spoken) => {
    expect(spokenMaskedEmail(masked)).toBe(spoken);
  });

  it("nada à mostra: diz que o endereço está oculto, sem ler asteriscos", () => {
    expect(spokenMaskedEmail(HIDDEN_PART)).toBe(SPOKEN_HIDDEN_EMAIL);
    expect(spokenMaskedEmail(maskEmail("não é e-mail"))).toBe(SPOKEN_HIDDEN_EMAIL);
  });

  it("nunca lê asterisco nem cola o pedaço visível numa palavra", () => {
    const random = seeded(58);
    let checked = 0;
    for (let i = 0; i < 500; i += 1) {
      const user = word(random, USER_CHARS, 1, 16);
      const domain = word(random, LABEL_CHARS.replace("-", ""), 1, 10);
      const masked = maskEmail(`${user}@${domain}.${pick(random, TLDS)}`);
      if (masked === HIDDEN_PART) continue;
      checked += 1;
      const spoken = spokenMaskedEmail(masked);
      expect(spoken).not.toContain("*");
      expect(spoken.match(new RegExp(SPOKEN_HIDDEN_PART, "g"))).toHaveLength(2);
      expect(spoken).toContain(", arroba ");
      // Antes de cada "parte oculta", só letras soltas ou sinais por extenso.
      const [userSide = ""] = spoken.split(", arroba ");
      for (const token of userSide.replace(SPOKEN_HIDDEN_PART, "").split(/[\s,]+/).filter(Boolean)) {
        expect(token.length === 1 || ["ponto", "mais", "hífen", "sublinhado", "apóstrofo"].includes(token)).toBe(true);
      }
    }
    expect(checked).toBeGreaterThan(200);
  });
});
