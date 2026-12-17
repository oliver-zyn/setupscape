import { describe, expect, it } from "vitest";
import { LIGHT_OF_LIGHTING, SCENE_LIGHTING, sceneLighting } from "./scene-light";
import { SCENE_LIGHTS } from "./schema";

describe("luz da cena", () => {
  it("a luz gravada vale mais que a preferência de quem olha", () => {
    expect(sceneLighting({ luz: "noite" }, "day")).toBe("night");
    expect(sceneLighting({ luz: "dia" }, "night")).toBe("day");
  });

  it("sem o campo (setups de antes dele), vale a preferência, como sempre", () => {
    expect(sceneLighting({}, "night")).toBe("night");
    expect(sceneLighting({}, "day")).toBe("day");
  });

  it("os dois mapas vão e voltam", () => {
    for (const luz of SCENE_LIGHTS) {
      expect(LIGHT_OF_LIGHTING[SCENE_LIGHTING[luz]]).toBe(luz);
    }
  });
});
