import { caseModelFields, classifyCase } from "./case-type";
import { chairTypeFields, inferChairType } from "./chair-type";
import { colorFromNames, colorFromText, keyboardColorFromText } from "./colors";
import {
  CPU_MIN_YEAR,
  CPU_YEAR_BY_MICROARCHITECTURE,
  GAMING_KEYBOARD,
  GAMING_MOUSE,
  GPU_RECENT_CHIPSET,
  HEADSET,
  IN_EAR,
  MONITOR_MIN_REFRESH_HZ,
  MONITOR_SIZE_IN,
  PSU_EFFICIENCIES,
  PSU_FORM_FACTORS,
  PSU_WATTAGE,
  RAM_CAPACITY_GB,
  RAM_MIN_SPEED,
  RAM_MODULES,
  STORAGE_CAPACITY_TB,
} from "./filters";
import { inferKeyboardFormat, keyboardFormatFields } from "./keyboard-layout";
import { GPU_BASE_LENGTH_MM, gpuModelId, ratio, scaleOrUndefined } from "./models3d";
import { classifyMonitor, monitorModelFields } from "./monitor-class";
import { type Params3d, SPEC_LIST_MAX, SPEC_TEXT_MAX, type SpecValue } from "./product";
import type {
  RawBase,
  RawCpu,
  RawGpu,
  RawHeadset,
  RawKeyboard,
  RawMonitor,
  RawMouse,
  RawPcCase,
  RawPsu,
  RawRam,
  RawStorage,
} from "./raw";

/*
 * Leitura de cada categoria: do registro já validado pelo schema da base, tira
 * as specs, o modelo 3D e os parâmetros 3D, ou devolve o motivo do filtro.
 * Quem monta o produto é mappers.ts.
 */

export interface Draft {
  specs: Record<string, SpecValue | null | undefined>;
  modelo_3d_id: string | null;
  params_3d: Params3d;
}

export type Filtered = { kind: "filtered"; reason: string };

export function filtered(reason: string): Filtered {
  return { kind: "filtered", reason };
}

function plausibleYear(year: number | null | undefined): number | undefined {
  return year !== null && year !== undefined && Number.isInteger(year) && year >= 1990 && year <= 2100
    ? year
    : undefined;
}

function positive(value: number | null | undefined): number | undefined {
  return value !== null && value !== undefined && value > 0 ? value : undefined;
}

/** Texto opcional da base: vazio ou longo demais para uma spec vira `undefined`. */
function text(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed && trimmed.length <= SPEC_TEXT_MAX ? trimmed : undefined;
}

/** Lista opcional da base sem itens vazios; vazia ou fora dos limites de spec vira `undefined`. */
function nonEmpty(list: readonly string[] | null | undefined): string[] | undefined {
  const items = (list ?? []).map((item) => item.trim()).filter((item) => item !== "");
  const fits = items.length <= SPEC_LIST_MAX && items.every((item) => item.length <= SPEC_TEXT_MAX);
  return items.length > 0 && fits ? items : undefined;
}

function params3d(color: string | undefined, rest: Omit<Params3d, "cor"> = {}): Params3d {
  const params: Params3d = {};
  if (color) params.cor = color;
  if (rest.escala) params.escala = rest.escala;
  if (rest.partes) params.partes = rest.partes;
  return params;
}

export function mapCpu(raw: RawCpu): Draft | Filtered {
  const year = plausibleYear(raw.metadata.releaseYear);
  const estimatedYear =
    year ?? CPU_YEAR_BY_MICROARCHITECTURE.get(raw.microarchitecture?.trim() ?? "");
  if (estimatedYear === undefined) return filtered("sem ano de lançamento");
  if (estimatedYear < CPU_MIN_YEAR) return filtered(`lançado antes de ${CPU_MIN_YEAR}`);

  const graphics = raw.specifications?.integratedGraphics?.model?.trim();
  return {
    specs: {
      socket: raw.socket.trim(),
      nucleos: raw.cores.total,
      threads: raw.cores.threads,
      clock_base_ghz: positive(raw.clocks?.performance?.base),
      clock_boost_ghz: positive(raw.clocks?.performance?.boost),
      tdp_w: positive(raw.specifications?.tdp),
      memoria: nonEmpty(raw.specifications?.memory?.types),
      video_integrado: graphics === undefined ? undefined : graphics !== "" && graphics !== "None",
      ano: year,
    },
    modelo_3d_id: null,
    params_3d: {},
  };
}

