"""interior_set: conferência e prévias do interior detalhado dos gabinetes.

Não exporta nem mexe no manifesto: importa os GLBs publicados em public/models, como o site.

1. Montagem. Para o pc_case_mid e cada variante de FAMILY do pc_case_mid.py, põe as peças
   internas nos encaixes, com os giros do contrato (docs/MODELOS_3D.md, "Interior do PC"), em até
   cinco tipos de configuração: "ar" (cooler torre, ou o baixo onde a torre não cabe), "torre
   dupla", "aio topo" e "aio frente" (bomba e cada radiador até o maior do lugar, centrado no
   encaixe, com as mangueiras pela receita do site) e "gpu vertical" (riser no
   socket_gpu_vertical). Em todas: a maior
   placa-mãe que cabe, memórias com RGB em todos os slots, gpu_3fan, a fonte no socket_psu,
   as ventoinhas em todos os socket_fan_* livres e os dois cabos extensores (o PCIe com a
   descida até o socket_floor, ou o socket_floor_vertical, como o site faz; o de plugue em L
   nos gabinetes de ANGLED_CABLE_CASES). Procura cruzamento triângulo contra triângulo (BVH)
   entre as peças e com o gabinete, menos os pares que se encostam de propósito (MATES;
   ventoinhas vizinhas só contam se entrarem uma na outra); a GPU confere com o gabinete
   1 mm à frente da parede de trás (encostar no suporte não conta) e o cabo PCIe, 6 mm acima
   (a ponta das fitas entra no piso). Imprime os triângulos e as chamadas de desenho (uma
   por material de cada malha) de cada montagem, com o gabinete, e confere que as regras
   daqui (cooler, radiadores, ventoinhas da frente, cabo) são as do CASE_INTERIOR do site
   (src/lib/models/interior-models.ts).
2. Folha de contato: as prévias dos modelos novos e revisados (CONTACT), em
   previews/interior_contato.png, e os 7 gabinetes montados "a ar" vistos de trás, em
   previews/interior_gabinetes.png.
3. Renders, duas vistas lado a lado: previews/interior_ar.png (pc_case_mid, o gabinete médio
   com a lateral de vidro, a ar: placa ATX, cooler torre, 4 memórias RGB, gpu_3fan, fonte,
   ventoinhas na frente e atrás e os cabos) e previews/interior_aio.png (case_panoramic com
   AIO de 360 no teto e a gpu_3fan na vertical), sem a lateral, o interior simplificado
   (<id>_lod_interior) e as part_fan_N.

--out <pasta> copia as imagens para a pasta.

Executar: veja tools/blender/README.md.
    blender --background --factory-startup --python tools/blender/interior_set.py
    blender --background --factory-startup --python tools/blender/interior_set.py -- --check-only
"""

from __future__ import annotations

import contextlib
import importlib
import math
import os
import re
import runpy
import shutil
import sys
from collections.abc import Sequence
from dataclasses import dataclass

import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

CASE = runpy.run_path(os.path.join(HERE, "pc_case_mid.py"))
ARM = runpy.run_path(os.path.join(HERE, "monitor_arm.py"))
DESK = runpy.run_path(os.path.join(HERE, "desk_set.py"))

CASE_IDS = ("pc_case_mid", *CASE["FAMILY"])
BOARDS = ("atx", "matx", "itx")  # do maior para o menor
LOW_COOLER_CASES = ("case_compact",)  # a torre não cabe até o vidro
GPU_ID = "gpu_3fan"
RAM_ID = "ram_stick_rgb"
FAN_IDS = {120: "fan_120_rgb", 140: "fan_140_rgb"}
RADIATORS = {1: "aio_rad_120", 2: "aio_rad_240", 3: "aio_rad_360"}
# Encaixes que ficam vazios com o radiador da frente (docs/MODELOS_3D.md, "Interior do PC"): no
# mini, o tanque das saídas fica logo abaixo da ventoinha da frente do topo.
RAD_FRONT_BLOCKS = {"case_mini": ("socket_fan_top_2",)}
# Gabinetes estreitos: a curva do cable_pcie passaria do vidro; vai o cabo com plugue em L.
ANGLED_CABLE_CASES = ("case_compact", "case_mini")

