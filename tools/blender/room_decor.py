"""room_decor: quarto vestido e apoio de pulso da rodada 3b do Setupscape (T89 e T90).

Um script para seis modelos genéricos (sem marca e sem copiar produto real), um por --kind,
cada um com categoria própria. Contrato completo no STYLE_KIT, seção "Rodada 3b: quarto
vestido e apoio de pulso":

    rug_fluffy      tapete felpudo de cantos arredondados e borda irregular macia (rug)
    stool           pufe redondo estofado sobre um tampo de madeira com quatro pés (stool)
    slat_panel      painel ripado de parede: ripas verticais sobre fundo de feltro (slat_panel)
    dreamcatcher    apanhador de sonhos de parede: aro, trama e penas pendentes (dreamcatcher)
    star_projector  projetor de estrelas de mesa, cúpula em emissive_accent, sem luz (star_projector)
    wrist_rest      apoio de pulso de teclado, cantos arredondados e topo abaulado (wrist_rest)

Frente -Y no Blender (+Z no site). Origem no centro da base (no chão ou no tampo), exceto:
- slat_panel: no centro da face de trás (no plano da parede), crescendo para a frente;
- dreamcatcher: no prego, no alto, no plano da parede; o resto pende abaixo dele.

O tapete e o apoio de pulso não têm face de baixo (sempre apoiados). As estrelas na parede e
no teto são do site (shader), não do modelo do projetor.

Com prévia, alguns tipos trocam a prévia por um mosaico (painel e apanhador numa parede,
projetor de dia e de noite, apoio de pulso na frente de um teclado sobre o desk mat).
--sheets (sem publicar nada) grava room_decor_sheet.png: os seis no room_basic com mesa,
cadeira, monitor, teclado e desk mat, de dia e de noite.

Executar: veja tools/blender/README.md. Exemplos:
    blender --background --factory-startup --python tools/blender/room_decor.py -- --kind stool
    blender --background --factory-startup --python tools/blender/room_decor.py -- --sheets
"""

from __future__ import annotations

import contextlib
import importlib
import math
import os
import random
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

import accessories as acc  # noqa: E402  (ajudantes de geometria e de prévia dos acessórios)
import monitor_arm as arm  # noqa: E402  (importar GLB na cena de trabalho, nas prévias)

KINDS = ("rug_fluffy", "stool", "slat_panel", "dreamcatcher", "star_projector", "wrist_rest")
DEFAULT_KIND = "rug_fluffy"
SPECS = {
    "rug_fluffy": sk.ModelSpec("rug_fluffy", "rug", scale_axes=("x", "z"), preview_view=(0.6, -1.2, 1.0)),
    "stool": sk.ModelSpec("stool", "stool"),
    "slat_panel": sk.ModelSpec("slat_panel", "slat_panel", scale_axes=("x", "y"), preview_view=(0.7, -1.5, 0.35)),
    "dreamcatcher": sk.ModelSpec("dreamcatcher", "dreamcatcher", preview_view=(0.35, -1.5, 0.2)),
    "star_projector": sk.ModelSpec("star_projector", "star_projector"),
    "wrist_rest": sk.ModelSpec("wrist_rest", "wrist_rest", scale_axes=("x",), preview_view=(0.5, -1.2, 0.9)),
}
DEFAULT_COLORS = {
    "rug_fluffy": "body_light",
    "stool": "neutral_gray",
    "slat_panel": "wood",
    "dreamcatcher": "wood",
    "star_projector": "body_dark",
    "wrist_rest": "body_dark",
}
FRONT_FACING = Vector((0.0, -1.0, 0.0))  # a frente, no Blender


def check_budget(model_id: str, kind: str, objects: Sequence[bpy.types.Object]) -> list[bpy.types.Object]:
    limit = sk.MODEL_BUDGET.get(kind, sk.TRIANGLE_BUDGET[SPECS[kind].category])
    triangles = sk.count_triangles(objects)
    if triangles > limit:
        raise RuntimeError(f"{model_id}: {triangles} triângulos, acima do orçamento de {limit}")
    return list(objects)


