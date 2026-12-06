"""poster_frame: pôster emoldurado paramétrico do Setupscape.

Padrão: A3 em retrato, 0,30 m de largura (x do site), 0,42 m de altura (y) e 0,02 m de
profundidade (z). Moldura em paint_main, que o site recolore (o catálogo usa #1e1f24 e
#f1f1f1), com o miolo rebaixado em papel (<id>_paper): fundo e bordas internas, como um
passe-partout. A arte é abstrata, cinco formas planas em cores sólidas da paleta
(<id>_art_<cor>), cada uma 1 mm à frente da anterior, levemente à frente do fundo: nada
de texto, logo ou referência a obra existente.

Origem no centro da base (borda de baixo), no meio da profundidade; frente para +Z do
site (-Y no Blender). O site põe a origem no encaixe da parede (-0,50, 1,30, -0,32) e a
afasta metade da profundidade, para o fundo encostar na parede.

Executar: veja tools/blender/README.md. Exemplo de variante:
    blender --background --factory-startup --python tools/blender/poster_frame.py -- --id poster_a2 --width 0.42 --height 0.59
"""

from __future__ import annotations

import importlib
import math
import os
import sys
from collections.abc import Sequence

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

MODEL_ID = "poster_frame"
# Prévia quase de frente, um pouco de cima e da direita, para a arte aparecer inteira.
MODEL = sk.ModelSpec(MODEL_ID, "poster", scale_axes=("x", "y"), preview_view=(0.45, -1.5, 0.35))

DEFAULT_WIDTH = 0.30
DEFAULT_HEIGHT = 0.42
DEFAULT_DEPTH = 0.02
DEFAULT_COLOR = "body_dark"
DEFAULT_PAPER_COLOR = "paper"

FRAME_RIM = 0.02  # largura da moldura vista de frente
FRAME_BEVEL = 0.003
BACK_WALL = 0.006  # espessura do fundo: o papel fica a esta distância das costas
MARGIN = 0.022  # papel em volta da arte (embaixo, 1,4 vez)
LAYER = 0.001  # distância entre as camadas da arte, à frente do papel

# Arte em coordenadas (u, v) de 0 a 1 na área da arte (u para a direita, v para cima),
# do fundo para a frente: (cor da paleta, forma, dados). Raios em fração da largura.
ART = (
    ("accent", "rect", (0.0, 0.0, 1.0, 0.34)),
    ("coral", "circle", (0.36, 0.62, 0.30)),
    ("leaf_green", "polygon", ((0.52, 0.34), (1.0, 0.34), (1.0, 0.94))),
    ("wood", "half_disc", (0.24, 0.34, 0.2)),
    ("body_dark", "rect", (0.08, 0.86, 0.46, 0.885)),
)
CIRCLE_SEGMENTS = 24
HALF_DISC_SEGMENTS = 10


def check(width: float, height: float, depth: float) -> None:
    """Recusa medidas fora da faixa (roda antes de limpar a cena de trabalho)."""
    sk.finite_positive(width=width, height=height, depth=depth)
    if width < 0.15 or height < 0.2 or depth < 0.012:
        raise ValueError("pôster pequeno demais: mínimo 0,15 x 0,20 m com 0,012 m de profundidade")
    if width > 1.0 or height > 1.2 or depth > 0.05:
        raise ValueError("pôster grande demais: máximo 1,0 x 1,2 m com 0,05 m de profundidade")


def flat_polygon(builder: sk.MeshBuilder, outline: Sequence[tuple[float, float]], y: float, mat) -> None:
    """Polígono convexo plano no plano y, visível pela frente (-Y): leque a partir do centro.

    outline: pontos (x, z) em sentido anti-horário vistos de frente.
    """
    cx = sum(x for x, _z in outline) / len(outline)
    cz = sum(z for _x, z in outline) / len(outline)
    rim = [(x, y, z) for x, z in outline]
    builder.grid([rim, [(cx, y, cz)] * len(rim)], mat, wrap_points=True)


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    width: float = DEFAULT_WIDTH,
    height: float = DEFAULT_HEIGHT,
    depth: float = DEFAULT_DEPTH,
    color: str = DEFAULT_COLOR,
    paper_color: str = DEFAULT_PAPER_COLOR,
) -> list[bpy.types.Object]:
    """Cria moldura, papel e arte na cena de trabalho e devolve os objetos do modelo."""
    check(width, height, depth)

    paint = sk.paint_main(color, roughness=0.6, metallic=0.1)
    paper = sk.material(f"{model_id}_paper", paper_color, roughness=0.9, metallic=0.0)

    poster = sk.MeshBuilder()
    # Moldura oca com a frente (-Y) aberta: o fundo e as bordas internas da cavidade são o papel.
    poster.open_box(
        (width, depth, height),
        (0.0, 0.0, height / 2.0),
        paint,
        paper,
        side="-y",
        rim=FRAME_RIM,
        wall=BACK_WALL,
        bevel=FRAME_BEVEL,
    )
    paper_y = depth / 2.0 - BACK_WALL  # fundo da cavidade

    left = -width / 2.0 + FRAME_RIM + MARGIN
    right = width / 2.0 - FRAME_RIM - MARGIN
    bottom = FRAME_RIM + MARGIN * 1.4
    top = height - FRAME_RIM - MARGIN
    art_w = right - left

    def at(u: float, v: float) -> tuple[float, float]:
        return (left + u * art_w, bottom + v * (top - bottom))

    for layer, (color_name, shape, data) in enumerate(ART, start=1):
        mat = sk.material(f"{model_id}_art_{color_name}", color_name, roughness=0.85, metallic=0.0)
        y = paper_y - layer * LAYER
        if shape == "rect":
            u0, v0, u1, v1 = data
            outline = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]
            flat_polygon(poster, outline, y, mat)
        elif shape == "polygon":
            flat_polygon(poster, [at(u, v) for u, v in data], y, mat)
        elif shape == "circle":
            u, v, r = data
            cx, cz = at(u, v)
            poster.disc(r * art_w, (cx, y, cz), mat, segments=CIRCLE_SEGMENTS, facing="-y")
        elif shape == "half_disc":
            u, v, r = data
            cx, cz = at(u, v)
            radius = r * art_w
            outline = [
                (cx + radius * math.cos(angle), cz + radius * math.sin(angle))
                for angle in (math.pi * k / HALF_DISC_SEGMENTS for k in range(HALF_DISC_SEGMENTS + 1))
            ]
            flat_polygon(poster, outline, y, mat)
        else:
            raise ValueError(f"forma desconhecida na arte: {shape!r}")
    return [poster.to_object(f"{model_id}_body", scene)]


def make_parser() -> sk.ArgumentParser:
    """Parâmetros do pôster (os nomes são os argumentos de build)."""
    parser = sk.base_parser(MODEL, "Pôster emoldurado paramétrico do Setupscape", color=DEFAULT_COLOR)
    parser.add_argument("--width", type=float, default=DEFAULT_WIDTH, help="largura em metros (x do site)")
    parser.add_argument("--height", type=float, default=DEFAULT_HEIGHT, help="altura em metros (y do site)")
    parser.add_argument("--depth", type=float, default=DEFAULT_DEPTH, help="profundidade da moldura em metros")
    parser.add_argument(
        "--paper-color", default=DEFAULT_PAPER_COLOR, type=sk.color_arg, help="nome da paleta ou hex do papel"
    )
    return parser


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica o pôster. Devolve None quando só a ajuda (--help) foi pedida."""
    return sk.run(MODEL, make_parser(), check, build, argv)


if __name__ == "__main__":
    main()