# Giros do contrato (docs/MODELOS_3D.md, "Interior do PC"), já no Blender: o X do site é o X do
# Blender, o Y do site é o Z do Blender e o Z do site é o -Y do Blender.
SITE_X_90 = Matrix.Rotation(math.pi / 2.0, 4, "X")  # rotation.x = +PI/2 (ventoinha e radiador na frente)
FAN_TURN = {
    "front": SITE_X_90,
    "rear": Matrix.Rotation(-math.pi / 2.0, 4, "X"),
    "bottom": Matrix.Rotation(math.pi, 4, "X"),
    "top": Matrix.Identity(4),
}
GPU_TURN = Matrix.Rotation(-math.pi / 2.0, 4, "Z")  # rotation.y = -PI/2
# Euler(0, -PI/2, -PI/2, "ZYX") do site: Rz(-90) depois de Ry(-90); Rz do site é Ry(-giro) no Blender.
GPU_VERTICAL_TURN = Matrix.Rotation(math.pi / 2.0, 4, "Y") @ Matrix.Rotation(-math.pi / 2.0, 4, "Z")
# Radiador na frente: rotation (PI/2, PI, 0) do site, com o tanque das saídas em cima.
FRONT_RAD_TURN = SITE_X_90 @ Matrix.Rotation(math.pi, 4, "Z")
AWAY = Vector((-1.0, 0.0, 0.0))  # da placa para o vidro (-X do gabinete; +X se espelhado)

# Mangueiras (receita do site, docs/MODELOS_3D.md, "Interior do PC"): para cada par de saídas,
# CatmullRomCurve3 centrípeta pelos pontos [A, A + a * STUB[0], M, B + b * STUB[1], B], com A
# e B as saídas da bomba e do radiador, a e b as direções delas e M o meio dos dois do meio
# afastado da placa por LIFT; tubo de HOSE_RADIUS. Pares: a saída da bomba mais perto do
# radiador vai na saída do radiador mais perto da placa; a outra mangueira ganha SPREAD a
# mais de afastamento e passa por fora.
HOSE_RADIUS = 0.006
HOSE_STUB = (0.012, 0.03)  # bomba, radiador
HOSE_LIFT = 0.03
HOSE_SPREAD = 0.016
HOSE_SEGMENTS = 48
HOSE_SIDES = 10
HOSE_TRIM = 2  # segmentos das pontas fora da conferência (encostam nas saídas)
HOSE_MATERIAL = "interior_set_hose"

# Pares que se encostam de propósito (tipos das peças; "case" é o gabinete).
MATES = {
    frozenset(pair)
    for pair in (
        ("mb", "cooler"),
        ("mb", "ram"),
        ("mb", "cable_24pin"),
        ("gpu", "cable_pcie"),
        ("gpu", "riser"),
        ("case", "psu"),  # a fonte afunda no piso, sob a cobertura
        ("case", "fan"),
        ("case", "radiator"),
        ("case", "cable_24pin"),  # entra na bandeja
        ("case", "riser"),  # a fita entra na cobertura
    )
}
# Pares que podem se encostar lado a lado (ventoinhas vizinhas a 120 mm de passo): só conta
# cruzamento se as caixas envolventes entrarem mais que TOUCH uma na outra.
TOUCHING = {frozenset(("fan",))}
TOUCH = 0.0005
GPU_GAP = 0.001  # a GPU confere com o gabinete 1 mm à frente da parede de trás
# O cabo PCIe confere com o gabinete erguido 6 mm: a ponta das fitas (cable_ext.FOOT_INTO, 5 mm)
# entra no piso de propósito; o resto (o vidro, as paredes) conta.
CABLE_LIFT = 0.006

# Folha de contato: os modelos novos e revisados, nesta ordem (CONTACT_COLUMNS por linha).
CONTACT = (
    "mb_atx", "mb_matx", "mb_itx", "cooler_tower", "cooler_tower_dual",
    "cooler_low", "aio_pump", "aio_rad_120", "aio_rad_240", "aio_rad_360",
    "ram_stick", "ram_stick_rgb", "gpu_2fan", "gpu_3fan", "gpu_1fan",
    "gpu_blower", "gpu_riser", "psu_atx", "psu_sfx", "fan_120",
    "fan_120_rgb", "fan_140", "fan_140_rgb", "cable_24pin", "cable_pcie",
    "cable_pcie_angled", "cable_pcie_vertical",
)  # fmt: skip
CONTACT_ID = "interior_contato"
CONTACT_COLUMNS = 6
SHRINK = 2  # cada prévia (800 x 600) entra nos mosaicos com metade do lado

