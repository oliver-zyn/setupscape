"""desk_120: mesa paramétrica do Setupscape e gerador comum das mesas.

Padrão: 1,20 m de largura, 0,60 m de profundidade, tampo a 0,75 m do chão.
Tampo em madeira da paleta (<id>_wood). Pernas quadradas chanfradas e travessas sob
o tampo usam paint_main, que o site recolore. Origem no centro da base do tampo
principal, no chão.

Formatos (SHAPES, STYLE_KIT "Rodada 2: contrato das mesas"), cada um com o próprio
script e GLB, que só chama desk_entry daqui:
    desk_120          1,20 x 0,60 (este script)
    desk_140          1,40 x 0,70 (desk_140.py)
    desk_160          1,60 x 0,70 (desk_160.py)
    desk_120_drawers  1,20 x 0,60 com um gaveteiro de três gavetas sob o lado esquerdo
                      (desk_120_drawers.py): ele apoia o tampo no lugar das pernas da
                      esquerda; caixa paint_main, frentes na madeira do tampo e
                      puxadores <id>_handle
    desk_160_drawers  1,60 x 0,70 sobre dois gaveteiros altos de cinco gavetas, um sob
                      cada ponta do tampo, sem pernas nem travessas (desk_160_drawers.py);
                      caixa e frentes paint_main, puxador cavado na borda de cima da frente
    desk_l            1,60 x 0,60 com um braço de 0,50 x 1,00 m na borda esquerda,
                      vindo para a frente, num tampo só em L sobre cinco pernas (desk_l.py)

Encaixes (empties socket_*) nas posições da tabela do contrato de cada formato, no
sistema do site. Em variantes de outro tamanho, x e z dos encaixes sobre o tampo
acompanham a largura e a profundidade, y acompanha a altura do tampo e socket_chair
fica sempre a 0,25 m da borda frontal. O gaveteiro (0,40 x 0,50 m) fica sempre a
4,5 cm da borda esquerda e a 3 cm da de trás; os dois gaveteiros (0,38 x 0,58 m), sempre
a 3 cm da borda do lado e a 4 cm da de trás; o braço do L, sempre na borda esquerda.

Executar: veja tools/blender/README.md. Exemplo de variante:
    blender --background --factory-startup --python tools/blender/desk_120.py -- \
        --id desk_130 --width 1.3
"""

from __future__ import annotations

import importlib
import math
import os
import sys
from collections.abc import Callable, Sequence
from dataclasses import dataclass

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

MODEL_ID = "desk_120"
MODEL = sk.ModelSpec(MODEL_ID, "desk", scale_axes=("x", "z"))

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
# Vão das pernas da cadeira (STYLE_KIT, contrato das mesas): x a CHAIR_CLEAR_HALF do
# socket_chair, z a partir de 0 (na mesa com gaveteiro, da frente dele), livre até 0,65 m.
# As travessas ficam acima disso; nenhuma perna pode entrar nele.
CHAIR_CLEAR_HALF = 0.35

# Gaveteiro (desk_120_drawers), no sistema do site: caixa de PEDESTAL_WIDTH x PEDESTAL_DEPTH
# a PEDESTAL_SIDE da borda esquerda e PEDESTAL_BACK da de trás, do chão até o tampo.
# As frentes e os puxadores ficam dentro dessa caixa (a frente dos puxadores na face dela).
PEDESTAL_WIDTH = 0.40
PEDESTAL_DEPTH = 0.50
PEDESTAL_SIDE = 0.045
PEDESTAL_BACK = 0.03
DRAWER_SHARES = (0.25, 0.35, 0.40)  # altura de cada gaveta, de cima para baixo
DRAWER_GAP = 0.004  # entre as frentes e nas laterais
DRAWER_FRONT = 0.015  # espessura da frente
DRAWER_BEVEL = 0.002
PLINTH = 0.03  # rodapé da caixa, abaixo da última gaveta
TOP_REVEAL = 0.012  # da frente de cima até o tampo
HANDLE_SIZE = (0.12, 0.012, 0.012)  # largura, profundidade (para a frente) e altura
HANDLE_DROP = 0.035  # do alto da frente até o centro do puxador

