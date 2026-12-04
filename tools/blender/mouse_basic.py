"""mouse_basic: mouse gamer paramétrico do Setupscape.

Padrão: 0,125 m de comprimento (eixo z do site), 0,065 m de largura (x) e 0,04 m de
altura (y). Casco liso em paint_main, que o site recolore, com a corcova um pouco
para trás (onde fica a palma). Os botões aparecem só por sulcos escuros
(<id>_dark): um no meio, que separa o botão esquerdo do direito, e um atravessado,
que separa os botões da área da palma. Roda de rolagem em <id>_wheel (acento, como
as faixas de luz do gabinete e da GPU) num rebaixo escuro, dois botões laterais
escuros do lado do polegar (-X) e uma saia escura na base, que descola o casco da mesa.

Orientação: os botões e a roda apontam para -Z do site (+Y no Blender, para o
monitor); a palma fica para +Z do site (-Y no Blender, para quem senta), como um
mouse em uso no socket_mouse da mesa. Botões laterais do lado -X (polegar de quem
usa a mão direita). Origem no centro da base, apoiada na mesa.

Escala no site: scale_axes ["x", "y", "z"]. O casco é uma forma lisa, então esticar
qualquer eixo continua limpo; de 0,85 a 1,15 a roda (um cilindro) mal fica oval.

Executar: veja tools/blender/README.md. Exemplo de variante:
    blender --background --factory-startup --python tools/blender/mouse_basic.py -- --id mouse_small --length 0.115 --width 0.06
"""

from __future__ import annotations

import importlib
import math
import os
import sys
from collections.abc import Callable, Sequence

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

MODEL_ID = "mouse_basic"
# Prévia mais de cima que a padrão, para mostrar sulcos e roda (o mouse fica abaixo dos olhos).
MODEL = sk.ModelSpec(MODEL_ID, "mouse", scale_axes=("x", "y", "z"), preview_view=(0.8, -1.1, 1.6))

DEFAULT_LENGTH = 0.125
DEFAULT_WIDTH = 0.065
DEFAULT_HEIGHT = 0.04
DEFAULT_COLOR = "body_light"

# Forma do casco. s vai de -1 (fim da palma, -Y) a +1 (ponta dos botões, +Y);
# theta vai de 0 (base do lado +X) a pi (base do lado -X), passando pelo topo.
OUTLINE_EXPONENT = 2.4  # contorno visto de cima: superelipse (maior = mais retangular)
OUTLINE_TAPER = 0.1  # mais largo atrás que na frente
HUMP_AT = -0.25  # s da corcova (um pouco para trás)
HUMP_BACK_EXPONENT = 2.4  # queda até o fim da palma
HUMP_FRONT_EXPONENT = 1.8  # descida até a ponta dos botões
SECTION_EXPONENT = 2.6  # seção transversal: superelipse (laterais quase retas)
ROWS = 18  # estações ao longo do comprimento
COLUMNS = 20  # divisões da seção, de um lado ao outro (menos deixa a silhueta facetada)

# Saia escura na base.
SKIRT = 0.003  # altura
SKIRT_INSET = 0.985  # contorno da saia em relação ao do casco (fica por dentro)

# Sulcos e detalhes, desenhados sobre o casco (afastados DETAIL_PROUD da superfície).
DETAIL_PROUD = 0.0004
SEAM_HALF = 0.0008  # meia largura dos sulcos
BUTTONS_END = 0.2  # s onde terminam os botões (sulco atravessado)
SEAM_SIDE_ANGLE = 0.45  # o sulco atravessado desce até esse ângulo (rad) da base
NOSE_END = 0.96  # o sulco do meio para pouco antes da ponta
WHEEL_AT = 0.52  # s do centro da roda
WHEEL_RADIUS = 0.0095
WHEEL_WIDTH = 0.0065
WHEEL_PROUD = 0.0025  # quanto a roda passa do casco
WHEEL_SLOT = (0.0062, 0.0135)  # meia largura (x) e meio comprimento (y) do rebaixo
SIDE_BUTTONS = ((0.02, 0.2), (0.24, 0.42))  # faixas de s dos botões laterais
SIDE_BUTTON_HEIGHT = (0.4, 0.62)  # faixa de altura relativa na lateral