def rounded_outline(width: float, depth: float, radius: float, corner_steps: int, step: float | None = None):
    """Contorno de cima (Blender, z = 0) de um retângulo de cantos arredondados, em sentido
    anti-horário visto de cima: lista de (ponto, normal para fora). step: passo máximo nos
    lados retos (None = sem pontos no meio dos lados). Mesmas medidas, mesmos pontos: contornos
    recuados (largura, fundo e raio menores do mesmo tanto) têm a mesma contagem."""
    half_w, half_d = width / 2.0 - radius, depth / 2.0 - radius
    centers = ((half_w, half_d), (-half_w, half_d), (-half_w, -half_d), (half_w, -half_d))
    points = []
    for index, (cx, cy) in enumerate(centers):
        center = Vector((cx, cy, 0.0))
        for k in range(corner_steps + 1):
            angle = math.pi / 2.0 * (index + k / corner_steps)
            normal = Vector((math.cos(angle), math.sin(angle), 0.0))
            points.append((center + normal * radius, normal))
        if step is None:
            continue
        start = points[-1][0]
        nx, ny = centers[(index + 1) % 4]
        end = Vector((nx, ny, 0.0)) + points[-1][1] * radius
        count = max(1, math.ceil((end - start).length / step - 1e-9))
        normal = points[-1][1]
        points.extend((start.lerp(end, k / count), normal.copy()) for k in range(1, count))
    return points


# ---------------------------------------------------------------------------
# Tapete felpudo (rug_fluffy). Placa de 1,60 x 1,10 x 0,015 m sem face de baixo: borda
# irregular (ondas e tufos de alguns milímetros, semente fixa) que sobe macia até um tampo plano.
# ---------------------------------------------------------------------------
RUG_SIZE = (1.60, 1.10)  # x e z do site
RUG_HEIGHT = 0.015
RUG_CORNER = 0.14
RUG_CORNER_STEPS = 5
RUG_STEP = 0.08  # passo máximo nos lados retos
RUG_FLUFF = 0.010  # amplitude da borda irregular
RUG_SEED = 31
# Fileiras da borda, de baixo para cima: (recuo sobre o contorno, fração da altura, tufo).
# O tufo mexe na altura da fileira do meio (frações da altura), para a silhueta ficar macia.
RUG_ROWS = ((-0.003, 0.0, 0.0), (0.003, 0.72, 0.12), (0.015, 1.0, 0.0))


def check_rug(width: float, depth: float, height: float) -> None:
    sk.finite_positive(width=width, depth=depth, height=height)
    if not (0.6 <= width <= 3.0 and 0.6 <= depth <= 3.0):
        raise ValueError("tapete: largura e fundo de 0,6 a 3,0 m")
    if not 0.008 <= height <= 0.03:
        raise ValueError("tapete: altura de 8 a 30 mm")


def build_rug(scene, model_id="rug_fluffy", color=DEFAULT_COLORS["rug_fluffy"], kind="rug_fluffy", width=RUG_SIZE[0], depth=RUG_SIZE[1], height=RUG_HEIGHT):
    """Borda em três fileiras (lisa, faces suaves) e tampo plano de um polígono só, em paint_main."""
    check_rug(width, depth, height)
    paint = sk.paint_main(color, roughness=0.9, metallic=0.0)
    outline = rounded_outline(width, depth, RUG_CORNER, RUG_CORNER_STEPS, RUG_STEP)
    rng = random.Random(RUG_SEED)
    lengths = [0.0]
    for (a, _na), (c, _nc) in zip(outline, outline[1:], strict=False):
        lengths.append(lengths[-1] + (c - a).length)
    perimeter = lengths[-1] + (outline[0][0] - outline[-1][0]).length
    waves = max(1, round(perimeter / 0.55))
    fluff = [
        RUG_FLUFF * (0.55 * math.sin(2.0 * math.pi * waves * s / perimeter) + 0.45 * rng.uniform(-1.0, 1.0)) for s in lengths
    ]
    tufts = [rng.uniform(-1.0, 1.0) for _ in outline]
    rows = []
    for inset, rise, tuft in RUG_ROWS:
        scale = 0.5 if inset > 0.01 else 1.0  # o tampo acompanha só metade da onda
        rows.append(
            [
                p + n * (scale * f - inset) + Vector((0.0, 0.0, height * (rise + tuft * t)))
                for (p, n), f, t in zip(outline, fluff, tufts, strict=True)
            ]
        )
    b = sk.MeshBuilder()
    b.grid(rows, paint, wrap_points=True, smooth=True)
    b.polygon(rows[-1], paint, facing="+z")
    return check_budget(model_id, kind, [b.to_object(f"{model_id}_body", scene)])


