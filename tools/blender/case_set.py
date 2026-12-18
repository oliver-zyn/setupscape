"""case_set: conferência e prévias da família de gabinetes (não exporta nem mexe no manifesto).

1. GPU dentro de cada gabinete. Para o pc_case_mid e cada variante de FAMILY do
   tools/blender/pc_case_mid.py, põe no socket_gpu (girada -90 graus, como no site) a
   gpu_2fan (2 slots), a gpu_3fan (2,5 slots), uma de 3,5 slots (sk.GPU_MAX_SLOTS, a mais
   grossa aceita) e a gpu_3fan esticada até a GPU máxima do tipo (layout_for().gpu_max;
   no clássico, a profundidade da cavidade; no máximo os 0,40 m que o gpu_2fan.py aceita),
   1 mm à frente da parede de trás, e procura
   cruzamento triângulo contra triângulo (BVH) com o gabinete (corpo, vidro e ventoinhas).
2. Embaixo das seis mesas. Monta como o site (tools/blender/desk_set.py): quarto, mesa
   na origem dela, as duas cadeiras no socket_chair (giradas 180 graus) e o gabinete com a
   gpu_3fan, espelhado em x (scale.x = -1 no site), no chão na posição do contrato
   (PC_FLOOR do desk_set.py). Gabinete mais largo que WIDE (0,25 m) vai para x = face
   interna da perna da direita - largura / 2 - 0,01. Na desk_160_drawers o gabinete fica
   ao lado da mesa, com a face esquerda 1 cm à direita do gaveteiro da direita (PC_BESIDE
   do desk_set.py), em qualquer largura. Tudo sobe 1 mm (LIFT) e cada par
   (gabinete com quarto, mesa e cada cadeira) passa pelo teste BVH. Também confere a
   altura (abaixo de MAX_FLOOR_HEIGHT, sob as travessas da mesa).
3. tools/blender/previews/case_set.png e case_set_noite.png: os tipos lado a lado (da
   esquerda para a direita: pc_case_mid, case_mid_mesh, case_mid_mesh com part_front_wood,
   case_mid_glass, case_panoramic, case_compact, case_mini e case_full), cada um com a
   gpu_3fan, espelhado como no site e visto da direção da câmera 3/4 do site, sem a tampa
   sólida (vidro para a câmera). A noturna usa a luz da prévia noturna do kit (bloom e
   luzes de brilho).

Executar: veja tools/blender/README.md.
    blender --background --factory-startup --python tools/blender/case_set.py
    blender --background --factory-startup --python tools/blender/case_set.py -- --check-only
"""

from __future__ import annotations

import importlib
import math
import os
import runpy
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

CASE = runpy.run_path(os.path.join(HERE, "pc_case_mid.py"))
GPU = runpy.run_path(os.path.join(HERE, "gpu_2fan.py"))
PILOT = runpy.run_path(os.path.join(HERE, "pilot_set.py"))
DESK = runpy.run_path(os.path.join(HERE, "desk_set.py"))

SET_ID = "case_set"
NIGHT_ID = "case_set_noite"
CASES = (CASE["MODEL_ID"], *CASE["FAMILY"])
# Prévia: (id, partes escondidas além da tampa sólida), da esquerda para a direita.
SET_ORDER = (
    ("pc_case_mid", ()),
    ("case_mid_mesh", ("part_front_wood",)),
    ("case_mid_mesh", ()),
    ("case_mid_glass", ()),
    ("case_panoramic", ()),
    ("case_compact", ()),
    ("case_mini", ()),
    ("case_full", ()),
)
GPUS = {"gpu_2fan": (2, 2.0), "gpu_3fan": (3, 2.5), "gpu_max_slots": (3, sk.GPU_MAX_SLOTS)}  # ventoinhas, slots
GPU_LENGTH = 0.30  # comprimento da GPU-base em X
GPU_LONGEST = 0.40  # o gpu_2fan.py aceita até 0,40 m
GAP = 0.001  # GPU 1 mm à frente da parede de trás: encostar não conta como cruzamento
WIDE = 0.25  # acima disso o gabinete no chão encosta na perna: x = face interna - largura / 2 - 0,01
LEG_MARGIN = 0.01
MAX_FLOOR_HEIGHT = 0.64  # travessas da mesa entre 0,66 e 0,72 m
# Direção da câmera 3/4 do site (CAMERAS do pilot_set.py), do alvo até a câmera, no Blender.
_EYE, _TARGET, _FOV = PILOT["CAMERAS"]["tres_quartos"]
VIEW = tuple(sk.site_to_blender(Vector(_EYE) - Vector(_TARGET)))
SPACING = 0.42  # entre gabinetes vizinhos na prévia, na direção da direita da câmera
RESOLUTION = (2400, 640)
FOV = 12.0  # vertical, em graus: perspectiva leve, para os tamanhos se compararem
MARGIN = 1.06  # folga do enquadramento


