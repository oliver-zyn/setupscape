import type { Locator, Page } from "@playwright/test";
import { CAMERA_HINT_KEY, expect, test } from "./fixtures";
import {
  addPiece,
  cameraBar,
  cameraViewButton,
  chooseCameraView,
  closeGroup,
  dockButton,
  gotoEditor,
  groupCard,
  openGroup,
  openMoreOptions,
  piece,
  sceneCanvas,
  waitForSceneDrawn,
} from "./helpers";

type Vec3 = [number, number, number];

/** A pose da câmera que o canvas publica em `data-camera` a cada quadro. */
interface CameraPose {
  position: Vec3;
  target: Vec3;
}

/** O quarto (src/lib/scene/anchors.ts): parede da esquerda em x = -1,2, a de fundo em z = -0,32, 4 m × 4 m e 2,8 m de altura. */
const ROOM = { left: -1.2, back: -0.32, right: 2.8, front: 3.68, height: 2.8 };

async function readPose(page: Page): Promise<CameraPose> {
  const raw = await sceneCanvas(page).getAttribute("data-camera");
  expect(raw, "o canvas publica a pose da câmera").not.toBeNull();
  return JSON.parse(raw!) as CameraPose;
}

/** A pose depois que a câmera para: duas leituras iguais seguidas. */
async function settledPose(page: Page): Promise<CameraPose> {
  let last = "";
  await expect
    .poll(
      async () => {
        const now = JSON.stringify(await readPose(page));
        const same = now === last;
        last = now;
        return same;
      },
      { message: "a câmera não parou", intervals: [200] },
    )
    .toBe(true);
  return JSON.parse(last) as CameraPose;
}

/** A pose em volta do alvo: distância, azimute (de +Z para +X) e elevação. */
function orbitOf({ position, target }: CameraPose) {
  const [dx, dy, dz] = position.map((value, axis) => value - target[axis]!) as Vec3;
  const distance = Math.hypot(dx, dy, dz);
  return { distance, yaw: Math.atan2(dx, dz), pitch: Math.asin(dy / distance) };
}

function gap(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function poseGap(a: CameraPose, b: CameraPose): number {
  return Math.max(gap(a.position, b.position), gap(a.target, b.target));
}

/** Entre as paredes, o chão e a altura delas; nos lados abertos (frente e direita), até a borda do chão. */
function insideRoom([x, y, z]: Vec3): boolean {
  const edge = 0.001;
  return x > ROOM.left && x <= ROOM.right + edge && z > ROOM.back && z <= ROOM.front + edge && y > 0 && y < ROOM.height;
}

/** Espera a câmera chegar à pose dada (a troca de vista desliza até ela). */
async function expectPose(page: Page, pose: CameraPose): Promise<void> {
  await expect.poll(async () => poseGap(await readPose(page), pose), { message: "a câmera volta à vista" }).toBeLessThan(0.002);
}

/**
 * Um ponto do canvas sem nada por cima (marcador, cartão, doca, barra), em
 * px da janela, o mais perto possível dos pontos preferidos (frações do canvas).
 */
async function freeCanvasPoint(page: Page, preferred: [number, number][] = [[0.5, 0.3]]): Promise<{ x: number; y: number }> {
  const box = await sceneCanvas(page).boundingBox();
  expect(box).not.toBeNull();
  const candidates = [
    ...preferred,
    ...Array.from({ length: 9 * 9 }, (_, index): [number, number] => [0.1 + (index % 9) * 0.1, 0.1 + Math.floor(index / 9) * 0.1]),
  ].map(([fx, fy]) => ({ x: Math.round(box!.x + box!.width * fx), y: Math.round(box!.y + box!.height * fy) }));
  const found = await page.evaluate(
    (points) => points.find(({ x, y }) => document.elementFromPoint(x, y)?.tagName === "CANVAS") ?? null,
    candidates,
  );
  expect(found, "um ponto livre no canvas").not.toBeNull();
  return found!;
}

/** Arrasta o mouse com o botão esquerdo, em passos. */
async function mouseDrag(page: Page, from: { x: number; y: number }, dx: number, dy: number): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 10 });
  await page.mouse.up();
}