# Gaveteiros da desk_160_drawers, no sistema do site: um sob cada ponta do tampo, de
# TWIN_WIDTH x TWIN_DEPTH, a TWIN_SIDE da borda do lado e TWIN_BACK da de trás, do chão até o
# tampo, no lugar das pernas (não há pernas nem travessas). A caixa emoldura as frentes com
# TWIN_RIM em volta; as frentes entram nela, TWIN_INSET atrás da face, e o puxador é cavado
# na borda de cima de cada uma (sem alça). Caixa e frentes em paint_main.
TWIN_WIDTH = 0.38
TWIN_DEPTH = 0.58
TWIN_SIDE = 0.03
TWIN_BACK = 0.04
TWIN_SHARES = (0.18, 0.19, 0.20, 0.21, 0.22)  # altura de cada gaveta, de cima para baixo
TWIN_RIM = 0.015  # moldura da caixa em volta das frentes
TWIN_CAVITY = 0.02  # quanto a abertura entra na caixa
TWIN_INSET = 0.002  # da face da caixa à face da frente
TWIN_PLINTH = 0.04  # do chão à borda de baixo da última frente (rodapé recuado)
TWIN_PLINTH_SETBACK = 0.01
TWIN_TOP_REVEAL = 0.004  # da moldura de cima à primeira frente
TWIN_BEVEL = 0.0015
GRIP_WIDTH = 0.12  # puxador cavado: largura na borda de cima da frente
GRIP_DEPTH = 0.022  # quanto ele desce no meio
GRIP_STEPS = 8  # segmentos da curva

# Braço do L (desk_l), no sistema do site: ARM_WIDTH a partir da borda esquerda, da
# borda de trás até ARM_LENGTH para a frente.
ARM_WIDTH = 0.50
ARM_LENGTH = 1.00

# Ordem dos encaixes no GLB (a mesma em todos os formatos).
SOCKET_ORDER = (
    "socket_monitor",
    "socket_keyboard",
    "socket_mouse",
    "socket_deskmat",
    "socket_pc",
    "socket_extra",
    "socket_chair",
)


def contract_sockets(*positions: tuple[float, float]) -> dict[str, tuple[float, float, float]]:
    """Encaixes de uma coluna da tabela do contrato, (x, z) no site na ordem de SOCKET_ORDER:
    sobre o tampo (y = DEFAULT_HEIGHT), menos o socket_chair, no chão."""
    return {
        name: (x, 0.0 if name == "socket_chair" else DEFAULT_HEIGHT, z)
        for name, (x, z) in zip(SOCKET_ORDER, positions, strict=True)
    }


@dataclass(frozen=True)
class DeskShape:
    """Formato de mesa: medidas de referência, encaixes do contrato nessas medidas e extras."""

    width: float
    depth: float
    sockets: dict[str, tuple[float, float, float]]
    drawers: bool = False  # gaveteiro sob o lado esquerdo, no lugar das pernas da esquerda
    arm: bool = False  # braço do L na borda esquerda
    twin_drawers: bool = False  # um gaveteiro sob cada ponta, no lugar de todas as pernas


# Tabela "Encaixes" do contrato das mesas: monitor, keyboard, mouse, deskmat, pc, extra, chair.
SOCKETS_120 = contract_sockets(
    (0.0, -0.12), (-0.08, 0.15), (0.28, 0.15), (0.10, 0.10), (0.45, -0.05), (-0.48, -0.12), (0.0, 0.55)
)
SOCKETS_160 = contract_sockets(
    (0.0, -0.15), (-0.08, 0.18), (0.28, 0.18), (0.10, 0.15), (0.65, -0.08), (-0.65, -0.15), (0.0, 0.60)
)
SHAPES = {
    "desk_120": DeskShape(DEFAULT_WIDTH, DEFAULT_DEPTH, SOCKETS_120),
    "desk_140": DeskShape(
        1.40,
        0.70,
        contract_sockets(
            (0.0, -0.15), (-0.08, 0.18), (0.28, 0.18), (0.10, 0.15), (0.55, -0.08), (-0.55, -0.15), (0.0, 0.60)
        ),
    ),
    "desk_160": DeskShape(1.60, 0.70, SOCKETS_160),
    "desk_120_drawers": DeskShape(DEFAULT_WIDTH, DEFAULT_DEPTH, SOCKETS_120, drawers=True),
    "desk_160_drawers": DeskShape(1.60, 0.70, SOCKETS_160, twin_drawers=True),
    "desk_l": DeskShape(
        1.60,
        0.60,
        contract_sockets(
            (0.10, -0.12), (0.02, 0.15), (0.38, 0.15), (0.20, 0.10), (0.65, -0.05), (-0.55, 0.35), (0.10, 0.55)
        ),
        arm=True,
    ),
}

