"""cable_ext: cabos extensores trançados do Setupscape (peça interna, tarefa 012).

Modelo-base cable_24pin: o plugue no conector de 24 pinos da placa-mãe e a fita de fios
trançados (12 x 2, com o relevo de cada fio) que sai para o vidro, faz a curva em U para a
frente e volta para a bandeja, onde passa pelo passa-cabo de borracha; um pente prende os
fios no meio da volta. Variante cable_pcie: dois plugues de 8 pinos na placa de vídeo, com
duas fitas de 4 x 2 fios que saem para o vidro, descem e entram no passa-cabo da cobertura
da fonte. Variante cable_pcie_angled: os mesmos plugues em L, com as fitas descendo logo da
face de baixo do plugue, para os gabinetes estreitos (case_compact e case_mini), onde a curva
do cable_pcie passaria do vidro. Variante cable_pcie_vertical: os mesmos plugues para a GPU
na vertical (conectores para cima); as fitas sobem, fazem a curva em U para a bandeja e
descem atrás da GPU até o passa-cabo da cobertura. Fios em paint_main (o site recolore;
padrão body_light), plugues, pente e passa-cabos em <id>_dark.

Sistema do site, origem no plugue:
    cable_24pin  origem no socket_24pin da placa-mãe (topo do conector), sem giro. O plugue
                 vai até x = -0,02; a bandeja fica em x = +0,021 (espaçadores de 6 mm), e o
                 passa-cabo fica 35 mm à frente do conector (+Z).
    cable_pcie   origem no socket_power da GPU instalada (face dos conectores, virada para
                 o vidro), sem giro. A fita sai 28 mm para o vidro, faz a curva e desce a
                 43 mm da origem; o passa-cabo fica 0,15 m abaixo da origem.
    cable_pcie_angled  o mesmo lugar e giro; a fita desce a 12,7 mm da origem e o cabo não
                 passa de 20,7 mm (o cable_pcie vai a 55 mm).
    cable_pcie_vertical  origem no socket_power da GPU na vertical (face dos conectores,
                 virada para cima), sem giro. A descida fica 30 mm para a bandeja (+X),
                 atrás da GPU, e vai 0,14 m abaixo da origem: com a GPU no riser, é o piso
                 onde o riser fica.
    Descida dos cabos PCIe: plugues e curva ficam no <id>_body; a fita reta e o pente, no nó
    <id>_drop (origem no topo da fita reta); o passa-cabo, no nó <id>_foot (origem no piso).
    Os dois são filhos do <id>_body, só com translação. O site põe o <id>_foot na altura do
    piso do gabinete (socket_floor ou socket_floor_vertical) e estica o <id>_drop em y até
    ele: plugues, curva e passa-cabo não deformam (STYLE_KIT, "Interior do PC").
    Os dois plugues dos cabos PCIe servem as GPUs de dois conectores (gpu_2fan e gpu_3fan);
    nas de um (gpu_1fan e gpu_blower), o site desloca o cabo meio passo de plugue (11,5 mm)
    para a ponta da GPU e o segundo plugue fica de fora.

Executar: veja tools/blender/README.md. Exemplos:
    blender --background --factory-startup --python tools/blender/cable_ext.py
    blender --background --factory-startup --python tools/blender/cable_ext.py -- --id cable_pcie
    blender --background --factory-startup --python tools/blender/cable_ext.py -- --id cable_pcie_angled
    blender --background --factory-startup --python tools/blender/cable_ext.py -- --id cable_pcie_vertical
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

MODEL_ID = "cable_24pin"
# Prévia: de frente para o lado do vidro (o cabo como se vê pela lateral do gabinete).
MODEL = sk.ModelSpec(MODEL_ID, "cable", preview_rotation=(0.0, 0.0, 90.0))
KINDS = ("24pin", "pcie", "pcie_angled", "pcie_vertical")
DEFAULT_KIND = "24pin"
DEFAULT_COLOR = "body_light"

FAMILY = {
    "cable_pcie": {"kind": "pcie"},
    "cable_pcie_angled": {"kind": "pcie_angled"},
    "cable_pcie_vertical": {"kind": "pcie_vertical"},
}

WIRE = 0.0043  # diâmetro de um fio trançado
# Relevo de um fio na face de fora da fita: (posição no fio, altura em fração da metade da
# espessura). O vão entre dois fios vira aresta viva (mais que sk.SHARP_TURN graus) e a
# crista fica lisa.
WIRE_RELIEF = ((0.0, 0.6), (0.25, 0.92), (0.5, 1.0), (0.75, 0.92))
# 24 pinos (medidas em metros, sistema do site).
PLUG_24 = (0.02, 0.056, 0.0125)  # plugue: altura (x), comprimento (y) e espessura (z)
TRAY = 0.021  # da origem até a bandeja
LOOP_OUT = 0.03  # até onde a fita sai antes da curva
LOOP_RADIUS = 0.0175  # raio da curva em U (o passa-cabo fica a 2 x raio da origem)
LOOP_STEPS = 8
GROMMET_24 = ((0.068, 0.024), (0.058, 0.014), 0.003)  # passa-cabo: externo, abertura, espessura
COMB_24 = (0.004, 0.058, 0.012)
# PCIe.
PLUG_PCIE = (0.018, 0.0115, 0.021)  # plugue: altura (x), espessura (y) e largura (z)
PLUG_GAP = 0.002
DROP = 0.15  # descida até a cobertura da fonte
BEND_OUT = 0.028
BEND_RADIUS = 0.015
BEND_STEPS = 5
GROMMET_PCIE = ((0.024, 0.058), (0.013, 0.047), 0.003)  # externo (x, z), abertura (x, z), espessura
GROMMET_ANGLED = ((0.016, 0.058), (0.0105, 0.047), 0.003)  # mais estreito: cabe até o vidro
COMB_PCIE = (0.012, 0.004, 0.05)
ANGLED_INSET = 0.001  # no plugue em L, a fita desce 1 mm para dentro da ponta do plugue
DROP_VERTICAL = 0.14  # GPU no riser: do socket_power até o piso do riser (riser 0,02 + GPU 0,12)
FOOT_INTO = 0.005  # a fita passa isto do piso, dentro do passa-cabo
U_STEPS = 8


@dataclass(frozen=True)
class Drop:
    """Descida de um cabo PCIe (sistema do site, relativa à origem do cabo)."""

    x: float  # x da fita reta
    top: float  # y do topo da fita reta: origem do nó <id>_drop
    floor: float  # y do piso: origem do nó <id>_foot
    up: tuple[float, float, float]  # lado v da seção na descida (Blender): o do relevo
    grommet: tuple[tuple[float, float], tuple[float, float], float]


DROPS = {
    # Depois da curva para baixo, o relevo fica para o vidro (-X).
    "pcie": Drop(-BEND_OUT - BEND_RADIUS, -BEND_RADIUS, -DROP, (-1.0, 0.0, 0.0), GROMMET_PCIE),
    "pcie_angled": Drop(-(PLUG_PCIE[0] - WIRE - ANGLED_INSET), 0.0, -DROP, (-1.0, 0.0, 0.0), GROMMET_ANGLED),
    # Depois da curva em U, o relevo fica para a bandeja (+X).
    "pcie_vertical": Drop(2.0 * BEND_RADIUS, BEND_OUT, -DROP_VERTICAL, (1.0, 0.0, 0.0), GROMMET_PCIE),
}


@dataclass(frozen=True)
class Materials:
    paint: bpy.types.Material
    dark: bpy.types.Material


def materials(model_id: str, color: str) -> Materials:
    return Materials(
        paint=sk.paint_main(color, roughness=0.8, metallic=0.0),
        dark=sk.material(f"{model_id}_dark", "screen_off", roughness=0.8, metallic=0.0),
    )


def blender(x: float, y: float, z: float) -> tuple[float, float, float]:
    """Ponto do site no Blender."""
    return (x, -z, y)


def site_box(builder: sk.MeshBuilder, size: Sequence[float], center: Sequence[float], mat: bpy.types.Material) -> None:
    """Caixa com medidas e centro no sistema do site."""
    sx, sy, sz = size
    builder.box((sx, sz, sy), blender(*center), mat)


def ribbon(wires: int, outside: float, rows: int = 2) -> list[tuple[float, float]]:
    """Seção (u, v) anti-horária de uma fita de fios: wires lado a lado (u) e rows de
    espessura (v). A face de fora (outside = +1: v > 0; -1: v < 0), a que aparece na curva,
    tem o relevo de cada fio; a de dentro é lisa."""
    half_u, half_v = wires * WIRE / 2.0, rows * WIRE / 2.0
    bumps = [(-half_u + (k + f) * WIRE, half_v * h) for k in range(wires) for f, h in WIRE_RELIEF]
    bumps.append((half_u, half_v * WIRE_RELIEF[0][1]))
    flat = [(-half_u, half_v * WIRE_RELIEF[0][1]), (half_u, half_v * WIRE_RELIEF[0][1])]
    top = list(reversed(bumps)) if outside > 0 else list(reversed(flat))  # da direita para a esquerda
    bottom = [(u, -v) for u, v in (flat if outside > 0 else bumps)]  # da esquerda para a direita
    ends = [(-half_u - 0.2 * WIRE, 0.0), (half_u + 0.2 * WIRE, 0.0)]
    return top + [ends[0]] + bottom + [ends[1]]


def frame(
    builder: sk.MeshBuilder,
    center: Sequence[float],
    axes: tuple[int, int, int],
    outer: tuple[float, float],
    inner: tuple[float, float],
    thickness: float,
    mat: bpy.types.Material,
) -> None:
    """Moldura retangular (passa-cabo) no sistema do site: axes = (normal, eixo a, eixo b)."""
    normal, axis_a, axis_b = axes
    bar_a = (outer[0] - inner[0]) / 2.0
    bar_b = (outer[1] - inner[1]) / 2.0
    for offset_a, offset_b, size_a, size_b in (
        (0.0, (inner[1] + bar_b) / 2.0, outer[0], bar_b),
        (0.0, -(inner[1] + bar_b) / 2.0, outer[0], bar_b),
        ((inner[0] + bar_a) / 2.0, 0.0, bar_a, inner[1]),
        (-(inner[0] + bar_a) / 2.0, 0.0, bar_a, inner[1]),
    ):
        size = [0.0, 0.0, 0.0]
        position = list(center)
        size[normal], size[axis_a], size[axis_b] = thickness, size_a, size_b
        position[axis_a] += offset_a
        position[axis_b] += offset_b
        site_box(builder, size, position, mat)


def build_24pin(builder: sk.MeshBuilder, mats: Materials) -> None:
    height, length, thick = PLUG_24
    site_box(builder, (height, length, thick), (-height / 2.0, 0.0, 0.0), mats.dark)
    path = [(-height + 0.002, 0.0, 0.0), (-LOOP_OUT, 0.0, 0.0)]
    for step in range(1, LOOP_STEPS + 1):
        angle = math.pi * step / LOOP_STEPS
        path.append((-LOOP_OUT - LOOP_RADIUS * math.sin(angle), 0.0, LOOP_RADIUS - LOOP_RADIUS * math.cos(angle)))
    back = 2.0 * LOOP_RADIUS
    path += [(-0.012, 0.0, back), (TRAY + 0.004, 0.0, back)]
    # A fita fica larga em Y (o comprimento do conector) e fina em Z; no Blender, v = -Y.
    builder.sweep(ribbon(12, -1.0), [blender(*p) for p in path], mats.paint, up=(0.0, -1.0, 0.0), caps=(False, False))
    comb_x, comb_y, comb_z = COMB_24
    site_box(builder, (comb_x, comb_y, comb_z), (-0.012, 0.0, back), mats.dark)
    outer, inner, grommet_t = GROMMET_24
    frame(builder, (TRAY - grommet_t / 2.0, 0.0, back), (0, 1, 2), outer, inner, grommet_t, mats.dark)


def build_pcie(builder: sk.MeshBuilder, mats: Materials) -> None:
    height, thick, width = PLUG_PCIE
    for side in (-1.0, 1.0):
        z = side * (width + PLUG_GAP) / 2.0
        site_box(builder, (height, thick, width), (-height / 2.0, 0.0, z), mats.dark)
        path = [(-height + 0.002, 0.0, z), (-BEND_OUT, 0.0, z)]
        for step in range(1, BEND_STEPS + 1):
            angle = 0.5 * math.pi * step / BEND_STEPS
            path.append((-BEND_OUT - BEND_RADIUS * math.sin(angle), -BEND_RADIUS + BEND_RADIUS * math.cos(angle), z))
        # Fita larga em Z (o comprimento da placa) e fina em Y; no Blender, v = +Z. Termina
        # no começo da descida (DROPS["pcie"]), que fica no nó <id>_drop.
        builder.sweep(ribbon(4, 1.0), [blender(*p) for p in path], mats.paint, up=(0.0, 0.0, 1.0), caps=(False, False))


def build_pcie_angled(builder: sk.MeshBuilder, mats: Materials) -> None:
    """Plugues em L: a fita (no nó <id>_drop) desce logo da face de baixo do plugue."""
    height, thick, width = PLUG_PCIE
    for side in (-1.0, 1.0):
        z = side * (width + PLUG_GAP) / 2.0
        site_box(builder, (height, thick, width), (-height / 2.0, 0.0, z), mats.dark)


def build_pcie_vertical(builder: sk.MeshBuilder, mats: Materials) -> None:
    height, thick, width = PLUG_PCIE
    down_x = 2.0 * BEND_RADIUS
    for side in (-1.0, 1.0):
        z = side * (width + PLUG_GAP) / 2.0
        site_box(builder, (thick, height, width), (0.0, height / 2.0, z), mats.dark)
        path = [(0.0, height - 0.002, z), (0.0, BEND_OUT, z)]
        for step in range(1, U_STEPS + 1):
            angle = math.pi * step / U_STEPS
            path.append((BEND_RADIUS - BEND_RADIUS * math.cos(angle), BEND_OUT + BEND_RADIUS * math.sin(angle), z))
        # Fita larga em Z e fina em X; o relevo fica do lado de fora da curva (o do vidro na
        # subida). Termina em (down_x, BEND_OUT), o começo da descida (nó <id>_drop).
        builder.sweep(ribbon(4, 1.0), [blender(*p) for p in path], mats.paint, up=(-1.0, 0.0, 0.0), caps=(False, False))


def drop_parts(scene: bpy.types.Scene, model_id: str, mats: Materials, drop: Drop) -> list[bpy.types.Object]:
    """Nós <id>_drop (fitas retas e pente, do topo da descida até o piso) e <id>_foot
    (passa-cabo e a ponta das fitas, do piso para baixo), na origem de cada um."""
    width = PLUG_PCIE[2]
    zs = [side * (width + PLUG_GAP) / 2.0 for side in (-1.0, 1.0)]
    length = drop.top - drop.floor
    ribbons = sk.MeshBuilder()
    foot = sk.MeshBuilder()
    for z in zs:
        straight = [blender(0.0, 0.0, z), blender(0.0, -length / 2.0, z), blender(0.0, -length, z)]
        ribbons.sweep(ribbon(4, 1.0), straight, mats.paint, up=drop.up, caps=(False, False))
        foot.sweep(ribbon(4, 1.0), [blender(0.0, 0.0, z), blender(0.0, -FOOT_INTO, z)], mats.paint, up=drop.up, caps=(False, False))
    site_box(ribbons, COMB_PCIE, (0.0, -length / 2.0, 0.0), mats.dark)
    outer, inner, grommet_t = drop.grommet
    frame(foot, (0.0, grommet_t / 2.0, 0.0), (1, 0, 2), outer, inner, grommet_t, mats.dark)
    return [ribbons.to_object(f"{model_id}_drop", scene), foot.to_object(f"{model_id}_foot", scene)]


def check(kind: str) -> None:
    """Recusa tipo desconhecido (roda antes de limpar a cena de trabalho)."""
    if kind not in KINDS:
        raise ValueError(f"tipo desconhecido: {kind!r} (use {', '.join(KINDS)})")


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    kind: str = DEFAULT_KIND,
    color: str = DEFAULT_COLOR,
) -> list[bpy.types.Object]:
    """Monta o cabo na cena de trabalho e devolve os objetos do modelo."""
    check(kind)
    mats = materials(model_id, color)
    builder = sk.MeshBuilder()
    builders = {"24pin": build_24pin, "pcie": build_pcie, "pcie_angled": build_pcie_angled, "pcie_vertical": build_pcie_vertical}
    builders[kind](builder, mats)
    body = builder.to_object(f"{model_id}_body", scene)
    objects = [body]
    drop = DROPS.get(kind)
    if drop is not None:
        children = drop_parts(scene, model_id, mats, drop)
        for child, y in zip(children, (drop.top, drop.floor), strict=True):
            child.parent = body
            child.location = blender(drop.x, y, 0.0)
        objects += children
    return objects


def make_parser() -> sk.ArgumentParser:
    parser = sk.base_parser(
        MODEL,
        "Cabos extensores trançados do Setupscape (peça interna). Variantes publicadas, que o "
        "--id completa sozinho: " + ", ".join(FAMILY),
        color=DEFAULT_COLOR,
    )
    parser.add_argument(
        "--kind", choices=KINDS, default=DEFAULT_KIND, help="24 pinos da placa-mãe ou PCIe da GPU (no slot, em L ou na vertical)"
    )
    return parser


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica o cabo. Devolve None quando só a ajuda (--help) foi pedida."""
    parser = make_parser()
    args = list(sk.script_args() if argv is None else argv)
    if not {"-h", "--help"} & set(args):
        args = sk.family_args(parser, args, FAMILY)
    return sk.run(MODEL, parser, check, build, args)


if __name__ == "__main__":
    main()
