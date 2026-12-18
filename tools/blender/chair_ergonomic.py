"""chair_ergonomic: cadeira de escritório ergonômica paramétrica do Setupscape.

Padrão: assento a 0,46 m (docs/MODELOS_3D.md: ~0,46 m), 0,655 m de largura nos braços (limite de
0,66 m) e ~1,24 m de altura com o apoio de cabeça. Base de cinco pontas com rodízios
duplos, pistão a gás com capa telescópica, mecanismo sob o assento, assento estofado
sobre uma concha, braços em T, encosto de malha numa armação curva (as bordas avançam
para abraçar as costas e há um apoio lombar), apoio de cabeça de malha e uma coluna atrás
que liga o encosto e o apoio de cabeça ao mecanismo. Desenho genérico, sem cópia de
nenhum produto.

Materiais: a estrutura que o site recolore (base, concha do assento, braços, armação do
encosto e do apoio de cabeça, coluna e barra lombar) usa paint_main. A malha usa
<id>_mesh (escura e fosca), o estofado do assento <id>_cushion, os apoios dos braços,
rodízios, capa do pistão, mecanismo e alavanca <id>_dark e a haste do pistão <id>_metal
(cinza neutro, levemente metálica).

Origem no eixo do pistão, no chão, como na chair_gaming; a caixa envolvente fica uns
6 cm para trás por causa do encosto reclinado. Frente para -Y no Blender (+Z no site); o
site gira a cadeira 180 graus no socket_chair para ela encarar a mesa.

Encaixe na mesa (docs/MODELOS_3D.md, "Mesas"): com o socket_chair 0,25 m à frente da
borda do tampo, só o assento (0,255 m à frente do pistão, a 0,46 m) e os rodízios da
frente passam sob a borda, abaixo de 0,65 m e dentro do vão das pernas da cadeira. Os
braços ficam com o topo a 0,645 m e terminam 0,16 m à frente do pistão, longe da
travessa (0,66 a 0,72 m). Conferido por desk_set.py -- --check-only nas seis mesas.
Essa altura dos braços vale para o assento padrão: o topo sobe junto com --seat-height
(0,705 m com 0,52 m), o que não pega no tampo, porque os braços terminam antes da borda.

Escala no site: scale_axes ["x"] (cadeiras mais largas); altura e profundidade só com
escala uniforme.

Executar: veja tools/blender/README.md. Exemplo de variante:
    blender --background --factory-startup --python tools/blender/chair_ergonomic.py -- --id chair_ergonomic_low --no-headrest
"""

from __future__ import annotations

import argparse
import importlib
import math
import os
import sys
from collections.abc import Callable, Sequence

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

MODEL_ID = "chair_ergonomic"
# Só largura (cadeiras mais largas): esticar altura ou profundidade deixaria rodas e pistão ovais.
MODEL = sk.ModelSpec(MODEL_ID, "chair", scale_axes=("x",))

DEFAULT_SEAT_HEIGHT = 0.46  # topo do estofado
DEFAULT_RECLINE = 10.0  # graus
DEFAULT_COLOR = "body_light"
DEFAULT_MESH_COLOR = "body_dark"
DEFAULT_CUSHION_COLOR = "body_dark"

# Base de cinco pontas, em metros. Cada pé é desenhado ao longo de +X (visto de cima: ao
# longo, através) e girado; um pé aponta para trás (+Y), longe da mesa.
LEG_COUNT = 5
LEG_OUTLINE = [
    (0.02, -0.03),
    (0.27, -0.02),
    (0.305, -0.016),
    (0.318, -0.008),
    (0.318, 0.008),
    (0.305, 0.016),
    (0.27, 0.02),
    (0.02, 0.03),
]
LEG_THICKNESS = 0.032
LEG_ROOT_Z = 0.092  # meio da espessura na raiz
LEG_DROP = 3.0  # graus: a ponta do pé desce
LEG_BEVEL = 0.006
HUB_RADIUS = 0.046
HUB_SPAN = (0.062, 0.128)  # z de baixo e de cima
WHEEL_RADIUS = 0.026
WHEEL_WIDTH = 0.013
WHEEL_AT = 0.29  # do eixo até o centro do rodízio
HOUSING = (0.036, 0.016, 0.05)  # corpo do rodízio, entre as duas rodas

