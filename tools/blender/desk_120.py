"""desk_120: mesa paramétrica do Setupscape.

Padrão: 1,20 m de largura, 0,60 m de profundidade, tampo a 0,75 m do chão.
Tampo em madeira da paleta (desk_120_wood). Pernas e travessas sob o tampo usam
paint_main, que o site recolore. Origem no centro da base, no chão.

Encaixes (empties socket_*) nas posições da tabela do STYLE_KIT, no sistema do
site. Em variantes de outro tamanho, x e z dos encaixes sobre o tampo acompanham
a largura e a profundidade, y acompanha a altura do tampo e socket_chair fica
sempre a 0,25 m da borda frontal.

Executar: veja tools/blender/README.md. Exemplo de variante:
    blender --background --factory-startup --python tools/blender/desk_120.py -- --id desk_140 --width 1.4
"""

from __future__ import annotations

import importlib
import os
import sys
from argparse import Namespace
from collections.abc import Sequence

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

MODEL_ID = "desk_120"
CATEGORY = "desk"
SCALE_AXES = ("x", "z")

# Medidas da mesa de referência (STYLE_KIT), em metros. São também os padrões.
DEFAULT_WIDTH = 1.20
DEFAULT_DEPTH = 0.60
DEFAULT_HEIGHT = 0.75
DEFAULT_TOP_COLOR = "wood"
DEFAULT_FRAME_COLOR = "body_dark"

# Desenho da estrutura, em metros.
TOP_THICKNESS = 0.03
TOP_BEVEL = 0.006
LEG_SIZE = 0.045
LEG_BEVEL = 0.006
LEG_INSET = 0.03  # da borda do tampo até a face externa da perna
APRON_HEIGHT = 0.06
APRON_THICKNESS = 0.02
APRON_TUCK = 0.01  # quanto a travessa entra na perna (esconde a ponta aberta atrás do chanfro)

CHAIR_GAP = 0.25  # da borda frontal do tampo até socket_chair

# Encaixes da mesa de referência no sistema do site (x, y, z), tabela do STYLE_KIT.
REFERENCE_SOCKETS = {
    "socket_monitor": (0.0, DEFAULT_HEIGHT, -0.12),
    "socket_keyboard": (-0.08, DEFAULT_HEIGHT, 0.15),
    "socket_mouse": (0.28, DEFAULT_HEIGHT, 0.15),
    "socket_pc": (0.45, DEFAULT_HEIGHT, -0.05),
    "socket_extra": (-0.48, DEFAULT_HEIGHT, -0.12),
    "socket_chair": (0.0, 0.0, DEFAULT_DEPTH / 2.0 + CHAIR_GAP),
}