def case_params(case_id: str) -> dict:
    return dict(CASE["FAMILY"].get(case_id, {}))


def build_case(scene: bpy.types.Scene, case_id: str, tag: str = "") -> list[bpy.types.Object]:
    """Monta o gabinete publicado case_id (o pc_case_mid ou uma variante de FAMILY). Com tag,
    renomeia os objetos para <tag>_<nome>, para caber mais de um na cena."""
    objects = CASE["build"](scene, model_id=case_id, **case_params(case_id))
    if tag:
        for obj in objects:
            obj.name = f"{tag}_{obj.name}"
    return objects


def build_gpu(scene: bpy.types.Scene, name: str, fans: int, slots: float, length: float = GPU_LENGTH) -> list[bpy.types.Object]:
    """Monta a GPU; os encaixes dela (socket_pcie, socket_power) viram <name>_socket_*, para
    caber mais de uma na cena."""
    objects = GPU["build"](scene, model_id=name, fans=fans, slots=slots, length=length)
    for obj in objects:
        if obj.name.startswith("socket_"):
            obj.name = f"{name}_{obj.name}"
    return objects


def socket_of(objects: Sequence[bpy.types.Object]) -> Vector:
    return next(obj.matrix_basis.translation.copy() for obj in objects if obj.name.endswith("socket_gpu"))


def install(gpu: Sequence[bpy.types.Object], case: Sequence[bpy.types.Object], gap: float = 0.0) -> None:
    """Põe a GPU no socket_gpu do gabinete (já posicionado), girada -90 graus como no site;
    gap a afasta da parede de trás, para a frente do gabinete (-Y no Blender)."""
    PILOT["place"](gpu, socket_of(case) + Vector((0.0, -gap, 0.0)), -90.0)


def gpu_max(case_id: str) -> float:
    """Maior GPU que cabe: a do tipo ou, no clássico, a profundidade da cavidade."""
    params = {"width": 0.21, "height": 0.45, "depth": 0.45, **case_params(case_id)}
    kind = params.pop("kind", CASE["CLASSIC"])
    if kind == CASE["CLASSIC"]:
        shell = CASE["classic_shell"](params["width"], params["height"], params["depth"])
        cavity = shell.cavity
        return math.floor((cavity.y1 - cavity.y0 - 0.005) * 100.0) / 100.0
    return CASE["layout_for"](params["width"], params["height"], params["depth"], CASE["KINDS"][kind]).gpu_max


def check_gpus(case_id: str) -> list[str]:
    """GPUs de 2, 2,5 e 3,5 slots e a mais comprida do tipo dentro do gabinete."""
    problems = []
    cases = [(name, fans, slots, GPU_LENGTH) for name, (fans, slots) in GPUS.items()]
    cases.append(("gpu_longest", 3, 2.5, min(gpu_max(case_id), GPU_LONGEST)))
    for name, fans, slots, length in cases:
        scene = sk.build_scene()
        case = build_case(scene, case_id)
        gpu = build_gpu(scene, name, fans, slots, length)
        install(gpu, case, GAP)
        scene.view_layers[0].update()
        hits = len(DESK["mesh_tree"](case).overlap(DESK["mesh_tree"](gpu)))
        if hits:
            problems.append(f"{name} ({slots} slots, {length:.2f} m): {hits} pares de triângulos com o gabinete")
    return problems


