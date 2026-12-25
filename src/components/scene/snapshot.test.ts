import { Group, Mesh, OrthographicCamera, PerspectiveCamera, Scene } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DeskModelId } from "@/lib/scene/desks";
import { chromeLayout } from "@/test/stage-layouts";
import {
  applyPose,
  CAMERA_VIEWS,
  cameraViewFor,
  fitVerticalFov,
  poseForView,
  poseInStage,
  type CameraViewId,
} from "./camera";
import { framedPose } from "./framing";
import {
  drawSnapshot,
  HIDDEN_IN_SNAPSHOT,
  type SnapshotComposer,
  type SnapshotRenderer,
} from "./snapshot";

/** A interface aberta por cima da tela, no editor e no /s: a imagem fica deslocada para o espaço livre. */
const OPEN_STAGES = [
  "editor 1280×800 cartão aberto",
  "editor 390×844 folha aberta",
  "/s 1280×800 painel aberto",
  "/s 390×844 gaveta aberta",
].map(chromeLayout);

/** Renderer falso: guarda tamanho e densidade e anota cada desenho. */
function fakeRenderer(renderImpl: (call: number) => void = () => {}, size = { width: 800, height: 600 }) {
  const state = { ...size, pixelRatio: 2 };
  const renders: { width: number; height: number; pixelRatio: number; aspect: number }[] = [];
  const canvas = { id: "canvas-da-cena" } as unknown as HTMLCanvasElement;
  const gl: SnapshotRenderer = {
    domElement: canvas,
    getPixelRatio: () => state.pixelRatio,
    getSize: (target) => target.set(state.width, state.height),
    setPixelRatio: (value) => {
      state.pixelRatio = value;
    },
    setSize: (width, height) => {
      state.width = width;
      state.height = height;
    },
    render: (_scene, camera) => {
      renders.push({ ...state, aspect: (camera as PerspectiveCamera).aspect });
      renderImpl(renders.length);
    },
  };
  return { gl, state, renders, canvas };
}

function cameraOnScreen({ width, height } = { width: 800, height: 600 }): PerspectiveCamera {
  const camera = new PerspectiveCamera(40, width / height, 0.1, 30);
  camera.position.set(1, 2, 3);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return camera;
}