# Do centro para a câmera, sempre pela lateral aberta (-X): de frente aparecem as memórias
# (o cooler torre as esconde de trás); de trás, as ventoinhas da frente por dentro e a fonte;
# de baixo, o radiador do teto e as mangueiras.
FROM_FRONT = (-1.0, -0.75, 0.45)
FROM_BEHIND = (-1.0, 0.5, 0.5)
FROM_BELOW = (-1.0, 0.45, 0.08)
RENDER_SUN = (-0.7, -0.3, 1.2)  # o sol entra pela lateral aberta
# Renders do interior (id -> gabinete, configuração, vistas lado a lado): o de ar no gabinete
# médio com a lateral de vidro (a fonte fica à mostra, sem cobertura) e o de water cooler no
# panorâmico.
RENDERS = {
    "interior_ar": ("pc_case_mid", {}, (FROM_FRONT, FROM_BEHIND)),
    "interior_aio": (
        "case_panoramic",
        {"cooler": None, "radiator": "top", "vertical_gpu": True, "skip_fans": ("top",)},
        (FROM_FRONT, FROM_BELOW),
    ),
}
RENDER_RESOLUTION = (1600, 1200)
CASES_ID = "interior_gabinetes"  # os 7 gabinetes com o interior "ar", 4 por linha
CASES_COLUMNS = 4
HIDE_PARTS = ("part_glass_panel", "part_side_panel", "part_fan_")  # prefixos escondidos nos renders


@dataclass
class Piece:
    """Uma peça montada: tipo (para MATES), nome e objetos importados."""

    kind: str
    name: str
    objects: list[bpy.types.Object]


@dataclass
class Build:
    """Uma configuração de montagem num gabinete."""

    name: str
    cooler: str | None = "cooler_tower"
    radiator: str = ""  # "top" ou "front"
    radiator_fans: int = 0  # ventoinhas do radiador (0: o maior do lugar)
    vertical_gpu: bool = False
    skip_fans: tuple[str, ...] = ()  # lugares sem ventoinha (o radiador fica neles)
    skip_sockets: tuple[str, ...] = ()  # encaixes de ventoinha vazios (RAD_FRONT_BLOCKS)


def glb(model_id: str) -> str:
    path = os.path.join(sk.MODELS_DIR, f"{model_id}.glb")
    if not os.path.exists(path):
        raise RuntimeError(f"interior_set: falta {path}")
    return path


def base_name(obj: bpy.types.Object) -> str:
    """Nome sem o sufixo .001 que o Blender põe em nomes repetidos."""
    return obj.name.split(".")[0]


def sockets_of(objects: Sequence[bpy.types.Object]) -> dict[str, Vector]:
    return {base_name(o): o.matrix_world.translation.copy() for o in objects if base_name(o).startswith("socket_")}


def place(objects: Sequence[bpy.types.Object], matrix: Matrix) -> None:
    for obj in objects:
        if obj.parent is None:
            obj.matrix_world = matrix @ obj.matrix_world
    for layer in {scene.view_layers[0] for obj in objects for scene in obj.users_scene}:
        layer.update()


def anchored(turn: Matrix, local: Vector, target: Vector) -> Matrix:
    """Matriz que gira a peça por turn e leva o ponto local (dela, sem giro) até target."""
    return Matrix.Translation(target - (turn @ local)) @ turn