def socket_positions(width: float, depth: float, height: float) -> dict[str, tuple[float, float, float]]:
    """Encaixes da variante: a tabela de referência acompanhando as medidas."""
    scale_x = width / DEFAULT_WIDTH
    scale_z = depth / DEFAULT_DEPTH
    positions = {}
    for name, (x, _y, z) in REFERENCE_SOCKETS.items():
        if name == "socket_chair":
            positions[name] = (0.0, 0.0, round(depth / 2.0 + CHAIR_GAP, 4))
        else:
            positions[name] = (round(x * scale_x, 4), round(height, 4), round(z * scale_z, 4))
    return positions


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    width: float = DEFAULT_WIDTH,
    depth: float = DEFAULT_DEPTH,
    height: float = DEFAULT_HEIGHT,
    top_color: str = DEFAULT_TOP_COLOR,
    frame_color: str = DEFAULT_FRAME_COLOR,
) -> list[bpy.types.Object]:
    """Cria tampo, estrutura e encaixes na cena de trabalho e devolve os objetos do modelo."""
    sk.finite_positive(width=width, depth=depth, height=height)
    if width < 0.6 or depth < 0.4 or height < 0.5:
        raise ValueError("mesa pequena demais: mínimo 0,6 x 0,4 m com tampo a 0,5 m")
    if width > 3.0 or depth > 1.5 or height > 1.3:
        raise ValueError("mesa grande demais: máximo 3,0 x 1,5 m com tampo a 1,3 m")

    wood = sk.material(f"{model_id}_wood", top_color, roughness=0.7, metallic=0.0)
    paint = sk.paint_main(frame_color, roughness=0.6, metallic=0.1)

    # Tampo: chanfro leve em todas as arestas.
    top = sk.MeshBuilder()
    top.box((width, depth, TOP_THICKNESS), (0.0, 0.0, height - TOP_THICKNESS / 2.0), wood, bevel=TOP_BEVEL)
    objects = [top.to_object(f"{model_id}_top", scene)]

    # Estrutura: 4 pernas quadradas com cantos chanfrados e travessas sob o tampo.
    # Faces encostadas no tampo ou dentro das pernas ficam de fora (não aparecem).
    under = height - TOP_THICKNESS
    frame = sk.MeshBuilder()
    leg_x = width / 2.0 - LEG_INSET - LEG_SIZE / 2.0
    leg_y = depth / 2.0 - LEG_INSET - LEG_SIZE / 2.0
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            frame.box(
                (LEG_SIZE, LEG_SIZE, under),
                (sx * leg_x, sy * leg_y, under / 2.0),
                paint,
                bevel=LEG_BEVEL,
                bevel_edges="vertical",
                drop=("+z",),
            )
    apron_z = under - APRON_HEIGHT / 2.0
    span_x = width - 2.0 * (LEG_INSET + LEG_SIZE) + 2.0 * APRON_TUCK
    span_y = depth - 2.0 * (LEG_INSET + LEG_SIZE) + 2.0 * APRON_TUCK
    for sy in (-1.0, 1.0):
        frame.box(
            (span_x, APRON_THICKNESS, APRON_HEIGHT),
            (0.0, sy * (depth / 2.0 - LEG_INSET - APRON_THICKNESS / 2.0), apron_z),
            paint,
            drop=("+z", "+x", "-x"),
        )
    for sx in (-1.0, 1.0):
        frame.box(
            (APRON_THICKNESS, span_y, APRON_HEIGHT),
            (sx * (width / 2.0 - LEG_INSET - APRON_THICKNESS / 2.0), 0.0, apron_z),
            paint,
            drop=("+z", "+y", "-y"),
        )
    objects.append(frame.to_object(f"{model_id}_frame", scene))

    for name, position in socket_positions(width, depth, height).items():
        objects.append(sk.socket(name, position, scene))
    return objects


def parse_args(argv: Sequence[str]) -> Namespace:
    """Lê os parâmetros sem chamar sys.exit (seguro dentro do Blender aberto)."""
    parser = sk.ArgumentParser(prog="desk_120.py", description="Mesa paramétrica do Setupscape")
    parser.add_argument("--id", dest="model_id", default=MODEL_ID, help="id e nome do arquivo (snake_case)")
    parser.add_argument("--width", type=float, default=DEFAULT_WIDTH, help="largura em metros (eixo x do site)")
    parser.add_argument("--depth", type=float, default=DEFAULT_DEPTH, help="profundidade em metros (eixo z do site)")
    parser.add_argument("--height", type=float, default=DEFAULT_HEIGHT, help="altura do tampo em metros")
    parser.add_argument("--top-color", default=DEFAULT_TOP_COLOR, help="nome da paleta ou hex do tampo")
    parser.add_argument("--frame-color", default=DEFAULT_FRAME_COLOR, help="cor padrão de paint_main")
    parser.add_argument("--no-preview", action="store_true", help="não renderiza a prévia")
    args = parser.parse_args(list(argv))
    sk.require_snake_case(args.model_id)
    sk.finite_positive(width=args.width, depth=args.depth, height=args.height)
    return args


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica a mesa. Devolve None quando só a ajuda (--help) foi pedida."""
    try:
        args = parse_args(sk.script_args() if argv is None else argv)
    except sk.HelpShown:
        return None
    scene = sk.build_scene()
    objects = build(
        scene,
        model_id=args.model_id,
        width=args.width,
        depth=args.depth,
        height=args.height,
        top_color=args.top_color,
        frame_color=args.frame_color,
    )
    return sk.publish(args.model_id, CATEGORY, objects, scene, SCALE_AXES, preview=not args.no_preview)


if __name__ == "__main__":
    main()
