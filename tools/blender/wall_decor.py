"""wall_decor: prateleira flutuante e painel hexagonal de LED do Setupscape (rodada 3b).

Um script para os dois modelos de parede, cada um com categoria própria: --kind wall_shelf
(padrão) gera o wall_shelf e --kind hex_panel gera o hex_panel. Contrato completo no
STYLE_KIT, seção "Rodada 3b: prateleira flutuante e painel hexagonal de LED".

wall_shelf: tábua flutuante de 0,80 x 0,20 x 0,025 m (paint_main), quinas da frente
chanfradas em planta e arestas com chanfro leve, sem suporte aparente (fixação embutida).
Origem no centro da borda de trás, na face de baixo: a face de trás fica no plano da parede
(y = 0 no Blender, z = 0 no site) e a tábua cresce para a frente (-Y no Blender, +Z no site).
Encaixes: socket_item_1 a socket_item_4 na face de cima, socket_hang_left e socket_hang_right
na quina da frente embaixo, perto das pontas (planta pendente), e socket_strip sob a borda da
frente, no meio (a fita led_strip entra ali sem giro, pendurada para baixo).

hex_panel: sete hexágonos finos (0,12 m de ponta a ponta, 0,012 m de espessura, vão de 8 mm)
num arranjo de colmeia que sobe da esquerda para a direita, ligados por presilhas atrás.
Laterais, chanfro, aro da frente e presilhas em paint_main; a face da frente de cada
hexágono em emissive_hex (a cor vem do site). Origem no centro da caixa do conjunto, na face
de trás (parede); o painel cresce para a frente.

Depois de publicar (com prévia), o script troca a prévia do modelo por um mosaico (prateleira:
de cima com os encaixes marcados e virada, com a fita no socket_strip; painel: de dia e de
noite) e, se os dois GLBs e o led_strip existem, grava wall_decor_context.png: a prateleira
na parede acima de um tampo genérico, com o painel sob ela e a fita na borda, de dia e de noite.

Executar: veja tools/blender/README.md. Exemplos:
    blender --background --factory-startup --python tools/blender/wall_decor.py -- --kind wall_shelf
    blender --background --factory-startup --python tools/blender/wall_decor.py -- --kind hex_panel
"""

from __future__ import annotations

import importlib
import math
import os
import sys
from collections.abc import Iterator, Sequence
from contextlib import contextmanager

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

import monitor_arm as arm  # noqa: E402  (importar GLB na cena de trabalho)

KINDS = ("wall_shelf", "hex_panel")
DEFAULT_KIND = "wall_shelf"
DEFAULT_COLOR = "body_light"
SPECS = {
    "wall_shelf": sk.ModelSpec("wall_shelf", "wall_shelf", scale_axes=("x",)),
    "hex_panel": sk.ModelSpec("hex_panel", "hex_panel"),
}

# ---------------------------------------------------------------------------
# Prateleira. Origem no centro da borda de trás, na face de baixo (Blender: tábua de
# y = -depth a 0 e de z = 0 a thickness).
# ---------------------------------------------------------------------------
SHELF_WIDTH = 0.80
SHELF_DEPTH = 0.20
SHELF_THICKNESS = 0.025
SHELF_CORNER = 0.006  # chanfro das quinas da frente, em planta
SHELF_BEVEL = 0.002  # chanfro leve de todas as arestas
ITEM_SLOTS = (-0.375, -0.125, 0.125, 0.375)  # x dos socket_item_*, em fração da largura
HANG_INSET = 0.05  # socket_hang_*: da ponta para dentro
STRIP_SETBACK = 0.015  # socket_strip: atrás da borda da frente (a fita tem 12 mm)
STRIP_SIDE_MARGIN = 0.02  # fita mais comprida que cabe: largura - 2 x margem

# ---------------------------------------------------------------------------
# Painel hexagonal. Hexágonos de ponta chata em cima (pontas em +-X), no plano XZ do Blender,
# face de trás em y = 0 e frente em y = -depth.
# ---------------------------------------------------------------------------
HEX_RADIUS = 0.06  # centro à ponta: 0,12 m de ponta a ponta
HEX_DEPTH = 0.012
HEX_GAP = 0.008  # entre as faces retas vizinhas
HEX_TAPER = 0.003  # recuo da borda de trás (sombra na parede)
HEX_CHAMFER = 0.002  # chanfro da borda da frente
HEX_RIM = 0.005  # aro da frente em paint_main, em volta da face de luz
# Arranjo (coluna q, altura em meias distâncias entre vizinhos): sobe da esquerda para a direita.
HEX_LAYOUT = ((0, 0), (1, -1), (1, 1), (2, 2), (3, 1), (3, 3), (4, 2))
CLIP_LENGTH = 0.024  # presilha atrás de cada par vizinho: entra 12 mm em cada hexágono
CLIP_WIDTH = 0.02
CLIP_DEPTH = 0.004