def check(length: float, width: float, height: float) -> None:
    """Recusa medidas fora da faixa (roda antes de limpar a cena de trabalho)."""
    sk.finite_positive(length=length, width=width, height=height)
    if not 0.09 <= length <= 0.16 or not 0.05 <= width <= 0.09 or not 0.03 <= height <= 0.055:
        raise ValueError("mouse fora de 0,09 a 0,16 m de comprimento, 0,05 a 0,09 de largura e 0,03 a 0,055 de altura")


def shell_shape(length: float, width: float, height: float) -> Callable[[float, float, float], Vector]:
    """Ponto do casco em (s, theta), afastado `proud` da superfície (para sulcos e detalhes)."""
    samples = [i / 200.0 - 1.0 for i in range(401)]

    def outline(s: float) -> float:
        rounded = max(0.0, 1.0 - abs(s) ** OUTLINE_EXPONENT) ** (1.0 / OUTLINE_EXPONENT)
        return rounded * (1.0 - OUTLINE_TAPER * s)

    widest = max(outline(s) for s in samples)

    def hump(s: float) -> float:
        if s >= HUMP_AT:
            t, k = (s - HUMP_AT) / (1.0 - HUMP_AT), HUMP_FRONT_EXPONENT
        else:
            t, k = (HUMP_AT - s) / (1.0 + HUMP_AT), HUMP_BACK_EXPONENT
        return max(0.0, 1.0 - t**k) ** (1.0 / k)

    def point(s: float, theta: float, proud: float = 0.0) -> Vector:
        half_w = width / 2.0 * outline(s) / widest + proud
        rise = (height - SKIRT) * hump(s) + proud
        c, n = math.cos(theta), 2.0 / SECTION_EXPONENT
        x = half_w * math.copysign(abs(c) ** n, c)
        z = SKIRT + rise * abs(math.sin(theta)) ** n
        return Vector((x, s * length / 2.0, z))

    return point


def theta_for_x(point: Callable[..., Vector], s: float, x: float) -> float:
    """theta (lado +X) em que o casco passa por x, na estação s (inverte a superelipse)."""
    half_w = point(s, 0.0).x
    ratio = min(1.0, abs(x) / half_w) if half_w > 0.0 else 1.0
    return math.acos(ratio ** (SECTION_EXPONENT / 2.0))


