"""desk_set: conferência e prévias das seis mesas (não exporta nem mexe no manifesto).

1. Interpenetração. Para cada mesa (desk_120, desk_140, desk_160, desk_120_drawers,
   desk_160_drawers e desk_l), monta como o site: o quarto room_basic na origem, a mesa na origem dela no
   site (STYLE_KIT, "Rodada 2: contrato das mesas"), monitor, teclado e mouse nos
   encaixes, a luminária no socket_extra (na desk_l, sobre o braço), a cadeira no
   socket_chair girada 180 graus e o gabinete espelhado em x (como no site), uma vez no
   chão na posição do contrato e outra no socket_pc. Cada peça sobe 1 mm sobre o que a
   apoia (a mesa sobre o chão, as peças sobre o tampo), para apoio não contar como
   cruzamento, e cada par de peças passa por um teste triângulo contra triângulo (BVH).
   A conferência roda com cada cadeira de CHAIRS (chair_gaming e chair_ergonomic), ou
   só com a de --chair.
   Também confere as caixas livres do contrato: o espaço do gabinete no chão (até
   0,47 m; na desk_160_drawers, ao lado da mesa, à direita do gaveteiro da direita, na
   largura do gabinete mais largo) e o vão das pernas da cadeira (x a 0,35 m do socket_chair, z a partir de 0
   ou, na desk_120_drawers, de 0,23, à frente do gaveteiro, até 0,65 m), procurando
   triângulos e vértices da mesa dentro delas. As caixas encolhem 1 mm em cada face, para
   encostar na divisa (a frente dos puxadores em z 0,23) não contar como invasão. E o
   contrário: tudo o que a cadeira põe sob o tampo principal (atrás da borda da frente
   dele) tem de ficar dentro do vão das pernas da cadeira, que aqui cresce 2 mm em cada
   face (a cadeira sobe 1 mm); braço ou assento acima de 0,65 m ali conta como problema.
2. tools/blender/previews/desk_set.png: as seis mesas, sem nada em cima, em duas
   fileiras (atrás 120, 140 e 160; na frente a com gaveteiro, a com dois gaveteiros e a em
   L), de frente e do alto.
3. tools/blender/previews/desk_l_set.png: a desk_l montada (monitor, teclado, mouse,
   gabinete no socket_pc com a GPU dentro, luminária no braço e cadeira) no quarto, lado a
   lado pelas duas câmeras do site: 3/4 (à esquerda; nela a cadeira esconde o braço) e
   frontal (à direita). A cadeira é a chair_gaming, ou a de --chair.

Executar: veja tools/blender/README.md.
    blender --background --factory-startup --python tools/blender/desk_set.py
    blender --background --factory-startup --python tools/blender/desk_set.py -- --check-only
    blender --background --factory-startup --python tools/blender/desk_set.py -- --check-only --chair chair_ergonomic
"""

from __future__ import annotations

import importlib
import itertools
import os
import runpy
import sys
from collections.abc import Sequence

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

SET_ID = "desk_set"
L_SET_ID = "desk_l_set"
PILOT = runpy.run_path(os.path.join(HERE, "pilot_set.py"))
DESK_MODULE = runpy.run_path(os.path.join(HERE, "desk_120.py"))
SHAPES = DESK_MODULE["SHAPES"]