function cameraState(camera: PerspectiveCamera) {
  return {
    position: camera.position.toArray(),
    quaternion: camera.quaternion.toArray(),
    fov: camera.fov,
    aspect: camera.aspect,
    projection: camera.projectionMatrix.toArray(),
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("drawSnapshot", () => {
  it("desenha no tamanho pedido, com a vista ajustada ao formato, e lê na hora", () => {
    const { gl, renders, canvas } = fakeRenderer();
    const camera = cameraOnScreen();
    let fovAtRead = 0;
    const read = vi.fn((source: HTMLCanvasElement) => {
      fovAtRead = camera.fov;
      expect(camera.position.toArray()).toEqual(CAMERA_VIEWS.frontal.position);
      return source;
    });
    const result = drawSnapshot({ gl, scene: new Scene(), camera }, CAMERA_VIEWS.frontal, 984, 1100, read);

    expect(result).toBe(canvas);
    expect(read).toHaveBeenCalledOnce();
    expect(renders[0]).toEqual({ width: 984, height: 1100, pixelRatio: 1, aspect: 984 / 1100 });
    expect(fovAtRead).toBeCloseTo(fitVerticalFov(CAMERA_VIEWS.frontal, 984 / 1100));
  });

  it("volta tamanho, densidade e câmera como estavam e redesenha a tela", () => {
    const { gl, state, renders } = fakeRenderer();
    const camera = cameraOnScreen();
    const before = cameraState(camera);
    drawSnapshot({ gl, scene: new Scene(), camera }, CAMERA_VIEWS.tres_quartos, 984, 700, () => null);

    expect(state).toEqual({ width: 800, height: 600, pixelRatio: 2 });
    expect(cameraState(camera)).toEqual(before);
    expect(renders).toHaveLength(2);
    expect(renders[1]).toEqual({ width: 800, height: 600, pixelRatio: 2, aspect: 800 / 600 });
  });

  it.each(OPEN_STAGES)("$name: o card sai centrado, sem o deslocamento da tela, e a tela volta deslocada", ({ size, insets }) => {
    const camera = cameraOnScreen(size);
    applyPose(camera, poseInStage(CAMERA_VIEWS.frontal, size, insets));
    expect(camera.view?.enabled).toBe(true);
    const before = cameraState(camera);
    const projections: number[][] = [];
    const { gl, state } = fakeRenderer(undefined, size);
    const render = gl.render;
    gl.render = (scene, drawn) => {
      projections.push((drawn as PerspectiveCamera).projectionMatrix.toArray());
      render(scene, drawn);
    };
    let enabledAtRead: boolean | undefined;
    drawSnapshot({ gl, scene: new Scene(), camera }, CAMERA_VIEWS.frontal, 1080, 1920, () => {
      enabledAtRead = camera.view?.enabled;
    });

    expect(enabledAtRead).toBe(false);
    const centered = new PerspectiveCamera(40, 1080 / 1920, 0.1, 30);
    applyPose(centered, poseForView(CAMERA_VIEWS.frontal, 1080 / 1920));
    expect(projections[0]).toEqual(centered.projectionMatrix.toArray());
    expect(cameraState(camera)).toEqual(before);
    expect(camera.view?.enabled).toBe(true);
    expect(projections[1]).toEqual(before.projection);
    expect(state).toEqual({ ...size, pixelRatio: 2 });
  });

  it("quando o desenho lança, sobe o erro original e tudo volta, mesmo se o redesenho também falhar", () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const { gl, state } = fakeRenderer((call) => {
      throw new Error(call === 1 ? "contexto WebGL perdido" : "redesenho falhou");
    });
    const camera = cameraOnScreen();
    const before = cameraState(camera);
    const read = vi.fn();

    expect(() =>
      drawSnapshot({ gl, scene: new Scene(), camera }, CAMERA_VIEWS.frontal, 984, 1100, read),
    ).toThrow("contexto WebGL perdido");
    expect(read).not.toHaveBeenCalled();
    expect(state).toEqual({ width: 800, height: 600, pixelRatio: 2 });
    expect(cameraState(camera)).toEqual(before);
    expect(logged).toHaveBeenCalledOnce();
  });

  it.each(OPEN_STAGES)("$name: se a captura lança, o deslocamento da tela volta", ({ size, insets }) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const camera = cameraOnScreen(size);
    applyPose(camera, poseInStage(CAMERA_VIEWS.frontal, size, insets));
    const before = cameraState(camera);
    const viewBefore = { ...camera.view! };
    const { gl } = fakeRenderer((call) => {
      if (call === 1) throw new Error("contexto WebGL perdido");
    }, size);
    expect(() =>
      drawSnapshot({ gl, scene: new Scene(), camera }, CAMERA_VIEWS.frontal, 984, 1100, vi.fn()),
    ).toThrow("contexto WebGL perdido");
    expect(camera.view?.enabled).toBe(true);
    expect({ ...camera.view }).toEqual(viewBefore);
    expect(cameraState(camera)).toEqual(before);
  });

  it("quando só a leitura lança, o erro dela sobe e a tela é redesenhada", () => {
    const { gl, state, renders } = fakeRenderer();
    const camera = cameraOnScreen();
    expect(() =>
      drawSnapshot({ gl, scene: new Scene(), camera }, CAMERA_VIEWS.frontal, 984, 1100, () => {
        throw new Error("sem canvas 2D");
      }),
    ).toThrow("sem canvas 2D");
    expect(state).toEqual({ width: 800, height: 600, pixelRatio: 2 });
    expect(renders).toHaveLength(2);
  });

  it("recusa câmera sem perspectiva sem mexer no renderer", () => {
    const { gl, state, renders } = fakeRenderer();
    const camera = new OrthographicCamera();
    expect(() =>
      drawSnapshot({ gl, scene: new Scene(), camera }, CAMERA_VIEWS.frontal, 10, 10, () => null),
    ).toThrow("câmera fixa");
    expect(state).toEqual({ width: 800, height: 600, pixelRatio: 2 });
    expect(renders).toHaveLength(0);
  });
});