# Partes de caixa da estrutura: (tamanho, centro, faces tiradas), no Blender.
Box = tuple[tuple[float, float, float], tuple[float, float, float], tuple[str, ...]]


def arm_extra_x(width: float) -> float:
    """x do socket_extra da mesa em L: o meio do braço, que tem largura fixa."""
    return -width / 2.0 + ARM_WIDTH / 2.0


def check_shapes() -> None:
    """A tabela do contrato tem de seguir as regras que socket_positions aplica às variantes."""
    for model_id, shape in SHAPES.items():
        chair_z = shape.sockets["socket_chair"][2]
        assert math.isclose(chair_z, shape.depth / 2.0 + CHAIR_GAP), f"{model_id}: socket_chair fora da regra"
        if shape.arm:
            extra_x = shape.sockets["socket_extra"][0]
            assert math.isclose(extra_x, arm_extra_x(shape.width)), f"{model_id}: socket_extra fora do meio do braço"


check_shapes()


def socket_positions(
    width: float, depth: float, height: float, shape: DeskShape = SHAPES[MODEL_ID]
) -> dict[str, tuple[float, float, float]]:
    """Encaixes da variante: a tabela do formato acompanhando as medidas. Na mesa em L, o
    socket_extra fica no meio do braço (largura fixa): escalado com a largura, sairia do tampo."""
    scale_x = width / shape.width
    scale_z = depth / shape.depth
    positions = {}
    for name, (x, _y, z) in shape.sockets.items():
        if name == "socket_chair":
            positions[name] = (round(x * scale_x, 4), 0.0, round(depth / 2.0 + CHAIR_GAP, 4))
        elif name == "socket_extra" and shape.arm:
            positions[name] = (round(arm_extra_x(width), 4), round(height, 4), round(z * scale_z, 4))
        else:
            positions[name] = (round(x * scale_x, 4), round(height, 4), round(z * scale_z, 4))
    return positions


def frame_layout(shape: DeskShape) -> Callable[[float, float, float], tuple[list[tuple[float, float]], list[Box]]]:
    """Pernas e travessas do formato."""
    if shape.twin_drawers:
        return no_frame
    return l_frame if shape.arm else drawers_frame if shape.drawers else rect_frame


def chair_clear_start(depth: float, shape: DeskShape) -> float:
    """z (site) onde começa o vão das pernas da cadeira: 0, ou a frente do gaveteiro."""
    return PEDESTAL_BACK + PEDESTAL_DEPTH - depth / 2.0 if shape.drawers else 0.0


def chair_gaps(width: float, depth: float, shape: DeskShape) -> list[float | None]:
    """Folga em x (m) entre cada perna (ou gaveteiro, na desk_160_drawers) e o vão das pernas
    da cadeira, na ordem das pernas; None para perna atrás do vão. Negativa: entra no vão."""
    chair_x = shape.sockets["socket_chair"][0] * width / shape.width
    left, right = chair_x - CHAIR_CLEAR_HALF, chair_x + CHAIR_CLEAR_HALF
    if shape.twin_drawers:
        # Os gaveteiros vão da borda de trás até z 0,27, dentro do vão em z: só x conta.
        return [max(left - x1, x0 - right) for x0, x1, _y0, _y1 in twin_bounds(width, depth)]
    legs, _aprons = frame_layout(shape)(width, depth, DEFAULT_HEIGHT - TOP_THICKNESS)
    start = chair_clear_start(depth, shape)
    half = LEG_SIZE / 2.0
    # y do Blender é -z do site: a perna está no vão se a face da frente dela passa de start.
    return [None if -y + half <= start else max(left - (x + half), (x - half) - right) for x, y in legs]