# Prévias.
PREVIEW_WALL = "wall_decor_preview_wall"
PREVIEW_DESK = "wall_decor_preview_desk"
PREVIEW_FRAME = "wall_decor_preview_frame"
PREVIEW_MARKER = "wall_decor_preview_marker"
MARKER_SIZE = 0.014
SHELF_FLIP_VIEW = (0.7, -1.4, 1.1)
HEX_VIEW = (0.35, -1.5, 0.35)
CONTEXT_CAMERA = ((0.85, 1.2, 1.55), (-0.05, 1.12, 0.05), 40.0)  # sistema do site: olho, alvo, fov
CONTEXT_SHELF_Z = 1.40  # face de baixo da prateleira (tampo a 0,75)
CONTEXT_PANEL_X = -0.12  # o painel fica um pouco para a esquerda, sob a prateleira
CONTEXT_PANEL_GAP = 0.08  # do topo do painel à face de baixo da prateleira
CONTEXT_DESK = (1.2, 0.6, 0.03, 0.75, 0.02)  # largura, fundo, espessura, altura e vão até a parede
CONTEXT_STRIP_SCALE = 0.58  # a fita para antes dos ganchos das plantas pendentes
CONTEXT_NAME = "wall_decor_context"


# ---------------------------------------------------------------------------
# Prateleira
# ---------------------------------------------------------------------------


def check_shelf(width: float, depth: float, thickness: float) -> None:
    """Recusa medidas fora da faixa (roda antes de limpar a cena de trabalho)."""
    sk.finite_positive(width=width, depth=depth, thickness=thickness)
    if not 0.4 <= width <= 1.6:
        raise ValueError("width fora de 0,4 a 1,6 m")
    if not 0.12 <= depth <= 0.35:
        raise ValueError("depth fora de 0,12 a 0,35 m")
    if not 0.015 <= thickness <= 0.05:
        raise ValueError("thickness fora de 0,015 a 0,05 m")


def shelf_sockets(width: float, depth: float, thickness: float) -> dict[str, tuple[float, float, float]]:
    """Encaixes da prateleira no sistema do site (origem no centro da borda de trás, embaixo)."""
    sockets = {f"socket_item_{k + 1}": (round(width * f, 4), thickness, depth / 2.0) for k, f in enumerate(ITEM_SLOTS)}
    hang = width / 2.0 - HANG_INSET
    sockets["socket_hang_left"] = (-hang, 0.0, depth)
    sockets["socket_hang_right"] = (hang, 0.0, depth)
    sockets["socket_strip"] = (0.0, 0.0, depth - STRIP_SETBACK)
    return sockets


def build_shelf(
    scene: bpy.types.Scene,
    model_id: str = "wall_shelf",
    color: str = DEFAULT_COLOR,
    kind: str = "wall_shelf",
    width: float = SHELF_WIDTH,
    depth: float = SHELF_DEPTH,
    thickness: float = SHELF_THICKNESS,
) -> list[bpy.types.Object]:
    """Tábua com quinas da frente chanfradas em planta e chanfro leve nas arestas; a face de
    trás (encostada na parede) sai. Encaixes como empties."""
    check_shelf(width, depth, thickness)
    paint = sk.paint_main(color, roughness=0.7, metallic=0.0)
    half, corner = width / 2.0, SHELF_CORNER
    outline = [
        (-half, 0.0),
        (-half, -depth + corner),
        (-half + corner, -depth),
        (half - corner, -depth),
        (half, -depth + corner),
        (half, 0.0),
    ]
    board = sk.MeshBuilder()
    board.prism(outline, thickness, (0.0, 0.0, thickness / 2.0), paint, axis="z", bevel=SHELF_BEVEL, drop=("+y",))
    objects = [board.to_object(f"{model_id}_body", scene)]
    for name, position in shelf_sockets(width, depth, thickness).items():
        objects.append(sk.socket(name, position, scene, size=0.03))
    limit = sk.TRIANGLE_BUDGET["wall_shelf"]
    triangles = sk.count_triangles(objects)
    if triangles > limit:
        raise RuntimeError(f"{model_id}: {triangles} triângulos, acima do orçamento de {limit}")
    return objects