/** Renderer falso que também anota cada setSize (com updateStyle) e pode falhar no setSize. */
function recordingRenderer(
  start: { width: number; height: number; pixelRatio: number },
  failures: { render?: (call: number) => void; setSize?: (width: number, height: number) => void } = {},
) {
  const state = { ...start };
  const renders: { width: number; height: number; pixelRatio: number }[] = [];
  const setSizeCalls: { width: number; height: number; updateStyle: boolean | undefined }[] = [];
  const canvas = { id: "canvas-da-cena" } as unknown as HTMLCanvasElement;
  const gl: SnapshotRenderer = {
    domElement: canvas,
    getPixelRatio: () => state.pixelRatio,
    getSize: (target) => target.set(state.width, state.height),
    setPixelRatio: (value) => {
      state.pixelRatio = value;
    },
    setSize: (width, height, updateStyle) => {
      setSizeCalls.push({ width, height, updateStyle });
      failures.setSize?.(width, height);
      state.width = width;
      state.height = height;
    },
    render: () => {
      renders.push({ ...state });
      failures.render?.(renders.length);
    },
  };
  return { gl, state, renders, setSizeCalls, canvas };
}

describe("drawSnapshot: densidade de pixels", () => {
  it.each([1, 1.5, 2, 3])(
    "com a tela em dpr %s, desenha em dpr 1 no tamanho exato e volta ao dpr da tela",
    (dpr) => {
      const { gl, state, renders } = recordingRenderer({ width: 640, height: 480, pixelRatio: dpr });
      const camera = cameraOnScreen();
      let atRead: typeof state | null = null;
      drawSnapshot({ gl, scene: new Scene(), camera }, CAMERA_VIEWS.frontal, 1080, 1920, () => {
        atRead = { ...state };
      });

      expect(atRead).toEqual({ width: 1080, height: 1920, pixelRatio: 1 });
      expect(renders[0]).toEqual({ width: 1080, height: 1920, pixelRatio: 1 });
      expect(state).toEqual({ width: 640, height: 480, pixelRatio: dpr });
      expect(renders.at(-1)).toEqual({ width: 640, height: 480, pixelRatio: dpr });
    },
  );

  it("nunca mexe no tamanho em CSS do canvas (updateStyle false nas duas trocas)", () => {
    const { gl, setSizeCalls } = recordingRenderer({ width: 640, height: 480, pixelRatio: 2 });
    drawSnapshot({ gl, scene: new Scene(), camera: cameraOnScreen() }, CAMERA_VIEWS.tres_quartos, 1200, 630, () => null);
    expect(setSizeCalls).toEqual([
      { width: 1200, height: 630, updateStyle: false },
      { width: 640, height: 480, updateStyle: false },
    ]);
  });
});

