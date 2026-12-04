/** Do chão: da parede da esquerda até a planta, da parede de fundo até a cadeira. */
export const FLOOR_SHADOW_POSITION: [number, number, number] = [0.15, 0.002, 0.61];
export const FLOOR_SHADOW_SCALE: [number, number] = [2.6, 1.8];

const deskScales = new Map<string, [number, number]>();

/**
 * Escala da sombra do tampo, sempre o mesmo array para a mesma medida. O
 * `ContactShadows` do drei põe a escala nas dependências do `useMemo` e, a
 * cada array novo, cria outros alvos de render, geometria e materiais sem
 * liberar os antigos. As medidas vêm do manifesto: poucas mesas, poucas chaves.
 */
export function deskShadowScale(width: number, depth: number): [number, number] {
  const key = `${width}x${depth}`;
  let scale = deskScales.get(key);
  if (!scale) {
    scale = [width, depth];
    deskScales.set(key, scale);
  }
  return scale;
}
