import { describe, expect, it } from "vitest";
import { isMeasure } from "./measure";

describe("isMeasure", () => {
  it.each([
    '23,6"',
    "1920 × 1080",
    "144 Hz",
    "16 GB (2 × 8 GB)",
    "16 GB GDDR6X",
    "3.200 MT/s",
    "267 mm",
    "90 × 40 cm",
    " 2 TB",
    "27\"",
    "2560×1440",
    "1 TB",
    "2×",
  ])("%s é medida", (text) => {
    expect(isMeasure(text)).toBe(true);
  });

  it.each([
    "6 núcleos",
    "16 núcleos/32 threads",
    "2,5 slots",
    "AM5",
    "DDR5",
    "CL16",
    "lateral fechada",
    "até 5,7 GHz",
    "OC",
    "Preto",
    "",
  ])("%s é texto", (text) => {
    expect(isMeasure(text)).toBe(false);
  });
});