def chair_min_width(depth: float, shape: DeskShape) -> float:
    """Menor largura em que nenhuma perna entra no vão da cadeira. A folga de cada perna
    varia em linha reta com a largura (pernas e socket_chair acompanham a largura): duas
    larguras dão a reta, e o zero dela é o mínimo daquela perna."""
    narrow, wide = chair_gaps(1.0, depth, shape), chair_gaps(2.0, depth, shape)
    roots = [1.0 - a / (b - a) for a, b in zip(narrow, wide, strict=True) if a is not None and b is not None and b > a]
    return max(roots, default=0.0)


def check(width: float, depth: float, height: float, shape: DeskShape = SHAPES[MODEL_ID]) -> None:
    """Recusa medidas fora da faixa (roda antes de limpar a cena de trabalho)."""
    sk.finite_positive(width=width, depth=depth, height=height)
    if width < 0.6 or depth < 0.4 or height < 0.5:
        raise ValueError("mesa pequena demais: mínimo 0,6 x 0,4 m com tampo a 0,5 m")
    if width > 3.0 or depth > 1.5 or height > 1.3:
        raise ValueError("mesa grande demais: máximo 3,0 x 1,5 m com tampo a 1,3 m")
    if shape.drawers and (width < 0.9 or depth < PEDESTAL_BACK + PEDESTAL_DEPTH + 0.04):
        raise ValueError("mesa com gaveteiro: mínimo 0,9 x 0,57 m")
    if shape.twin_drawers and depth < TWIN_BACK + TWIN_DEPTH + 0.02:
        raise ValueError("mesa com dois gaveteiros: mínimo de 0,64 m de profundidade")
    if shape.arm and depth > ARM_LENGTH - 0.2:
        limit = f"{ARM_LENGTH - 0.2:.2f}".replace(".", ",")
        raise ValueError(f"mesa em L: no máximo {limit} m de profundidade")
    if any(gap is not None and gap < 0.0 for gap in chair_gaps(width, depth, shape)):
        centimeters = math.ceil(round(chair_min_width(depth, shape) * 100.0, 6))  # 0,85 * 100 não é exato
        minimum = f"{centimeters / 100.0:.2f}".replace(".", ",")
        raise ValueError(f"as pernas entram no vão da cadeira: mínimo de {minimum} m de largura")


def leg_offsets(width: float, depth: float) -> tuple[float, float]:
    """Centro das pernas a partir do centro do tampo retangular, em x e y."""
    return width / 2.0 - LEG_INSET - LEG_SIZE / 2.0, depth / 2.0 - LEG_INSET - LEG_SIZE / 2.0


def apron_x(y: float, x0: float, x1: float, apron_z: float, drop: tuple[str, ...]) -> Box:
    """Travessa ao longo de x, de x0 a x1, centrada em y."""
    return (x1 - x0, APRON_THICKNESS, APRON_HEIGHT), ((x0 + x1) / 2.0, y, apron_z), drop


def apron_y(x: float, y0: float, y1: float, apron_z: float, drop: tuple[str, ...]) -> Box:
    """Travessa ao longo de y, de y0 a y1, centrada em x."""
    return (APRON_THICKNESS, y1 - y0, APRON_HEIGHT), (x, (y0 + y1) / 2.0, apron_z), drop