function fanCount(cooling: string | null | undefined): number | undefined {
  const match = /^(\d+)\s+fans?$/i.exec(cooling?.trim() ?? "");
  return match ? Number(match[1]) : undefined;
}

export function mapGpu(raw: RawGpu): Draft | Filtered {
  if (!GPU_RECENT_CHIPSET.test(raw.chipset.trim())) {
    return filtered("geração antiga ou linha profissional");
  }
  const fans = fanCount(raw.cooling);
  const length = positive(raw.length);
  const lengthOk = length !== undefined && length >= 100 && length <= 500;
  const color = colorFromNames(raw.color);
  return {
    specs: {
      fabricante_chipset: raw.chipset_manufacturer.trim(),
      chipset: raw.chipset.trim(),
      memoria_gb: raw.memory,
      tipo_memoria: text(raw.memory_type),
      comprimento_mm: lengthOk ? length : undefined,
      slots: positive(raw.total_slot_width),
      tdp_w: positive(raw.tdp),
      ventoinhas: fans,
    },
    modelo_3d_id: gpuModelId(fans),
    params_3d: params3d(color, {
      escala: lengthOk ? scaleOrUndefined({ x: ratio(length, GPU_BASE_LENGTH_MM) }) : undefined,
    }),
  };
}

/**
 * RGB pelo campo `rgb` ou, sem ele, pela lista de iluminação: RGB ou ARGB na
 * lista é true e só "None" é false. Lista vazia ou outra luz não diz nada.
 */
function ramRgb(raw: Pick<RawRam, "rgb" | "lighting">): boolean | undefined {
  if (raw.rgb !== null && raw.rgb !== undefined) return raw.rgb;
  const lighting = nonEmpty(raw.lighting) ?? [];
  if (lighting.some((item) => /rgb/i.test(item))) return true;
  if (lighting.length > 0 && lighting.every((item) => /^none$/i.test(item))) return false;
  return undefined;
}

export function mapRam(raw: RawRam): Draft | Filtered {
  const type = raw.ram_type.trim().toUpperCase();
  const minSpeed = RAM_MIN_SPEED.get(type);
  if (minSpeed === undefined) return filtered("geração de memória antiga");
  if (!/DIMM/i.test(raw.form_factor) || /SO-?DIMM/i.test(raw.form_factor)) {
    return filtered("memória de notebook (SO-DIMM)");
  }
  if (raw.ecc?.trim() === "ECC" || raw.registered?.trim() === "Registered") {
    return filtered("memória de servidor (ECC ou registrada)");
  }
  if (raw.modules.quantity !== RAM_MODULES) return filtered(`kit sem ${RAM_MODULES} módulos`);
  if (raw.capacity < RAM_CAPACITY_GB.min || raw.capacity > RAM_CAPACITY_GB.max) {
    return filtered(`kit fora de ${RAM_CAPACITY_GB.min} a ${RAM_CAPACITY_GB.max} GB`);
  }
  if (raw.speed < minSpeed) return filtered(`${type} abaixo de ${minSpeed} MT/s`);

  return {
    specs: {
      tipo: type,
      capacidade_gb: raw.capacity,
      modulos: `${raw.modules.quantity} x ${raw.modules.capacity_gb} GB`,
      velocidade_mts: raw.speed,
      latencia_cas: positive(raw.cas_latency),
      rgb: ramRgb(raw),
    },
    modelo_3d_id: null,
    params_3d: {},
  };
}