# ---------------------------------------------------------------------------
# Painel hexagonal
# ---------------------------------------------------------------------------


def check_hex(radius: float, depth: float, gap: float) -> None:
    """Recusa medidas fora da faixa (roda antes de limpar a cena de trabalho)."""
    sk.finite_positive(radius=radius, depth=depth, gap=gap)
    if not 0.04 <= radius <= 0.10:
        raise ValueError("radius (centro à ponta) fora de 0,04 a 0,10 m")
    if not 0.008 <= depth <= 0.03:
        raise ValueError("depth fora de 0,008 a 0,03 m")
    if not 0.004 <= gap <= 0.02:
        raise ValueError("gap fora de 0,004 a 0,02 m")


def hex_centers(radius: float, gap: float) -> list[tuple[float, float]]:
    """Centros (x, altura) dos hexágonos, com a caixa do conjunto centrada na origem."""
    apothem = radius * math.cos(math.radians(30.0))
    pitch = 2.0 * apothem + gap  # distância entre centros vizinhos
    raw = [(q * pitch * math.cos(math.radians(30.0)), h * pitch / 2.0) for q, h in HEX_LAYOUT]
    xs = [x for x, _y in raw]
    ys = [y for _x, y in raw]
    cx = (min(xs) + max(xs)) / 2.0
    cy = (min(ys) + max(ys)) / 2.0
    return [(x - cx, y - cy) for x, y in raw]


def hex_neighbors(radius: float, gap: float) -> list[tuple[int, int]]:
    """Pares de hexágonos vizinhos (a presilha vai atrás de cada par)."""
    apothem = radius * math.cos(math.radians(30.0))
    pitch = 2.0 * apothem + gap
    centers = hex_centers(radius, gap)
    return [
        (i, j)
        for i in range(len(centers))
        for j in range(i + 1, len(centers))
        if abs(math.dist(centers[i], centers[j]) - pitch) < 1e-6
    ]


def hex_size(radius: float, gap: float) -> tuple[float, float]:
    """Largura e altura do conjunto (m)."""
    apothem = radius * math.cos(math.radians(30.0))
    centers = hex_centers(radius, gap)
    xs = [x for x, _y in centers]
    ys = [y for _x, y in centers]
    return max(xs) - min(xs) + 2.0 * radius, max(ys) - min(ys) + 2.0 * apothem


def hex_ring(center: tuple[float, float], inset: float, depth: float, radius: float) -> list[tuple[float, float, float]]:
    """Os 6 cantos (Blender) do hexágono recuado inset (pela face reta) na profundidade depth,
    a partir da ponta em +X, girando de +X para +Z."""
    corner = radius - inset / math.cos(math.radians(30.0))
    x, z = center
    return [
        (x + corner * math.cos(math.radians(60.0 * k)), -depth, z + corner * math.sin(math.radians(60.0 * k)))
        for k in range(6)
    ]