# ---------------------------------------------------------------------------
# Banquinho / pufe (stool). Almofada redonda estofada (paint_main) com botão no meio, sobre um
# tampo de madeira de 2 cm e quatro pés afunilados e abertos.
# ---------------------------------------------------------------------------
STOOL_DIAMETER = 0.38
STOOL_HEIGHT = 0.42
STOOL_LEG = 0.10  # do chão ao fundo do tampo de madeira
STOOL_PLINTH = 0.02  # espessura do tampo de madeira
STOOL_SEGMENTS = 24


def check_stool(diameter: float, height: float) -> None:
    sk.finite_positive(diameter=diameter, height=height)
    if not 0.30 <= diameter <= 0.50:
        raise ValueError("banquinho: diâmetro de 0,30 a 0,50 m")
    if not 0.32 <= height <= 0.50:
        raise ValueError("banquinho: altura de 0,32 a 0,50 m")


def stool_profile(radius: float, base: float, top: float, plinth_radius: float) -> list[tuple[float, float]]:
    """Perfil (r, z) da almofada: fundo, rolo de baixo, lateral um pouco estufada, rolo de cima,
    tampo levemente abaulado e covinha do botão no meio."""
    low, high = 0.02, 0.05  # raios dos rolos de baixo e de cima
    points = [(plinth_radius - 0.002, base)]
    points += [(radius - low + low * math.cos(a), base + low - low * math.sin(a)) for a in (math.radians(d) for d in (90, 60, 30, 0))]
    points.append((radius + 0.003, (base + low + top - high) / 2.0))
    points += [(radius - high + high * math.cos(a), top - 0.003 - high + high * math.sin(a)) for a in (math.radians(d) for d in (0, 30, 60, 90))]
    points += [(0.37 * radius, top), (0.10 * radius, top - 0.005), (0.0, top - 0.008)]
    return points


def leg(b: sk.MeshBuilder, foot: Vector, top: Vector, mat) -> None:
    """Pé afunilado e inclinado de foot (no chão) a top (dentro do tampo de madeira), com as
    seções horizontais: a sola fica rente ao chão mesmo com o pé aberto."""
    angles = [2.0 * math.pi * k / 8 for k in range(8)]

    def section(center: Vector, radius: float) -> list[Vector]:
        return [center + Vector((radius * math.cos(t), radius * math.sin(t), 0.0)) for t in angles]

    sole = section(foot, 0.010)
    b.grid([sole, section(top, 0.014)], mat, wrap_points=True, smooth=True)
    b.polygon(sole, mat, facing="-z")


def build_stool(scene, model_id="stool", color=DEFAULT_COLORS["stool"], kind="stool", diameter=STOOL_DIAMETER, height=STOOL_HEIGHT):
    check_stool(diameter, height)
    paint = sk.paint_main(color, roughness=0.9, metallic=0.0)
    wood = sk.material(f"{model_id}_wood", "wood", roughness=0.75)
    radius = diameter / 2.0
    plinth_radius = radius - 0.04
    base = STOOL_LEG + STOOL_PLINTH
    b = sk.MeshBuilder()
    b.cylinder(plinth_radius, STOOL_PLINTH, (0.0, 0.0, STOOL_LEG + STOOL_PLINTH / 2.0), wood, segments=20, drop=("+z",))
    for k in range(4):
        a = math.radians(45.0 + 90.0 * k)
        out = Vector((math.cos(a), math.sin(a), 0.0))
        leg(b, out * (plinth_radius - 0.015), out * (plinth_radius - 0.045) + Vector((0.0, 0.0, STOOL_LEG + 0.006)), wood)
    b.lathe(stool_profile(radius, base, height, plinth_radius), (0.0, 0.0, 0.0), paint, segments=STOOL_SEGMENTS)
    acc.ball(b, (0.0, 0.0, height - 0.011), 0.010, paint, segments=8, steps=3)
    return check_budget(model_id, kind, [b.to_object(f"{model_id}_body", scene)])


# ---------------------------------------------------------------------------
# Painel ripado (slat_panel). Fundo de feltro escuro de 8 mm e ripas de 27 mm (passo de
# 40 mm) com 22 mm de espessura, de cima a baixo. Blender: face de trás em y = 0 (parede),
# frente em y = -0,03, centro da face de trás na origem.
# ---------------------------------------------------------------------------
SLAT_SIZE = (1.20, 1.00)  # largura (x) e altura (y do site)
SLAT_DEPTH = 0.03
SLAT_BACKING = 0.008
SLAT_WIDTH = 0.027
SLAT_PITCH = 0.04