export function mapStorage(raw: RawStorage): Draft | Filtered {
  const nvme = raw.nvme === true || /pcie|nvme/i.test(raw.interface);
  if (raw.storage_type.trim() !== "SSD" || !nvme || !raw.form_factor.trim().startsWith("M.2")) {
    return filtered("não é SSD NVMe M.2");
  }
  const terabytes = raw.capacity / 1000;
  if (terabytes < STORAGE_CAPACITY_TB.min || terabytes > STORAGE_CAPACITY_TB.max) {
    return filtered(`fora de ${STORAGE_CAPACITY_TB.min} a ${STORAGE_CAPACITY_TB.max} TB`);
  }
  return {
    specs: {
      tipo: "SSD NVMe",
      formato: raw.form_factor.trim(),
      interface: raw.interface.trim(),
      capacidade_gb: raw.capacity,
    },
    modelo_3d_id: null,
    params_3d: {},
  };
}

/** Map: o texto vem da base e "constructor" não pode herdar de Object.prototype. */
const PSU_MODULAR: ReadonlyMap<string, string> = new Map([
  ["Full", "total"],
  ["Semi-Modular", "semi"],
  ["Non-Modular", "não"],
]);

export function mapPsu(raw: RawPsu): Draft | Filtered {
  const formFactor = raw.form_factor?.trim() ?? "";
  const efficiency = raw.efficiency_rating?.trim() ?? "";
  if (!PSU_FORM_FACTORS.has(formFactor)) return filtered("formato fora de ATX, SFX e SFX-L");
  if (raw.wattage < PSU_WATTAGE.min || raw.wattage > PSU_WATTAGE.max) {
    return filtered(`potência fora de ${PSU_WATTAGE.min} a ${PSU_WATTAGE.max} W`);
  }
  if (!PSU_EFFICIENCIES.has(efficiency)) return filtered("eficiência abaixo de 80+ Gold");
  const modular = text(raw.modular);
  return {
    specs: {
      potencia_w: raw.wattage,
      eficiencia: efficiency,
      modular: modular === undefined ? undefined : (PSU_MODULAR.get(modular) ?? modular),
      formato: formFactor,
    },
    modelo_3d_id: null,
    params_3d: {},
  };
}

/** Painel de vidro (ou acrílico) deixa ver a GPU por dentro do gabinete. */
function hasGlassPanel(raw: Pick<RawPcCase, "side_panel" | "has_transparent_side_panel">) {
  const panel = text(raw.side_panel);
  return panel ? /glass|acrylic/i.test(panel) : raw.has_transparent_side_panel === true;
}

/**
 * Tipo, frente e ventoinhas pelo nome cru da base (o do catálogo perde o que
 * vem depois de "with") e pelas placas-mãe aceitas, e o modelo da família
 * que segue os três (case-type.ts).
 */
export function mapPcCase(raw: RawPcCase): Draft | Filtered {
  const formFactor = raw.form_factor.trim();
  if (!/tower/i.test(formFactor) || /slim/i.test(formFactor)) {
    return filtered("não é gabinete torre");
  }
  const color = colorFromNames(raw.color);
  const maxGpu = positive(raw.max_video_card_length);
  const classe = classifyCase({
    name: raw.metadata.name,
    formFactor,
    motherboards: raw.supported_motherboard_form_factors ?? undefined,
  });
  const { modelo_3d_id, partes } = caseModelFields({ ...classe, glass: hasGlassPanel(raw) });
  return {
    specs: {
      formato: formFactor,
      painel_lateral: text(raw.side_panel),
      gpu_max_mm: maxGpu,
      tipo: classe.tipo,
      frente: classe.frente,
      ventoinhas_frontais: classe.ventoinhas_frontais,
    },
    modelo_3d_id,
    params_3d: params3d(color, { partes }),
  };
}

