"""lamp_desk: luminária de mesa articulada paramétrica do Setupscape.

Padrão: 0,45 m de altura (até o topo da articulação do cotovelo). Base redonda de
0,14 m de diâmetro com um botão de ligar, braço de baixo inclinado para trás, braço
de cima curto descendo para a frente e cúpula cônica na ponta, pendendo sobre a
frente da base.

Materiais: base, braços e lado de fora da cúpula em paint_main, que o site recolore;
articulações em <id>_joint (cinza neutro); lado de dentro da cúpula em <id>_inner
(cinza neutro); lâmpada em <id>_bulb (corpo claro da paleta, sem emissão); botão em
<id>_light (acento).

Direção da cúpula (vai no socket_extra da mesa, no canto de trás à esquerda, e
ilumina o lado esquerdo da mesa, entre o monitor e o teclado): o braço e a cúpula ficam num plano vertical
que aponta para +X do site girado AIM_YAW (30 graus) em direção a +Z do site, e a
cúpula desce SHADE_TILT (55 graus) abaixo da horizontal. Eixo da cúpula, da base
para a boca, no sistema do site (x, y, z): (0,50, -0,82, 0,29). No Blender:
(0,50, -0,29, -0,82).

Alcance: nada passa de 0,102 m em +X do site a partir do eixo da base (limite
MAX_REACH de 0,11 m, conferido em build; a altura não muda o alcance). Medidas no
site: x de -0,095 a +0,102, y de 0 a 0,45, z de -0,07 a +0,085. No socket_extra
(x = -0,48) a cúpula para em x = -0,378, e a borda esquerda do monitor fica em
x = -0,307 x escala x do monitor: cabe ao lado de monitores com escala x até 1,23
(até 32" 16:9, escala 1,185, com ~1,4 cm de folga). Com escala maior (ultrawide
de 34", 1,33) o site precisa levar o extra para a frente da mesa.

Origem no centro da base, apoiada na mesa.

Escala no site: scale_axes [] (só escala uniforme). Esticar um eixo deixa a base
oval ou entorta a cúpula, que é inclinada.

Executar: veja tools/blender/README.md. Exemplo de variante:
    blender --background --factory-startup --python tools/blender/lamp_desk.py -- --id lamp_desk_tall --height 0.55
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

MODEL_ID = "lamp_desk"
MODEL = sk.ModelSpec(MODEL_ID, "lamp")

DEFAULT_HEIGHT = 0.45
DEFAULT_COLOR = "body_light"

# Direção: o plano do braço aponta para +X girado AIM_YAW para a frente (+Z do site).
AIM_YAW = 30.0
SHADE_TILT = 55.0  # graus abaixo da horizontal

# Desenho no plano do braço: (u, z), u para o lado da cúpula. Em metros.
BASE_PROFILE = [(0.07, 0.0), (0.07, 0.013), (0.065, 0.02), (0.02, 0.023), (0.0, 0.023)]
BASE_SEGMENTS = 24
SWITCH_AT = (0.02, -0.045)  # (u, y) do botão no tampo da base, do lado da frente
SWITCH_RADIUS = 0.006
POST_RADIUS = 0.011
PIVOT_U = -0.015  # eixo da articulação de baixo, um pouco atrás do centro da base
PIVOT_Z = 0.055
# Cotovelo bem atrás da base e articulação da cúpula quase sobre o eixo dela: a cúpula
# pende sobre a frente da base e não passa de MAX_REACH em +X (não chega no monitor).
ELBOW_U = -0.085
HEAD_DROP = 0.05  # quanto a articulação da cúpula fica abaixo do cotovelo
HEAD_U = 0.01
MAX_REACH = 0.11  # alcance máximo em +X do site a partir do eixo da base (conferido em build)
JOINT_RADII = (0.013, 0.016, 0.011)  # base, cotovelo, cúpula
JOINT_LENGTH = 0.03
JOINT_SEGMENTS = 12
ARM_SECTION = (0.018, 0.014)  # largura (y) e espessura do braço
ARM_BEVEL = 0.003

# Cúpula: perfis (r, z) ao longo do eixo dela, z da tampa de trás para a boca.
SHADE_GAP = 0.006  # da articulação até a tampa de trás
SHADE_OUTER = [(0.0, 0.0), (0.024, 0.0), (0.03, 0.01), (0.05, 0.068), (0.056, 0.085), (0.052, 0.085)]
SHADE_INNER = [(0.052, 0.085), (0.046, 0.07), (0.026, 0.014), (0.0, 0.01)]
SHADE_SEGMENTS = 18
BULB_RADIUS = 0.017
BULB_AT = 0.032  # centro da lâmpada no eixo da cúpula
BULB_SEGMENTS = 12


def check(height: float) -> None:
    """Recusa altura fora da faixa (roda antes de limpar a cena de trabalho)."""
    sk.finite_positive(height=height)
    if not 0.3 <= height <= 0.7:
        raise ValueError("altura fora de 0,30 a 0,70 m")


def arm(builder: sk.MeshBuilder, start: Vector, end: Vector, mat: bpy.types.Material) -> None:
    """Braço chato de start a end, no plano do braço (as pontas ficam dentro das articulações)."""
    span = end - start
    width, thickness = ARM_SECTION
    pitch = math.atan2(span.z, span.x)
    with builder.transformed(Matrix.Translation((start + end) / 2.0) @ Matrix.Rotation(-pitch, 4, "Y")):
        builder.box((span.length, width, thickness), (0.0, 0.0, 0.0), mat, bevel=ARM_BEVEL, drop=("+x", "-x"))


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    height: float = DEFAULT_HEIGHT,
    color: str = DEFAULT_COLOR,
) -> list[bpy.types.Object]:
    """Cria base, braços, articulações e cúpula e devolve os objetos do modelo."""
    check(height)
    paint = sk.paint_main(color, roughness=0.6, metallic=0.1)
    joint = sk.material(f"{model_id}_joint", "neutral_gray", roughness=0.6, metallic=0.2)
    inner = sk.material(f"{model_id}_inner", "neutral_gray", roughness=0.8, metallic=0.0)
    bulb = sk.material(f"{model_id}_bulb", "body_light", roughness=0.6, metallic=0.0)
    light = sk.material(f"{model_id}_light", "accent", roughness=0.6, metallic=0.0)

    pivot_r, elbow_r, head_r = JOINT_RADII
    pivot = Vector((PIVOT_U, 0.0, PIVOT_Z))
    elbow = Vector((ELBOW_U, 0.0, height - elbow_r))  # topo do cotovelo na altura pedida
    head = Vector((HEAD_U, 0.0, elbow.z - HEAD_DROP))
    base_top = BASE_PROFILE[-1][1]

    lamp = sk.MeshBuilder()
    # Tudo é montado no plano do braço (u = +X) e girado para mirar o centro da mesa.
    with lamp.transformed(Matrix.Rotation(math.radians(-AIM_YAW), 4, "Z")):
        lamp.lathe(BASE_PROFILE, (0.0, 0.0, 0.0), paint, segments=BASE_SEGMENTS)
        switch_u, switch_y = SWITCH_AT
        lamp.cylinder(SWITCH_RADIUS, 0.006, (switch_u, switch_y, base_top - 0.001), light, segments=10, drop=("-z",))
        post_bottom, post_top = base_top - 0.002, pivot.z - pivot_r + 0.004
        lamp.cylinder(
            POST_RADIUS,
            post_top - post_bottom,
            (pivot.x, 0.0, (post_top + post_bottom) / 2.0),
            paint,
            segments=JOINT_SEGMENTS,
            drop=("+z", "-z"),
        )
        for center, radius in ((pivot, pivot_r), (elbow, elbow_r), (head, head_r)):
            lamp.cylinder(radius, JOINT_LENGTH, center, joint, segments=JOINT_SEGMENTS, axis="y")
        arm(lamp, pivot, elbow, paint)
        arm(lamp, elbow, head, paint)

        # Cúpula: eixo local Z apontando para a frente e para baixo.
        tilt = math.radians(SHADE_TILT)
        aim = Vector((math.cos(tilt), 0.0, -math.sin(tilt)))
        shade = Matrix.Translation(head + aim * SHADE_GAP) @ aim.to_track_quat("Z", "Y").to_matrix().to_4x4()
        with lamp.transformed(shade):
            lamp.lathe(SHADE_OUTER, (0.0, 0.0, 0.0), paint, segments=SHADE_SEGMENTS)
            lamp.lathe(SHADE_INNER, (0.0, 0.0, 0.0), inner, segments=SHADE_SEGMENTS)
            lamp.lathe(sk.sphere_profile(BULB_RADIUS), (0.0, 0.0, BULB_AT), bulb, segments=BULB_SEGMENTS)
    reach = max(v.co.x for v in lamp.bm.verts)
    if reach > MAX_REACH:
        raise RuntimeError(f"{model_id}: a cúpula alcança {reach:.3f} m em +X, acima de {MAX_REACH} m")
    return [lamp.to_object(f"{model_id}_body", scene)]


def make_parser() -> sk.ArgumentParser:
    """Parâmetros da luminária (os nomes são os argumentos de build)."""
    parser = sk.base_parser(MODEL, "Luminária de mesa articulada do Setupscape", color=DEFAULT_COLOR)
    parser.add_argument("--height", type=float, default=DEFAULT_HEIGHT, help="altura em metros (topo do cotovelo)")
    return parser


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica a luminária. Devolve None quando só a ajuda (--help) foi pedida."""
    return sk.run(MODEL, make_parser(), check, build, argv)


if __name__ == "__main__":
    main()
