import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SCENE_LOADING_TEXT, SceneReveal } from "./SceneReveal";
import styles from "./SceneReveal.module.css";

/** O HTML do servidor: a primeira pintura, antes de a interface ser medida. */
function render(framed: boolean): string {
  return renderToStaticMarkup(
    <SceneReveal framed={framed}>{() => <canvas data-cena="" />}</SceneReveal>,
  );
}

describe("SceneReveal", () => {
  it("na primeira pintura, o carregamento: o wordmark e um status, sem a cena", () => {
    const html = render(false);
    expect(html).toContain(`<p role="status" class="${styles.visuallyHidden}">${SCENE_LOADING_TEXT}</p>`);
    expect(html).toContain("setupscape");
    expect(html).toContain("data-carregando");
    expect(html).not.toContain("data-cena");
  });

  it("o wordmark do carregamento fica escondido do leitor de tela, que ouve só o status", () => {
    const html = render(false);
    expect(html).toMatch(/<span aria-hidden="true"><span [^>]*data-carregando="true"[^>]*>setupscape/);
  });

  it("com a interface medida, a cena monta escondida até o primeiro quadro completo", () => {
    const html = render(true);
    expect(html).toContain(`<div class="${styles.scene}" data-pronta="false"><canvas data-cena=""></canvas></div>`);
    expect(html).toContain(SCENE_LOADING_TEXT);
  });
});