def catmull_rom(points: Sequence[Vector], t: float) -> Vector:
    """Ponto t (0 a 1) da CatmullRomCurve3 centrípeta aberta do three.js."""
    count = len(points)
    position = (count - 1) * t
    index = min(int(math.floor(position)), count - 2)
    weight = position - index
    p1, p2 = points[index], points[index + 1]
    p0 = points[index - 1] if index > 0 else 2.0 * points[0] - points[1]
    p3 = points[index + 2] if index + 2 < count else 2.0 * points[-1] - points[-2]
    dt0 = (p1 - p0).length_squared ** 0.25
    dt1 = (p2 - p1).length_squared ** 0.25
    dt2 = (p3 - p2).length_squared ** 0.25
    dt1 = dt1 if dt1 >= 1e-4 else 1.0
    dt0 = dt0 if dt0 >= 1e-4 else dt1
    dt2 = dt2 if dt2 >= 1e-4 else dt1
    t1 = ((p1 - p0) / dt0 - (p2 - p0) / (dt0 + dt1) + (p2 - p1) / dt1) * dt1
    t2 = ((p2 - p1) / dt1 - (p3 - p1) / (dt1 + dt2) + (p3 - p2) / dt2) * dt1
    w = weight
    return p1 + t1 * w + (-3.0 * p1 + 3.0 * p2 - 2.0 * t1 - t2) * w * w + (2.0 * p1 - 2.0 * p2 + t1 + t2) * w**3


def spaced(points: Sequence[Vector], count: int) -> list[Vector]:
    """count + 1 pontos da curva igualmente espaçados no comprimento (como getPointAt)."""
    dense = [catmull_rom(points, k / 400.0) for k in range(401)]
    lengths = [0.0]
    for a, b in zip(dense, dense[1:]):
        lengths.append(lengths[-1] + (b - a).length)
    result, j = [], 0
    for k in range(count + 1):
        target = lengths[-1] * k / count
        while j < len(lengths) - 2 and lengths[j + 1] < target:
            j += 1
        span = lengths[j + 1] - lengths[j]
        f = (target - lengths[j]) / span if span > 0 else 0.0
        result.append(dense[j].lerp(dense[j + 1], f))
    return result


def hose_paths(pump: dict[str, Vector], pump_out: Vector, rad: dict[str, Vector], rad_out: Vector) -> list[list[Vector]]:
    """As duas mangueiras pela receita do site (pontos no Blender)."""
    names = ("socket_hose_a", "socket_hose_b")
    rad_center = (rad[names[0]] + rad[names[1]]) / 2.0
    pump_ends = sorted((pump[name] for name in names), key=lambda p: (p - rad_center).length)
    rad_ends = sorted((rad[name] for name in names), key=lambda p: p.dot(AWAY))
    paths = []
    for index, (a, b) in enumerate(zip(pump_ends, rad_ends)):
        a1, b1 = a + pump_out * HOSE_STUB[0], b + rad_out * HOSE_STUB[1]
        middle = (a1 + b1) / 2.0 + AWAY * (HOSE_LIFT + index * HOSE_SPREAD)
        paths.append(spaced([a, a1, middle, b1, b], HOSE_SEGMENTS))
    return paths


def hose(scene: bpy.types.Scene, name: str, points: Sequence[Vector]) -> bpy.types.Object:
    builder = sk.MeshBuilder()
    profile = [
        (HOSE_RADIUS * math.cos(2.0 * math.pi * k / HOSE_SIDES), HOSE_RADIUS * math.sin(2.0 * math.pi * k / HOSE_SIDES))
        for k in range(HOSE_SIDES)
    ]
    direction = (points[1] - points[0]).normalized()
    up = Vector((1.0, 0.0, 0.0)) if abs(direction.x) < 0.9 else Vector((0.0, 1.0, 0.0))
    builder.sweep(profile, points, sk.material(HOSE_MATERIAL, "body_dark", roughness=0.7), up=up, caps=(False, False))
    return builder.to_object(name, scene)


