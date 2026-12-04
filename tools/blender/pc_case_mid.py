"""pc_case_mid: gabinete mid tower paramétrico do Setupscape.

Padrão: 0,21 x 0,45 x 0,45 m (largura x altura x profundidade), sobre 4 pés baixos.
Corpo e painel frontal usam paint_main, que o site recolore. Detalhes fixos:
tela de ventilação escura na frente e no topo, faixa de luz e botão de ligar na cor
de acento, aberturas traseiras escuras.

Partes: part_glass_panel é o vidro lateral, do lado esquerdo de quem olha de frente
(-X no Blender e no site). O kit só tem materiais opacos (Principled sem alfa,
rugosidade mínima 0,6), então o vidro é um painel sólido fumê (GLASS_TINT),
levemente metálico, colado sobre a lateral fechada. Escondido pelo site, aparece
a lateral sólida (gabinete sem janela). O lado +X é sempre sólido.

Escala no site: scale_axes ["x", "y", "z"]. É uma caixa, então esticar qualquer
eixo (mini ITX a full tower) continua limpo; só pés e botão acompanham a escala.

Encaixes: socket_gpu no interior, no centro aproximado de uma placa de vídeo
de 300 mm instalada no slot de cima (só a posição; uso futuro).

Origem no centro da base, apoiada na mesa (fica no socket_pc da mesa).
Frente para -Y no Blender.

Executar: veja tools/blender/README.md. Exemplo de variante:
    blender --background --factory-startup --python tools/blender/pc_case_mid.py -- --id pc_case_mini --height 0.38 --depth 0.38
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

MODEL_ID = "pc_case_mid"
CATEGORY = "pc_case"
SCALE_AXES = ("x", "y", "z")

DEFAULT_WIDTH = 0.21
DEFAULT_HEIGHT = 0.45
DEFAULT_DEPTH = 0.45
DEFAULT_COLOR = "body_dark"
# Vidro fumê opaco: cinza azulado entre screen_off e neutral_gray. Mais claro e mais
# frio que body_dark, para o vidro se destacar no gabinete escuro e no claro.
GLASS_TINT = "#323a4a"

# Desenho, em metros.
FOOT_HEIGHT = 0.012
FOOT_SIZE = (0.035, 0.06)
FOOT_INSET = (0.03, 0.05)  # da borda até o centro do pé, em x e y
BODY_BEVEL = 0.008
FRONT_PROUD = 0.008  # o painel frontal fica à frente do corpo
FRONT_TUCK = 0.004  # quanto o painel frontal entra no corpo
FRONT_REVEAL = 0.005  # vão visível entre a borda do painel frontal e a do corpo
FRONT_BEVEL = 0.004
VENT_BORDER = (0.03, 0.035)  # borda do painel frontal em volta da tela de ventilação (x, z)
LIGHT_WIDTH = 0.006
GLASS_THICKNESS = 0.004
GLASS_MARGIN = 0.014  # moldura da lateral em volta do vidro
TOP_VENT = (0.05, 0.55)  # recuo lateral total e fração da profundidade da tela do topo
BUTTON_RADIUS = 0.0075
DETAIL_PROUD = 0.0015

# socket_gpu no sistema do site, como fração das medidas do gabinete (x, y, z).
GPU_SOCKET_FRACTION = (-0.1, 0.53, -0.13)


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    width: float = DEFAULT_WIDTH,
    height: float = DEFAULT_HEIGHT,
    depth: float = DEFAULT_DEPTH,
    body_color: str = DEFAULT_COLOR,
) -> list[bpy.types.Object]:
    """Cria corpo, vidro lateral e encaixe da GPU e devolve os objetos do modelo."""
    sk.finite_positive(width=width, height=height, depth=depth)
    if width < 0.14 or height < 0.25 or depth < 0.25:
        raise ValueError("gabinete pequeno demais: mínimo 0,14 x 0,25 x 0,25 m")
    if width > 0.35 or height > 0.75 or depth > 0.7:
        raise ValueError("gabinete grande demais: máximo 0,35 x 0,75 x 0,70 m")

    paint = sk.paint_main(body_color, roughness=0.6, metallic=0.1)
    dark = sk.material(f"{model_id}_vent", "screen_off", roughness=0.9, metallic=0.0)
    accent = sk.material(f"{model_id}_light", "accent", roughness=0.6, metallic=0.0)
    glass = sk.material(f"{model_id}_glass", GLASS_TINT, roughness=0.6, metallic=0.2)

    # A caixa envolvente do modelo (com vidro e detalhes saltados) mede exatamente
    # width x depth x height. O corpo fica um pouco para dentro para caber o vidro (-X),
    # a tela da frente (-Y), as aberturas de trás (+Y) e a tela do topo.
    side_x = -width / 2.0 + GLASS_THICKNESS  # lateral sólida sob o vidro
    body_w = width / 2.0 - side_x
    body_cx = (side_x + width / 2.0) / 2.0
    top_z = height - DETAIL_PROUD
    body_h = top_z - FOOT_HEIGHT
    body_mid_z = FOOT_HEIGHT + body_h / 2.0
    front_y = -depth / 2.0 + DETAIL_PROUD  # face da frente do painel frontal
    shell_front_y = front_y + FRONT_PROUD
    back_y = depth / 2.0 - DETAIL_PROUD

    case = sk.MeshBuilder()
    # Corpo fechado (a lateral sólida fica por baixo do vidro).
    case.box(
        (body_w, back_y - shell_front_y, body_h),
        (body_cx, (shell_front_y + back_y) / 2.0, body_mid_z),
        paint,
        bevel=BODY_BEVEL,
    )
    # Painel frontal um pouco menor que o corpo, saltado para a frente.
    front_w = body_w - 2.0 * FRONT_REVEAL
    front_h = body_h - 2.0 * FRONT_REVEAL
    case.box(
        (front_w, FRONT_PROUD + FRONT_TUCK, front_h),
        (body_cx, front_y + (FRONT_PROUD + FRONT_TUCK) / 2.0, body_mid_z),
        paint,
        bevel=FRONT_BEVEL,
        drop=("+y",),
    )
    # Tela de ventilação escura na frente e faixa de luz vertical do lado do vidro.
    vent_w = front_w - 2.0 * VENT_BORDER[0]
    vent_h = front_h - 2.0 * VENT_BORDER[1]
    case.box(
        (vent_w, 2.0 * DETAIL_PROUD, vent_h),
        (body_cx + VENT_BORDER[0] / 2.0, front_y, body_mid_z),
        dark,
        drop=("+y",),
    )
    light_x = body_cx - front_w / 2.0 + VENT_BORDER[0] / 2.0 + LIGHT_WIDTH / 2.0
    case.box(
        (LIGHT_WIDTH, 2.0 * DETAIL_PROUD, vent_h),
        (light_x, front_y, body_mid_z),
        accent,
        drop=("+y",),
    )
    # Topo: tela de ventilação atrás e botão de ligar na frente.
    top_vent_d = (back_y - shell_front_y) * TOP_VENT[1]
    case.box(
        (body_w - TOP_VENT[0], top_vent_d, 2.0 * DETAIL_PROUD),
        (body_cx, back_y - BODY_BEVEL - 0.02 - top_vent_d / 2.0, top_z),
        dark,
        drop=("-z",),
    )
    case.cylinder(
        BUTTON_RADIUS,
        2.0 * DETAIL_PROUD,
        (body_cx + body_w / 4.0, shell_front_y + 0.035, top_z),
        accent,
        segments=12,
    )
    # Traseira: saída do cooler e abertura da fonte, escuras.
    case.box(
        (body_w * 0.55, 2.0 * DETAIL_PROUD, body_w * 0.55),
        (body_cx - body_w * 0.08, back_y, top_z - 0.05 - body_w * 0.275),
        dark,
        drop=("-y",),
    )
    case.box(
        (body_w * 0.7, 2.0 * DETAIL_PROUD, 0.075),
        (body_cx, back_y, FOOT_HEIGHT + 0.06),
        dark,
        drop=("-y",),
    )
    # Pés de borracha (entram no corpo até a altura do chanfro, escondidos).
    foot_w, foot_d = FOOT_SIZE
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            case.box(
                (foot_w, foot_d, FOOT_HEIGHT + BODY_BEVEL),
                (
                    body_cx + sx * (body_w / 2.0 - FOOT_INSET[0]),
                    (shell_front_y + back_y) / 2.0 + sy * ((back_y - shell_front_y) / 2.0 - FOOT_INSET[1]),
                    (FOOT_HEIGHT + BODY_BEVEL) / 2.0,
                ),
                dark,
                bevel=0.006,
                bevel_edges="vertical",
                drop=("+z", "-z"),
            )
    objects = [case.to_object(f"{model_id}_body", scene)]

    # Vidro lateral (-X), colado sobre a lateral sólida, com moldura em volta.
    glass_part = sk.MeshBuilder()
    glass_part.box(
        (GLASS_THICKNESS, back_y - shell_front_y - 2.0 * GLASS_MARGIN, body_h - 2.0 * GLASS_MARGIN),
        (side_x - GLASS_THICKNESS / 2.0, (shell_front_y + back_y) / 2.0, body_mid_z),
        glass,
        drop=("+x",),
    )
    objects.append(glass_part.to_object("part_glass_panel", scene))

    fx, fy, fz = GPU_SOCKET_FRACTION
    objects.append(sk.socket("socket_gpu", (fx * width, fy * height, fz * depth), scene))
    return objects


def parse_args(argv: Sequence[str]) -> Namespace:
    """Lê os parâmetros sem chamar sys.exit (seguro dentro do Blender aberto)."""
    parser = sk.ArgumentParser(prog="pc_case_mid.py", description="Gabinete paramétrico do Setupscape")
    parser.add_argument("--id", dest="model_id", default=MODEL_ID, help="id e nome do arquivo (snake_case)")
    parser.add_argument("--width", type=float, default=DEFAULT_WIDTH, help="largura em metros (eixo x do site)")
    parser.add_argument("--height", type=float, default=DEFAULT_HEIGHT, help="altura em metros, com os pés")
    parser.add_argument("--depth", type=float, default=DEFAULT_DEPTH, help="profundidade em metros (eixo z do site)")
    parser.add_argument("--color", default=DEFAULT_COLOR, help="cor padrão de paint_main (paleta ou hex)")
    parser.add_argument("--no-preview", action="store_true", help="não renderiza a prévia")
    args = parser.parse_args(list(argv))
    sk.require_snake_case(args.model_id)
    sk.finite_positive(width=args.width, height=args.height, depth=args.depth)
    return args


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica o gabinete. Devolve None quando só a ajuda (--help) foi pedida."""
    try:
        args = parse_args(sk.script_args() if argv is None else argv)
    except sk.HelpShown:
        return None
    scene = sk.build_scene()
    objects = build(
        scene,
        model_id=args.model_id,
        width=args.width,
        height=args.height,
        depth=args.depth,
        body_color=args.color,
    )
    result = sk.publish(args.model_id, CATEGORY, objects, scene, SCALE_AXES, preview=False)
    if not args.no_preview:
        # 3/4 pela frente-esquerda, para mostrar o vidro lateral.
        result["preview"] = sk.render_preview(args.model_id, objects, scene, view=(-0.9, -1.5, 0.85))
    return result


if __name__ == "__main__":
    main()