describe("drawSnapshot: falhas", () => {
  it("se só o redesenho de volta falha, a captura vale, o erro vai para o console e tudo volta", () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const { gl, state, renders } = recordingRenderer(
      { width: 800, height: 600, pixelRatio: 2 },
      {
        render: (call) => {
          if (call === 2) throw new Error("contexto perdido no redesenho");
        },
      },
    );
    const camera = cameraOnScreen();
    const before = cameraState(camera);
    const result = drawSnapshot({ gl, scene: new Scene(), camera }, CAMERA_VIEWS.frontal, 984, 1100, () => "png");

    expect(result).toBe("png");
    expect(renders).toHaveLength(2);
    expect(state).toEqual({ width: 800, height: 600, pixelRatio: 2 });
    expect(cameraState(camera)).toEqual(before);
    expect(logged).toHaveBeenCalledOnce();
    expect(String(logged.mock.calls[0]?.[1])).toContain("contexto perdido no redesenho");
  });

  it("se a cópia do canvas lança, o erro dela sobe e câmera e renderer voltam como estavam", () => {
    const { gl, state, renders } = recordingRenderer({ width: 800, height: 600, pixelRatio: 1.25 });
    const camera = cameraOnScreen();
    const before = cameraState(camera);
    expect(() =>
      drawSnapshot({ gl, scene: new Scene(), camera }, CAMERA_VIEWS.tres_quartos, 1080, 1920, () => {
        throw new DOMException("canvas contaminado", "SecurityError");
      }),
    ).toThrow("canvas contaminado");
    expect(state).toEqual({ width: 800, height: 600, pixelRatio: 1.25 });
    expect(cameraState(camera)).toEqual(before);
    expect(renders.at(-1)).toEqual({ width: 800, height: 600, pixelRatio: 1.25 });
  });

  it("se a cópia e o redesenho lançam, sobe o erro da cópia", () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const { gl, state } = recordingRenderer(
      { width: 800, height: 600, pixelRatio: 2 },
      {
        render: (call) => {
          if (call === 2) throw new Error("redesenho falhou");
        },
      },
    );
    const camera = cameraOnScreen();
    const before = cameraState(camera);
    expect(() =>
      drawSnapshot({ gl, scene: new Scene(), camera }, CAMERA_VIEWS.frontal, 984, 1100, () => {
        throw new Error("toBlob falhou");
      }),
    ).toThrow("toBlob falhou");
    expect(state).toEqual({ width: 800, height: 600, pixelRatio: 2 });
    expect(cameraState(camera)).toEqual(before);
    expect(logged).toHaveBeenCalledOnce();
  });

  it("se o renderer recusa o tamanho do card, o erro sobe sem desenhar nem ler e tudo volta", () => {
    const { gl, state, renders } = recordingRenderer(
      { width: 800, height: 600, pixelRatio: 2 },
      {
        setSize: (width) => {
          if (width === 99999) throw new RangeError("tamanho maior que o máximo do WebGL");
        },
      },
    );
    const camera = cameraOnScreen();
    const before = cameraState(camera);
    const read = vi.fn();
    expect(() =>
      drawSnapshot({ gl, scene: new Scene(), camera }, CAMERA_VIEWS.frontal, 99999, 99999, read),
    ).toThrow(RangeError);
    expect(read).not.toHaveBeenCalled();
    expect(state).toEqual({ width: 800, height: 600, pixelRatio: 2 });
    expect(cameraState(camera)).toEqual(before);
    expect(renders).toEqual([{ width: 800, height: 600, pixelRatio: 2 }]);
  });

  it("depois de uma captura que falhou, a próxima funciona igual", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let failNext = true;
    const { gl, state, renders } = recordingRenderer(
      { width: 800, height: 600, pixelRatio: 2 },
      {
        render: () => {
          if (failNext) {
            failNext = false;
            throw new Error("primeira falha");
          }
        },
      },
    );
    const camera = cameraOnScreen();
    const before = cameraState(camera);
    expect(() => drawSnapshot({ gl, scene: new Scene(), camera }, CAMERA_VIEWS.frontal, 984, 1100, () => null)).toThrow();
    renders.length = 0;
    expect(drawSnapshot({ gl, scene: new Scene(), camera }, CAMERA_VIEWS.frontal, 984, 1100, () => "ok")).toBe("ok");
    expect(renders).toEqual([
      { width: 984, height: 1100, pixelRatio: 1 },
      { width: 800, height: 600, pixelRatio: 2 },
    ]);
    expect(state).toEqual({ width: 800, height: 600, pixelRatio: 2 });
    expect(cameraState(camera)).toEqual(before);
  });
});

