import { describe, expect, it } from "vitest";
import {
  OPENDB_COMMIT,
  OPENDB_COMMIT_DATE,
  OPENDB_COMMIT_SHORT,
  OPENDB_LICENSE,
  OPENDB_LICENSE_CHANGE_DATE,
} from "./opendb";

describe("commit fixo da buildcores-open-db", () => {
  it("é anterior a 05/10/2026, quando o material novo passou a CC BY-NC-SA 4.0", () => {
    expect(OPENDB_LICENSE_CHANGE_DATE).toBe("2026-10-05");
    expect(OPENDB_COMMIT_DATE).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(OPENDB_COMMIT_DATE < OPENDB_LICENSE_CHANGE_DATE).toBe(true);
  });

  it("é um hash completo e a licença é a ODC-By 1.0", () => {
    expect(OPENDB_COMMIT).toMatch(/^[0-9a-f]{40}$/);
    expect(OPENDB_COMMIT_SHORT).toBe(OPENDB_COMMIT.slice(0, 7));
    expect(OPENDB_LICENSE).toEqual({
      name: "ODC-By 1.0",
      url: "https://opendatacommons.org/licenses/by/1-0/",
    });
  });
});
