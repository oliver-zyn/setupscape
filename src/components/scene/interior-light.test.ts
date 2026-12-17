import { Box3, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { CASE_MODELS } from "@/lib/models/case-models";
import { LIGHT_COLORS } from "@/lib/panel/colors";
import { LIGHTING_PRESETS, lambertLuminanceBound, sceneLightingPreset } from "@/lib/scene/lighting";
import { interiorCameraView, type InteriorSubject } from "./interior-camera";
import { interiorFillAim, interiorFillPeakGain } from "./interior-light";

/** Um gabinete médio (0,22 × 0,47 × 0,45 m) na mesa, à direita. */
const PC: InteriorSubject = { position: [0.45, 0.76, -0.12], rotationY: 0, mirrorX: false, size: [0.22, 0.47, 0.45] };

function vector([x, y, z]: readonly number[]): Vector3 {
  return new Vector3(x, y, z);
}

describe('preenchimento do "Ver por dentro"', () => {
  it("aponta para o centro do gabinete, do lado do vidro, da frente e de cima, perto dele", () => {
    const { source, target } = interiorFillAim(PC);
    expect(target).toEqual([0.45, 0.76 + 0.47 / 2, -0.12]);
    const offset = vector(source).sub(vector(target));
    // O vidro é a -X do gabinete; a frente, +Z.
    expect(offset.x).toBeLessThan(0);
    expect(offset.z).toBeGreaterThan(0);
    expect(offset.y).toBeGreaterThan(0);
    expect(-offset.x).toBeGreaterThan(offset.z);
    expect(offset.length()).toBeCloseTo(0.47 * 1.4);
  });

  it("acompanha o espelhamento e o giro do gabinete, do mesmo lado da câmera", () => {
    for (const mirrorX of [false, true]) {
      for (const rotationY of [0, Math.PI / 2, Math.PI, -0.4]) {
        const subject = { ...PC, mirrorX, rotationY };
        const { source, target } = interiorFillAim(subject);
        const camera = interiorCameraView(subject);
        expect(camera.target).toEqual(target);
        const light = vector(source).sub(vector(target)).normalize();
        const eye = vector(camera.position).sub(vector(camera.target)).normalize();
        // A luz vem quase de onde a câmera olha (menos de ~35° dela), um pouco mais de cima.
        expect(light.dot(eye), `${mirrorX} ${rotationY}`).toBeGreaterThan(Math.cos((35 * Math.PI) / 180));
        expect(light.y).toBeGreaterThan(eye.y);
      }
    }
  });

  it("o canto do gabinete do lado da luz recebe mais que o centro, na conta da caixa no mundo", () => {
    const { source, target } = interiorFillAim(PC);
    const [width, height, depth] = PC.size;
    const box = new Box3().setFromCenterAndSize(vector(target), new Vector3(width, height, depth));
    const nearest = box.clampPoint(vector(source), new Vector3());
    const expected = (vector(source).distanceTo(vector(target)) / vector(source).distanceTo(nearest)) ** 2;
    expect(interiorFillPeakGain(PC)).toBeCloseTo(expected, 6);
    expect(interiorFillPeakGain(PC)).toBeGreaterThan(2);
    // Giro e espelhamento não mudam as distâncias.
    for (const mirrorX of [false, true]) {
      for (const rotationY of [Math.PI / 2, -0.4]) {
        expect(interiorFillPeakGain({ ...PC, mirrorX, rotationY })).toBeCloseTo(expected, 6);
      }
    }
  });

  it("à noite, nem a parte do gabinete mais perto do preenchimento passa do limiar do bloom, com qualquer gabinete", () => {
    // O pior caso do modo (luz do quarto no máximo e fitas acesas); no gabinete não há decalque.
    const colors = [...LIGHT_COLORS.map((swatch) => swatch.hex), "#ffffff", "#ffff00", "#00ff00", "#0000ff"];
    const threshold = LIGHTING_PRESETS.night.bloom.threshold;
    for (const [model, { width, height, depth }] of Object.entries(CASE_MODELS)) {
      const gain = interiorFillPeakGain({ ...PC, size: [width, height, depth] });
      for (const cor of colors) {
        const open = sceneLightingPreset("night", { cor, intensidade: 1 }, cor, null, null, null, true);
        expect(lambertLuminanceBound(open, gain), `${model} ${cor}`).toBeLessThan(threshold);
      }
    }
  });
});
