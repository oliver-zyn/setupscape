"""chair_gaming: cadeira gamer paramétrica do Setupscape.

Padrão: 1,25 m de altura, assento a 0,48 m. Base estrela de 5 pés com rodinhas,
pistão a gás, assento com laterais elevadas, encosto alto reclinado com abas nos
ombros e encosto de cabeça, braços fixos.

Materiais: o estofado (assento, laterais e encosto) usa paint_main, que o site
recolore. O miolo do assento e do encosto usa <id>_insert (fixo, escuro), o que
dá o visual de duas cores típico de cadeira gamer. Base e pistão em <id>_base
(cinza neutro, levemente metálico); rodas, braços e mecanismo em <id>_dark.

Origem no centro da base estrela (eixo do pistão), no chão; a caixa envolvente
fica uns 7 cm deslocada para trás por causa do encosto reclinado. Frente para -Y no
Blender (+Z no site); o site gira a cadeira 180 graus no socket_chair para ela
encarar a mesa.

Escala no site: scale_axes ["x"] (cadeiras mais largas); altura e profundidade só
com escala uniforme.

Executar: veja tools/blender/README.md. Exemplo de variante:
    blender --background --factory-startup --python tools/blender/chair_gaming.py -- --id chair_gaming_red --color "#c62828"
"""

from __future__ import annotations

import importlib
import math
import os
import sys
from argparse import Namespace
from collections.abc import Sequence

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

MODEL_ID = "chair_gaming"
CATEGORY = "chair"
# Só largura (cadeiras XL): esticar altura ou profundidade deixaria rodas e pistão ovais.
SCALE_AXES = ("x",)

DEFAULT_SEAT_HEIGHT = 0.48
DEFAULT_HEIGHT = 1.25
DEFAULT_COLOR = "body_dark"
DEFAULT_INSERT_COLOR = "screen_off"
DEFAULT_RECLINE = 12.0  # graus

# Base estrela, em metros.
LEG_COUNT = 5
LEG_PROFILE = [(0.02, 0.075), (0.315, 0.068), (0.315, 0.098), (0.02, 0.122)]  # (raio, z) da lateral
LEG_WIDTH = 0.05
LEG_BEVEL = 0.006
WHEEL_RADIUS = 0.03
WHEEL_WIDTH = 0.028
WHEEL_AT = 0.3  # raio do centro da roda
HOOD_SIZE = (0.04, 0.036, 0.03)
HUB_RADIUS = 0.045
HUB_TOP = 0.128

# Pistão e mecanismo.
SHROUD_RADIUS = 0.034
SHROUD_TOP = 0.26
ROD_RADIUS = 0.022
MECH_SIZE = (0.2, 0.22, 0.035)

# Assento (medidas a partir do topo do miolo, que é a altura do assento).
SEAT_CENTER_Y = -0.03
SEAT_BASE = (0.52, 0.5, 0.05)
SEAT_BASE_BEVEL = 0.015
SEAT_BOLSTER = (0.11, 0.5, 0.075)
SEAT_BOLSTER_RISE = 0.035  # quanto a lateral passa do miolo
SEAT_INSERT_DEPTH = 0.44
SEAT_INSERT_THICKNESS = 0.03

# Encosto: contorno (x, altura ao longo do encosto) e espessura.
BACK_THICKNESS = 0.085
BACK_BEVEL = 0.012
BACK_PIVOT_Y = 0.215  # posição da base do encosto, atrás do assento
BACK_SINK = 0.025  # quanto a base do encosto entra no assento
BACK_OUTLINE = [
    (-0.22, 0.0),
    (0.22, 0.0),
    (0.2, 0.2),
    (0.26, 0.46),
    (0.26, 0.57),
    (0.2, 0.63),
    (0.19, 0.75),
    (0.155, 0.8),
    (-0.155, 0.8),
    (-0.19, 0.75),
    (-0.2, 0.63),
    (-0.26, 0.57),
    (-0.26, 0.46),
    (-0.2, 0.2),
]
BACK_WING = [(0.135, 0.0), (0.218, 0.0), (0.199, 0.2), (0.255, 0.45), (0.255, 0.53), (0.175, 0.55)]  # lado +X
BACK_WING_PROUD = 0.03
BACK_INSERT = [(-0.13, 0.07), (0.13, 0.07), (0.155, 0.54), (-0.155, 0.54)]
BACK_INSERT_PROUD = 0.01
HEAD_INSERT = [(-0.12, 0.67), (0.12, 0.67), (0.115, 0.75), (-0.115, 0.75)]
SLOT_SIZE = (0.055, 0.022)  # passagens do cinto, nos ombros
SLOT_AT = (0.105, 0.6)