/** Arrasta dedos na tela pelo protocolo do Chromium (o Playwright só toca). */
async function touchGesture(page: Page, paths: { from: { x: number; y: number }; dx: number; dy: number }[]): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const at = (step: number, steps: number) =>
    paths.map(({ from, dx, dy }, id) => ({ x: from.x + (dx * step) / steps, y: from.y + (dy * step) / steps, id }));
  const steps = 10;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(0, steps) });
  for (let step = 1; step <= steps; step += 1) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(step, steps) });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

function stage(page: Page): Locator {
  return page.getByRole("img", { name: /^Cena 3D/ });
}

function viewButtonsPressed(page: Page): Locator {
  return cameraBar(page).getByRole("group", { name: "Vista", exact: true }).locator('[aria-pressed="true"]');
}

/** Onde a câmera projeta o encaixe vazio do grupo (o começo da haste do marcador), em px da janela. */
function anchorOnScreen(page: Page, group: string): Promise<{ x: number; y: number }> {
  return page.getByTestId(`haste-${group}`).evaluate((element) => {
    const line = element.querySelector("line");
    return { x: Number(line?.getAttribute("x1")), y: Number(line?.getAttribute("y1")) };
  });
}

test.describe("a câmera livre no editor", () => {
  // A câmera vai direto, sem amortecimento nem animação: cada pose lida é a final.
  test.use({ reducedMotion: "reduce" });

  test("arrastar gira em volta do pivô, a roda aproxima para o ponto do cursor, e Frente, 3/4 e V voltam", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "no celular, o dedo tem o caso próprio");
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    const start = await settledPose(page);
    await expect(cameraViewButton(page, "3/4 (três quartos)")).toHaveAttribute("aria-pressed", "true");

    // Arrastar para a direita gira (como pegar a cena e puxar): o alvo e a distância ficam.
    const point = await freeCanvasPoint(page);
    await mouseDrag(page, point, 160, 0);
    const turned = await settledPose(page);
    expect(gap(turned.target, start.target)).toBeLessThan(0.002);
    expect(Math.abs(orbitOf(turned).distance - orbitOf(start).distance)).toBeLessThan(0.002);
    expect(orbitOf(turned).yaw).toBeLessThan(orbitOf(start).yaw - 0.3);
    expect(insideRoom(turned.position)).toBe(true);
    // Fora das vistas fixas, nenhum botão fica marcado.
    await expect(viewButtonsPressed(page)).toHaveCount(0);

    // A roda aproxima para o ponto sob o cursor (perto do meio, longe das paredes): o pivô anda junto, como num mapa.
    const zoomAt = await freeCanvasPoint(page, [
      [0.5, 0.55],
      [0.45, 0.6],
      [0.55, 0.5],
      [0.4, 0.5],
    ]);
    await page.mouse.move(zoomAt.x, zoomAt.y);
    await page.mouse.wheel(0, -400);
    const zoomed = await settledPose(page);
    expect(orbitOf(zoomed).distance).toBeLessThan(orbitOf(turned).distance * 0.9);
    expect(gap(zoomed.target, turned.target)).toBeGreaterThan(0.02);
    // E para longe, de volta pelo mesmo caminho.
    await page.mouse.wheel(0, 400);
    expect(poseGap(await settledPose(page), turned)).toBeLessThan(0.01);

    // O 3/4 volta à vista de partida.
    await chooseCameraView(page, "3/4 (três quartos)");
    await expectPose(page, start);

    // O V, com a câmera mexida, volta à vista dela; parada, troca de vista.
    await mouseDrag(page, point, -120, 40);
    await expect(viewButtonsPressed(page)).toHaveCount(0);
    await stage(page).focus();
    await page.keyboard.press("v");
    await expect(cameraViewButton(page, "3/4 (três quartos)")).toHaveAttribute("aria-pressed", "true");
    await expectPose(page, start);
    await page.keyboard.press("v");
    await expect(cameraViewButton(page, "Frente")).toHaveAttribute("aria-pressed", "true");
    const front = await settledPose(page);
    expect(poseGap(front, start)).toBeGreaterThan(0.1);

    // A Frente também é só um ponto de partida: girar a tira, e clicar nela volta.
    await mouseDrag(page, point, 100, 0);
    await expect(viewButtonsPressed(page)).toHaveCount(0);
    await chooseCameraView(page, "Frente");
    await expectPose(page, front);

    // Nada é guardado: a página abre na 3/4.
    await mouseDrag(page, point, 100, 0);
    // Sem nada montado, a galeria abre de novo: `gotoEditor` a fecha.
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    await expect(cameraViewButton(page, "3/4 (três quartos)")).toHaveAttribute("aria-pressed", "true");
    expect(poseGap(await settledPose(page), start)).toBeLessThan(0.002);
  });

  test("com o palco em foco, as setas giram e + e - aproximam do centro da imagem", async ({ page, isMobile }) => {
    test.skip(isMobile, "teclado só no computador");
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    const start = await settledPose(page);
    const scene = stage(page);
    await expect(scene).toHaveAttribute("aria-keyshortcuts", "ArrowLeft ArrowRight ArrowUp ArrowDown + - V L");
    await expect(scene).toHaveAccessibleName(/as setas giram a câmera, \+ e - aproximam/);
    await scene.focus();

    await page.keyboard.press("ArrowLeft");
    const left = await settledPose(page);
    expect(orbitOf(left).yaw - orbitOf(start).yaw).toBeCloseTo(0.12, 2);
    expect(gap(left.target, start.target)).toBeLessThan(0.002);
    await expect(viewButtonsPressed(page)).toHaveCount(0);
    await page.keyboard.press("ArrowRight");
    expect(poseGap(await settledPose(page), start)).toBeLessThan(0.002);

    await page.keyboard.press("ArrowUp");
    const up = await settledPose(page);
    expect(orbitOf(up).pitch - orbitOf(start).pitch).toBeCloseTo(0.1, 2);
    await page.keyboard.press("ArrowDown");
    expect(poseGap(await settledPose(page), start)).toBeLessThan(0.002);

    // O pivô fica no centro da imagem: + e - aproximam e afastam dele.
    await page.keyboard.press("+");
    const closer = await settledPose(page);
    expect(orbitOf(closer).distance / orbitOf(start).distance).toBeCloseTo(0.9, 2);
    // O ponto da cena no centro da imagem (atrás do pivô) puxa o pivô só um pouco.
    expect(gap(closer.target, start.target)).toBeLessThan(0.02);
    await page.keyboard.press("-");
    expect(poseGap(await settledPose(page), start)).toBeLessThan(0.002);

    // As teclas seguidas param no limite, sem sair do quarto.
    for (let press = 0; press < 30; press += 1) await page.keyboard.press("ArrowLeft");
    for (let press = 0; press < 20; press += 1) await page.keyboard.press("-");
    const limit = await settledPose(page);
    expect(insideRoom(limit.position)).toBe(true);
    await expect(scene).toBeFocused();
  });

  test("clicar numa peça sem arrastar abre o grupo dela; arrastar a partir dela gira e não abre", async ({ page, isMobile }) => {
    test.skip(isMobile, "no celular, o dedo tem o caso próprio");
    test.setTimeout(120_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    const monitorAt = await anchorOnScreen(page, "monitor");
    await addPiece(page, { group: "Monitor", add: "Adicionar monitor", piece: "Monitor" });
    await closeGroup(page);
    await waitForSceneDrawn(page);
    const start = await settledPose(page);

    // A tela do monitor, acima do pé: arrastar a partir dela só gira.
    const screen = { x: monitorAt.x, y: monitorAt.y - 100 };
    // Mesmo indo e voltando para perto de onde desceu: a câmera girou, não é clique.
    await page.mouse.move(screen.x, screen.y);
    await page.mouse.down();
    await page.mouse.move(screen.x + 120, screen.y, { steps: 10 });
    await page.mouse.move(screen.x + 1, screen.y, { steps: 10 });
    await page.mouse.up();
    await settledPose(page);
    await expect(dockButton(page, "Monitor")).toHaveAttribute("aria-expanded", "false");
    await mouseDrag(page, screen, 120, 0);
    await expect(dockButton(page, "Monitor")).toHaveAttribute("aria-expanded", "false");
    expect(poseGap(await settledPose(page), start)).toBeGreaterThan(0.05);

    // Um tremor menor que o limite ainda é clique.
    await chooseCameraView(page, "3/4 (três quartos)");
    await expectPose(page, start);
    await mouseDrag(page, screen, 3, 2);
    await expect(dockButton(page, "Monitor")).toHaveAttribute("aria-expanded", "true");
    await expect(groupCard(page).getByRole("heading", { level: 2, name: "Monitor", exact: true })).toBeVisible();
    expect(poseGap(await settledPose(page), start)).toBeLessThan(0.002);
  });

  test("a roda e o arrasto sobre o cartão não mexem a câmera, e a roda fica com o cartão", async ({ page, isMobile }) => {
    test.skip(isMobile, "no celular, a folha tem a própria rolagem");
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    const card = await openGroup(page, "Quarto");
    const start = await settledPose(page);
    const box = await card.boundingBox();
    expect(box).not.toBeNull();
    // A roda sobre o cartão chega ao fim sem ser cancelada: a página rola o cartão, se ele tiver o que rolar.
    await page.evaluate(() => {
      const record = window as unknown as { wheelBlocked?: boolean };
      window.addEventListener("wheel", (event) => {
        record.wheelBlocked = event.defaultPrevented;
      });
    });
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height * 0.6);
    await page.mouse.wheel(0, 300);
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { wheelBlocked?: boolean }).wheelBlocked))
      .toBe(false);
    await mouseDrag(page, { x: box!.x + box!.width / 2, y: box!.y + box!.height * 0.3 }, 100, 0);
    expect(poseGap(await settledPose(page), start)).toBeLessThan(0.002);
    await expect(cameraViewButton(page, "3/4 (três quartos)")).toHaveAttribute("aria-pressed", "true");
  });

  test("no celular, um dedo gira e a pinça aproxima", async ({ page, isMobile }) => {
    test.skip(!isMobile, "caso do celular");
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    const start = await settledPose(page);
    const point = await freeCanvasPoint(page, [[0.5, 0.35]]);
    await touchGesture(page, [{ from: point, dx: 120, dy: 0 }]);
    const turned = await settledPose(page);
    expect(orbitOf(turned).yaw).toBeLessThan(orbitOf(start).yaw - 0.3);
    expect(gap(turned.target, start.target)).toBeLessThan(0.002);
    await expect(viewButtonsPressed(page)).toHaveCount(0);

    await touchGesture(page, [
      { from: { x: point.x - 30, y: point.y }, dx: -50, dy: 0 },
      { from: { x: point.x + 30, y: point.y }, dx: 50, dy: 0 },
    ]);
    const pinched = await settledPose(page);
    expect(orbitOf(pinched).distance).toBeLessThan(orbitOf(turned).distance * 0.8);
    expect(insideRoom(pinched.position)).toBe(true);

    await chooseCameraView(page, "3/4 (três quartos)");
    await expectPose(page, start);
  });
});