describe("drawSnapshot: câmera", () => {
  it("capturas seguidas nas duas vistas não deixam a câmera da tela andar", () => {
    const { gl } = recordingRenderer({ width: 800, height: 600, pixelRatio: 2 });
    const camera = cameraOnScreen();
    const before = cameraState(camera);
    for (const view of ["frontal", "tres_quartos", "frontal"] as const) {
      for (const [width, height] of [[1080, 1920], [1080, 1350], [1200, 630]] as const) {
        drawSnapshot({ gl, scene: new Scene(), camera }, CAMERA_VIEWS[view], width, height, () => null);
      }
    }
    expect(cameraState(camera)).toEqual(before);
  });

  /** Posição da câmera na captura da vista da mesa, como a `ReadOnlyScene` resolve. */
  function seenOn(desk: DeskModelId, view: CameraViewId) {
    const { gl } = recordingRenderer({ width: 800, height: 600, pixelRatio: 1 });
    const camera = cameraOnScreen();
    return drawSnapshot({ gl, scene: new Scene(), camera }, cameraViewFor(view, desk), 1200, 630, () => ({
      position: camera.position.toArray(),
      fov: camera.fov,
    }));
  }

  it("cada vista usa a própria posição na captura (desk_120: as de CAMERA_VIEWS)", () => {
    expect(seenOn("desk_120", "frontal").position).toEqual(CAMERA_VIEWS.frontal.position);
    expect(seenOn("desk_120", "tres_quartos").position).toEqual(CAMERA_VIEWS.tres_quartos.position);
  });

  it("a L em 3/4 sai na pose da L, como na tela; de frente, na posição de sempre", () => {
    const own = cameraViewFor("tres_quartos", "desk_l");
    const seen = seenOn("desk_l", "tres_quartos");
    expect(seen.position).toEqual(own.position);
    expect(seen.position).not.toEqual(CAMERA_VIEWS.tres_quartos.position);
    expect(seen.fov).toBeCloseTo(fitVerticalFov(own, 1200 / 630), 9);
    expect(seenOn("desk_l", "frontal").position).toEqual(CAMERA_VIEWS.frontal.position);
  });

  it("a 160 em 3/4 também sai na pose dela", () => {
    expect(seenOn("desk_160", "tres_quartos").position).toEqual(cameraViewFor("tres_quartos", "desk_160").position);
  });

  it("câmera ortográfica não é suportada: lança antes de ler o renderer e não muda a câmera", () => {
    const { gl, state, renders, setSizeCalls } = recordingRenderer({ width: 800, height: 600, pixelRatio: 2 });
    const camera = new OrthographicCamera(-2, 2, 1.5, -1.5, 0.1, 30);
    camera.position.set(1, 2, 3);
    camera.updateMatrixWorld();
    const before = { position: camera.position.toArray(), zoom: camera.zoom, left: camera.left };
    const read = vi.fn();
    expect(() => drawSnapshot({ gl, scene: new Scene(), camera }, CAMERA_VIEWS.tres_quartos, 1080, 1920, read)).toThrow(
      "câmera fixa",
    );
    expect(read).not.toHaveBeenCalled();
    expect(setSizeCalls).toHaveLength(0);
    expect(renders).toHaveLength(0);
    expect(state).toEqual({ width: 800, height: 600, pixelRatio: 2 });
    expect({ position: camera.position.toArray(), zoom: camera.zoom, left: camera.left }).toEqual(before);
  });

  it("com pós-processamento, desenha pelo compositor no tamanho do card e volta o tamanho dele", () => {
    const { gl, state, renders } = fakeRenderer();
    const camera = cameraOnScreen();
    const composerSizes: [number, number, boolean | undefined][] = [];
    const composerDraws: { width: number; height: number; pixelRatio: number }[] = [];
    const composer: SnapshotComposer = {
      setSize: (width, height, updateStyle) => composerSizes.push([width, height, updateStyle]),
      render: () => composerDraws.push({ ...state }),
    };
    const read = vi.fn(() => "lido");

    expect(drawSnapshot({ gl, scene: new Scene(), camera, composer }, CAMERA_VIEWS.frontal, 1080, 1920, read)).toBe(
      "lido",
    );

    expect(renders).toHaveLength(0);
    expect(composerDraws).toEqual([
      { width: 1080, height: 1920, pixelRatio: 1 },
      { width: 800, height: 600, pixelRatio: 2 },
    ]);
    expect(composerSizes).toEqual([
      [1080, 1920, false],
      [800, 600, false],
    ]);
  });
});