# Pistão: capa telescópica de dois estágios e haste metálica até o mecanismo.
SHROUD = ((0.032, 0.12, 0.21), (0.027, 0.205, 0.27))  # (raio, z de baixo, z de cima)
ROD_RADIUS = 0.019
ROD_BOTTOM = 0.265

# Assento (z a partir do topo do estofado, que é a altura do assento).
SEAT_CENTER_Y = -0.02
SEAT_DEPTH = 0.47
SEAT_FRONT_HALF = 0.245
SEAT_BACK_HALF = 0.225
SEAT_CORNERS = (0.07, 0.05)  # raio dos cantos da frente e de trás, vistos de cima
CORNER_STEPS = 4
CUSHION_THICKNESS = 0.06
CUSHION_BEVEL = 0.018
PAN_THICKNESS = 0.022  # concha paint_main sob o estofado
PAN_BEVEL = 0.006
MECH_SIZE = (0.2, 0.25, 0.045)
MECH_CENTER_Y = 0.0
LEVER = (0.005, 0.1, 0.19, -0.07)  # raio, x de dentro, x de fora, y
PADDLE = (0.035, 0.018, 0.01)

# Braços em T: suporte sob o assento, coluna e apoio.
ARM_X = 0.29
ARM_ABOVE_SEAT = 0.185  # topo do apoio a 0,645 m: abaixo do vão livre de 0,65 m das mesas
ARM_POST = (0.035, 0.055)
ARM_POST_Y = 0.03
ARM_PAD = (0.075, 0.24, 0.026)
ARM_PAD_Y = -0.04
ARM_BRACKET = (0.07, 0.05, 0.022)  # x onde começa (dentro do mecanismo), profundidade, espessura

# Encosto: coordenadas próprias (x, t, h), com h subindo pelo encosto e t para trás (+Y),
# a partir da base dele, girado pela reclinação em volta de X.
BACK_PIVOT_Y = 0.235
BACK_RISE = 0.04  # da altura do assento até a base do encosto
# Contorno: (h, meia largura) de baixo para cima, com os cantos arredondados.
BACK_ROWS = (
    (0.0, 0.17),
    (0.012, 0.19),
    (0.04, 0.2),
    (0.09, 0.208),
    (0.15, 0.215),
    (0.22, 0.222),
    (0.30, 0.23),
    (0.38, 0.235),
    (0.45, 0.235),
    (0.50, 0.228),
    (0.53, 0.215),
    (0.55, 0.195),
    (0.56, 0.165),
)
BACK_COLUMNS = 11
BACK_WRAP = (0.04, 0.24)  # as bordas avançam 4 cm a 0,24 m do meio (curva em planta)
LUMBAR = (0.018, 0.14, 0.09)  # apoio lombar: avanço, altura e alcance
HEAD_ROWS = ((0.61, 0.12), (0.62, 0.14), (0.64, 0.15), (0.67, 0.152), (0.70, 0.15), (0.72, 0.14), (0.73, 0.12))
HEAD_COLUMNS = 9
HEAD_WRAP = (0.035, 0.15)
MESH_HALF = 0.003  # meia espessura da malha (duas faces, presas dentro da armação)
FRAME_SECTION = (0.016, 0.012, 0.005)  # tubo da armação: meia largura, meia espessura, chanfro

# Coluna atrás da malha (encosta na armação em cima e embaixo) e o pé dela sob o assento.
SPINE = (0.04, 0.026, 0.026)  # meia largura embaixo, meia largura em cima, espessura
SPINE_T = 0.02  # centro da coluna atrás da superfície do encosto
SPINE_TOP_BELOW_HEAD = 0.03  # a coluna termina atrás do apoio de cabeça
SPINE_FOOT_HEIGHT = 0.03
SPINE_BEVEL = 0.006
# Barra lombar atrás da malha, presa só na coluna: h de baixo, h de cima, meia largura, espessura.
LUMBAR_BAND = (0.11, 0.17, 0.17, 0.02)
LUMBAR_GAP = 0.006  # da superfície da malha (no ponto mais recuado da faixa) até a barra

