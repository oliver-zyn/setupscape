"""aio_radiator: radiador do water cooler (AIO) do Setupscape (peça interna).

Modelo-base aio_rad_240 (2 ventoinhas de 120 mm); variantes aio_rad_120 e aio_rad_360.
Núcleo de 27 mm com os tubos à mostra na face de montagem, laterais e tanques em
paint_main (o site recolore; padrão body_dark), ventoinhas de 25 mm por baixo (o mesmo
desenho de case_fan.py) e as duas saídas no tanque da frente, viradas para o lado das
ventoinhas. Comprimento: ventoinhas x 120 mm + 35 mm dos tanques.

Montado como instalado no teto do gabinete (sistema do site): a face de montagem fica em
y = 0, com o núcleo descendo até y = -0,027 e as ventoinhas até y = -0,052; o comprimento
corre em Z, com o tanque das saídas na frente (+Z). Origem no centro da face de montagem.
Na frente do gabinete o site gira rotation (Math.PI / 2, Math.PI, 0): o radiador fica de pé,
com o corpo para dentro e o tanque em cima, com as saídas apontando para dentro
(docs/MODELOS_3D.md, "Interior do PC"). Os menores ficam centrados no mesmo encaixe do maior.

Encaixes: socket_hose_a e socket_hose_b na ponta das saídas (apontam para -Y antes do giro).
As mangueiras ligam as saídas da bomba (aio_pump) às do radiador pela receita de
docs/MODELOS_3D.md (o par sai pela posição das saídas, não pelo nome).

Executar: veja tools/blender/README.md. Exemplos:
    blender --background --factory-startup --python tools/blender/aio_radiator.py
    blender --background --factory-startup --python tools/blender/aio_radiator.py -- --id aio_rad_360
"""

from __future__ import annotations

import importlib
import os
import sys
from collections.abc import Sequence
from dataclasses import dataclass

import bpy
from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import case_fan  # noqa: E402
import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender
importlib.reload(case_fan)

MODEL_ID = "aio_rad_240"
# Prévia: virado, com as ventoinhas para cima (como foto de produto); o GLB sai como acima.
MODEL = sk.ModelSpec(MODEL_ID, "radiator", preview_rotation=(0.0, 180.0, 0.0))

DEFAULT_FANS = 2
DEFAULT_COLOR = "body_dark"

FAMILY = {
    "aio_rad_120": {"fans": 1},
    "aio_rad_360": {"fans": 3},
}

FAN = 0.12
FAN_DEPTH = 0.025
CORE = 0.027  # espessura do núcleo
WIDTH = 0.124
TANK = (0.0175, 0.03)  # comprimento e espessura de cada tanque
SIDE = 0.002  # espessura das laterais
TUBE_PITCH = 0.008  # passo dos tubos na face de montagem
TUBE_WIDTH = 0.0025
FITTING = (0.0055, 0.012)  # raio e comprimento das saídas
FITTING_X = 0.025  # das saídas ao centro, para os lados


@dataclass(frozen=True)
class Materials:
    paint: bpy.types.Material
    core: bpy.types.Material
    tubes: bpy.types.Material
    dark: bpy.types.Material
    metal: bpy.types.Material


def materials(model_id: str, color: str) -> Materials:
    return Materials(
        paint=sk.paint_main(color, roughness=0.6, metallic=0.1),
        core=sk.material(f"{model_id}_core", "screen_off", roughness=0.8, metallic=0.0),
        tubes=sk.material(f"{model_id}_tubes", "neutral_gray", roughness=0.6, metallic=0.2),
        dark=sk.material(f"{model_id}_dark", "body_dark", roughness=0.8, metallic=0.0),
        metal=sk.material(f"{model_id}_metal", "body_light", roughness=0.6, metallic=0.2),
    )


def length_for(fans: int) -> float:
    return fans * FAN + 2.0 * TANK[0]


def check(fans: int) -> None:
    """Recusa número de ventoinhas fora da faixa (roda antes de limpar a cena de trabalho)."""
    if not 1 <= fans <= 3:
        raise ValueError("radiador de 1 a 3 ventoinhas")


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    fans: int = DEFAULT_FANS,
    color: str = DEFAULT_COLOR,
) -> list[bpy.types.Object]:
    """Monta o radiador na cena de trabalho e devolve os objetos do modelo.

    No Blender: largura em X, comprimento em Y (tanque das saídas em -Y, a frente), face de
    montagem em z = 0 e o corpo para baixo."""
    check(fans)
    mats = materials(model_id, color)
    core_len = fans * FAN
    tank_len, tank_t = TANK
    rad = sk.MeshBuilder()
    rad.box((WIDTH - 2.0 * SIDE, core_len, CORE), (0.0, 0.0, -CORE / 2.0), mats.core)
    for side in (-1.0, 1.0):
        rad.box((SIDE, core_len, CORE), (side * (WIDTH - SIDE) / 2.0, 0.0, -CORE / 2.0), mats.paint)
    count = int((WIDTH - 2.0 * SIDE) / TUBE_PITCH)
    for k in range(count):
        x = (k - (count - 1) / 2.0) * TUBE_PITCH
        rad.box((TUBE_WIDTH, core_len, 0.0006), (x, 0.0, 0.0001), mats.tubes, drop=("-z",))
    for end in (-1.0, 1.0):
        y = end * (core_len + tank_len) / 2.0
        rad.box((WIDTH + 0.002, tank_len, tank_t), (0.0, y, -tank_t / 2.0 + 0.0015), mats.paint, bevel=0.002)
    # Saídas no tanque da frente (-Y), viradas para baixo (o lado das ventoinhas).
    radius, length = FITTING
    front_y = -(core_len + tank_len) / 2.0
    bottom = -tank_t + 0.0015
    sockets = []
    for name, x in (("socket_hose_a", -FITTING_X), ("socket_hose_b", FITTING_X)):
        rad.cylinder(radius, length - 0.003, (x, front_y, bottom - (length - 0.003) / 2.0), mats.dark, segments=12)
        rad.ring(radius - 0.0005, radius + 0.001, 0.003, (x, front_y, bottom - 0.002), mats.metal, segments=12)
        tip = (x, front_y, bottom - length + 0.003)
        sockets.append((name, (round(tip[0], 4), round(tip[2], 4), round(-tip[1], 4))))
    fan_mats = case_fan.FanMaterials(frame=mats.paint, hub=mats.dark)
    for k in range(fans):
        y = (k - (fans - 1) / 2.0) * FAN
        case_fan.fan_geometry(rad, FAN, fan_mats, Matrix.Translation((0.0, y, -CORE)), depth=FAN_DEPTH)
    objects = [rad.to_object(f"{model_id}_body", scene)]
    for name, position in sockets:
        objects.append(sk.socket(name, position, scene))
    return objects


def make_parser() -> sk.ArgumentParser:
    parser = sk.base_parser(
        MODEL,
        "Radiador do water cooler (AIO) do Setupscape (peça interna). Variantes publicadas, que o "
        "--id completa sozinho: " + ", ".join(FAMILY),
        color=DEFAULT_COLOR,
    )
    parser.add_argument("--fans", type=int, default=DEFAULT_FANS, help="ventoinhas de 120 mm (1 a 3)")
    return parser


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica o radiador. Devolve None quando só a ajuda (--help) foi pedida."""
    parser = make_parser()
    args = list(sk.script_args() if argv is None else argv)
    if not {"-h", "--help"} & set(args):
        args = sk.family_args(parser, args, FAMILY)
    return sk.run(MODEL, parser, check, build, args)


if __name__ == "__main__":
    main()