class Assembly:
    """Importa e posiciona as peças de uma montagem; apaga tudo na saída."""

    def __init__(self, scene: bpy.types.Scene, stack: contextlib.ExitStack, checking: bool = False) -> None:
        self.scene = scene
        self.stack = stack
        self.checking = checking
        self.pieces: list[Piece] = []
        self.extra: list[bpy.types.Object] = []

    def load(self, kind: str, model_id: str, matrix: Matrix | None = None, name: str | None = None) -> Piece:
        objects = self.stack.enter_context(ARM["imported_glb"](glb(model_id), self.scene))
        if matrix is not None:
            place(objects, matrix)
        piece = Piece(kind, name or model_id, objects)
        self.pieces.append(piece)
        return piece

    def hose(self, name: str, points: Sequence[Vector]) -> Piece:
        """Mangueira desenhada; na conferência, sem as pontas que encostam nas saídas."""
        if self.checking:
            points = points[HOSE_TRIM:-HOSE_TRIM]
        obj = hose(self.scene, f"interior_set_{name}", points)
        self.extra.append(obj)
        piece = Piece("hose", name, [obj])
        self.pieces.append(piece)
        return piece

    def close(self) -> None:
        for obj in self.extra:
            mesh = obj.data
            bpy.data.objects.remove(obj, do_unlink=True)
            bpy.data.meshes.remove(mesh)


def case_detail(case_id: str) -> tuple[str, object]:
    """Tipo do gabinete e a linha dele em pc_case_mid.DETAIL."""
    kind = CASE["FAMILY"].get(case_id, {}).get("kind", CASE["CLASSIC"])
    return kind, CASE["DETAIL"][kind]


def builds_for(case_id: str, sockets: dict[str, Vector]) -> list[Build]:
    """As configurações que o gabinete aceita."""
    tower = case_id not in LOW_COOLER_CASES
    builds = [Build("ar", cooler="cooler_tower" if tower else "cooler_low")]
    if tower:
        builds.append(Build("torre dupla", cooler="cooler_tower_dual"))
    _kind, detail = case_detail(case_id)
    for where, largest in (("top", detail.rad_top), ("front", detail.rad_front)):
        blocked = RAD_FRONT_BLOCKS.get(case_id, ()) if where == "front" else ()
        for fans in range(1, largest + 1):  # os menores ficam centrados no mesmo encaixe
            name = f"aio {'topo' if where == 'top' else 'frente'} {120 * fans}"
            builds.append(Build(name, None, where, fans, skip_fans=(where,), skip_sockets=blocked))
    if "socket_gpu_vertical" in sockets:
        builds.append(Build("gpu vertical", cooler="cooler_tower" if tower else "cooler_low", vertical_gpu=True))
    return builds


def fan_places(sockets: dict[str, Vector]) -> list[tuple[str, str, Vector]]:
    """(nome do socket, lugar, posição) de cada ventoinha."""
    places = []
    for name, position in sorted(sockets.items()):
        if name.startswith("socket_fan_"):
            where = name.removeprefix("socket_fan_").split("_")[0]
            places.append((name, where, position))
    return places


def lay_cable(piece: Piece, cable_id: str, floor: float) -> None:
    """Descida do cabo PCIe até o piso, como o site faz (docs/MODELOS_3D.md, "Interior do PC"): o nó
    <id>_foot vai para a altura floor (relativa ao plugue) e o <id>_drop estica em y do
    topo dele até lá. No Blender, o y do site é o Z local dos nós."""
    nodes = {base_name(obj): obj for obj in piece.objects}
    drop, foot = nodes[f"{cable_id}_drop"], nodes[f"{cable_id}_foot"]
    top, rest = drop.location.z, foot.location.z
    if floor >= top:
        raise RuntimeError(f"{cable_id}: o piso ({floor:.3f}) fica acima do começo da descida ({top:.3f})")
    drop.scale.z = (top - floor) / (top - rest)
    foot.location.z = floor
    for layer in {scene.view_layers[0] for scene in drop.users_scene}:
        layer.update()


