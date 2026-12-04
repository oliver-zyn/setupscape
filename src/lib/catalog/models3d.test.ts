import { describe, expect, it } from "vitest";
import { colorFromNames, colorFromText, colorNameFromHex, keyboardColorFromText } from "./colors";
import {
  GPU_BASE_LENGTH_MM,
  KEYBOARD_FORMATS,
  KEYBOARD_FORMAT_INFO,
  gpuModelId,
  keyboardFormat,
  monitorScale,
  ratio,
  scaleOrUndefined,
} from "./models3d";

describe("modelos 3D", () => {
  it("gpu: 3 ou mais ventoinhas usam gpu_3fan", () => {
    expect(gpuModelId(undefined)).toBe("gpu_2fan");
    expect(gpuModelId(1)).toBe("gpu_2fan");
    expect(gpuModelId(2)).toBe("gpu_2fan");
    expect(gpuModelId(3)).toBe("gpu_3fan");
    expect(gpuModelId(4)).toBe("gpu_3fan");
  });

  it("monitor: 16:9 escala igual nos dois eixos, 32:9 dobra a largura", () => {
    expect(monitorScale(27)).toEqual({ x: 1, y: 1 });
    expect(monitorScale(24)).toEqual({ x: 0.89, y: 0.89 });
    expect(monitorScale(49, { width: 32, height: 9 })).toEqual({ x: 2, y: 1 });
  });

  it("teclado: formato pelo campo da base ou pelo nome", () => {
    expect(keyboardFormat("TKL (80%)", null, "Qualquer")).toBe("tkl");
    expect(keyboardFormat("60%", null, "Qualquer")).toBe("60");
    expect(keyboardFormat(null, null, "Razer Huntsman V3 Pro Tenkeyless")).toBe("tkl");
    expect(keyboardFormat(null, null, "Keychron Q1 75% Keyboard")).toBe("75");
    expect(keyboardFormat("Other", "Compact (65%)", "Qualquer")).toBe("65");
    expect(keyboardFormat(null, null, "Logitech G915 Wireless")).toBe("full");
  });

  it("escala omite eixos iguais a 1", () => {
    expect(scaleOrUndefined({ x: 1, y: 1 })).toBeUndefined();
    expect(scaleOrUndefined({ x: 1.33, y: 1 })).toEqual({ x: 1.33 });
  });
});

describe("cores", () => {
  it("usa a primeira cor reconhecida da lista ou do nome", () => {
    expect(colorFromNames(["RGB", "WHITE", "BLACK"])).toBe("#f1f1f1");
    expect(colorFromNames([])).toBeUndefined();
    expect(colorFromText("Razer Viper V3 Pro White")).toBe("#f1f1f1");
    expect(colorFromText("Redragon M711 Cobra")).toBeUndefined();
  });

  it("nome da cor da paleta a partir do hexadecimal, para rótulos de variante", () => {
    expect(colorNameFromHex("#1e1f24")).toBe("Black");
    expect(colorNameFromHex("#F1F1F1")).toBe("White");
    expect(colorNameFromHex("#8a8d93")).toBe("Grey");
    expect(colorNameFromHex("#123456")).toBeUndefined();
    expect(colorNameFromHex(undefined)).toBeUndefined();
  });

  it("teclado ignora a cor do switch", () => {
    expect(keyboardColorFromText("Corsair K70 Cherry MX Red Gaming Keyboard")).toBeUndefined();
    expect(keyboardColorFromText("Ducky One 3 Kailh Box Brown Keyboard Pink")).toBe("#ec8fb0");
    expect(keyboardColorFromText("AZIO IZO Keyboard - Gateron Red Switches White")).toBe(
      "#f1f1f1",
    );
  });
});

describe("modelos 3D: casos de borda", () => {
  it("gpu sem ventoinha contada usa gpu_2fan", () => {
    expect(gpuModelId(0)).toBe("gpu_2fan");
  });

  it("razão arredondada em 2 casas sobre o comprimento-base de 300 mm", () => {
    expect(GPU_BASE_LENGTH_MM).toBe(300);
    expect(ratio(267, GPU_BASE_LENGTH_MM)).toBe(0.89);
    expect(ratio(336, GPU_BASE_LENGTH_MM)).toBe(1.12);
    expect(ratio(300, GPU_BASE_LENGTH_MM)).toBe(1);
  });

  it("monitor 16:10 fica mais alto que o 16:9 do mesmo tamanho", () => {
    const wide = monitorScale(24);
    const tall = monitorScale(24, { width: 16, height: 10 });
    expect(tall.y).toBeGreaterThan(wide.y);
    expect(tall.x).toBeLessThan(wide.x);
  });

  it("escala sem eixos ou com eixos indefinidos vira undefined", () => {
    expect(scaleOrUndefined({})).toBeUndefined();
    expect(scaleOrUndefined({ x: undefined, y: 1.2 })).toEqual({ y: 1.2 });
  });

  it("teclado: campo da base vence o nome e aceita maiúsculas e espaços", () => {
    expect(keyboardFormat("TKL (80%)", null, "Teclado 60%")).toBe("tkl");
    expect(keyboardFormat(" full size ", null, "Razer Huntsman TKL")).toBe("full");
    expect(keyboardFormat("Full Size", null, "Qualquer")).toBe("full");
  });

  it.each([
    ["Ducky One 3 Mini 60% Keyboard", "60"],
    ["Keychron V2 65 % Keyboard", "65"],
    ["Corsair K65 Plus 75% Wireless", "75"],
    ["Keychron K4 96% Wireless", "96"],
    ["Akko 3098 98% Keyboard", "96"],
    ["Leopold FC980M 1800 Layout", "96"],
    ["HyperX Alloy Origins Core tenkeyless", "tkl"],
    ["Qualquer 80% Keyboard", "tkl"],
    ["Logitech G915 Wireless", "full"],
  ])("teclado pelo nome: %s vira %s", (name, format) => {
    expect(keyboardFormat(null, null, name)).toBe(format);
  });

  it("teclado: size 'Other' sem detalhe cai no nome e, sem nada, no completo", () => {
    expect(keyboardFormat("Other", "None", "Razer Huntsman Tenkeyless")).toBe("tkl");
    expect(keyboardFormat("Other", "None", "Teclado")).toBe("full");
  });

  it("formatos menores dão teclados mais estreitos", () => {
    const widths = KEYBOARD_FORMATS.map((format) => KEYBOARD_FORMAT_INFO[format].widthRatio);
    expect(widths[0]).toBe(1);
    for (let i = 1; i < widths.length; i += 1) {
      expect(widths[i]).toBeLessThan(widths[i - 1] ?? 0);
    }
  });
});

describe("chaves herdadas de Object.prototype", () => {
  const PROTOTYPE_KEYS = ["constructor", "toString", "__proto__", "hasOwnProperty", "valueOf"];

  it.each(PROTOTYPE_KEYS)("campo size %s não vira formato de teclado", (size) => {
    expect(keyboardFormat(size, null, "Teclado")).toBe("full");
    expect(keyboardFormat(size.toUpperCase(), null, "Teclado TKL")).toBe("tkl");
  });

  it.each(PROTOTYPE_KEYS)("palavra %s não vira cor", (word) => {
    expect(colorFromNames([word, word.toUpperCase()])).toBeUndefined();
    expect(colorFromText(`${word} Gaming Mouse`)).toBeUndefined();
    expect(keyboardColorFromText(`${word} Keyboard`)).toBeUndefined();
  });
});