def check_slats(width: float, height: float) -> None:
    sk.finite_positive(width=width, height=height)
    if not (0.40 <= width <= 2.30 and 0.40 <= height <= 2.40):  # 2,30 m = 58 ripas, 590 triângulos
        raise ValueError("painel ripado: largura de 0,40 a 2,30 m e altura de 0,40 a 2,40 m")


def slat_centers(width: float) -> list[float]:
    """x do centro de cada ripa: o passo mais perto de SLAT_PITCH que divide a largura, com
    meio vão de feltro nas pontas."""
    count = max(2, round(width / SLAT_PITCH))
    pitch = width / count
    return [-width / 2.0 + pitch * (i + 0.5) for i in range(count)]


def build_slats(scene, model_id="slat_panel", color=DEFAULT_COLORS["slat_panel"], kind="slat_panel", width=SLAT_SIZE[0], height=SLAT_SIZE[1]):
    check_slats(width, height)
    paint = sk.paint_main(color, roughness=0.75, metallic=0.0)
    felt = sk.material(f"{model_id}_felt", "body_dark", roughness=0.9)
    slat_depth = SLAT_DEPTH - SLAT_BACKING
    b = sk.MeshBuilder()
    b.box((width, SLAT_BACKING, height), (0.0, -SLAT_BACKING / 2.0, 0.0), felt, drop=("+y",))
    for x in slat_centers(width):
        b.box((SLAT_WIDTH, slat_depth, height), (x, -SLAT_BACKING - slat_depth / 2.0, 0.0), paint, drop=("+y",))
    return check_budget(model_id, kind, [b.to_object(f"{model_id}_body", scene)])


# ---------------------------------------------------------------------------
# Apanhador de sonhos (dreamcatcher). Medidas do de 0,25 m de diâmetro; --diameter escala
# tudo. Blender: prego na origem, parede em y = 0, tudo pende para -Z, frente -Y.
# ---------------------------------------------------------------------------
DC_DIAMETER = 0.25
DC_TUBE = 0.006  # raio do aro
DC_HANG = 0.03  # do prego ao topo do aro
DC_SEGMENTS = 24  # gomos do aro
DC_SIDES = 5  # lados da seção do aro
DC_ANCHORS = 8  # pontos da trama no aro
DC_ROUNDS = 4  # voltas da trama (cada uma amarrada no meio dos fios da anterior)
DC_PULL = 0.76  # quanto cada volta é puxada para o centro
DC_STRING = 0.0025  # largura dos fios
# Penas: (ângulo no aro a partir de baixo, em graus; fio abaixo do aro; comprimento da pena;
# giro da pena, em graus). A do meio é a mais longa e chega a 0,55 m do prego.
DC_FEATHERS = ((0.0, 0.10, 0.165, 0.0), (-32.0, 0.06, 0.14, 5.0), (32.0, 0.06, 0.14, -4.0), (-62.0, 0.045, 0.11, 7.0), (62.0, 0.045, 0.11, -6.0))
DC_FEATHER_HALF = 0.016  # meia largura da pena mais larga
# Seção da pena: (fração do comprimento, fração da meia largura).
DC_FEATHER_STATIONS = ((0.06, 0.35), (0.25, 0.9), (0.55, 1.0), (0.82, 0.8), (0.95, 0.45))
DC_BEAD = 0.0065


def check_dreamcatcher(diameter: float) -> None:
    sk.finite_positive(diameter=diameter)
    if not 0.15 <= diameter <= 0.40:
        raise ValueError("apanhador: diâmetro de 0,15 a 0,40 m")


def ribbon(b: sk.MeshBuilder, start, end, width: float, mat) -> None:
    """Fio plano (um quad) de start a end, no plano da parede, visível pela frente (-Y)."""
    a, c = Vector(start), Vector(end)
    d = c - a
    side = d.cross(Vector((0.0, 1.0, 0.0))).normalized() * (width / 2.0)
    rows = [[a - side, a + side], [c - side, c + side]]
    if side.cross(d).y > 0.0:  # normal do quad = side x d; vira para a frente
        rows.reverse()
    b.grid(rows, mat, smooth=False)


def feather(b: sk.MeshBuilder, top: Vector, length: float, half_width: float, tilt: float, mat) -> None:
    """Pena achatada no plano da parede, pendurada de top para baixo (girada tilt graus), com
    espessura e nervura na frente e atrás (como a folha dos acessórios)."""
    t = math.radians(tilt)
    d = Vector((math.sin(t), 0.0, -math.cos(t)))
    n = FRONT_FACING
    w = n.cross(d)
    rows = [[top.copy()] * 4]
    for station, share in DC_FEATHER_STATIONS:
        p = top + d * (length * station)
        hw = half_width * share
        thick = 0.0015 * (1.0 - 0.5 * station)
        rows.append([p - w * hw, p - n * thick, p + w * hw, p + n * thick])
    rows.append([top + d * length] * 4)
    b.grid(rows, mat, wrap_points=True, smooth=False)