test.describe("a câmera livre no /s", () => {
  test.use({ reducedMotion: "reduce" });

  test("gira com o mouse ou com o dedo, e a vista do cabeçalho volta", async ({ page, isMobile }) => {
    await page.goto("/s/Vitrine002");
    await waitForSceneDrawn(page);
    const start = await settledPose(page);
    const point = await freeCanvasPoint(page, [[0.5, 0.3]]);
    if (isMobile) await touchGesture(page, [{ from: point, dx: 120, dy: 0 }]);
    else await mouseDrag(page, point, 160, 0);
    const turned = await settledPose(page);
    expect(orbitOf(turned).yaw).toBeLessThan(orbitOf(start).yaw - 0.3);
    expect(gap(turned.target, start.target)).toBeLessThan(0.002);
    if (isMobile) return;

    const views = page.getByRole("banner").getByRole("group", { name: "Vista", exact: true });
    await expect(views.getByRole("radio", { checked: true })).toHaveCount(0);
    const threeQuarters = views.getByRole("radio", { name: "3/4 (três quartos)", exact: true });
    await threeQuarters.click();
    await expect(threeQuarters).toBeChecked();
    await expectPose(page, start);
  });
});

test.describe("a câmera livre por dentro do PC", () => {
  test.use({ reducedMotion: "reduce" });

  test("com o PC no chão, junto da parede, o zoom e o giro no limite não saem do quarto", async ({ page, isMobile }) => {
    test.skip(isMobile, "o teclado só no computador; a conta é a mesma");
    test.setTimeout(150_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    await addPiece(page, { group: "PC", add: "Adicionar PC", piece: "Gabinete" });
    const pcCase = piece(groupCard(page), "Gabinete");
    await openMoreOptions(pcCase);
    const floor = pcCase.getByRole("radiogroup", { name: "Posição do gabinete", exact: true }).getByRole("radio", { name: "No chão", exact: true });
    await floor.click();
    await expect(floor).toBeChecked();
    // A pessoa girou a câmera de fora (com o cartão aberto): sair do interior volta a essa pose.
    await stage(page).focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowUp");
    const outside = await settledPose(page);
    await expect(viewButtonsPressed(page)).toHaveCount(0);

    await chooseCameraView(page, "Por dentro do PC");
    await waitForSceneDrawn(page);
    const scene = page.getByRole("img", { name: /^Cena 3D, por dentro do PC/ });
    await scene.focus();
    const entry = await settledPose(page);
    expect(insideRoom(entry.position)).toBe(true);

    const poses: CameraPose[] = [];
    const presses = async (key: string, count: number) => {
      for (let press = 0; press < count; press += 1) await page.keyboard.press(key);
      poses.push(await settledPose(page));
    };
    // Para longe e para trás, para baixo (o print da 019), depois para perto e para o outro lado.
    await presses("-", 20);
    await presses("ArrowRight", 20);
    await presses("ArrowDown", 20);
    await presses("+", 30);
    await presses("ArrowLeft", 30);
    await presses("ArrowUp", 20);
    for (const pose of poses) {
      expect(insideRoom(pose.position), JSON.stringify(pose)).toBe(true);
      expect(pose.position[2]).toBeGreaterThan(ROOM.back + 0.15);
      expect(pose.position[1]).toBeGreaterThan(0.1);
    }
    // Perto: mais que a entrada, e nunca a menos de 35 cm do pivô.
    expect(orbitOf(poses[3]!).distance).toBeLessThan(orbitOf(entry).distance);
    expect(orbitOf(poses[3]!).distance).toBeGreaterThan(0.34);
    await expect(cameraViewButton(page, "Por dentro do PC")).toHaveAttribute("aria-pressed", "true");

    // Sair volta à pose de fora em que a pessoa estava, sem vista marcada.
    await page.keyboard.press("v");
    await expect(cameraViewButton(page, "Por dentro do PC")).toHaveAttribute("aria-pressed", "false");
    await expect(viewButtonsPressed(page)).toHaveCount(0);
    await expectPose(page, outside);
  });
});

test.describe("a dica da câmera", () => {
  test.use({ cameraHintSeen: false, reducedMotion: "reduce" });

  test("aparece uma vez, perto da barra, e some quando a pessoa mexe na câmera", async ({ page, isMobile }) => {
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    const hint = page.getByTestId("dica-da-camera");
    await expect(hint).toHaveText(isMobile ? "Arraste para girar · pince para aproximar" : "Arraste para girar · role para aproximar");
    // Escolher uma vista não é mexer na câmera.
    await chooseCameraView(page, "Frente");
    await expect(hint).toBeVisible();

    const point = await freeCanvasPoint(page, [[0.5, 0.35]]);
    if (isMobile) await touchGesture(page, [{ from: point, dx: 80, dy: 0 }]);
    else await mouseDrag(page, point, 80, 0);
    await expect(hint).toHaveCount(0);
    expect(await page.evaluate((key) => window.localStorage.getItem(key), CAMERA_HINT_KEY)).not.toBeNull();

    await gotoEditor(page);
    await waitForSceneDrawn(page);
    await expect(hint).toHaveCount(0);
  });
});
