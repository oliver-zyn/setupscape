import { describe, expect, it, vi } from "vitest";
import {
  EXPIRATION_FALLBACK_LABEL,
  expirationLabel,
  formatExpirationDate,
} from "./expiration-label";

describe("formatExpirationDate", () => {
  it("mostra dia, mês por extenso, ano e hora no horário de Brasília", () => {
    expect(formatExpirationDate("2026-12-11T15:30:00.000Z")).toBe(
      "11 de dezembro de 2026 às 12:30",
    );
  });

  it("perto da meia-noite UTC, a data é a de Brasília (dia anterior)", () => {
    expect(formatExpirationDate("2026-12-12T02:15:00.000Z")).toBe(
      "11 de dezembro de 2026 às 23:15",
    );
  });

  it("data ilegível: null", () => {
    expect(formatExpirationDate("ontem")).toBeNull();
    expect(formatExpirationDate("")).toBeNull();
  });
});

describe("formatExpirationDate: horário de Brasília em qualquer servidor", () => {
  it.each([
    ["meia-noite UTC em ponto", "2026-12-12T00:00:00.000Z", "11 de dezembro de 2026 às 21:00"],
    ["último milissegundo do dia em Brasília", "2026-12-12T02:59:59.999Z", "11 de dezembro de 2026 às 23:59"],
    ["meia-noite em Brasília", "2026-12-12T03:00:00.000Z", "12 de dezembro de 2026 às 00:00"],
    ["virada do ano em UTC, ainda 31/12 em Brasília", "2027-01-01T02:30:00.000Z", "31 de dezembro de 2026 às 23:30"],
    ["virada do mês", "2027-03-01T01:05:00.000Z", "28 de fevereiro de 2027 às 22:05"],
  ])("%s", (_, iso, label) => {
    expect(formatExpirationDate(iso)).toBe(label);
  });

  it("minutos 00 saem com dois dígitos", () => {
    expect(formatExpirationDate("2026-12-11T15:00:00.000Z")).toBe("11 de dezembro de 2026 às 12:00");
    expect(formatExpirationDate("2026-12-11T13:05:00.000Z")).toBe("11 de dezembro de 2026 às 10:05");
  });

  it("segundos não arredondam o minuto para cima", () => {
    expect(formatExpirationDate("2026-12-11T15:30:59.999Z")).toBe("11 de dezembro de 2026 às 12:30");
  });

  it("janeiro, sem o antigo horário de verão (acabou em 2019): UTC−3", () => {
    expect(formatExpirationDate("2026-01-15T15:00:00.000Z")).toBe("15 de janeiro de 2026 às 12:00");
  });

  it("não depende do fuso do processo (servidor em UTC ou em Tóquio)", () => {
    const iso = "2026-12-12T02:15:00.000Z";
    try {
      for (const tz of ["UTC", "Asia/Tokyo", "America/Los_Angeles"]) {
        vi.stubEnv("TZ", tz);
        expect(formatExpirationDate(iso)).toBe("11 de dezembro de 2026 às 23:15");
      }
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("aceita o formato gravado pelo repositório (ISO com Z) e também com deslocamento", () => {
    expect(formatExpirationDate("2026-12-11T12:30:00-03:00")).toBe("11 de dezembro de 2026 às 12:30");
  });
});

describe("expirationLabel", () => {
  it("setup com dono: sem aviso", () => {
    expect(expirationLabel(null)).toBeNull();
  });

  it("com data: a data formatada", () => {
    expect(expirationLabel("2026-12-11T15:30:00.000Z")).toBe("11 de dezembro de 2026 às 12:30");
  });

  it("data ilegível: o texto de reserva, para o aviso e o caminho para guardar continuarem", () => {
    expect(expirationLabel("ontem")).toBe(EXPIRATION_FALLBACK_LABEL);
    expect(`Este link expira em ${EXPIRATION_FALLBACK_LABEL}.`).toBe(
      "Este link expira em 7 dias a partir de quando foi salvo.",
    );
  });
});