def assemble(assembly: Assembly, case_id: str, build: Build) -> None:
    """Monta a configuração build no gabinete case_id (na origem, sem espelhar)."""
    case = assembly.load("case", case_id)
    for obj in case.objects:  # o interior simplificado e as ventoinhas simples saem quando o detalhado entra
        if base_name(obj).endswith("_lod_interior") or base_name(obj).startswith("part_fan_"):
            obj.hide_render = True
    sockets = sockets_of(case.objects)
    board = next(size for size in BOARDS if f"socket_mb_{size}" in sockets)
    mb = assembly.load("mb", f"mb_{board}", Matrix.Translation(sockets[f"socket_mb_{board}"]))
    mb_sockets = sockets_of(mb.objects)
    cpu = mb_sockets["socket_cpu"]
    if build.cooler is not None:
        assembly.load("cooler", build.cooler, Matrix.Translation(cpu))
    for name, position in sorted(mb_sockets.items()):
        if name.startswith("socket_ram_"):
            assembly.load("ram", RAM_ID, Matrix.Translation(position), name=f"{RAM_ID} {name[-1]}")
    assembly.load("cable_24pin", "cable_24pin", Matrix.Translation(mb_sockets["socket_24pin"]))
    gpu = assembly.load("gpu", GPU_ID)
    gpu_local = sockets_of(gpu.objects)
    if build.vertical_gpu:
        assembly.load("riser", "gpu_riser", Matrix.Translation(sockets["socket_gpu_vertical"]))
        place(gpu.objects, anchored(GPU_VERTICAL_TURN, gpu_local["socket_pcie"], sockets["socket_gpu_vertical"]))
        cable, floor = "cable_pcie_vertical", sockets["socket_floor_vertical"]
    else:
        place(gpu.objects, anchored(GPU_TURN, gpu_local["socket_pcie"], mb_sockets["socket_pcie_x16"]))
        cable = "cable_pcie_angled" if case_id in ANGLED_CABLE_CASES else "cable_pcie"
        floor = sockets["socket_floor"]
    power = sockets_of(gpu.objects)["socket_power"]
    lay_cable(assembly.load("cable_pcie", cable, Matrix.Translation(power)), cable, floor.z - power.z)
    kind_name, detail = case_detail(case_id)
    if "socket_psu" in sockets:
        psu = "psu_sfx" if detail.psu == "sfx" else "psu_atx"
        assembly.load("psu", psu, Matrix.Translation(sockets["socket_psu"]))
    big_front = kind_name in CASE["KINDS"] and CASE["KINDS"][kind_name].front_fan_radius == CASE["FAN140"]
    for name, where, position in fan_places(sockets):
        if where in build.skip_fans or name in build.skip_sockets:
            continue
        size = 140 if where == "front" and big_front else 120
        assembly.load("fan", FAN_IDS[size], Matrix.Translation(position) @ FAN_TURN[where], name=name)
    if build.radiator:
        fans = build.radiator_fans or (detail.rad_top if build.radiator == "top" else detail.rad_front)
        turn = Matrix.Identity(4) if build.radiator == "top" else FRONT_RAD_TURN
        rad = assembly.load("radiator", RADIATORS[fans], Matrix.Translation(sockets[f"socket_rad_{build.radiator}"]) @ turn)
        pump = assembly.load("pump", "aio_pump", Matrix.Translation(cpu))
        pump_out = Vector((0.0, 0.0, 1.0))  # saídas da bomba: +Y do site
        rad_out = turn.to_3x3() @ Vector((0.0, 0.0, -1.0))  # saídas do radiador: -Y do site, giradas
        paths = hose_paths(sockets_of(pump.objects), pump_out, sockets_of(rad.objects), rad_out)
        for index, points in enumerate(paths, start=1):
            assembly.hose(f"hose_{index}", points)


def tree(objects: Sequence[bpy.types.Object]):
    return DESK["mesh_tree"](objects)


def meshes(piece: Piece) -> list[bpy.types.Object]:
    return [obj for obj in piece.objects if obj.type == "MESH" and not obj.hide_render]


def nudged(objects: Sequence[bpy.types.Object], offset: Vector):
    """BVH das peças deslocadas (só para a conferência)."""
    place(objects, Matrix.Translation(offset))
    try:
        return tree(objects)
    finally:
        place(objects, Matrix.Translation(-offset))