def build_dreamcatcher(scene, model_id="dreamcatcher", color=DEFAULT_COLORS["dreamcatcher"], kind="dreamcatcher", diameter=DC_DIAMETER):
    """Aro (paint_main), trama de fios planos em DC_ROUNDS voltas, laço até o prego, contas e
    penas pendentes."""
    check_dreamcatcher(diameter)
    paint = sk.paint_main(color, roughness=0.75, metallic=0.0)
    string = sk.material(f"{model_id}_string", "paper", roughness=0.85)
    plume = sk.material(f"{model_id}_feather", "body_light", roughness=0.85)
    bead = sk.material(f"{model_id}_bead", "accent", roughness=0.6)
    metal = sk.material(f"{model_id}_metal", "neutral_gray", roughness=0.6, metallic=0.2)
    ring = DC_DIAMETER / 2.0 - DC_TUBE  # raio do eixo do aro
    center = Vector((0.0, -DC_TUBE, -(DC_HANG + DC_DIAMETER / 2.0)))
    plane = center.y  # plano dos fios e das penas (o meio do aro)

    def on_ring(angle: float, radius: float) -> Vector:
        return center + Vector((radius * math.cos(angle), 0.0, radius * math.sin(angle)))

    b = sk.MeshBuilder()
    with b.transformed(Matrix.Scale(diameter / DC_DIAMETER, 4)):
        rows = []
        for k in range(DC_SEGMENTS + 1):  # a última fileira repete a primeira (emenda no topo, sob a conta)
            theta = math.pi / 2.0 + 2.0 * math.pi * k / DC_SEGMENTS
            u = Vector((math.cos(theta), 0.0, math.sin(theta)))
            axis = on_ring(theta, ring)
            rows.append(
                [axis + (u * math.cos(phi) + Vector((0.0, 1.0, 0.0)) * math.sin(phi)) * DC_TUBE for phi in (2.0 * math.pi * j / DC_SIDES for j in range(DC_SIDES))]
            )
        b.grid(rows, paint, wrap_points=True, smooth=True)

        anchors = [on_ring(math.pi / 2.0 + 2.0 * math.pi * k / DC_ANCHORS, ring - 0.3 * DC_TUBE) for k in range(DC_ANCHORS)]
        for _round in range(DC_ROUNDS):
            inner = [center + ((anchors[k] + anchors[(k + 1) % DC_ANCHORS]) / 2.0 - center) * DC_PULL for k in range(DC_ANCHORS)]
            for k in range(DC_ANCHORS):
                ribbon(b, anchors[k], inner[k], DC_STRING, string)
                ribbon(b, inner[k], anchors[(k + 1) % DC_ANCHORS], DC_STRING, string)
            anchors = inner
        for k in range(DC_ANCHORS):
            ribbon(b, anchors[k], anchors[(k + 1) % DC_ANCHORS], DC_STRING, string)

        top = on_ring(math.pi / 2.0, ring)
        nail = Vector((0.0, -0.0025, 0.0))
        for side in (-1.0, 1.0):
            ribbon(b, nail, top + Vector((side * 0.012, 0.0, 0.0)), DC_STRING, string)
        b.disc(0.0035, nail, metal, segments=8, facing="-y")
        acc.ball(b, top + Vector((0.0, -0.001, 0.0)), DC_BEAD * 1.2, bead, segments=6, steps=3)

        for angle, drop, length, tilt in DC_FEATHERS:
            a = math.radians(angle - 90.0)
            start = on_ring(a, ring)
            knot = start + Vector((0.0, 0.0, -DC_TUBE - drop))
            ribbon(b, start, knot, DC_STRING, string)
            acc.ball(b, knot, DC_BEAD, bead, segments=6, steps=3)
            feather(b, knot + Vector((0.0, 0.0, -DC_BEAD * 0.6)), length, DC_FEATHER_HALF, tilt, plume)
    return check_budget(model_id, kind, [b.to_object(f"{model_id}_body", scene)])


