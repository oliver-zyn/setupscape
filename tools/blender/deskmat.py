"""deskmat: tapete de mesa (desk mat) e mousepad paramétrico do Setupscape.

Padrão: 0,90 m de largura (x do site), 0,40 m de profundidade (z) e 3 mm de espessura
(y), com os cantos arredondados vistos de cima (raio de 1,5 cm). Uma placa só, em
paint_main fosco (o site recolore); padrão body_dark, para o teclado e o mouse claros
se destacarem sobre ele e ele sobre a madeira do tampo.

Um GLB serve todos os tamanhos: o site estica em x e z (scale_axes ["x", "z"]) pela
escala de cada tamanho, de 0,278 x 0,525 (mousepad de 0,25 x 0,21 m) a 1,333 x 1,5 (tapete
de 1,20 x 0,60 m); a espessura não muda. Os cantos esticam junto e viram quartos de
elipse; com 1,5 cm de raio eles ficam entre 4 x 8 mm (mousepad) e 20 x 22 mm
(120 x 60), sem parecer tortos (conferido em tools/blender/previews/deskmat_set.png).

Origem no centro da face de baixo (y = 0, apoiada no tampo). A face de baixo não
existe: o tapete fica sempre sobre a mesa. Sem encaixes. No site, o mousepad vai no
socket_mouse e os tapetes no socket_deskmat da mesa, com o centro puxado para dentro
do tampo o bastante para não passar da borda; todo item que encosta no tapete sobe a
espessura dele (3 mm).

Executar: veja tools/blender/README.md. Exemplo de variante:
    blender --background --factory-startup --python tools/blender/deskmat.py -- \
        --id deskmat_light --color body_light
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

MODEL_ID = "deskmat"
# Prévia de cima, pela frente-direita, para os cantos e a borda aparecerem.
MODEL = sk.ModelSpec(MODEL_ID, "deskmat", scale_axes=("x", "z"), preview_view=(0.5, -0.9, 1.3))

DEFAULT_WIDTH = 0.90
DEFAULT_DEPTH = 0.40
DEFAULT_THICKNESS = 0.003
DEFAULT_RADIUS = 0.015
DEFAULT_COLOR = "body_dark"

CORNER_SEGMENTS = 8  # por canto (quarto de círculo)
ROUGHNESS = 0.9  # tecido: o mais fosco que o kit aceita
METALLIC = 0.0


def check(width: float, depth: float, thickness: float, radius: float) -> None:
    """Recusa medidas fora da faixa (roda antes de limpar a cena de trabalho)."""
    sk.finite_positive(width=width, depth=depth, thickness=thickness, radius=radius)
    if not (0.15 <= width <= 1.6 and 0.15 <= depth <= 0.9):
        raise ValueError("tapete: largura de 0,15 a 1,6 m e profundidade de 0,15 a 0,9 m")
    if not 0.001 <= thickness <= 0.006:
        raise ValueError("tapete: espessura de 1 a 6 mm")
    if not 0.002 <= radius <= min(width, depth) / 4.0:
        raise ValueError("tapete: raio dos cantos de 2 mm a um quarto do menor lado")


def outline(width: float, depth: float, radius: float) -> list[tuple[float, float]]:
    """Contorno de cima (x, y do Blender) em sentido anti-horário, com os cantos em arco."""
    points = []
    half_w, half_d = width / 2.0 - radius, depth / 2.0 - radius
    corners = ((half_w, half_d), (-half_w, half_d), (-half_w, -half_d), (half_w, -half_d))
    for index, (cx, cy) in enumerate(corners):
        for step in range(CORNER_SEGMENTS + 1):
            angle = math.pi / 2.0 * (index + step / CORNER_SEGMENTS)
            points.append((cx + radius * math.cos(angle), cy + radius * math.sin(angle)))
    return points


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    width: float = DEFAULT_WIDTH,
    depth: float = DEFAULT_DEPTH,
    thickness: float = DEFAULT_THICKNESS,
    radius: float = DEFAULT_RADIUS,
    color: str = DEFAULT_COLOR,
) -> list[bpy.types.Object]:
    """Cria a placa na cena de trabalho e devolve os objetos do modelo."""
    check(width, depth, thickness, radius)
    paint = sk.paint_main(color, roughness=ROUGHNESS, metallic=METALLIC)
    mat = sk.MeshBuilder()
    mat.prism(outline(width, depth, radius), thickness, (0.0, 0.0, thickness / 2.0), paint, axis="z", drop=("-z",))
    return [mat.to_object(f"{model_id}_body", scene)]


def make_parser() -> sk.ArgumentParser:
    """Parâmetros do tapete (os nomes são os argumentos de build)."""
    parser = sk.base_parser(MODEL, "Tapete de mesa paramétrico do Setupscape", color=DEFAULT_COLOR)
    parser.add_argument("--width", type=float, default=DEFAULT_WIDTH, help="largura em metros (x do site)")
    parser.add_argument("--depth", type=float, default=DEFAULT_DEPTH, help="profundidade em metros (z do site)")
    parser.add_argument("--thickness", type=float, default=DEFAULT_THICKNESS, help="espessura em metros (y do site)")
    parser.add_argument("--radius", type=float, default=DEFAULT_RADIUS, help="raio dos cantos em metros")
    return parser


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica o tapete. Devolve None quando só a ajuda (--help) foi pedida."""
    return sk.run(MODEL, make_parser(), check, build, argv)


if __name__ == "__main__":
    main()