def build_hex(
    scene: bpy.types.Scene,
    model_id: str = "hex_panel",
    color: str = DEFAULT_COLOR,
    kind: str = "hex_panel",
    radius: float = HEX_RADIUS,
    depth: float = HEX_DEPTH,
    gap: float = HEX_GAP,
) -> list[bpy.types.Object]:
    """Sete hexágonos facetados (borda de trás recuada, lateral, chanfro e aro em paint_main,
    face de luz emissive_hex) e uma presilha atrás de cada par vizinho, num objeto só."""
    check_hex(radius, depth, gap)
    paint = sk.paint_main(color, roughness=0.6, metallic=0.0)
    light = sk.emissive("emissive_hex")
    body = sk.MeshBuilder()
    centers = hex_centers(radius, gap)
    face_inset = HEX_CHAMFER + HEX_RIM
    section = (  # (recuo pela face reta, profundidade): de trás, junto da parede, até o aro
        (HEX_TAPER, 0.0),
        (0.0, HEX_TAPER),
        (0.0, depth - HEX_CHAMFER),
        (HEX_CHAMFER, depth),
        (face_inset, depth),
    )
    for center in centers:
        rows = [hex_ring(center, inset, d, radius) for inset, d in section]
        body.grid(rows, paint, wrap_points=True, smooth=False)
        corner = radius - face_inset / math.cos(math.radians(30.0))
        # O disco de 6 lados nasce com a ponta em +Z; 30 graus em Y põem a ponta em +X, como os anéis.
        face = Matrix.Translation((center[0], -depth, center[1])) @ Matrix.Rotation(math.radians(30.0), 4, "Y")
        with body.transformed(face):
            body.disc(corner, (0.0, 0.0, 0.0), light, segments=6, facing="-y")
    for i, j in hex_neighbors(radius, gap):
        (x0, z0), (x1, z1) = centers[i], centers[j]
        turn = math.atan2(-(z1 - z0), x1 - x0)  # leva o X local à direção do par
        middle = Matrix.Translation(((x0 + x1) / 2.0, -CLIP_DEPTH / 2.0, (z0 + z1) / 2.0))
        with body.transformed(middle @ Matrix.Rotation(turn, 4, "Y")):
            body.box((gap + CLIP_LENGTH, CLIP_DEPTH, CLIP_WIDTH), (0.0, 0.0, 0.0), paint, drop=("+y",))
    objects = [body.to_object(f"{model_id}_body", scene)]
    limit = sk.TRIANGLE_BUDGET["hex_panel"]
    triangles = sk.count_triangles(objects)
    if triangles > limit:
        raise RuntimeError(f"{model_id}: {triangles} triângulos, acima do orçamento de {limit}")
    return objects


# ---------------------------------------------------------------------------
# Prévias
# ---------------------------------------------------------------------------


@contextmanager
def placed(scene: bpy.types.Scene, objects: Sequence[bpy.types.Object], matrix: Matrix) -> Iterator[None]:
    """Leva os objetos (malhas e encaixes, cada um na pose dele) por matrix e os devolve na saída."""
    before = [obj.matrix_basis.copy() for obj in objects]
    for obj, basis in zip(objects, before, strict=True):
        obj.matrix_basis = matrix @ basis
    scene.view_layers[0].update()
    try:
        yield
    finally:
        for obj, basis in zip(objects, before, strict=True):
            obj.matrix_basis = basis
        scene.view_layers[0].update()


@contextmanager
def preview_objects(scene: bpy.types.Scene, *builders: tuple[str, sk.MeshBuilder]) -> Iterator[list[bpy.types.Object]]:
    """Objetos auxiliares só da prévia, apagados na saída."""
    objects = [builder.to_object(name, scene) for name, builder in builders]
    try:
        yield objects
    finally:
        for obj in objects:
            bpy.data.objects.remove(obj, do_unlink=True)


def shot(name: str, objects: Sequence[bpy.types.Object], scene: bpy.types.Scene, **options):
    """Pixels de uma prévia intermediária (argumentos de render_preview), para um mosaico."""
    return sk.take_pixels(sk.render_preview(name, objects, scene, **options))


def socket_world(objects: Sequence[bpy.types.Object], name: str) -> Vector:
    """Posição no mundo (Blender) do encaixe name (o importador pode acrescentar .001)."""
    found = [o for o in objects if o.type == "EMPTY" and o.name.split(".")[0] == name]
    if len(found) != 1:
        raise RuntimeError(f"encaixe {name} não encontrado (achados: {[o.name for o in found]})")
    return found[0].matrix_world.translation.copy()


def markers_builder(objects: Sequence[bpy.types.Object]) -> sk.MeshBuilder:
    """Cubinhos coral no lugar de cada encaixe, para a prévia mostrar onde ficam."""
    mark = sk.material(PREVIEW_MARKER, "coral")
    markers = sk.MeshBuilder()
    for obj in objects:
        if obj.type == "EMPTY" and obj.name.startswith("socket_"):
            markers.box((MARKER_SIZE,) * 3, obj.matrix_world.translation, mark)
    return markers