Surface = Callable[[float, float], Vector]


def check(seat_height: float, recline: float) -> None:
    """Recusa medidas fora da faixa (roda antes de limpar a cena de trabalho)."""
    sk.finite_positive(seat_height=seat_height)
    if not 0.42 <= seat_height <= 0.52:
        raise ValueError("altura do assento fora de 0,42 a 0,52 m")
    if not 0.0 <= recline <= 20.0:
        raise ValueError("reclinação fora de 0 a 20 graus")


def rounded_outline(
    front: float, back: float, front_half: float, back_half: float, radii: tuple[float, float]
) -> list[tuple[float, float]]:
    """Contorno (x, y do Blender) do assento visto de cima: trapézio com cantos arredondados,
    no sentido anti-horário. front < back (a frente é -Y)."""
    front_r, back_r = radii
    corners = (
        (front_half - front_r, front + front_r, front_r, -90.0),  # frente, direita
        (back_half - back_r, back - back_r, back_r, 0.0),  # trás, direita
        (-back_half + back_r, back - back_r, back_r, 90.0),  # trás, esquerda
        (-front_half + front_r, front + front_r, front_r, 180.0),  # frente, esquerda
    )
    points = []
    for cx, cy, radius, start in corners:
        for step in range(CORNER_STEPS + 1):
            angle = math.radians(start + 90.0 * step / CORNER_STEPS)
            points.append((cx + radius * math.cos(angle), cy + radius * math.sin(angle)))
    return points


def curved_surface(wrap: tuple[float, float], lumbar: tuple[float, float, float] | None) -> Surface:
    """Superfície do encosto em coordenadas próprias (x, t, h): o meio fica em t = 0, as bordas
    avançam (t negativo) em parábola e o apoio lombar avança o meio em volta de uma altura."""
    depth, reach = wrap

    def point(x: float, h: float) -> Vector:
        t = -depth * (x / reach) ** 2
        if lumbar is not None:
            bulge, at, spread = lumbar
            t -= bulge * math.exp(-(((h - at) / spread) ** 2))
        return Vector((x, t, h))

    return point


def front_normal(surface: Surface, x: float, h: float) -> Vector:
    """Normal da superfície virada para a frente (-Y), por diferenças centrais."""
    eps = 1e-4
    along_x = surface(x + eps, h) - surface(x - eps, h)
    along_h = surface(x, h + eps) - surface(x, h - eps)
    return along_x.cross(along_h).normalized()


def section_points() -> list[tuple[float, float]]:
    """Seção do tubo da armação: retângulo chanfrado (no plano, na normal), em volta."""
    a, b, c = FRAME_SECTION
    return [(a, b - c), (a - c, b), (-a + c, b), (-a, b - c), (-a, -b + c), (-a + c, -b), (a - c, -b), (a, -b + c)]