describe("drawSnapshot: objetos só de edição", () => {
  it("esconde o que tem HIDDEN_IN_SNAPSHOT (e o que está dentro) no quadro capturado e mostra de novo", () => {
    const visibleAtRender: boolean[][] = [];
    const scene = new Scene();
    const markers = new Group();
    markers.userData = { ...HIDDEN_IN_SNAPSHOT };
    const disc = new Mesh();
    markers.add(disc);
    const item = new Mesh();
    scene.add(markers, item);
    const { gl } = fakeRenderer(() => visibleAtRender.push([markers.visible, item.visible]));

    drawSnapshot({ gl, scene, camera: cameraOnScreen() }, CAMERA_VIEWS.frontal, 400, 300, (canvas) => canvas);

    // Primeiro o quadro do card (sem os discos), depois o redesenho da tela (com eles).
    expect(visibleAtRender).toEqual([
      [false, true],
      [true, true],
    ]);
    expect(markers.visible).toBe(true);
    expect(disc.visible).toBe(true);
  });

  it("o que já estava escondido continua escondido depois", () => {
    const scene = new Scene();
    const markers = new Group();
    markers.userData = { ...HIDDEN_IN_SNAPSHOT };
    markers.visible = false;
    scene.add(markers);
    const { gl } = fakeRenderer();
    drawSnapshot({ gl, scene, camera: cameraOnScreen() }, CAMERA_VIEWS.frontal, 400, 300, (canvas) => canvas);
    expect(markers.visible).toBe(false);
  });

  it("se o desenho lança, os objetos voltam a aparecer", () => {
    const scene = new Scene();
    const markers = new Group();
    markers.userData = { ...HIDDEN_IN_SNAPSHOT };
    scene.add(markers);
    const { gl } = fakeRenderer((call) => {
      if (call === 1) throw new Error("contexto perdido");
    });
    expect(() =>
      drawSnapshot({ gl, scene, camera: cameraOnScreen() }, CAMERA_VIEWS.frontal, 400, 300, (canvas) => canvas),
    ).toThrow("contexto perdido");
    expect(markers.visible).toBe(true);
  });
});