DESKS = ("desk_120", "desk_140", "desk_160", "desk_120_drawers", "desk_160_drawers", "desk_l")
# Do contrato, no sistema do site: origem de cada mesa e gabinete no chão (relativo à mesa).
DESK_ORIGIN = {
    "desk_120": (0.0, 0.0, 0.0),
    "desk_140": (0.0, 0.0, 0.05),
    "desk_160": (0.0, 0.0, 0.05),
    "desk_120_drawers": (0.0, 0.0, 0.0),
    "desk_160_drawers": (0.0, 0.0, 0.05),
    "desk_l": (0.0, 0.0, 0.0),
}
PC_FLOOR = {
    "desk_120": (0.40, 0.0, -0.05),
    "desk_140": (0.48, 0.0, -0.08),
    "desk_160": (0.58, 0.0, -0.08),
    "desk_120_drawers": (0.40, 0.0, -0.05),
    "desk_160_drawers": (0.885, 0.0, -0.08),  # ao lado da mesa: 1 cm à direita do gaveteiro
    "desk_l": (0.58, 0.0, -0.05),
}
# Caixas livres do contrato (relativas à mesa, sistema do site).
PC_FLOOR_FREE = (0.125, 0.25, 0.47)  # à esquerda do gabinete, à frente dele, altura
CHAIR_FREE = (0.35, 0.65)  # meia largura em volta do socket_chair, altura
CHAIR_FREE_FROM = {"desk_120_drawers": 0.23}  # z onde o vão começa (os outros: 0)
# Face interna das pernas da direita (na desk_160_drawers, a do gaveteiro da direita).
LEG_INNER_FACE = {
    "desk_120": 0.525,
    "desk_140": 0.625,
    "desk_160": 0.725,
    "desk_120_drawers": 0.525,
    "desk_160_drawers": 0.39,
    "desk_l": 0.725,
}
# Face de fora do gaveteiro da direita (x relativo, sistema do site), das medidas do desk_120.py.
PEDESTAL_OUTER_FACE = {
    desk_id: DESK_MODULE["twin_bounds"](shape.width, shape.depth)[1][1]
    for desk_id, shape in SHAPES.items()
    if shape.twin_drawers
}
# Mesas com o gabinete no chão ao lado, fora da mesa: x da face esquerda dele (1 cm à direita
# do gaveteiro da direita, que vai até 0,77) e a largura do mais largo (case_panoramic).
PC_BESIDE_GAP = 0.01
PC_BESIDE = {desk_id: round(outer + PC_BESIDE_GAP, 6) for desk_id, outer in PEDESTAL_OUTER_FACE.items()}
PC_BESIDE_WIDTH = 0.28

# Peças sobre a mesa: (modelo, encaixe). A luminária vai no socket_extra (na desk_l, o braço).
ON_DESK = (
    ("monitor_27_flat", "socket_monitor"),
    ("keyboard_full", "socket_keyboard"),
    ("mouse_basic", "socket_mouse"),
    ("lamp_desk", "socket_extra"),
)
CASE_ID = "pc_case_mid"
GPU_ID = "gpu_3fan"
CHAIR_ID = "chair_gaming"  # a das prévias, sem --chair
CHAIRS = ("chair_gaming", "chair_ergonomic")  # o site põe qualquer uma no socket_chair
LIFT = 0.001  # folga de apoio no teste de interpenetração (e de divisa nas caixas livres)

SET_ROWS = (("desk_120", "desk_140", "desk_160"), ("desk_120_drawers", "desk_160_drawers", "desk_l"))  # de trás para a frente
SET_GAP = 0.35  # entre mesas da mesma fileira
ROW_GAP = 0.7  # entre as fileiras
SET_VIEW = (0.35, -1.4, 1.0)
SET_RESOLUTION = (1400, 1000)
L_TILE_ID = "desk_l_set_tile"  # prévia de cada câmera, apagada depois de entrar no mosaico
L_CAMERAS = ("tres_quartos", "frontal")
L_TILE = (900, 675)


def lift_by(objects: Sequence[bpy.types.Object], height: float) -> None:
    for obj in objects:
        obj.matrix_basis = Matrix.Translation((0.0, 0.0, height)) @ obj.matrix_basis


def sockets_of(objects: Sequence[bpy.types.Object]) -> dict[str, Vector]:
    """Posição (Blender) de cada encaixe, já com a colocação do modelo."""
    return {obj.name: obj.matrix_basis.translation.copy() for obj in objects if obj.name.startswith("socket_")}