def floor_x(desk_id: str, width: float) -> float:
    """x do gabinete no chão (relativo à mesa): o do contrato ou, se for largo, encostado
    na face interna da perna da direita com LEG_MARGIN de folga. Ao lado da mesa
    (PC_BESIDE), a face esquerda fica sempre no mesmo lugar."""
    if desk_id in DESK["PC_BESIDE"]:
        return DESK["PC_BESIDE"][desk_id] + width / 2.0
    x = DESK["PC_FLOOR"][desk_id][0]
    if width > WIDE:
        x = DESK["LEG_INNER_FACE"][desk_id] - width / 2.0 - LEG_MARGIN
    return x


def check_desk(desk_id: str, case_id: str) -> list[str]:
    """O gabinete (com a gpu_3fan, espelhado) no chão sob a mesa: cruzamentos e altura."""
    lift = DESK["LIFT"]
    scene = sk.build_scene()
    groups = {"quarto": PILOT["build_model"](PILOT["ROOM_ID"], scene, None)}
    origin = sk.site_to_blender(DESK["DESK_ORIGIN"][desk_id])
    desk = PILOT["build_model"](desk_id, scene, None)
    PILOT["place"](desk, origin + Vector((0.0, 0.0, lift)))
    groups[desk_id] = desk
    sockets = DESK["sockets_of"](desk)
    for chair_id in DESK["CHAIRS"]:
        chair = PILOT["build_model"](chair_id, scene, None)
        PILOT["place"](chair, sockets["socket_chair"] + Vector((0.0, 0.0, lift)), 180.0)
        groups[chair_id] = chair
    case = build_case(scene, case_id)
    scene.view_layers[0].update()
    low, high = sk.world_bounds(case)
    width = high.x - low.x
    _x, y, z = DESK["PC_FLOOR"][desk_id]
    at = origin + sk.site_to_blender((floor_x(desk_id, width), y, z)) + Vector((0.0, 0.0, lift))
    PILOT["place"](case, at)
    gpu = build_gpu(scene, "gpu_3fan", *GPUS["gpu_3fan"])
    install(gpu, case)
    PILOT["mirror_x"](list(case) + list(gpu), at.copy())
    scene.view_layers[0].update()
    problems = []
    tree = DESK["mesh_tree"](list(case) + list(gpu))
    for name, objects in groups.items():
        other = DESK["mesh_tree"](objects)
        hits = len(tree.overlap(other)) if other else 0
        if hits:
            problems.append(f"{name}: {hits} pares de triângulos")
    low, high = sk.world_bounds(case)
    if high.z - lift > MAX_FLOOR_HEIGHT:
        problems.append(f"altura {high.z - lift:.3f} m acima de {MAX_FLOOR_HEIGHT} m")
    return problems


def floor_report() -> list[str]:
    """Posição (sistema do site, relativa à mesa) e folgas de cada gabinete no chão."""
    lines = []
    for case_id in CASES:
        params = {"width": 0.21, "height": 0.45, "depth": 0.45, **case_params(case_id)}
        width, depth = params["width"], params["depth"]
        for desk_id in DESK["DESKS"]:
            x = floor_x(desk_id, width)
            _x, _y, z = DESK["PC_FLOOR"][desk_id]
            back = DESK["DESK_ORIGIN"][desk_id][2] + z - depth / 2.0  # absoluto (a parede fica em -0,32)
            if desk_id in DESK["PC_BESIDE"]:
                leg, where, what = x - width / 2.0 - DESK["PEDESTAL_OUTER_FACE"][desk_id], "ao lado da", "do gaveteiro"
            else:
                leg, where, what = DESK["LEG_INNER_FACE"][desk_id] - (x + width / 2.0), "sob", "da perna"
            lines.append(
                f"{case_id} {where} {desk_id}: x {x:.3f}, folga {what} {leg * 100:.1f} cm, "
                f"traseira em z {back:.3f} (parede a {(back + 0.32) * 100:.1f} cm)"
            )
    return lines