# ---------------------------------------------------------------------------
# Projetor de estrelas (star_projector). Base redonda (paint_main) com botão na frente e cúpula
# abaulada em emissive_accent. Medidas do de 0,113 m de altura; --scale escala tudo.
# ---------------------------------------------------------------------------
PROJ_BASE = ((0.050, 0.0), (0.055, 0.004), (0.055, 0.044), (0.052, 0.051), (0.046, 0.055), (0.040, 0.055))
PROJ_DOME = (0.045, 0.055, 0.058)  # raio, altura da borda e altura da cúpula
PROJ_DOME_STEPS = 6


def check_projector(scale: float) -> None:
    sk.finite_positive(scale=scale)
    if not 0.7 <= scale <= 1.6:
        raise ValueError("projetor: escala de 0,7 a 1,6")


def build_projector(scene, model_id="star_projector", color=DEFAULT_COLORS["star_projector"], kind="star_projector", scale=1.0):
    check_projector(scale)
    paint = sk.paint_main(color, roughness=0.6, metallic=0.1)
    glow = sk.emissive("emissive_accent")
    button = sk.material(f"{model_id}_button", "neutral_gray", roughness=0.6, metallic=0.2)
    radius, rim, rise = PROJ_DOME
    dome = [(radius * math.cos(t), rim + rise * math.sin(t)) for t in (math.pi / 2.0 * k / PROJ_DOME_STEPS for k in range(PROJ_DOME_STEPS))]
    dome.append((0.0, rim + rise))
    b = sk.MeshBuilder()
    with b.transformed(Matrix.Scale(scale, 4)):
        b.lathe(PROJ_BASE, (0.0, 0.0, 0.0), paint, segments=20)
        b.lathe(dome, (0.0, 0.0, 0.0), glow, segments=24)
        b.cylinder(0.0065, 0.004, (0.0, -0.0545, 0.024), button, segments=10, axis="y", drop=("+y",))
    return check_budget(model_id, kind, [b.to_object(f"{model_id}_body", scene)])


# ---------------------------------------------------------------------------
# Apoio de pulso (wrist_rest). Almofada de 0,44 x 0,08 x 0,02 m: lateral reta embaixo, ombro
# arredondado e tampo plano no meio (lê como abaulado). Sem face de baixo.
# ---------------------------------------------------------------------------
WRIST_SIZE = (0.44, 0.08)  # x e z do site
WRIST_HEIGHT = 0.02
WRIST_CORNER = 0.025
WRIST_CORNER_STEPS = 6
# Fileiras da borda, de baixo para cima: (recuo, fração da altura); a última fecha o tampo.
WRIST_ROWS = ((0.0, 0.0), (0.0, 0.42), (0.0025, 0.70), (0.0075, 0.90), (0.016, 1.0))


def check_wrist(width: float, depth: float, height: float) -> None:
    sk.finite_positive(width=width, depth=depth, height=height)
    if not (0.25 <= width <= 0.50 and 0.06 <= depth <= 0.12):
        raise ValueError("apoio de pulso: largura de 0,25 a 0,50 m e fundo de 0,06 a 0,12 m")
    if not 0.012 <= height <= 0.03:
        raise ValueError("apoio de pulso: altura de 12 a 30 mm")


def build_wrist(scene, model_id="wrist_rest", color=DEFAULT_COLORS["wrist_rest"], kind="wrist_rest", width=WRIST_SIZE[0], depth=WRIST_SIZE[1], height=WRIST_HEIGHT):
    check_wrist(width, depth, height)
    paint = sk.paint_main(color, roughness=0.9, metallic=0.0)
    rows = []
    for inset, rise in WRIST_ROWS:
        outline = rounded_outline(width - 2.0 * inset, depth - 2.0 * inset, WRIST_CORNER - inset, WRIST_CORNER_STEPS)
        rows.append([p + Vector((0.0, 0.0, height * rise)) for p, _n in outline])
    b = sk.MeshBuilder()
    b.grid(rows, paint, wrap_points=True, smooth=True)
    b.polygon(rows[-1], paint, facing="+z")
    return check_budget(model_id, kind, [b.to_object(f"{model_id}_body", scene)])


# ---------------------------------------------------------------------------
# Prévias em contexto
# ---------------------------------------------------------------------------
PREVIEW_WALL = "room_decor_preview_wall"