def assemble(
    desk_id: str,
    scene: bpy.types.Scene,
    pc_on_floor: bool,
    lift: float = 0.0,
    with_gpu: bool = False,
    chair_id: str = CHAIR_ID,
) -> dict[str, list[bpy.types.Object]]:
    """Monta o quarto, a mesa e as peças como o site. Devolve os objetos por peça."""
    groups = {"room": PILOT["build_model"](PILOT["ROOM_ID"], scene, None)}
    origin = sk.site_to_blender(DESK_ORIGIN[desk_id])
    desk = PILOT["build_model"](desk_id, scene, None)
    PILOT["place"](desk, origin + Vector((0.0, 0.0, lift)))
    groups["desk"] = desk
    sockets = sockets_of(desk)
    for model_id, socket_name in ON_DESK:
        parts = PILOT["build_model"](model_id, scene, None)
        PILOT["place"](parts, sockets[socket_name] + Vector((0.0, 0.0, lift)))
        groups[model_id] = parts
    chair = PILOT["build_model"](chair_id, scene, None)
    PILOT["place"](chair, sockets["socket_chair"] + Vector((0.0, 0.0, lift)), 180.0)
    groups[chair_id] = chair
    case = PILOT["build_model"](CASE_ID, scene, None)
    if pc_on_floor:
        case_at = origin + sk.site_to_blender(PC_FLOOR[desk_id]) + Vector((0.0, 0.0, lift))
    else:
        case_at = sockets["socket_pc"] + Vector((0.0, 0.0, lift))
    PILOT["place"](case, case_at)
    mirrored = list(case)
    if with_gpu:
        gpu = PILOT["build_model"](GPU_ID, scene, None)
        PILOT["place"](gpu, sockets_of(case)["socket_gpu"], -90.0)
        mirrored += gpu
        groups[GPU_ID] = gpu
    PILOT["mirror_x"](mirrored, case_at.copy())
    groups[CASE_ID] = case
    scene.view_layers[0].update()
    return groups


def mesh_tree(objects: Sequence[bpy.types.Object]) -> BVHTree | None:
    """BVH dos triângulos (no mundo) dos objetos de malha visíveis no render."""
    verts: list[Vector] = []
    polys: list[list[int]] = []
    for obj in objects:
        if obj.type != "MESH" or obj.hide_render:
            continue
        base = len(verts)
        verts.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
        polys.extend([base + i for i in poly.vertices] for poly in obj.data.polygons)
    return BVHTree.FromPolygons(verts, polys) if polys else None


def box_tree(low: Sequence[float], high: Sequence[float]) -> tuple[BVHTree, Vector, Vector]:
    """BVH de uma caixa (Blender) e os cantos dela."""
    lo, hi = Vector(low), Vector(high)
    corners = [Vector((x, y, z)) for x in (lo.x, hi.x) for y in (lo.y, hi.y) for z in (lo.z, hi.z)]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    return BVHTree.FromPolygons(corners, faces), lo, hi


def intrusions(desk: Sequence[bpy.types.Object], low: Sequence[float], high: Sequence[float]) -> int:
    """Triângulos da mesa que cruzam a caixa mais vértices dela dentro da caixa."""
    tree, lo, hi = box_tree(low, high)
    desk_tree = mesh_tree(desk)
    crossing = len(desk_tree.overlap(tree)) if desk_tree else 0
    inside = 0
    for obj in desk:
        if obj.type == "MESH":
            inside += sum(
                1
                for v in obj.data.vertices
                if all(lo[i] + 1e-6 < (obj.matrix_world @ v.co)[i] < hi[i] - 1e-6 for i in range(3))
            )
    return crossing + inside


