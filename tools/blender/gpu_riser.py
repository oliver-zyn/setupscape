"""gpu_riser: suporte da placa de vídeo na vertical do Setupscape (peça interna, tarefa 012).

Modelo-base gpu_riser: trilho com dois pés apoiados na cobertura da fonte, o slot PCIe do
riser (onde a borda da GPU entra) e a fita do riser, que sai do slot para a bandeja e entra
na cobertura (cosmética: a ligação até a placa-mãe fica escondida). Trilho e pés em
paint_main (o site recolore; padrão body_dark), slot em <id>_dark, fita em <id>_ribbon.

Montado como instalado (sistema do site): origem no socket_gpu_vertical do gabinete, que é
onde fica o socket_pcie da GPU girada na vertical; o slot corre em Z (o comprimento da GPU,
da parede de trás para a frente), os pés descem 20 mm até a cobertura da fonte e a fita
sai para +X (a bandeja). Entra sem giro. A GPU vai na vertical com o giro
Euler(0, -Math.PI / 2, -Math.PI / 2, "ZYX") (ventoinhas para o vidro, conectores para
cima) e o socket_pcie dela neste ponto (STYLE_KIT, "Interior do PC").

Executar: veja tools/blender/README.md. Exemplo:
    blender --background --factory-startup --python tools/blender/gpu_riser.py
"""

from __future__ import annotations

import importlib
import math
import os
import sys
from collections.abc import Sequence
from dataclasses import dataclass

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

MODEL_ID = "gpu_riser"
MODEL = sk.ModelSpec(MODEL_ID, "gpu_riser")

DEFAULT_COLOR = "body_dark"

# Medidas em metros, no sistema do site (x para a bandeja, y para cima, z para a frente).
FLOOR = 0.02  # da origem até a cobertura da fonte (socket_gpu_vertical fica 20 mm acima dela)
SLOT = (0.012, 0.012, 0.04, 0.135)  # slot: largura (x), altura (y), começo e fim (z)
RAIL = (0.03, 0.0025, 0.005, 0.145)  # trilho: largura, espessura, começo e fim (z)
FEET = (0.024, (0.02, 0.12), 0.01)  # pés: largura, começo (z) de cada um e comprimento
RIBBON = (0.06, 0.0012, 0.01)  # fita: largura (z), espessura e raio da curva
RIBBON_RUN = 0.03  # quanto a fita anda para a bandeja antes de descer
RIBBON_INTO = 0.0015  # quanto a fita entra na cobertura (a fonte fica 2 mm abaixo dela)


@dataclass(frozen=True)
class Materials:
    paint: bpy.types.Material
    dark: bpy.types.Material
    ribbon: bpy.types.Material


def materials(model_id: str, color: str) -> Materials:
    return Materials(
        paint=sk.paint_main(color, roughness=0.6, metallic=0.1),
        dark=sk.material(f"{model_id}_dark", "screen_off", roughness=0.8, metallic=0.0),
        ribbon=sk.material(f"{model_id}_ribbon", "body_dark", roughness=0.8, metallic=0.0),
    )


def site_box(builder: sk.MeshBuilder, x: tuple[float, float], y: tuple[float, float], z: tuple[float, float], mat: bpy.types.Material) -> None:
    """Caixa de x[0] a x[1], y[0] a y[1] e z[0] a z[1] no sistema do site."""
    size = (x[1] - x[0], z[1] - z[0], y[1] - y[0])
    center = ((x[0] + x[1]) / 2.0, -(z[0] + z[1]) / 2.0, (y[0] + y[1]) / 2.0)
    builder.box(size, center, mat)


def check() -> None:
    """Sem medidas ajustáveis."""


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    color: str = DEFAULT_COLOR,
) -> list[bpy.types.Object]:
    """Monta o riser na cena de trabalho e devolve os objetos do modelo."""
    mats = materials(model_id, color)
    riser = sk.MeshBuilder()
    width, height, z0, z1 = SLOT
    site_box(riser, (-width / 2.0, width / 2.0), (-height, 0.0), (z0, z1), mats.dark)
    site_box(riser, (-width / 2.0, width / 2.0), (-height, -0.003), (z1, z1 + 0.007), mats.dark)  # trava
    rail_w, rail_t, rail_z0, rail_z1 = RAIL
    rail_top = -height
    site_box(riser, (-rail_w / 2.0, rail_w / 2.0), (rail_top - rail_t, rail_top), (rail_z0, rail_z1), mats.paint)
    foot_w, starts, foot_len = FEET
    for start in starts:
        site_box(riser, (-foot_w / 2.0, foot_w / 2.0), (-FLOOR, rail_top - rail_t), (start, start + foot_len), mats.paint)
    ribbon_w, ribbon_t, radius = RIBBON
    middle_z = (z0 + z1) / 2.0
    level = -height / 2.0
    path = [(width / 2.0 - 0.002, level), (width / 2.0 + RIBBON_RUN - radius, level)]
    for step in range(1, 5):
        angle = 0.5 * math.pi * step / 4
        path.append((width / 2.0 + RIBBON_RUN - radius + radius * math.sin(angle), level - radius + radius * math.cos(angle)))
    path.append((width / 2.0 + RIBBON_RUN, -FLOOR - RIBBON_INTO))
    section = [(ribbon_w / 2.0, ribbon_t / 2.0), (-ribbon_w / 2.0, ribbon_t / 2.0), (-ribbon_w / 2.0, -ribbon_t / 2.0), (ribbon_w / 2.0, -ribbon_t / 2.0)]
    # No Blender: site (x, y, z) -> (x, -z, y); a fita fica larga em Z do site e fina em Y.
    riser.sweep(section, [(x, -middle_z, y) for x, y in path], mats.ribbon, up=(0.0, 0.0, 1.0), caps=(False, True))
    return [riser.to_object(f"{model_id}_body", scene)]


def make_parser() -> sk.ArgumentParser:
    return sk.base_parser(MODEL, "Suporte da placa de vídeo na vertical (riser) do Setupscape (peça interna).", color=DEFAULT_COLOR)


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica o riser. Devolve None quando só a ajuda (--help) foi pedida."""
    return sk.run(MODEL, make_parser(), check, build, argv)


if __name__ == "__main__":
    main()
