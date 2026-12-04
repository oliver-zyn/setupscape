"""keyboard_full: teclado paramétrico do Setupscape.

Padrão: teclado completo ANSI de 104 teclas, 0,44 m de largura (eixo x do site),
perfil baixo (~2,5 cm), corpo em cunha com inclinação leve para trás. O corpo usa
paint_main, que o site recolore; as teclas usam <id>_keys (cinza neutro da paleta,
que contrasta tanto com corpo escuro quanto claro). Cada tecla é uma caixa simples
sem chanfro (10 triângulos), o que cabe com folga no orçamento de 1.500.

Layouts: full (104 teclas), tkl (sem teclado numérico) e 60 (só o bloco principal,
sem a fileira F). O catálogo pode também encolher o modelo completo em x para
TKL, 75% e 60% (scale_axes ["x"]).

Origem no centro da base, apoiada na mesa. Frente (barra de espaço) para -Y no Blender.

Executar: veja tools/blender/README.md. Exemplo de variante:
    blender --background --factory-startup --python tools/blender/keyboard_full.py -- --id keyboard_tkl --layout tkl
"""

from __future__ import annotations

import importlib
import math
import os
import sys
from collections.abc import Sequence

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

MODEL_ID = "keyboard_full"
MODEL = sk.ModelSpec(MODEL_ID, "keyboard", scale_axes=("x",))

DEFAULT_LAYOUT = "full"
DEFAULT_WIDTH = 0.44  # largura do teclado completo (STYLE_KIT)
DEFAULT_COLOR = "body_light"
DEFAULT_KEY_COLOR = "neutral_gray"

# Desenho, em metros (o tamanho da tecla, "u", sai da largura pedida).
MARGIN_X = 0.011  # da borda do corpo até a primeira coluna de teclas
MARGIN_Y = 0.006
CLUSTER_GAP = 0.5  # vão entre blocos, em u
FROW_GAP = 0.5  # vão entre a fileira F e a numérica, em u
KEY_GAP = 0.0035  # folga entre teclas vizinhas
KEY_HEIGHT = 0.008
FRONT_HEIGHT = 0.013  # altura do corpo na frente
BACK_HEIGHT = 0.019  # altura do corpo atrás (inclinação leve)
BODY_BEVEL = 0.003

# Fileiras em u, de trás (fileira F) para a frente (barra de espaço).
# Cada tecla: (x inicial, largura, altura). Fileira 0 é a F; as demais vêm
# depois do vão FROW_GAP.
MAIN_ROWS: list[list[tuple[float, float, float]]] = [
    [(0, 1, 1)] + [(x, 1, 1) for x in (2, 3, 4, 5, 6.5, 7.5, 8.5, 9.5, 11, 12, 13, 14)],
    [(x, 1, 1) for x in range(13)] + [(13, 2, 1)],
    [(0, 1.5, 1)] + [(1.5 + x, 1, 1) for x in range(12)] + [(13.5, 1.5, 1)],
    [(0, 1.75, 1)] + [(1.75 + x, 1, 1) for x in range(11)] + [(12.75, 2.25, 1)],
    [(0, 2.25, 1)] + [(2.25 + x, 1, 1) for x in range(10)] + [(12.25, 2.75, 1)],
    [(0, 1.25, 1), (1.25, 1.25, 1), (2.5, 1.25, 1), (3.75, 6.25, 1)]
    + [(10 + 1.25 * i, 1.25, 1) for i in range(4)],
]
NAV_ROWS: list[list[tuple[float, float, float]]] = [
    [(x, 1, 1) for x in range(3)],
    [(x, 1, 1) for x in range(3)],
    [(x, 1, 1) for x in range(3)],
    [],
    [(1, 1, 1)],
    [(x, 1, 1) for x in range(3)],
]
NUMPAD_ROWS: list[list[tuple[float, float, float]]] = [
    [],
    [(x, 1, 1) for x in range(4)],
    [(x, 1, 1) for x in range(3)] + [(3, 1, 2)],
    [(x, 1, 1) for x in range(3)],
    [(x, 1, 1) for x in range(3)] + [(3, 1, 2)],
    [(0, 2, 1), (2, 1, 1)],
]
CLUSTERS = {"main": (MAIN_ROWS, 15.0), "nav": (NAV_ROWS, 3.0), "numpad": (NUMPAD_ROWS, 4.0)}
LAYOUTS = {
    "full": ("main", "nav", "numpad"),
    "tkl": ("main", "nav"),
    "60": ("main",),
}


def row_offset(row: int, layout: str) -> float:
    """Distância em u da borda de trás do bloco de teclas até o topo da fileira."""
    if layout == "60":
        return float(row - 1)  # sem fileira F
    return float(row) + (FROW_GAP if row > 0 else 0.0)