def framed_mesh(
    builder: sk.MeshBuilder,
    surface: Surface,
    rows: Sequence[tuple[float, float]],
    columns: int,
    frame_mat: bpy.types.Material,
    mesh_mat: bpy.types.Material,
) -> None:
    """Malha de duas faces (frente e trás) dentro de um tubo de armação que segue o contorno.

    rows: (h, meia largura) de baixo para cima. A borda da malha fica no eixo do tubo, então
    as faces da malha somem dentro dele. columns é ímpar, para o contorno começar no meio da
    borda de baixo: a emenda do tubo fica ali, num trecho reto (sem quebra na sombra) e atrás
    da coluna."""
    grid = [[(half * (-1.0 + 2.0 * j / (columns - 1)), h) for j in range(columns)] for h, half in rows]

    def layer(sign: float) -> list[list[Vector]]:
        return [[surface(x, h) + front_normal(surface, x, h) * (sign * MESH_HALF) for x, h in row] for row in grid]

    builder.grid(layer(1.0), mesh_mat)  # fileiras subindo, pontos para +X: normal para a frente
    builder.grid(list(reversed(layer(-1.0))), mesh_mat)  # fileiras descendo: normal para trás

    mid = columns // 2
    side = range(1, len(rows) - 1)
    loop = (
        grid[0][mid:]
        + [(half, h) for h, half in (rows[i] for i in side)]
        + list(reversed(grid[-1]))
        + [(-half, h) for h, half in (rows[i] for i in reversed(side))]
        + grid[0][:mid]
    )
    centers = [surface(x, h) for x, h in loop]
    normals = [front_normal(surface, x, h) for x, h in loop]
    count = len(loop)

    def rings(section: list[tuple[float, float]]) -> list[list[Vector]]:
        built = []
        for k in range(count):
            tangent = (centers[(k + 1) % count] - centers[k - 1]).normalized()
            across = tangent.cross(normals[k]).normalized()
            built.append([centers[k] + across * a + normals[k] * b for a, b in section])
        return built

    section = section_points()
    tube = rings(section)
    first, second = tube[0], tube[1]
    facing = (first[1] - first[0]).cross(second[0] - first[0])
    if facing.dot((first[0] + first[1]) / 2.0 - centers[0]) < 0.0:  # normais para dentro: inverte a seção
        tube = rings(list(reversed(section)))
    builder.grid(tube + [tube[0]], frame_mat, wrap_points=True)


def lumbar_band(builder: sk.MeshBuilder, surface: Surface, mat: bpy.types.Material) -> None:
    """Barra lombar curva atrás da malha, da coluna até a armação dos dois lados."""
    low, high, half, thickness = LUMBAR_BAND
    farthest = max(surface(0.0, low).y, surface(0.0, high).y)  # malha mais recuada na faixa
    front = []
    for k in range(9):
        x = half * (-1.0 + 2.0 * k / 8.0)
        t = surface(x, low).y - surface(0.0, low).y + farthest + MESH_HALF + LUMBAR_GAP
        front.append((x, t))
    back = [(x, t + thickness) for x, t in reversed(front)]
    builder.prism(front + back, high - low, (0.0, 0.0, (low + high) / 2.0), mat, axis="z", bevel=0.004)


def build_base(scene: bpy.types.Scene, model_id: str, paint, dark, metal, mech_bottom: float) -> bpy.types.Object:
    """Base de cinco pontas com rodízios duplos, cubo e pistão até o mecanismo."""
    base = sk.MeshBuilder()
    for index in range(LEG_COUNT):
        angle = math.radians(90.0 + index * 360.0 / LEG_COUNT)  # um pé para trás (+Y)
        with base.transformed(Matrix.Rotation(angle, 4, "Z")):
            tilt = Matrix.Translation((0.0, 0.0, LEG_ROOT_Z)) @ Matrix.Rotation(math.radians(LEG_DROP), 4, "Y")
            with base.transformed(tilt):
                base.prism(LEG_OUTLINE, LEG_THICKNESS, (0.0, 0.0, 0.0), paint, axis="z", bevel=LEG_BEVEL)
            for side in (-1.0, 1.0):
                base.cylinder(
                    WHEEL_RADIUS,
                    WHEEL_WIDTH,
                    (WHEEL_AT, side * (HOUSING[1] + WHEEL_WIDTH) / 2.0, WHEEL_RADIUS),
                    dark,
                    segments=12,
                    axis="y",
                )
            housing_w, housing_d, housing_h = HOUSING
            base.box((housing_w, housing_d, housing_h), (WHEEL_AT - 0.003, 0.0, 0.01 + housing_h / 2.0), dark)
    hub_low, hub_high = HUB_SPAN
    base.cylinder(HUB_RADIUS, hub_high - hub_low, (0.0, 0.0, (hub_low + hub_high) / 2.0), paint, segments=20)
    for radius, low, high in SHROUD:
        base.cylinder(radius, high - low, (0.0, 0.0, (low + high) / 2.0), dark, segments=16)
    top = mech_bottom + 0.005
    base.cylinder(ROD_RADIUS, top - ROD_BOTTOM, (0.0, 0.0, (top + ROD_BOTTOM) / 2.0), metal, segments=12, drop=("-z",))
    return base.to_object(f"{model_id}_base", scene)