def framing(objects: Sequence[bpy.types.Object]) -> tuple[tuple, tuple, float]:
    """Câmera (posição, alvo e fov no sistema do site) na direção VIEW que enquadra as caixas
    de cada objeto (a caixa de tudo junto, numa fileira na diagonal, sobraria demais)."""
    corners = [obj.matrix_world @ Vector(corner) for obj in objects if obj.type == "MESH" for corner in obj.bound_box]
    center = sum(corners, Vector()) / len(corners)
    direction = Vector(VIEW).normalized()
    to_camera = direction.to_track_quat("Z", "Y").to_matrix().transposed()  # eixos da câmera: x direita, y cima, z para trás
    tan_y = math.tan(math.radians(FOV) / 2.0)
    tan_x = tan_y * RESOLUTION[0] / RESOLUTION[1]
    distance = 0.0
    for corner in corners:
        p = to_camera @ (corner - center)
        distance = max(distance, p.z + abs(p.x) * MARGIN / tan_x, p.z + abs(p.y) * MARGIN / tan_y)
    eye = center + direction * distance
    return blender_to_site(eye), blender_to_site(center), FOV


def blender_to_site(point: Vector) -> tuple[float, float, float]:
    """Blender (x, y, z) -> site (x, z, -y)."""
    return (point.x, point.z, -point.y)


def render(night: bool) -> str:
    """Os gabinetes lado a lado, com a GPU, espelhados e vistos da direção da câmera 3/4."""
    scene = sk.build_scene()
    right = Vector((-VIEW[1], VIEW[0], 0.0)).normalized()  # direita da câmera, no chão
    objects: list[bpy.types.Object] = []
    hide: list[str] = []
    for index, (case_id, hidden) in enumerate(SET_ORDER):
        tag = f"set{index}"
        case = build_case(scene, case_id, tag)
        at = right * (SPACING * (index - (len(SET_ORDER) - 1) / 2.0))
        PILOT["place"](case, at)
        gpu = build_gpu(scene, f"{tag}_gpu", *GPUS["gpu_3fan"])
        install(gpu, case)
        PILOT["mirror_x"](list(case) + list(gpu), at.copy())
        objects += case + gpu
        hide += [f"{tag}_{name}" for name in ("part_side_panel", *hidden)]
    scene.view_layers[0].update()
    # O interior simplificado (<id>_lod_interior) fica dentro do corpo: fora do enquadramento,
    # que faz a média dos cantos de cada objeto (com ele, a câmera andaria sem nada mudar).
    shown = [obj for obj in objects if obj.name not in hide and not obj.name.endswith("_lod_interior")]
    name = NIGHT_ID if night else SET_ID
    return sk.render_preview(
        name, objects, scene, RESOLUTION, hide=hide, sun_from=PILOT["SUN_FROM"], camera_at=framing(shown), night=night
    )


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Confere GPUs e mesas e renderiza as prévias. Devolve os problemas e os caminhos (None com --help)."""
    parser = sk.ArgumentParser(prog="case_set.py", description="Conferência e prévias da família de gabinetes")
    parser.add_argument("--check-only", action="store_true", help="só as conferências, sem prévias")
    parser.add_argument("--no-check", action="store_true", help="só as prévias, sem as conferências")
    args = sk.parse_args(parser, argv)
    if args is None:
        return None
    sk.check_preview_names()  # antes de limpar a cena de trabalho
    problems: dict[str, list[str]] = {}
    if not args.no_check:
        for case_id in CASES:
            found = check_gpus(case_id)
            print(f"{case_id} (GPU até {gpu_max(case_id):.2f} m):", "GPUs cabem" if not found else "; ".join(found))
            problems[f"{case_id} gpu"] = found
            for desk_id in DESK["DESKS"]:
                found = check_desk(desk_id, case_id)
                where = "ao lado da" if desk_id in DESK["PC_BESIDE"] else "sob"
                print(f"{case_id} {where} {desk_id}:", "nada se cruza" if not found else "; ".join(found))
                problems[f"{case_id} {desk_id}"] = found
        for line in floor_report():
            print(line)
    paths = [] if args.check_only else [render(night=False), render(night=True)]
    for path in paths:
        print(path)
    return {"problems": problems, "previews": paths}


if __name__ == "__main__":
    main()