def collisions(assembly: Assembly) -> list[str]:
    """Pares de peças que se cruzam, fora de MATES."""
    problems = []
    trees = {id(piece): tree(piece.objects) for piece in assembly.pieces}
    pieces = assembly.pieces
    for i, first in enumerate(pieces):
        for second in pieces[i + 1 :]:
            pair = frozenset((first.kind, second.kind))
            if pair in MATES or first.kind == second.kind == "case":
                continue
            if pair in TOUCHING:
                (low_a, high_a), (low_b, high_b) = (sk.world_bounds(meshes(p)) for p in (first, second))
                if all(min(high_a[k], high_b[k]) - max(low_a[k], low_b[k]) > TOUCH for k in range(3)):
                    problems.append(f"{first.name} x {second.name}")
                continue
            a, b = trees[id(first)], trees[id(second)]
            if "case" in (first.kind, second.kind) and "gpu" in (first.kind, second.kind):
                gpu = first if first.kind == "gpu" else second
                b = nudged(gpu.objects, Vector((0.0, -GPU_GAP, 0.0)))  # 1 mm para a frente
                a = trees[id(first if gpu is second else second)]
            if "case" in (first.kind, second.kind) and "cable_pcie" in (first.kind, second.kind):
                cable = first if first.kind == "cable_pcie" else second
                b = nudged(cable.objects, Vector((0.0, 0.0, CABLE_LIFT)))  # sem a ponta que entra no piso
                a = trees[id(first if cable is second else second)]
            if a is not None and b is not None and a.overlap(b):
                problems.append(f"{first.name} x {second.name}")
    return problems


def check_case(case_id: str) -> list[str]:
    problems = []
    scene = sk.build_scene()
    with contextlib.ExitStack() as stack:
        probe = stack.enter_context(ARM["imported_glb"](glb(case_id), scene))
        builds = builds_for(case_id, sockets_of(probe))
    for build in builds:
        scene = sk.build_scene()
        with contextlib.ExitStack() as stack:
            assembly = Assembly(scene, stack, checking=True)
            try:
                assemble(assembly, case_id, build)
                found = collisions(assembly)
                visible = [obj for piece in assembly.pieces for obj in meshes(piece)]
                triangles = sk.count_triangles(visible)
                # Uma chamada de desenho por material de cada malha (como o three.js desenha o GLB).
                draws = sum(len({slot.material for slot in obj.material_slots}) for obj in visible)
            finally:
                assembly.close()
        result = ", ".join(found) if found else "nada se cruza"
        print(f"{case_id} ({build.name}): {triangles} triângulos e {draws} desenhos com o gabinete; {result}")
        problems += [f"{case_id} ({build.name}): {item}" for item in found]
    return problems


def load_preview(model_id: str) -> np.ndarray:
    path = os.path.join(sk.PREVIEWS_DIR, f"{model_id}.png")
    image = bpy.data.images.load(path, check_existing=False)
    try:
        width, height = image.size
        pixels = np.array(image.pixels[:], dtype=np.float32).reshape(height, width, 4)
    finally:
        bpy.data.images.remove(image)
    return shrunk(pixels)