def rect_frame(width: float, depth: float, under: float) -> tuple[list[tuple[float, float]], list[Box]]:
    """Quatro pernas nos cantos e uma travessa em cada lado (desk_120, desk_140, desk_160)."""
    leg_x, leg_y = leg_offsets(width, depth)
    legs = [(sx * leg_x, sy * leg_y) for sx in (-1.0, 1.0) for sy in (-1.0, 1.0)]
    apron_z = under - APRON_HEIGHT / 2.0
    span_x = width - 2.0 * (LEG_INSET + LEG_SIZE) + 2.0 * APRON_TUCK
    span_y = depth - 2.0 * (LEG_INSET + LEG_SIZE) + 2.0 * APRON_TUCK
    aprons: list[Box] = [
        (
            (span_x, APRON_THICKNESS, APRON_HEIGHT),
            (0.0, sy * (depth / 2.0 - LEG_INSET - APRON_THICKNESS / 2.0), apron_z),
            ("+z", "+x", "-x"),
        )
        for sy in (-1.0, 1.0)
    ]
    aprons += [
        (
            (APRON_THICKNESS, span_y, APRON_HEIGHT),
            (sx * (width / 2.0 - LEG_INSET - APRON_THICKNESS / 2.0), 0.0, apron_z),
            ("+z", "+y", "-y"),
        )
        for sx in (-1.0, 1.0)
    ]
    return legs, aprons


def pedestal_bounds(width: float, depth: float) -> tuple[float, float, float, float]:
    """Caixa do gaveteiro no Blender: x0, x1 (esquerda, direita) e y0, y1 (frente, trás)."""
    x0 = -width / 2.0 + PEDESTAL_SIDE
    back = depth / 2.0 - PEDESTAL_BACK
    return x0, x0 + PEDESTAL_WIDTH, back - PEDESTAL_DEPTH, back


def drawers_frame(width: float, depth: float, under: float) -> tuple[list[tuple[float, float]], list[Box]]:
    """Pernas e travessas só à direita do gaveteiro, que apoia o lado esquerdo do tampo.
    A travessa de trás entra APRON_TUCK no gaveteiro; a da frente termina no alinhamento da
    lateral direita dele, 2 cm à frente dele."""
    leg_x, leg_y = leg_offsets(width, depth)
    legs = [(leg_x, sy * leg_y) for sy in (-1.0, 1.0)]
    apron_z = under - APRON_HEIGHT / 2.0
    _x0, pedestal_right, _y0, _y1 = pedestal_bounds(width, depth)
    leg_inner = leg_x - LEG_SIZE / 2.0 + APRON_TUCK
    edge_y = depth / 2.0 - LEG_INSET - APRON_THICKNESS / 2.0
    aprons = [
        apron_x(-edge_y, pedestal_right, leg_inner, apron_z, ("+z", "+x")),
        apron_x(edge_y, pedestal_right - APRON_TUCK, leg_inner, apron_z, ("+z", "+x", "-x")),
        apron_y(
            width / 2.0 - LEG_INSET - APRON_THICKNESS / 2.0,
            -leg_y + LEG_SIZE / 2.0 - APRON_TUCK,
            leg_y - LEG_SIZE / 2.0 + APRON_TUCK,
            apron_z,
            ("+z", "+y", "-y"),
        ),
    ]
    return legs, aprons


def no_frame(_width: float, _depth: float, _under: float) -> tuple[list[tuple[float, float]], list[Box]]:
    """Sem pernas nem travessas: os dois gaveteiros apoiam o tampo (desk_160_drawers)."""
    return [], []


def twin_bounds(width: float, depth: float) -> list[tuple[float, float, float, float]]:
    """Caixas dos dois gaveteiros no Blender, o da esquerda primeiro: x0, x1 (esquerda,
    direita) e y0, y1 (frente, trás)."""
    back = depth / 2.0 - TWIN_BACK
    outer = width / 2.0 - TWIN_SIDE
    inner = outer - TWIN_WIDTH
    return [(-outer, -inner, back - TWIN_DEPTH, back), (inner, outer, back - TWIN_DEPTH, back)]