describe("drawSnapshot: enquadramento das peças", () => {
  /** Uma mesa de 1,2 m com um monitor em cima, em cantos de caixa. */
  const SUBJECT = [
    [-0.6, 0, -0.3],
    [0.6, 0, -0.3],
    [-0.6, 0.75, 0.3],
    [0.6, 0.75, 0.3],
    [-0.3, 1.25, -0.2],
    [0.3, 1.25, -0.1],
  ] as const;
  const FADE = { top: 96, right: 0, bottom: 96, left: 0 };

  it("captura na pose de framedPose, com o deslocamento dela, e a tela volta sem deslocamento", () => {
    const camera = cameraOnScreen();
    const before = cameraState(camera);
    const { gl } = fakeRenderer();
    const expected = framedPose(CAMERA_VIEWS.tres_quartos, SUBJECT, 1080, 1000, FADE);
    const reference = new PerspectiveCamera(40, 1080 / 1000, 0.1, 30);
    applyPose(reference, expected);
    let atRead: { position: number[]; projection: number[]; offset: boolean | undefined } | null = null;
    drawSnapshot(
      { gl, scene: new Scene(), camera },
      CAMERA_VIEWS.tres_quartos,
      1080,
      1000,
      () => {
        atRead = {
          position: camera.position.toArray(),
          projection: camera.projectionMatrix.toArray(),
          offset: camera.view?.enabled,
        };
      },
      { subject: SUBJECT, insets: FADE },
    );

    expect(expected.shift).toBeDefined();
    expect(atRead).toEqual({
      position: [...expected.position],
      projection: reference.projectionMatrix.toArray(),
      offset: true,
    });
    expect(camera.view?.enabled ?? false).toBe(false);
    expect(cameraState(camera)).toEqual(before);
  });

  it.each(OPEN_STAGES)("$name: o deslocamento da tela volta depois da captura enquadrada", ({ size, insets }) => {
    const camera = cameraOnScreen(size);
    applyPose(camera, poseInStage(CAMERA_VIEWS.frontal, size, insets));
    const before = cameraState(camera);
    const viewBefore = { ...camera.view! };
    drawSnapshot({ gl: fakeRenderer(undefined, size).gl, scene: new Scene(), camera }, CAMERA_VIEWS.frontal, 720, 630, () => null, {
      subject: SUBJECT,
      insets: { top: 0, right: 120, bottom: 0, left: 0 },
    });
    expect({ ...camera.view }).toEqual(viewBefore);
    expect(cameraState(camera)).toEqual(before);
  });

  it("faixas sem área para a cena: lança antes de mexer no renderer e na câmera", () => {
    const { gl, state, renders } = fakeRenderer();
    const camera = cameraOnScreen();
    const before = cameraState(camera);
    expect(() =>
      drawSnapshot({ gl, scene: new Scene(), camera }, CAMERA_VIEWS.frontal, 100, 100, () => null, {
        subject: SUBJECT,
        insets: { top: 50, right: 0, bottom: 50, left: 0 },
      }),
    ).toThrow("área");
    expect(state).toEqual({ width: 800, height: 600, pixelRatio: 2 });
    expect(renders).toHaveLength(0);
    expect(cameraState(camera)).toEqual(before);
  });
});

describe("drawSnapshot: \"Ver por dentro\"", () => {
  it("a lateral tirada da tela volta no quadro capturado e sai de novo depois", () => {
    const visibleAtRender: boolean[][] = [];
    const scene = new Scene();
    const glass = new Mesh();
    glass.visible = false;
    glass.userData = { snapshotVisible: true };
    const side = new Mesh();
    side.visible = false;
    side.userData = { snapshotVisible: false };
    scene.add(glass, side);
    const { gl } = fakeRenderer(() => visibleAtRender.push([glass.visible, side.visible]));

    drawSnapshot({ gl, scene, camera: cameraOnScreen() }, CAMERA_VIEWS.frontal, 400, 300, (canvas) => canvas);

    expect(visibleAtRender).toEqual([
      [true, false],
      [false, false],
    ]);
    expect(glass.visible).toBe(false);
  });

  it("o plano de corte da frente do interior volta depois da captura, que usa o padrão", () => {
    const camera = cameraOnScreen();
    camera.near = 0.85;
    camera.updateProjectionMatrix();
    const nearAtRender: number[] = [];
    const { gl } = fakeRenderer(() => nearAtRender.push(camera.near));

    drawSnapshot({ gl, scene: new Scene(), camera }, CAMERA_VIEWS.frontal, 400, 300, (canvas) => canvas);

    expect(nearAtRender).toEqual([0.1, 0.85]);
    expect(camera.near).toBe(0.85);
  });
});