def free_boxes(desk_id: str, margin: float = LIFT) -> dict[str, tuple[Vector, Vector]]:
    """Caixas livres do contrato no Blender (relativas à origem da mesa no site), encolhidas
    margin em cada face (margin negativa faz crescer)."""
    origin = Vector(DESK_ORIGIN[desk_id])
    shape = SHAPES[desk_id]
    pc_x, _pc_y, pc_z = PC_FLOOR[desk_id]
    left, front, height = PC_FLOOR_FREE
    chair_x = shape.sockets["socket_chair"][0]
    half, chair_h = CHAIR_FREE
    if desk_id in PC_BESIDE:
        floor_x = (PC_BESIDE[desk_id], PC_BESIDE[desk_id] + PC_BESIDE_WIDTH)
    else:
        floor_x = (pc_x - left, LEG_INNER_FACE[desk_id])
    free = {
        "gabinete no chão": ((floor_x[0], 0.0, -shape.depth / 2.0), (floor_x[1], height, pc_z + front)),
        "pernas da cadeira": (
            (chair_x - half, 0.0, CHAIR_FREE_FROM.get(desk_id, 0.0)),
            (chair_x + half, chair_h, 2.0),
        ),
    }
    boxes = {}
    shrink = Vector((margin, margin, margin))
    for name, (lo, hi) in free.items():
        a = sk.site_to_blender(Vector(lo) + origin)
        b = sk.site_to_blender(Vector(hi) + origin)
        boxes[name] = (Vector(map(min, a, b)) + shrink, Vector(map(max, a, b)) - shrink)
    return boxes


def chair_outside(desk_id: str, chair: Sequence[bpy.types.Object]) -> int:
    """Vértices da cadeira sob o tampo principal (atrás da borda da frente dele) fora do vão
    das pernas da cadeira, que cresce 2 LIFT em cada face (a cadeira montada subiu LIFT)."""
    lo, hi = free_boxes(desk_id, margin=-2.0 * LIFT)["pernas da cadeira"]
    edge_y = sk.site_to_blender((0.0, 0.0, DESK_ORIGIN[desk_id][2] + SHAPES[desk_id].depth / 2.0)).y
    outside = 0
    for obj in chair:
        if obj.type != "MESH":
            continue
        for vertex in obj.data.vertices:
            point = obj.matrix_world @ vertex.co
            under = point.y > edge_y + 1e-6  # y do Blender é -z do site
            if under and not all(lo[i] <= point[i] <= hi[i] for i in range(3)):
                outside += 1
    return outside


def check_desk(desk_id: str, chair_id: str = CHAIR_ID) -> list[str]:
    """Problemas da mesa com a cadeira: pares de peças que se cruzam, caixas livres ocupadas
    e cadeira sob o tampo fora do vão das pernas."""
    problems = []
    for pc_on_floor in (True, False):
        scene = sk.build_scene()
        groups = assemble(desk_id, scene, pc_on_floor, LIFT, chair_id=chair_id)
        trees = {name: mesh_tree(objs) for name, objs in groups.items()}
        for (a, tree_a), (b, tree_b) in itertools.combinations(trees.items(), 2):
            if tree_a is None or tree_b is None:
                continue
            hits = len(tree_a.overlap(tree_b))
            if hits:
                where = "chão" if pc_on_floor else "socket_pc"
                problems.append(f"{a} x {b}: {hits} pares de triângulos (gabinete no {where})")
        if pc_on_floor:
            outside = chair_outside(desk_id, groups[chair_id])
            if outside:
                problems.append(f"{chair_id}: {outside} vértices sob o tampo fora do vão das pernas da cadeira")
    scene = sk.build_scene()
    desk = PILOT["build_model"](desk_id, scene, None)
    PILOT["place"](desk, sk.site_to_blender(DESK_ORIGIN[desk_id]))
    scene.view_layers[0].update()
    for name, (low, high) in free_boxes(desk_id).items():
        count = intrusions(desk, low, high)
        if count:
            problems.append(f"caixa livre '{name}': {count} triângulos ou vértices da mesa dentro")
    return problems