def build_seat(scene: bpy.types.Scene, model_id: str, seat_height: float, paint, cushion, dark) -> bpy.types.Object:
    """Mecanismo, concha, estofado, alavanca e braços em T."""
    seat = sk.MeshBuilder()
    pan_bottom = seat_height - CUSHION_THICKNESS - PAN_THICKNESS
    mech_w, mech_d, mech_h = MECH_SIZE
    seat.box((mech_w, mech_d, mech_h), (0.0, MECH_CENTER_Y, pan_bottom - mech_h / 2.0), dark, bevel=0.006)
    radius, inner, outer, lever_y = LEVER
    lever_z = pan_bottom - mech_h / 2.0
    seat.cylinder(radius, outer - inner, ((inner + outer) / 2.0, lever_y, lever_z), dark, segments=8, axis="x")
    seat.box(PADDLE, (outer + PADDLE[0] / 2.0 - 0.005, lever_y, lever_z), dark, bevel=0.003)

    front = SEAT_CENTER_Y - SEAT_DEPTH / 2.0
    back = SEAT_CENTER_Y + SEAT_DEPTH / 2.0
    outline = rounded_outline(front, back, SEAT_FRONT_HALF, SEAT_BACK_HALF, SEAT_CORNERS)
    seat.prism(outline, PAN_THICKNESS, (0.0, 0.0, pan_bottom + PAN_THICKNESS / 2.0), paint, axis="z", bevel=PAN_BEVEL)
    seat.prism(
        outline,
        CUSHION_THICKNESS,
        (0.0, 0.0, seat_height - CUSHION_THICKNESS / 2.0),
        cushion,
        axis="z",
        bevel=CUSHION_BEVEL,
        drop=("-z",),  # apoiado na concha
    )

    arm_top = seat_height + ARM_ABOVE_SEAT
    post_w, post_d = ARM_POST
    pad_w, pad_d, pad_h = ARM_PAD
    bracket_from, bracket_d, bracket_h = ARM_BRACKET
    bracket_bottom = pan_bottom - bracket_h
    for side in (-1.0, 1.0):
        bracket_to = ARM_X + post_w / 2.0
        seat.box(
            (bracket_to - bracket_from, bracket_d, bracket_h),
            (side * (bracket_from + bracket_to) / 2.0, ARM_POST_Y, bracket_bottom + bracket_h / 2.0),
            paint,
            bevel=0.004,
        )
        post_top = arm_top - pad_h + 0.004
        seat.box(
            (post_w, post_d, post_top - bracket_bottom),
            (side * ARM_X, ARM_POST_Y, (post_top + bracket_bottom) / 2.0),
            paint,
            bevel=0.008,
            bevel_edges="vertical",
        )
        seat.box((pad_w, pad_d, pad_h), (side * ARM_X, ARM_PAD_Y, arm_top - pad_h / 2.0), dark, bevel=0.01)
    return seat.to_object(f"{model_id}_seat", scene)