def shrunk(pixels: np.ndarray) -> np.ndarray:
    height, width = pixels.shape[:2]
    k = SHRINK
    return pixels.reshape(height // k, k, width // k, k, 4).mean(axis=(1, 3))


def mosaic(tiles: list[np.ndarray], name: str, columns: int) -> str:
    """sk.save_mosaic com as casas vazias da última linha na cor do fundo das prévias."""
    background = np.empty_like(tiles[0])
    background[:] = tiles[0][-1, -1]  # canto de cima à direita (os pixels começam embaixo)
    return sk.save_mosaic(tiles + [background] * (-len(tiles) % columns), name, columns=columns)


def contact_sheet() -> str:
    return mosaic([load_preview(model_id) for model_id in CONTACT], CONTACT_ID, CONTACT_COLUMNS)


def cases_sheet() -> str:
    """Mosaico dos 7 gabinetes com o interior "ar" montado pelos encaixes."""
    tiles = []
    for case_id in CASE_IDS:
        tower = case_id not in LOW_COOLER_CASES
        build = Build("ar", cooler="cooler_tower" if tower else "cooler_low")
        tiles.append(shrunk(sk.take_pixels(render(f"{CASES_ID}_{case_id}", case_id, build, FROM_BEHIND, (800, 600)))))
    return mosaic(tiles, CASES_ID, CASES_COLUMNS)


def render(
    render_id: str, case_id: str, build: Build, view: Sequence[float], resolution: tuple[int, int] = RENDER_RESOLUTION
) -> str:
    """Render do interior montado, sem a lateral, o interior simplificado e as part_fan_N."""
    scene = sk.build_scene()
    with contextlib.ExitStack() as stack:
        assembly = Assembly(scene, stack)
        try:
            assemble(assembly, case_id, build)
            objects = [obj for piece in assembly.pieces for obj in piece.objects if obj.type == "MESH"]
            hide = [
                obj.name
                for obj in objects
                if base_name(obj).startswith(HIDE_PARTS) or base_name(obj).endswith("_lod_interior")
            ]
            path = sk.render_preview(render_id, objects, scene, resolution, view=view, hide=hide, sun_from=RENDER_SUN)
        finally:
            assembly.close()
    return path


SITE_RULES = os.path.join(sk.REPO_ROOT, "src", "lib", "models", "interior-models.ts")


def site_rules(case_id: str) -> dict[str, str]:
    """O que esta conferência monta em case_id, como o CASE_INTERIOR do site escreve."""
    kind_name, detail = case_detail(case_id)
    big_front = kind_name in CASE["KINDS"] and CASE["KINDS"][kind_name].front_fan_radius == CASE["FAN140"]
    return {
        "frontFan": "0.14" if big_front else "0.12",
        "radiatorTop": str(detail.rad_top),
        "radiatorFront": str(detail.rad_front),
        "tower": "false" if case_id in LOW_COOLER_CASES else "true",
        "verticalGpu": "true" if detail.vertical_gpu else "false",
        "radiatorFrontBlocks": "[" + ", ".join(f'"{name}"' for name in RAD_FRONT_BLOCKS.get(case_id, ())) + "]",
        "pcieCable": '"cable_pcie_angled"' if case_id in ANGLED_CABLE_CASES else '"cable_pcie"',
    }


def site_rule_problems() -> list[str]:
    """Diferenças entre as regras daqui e o CASE_INTERIOR de src/lib/models/interior-models.ts
    (o que o site vai montar): os dois mudam juntos."""
    with open(SITE_RULES, encoding="utf-8") as handle:
        text = handle.read()
    start = text.index("export const CASE_INTERIOR")
    table = text[start : text.index("\n};", start)]
    problems = []
    for case_id in CASE_IDS:
        found = re.search(rf"^  {case_id}: \{{\n(.*?)^  \}},", table, re.M | re.S)
        if found is None:
            problems.append(f"{case_id}: fora do CASE_INTERIOR")
            continue
        fields = dict(re.findall(r"^\s+(\w+): (.*),$", found.group(1), re.M))
        for name, expected in site_rules(case_id).items():
            if fields.get(name) != expected:
                problems.append(f"{case_id}: CASE_INTERIOR.{name} = {fields.get(name)}, aqui {expected}")
    return problems


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Confere as montagens e gera a folha de contato e os renders (None com --help)."""
    parser = sk.ArgumentParser(prog="interior_set.py", description="Interior detalhado dos gabinetes")
    parser.add_argument("--check-only", action="store_true", help="só as conferências, sem imagens")
    parser.add_argument("--no-check", action="store_true", help="só as imagens, sem as conferências")
    parser.add_argument("--out", help="pasta para copiar a folha de contato e os renders")
    args = sk.parse_args(parser, argv)
    if args is None:
        return None
    sk.check_preview_names()  # antes de limpar a cena de trabalho
    problems: list[str] = []
    if not args.no_check:
        rules = site_rule_problems()
        for problem in rules:
            print(f"interior_set: regra diferente do site: {problem}")
        problems += rules
        for case_id in CASE_IDS:
            problems += check_case(case_id)
    paths: list[str] = []
    if not args.check_only:
        paths = [contact_sheet(), cases_sheet()]
        for render_id, (case_id, options, views) in RENDERS.items():
            build = Build(render_id, **options)
            tiles = [sk.take_pixels(render(f"{render_id}_{k}", case_id, build, view)) for k, view in enumerate(views)]
            paths.append(mosaic(tiles, render_id, len(tiles)))
        if args.out:
            os.makedirs(args.out, exist_ok=True)
            for path in paths:
                shutil.copy(path, args.out)
    print("interior_set: " + (f"{len(problems)} problema(s)" if problems else "nada se cruza e as regras batem com o site"))
    return {"problems": problems, "paths": paths}


if __name__ == "__main__":
    main(sk.script_args())
