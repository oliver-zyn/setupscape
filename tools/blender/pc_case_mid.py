"""pc_case_mid: gabinete mid tower paramétrico do Setupscape.

Padrão: 0,21 x 0,45 x 0,45 m (largura x altura x profundidade), sobre 4 pés baixos.
Corpo e painel frontal usam paint_main, que o site recolore. Detalhes fixos:
tela de ventilação escura na frente e no topo, faixa de luz vertical na frente em
emissive_rgb (o site acende e pode recolorir), botão de ligar na cor de acento (sem
emissão), aberturas traseiras escuras. Por dentro, uma ventoinha de exaustão de 120 mm
no alto da parede de trás, virada para a frente, com o anel em emissive_rgb e pás e
miolo escuros: é ela que o vidro mostra na vista 3/4 do site (com o gabinete espelhado).
Ventoinhas na parede da frente ficariam viradas para trás, atrás do painel frontal, e
não apareceriam em nenhuma das câmeras do site.

Lateral -X (esquerda de quem olha de frente, igual no Blender e no site): o corpo é
oco, com essa lateral aberta numa moldura de RIM e o interior escuro e liso
(<id>_interior, sem detalhes internos). Duas partes ocupam o mesmo lugar sobre a
abertura, e o site mostra uma ou outra:
    part_glass_panel  vidro fumê translúcido (sk.glass, alphaMode BLEND no GLB);
    part_side_panel   tampa sólida opaca em paint_main (gabinete sem janela).
A tampa sólida fica 1 mm por dentro do vidro: se as duas aparecerem juntas, o vidro
fica na frente, sem briga de profundidade. Escondendo as duas, a lateral fica aberta.
O lado +X é sempre sólido.

Encaixe socket_gpu (só posição, sem rotação): onde fica a GPU instalada no slot
PCIe de cima, como numa placa-mãe ATX presa na parede +X. O ponto marca a origem da
GPU-base (gpu_2fan e gpu_3fan): a ponta do suporte traseiro (bracket), na face de
baixo, no meio da altura da placa. Fica encostado na parede de trás por dentro, com
a borda PCIe da placa a GPU_MOBO_CLEARANCE da parede +X. A GPU-base tem 300 mm em X;
aqui dentro ela corre ao longo de Z (da traseira para a frente), então o site gira a
GPU -90 graus em Y (rotation.y = -Math.PI / 2 no three.js): X da GPU vira +Z do
site (para a frente do gabinete) e a borda da frente da GPU (+Z dela, com a faixa
de luz) vira -X, para o vidro. Ventoinhas para baixo (-Y), como numa GPU instalada
de verdade. Cabe GPU de até ~0,40 m (escala x até ~1,35) sem passar da parede da frente.

Escala no site: scale_axes ["x", "y", "z"]. É uma caixa, então esticar qualquer
eixo (mini ITX a full tower) continua limpo; só pés e botão acompanham a escala. A
ventoinha de trás também: com escala y abaixo de ~0,68 (gpu_3fan) ou ~0,54 (gpu_2fan),
o anel desce até a GPU, que não herda a escala, e os dois se cruzam.
O socket_gpu acompanha a escala do gabinete; a GPU não deve herdar essa escala.

Origem no centro da base, apoiada na mesa (fica no socket_pc da mesa).
Frente para -Y no Blender.

Executar: veja tools/blender/README.md. Exemplo de variante:
    blender --background --factory-startup --python tools/blender/pc_case_mid.py -- --id pc_case_mini --height 0.38 --depth 0.38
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

MODEL_ID = "pc_case_mid"
# Prévia pela frente-esquerda e sem a tampa sólida, para mostrar o vidro lateral (-X).
MODEL = sk.ModelSpec(
    MODEL_ID,
    "pc_case",
    scale_axes=("x", "y", "z"),
    preview_view=(-0.9, -1.5, 0.85),
    preview_hide=("part_side_panel",),
)

DEFAULT_WIDTH = 0.21
DEFAULT_HEIGHT = 0.45
DEFAULT_DEPTH = 0.45
DEFAULT_COLOR = "body_light"
INTERIOR_COLOR = "body_dark"  # fixo: não acompanha paint_main

# Desenho, em metros.
FOOT_HEIGHT = 0.012
FOOT_SIZE = (0.035, 0.06)
FOOT_INSET = (0.03, 0.05)  # da borda até o centro do pé, em x e y
BODY_BEVEL = 0.008
RIM = 0.014  # moldura em volta da lateral aberta (-X), contada da aresta do corpo
SHELL_WALL = 0.006  # espessura da lateral +X, vista por dentro
FRONT_PROUD = 0.008  # o painel frontal fica à frente do corpo
FRONT_TUCK = 0.004  # quanto o painel frontal entra no corpo
FRONT_REVEAL = 0.005  # vão visível entre a borda do painel frontal e a do corpo
FRONT_BEVEL = 0.004
VENT_BORDER = (0.03, 0.035)  # borda do painel frontal em volta da tela de ventilação (x, z)
LIGHT_WIDTH = 0.006
GLASS_THICKNESS = 0.004
GLASS_OVERLAP = 0.005  # quanto vidro e tampa cobrem a moldura em volta da abertura
SIDE_PANEL_THICKNESS = 0.003
SIDE_PANEL_BEVEL = 0.0015
TOP_VENT = (0.05, 0.55)  # recuo lateral total e fração da profundidade da tela do topo
BUTTON_RADIUS = 0.0075
DETAIL_PROUD = 0.0015

# Posição da GPU instalada (socket_gpu).
GPU_MOBO_CLEARANCE = 0.022  # da parede +X por dentro até a borda PCIe da GPU (bandeja, placa-mãe, slot)
GPU_HALF_HEIGHT = 0.06  # metade da altura da GPU-base (0,12 m)
GPU_BASE_FRACTION = 0.53  # altura da face de baixo da GPU, como fração da altura do gabinete

# Ventoinha de exaustão de 120 mm no alto da parede de trás, virada para a frente: anel
# em emissive_rgb, pás e miolo em <id>_vent. Fica acima da GPU mais grossa aceita e é a
# que o vidro mostra na vista 3/4 do site (ventoinhas na parede da frente ficariam viradas
# para trás, escondidas pelo painel frontal).
FAN_RADIUS = 0.058  # raio externo do anel
FAN_RING = 0.005  # largura do anel
FAN_DEPTH = 0.006  # quanto o anel sai da parede
FAN_MARGIN = 0.008  # do teto da cavidade até o anel
FAN_GPU_CLEARANCE = 0.004  # da GPU mais grossa até o anel
FAN_MIN_RADIUS = 0.035  # menor que isso, a ventoinha fica de fora
FAN_SEGMENTS = 24
FAN_BLADES = 7
FAN_HUB = 0.36  # raio do miolo em relação ao anel
BLADE_THICKNESS = 0.0012
BLADE_ROOT, BLADE_TIP, BLADE_SWEEP = 24.0, 30.0, 26.0  # graus: largura na raiz e na ponta, giro da ponta


def gpu_socket_position(width: float, height: float, depth: float) -> tuple[float, float, float]:
    """socket_gpu no sistema do site: origem da GPU-base instalada no slot de cima."""
    x = width / 2.0 - SHELL_WALL - GPU_MOBO_CLEARANCE - GPU_HALF_HEIGHT
    y = GPU_BASE_FRACTION * height
    z = -(depth / 2.0 - DETAIL_PROUD - RIM)  # parede de trás, por dentro
    return (round(x, 4), round(y, 4), round(z, 4))


def rear_fan(width: float, height: float, depth: float) -> tuple[Vector, float] | None:
    """Ventoinha de trás em coordenadas do Blender: (centro na parede, raio externo do anel),
    ou None quando não cabe entre a GPU mais grossa aceita e o teto da cavidade."""
    x0, x1 = -width / 2.0 + GLASS_THICKNESS, width / 2.0 - SHELL_WALL
    back_y = depth / 2.0 - DETAIL_PROUD - RIM
    ceiling = height - DETAIL_PROUD - RIM
    gpu_top = GPU_BASE_FRACTION * height + sk.GPU_MAX_SLOTS * sk.GPU_SLOT_PITCH  # a GPU mais grossa aceita
    radius = min(FAN_RADIUS, (x1 - x0) / 2.0 - FAN_MARGIN, (ceiling - FAN_MARGIN - gpu_top - FAN_GPU_CLEARANCE) / 2.0)
    if radius < FAN_MIN_RADIUS:
        return None
    return Vector(((x0 + x1) / 2.0, back_y, ceiling - FAN_MARGIN - radius)), radius


def add_fan(
    builder: sk.MeshBuilder,
    center: Vector,
    radius: float,
    facing: str,
    ring_mat: bpy.types.Material,
    dark_mat: bpy.types.Material,
) -> None:
    """Ventoinha rasa presa na parede: anel aceso, pás curvas e miolo escuros."""
    turn = Vector((0.0, 0.0, 1.0)).rotation_difference(sk.FACE_DIRECTIONS[facing]).to_matrix().to_4x4()
    inner = radius - FAN_RING
    hub = inner * FAN_HUB
    with builder.transformed(Matrix.Translation(center) @ turn):
        # Montada com o eixo em +Z local e a parede em z = 0 (faces encostadas saem).
        builder.ring(inner, radius, FAN_DEPTH, (0.0, 0.0, FAN_DEPTH / 2.0), ring_mat, FAN_SEGMENTS, drop=("-z",))
        builder.cylinder(hub, FAN_DEPTH * 0.7, (0.0, 0.0, FAN_DEPTH * 0.35), dark_mat, segments=12, drop=("-z",))
        for blade in range(FAN_BLADES):
            start = blade * 360.0 / FAN_BLADES
            corners = (
                (hub, start),
                (inner - 0.002, start + BLADE_SWEEP),
                (inner - 0.002, start + BLADE_SWEEP + BLADE_TIP),
                (hub, start + BLADE_ROOT),
            )
            outline = [(r * math.cos(math.radians(a)), r * math.sin(math.radians(a))) for r, a in corners]
            # A tampa virada para a parede (-z local) nunca aparece: sai.
            builder.prism(outline, BLADE_THICKNESS, (0.0, 0.0, FAN_DEPTH * 0.5), dark_mat, axis="z", drop=("-z",))


def check(width: float, height: float, depth: float) -> None:
    """Recusa medidas fora da faixa (roda antes de limpar a cena de trabalho)."""
    sk.finite_positive(width=width, height=height, depth=depth)
    if width < 0.14 or height < 0.25 or depth < 0.25:
        raise ValueError("gabinete pequeno demais: mínimo 0,14 x 0,25 x 0,25 m")
    if width > 0.35 or height > 0.75 or depth > 0.7:
        raise ValueError("gabinete grande demais: máximo 0,35 x 0,75 x 0,70 m")


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    width: float = DEFAULT_WIDTH,
    height: float = DEFAULT_HEIGHT,
    depth: float = DEFAULT_DEPTH,
    color: str = DEFAULT_COLOR,
) -> list[bpy.types.Object]:
    """Cria corpo oco, vidro, tampa lateral e encaixe da GPU e devolve os objetos do modelo."""
    check(width, height, depth)

    paint = sk.paint_main(color, roughness=0.6, metallic=0.1)
    dark = sk.material(f"{model_id}_vent", "screen_off", roughness=0.9, metallic=0.0)
    accent = sk.material(f"{model_id}_light", "accent", roughness=0.6, metallic=0.0)
    rgb = sk.emissive("emissive_rgb")
    interior = sk.material(f"{model_id}_interior", INTERIOR_COLOR, roughness=0.9, metallic=0.0)
    glass = sk.glass(f"{model_id}_glass")

    # A caixa envolvente do modelo (com vidro e detalhes saltados) mede exatamente
    # width x depth x height. O corpo fica um pouco para dentro para caber o vidro (-X),
    # a tela da frente (-Y), as aberturas de trás (+Y) e a tela do topo.
    side_x = -width / 2.0 + GLASS_THICKNESS  # face da lateral aberta, sob o vidro
    body_w = width / 2.0 - side_x
    body_cx = (side_x + width / 2.0) / 2.0
    top_z = height - DETAIL_PROUD
    body_h = top_z - FOOT_HEIGHT
    body_mid_z = FOOT_HEIGHT + body_h / 2.0
    front_y = -depth / 2.0 + DETAIL_PROUD  # face da frente do painel frontal
    shell_front_y = front_y + FRONT_PROUD
    back_y = depth / 2.0 - DETAIL_PROUD
    body_d = back_y - shell_front_y
    body_cy = (shell_front_y + back_y) / 2.0

    case = sk.MeshBuilder()
    # Corpo oco: lateral -X aberta numa moldura, cavidade escura até a parede +X.
    case.open_box(
        (body_w, body_d, body_h),
        (body_cx, body_cy, body_mid_z),
        paint,
        interior,
        side="-x",
        rim=RIM,
        wall=SHELL_WALL,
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
        rgb,
        drop=("+y",),
    )
    # Topo: tela de ventilação atrás e botão de ligar na frente.
    top_vent_d = body_d * TOP_VENT[1]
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
    # Pés de borracha (entram na parede de baixo até a altura do chanfro, escondidos).
    foot_w, foot_d = FOOT_SIZE
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            case.box(
                (foot_w, foot_d, FOOT_HEIGHT + BODY_BEVEL),
                (
                    body_cx + sx * (body_w / 2.0 - FOOT_INSET[0]),
                    body_cy + sy * (body_d / 2.0 - FOOT_INSET[1]),
                    (FOOT_HEIGHT + BODY_BEVEL) / 2.0,
                ),
                dark,
                bevel=0.006,
                bevel_edges="vertical",
                drop=("+z", "-z"),
            )
    # Ventoinha de exaustão por dentro, com o anel aceso (RGB), vista pelo vidro.
    fan = rear_fan(width, height, depth)
    if fan is not None:
        add_fan(case, *fan, "-y", rgb, dark)
    objects = [case.to_object(f"{model_id}_body", scene)]

    # Vidro e tampa sólida: mesmo contorno (abertura + GLASS_OVERLAP), apoiados na moldura.
    panel_d = body_d - 2.0 * (RIM - GLASS_OVERLAP)
    panel_h = body_h - 2.0 * (RIM - GLASS_OVERLAP)
    glass_part = sk.MeshBuilder()
    glass_part.box(
        (GLASS_THICKNESS, panel_d, panel_h),
        (side_x - GLASS_THICKNESS / 2.0, body_cy, body_mid_z),
        glass,
        drop=("+x",),
    )
    objects.append(glass_part.to_object("part_glass_panel", scene))

    side_part = sk.MeshBuilder()
    side_part.box(
        (SIDE_PANEL_THICKNESS, panel_d, panel_h),
        (side_x - SIDE_PANEL_THICKNESS / 2.0, body_cy, body_mid_z),
        paint,
        bevel=SIDE_PANEL_BEVEL,
        drop=("+x",),
    )
    objects.append(side_part.to_object("part_side_panel", scene))

    objects.append(sk.socket("socket_gpu", gpu_socket_position(width, height, depth), scene))
    return objects


def make_parser() -> sk.ArgumentParser:
    """Parâmetros do gabinete (os nomes são os argumentos de build)."""
    parser = sk.base_parser(MODEL, "Gabinete paramétrico do Setupscape", color=DEFAULT_COLOR)
    parser.add_argument("--width", type=float, default=DEFAULT_WIDTH, help="largura em metros (eixo x do site)")
    parser.add_argument("--height", type=float, default=DEFAULT_HEIGHT, help="altura em metros, com os pés")
    parser.add_argument("--depth", type=float, default=DEFAULT_DEPTH, help="profundidade em metros (eixo z do site)")
    return parser


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica o gabinete. Devolve None quando só a ajuda (--help) foi pedida."""
    return sk.run(MODEL, make_parser(), check, build, argv)


if __name__ == "__main__":
    main()