def patch(
    builder: sk.MeshBuilder,
    point: Callable[..., Vector],
    s_range: tuple[float, float],
    theta_range: Callable[[float], tuple[float, float]],
    mat: bpy.types.Material,
    rows: int = 2,
    columns: int = 1,
) -> None:
    """Faixa do casco (sulco, rebaixo, botão) afastada DETAIL_PROUD, com normais para fora.

    As fileiras vão da frente para trás (s decrescente) e os pontos de +X para -X,
    a mesma ordem do casco, para as normais saírem para fora.
    """
    s_front, s_back = max(s_range), min(s_range)
    grid = []
    for i in range(rows):
        s = s_front + (s_back - s_front) * i / (rows - 1)
        low, high = theta_range(s)
        grid.append([point(s, low + (high - low) * j / columns, DETAIL_PROUD) for j in range(columns + 1)])
    builder.grid(grid, mat)


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    length: float = DEFAULT_LENGTH,
    width: float = DEFAULT_WIDTH,
    height: float = DEFAULT_HEIGHT,
    color: str = DEFAULT_COLOR,
) -> list[bpy.types.Object]:
    """Cria casco, saia, sulcos, roda e botões laterais e devolve os objetos do modelo."""
    check(length, width, height)
    paint = sk.paint_main(color, roughness=0.6, metallic=0.1)
    dark = sk.material(f"{model_id}_dark", "screen_off", roughness=0.8, metallic=0.0)
    wheel_mat = sk.material(f"{model_id}_wheel", "accent", roughness=0.6, metallic=0.0)
    point = shell_shape(length, width, height)

    # Estações mais juntas nas pontas, onde a curva é mais fechada. Da frente para trás.
    stations = [math.cos(math.pi * i / ROWS) for i in range(ROWS + 1)]
    thetas = [math.pi * j / COLUMNS for j in range(COLUMNS + 1)]
    body = sk.MeshBuilder()
    body.grid([[point(s, theta) for theta in thetas] for s in stations], paint)

    # Saia: contorno da base do casco, um pouco por dentro, da mesa até dentro do casco.
    # Sentido horário visto de cima (frente pelo lado +X, volta pelo lado -X): normais para fora.
    loop = [point(s, 0.0) for s in stations[:-1]] + [point(s, math.pi) for s in reversed(stations[1:])]
    skirt_top = [Vector((p.x * SKIRT_INSET, p.y * SKIRT_INSET, SKIRT + 0.0005)) for p in loop]
    skirt_bottom = [Vector((p.x, p.y, 0.0)) for p in skirt_top]
    body.grid([skirt_top, skirt_bottom], dark, wrap_points=True)

    # Sulco atravessado (fim dos botões) e sulco do meio, interrompido pelo rebaixo da roda.
    seam_ds = SEAM_HALF / (length / 2.0)
    patch(
        body,
        point,
        (BUTTONS_END + seam_ds, BUTTONS_END - seam_ds),
        lambda s: (SEAM_SIDE_ANGLE, math.pi - SEAM_SIDE_ANGLE),
        dark,
        columns=12,
    )

    def center_strip(half: float) -> Callable[[float], tuple[float, float]]:
        def span(s: float) -> tuple[float, float]:
            theta = theta_for_x(point, s, half)
            return theta, math.pi - theta

        return span

    slot_half_x, slot_half_y = WHEEL_SLOT
    slot_ds = slot_half_y / (length / 2.0)
    patch(body, point, (BUTTONS_END + seam_ds, WHEEL_AT - slot_ds), center_strip(SEAM_HALF), dark, rows=3)
    patch(body, point, (WHEEL_AT + slot_ds, NOSE_END), center_strip(SEAM_HALF), dark, rows=4)
    patch(body, point, (WHEEL_AT - slot_ds, WHEEL_AT + slot_ds), center_strip(slot_half_x), dark, rows=3, columns=2)

    # Botões laterais do lado do polegar (-X): faixas escuras na lateral.
    low, high = SIDE_BUTTON_HEIGHT
    side_span = (
        math.pi - math.asin(high ** (SECTION_EXPONENT / 2.0)),
        math.pi - math.asin(low ** (SECTION_EXPONENT / 2.0)),
    )
    for s_range in SIDE_BUTTONS:
        patch(body, point, s_range, lambda s: side_span, dark, rows=3, columns=2)

    # Roda de rolagem: cilindro em X, passando WHEEL_PROUD do topo do casco.
    top = point(WHEEL_AT, math.pi / 2.0)
    body.cylinder(
        WHEEL_RADIUS,
        WHEEL_WIDTH,
        (0.0, top.y, top.z + WHEEL_PROUD - WHEEL_RADIUS),
        wheel_mat,
        segments=16,
        axis="x",
    )
    return [body.to_object(f"{model_id}_body", scene)]


def make_parser() -> sk.ArgumentParser:
    """Parâmetros do mouse (os nomes são os argumentos de build)."""
    parser = sk.base_parser(MODEL, "Mouse gamer paramétrico do Setupscape", color=DEFAULT_COLOR)
    parser.add_argument("--length", type=float, default=DEFAULT_LENGTH, help="comprimento em metros (eixo z do site)")
    parser.add_argument("--width", type=float, default=DEFAULT_WIDTH, help="largura em metros (eixo x do site)")
    parser.add_argument("--height", type=float, default=DEFAULT_HEIGHT, help="altura em metros")
    return parser


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica o mouse. Devolve None quando só a ajuda (--help) foi pedida."""
    return sk.run(MODEL, make_parser(), check, build, argv)


if __name__ == "__main__":
    main()