def key_layout(layout: str) -> tuple[list[tuple[float, float, float, float]], float, float]:
    """Teclas (x, y, largura, altura) em u, com y crescendo para a frente, e o tamanho total."""
    if layout not in LAYOUTS:
        raise ValueError(f"layout inválido: {layout!r} (use {', '.join(LAYOUTS)})")
    keys = []
    cursor = 0.0
    for name in LAYOUTS[layout]:
        rows, width = CLUSTERS[name]
        for row, row_keys in enumerate(rows):
            if layout == "60" and row == 0:
                continue
            for x, w, h in row_keys:
                keys.append((cursor + x, row_offset(row, layout), w, h))
        cursor += width + CLUSTER_GAP
    total_w = cursor - CLUSTER_GAP
    total_d = row_offset(5, layout) + 1.0
    return keys, total_w, total_d


def default_width(layout: str) -> float:
    """Largura do layout com o mesmo tamanho de tecla do teclado completo de 0,44 m."""
    _keys, full_w, _full_d = key_layout("full")
    _keys, units_w, _units_d = key_layout(layout)
    unit = (DEFAULT_WIDTH - 2.0 * MARGIN_X) / full_w
    return units_w * unit + 2.0 * MARGIN_X


def key_unit(layout: str, width: float | None) -> tuple[float, float]:
    """Largura do teclado (None: a padrão do layout) e tamanho da tecla (u), em metros."""
    if width is None:
        width = default_width(layout)
    sk.finite_positive(width=width)
    _keys, units_w, _units_d = key_layout(layout)
    return width, (width - 2.0 * MARGIN_X) / units_w


def check(layout: str, width: float | None) -> None:
    """Recusa layout ou largura fora da faixa (roda antes de limpar a cena de trabalho)."""
    width, unit = key_unit(layout, width)
    if not 0.014 <= unit <= 0.024:
        raise ValueError(f"largura {width} m dá teclas de {unit * 1000:.1f} mm; use 14 a 24 mm")


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    layout: str = DEFAULT_LAYOUT,
    width: float | None = None,
    color: str = DEFAULT_COLOR,
    key_color: str = DEFAULT_KEY_COLOR,
) -> list[bpy.types.Object]:
    """Cria o corpo em cunha e as teclas e devolve os objetos do modelo.

    width None: 0,44 m no full; nos outros layouts, a largura que mantém a tecla do full.
    """
    check(layout, width)
    width, unit = key_unit(layout, width)
    keys, _units_w, units_d = key_layout(layout)
    depth = units_d * unit + 2.0 * MARGIN_Y

    paint = sk.paint_main(color, roughness=0.6, metallic=0.1)
    key_mat = sk.material(f"{model_id}_keys", key_color, roughness=0.75, metallic=0.0)

    # Corpo: cunha (mais alta atrás), chanfro leve, base fora (fica na mesa).
    body = sk.MeshBuilder()
    body.prism(
        [(-depth / 2.0, 0.0), (depth / 2.0, 0.0), (depth / 2.0, BACK_HEIGHT), (-depth / 2.0, FRONT_HEIGHT)],
        width,
        (0.0, 0.0, 0.0),
        paint,
        axis="x",
        bevel=BODY_BEVEL,
    )
    objects = [body.to_object(f"{model_id}_body", scene)]

    # Teclas: montadas no plano, a partir da borda da frente, e giradas para o tampo inclinado.
    tilt = math.atan2(BACK_HEIGHT - FRONT_HEIGHT, depth)
    pivot = Vector((0.0, -depth / 2.0, FRONT_HEIGHT))
    key_builder = sk.MeshBuilder()
    with key_builder.transformed(Matrix.Translation(pivot) @ Matrix.Rotation(tilt, 4, "X")):
        for x, y, w, h in keys:
            size_x = w * unit - KEY_GAP
            size_y = h * unit - KEY_GAP
            center_x = -width / 2.0 + MARGIN_X + (x + w / 2.0) * unit
            # y em u cresce para a frente; no Blender a frente é -Y, medida a partir da borda da frente.
            center_y = depth - MARGIN_Y - (y + h / 2.0) * unit
            key_builder.box(
                (size_x, size_y, KEY_HEIGHT),
                (center_x, center_y, KEY_HEIGHT / 2.0),
                key_mat,
                drop=("-z",),
            )
    objects.append(key_builder.to_object(f"{model_id}_keys", scene))
    return objects


def make_parser() -> sk.ArgumentParser:
    """Parâmetros do teclado (os nomes são os argumentos de build)."""
    parser = sk.base_parser(MODEL, "Teclado paramétrico do Setupscape", color=DEFAULT_COLOR)
    parser.add_argument("--layout", default=DEFAULT_LAYOUT, choices=sorted(LAYOUTS), help="blocos de teclas")
    parser.add_argument(
        "--width",
        type=float,
        default=None,
        help="largura em metros (padrão: 0,44 no full; nos outros, a do full com as mesmas teclas)",
    )
    parser.add_argument(
        "--key-color", default=DEFAULT_KEY_COLOR, type=sk.color_arg, help="cor das teclas (paleta ou hex)"
    )
    return parser


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica o teclado. Devolve None quando só a ajuda (--help) foi pedida."""
    return sk.run(MODEL, make_parser(), check, build, argv)


if __name__ == "__main__":
    main()