def context_previews(kind: str, model_id: str, scene: bpy.types.Scene) -> None:
    """Troca a prévia de alguns tipos por um mosaico em contexto."""
    model = [o for o in scene.objects if o.get(sk.TAG)]
    images = [acc.shot(f"{model_id}_0", model, scene, view=SPECS[kind].preview_view)]
    if kind == "slat_panel":
        with acc.helpers(scene, (PREVIEW_WALL, "wall", (1.8, 0.02, 1.5), (0.0, 0.01, 0.0))) as wall:
            images.append(acc.shot(f"{model_id}_1", [*model, *wall], scene, camera_at=((0.9, 0.3, 1.6), (0.0, 0.0, 0.0), 45.0)))
    elif kind == "dreamcatcher":
        with acc.helpers(scene, (PREVIEW_WALL, "wall", (0.6, 0.02, 0.8), (0.0, 0.01, -0.3))) as wall:
            images.append(acc.shot(f"{model_id}_1", [*model, *wall], scene, camera_at=((0.25, -0.24, 0.75), (0.0, -0.27, 0.0), 45.0)))
    elif kind == "star_projector":
        images.append(acc.shot(f"{model_id}_1", model, scene, night=True))
    elif kind == "wrist_rest":
        with (
            arm.imported_glb(acc.glb("deskmat"), scene) as mat,
            arm.imported_glb(acc.glb("keyboard_full"), scene) as keyboard,
        ):
            acc.place(mat, acc.site(0.0, -0.003, -0.10))
            acc.place(keyboard, acc.site(0.0, 0.0, -(KEYBOARD_DEPTH / 2.0 + 0.003 + WRIST_SIZE[1] / 2.0)))
            images.append(acc.shot(f"{model_id}_1", [*model, *mat, *keyboard], scene, view=(0.6, -1.3, 0.8)))
    sk.save_mosaic(images, model_id, columns=len(images))


# ---------------------------------------------------------------------------
# Folha de contato no quarto (--sheets)
# ---------------------------------------------------------------------------
SHEET_NAME = "room_decor_sheet"
# Lugares da folha de contato (sistema do site, com a origem da mesa em (0, 0, 0)): o tapete
# sob a mesa e a cadeira, o pufe sob a mesa à direita, o painel ripado atrás da mesa, o
# apanhador na parede de fundo à direita, o projetor no socket_extra e o apoio de pulso na
# frente do teclado, sobre o desk mat (+3 mm).
KEYBOARD_Z = 0.15
KEYBOARD_DEPTH = 0.13
DESKMAT_LIFT = 0.003
WRIST_Z = KEYBOARD_Z + KEYBOARD_DEPTH / 2.0 + 0.003 + WRIST_SIZE[1] / 2.0
SHEET = (
    ("room_basic", (0.0, 0.0, 0.0), 0.0),
    ("rug_fluffy", (0.0, 0.0, 0.50), 0.0),
    ("desk_120", (0.0, 0.0, 0.0), 0.0),
    ("stool", (0.26, 0.0, -0.03), 0.0),
    ("chair_gaming", (0.0, 0.0, 0.55), 180.0),
    ("slat_panel", (0.0, 1.30, -0.32), 0.0),
    ("dreamcatcher", (0.95, 1.80, -0.32), 0.0),
    ("monitor_27_flat", (0.0, 0.75, -0.12), 0.0),
    ("deskmat", (0.10, 0.75, 0.10), 0.0),
    ("keyboard_full", (-0.08, 0.75 + DESKMAT_LIFT, KEYBOARD_Z), 0.0),
    ("wrist_rest", (-0.08, 0.75 + DESKMAT_LIFT, WRIST_Z), 0.0),
    ("mouse_basic", (0.28, 0.75 + DESKMAT_LIFT, 0.15), 0.0),
    ("star_projector", (-0.48, 0.75, -0.12), 0.0),
)
SHEET_CAMERA = ((2.15, 1.75, 2.75), (0.05, 0.85, 0.15), 48.0)
SHEET_DESK = ((0.45, 1.12, 0.80), (-0.16, 0.78, 0.08), 38.0)  # de perto: projetor e apoio de pulso
SHEET_UNDER = ((1.35, 0.50, 1.25), (0.15, 0.30, -0.05), 42.0)  # o pufe sob a mesa