def grip_outline(width: float, height: float) -> list[tuple[float, float]]:
    """Contorno da frente (x, z do Blender, em volta do centro) com o puxador cavado: a borda
    de cima desce em curva no meio, GRIP_DEPTH no fundo, ao longo de GRIP_WIDTH."""
    half_w, half_h, half_grip = width / 2.0, height / 2.0, GRIP_WIDTH / 2.0
    grip = [
        (half_grip - GRIP_WIDTH * step / GRIP_STEPS, half_h - GRIP_DEPTH * math.sin(math.pi * step / GRIP_STEPS))
        for step in range(GRIP_STEPS + 1)
    ]
    return [(-half_w, -half_h), (half_w, -half_h), (half_w, half_h), *grip, (-half_w, half_h)]


def build_twin_drawers(
    scene: bpy.types.Scene, model_id: str, width: float, depth: float, under: float, paint
) -> bpy.types.Object:
    """Os dois gaveteiros: caixa com a frente aberta numa moldura (TWIN_RIM), rodapé recuado
    e cinco frentes com o puxador cavado, tudo paint_main e dentro de twin_bounds."""
    unit = sk.MeshBuilder()
    usable = under - TWIN_RIM - TWIN_TOP_REVEAL - TWIN_PLINTH - DRAWER_GAP * (len(TWIN_SHARES) - 1)
    front_t = TWIN_CAVITY - TWIN_INSET
    for x0, x1, y0, y1 in twin_bounds(width, depth):
        center_x = (x0 + x1) / 2.0
        unit.open_box(
            (x1 - x0, y1 - y0, under),
            (center_x, (y0 + y1) / 2.0, under / 2.0),
            paint,
            paint,
            side="-y",
            rim=TWIN_RIM,
            wall=y1 - y0 - TWIN_CAVITY,
            bevel=LEG_BEVEL,
        )
        inner_w = x1 - x0 - 2.0 * TWIN_RIM
        plinth_h = TWIN_PLINTH - DRAWER_GAP - TWIN_RIM
        plinth_t = TWIN_CAVITY - TWIN_PLINTH_SETBACK
        unit.box(
            (inner_w, plinth_t, plinth_h),
            (center_x, y0 + TWIN_PLINTH_SETBACK + plinth_t / 2.0, TWIN_RIM + plinth_h / 2.0),
            paint,
            drop=("+y", "+x", "-x", "-z"),
        )
        top = under - TWIN_RIM - TWIN_TOP_REVEAL
        for share in TWIN_SHARES:
            height = usable * share
            unit.prism(
                grip_outline(inner_w - 2.0 * DRAWER_GAP, height),
                front_t,
                (center_x, y0 + TWIN_INSET + front_t / 2.0, top - height / 2.0),
                paint,
                axis="y",
                bevel=TWIN_BEVEL,
                drop=("+y",),
            )
            top -= height + DRAWER_GAP
    return unit.to_object(f"{model_id}_drawers", scene)


def arm_outline(width: float, depth: float) -> list[tuple[float, float]]:
    """Contorno do tampo em L (x, y do Blender), no sentido anti-horário visto de cima."""
    left, right = -width / 2.0, width / 2.0
    back, front = depth / 2.0, -depth / 2.0
    arm_right, arm_front = left + ARM_WIDTH, back - ARM_LENGTH
    return [(left, arm_front), (arm_right, arm_front), (arm_right, front), (right, front), (right, back), (left, back)]