def remove_sockets(objects: list[bpy.types.Object]) -> list[bpy.types.Object]:
    """Tira os empties socket_* (os nomes são únicos no arquivo: só uma mesa por vez os tem)."""
    kept = [obj for obj in objects if not obj.name.startswith("socket_")]
    for obj in objects:
        if obj.name.startswith("socket_"):
            bpy.data.objects.remove(obj, do_unlink=True)
    return kept


def render_set() -> str:
    """As seis mesas em duas fileiras, alinhadas pela borda de trás de cada fileira."""
    scene = sk.build_scene()
    objects: list[bpy.types.Object] = []
    back = 0.0  # borda de trás da fileira (y do Blender, decrescendo para a frente)
    for row in SET_ROWS:
        built = []
        for desk_id in row:
            parts = remove_sockets(PILOT["build_model"](desk_id, scene, None))
            scene.view_layers[0].update()
            built.append((parts, *sk.world_bounds(parts)))
        total = sum(high.x - low.x for _p, low, high in built) + SET_GAP * (len(built) - 1)
        left = -total / 2.0
        row_depth = 0.0
        for parts, low, high in built:
            shift = Matrix.Translation((left - low.x, back - high.y, 0.0))
            for obj in parts:
                obj.matrix_basis = shift @ obj.matrix_basis
            left += high.x - low.x + SET_GAP
            row_depth = max(row_depth, high.y - low.y)
            objects.extend(parts)
        back -= row_depth + ROW_GAP
    scene.view_layers[0].update()
    return sk.render_preview(SET_ID, objects, scene, SET_RESOLUTION, view=SET_VIEW)


def render_l_set(chair_id: str = CHAIR_ID) -> str:
    """A desk_l montada no quarto, com o gabinete no socket_pc, pelas câmeras do site."""
    scene = sk.build_scene()
    groups = assemble("desk_l", scene, pc_on_floor=False, with_gpu=True, chair_id=chair_id)
    objects = [obj for objs in groups.values() for obj in objs]
    tiles = []
    for camera in L_CAMERAS:
        path = sk.render_preview(
            L_TILE_ID,
            objects,
            scene,
            L_TILE,
            hide=PILOT["HIDDEN_PARTS"],
            sun_from=PILOT["SUN_FROM"],
            camera_at=PILOT["CAMERAS"][camera],
        )
        tiles.append(sk.take_pixels(path))
    return sk.save_mosaic(tiles, L_SET_ID, len(L_CAMERAS))


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Confere as seis mesas com as cadeiras e renderiza as prévias. Devolve os problemas
    (por mesa e cadeira) e os caminhos (None com --help)."""
    parser = sk.ArgumentParser(prog="desk_set.py", description="Conferência e prévias das mesas")
    parser.add_argument("--check-only", action="store_true", help="só a conferência, sem prévias")
    parser.add_argument(
        "--chair",
        choices=CHAIRS,
        default=None,
        help=(
            f"só esta cadeira na conferência e na prévia da desk_l "
            f"(padrão: todas na conferência, {CHAIR_ID} na prévia)"
        ),
    )
    args = sk.parse_args(parser, argv)
    if args is None:
        return None
    sk.check_preview_names()  # antes de limpar a cena de trabalho
    chairs = (args.chair,) if args.chair else CHAIRS
    problems = {desk_id: {chair_id: check_desk(desk_id, chair_id) for chair_id in chairs} for desk_id in DESKS}
    for desk_id, by_chair in problems.items():
        for chair_id, found in by_chair.items():
            print(f"{desk_id} com {chair_id}:", "nada se cruza" if not found else "; ".join(found))
    paths = [] if args.check_only else [render_set(), render_l_set(args.chair or CHAIR_ID)]
    for path in paths:
        print(path)
    return {"problems": problems, "previews": paths}


if __name__ == "__main__":
    main()