/**
 * Proporção pela resolução, curvo pelo nome ou pela linha de produto e o
 * modelo da família que segue os dois, com a escala sobre a tela dele
 * (monitor-class.ts).
 */
export function mapMonitor(raw: RawMonitor, name: string): Draft | Filtered {
  if (raw.screen_size < MONITOR_SIZE_IN.min || raw.screen_size > MONITOR_SIZE_IN.max) {
    return filtered(`tela fora de ${MONITOR_SIZE_IN.min} a ${MONITOR_SIZE_IN.max} polegadas`);
  }
  if (raw.refresh_rate < MONITOR_MIN_REFRESH_HZ) {
    return filtered(`abaixo de ${MONITOR_MIN_REFRESH_HZ} Hz`);
  }
  const { horizontalRes, verticalRes } = raw.resolution;
  const { proporcao, curvo } = classifyMonitor({
    name,
    resolution: { width: horizontalRes, height: verticalRes },
    declaredProportion: text(raw.aspect_ratio),
  });
  const specs = {
    tamanho_pol: raw.screen_size,
    resolucao: `${horizontalRes}x${verticalRes}`,
    taxa_hz: raw.refresh_rate,
    painel: text(raw.panel_type),
    proporcao,
    curvo,
    tempo_resposta_ms: positive(raw.response_time),
  };
  const { modelo_3d_id, escala } = monitorModelFields(specs);
  return { specs, modelo_3d_id, params_3d: params3d(colorFromNames(raw.color), { escala }) };
}

const NOT_GAMING_REASON = "sem linha gamer no nome nem dados técnicos";

function hasValues(specs: Draft["specs"]): boolean {
  return Object.values(specs).some((value) => value != null);
}

export function mapKeyboard(raw: RawKeyboard, name: string): Draft | Filtered {
  if (raw.size?.trim() === "Numpad" || /\b(numpad|keypad)\b/i.test(name)) {
    return filtered("teclado numérico avulso");
  }
  const details = {
    switch: text(raw.switch_type),
    conexao: nonEmpty(raw.connectivity),
  };
  if (!GAMING_KEYBOARD.test(name) && !text(raw.size) && !hasValues(details)) {
    return filtered(NOT_GAMING_REASON);
  }
  // Sem escala: o modelo do layout já tem a largura certa. Só o 96% traz a
  // dele, porque usa o keyboard_full estreitado.
  const { specs, modelo_3d_id, escala } = keyboardFormatFields(
    inferKeyboardFormat(raw.size, raw.size_other, name),
  );
  return {
    specs: { ...specs, ...details },
    modelo_3d_id,
    params_3d: params3d(keyboardColorFromText(name), { escala }),
  };
}

export function mapMouse(raw: RawMouse, name: string): Draft | Filtered {
  const specs = {
    conexao: nonEmpty(raw.connectivity),
    dpi_max: positive(raw.max_dpi),
    peso_g: positive(raw.weight),
    sensor: text(raw.sensor),
  };
  if (!GAMING_MOUSE.test(name) && !hasValues(specs)) return filtered(NOT_GAMING_REASON);
  return { specs, modelo_3d_id: "mouse_basic", params_3d: params3d(colorFromText(name)) };
}

export function mapChair(_raw: RawBase, name: string): Draft {
  const { specs, modelo_3d_id } = chairTypeFields(inferChairType(name));
  return { specs, modelo_3d_id, params_3d: params3d(colorFromText(name)) };
}

export function mapHeadset(raw: RawHeadset, name: string): Draft | Filtered {
  if (IN_EAR.test(name)) return filtered("fone intra-auricular");
  if (!HEADSET.test(name)) return filtered("fone sem headset ou gaming no nome");
  const color = colorFromText(name);
  return {
    specs: {
      conexao: nonEmpty(raw.connection_types),
      microfone: raw.has_microphone ?? undefined,
    },
    modelo_3d_id: "headset_basic",
    params_3d: params3d(color),
  };
}