# Braços.
ARM_X = 0.29
ARM_Y = 0.05
ARM_POST = (0.035, 0.06)
ARM_PAD = (0.085, 0.26, 0.03)
ARM_PAD_Y = 0.0
ARM_TOP_ABOVE_SEAT = 0.21


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    seat_height: float = DEFAULT_SEAT_HEIGHT,
    height: float = DEFAULT_HEIGHT,
    body_color: str = DEFAULT_COLOR,
    insert_color: str = DEFAULT_INSERT_COLOR,
    recline: float = DEFAULT_RECLINE,
) -> list[bpy.types.Object]:
    """Cria a cadeira (estofado e estrutura) e devolve os objetos do modelo."""
    sk.finite_positive(seat_height=seat_height, height=height)
    if not 0.4 <= seat_height <= 0.6:
        raise ValueError("altura do assento fora de 0,40 a 0,60 m")
    if not 0.0 <= recline <= 25.0:
        raise ValueError("reclinação fora de 0 a 25 graus")

    paint = sk.paint_main(body_color, roughness=0.75, metallic=0.0)
    insert = sk.material(f"{model_id}_insert", insert_color, roughness=0.85, metallic=0.0)
    base_mat = sk.material(f"{model_id}_base", "neutral_gray", roughness=0.6, metallic=0.2)
    dark = sk.material(f"{model_id}_dark", "screen_off", roughness=0.7, metallic=0.0)

    seat_base_bottom = seat_height - SEAT_INSERT_THICKNESS - SEAT_BASE[2] + 0.02
    back_base_z = seat_height - BACK_SINK
    back_length = (height - back_base_z) / math.cos(math.radians(recline)) - 0.01
    if back_length < 0.4:
        raise ValueError("altura total baixa demais para o encosto")
    back_scale = back_length / BACK_OUTLINE[7][1]

    # --- Estrutura: base estrela, rodas, pistão, mecanismo e braços -------------
    frame = sk.MeshBuilder()
    for index in range(LEG_COUNT):
        angle = math.radians(90.0 + index * 360.0 / LEG_COUNT)  # um pé para trás (+Y)
        with frame.transformed(Matrix.Rotation(angle, 4, "Z")):
            frame.prism(LEG_PROFILE, LEG_WIDTH, (0.0, 0.0, 0.0), base_mat, axis="y", bevel=LEG_BEVEL)
            frame.cylinder(WHEEL_RADIUS, WHEEL_WIDTH, (WHEEL_AT, 0.0, WHEEL_RADIUS), dark, segments=12, axis="y")
            hood_w, hood_d, hood_h = HOOD_SIZE
            frame.box(
                (hood_w, hood_d, hood_h),
                (WHEEL_AT, 0.0, 2.0 * WHEEL_RADIUS - hood_h / 2.0 + 0.012),  # cobre a roda e entra no pé
                dark,
                bevel=0.004,
            )
    frame.cylinder(HUB_RADIUS, HUB_TOP - 0.06, (0.0, 0.0, (HUB_TOP + 0.06) / 2.0), base_mat, segments=14)
    frame.cylinder(
        SHROUD_RADIUS,
        SHROUD_TOP - HUB_TOP + 0.005,
        (0.0, 0.0, (SHROUD_TOP + HUB_TOP - 0.005) / 2.0),
        dark,
        segments=14,
        caps=True,
    )
    mech_w, mech_d, mech_h = MECH_SIZE
    mech_top = seat_base_bottom + 0.005
    frame.cylinder(
        ROD_RADIUS,
        mech_top - mech_h - SHROUD_TOP + 0.01,
        (0.0, 0.0, (mech_top - mech_h + SHROUD_TOP - 0.01) / 2.0),
        base_mat,
        segments=12,
    )
    frame.box((mech_w, mech_d, mech_h), (0.0, SEAT_CENTER_Y + 0.02, mech_top - mech_h / 2.0), dark, bevel=0.006)

    arm_top = seat_height + ARM_TOP_ABOVE_SEAT
    pad_w, pad_d, pad_h = ARM_PAD
    post_w, post_d = ARM_POST
    post_bottom = seat_base_bottom - 0.015
    for side in (-1.0, 1.0):
        frame.box(
            (ARM_X - mech_w / 2.0 + post_w / 2.0, post_d, 0.025),
            (side * (mech_w / 2.0 + ARM_X) / 2.0, ARM_Y, post_bottom + 0.0125),
            dark,
            drop=("+x", "-x"),
        )
        frame.box(
            (post_w, post_d, arm_top - pad_h - post_bottom + 0.005),
            (side * ARM_X, ARM_Y, (arm_top - pad_h + post_bottom + 0.005) / 2.0),
            dark,
            bevel=0.006,
            bevel_edges="vertical",
        )
        frame.box((pad_w, pad_d, pad_h), (side * ARM_X, ARM_PAD_Y, arm_top - pad_h / 2.0), dark, bevel=0.01)
    objects = [frame.to_object(f"{model_id}_frame", scene)]

    # --- Estofado: assento e encosto -------------------------------------------
    seat = sk.MeshBuilder()
    base_w, base_d, base_h = SEAT_BASE
    seat.box(
        (base_w, base_d, base_h),
        (0.0, SEAT_CENTER_Y, seat_base_bottom + base_h / 2.0),
        paint,
        bevel=SEAT_BASE_BEVEL,
    )
    bolster_w, bolster_d, bolster_h = SEAT_BOLSTER
    for side in (-1.0, 1.0):
        seat.box(
            (bolster_w, bolster_d, bolster_h),
            (
                side * (base_w / 2.0 - bolster_w / 2.0),
                SEAT_CENTER_Y,
                seat_height + SEAT_BOLSTER_RISE - bolster_h / 2.0,
            ),
            paint,
            bevel=0.02,
        )
    insert_w = base_w - 2.0 * bolster_w + 0.01
    seat.box(
        (insert_w, SEAT_INSERT_DEPTH, SEAT_INSERT_THICKNESS),
        (0.0, SEAT_CENTER_Y - (base_d - SEAT_INSERT_DEPTH) / 2.0 + 0.01, seat_height - SEAT_INSERT_THICKNESS / 2.0),
        insert,
        bevel=0.01,
    )

    # Encosto montado em pé (base na origem, frente para -Y) e depois reclinado.
    def scaled(points: list[tuple[float, float]]) -> list[tuple[float, float]]:
        return [(x, h * back_scale) for x, h in points]

    recline_matrix = Matrix.Translation(Vector((0.0, BACK_PIVOT_Y, back_base_z))) @ Matrix.Rotation(
        math.radians(-recline), 4, "X"
    )
    front_face = -BACK_THICKNESS / 2.0
    with seat.transformed(recline_matrix):
        seat.prism(scaled(BACK_OUTLINE), BACK_THICKNESS, (0.0, 0.0, 0.0), paint, axis="y", bevel=BACK_BEVEL)
        # Abas laterais elevadas na frente do encosto (visual de "bucket seat").
        for side in (-1.0, 1.0):
            wing = [(side * x, h) for x, h in BACK_WING]
            seat.prism(
                scaled(wing),
                BACK_WING_PROUD + 0.01,
                (0.0, front_face - (BACK_WING_PROUD - 0.01) / 2.0, 0.0),
                paint,
                axis="y",
                bevel=0.012,
            )
        for outline in (BACK_INSERT, HEAD_INSERT):
            seat.prism(
                scaled(outline),
                BACK_INSERT_PROUD + 0.006,
                (0.0, front_face - (BACK_INSERT_PROUD - 0.006) / 2.0, 0.0),
                insert,
                axis="y",
                bevel=0.004,
            )
        slot_w, slot_h = SLOT_SIZE
        for side in (-1.0, 1.0):
            seat.box(
                (slot_w, 0.004, slot_h),
                (side * SLOT_AT[0], front_face, SLOT_AT[1] * back_scale),
                dark,
                drop=("+y",),
            )
    objects.append(seat.to_object(f"{model_id}_seat", scene))
    return objects