def l_frame(width: float, depth: float, under: float) -> tuple[list[tuple[float, float]], list[Box]]:
    """Cinco pernas (as duas da direita, a de trás à esquerda e as duas da ponta do braço) e
    uma travessa em cada lado do L. No canto de dentro, a travessa da frente vai até a face
    de dentro da travessa do braço, que começa na face da frente dela."""
    left, right = -width / 2.0, width / 2.0
    back, front = depth / 2.0, -depth / 2.0
    arm_right, arm_front = left + ARM_WIDTH, back - ARM_LENGTH
    edge = LEG_INSET + LEG_SIZE / 2.0  # da borda até o centro da perna
    rail = LEG_INSET + APRON_THICKNESS / 2.0  # da borda até o centro da travessa
    inner = LEG_INSET + LEG_SIZE - APRON_TUCK  # da borda até onde a travessa começa
    legs = [
        (left + edge, back - edge),
        (left + edge, arm_front + edge),
        (arm_right - edge, arm_front + edge),
        (right - edge, front + edge),
        (right - edge, back - edge),
    ]
    apron_z = under - APRON_HEIGHT / 2.0
    corner_x = arm_right - LEG_INSET - APRON_THICKNESS  # face de dentro da travessa do braço
    corner_y = front + LEG_INSET  # face da frente da travessa da frente
    aprons = [
        apron_x(back - rail, left + inner, right - inner, apron_z, ("+z", "+x", "-x")),
        apron_y(right - rail, front + inner, back - inner, apron_z, ("+z", "+y", "-y")),
        apron_x(front + rail, corner_x, right - inner, apron_z, ("+z", "+x")),
        apron_y(arm_right - rail, arm_front + inner, corner_y, apron_z, ("+z", "+y", "-y")),
        apron_x(arm_front + rail, left + inner, arm_right - inner, apron_z, ("+z", "+x", "-x")),
        apron_y(left + rail, arm_front + inner, back - inner, apron_z, ("+z", "+y", "-y")),
    ]
    return legs, aprons


def build_drawers(
    scene: bpy.types.Scene, model_id: str, width: float, depth: float, under: float, paint, wood
) -> bpy.types.Object:
    """Gaveteiro: caixa paint_main do chão ao tampo, três frentes na madeira do tampo com um
    puxador cada. Frentes e puxadores ficam dentro da caixa do contrato (pedestal_bounds)."""
    handle = sk.material(f"{model_id}_handle", "neutral_gray", roughness=0.6, metallic=0.2)
    x0, x1, y0, y1 = pedestal_bounds(width, depth)
    handle_w, handle_d, handle_h = HANDLE_SIZE
    face = y0 + handle_d + DRAWER_FRONT  # face da frente da caixa (y cresce para trás)
    unit = sk.MeshBuilder()
    unit.box(
        (x1 - x0, y1 - face, under),
        ((x0 + x1) / 2.0, (face + y1) / 2.0, under / 2.0),
        paint,
        bevel=LEG_BEVEL,
        bevel_edges="vertical",
        drop=("+z", "-z"),
    )
    usable = under - TOP_REVEAL - PLINTH - DRAWER_GAP * (len(DRAWER_SHARES) - 1)
    top = under - TOP_REVEAL
    for share in DRAWER_SHARES:
        height = usable * share
        center_z = top - height / 2.0
        unit.box(
            (x1 - x0 - 2.0 * DRAWER_GAP, DRAWER_FRONT, height),
            ((x0 + x1) / 2.0, face - DRAWER_FRONT / 2.0, center_z),
            wood,
            bevel=DRAWER_BEVEL,
            drop=("+y",),
        )
        unit.box(
            (handle_w, handle_d, handle_h),
            ((x0 + x1) / 2.0, y0 + handle_d / 2.0, top - HANDLE_DROP),
            handle,
            drop=("+y",),
        )
        top -= height + DRAWER_GAP
    return unit.to_object(f"{model_id}_drawers", scene)


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    width: float = DEFAULT_WIDTH,
    depth: float = DEFAULT_DEPTH,
    height: float = DEFAULT_HEIGHT,
    top_color: str = DEFAULT_TOP_COLOR,
    color: str = DEFAULT_FRAME_COLOR,
    shape: DeskShape = SHAPES[MODEL_ID],
) -> list[bpy.types.Object]:
    """Cria tampo, estrutura e encaixes na cena de trabalho e devolve os objetos do modelo."""
    check(width, depth, height, shape)

    wood = sk.material(f"{model_id}_wood", top_color, roughness=0.7, metallic=0.0)
    paint = sk.paint_main(color, roughness=0.6, metallic=0.1)

    # Tampo: chanfro leve em todas as arestas.
    top = sk.MeshBuilder()
    if shape.arm:
        center = (0.0, 0.0, height - TOP_THICKNESS / 2.0)
        top.prism(arm_outline(width, depth), TOP_THICKNESS, center, wood, axis="z", bevel=TOP_BEVEL)
    else:
        top.box((width, depth, TOP_THICKNESS), (0.0, 0.0, height - TOP_THICKNESS / 2.0), wood, bevel=TOP_BEVEL)
    objects = [top.to_object(f"{model_id}_top", scene)]

    # Estrutura: pernas quadradas com cantos chanfrados e travessas sob o tampo.
    # Faces encostadas no tampo ou dentro das pernas ficam de fora (não aparecem).
    under = height - TOP_THICKNESS
    legs, aprons = frame_layout(shape)(width, depth, under)
    if legs or aprons:
        frame = sk.MeshBuilder()
        for x, y in legs:
            frame.box(
                (LEG_SIZE, LEG_SIZE, under),
                (x, y, under / 2.0),
                paint,
                bevel=LEG_BEVEL,
                bevel_edges="vertical",
                drop=("+z",),
            )
        for size, center, drop in aprons:
            frame.box(size, center, paint, drop=drop)
        objects.append(frame.to_object(f"{model_id}_frame", scene))
    if shape.drawers:
        objects.append(build_drawers(scene, model_id, width, depth, under, paint, wood))
    if shape.twin_drawers:
        objects.append(build_twin_drawers(scene, model_id, width, depth, under, paint))

    for name, position in socket_positions(width, depth, height, shape).items():
        objects.append(sk.socket(name, position, scene))
    return objects