def sheets() -> None:
    """room_decor_sheet.png: os seis no quarto, de dia e de noite, mais o tampo de perto e o
    vão sob a mesa. Só lê os GLBs publicados."""
    sk.check_preview_names()
    scene = sk.build_scene()
    with contextlib.ExitStack() as stack:
        framed = []
        for model_id, (x, y, z), yaw in SHEET:
            objects = stack.enter_context(arm.imported_glb(acc.glb(model_id), scene))
            acc.place(objects, acc.site(x, y, z, yaw))
            framed += objects
        images = [
            acc.shot(f"{SHEET_NAME}_0", framed, scene, resolution=(1000, 750), camera_at=SHEET_CAMERA),
            acc.shot(f"{SHEET_NAME}_1", framed, scene, resolution=(1000, 750), camera_at=SHEET_CAMERA, night=True),
            acc.shot(f"{SHEET_NAME}_2", framed, scene, resolution=(1000, 750), camera_at=SHEET_DESK),
            acc.shot(f"{SHEET_NAME}_3", framed, scene, resolution=(1000, 750), camera_at=SHEET_UNDER),
        ]
    sk.save_mosaic(images, SHEET_NAME, columns=2)


# ---------------------------------------------------------------------------
# Parâmetros e execução
# ---------------------------------------------------------------------------

BUILDERS = {
    "rug_fluffy": (check_rug, build_rug),
    "stool": (check_stool, build_stool),
    "slat_panel": (check_slats, build_slats),
    "dreamcatcher": (check_dreamcatcher, build_dreamcatcher),
    "star_projector": (check_projector, build_projector),
    "wrist_rest": (check_wrist, build_wrist),
}
# Parâmetros de cada tipo: (opção, padrão, ajuda).
PARAMS = {
    "rug_fluffy": (
        ("--width", RUG_SIZE[0], "largura (m, x do site)"),
        ("--depth", RUG_SIZE[1], "fundo (m, z do site)"),
        ("--height", RUG_HEIGHT, "altura do pelo (m)"),
    ),
    "stool": (("--diameter", STOOL_DIAMETER, "diâmetro da almofada (m)"), ("--height", STOOL_HEIGHT, "altura total (m)")),
    "slat_panel": (("--width", SLAT_SIZE[0], "largura (m)"), ("--height", SLAT_SIZE[1], "altura (m)")),
    "dreamcatcher": (("--diameter", DC_DIAMETER, "diâmetro do aro (m); escala tudo"),),
    "star_projector": (("--scale", 1.0, "escala do projetor (0,7 a 1,6)"),),
    "wrist_rest": (
        ("--width", WRIST_SIZE[0], "largura (m, x do site)"),
        ("--depth", WRIST_SIZE[1], "fundo (m, z do site)"),
        ("--height", WRIST_HEIGHT, "altura (m)"),
    ),
}
CONTEXT_KINDS = ("slat_panel", "dreamcatcher", "star_projector", "wrist_rest")


def make_parser(kind: str = DEFAULT_KIND) -> sk.ArgumentParser:
    """Parâmetros do modelo de kind (os nomes são os argumentos de build). --kind entra com o
    próprio kind como padrão: escolher o modelo nunca conta como variante."""
    parser = sk.base_parser(
        SPECS[kind],
        "Quarto vestido e apoio de pulso da rodada 3b do Setupscape: --kind " + ", ".join(KINDS) + ". Cada tipo é um modelo-base.",
        color=DEFAULT_COLORS[kind],
    )
    parser.prog = "room_decor.py"
    parser.add_argument("--kind", choices=KINDS, default=kind, help="o modelo")
    for flag, default, text in PARAMS[kind]:
        parser.add_argument(flag, type=float, default=default, help=text)
    return parser


def pick_kind(argv: Sequence[str]) -> str:
    """O tipo pedido em --kind; sem ele, o do --id (modelo-base ou variante registrada em
    variants.json), senão o padrão."""
    pre = sk.ArgumentParser(prog="room_decor.py", add_help=False)
    pre.add_argument("--kind", choices=KINDS, default=None)
    pre.add_argument("--id", dest="model_id", default=None)
    known, _rest = pre.parse_known_args(list(argv))
    if known.kind is not None:
        return known.kind
    owner = sk.read_variants().get(known.model_id, known.model_id)
    return owner if owner in KINDS else DEFAULT_KIND


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica o modelo de --kind (com prévia, os tipos com contexto trocam a
    prévia por um mosaico). --sheets só grava a folha de contato no quarto."""
    args = list(sk.script_args() if argv is None else argv)
    if args == ["--sheets"]:
        sheets()
        return None
    kind = pick_kind(args)
    check, build = BUILDERS[kind]
    result = sk.run(SPECS[kind], make_parser(kind), check, build, args)
    if result is not None and result["preview"] is not None and kind in CONTEXT_KINDS:
        context_previews(kind, result["entry"]["id"], bpy.data.scenes[sk.BUILD_SCENE])
    return result


if __name__ == "__main__":
    main()