def parse_args(argv: Sequence[str]) -> Namespace:
    """Lê os parâmetros sem chamar sys.exit (seguro dentro do Blender aberto)."""
    parser = sk.ArgumentParser(prog="chair_gaming.py", description="Cadeira gamer paramétrica do Setupscape")
    parser.add_argument("--id", dest="model_id", default=MODEL_ID, help="id e nome do arquivo (snake_case)")
    parser.add_argument("--seat-height", type=float, default=DEFAULT_SEAT_HEIGHT, help="altura do assento (m)")
    parser.add_argument("--height", type=float, default=DEFAULT_HEIGHT, help="altura total (m)")
    parser.add_argument("--color", default=DEFAULT_COLOR, help="cor padrão de paint_main (paleta ou hex)")
    parser.add_argument("--insert-color", default=DEFAULT_INSERT_COLOR, help="cor do miolo do estofado")
    parser.add_argument("--recline", type=float, default=DEFAULT_RECLINE, help="inclinação do encosto (graus)")
    parser.add_argument("--no-preview", action="store_true", help="não renderiza a prévia")
    args = parser.parse_args(list(argv))
    sk.require_snake_case(args.model_id)
    sk.finite_positive(seat_height=args.seat_height, height=args.height)
    return args


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica a cadeira. Devolve None quando só a ajuda (--help) foi pedida."""
    try:
        args = parse_args(sk.script_args() if argv is None else argv)
    except sk.HelpShown:
        return None
    scene = sk.build_scene()
    objects = build(
        scene,
        model_id=args.model_id,
        seat_height=args.seat_height,
        height=args.height,
        body_color=args.color,
        insert_color=args.insert_color,
        recline=args.recline,
    )
    return sk.publish(args.model_id, CATEGORY, objects, scene, SCALE_AXES, preview=not args.no_preview)


if __name__ == "__main__":
    main()
