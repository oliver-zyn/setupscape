"""headset_basic: headset gamer paramétrico do Setupscape, em repouso sobre a mesa.

Padrão: 0,19 m de largura (eixo x do site, de uma concha à outra), 0,20 m de altura
e conchas de 0,09 m de diâmetro. Fica em pé, apoiado na borda de baixo das duas
conchas, com o arco para cima, como se estivesse numa cabeça invisível (sem suporte).

Materiais: conchas e arco em paint_main, que o site recolore; almofadas das conchas
e do arco em <id>_cushion (escuras); hastes de regulagem em <id>_metal (cinza
neutro); anel de luz no lado de fora das conchas em <id>_light (acento).

Parte: o microfone (haste e cápsula) é o objeto part_mic, na concha +X, que o site
pode esconder para headset sem microfone (no catálogo, specs.microfone).

Orientação: as conchas ficam nos lados -X e +X; quem usa o headset olharia para +Z
do site (-Y no Blender, para quem senta à mesa), e o microfone (concha esquerda de
quem usa, +X) aponta para +Z do site. Origem no centro da base, entre as conchas,
na mesa (vai no socket_extra).

Escala no site: scale_axes ["x"] (headset mais largo ou mais estreito). As conchas
são redondas no plano y-z do site, então y e z só com escala uniforme.

Executar: veja tools/blender/README.md. Exemplo de variante:
    blender --background --factory-startup --python tools/blender/headset_basic.py -- --id headset_white --color body_light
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

MODEL_ID = "headset_basic"
MODEL = sk.ModelSpec(MODEL_ID, "headset", scale_axes=("x",))

DEFAULT_WIDTH = 0.19
DEFAULT_HEIGHT = 0.20
DEFAULT_COLOR = "body_dark"

# Conchas. Perfis (r, z) em volta do eixo da concha, z medido da face da almofada
# (virada para a cabeça) para fora; normais à direita de quem percorre o perfil.
CUP_RADIUS = 0.045  # raio da casca, que apoia na mesa
CUP_SEGMENTS = 20
CUSHION_PROFILE = [  # do centro do tecido até a borda, subindo para dentro da casca
    (0.0, 0.007),
    (0.02, 0.005),
    (0.03, 0.0),
    (0.038, 0.001),
    (0.043, 0.008),
    (0.042, 0.021),
]
SHELL_PROFILE = [  # fundo (fecha a fresta com a almofada), lateral e face de fora até o centro
    (0.036, 0.019),
    (0.044, 0.019),
    (0.045, 0.02),
    (0.045, 0.034),
    (0.041, 0.0435),
    (0.032, 0.0465),
    (0.0, 0.0465),
]
CUP_DEPTH = SHELL_PROFILE[-1][1]  # da face da almofada até a face de fora
LIGHT_RING = (0.022, 0.026)  # anel de luz na face de fora (raios)
DETAIL_PROUD = 0.0004

# Arco: seção (largura em y, espessura radial e chanfro) e almofada por baixo.
BAND_WIDTH = 0.03
BAND_THICKNESS = 0.01
BAND_BEVEL = 0.002
BAND_SEGMENTS = 16
PAD_WIDTH = 0.024
PAD_THICKNESS = 0.007
PAD_ANGLES = (35.0, 145.0)  # trecho do arco com almofada, a partir de +X
PAD_SEGMENTS = 6

# Hastes de regulagem entre o arco e as conchas.
SLIDER_SIZE = (0.012, 0.022)  # x e y
SLIDER_TUCK = 0.005  # quanto a haste entra na casca e no arco
SLIDER_BEVEL = 0.0015

# Microfone (part_mic): haste da frente da concha +X até a cápsula, para -Y.
MIC_START = (0.033, -0.03, -0.017)  # (a partir da face da almofada, y, z a partir do centro da concha)
MIC_END = (0.013, -0.108, -0.025)
MIC_RADIUS = 0.003
MIC_CAPSULE = 0.0065
MIC_SEGMENTS = 8


def check(width: float, height: float) -> None:
    """Recusa medidas fora da faixa (roda antes de limpar a cena de trabalho)."""
    sk.finite_positive(width=width, height=height)
    if not 0.15 <= width <= 0.24:
        raise ValueError("largura fora de 0,15 a 0,24 m")
    if not 0.17 <= height <= 0.26:
        raise ValueError("altura fora de 0,17 a 0,26 m")


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    width: float = DEFAULT_WIDTH,
    height: float = DEFAULT_HEIGHT,
    color: str = DEFAULT_COLOR,
) -> list[bpy.types.Object]:
    """Cria conchas, arco, hastes e microfone e devolve os objetos do modelo."""
    check(width, height)
    paint = sk.paint_main(color, roughness=0.6, metallic=0.1)
    cushion = sk.material(f"{model_id}_cushion", "screen_off", roughness=0.9, metallic=0.0)
    metal = sk.material(f"{model_id}_metal", "neutral_gray", roughness=0.6, metallic=0.2)
    light = sk.material(f"{model_id}_light", "accent", roughness=0.6, metallic=0.0)

    cushion_face = width / 2.0 - CUP_DEPTH  # x da face da almofada
    band_radius = cushion_face + (CUP_DEPTH + SHELL_PROFILE[0][1]) / 2.0  # haste no meio da casca
    band_center_z = height - band_radius - BAND_THICKNESS / 2.0
    cup_top = 2.0 * CUP_RADIUS

    body = sk.MeshBuilder()
    # Conchas: o eixo local Z da concha aponta para fora (+X ou -X).
    for side in (-1.0, 1.0):
        cup = Matrix.Translation((side * cushion_face, 0.0, CUP_RADIUS)) @ Matrix.Rotation(side * math.pi / 2.0, 4, "Y")
        with body.transformed(cup):
            body.lathe(CUSHION_PROFILE, (0.0, 0.0, 0.0), cushion, segments=CUP_SEGMENTS)
            body.lathe(SHELL_PROFILE, (0.0, 0.0, 0.0), paint, segments=CUP_SEGMENTS)
            ring_inner, ring_outer = LIGHT_RING
            ring_z = CUP_DEPTH + DETAIL_PROUD
            body.lathe([(ring_outer, ring_z), (ring_inner, ring_z)], (0.0, 0.0, 0.0), light, segments=CUP_SEGMENTS)

    # Arco: meia volta em torno do eixo Y, de +X por cima até -X. Seção fechada com
    # chanfro, em sentido anti-horário no plano (r, y) para as normais saírem para fora.
    r_in, r_out = band_radius - BAND_THICKNESS / 2.0, band_radius + BAND_THICKNESS / 2.0
    half, bevel = BAND_WIDTH / 2.0, BAND_BEVEL
    band_section = [
        (r_in + bevel, -half),
        (r_out - bevel, -half),
        (r_out, -half + bevel),
        (r_out, half - bevel),
        (r_out - bevel, half),
        (r_in + bevel, half),
        (r_in, half - bevel),
        (r_in, -half + bevel),
    ]
    arch = Matrix.Translation((0.0, 0.0, band_center_z)) @ Matrix.Rotation(math.pi / 2.0, 4, "X")
    with body.transformed(arch):
        body.lathe(band_section, (0.0, 0.0, 0.0), paint, segments=BAND_SEGMENTS, angle=180.0, closed=True)
    # Almofada do arco, por baixo, no trecho de cima.
    pad_in, pad_out = r_in - PAD_THICKNESS, r_in + 0.001
    pad_half = PAD_WIDTH / 2.0
    pad_section = [
        (pad_in + 0.003, -pad_half),
        (pad_out, -pad_half),
        (pad_out, pad_half),
        (pad_in + 0.003, pad_half),
        (pad_in, pad_half - 0.004),
        (pad_in, -pad_half + 0.004),
    ]
    start, end = PAD_ANGLES
    with body.transformed(arch @ Matrix.Rotation(math.radians(start), 4, "Z")):
        body.lathe(pad_section, (0.0, 0.0, 0.0), cushion, segments=PAD_SEGMENTS, angle=end - start, closed=True)

    # Hastes de regulagem: da casca até a ponta do arco (pontas escondidas ficam de fora).
    slider_x, slider_y = SLIDER_SIZE
    slider_bottom = cup_top - SLIDER_TUCK
    slider_top = band_center_z + SLIDER_TUCK
    for side in (-1.0, 1.0):
        body.box(
            (slider_x, slider_y, slider_top - slider_bottom),
            (side * band_radius, 0.0, (slider_top + slider_bottom) / 2.0),
            metal,
            bevel=SLIDER_BEVEL,
            bevel_edges="vertical",
            drop=("+z", "-z"),
        )
    objects = [body.to_object(f"{model_id}_body", scene)]

    # Microfone na concha +X: haste (pontas escondidas na casca e na cápsula) e cápsula.
    def mic_point(local: Sequence[float]) -> Vector:
        a, y, z = local
        return Vector((cushion_face + a, y, CUP_RADIUS + z))

    start_point, end_point = mic_point(MIC_START), mic_point(MIC_END)
    boom = end_point - start_point
    mic = sk.MeshBuilder()
    aim = Matrix.Translation((start_point + end_point) / 2.0) @ boom.to_track_quat("Z", "Y").to_matrix().to_4x4()
    with mic.transformed(aim):
        mic.cylinder(MIC_RADIUS, boom.length, (0.0, 0.0, 0.0), cushion, segments=MIC_SEGMENTS, drop=("+z", "-z"))
    mic.lathe(sk.sphere_profile(MIC_CAPSULE), end_point, cushion, segments=10)
    objects.append(mic.to_object("part_mic", scene))
    return objects


def make_parser() -> sk.ArgumentParser:
    """Parâmetros do headset (os nomes são os argumentos de build)."""
    parser = sk.base_parser(MODEL, "Headset gamer paramétrico do Setupscape", color=DEFAULT_COLOR)
    parser.add_argument("--width", type=float, default=DEFAULT_WIDTH, help="largura em metros (eixo x do site)")
    parser.add_argument("--height", type=float, default=DEFAULT_HEIGHT, help="altura em metros, até o topo do arco")
    return parser


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica o headset. Devolve None quando só a ajuda (--help) foi pedida."""
    return sk.run(MODEL, make_parser(), check, build, argv)


if __name__ == "__main__":
    main()