def shelf_previews(model_id: str, scene: bpy.types.Scene) -> None:
    """Prévia da prateleira: de cima com os encaixes marcados e virada (a face de baixo para
    cima), com os encaixes de baixo marcados e a fita no socket_strip."""
    model = [o for o in scene.objects if o.get(sk.TAG)]
    meshes = [o for o in model if o.type == "MESH"]
    images = []
    with preview_objects(scene, (PREVIEW_MARKER, markers_builder(model))) as marks:
        images.append(shot(f"{model_id}_0", [*meshes, *marks], scene))
    flip = Matrix.Translation((0.0, 0.0, SHELF_THICKNESS)) @ Matrix.Rotation(math.pi, 4, "Y")
    strip_path = os.path.join(sk.MODELS_DIR, "led_strip.glb")
    with placed(scene, model, flip):
        scene.view_layers[0].update()
        with preview_objects(scene, (PREVIEW_MARKER, markers_builder(model))) as marks:
            framed = [*meshes, *marks]
            if os.path.exists(strip_path):
                with arm.imported_glb(strip_path, scene) as strip:
                    at = socket_world(model, "socket_strip")
                    width = SHELF_WIDTH - 2.0 * STRIP_SIDE_MARGIN
                    on_shelf = Matrix.Translation(at) @ flip.to_3x3().to_4x4() @ Matrix.Diagonal((width, 1.0, 1.0, 1.0))
                    with placed(scene, strip, on_shelf):
                        images.append(shot(f"{model_id}_1", [*framed, *strip], scene, view=SHELF_FLIP_VIEW))
            else:
                images.append(shot(f"{model_id}_1", framed, scene, view=SHELF_FLIP_VIEW))
    sk.save_mosaic(images, model_id, columns=len(images))


def hex_previews(model_id: str, scene: bpy.types.Scene) -> None:
    """Prévia do painel: de dia e de noite (com bloom), quase de frente."""
    model = [o for o in scene.objects if o.get(sk.TAG)]
    images = [
        shot(f"{model_id}_0", model, scene, view=HEX_VIEW),
        shot(f"{model_id}_1", model, scene, view=HEX_VIEW, night=True),
    ]
    sk.save_mosaic(images, model_id, columns=len(images))


def context_builders() -> tuple[tuple[str, sk.MeshBuilder], tuple[str, sk.MeshBuilder]]:
    """Parede no plano y = 0 do Blender (face para -Y) e uma mesa genérica na frente dela."""
    width, depth, thick, top, gap = CONTEXT_DESK
    wall = sk.MeshBuilder()
    wall.box((3.0, 0.02, 2.2), (0.0, 0.01, 1.1), sk.material(PREVIEW_WALL, "wall"), drop=("+y",))
    desk = sk.MeshBuilder()
    center_y = -gap - depth / 2.0
    desk.box((width, depth, thick), (0.0, center_y, top - thick / 2.0), sk.material(PREVIEW_DESK, "body_light"), bevel=0.004)
    frame = sk.material(PREVIEW_FRAME, "body_dark")
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            leg = (sx * (width / 2.0 - 0.04), center_y + sy * (depth / 2.0 - 0.04), (top - thick) / 2.0)
            desk.box((0.05, 0.05, top - thick), leg, frame, drop=("+z",))
    return (PREVIEW_WALL, wall), (PREVIEW_DESK, desk)


@contextmanager
def model_or_import(kind: str, current: str, scene: bpy.types.Scene) -> Iterator[list[bpy.types.Object] | None]:
    """Os objetos do modelo kind: os da cena de trabalho, se é o modelo desta execução, ou os
    do GLB publicado, importado (None se o GLB não existe)."""
    if kind == current:
        yield [o for o in scene.objects if o.get(sk.TAG)]
        return
    path = os.path.join(sk.MODELS_DIR, f"{kind}.glb")
    if not os.path.exists(path):
        yield None
        return
    with arm.imported_glb(path, scene) as objects:
        yield objects