def build_back(
    scene: bpy.types.Scene, model_id: str, seat_height: float, recline: float, headrest: bool, paint, mesh
) -> bpy.types.Object:
    """Encosto de malha (com apoio lombar), apoio de cabeça, coluna e barra lombar."""
    tilt = math.radians(recline)
    pivot_z = seat_height + BACK_RISE
    matrix = Matrix.Translation((0.0, BACK_PIVOT_Y, pivot_z)) @ Matrix.Rotation(-tilt, 4, "X")
    back_surface = curved_surface(BACK_WRAP, LUMBAR)
    back = sk.MeshBuilder()

    pan_bottom = seat_height - CUSHION_THICKNESS - PAN_THICKNESS
    foot_z = pan_bottom - MECH_SIZE[2] / 2.0
    # Base da coluna no centro do pé (z = foot_z), no sistema do encosto.
    spine_bottom = (foot_z - pivot_z + SPINE_T * math.sin(tilt)) / math.cos(tilt)
    spine_top = (HEAD_ROWS[-1][0] - SPINE_TOP_BELOW_HEAD) if headrest else BACK_ROWS[-1][0]
    wide, narrow, spine_d = SPINE
    with back.transformed(matrix):
        framed_mesh(back, back_surface, BACK_ROWS, BACK_COLUMNS, paint, mesh)
        if headrest:
            framed_mesh(back, curved_surface(HEAD_WRAP, None), HEAD_ROWS, HEAD_COLUMNS, paint, mesh)
        taper = [(-wide, spine_bottom), (wide, spine_bottom), (narrow, spine_top), (-narrow, spine_top)]
        back.prism(taper, spine_d, (0.0, SPINE_T, 0.0), paint, axis="y", bevel=SPINE_BEVEL)
        lumbar_band(back, back_surface, paint)

    # Pé da coluna: do fundo do mecanismo até atrás da coluna, na altura do mecanismo.
    foot_back = (matrix @ Vector((0.0, SPINE_T + spine_d / 2.0, spine_bottom))).y + 0.004
    foot_front = MECH_CENTER_Y + MECH_SIZE[1] / 2.0 - 0.06
    back.box(
        (2.0 * wide, foot_back - foot_front, SPINE_FOOT_HEIGHT),
        (0.0, (foot_front + foot_back) / 2.0, foot_z),
        paint,
        bevel=SPINE_BEVEL,
    )
    return back.to_object(f"{model_id}_back", scene)


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    seat_height: float = DEFAULT_SEAT_HEIGHT,
    recline: float = DEFAULT_RECLINE,
    headrest: bool = True,
    color: str = DEFAULT_COLOR,
    mesh_color: str = DEFAULT_MESH_COLOR,
    cushion_color: str = DEFAULT_CUSHION_COLOR,
) -> list[bpy.types.Object]:
    """Cria a cadeira (base, assento com braços e encosto) e devolve os objetos do modelo."""
    check(seat_height, recline)

    paint = sk.paint_main(color, roughness=0.6, metallic=0.0)
    mesh = sk.material(f"{model_id}_mesh", mesh_color, roughness=0.9, metallic=0.0)
    cushion = sk.material(f"{model_id}_cushion", cushion_color, roughness=0.85, metallic=0.0)
    dark = sk.material(f"{model_id}_dark", "screen_off", roughness=0.7, metallic=0.0)
    metal = sk.material(f"{model_id}_metal", "neutral_gray", roughness=0.6, metallic=0.2)

    mech_bottom = seat_height - CUSHION_THICKNESS - PAN_THICKNESS - MECH_SIZE[2]
    return [
        build_base(scene, model_id, paint, dark, metal, mech_bottom),
        build_seat(scene, model_id, seat_height, paint, cushion, dark),
        build_back(scene, model_id, seat_height, recline, headrest, paint, mesh),
    ]


def make_parser() -> sk.ArgumentParser:
    """Parâmetros da cadeira (os nomes são os argumentos de build)."""
    parser = sk.base_parser(MODEL, "Cadeira ergonômica paramétrica do Setupscape", color=DEFAULT_COLOR)
    parser.add_argument("--seat-height", type=float, default=DEFAULT_SEAT_HEIGHT, help="altura do assento (m)")
    parser.add_argument("--recline", type=float, default=DEFAULT_RECLINE, help="inclinação do encosto (graus)")
    parser.add_argument(
        "--headrest",
        action=argparse.BooleanOptionalAction,
        default=True,
        help="apoio de cabeça (--no-headrest tira)",
    )
    parser.add_argument("--mesh-color", default=DEFAULT_MESH_COLOR, type=sk.color_arg, help="cor da malha")
    parser.add_argument(
        "--cushion-color", default=DEFAULT_CUSHION_COLOR, type=sk.color_arg, help="cor do estofado do assento"
    )
    return parser


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica a cadeira. Devolve None quando só a ajuda (--help) foi pedida."""
    return sk.run(MODEL, make_parser(), check, build, argv)


if __name__ == "__main__":
    main()