def shape_check(shape: DeskShape) -> Callable[[float, float, float], None]:
    """check com o formato fixo (sk.run passa só os parâmetros da linha de comando)."""

    def check_shape(width: float, depth: float, height: float) -> None:
        check(width, depth, height, shape)

    return check_shape


def make_parser(spec: sk.ModelSpec = MODEL, shape: DeskShape = SHAPES[MODEL_ID]) -> sk.ArgumentParser:
    """Parâmetros da mesa (os nomes são os argumentos de build). Os formatos com script
    próprio mudam o id (spec) e os padrões de largura e profundidade."""
    parser = sk.base_parser(
        spec,
        f"Mesa paramétrica do Setupscape ({spec.model_id})",
        color=DEFAULT_FRAME_COLOR,
        color_flags=("--color", "--frame-color"),
    )
    parser.add_argument("--width", type=float, default=shape.width, help="largura em metros (eixo x do site)")
    parser.add_argument("--depth", type=float, default=shape.depth, help="profundidade em metros (eixo z do site)")
    parser.add_argument("--height", type=float, default=DEFAULT_HEIGHT, help="altura do tampo em metros")
    parser.add_argument(
        "--top-color", default=DEFAULT_TOP_COLOR, type=sk.color_arg, help="nome da paleta ou hex do tampo"
    )
    return parser


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica a mesa. Devolve None quando só a ajuda (--help) foi pedida."""
    return sk.run(MODEL, make_parser(), shape_check(SHAPES[MODEL_ID]), build, argv)


def desk_entry(model_id: str) -> tuple[Callable[..., list[bpy.types.Object]], Callable[..., dict | None]]:
    """build e main do script de um formato (desk_140.py, desk_l.py, ...): o mesmo desenho,
    com o id, as medidas e os encaixes do formato em SHAPES e os scale_axes da desk_120."""
    if model_id not in SHAPES:
        raise ValueError(f"formato de mesa desconhecido: {model_id!r} (use {', '.join(SHAPES)})")
    shape = SHAPES[model_id]
    spec = sk.ModelSpec(model_id, MODEL.category, scale_axes=MODEL.scale_axes)

    def build_shape(
        scene: bpy.types.Scene,
        model_id: str = model_id,
        width: float = shape.width,
        depth: float = shape.depth,
        **params: object,
    ) -> list[bpy.types.Object]:
        return build(scene, model_id=model_id, width=width, depth=depth, shape=shape, **params)

    def main_shape(argv: Sequence[str] | None = None) -> dict | None:
        return sk.run(spec, make_parser(spec, shape), shape_check(shape), build_shape, argv)

    return build_shape, main_shape


if __name__ == "__main__":
    main()