def context_preview(current: str, scene: bpy.types.Scene) -> None:
    """wall_decor_context.png: prateleira na parede acima de um tampo, painel sob ela e a fita
    na borda da frente (socket_strip, sem giro), de dia e de noite."""
    strip_path = os.path.join(sk.MODELS_DIR, "led_strip.glb")
    with model_or_import("wall_shelf", current, scene) as shelf, model_or_import("hex_panel", current, scene) as panel:
        if shelf is None or panel is None or not os.path.exists(strip_path):
            print(f"{CONTEXT_NAME}: falta o wall_shelf, o hex_panel ou o led_strip publicado; prévia de contexto pulada")
            return
        panel_height = max(o.dimensions.z for o in panel if o.type == "MESH")
        panel_z = CONTEXT_SHELF_Z - CONTEXT_PANEL_GAP - panel_height / 2.0
        with (
            arm.imported_glb(strip_path, scene) as strip,
            placed(scene, shelf, Matrix.Translation((0.0, 0.0, CONTEXT_SHELF_Z))),
            placed(scene, panel, Matrix.Translation((CONTEXT_PANEL_X, 0.0, panel_z))),
        ):
            at = socket_world(shelf, "socket_strip")
            with (
                placed(scene, strip, Matrix.Translation(at) @ Matrix.Diagonal((CONTEXT_STRIP_SCALE, 1.0, 1.0, 1.0))),
                preview_objects(scene, *context_builders()) as room,
            ):
                framed = [o for o in (*shelf, *panel, *strip, *room) if o.type == "MESH"]
                images = [
                    shot(f"{CONTEXT_NAME}_0", framed, scene, camera_at=CONTEXT_CAMERA),
                    shot(f"{CONTEXT_NAME}_1", framed, scene, camera_at=CONTEXT_CAMERA, night=True),
                ]
    sk.save_mosaic(images, CONTEXT_NAME, columns=len(images))


# ---------------------------------------------------------------------------
# Parâmetros e execução
# ---------------------------------------------------------------------------

BUILDERS = {"wall_shelf": (check_shelf, build_shelf), "hex_panel": (check_hex, build_hex)}
PREVIEWS = {"wall_shelf": shelf_previews, "hex_panel": hex_previews}


def make_parser(kind: str = DEFAULT_KIND) -> sk.ArgumentParser:
    """Parâmetros do modelo de kind (os nomes são os argumentos de build). --kind entra com
    o próprio kind como padrão: escolher o modelo nunca conta como variante."""
    parser = sk.base_parser(
        SPECS[kind],
        "Decoração de parede da rodada 3b do Setupscape: --kind wall_shelf (prateleira "
        "flutuante, padrão) ou hex_panel (painel hexagonal de LED). Cada tipo é um modelo-base.",
        color=DEFAULT_COLOR,
    )
    parser.prog = "wall_decor.py"
    parser.add_argument("--kind", choices=KINDS, default=kind, help="o modelo: prateleira ou painel hexagonal")
    if kind == "wall_shelf":
        parser.add_argument("--width", type=float, default=SHELF_WIDTH, help="largura em X (m)")
        parser.add_argument("--depth", type=float, default=SHELF_DEPTH, help="fundo, da parede à frente (m)")
        parser.add_argument("--thickness", type=float, default=SHELF_THICKNESS, help="espessura da tábua (m)")
    else:
        parser.add_argument("--radius", type=float, default=HEX_RADIUS, help="centro à ponta de cada hexágono (m)")
        parser.add_argument("--depth", type=float, default=HEX_DEPTH, help="espessura dos hexágonos (m)")
        parser.add_argument("--gap", type=float, default=HEX_GAP, help="vão entre hexágonos vizinhos (m)")
    return parser


def pick_kind(argv: Sequence[str]) -> str:
    """O tipo pedido em --kind; sem ele, o do --id (modelo-base ou variante registrada em
    variants.json), senão o padrão."""
    pre = sk.ArgumentParser(prog="wall_decor.py", add_help=False)
    pre.add_argument("--kind", choices=KINDS, default=None)
    pre.add_argument("--id", dest="model_id", default=None)
    known, _rest = pre.parse_known_args(list(argv))
    if known.kind is not None:
        return known.kind
    owner = sk.read_variants().get(known.model_id, known.model_id)
    return owner if owner in KINDS else DEFAULT_KIND


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica o modelo de --kind; com prévia, grava também o mosaico do
    modelo e a prévia de contexto. Devolve None quando só a ajuda (--help) foi pedida."""
    args = list(sk.script_args() if argv is None else argv)
    kind = pick_kind(args)
    check, build = BUILDERS[kind]
    result = sk.run(SPECS[kind], make_parser(kind), check, build, args)
    if result is not None and result["preview"] is not None:
        scene = bpy.data.scenes[sk.BUILD_SCENE]
        PREVIEWS[kind](result["entry"]["id"], scene)
        if result["entry"]["id"] == kind:
            context_preview(kind, scene)
    return result


if __name__ == "__main__":
    main()
