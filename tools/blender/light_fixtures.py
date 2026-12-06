"""light_fixtures: fita de LED e barra de luz do monitor do Setupscape (rodada 3b).

Um script para os dois modelos, cada um com categoria própria: --kind led_strip (padrão)
gera o led_strip e --kind monitor_light_bar gera o monitor_light_bar. Contrato completo no
STYLE_KIT, seção "Rodada 3b: fita de LED e barra de luz do monitor".

led_strip: perfil de alumínio em U com difusor, 1,00 m ao longo de X (o site estica só em
X para a medida do lugar). Origem no centro da face de fixação (a face de cima, que cola
na superfície; z = 0 no Blender) e o corpo pendurado abaixo dela, com o difusor
(emissive_strip) virado para baixo (-Z no Blender, -Y no site). Sob o tampo e na borda da
prateleira o site não gira nada; atrás do monitor gira +90 graus em X (a luz vai para a
parede). Perfil e tampas em paint_main e <id>_cap.

monitor_light_bar: barra de ~0,45 m ao longo de X, Ø 25 mm, com uma face plana na
frente-embaixo (emissive_bar) inclinada FACET_TILT graus da vertical para a frente, presa
por um grampo com lábio curto na frente da moldura, sela sobre a borda e contrapeso que
desce atrás do painel. Origem no ponto de apoio: o centro da borda de cima do monitor
(meio da espessura, na face de cima). Barra e grampo em paint_main; tampas da barra e a
articulação em <id>_trim. O grampo publicado abraça a borda de 18 mm dos monitores do
manifesto com 1 mm de folga de cada lado (--grip, a abertura, gera outra medida).

Depois de publicar (com prévia), o script troca a prévia do modelo por um mosaico (inteiro
e de perto) e grava a prévia no contexto: a fita sob um tampo genérico (dia e noite) e
atrás de um monitor (noite), a barra sobre o monitor_27_flat (frente, trás e noite). A
barra é conferida nos cinco monitores do manifesto (BVH, triângulo contra triângulo:
nada do grampo entra no painel) e o script imprime o ponto de apoio de cada um.

Executar: veja tools/blender/README.md. Exemplos:
    blender --background --factory-startup --python tools/blender/light_fixtures.py -- --kind led_strip
    blender --background --factory-startup --python tools/blender/light_fixtures.py -- --kind monitor_light_bar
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
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

import monitor_arm as arm  # noqa: E402  (importar GLB na cena de trabalho e conferir cruzamentos)

KINDS = ("led_strip", "monitor_light_bar")
DEFAULT_KIND = "led_strip"
DEFAULT_COLOR = "body_light"
SPECS = {
    # A prévia da fita a mostra virada (difusor para cima), para a lente aparecer.
    "led_strip": sk.ModelSpec("led_strip", "led_strip", scale_axes=("x",), preview_rotation=(180.0, 0.0, 0.0)),
    "monitor_light_bar": sk.ModelSpec("monitor_light_bar", "monitor_light_bar", scale_axes=("x",)),
}

# ---------------------------------------------------------------------------
# Fita de LED. Seção no plano (y, z) do Blender, extrudada em X; origem no centro da face
# de fixação (z = 0), corpo de z = -altura a 0.
# ---------------------------------------------------------------------------
STRIP_LENGTH = 1.00
STRIP_WIDTH = 0.012
STRIP_HEIGHT = 0.006
STRIP_WALL = 0.0012  # paredes do U
STRIP_FLOOR = 0.58  # fundo do canal, em fração da altura a partir da face de fixação
LENS_EDGE = 0.67  # a lente encosta nas paredes nesta fração da altura
LENS_RECESS = 0.0005  # centro da lente acima da boca do canal
LENS_STEPS = 4
STRIP_CHAMFER = 0.0005  # quinas de baixo, do lado de fora
STRIP_CAP = 0.003  # tampa de cada ponta, dentro do comprimento

# ---------------------------------------------------------------------------
# Barra de luz. Seção no plano (y, z) do Blender (frente para -Y); origem no ponto de apoio
# (centro da borda de cima do monitor, na face de cima).
# ---------------------------------------------------------------------------
BAR_LENGTH = 0.45
BAR_DIAMETER = 0.025
BAR_SEGMENTS = 20  # do arco (a face de luz é o resto do círculo)
BAR_CAP = 0.006  # tampa de cada ponta, dentro do comprimento
FACET_TILT = 35.0  # normal da face de luz: graus a partir da vertical, para a frente
FACET_HALF_ANGLE = 34.0  # metade do arco que a face de luz corta (largura = 2 R sen)
BAR_AHEAD = 0.0005  # centro da barra à frente da face de dentro do lábio
BAR_GAP = 0.0025  # da sela à barra
MONITOR_EDGE = 0.018  # espessura da borda de cima dos monitores do manifesto (a profundidade não escala)
GRIP_CLEARANCE = 0.001  # folga do lábio e do contrapeso até o painel
GRIP = MONITOR_EDGE + 2.0 * GRIP_CLEARANCE  # abertura do grampo publicado: 0,020 m
CLAMP_WIDTH = 0.05
SADDLE_T = 0.006  # sela sobre a borda
LIP_T = 0.003
LIP_DROP = 0.006  # o lábio desce na moldura (8,5 mm), sem cobrir a tela
WEIGHT_T = 0.010  # contrapeso atrás do painel
WEIGHT_DROP = 0.040  # quanto o contrapeso desce abaixo da borda
CLAMP_BEVEL = 0.001
KNUCKLE_LENGTH = 0.04  # articulação entre a sela e a barra, no meio
KNUCKLE_SEGMENTS = 12

# Prévias. Câmera de perto da ponta da fita (sistema do site: olho, alvo, fov).
STRIP_CLOSE = ((0.60, 0.07, 0.10), (0.465, 0.0, 0.0), 24.0)
BAR_CLOSE = ((0.30, -0.005, 0.10), (0.0, -0.003, 0.003), 22.0)  # grampo de perto, frente-direita
BEHIND_MONITOR_VIEW = (0.5, -1.5, 0.6)
UNDER_DESK_VIEW = (0.55, -1.3, 0.12)
BACK_VIEW = (1.0, 1.4, 0.9)
PREVIEW_DESK = "light_fixtures_preview_desk"
PREVIEW_FRAME = "light_fixtures_preview_frame"
PREVIEW_WALL = "light_fixtures_preview_wall"
DESK = (1.2, 0.6, 0.03, 0.75)  # tampo genérico: largura, profundidade, espessura, altura
STRIP_UNDER_DESK = (0.05, 1.05)  # fita sob o tampo: à frente da borda de trás (m), escala x (entre as pernas)
STRIP_BEHIND_MONITOR = (0.08, 0.42)  # atrás do monitor: acima do centro do painel (m), escala x
WALL_BEHIND = 0.17  # parede atrás da carcaça do monitor (a da mesa fica 0,17 m atrás)
MONITORS = (
    "monitor_27_flat",
    "monitor_27_curved",
    "monitor_ultrawide_flat",
    "monitor_ultrawide_curved",
    "monitor_superwide_curved",
)
PROBE_BELOW_TOP = 0.006  # altura das sondas da frente e de trás, abaixo do topo (na moldura)
CHECK_LIFT = 0.0003  # a barra sobe isso na conferência: só o encosto da sela é permitido
CHECK_SCALES = (1.0, 1.5)  # escala x da barra conferida (o grampo engorda junto)


# ---------------------------------------------------------------------------
# Geometria comum
# ---------------------------------------------------------------------------


def sweep(builder: sk.MeshBuilder, section: Sequence[tuple[float, float]], x0: float, x1: float, mat) -> None:
    """Extruda a polilinha aberta section [(y, z), ...] de x0 a x1 (x0 < x1). Num contorno
    anti-horário no plano (y, z), as faces saem com a normal para fora. Faces suaves."""
    builder.grid([[(x, y, z) for y, z in section] for x in (x0, x1)], mat)


def end_face(builder: sk.MeshBuilder, ring: Sequence[tuple[float, float]], x: float, mat, facing: str) -> None:
    """Tampa plana (leque a partir do centroide) do contorno convexo anti-horário ring em x,
    virada para facing ("+x" ou "-x")."""
    cy = sum(y for y, _z in ring) / len(ring)
    cz = sum(z for _y, z in ring) / len(ring)
    center = [(x, cy, cz)] * len(ring)
    outline = [(x, y, z) for y, z in ring]
    builder.grid([center, outline] if facing == "-x" else [outline, center], mat, wrap_points=True)


# ---------------------------------------------------------------------------
# Fita de LED
# ---------------------------------------------------------------------------


def check_strip(length: float, width: float, height: float) -> None:
    """Recusa medidas fora da faixa (roda antes de limpar a cena de trabalho)."""
    sk.finite_positive(length=length, width=width, height=height)
    if not 0.2 <= length <= 2.0:
        raise ValueError("length fora de 0,2 a 2,0 m")
    if not 0.008 <= width <= 0.02:
        raise ValueError("width fora de 0,008 a 0,02 m")
    if not 0.004 <= height <= 0.012:
        raise ValueError("height fora de 0,004 a 0,012 m")


def strip_section(width: float, height: float) -> tuple[list[tuple[float, float]], list[tuple[float, float]]]:
    """(perfil em U fechado, lente) no plano (y, z), anti-horários. A lente vai de uma
    parede à outra, abaixo do fundo do canal, com o centro LENS_RECESS acima da boca."""
    half, wall, chamfer = width / 2.0, STRIP_WALL, STRIP_CHAMFER
    inner = half - wall
    floor = -STRIP_FLOOR * height
    profile = [
        (-half + chamfer, -height),
        (-inner, -height),
        (-inner, floor),
        (inner, floor),
        (inner, -height),
        (half - chamfer, -height),
        (half, -height + chamfer),
        (half, 0.0),
        (-half, 0.0),
        (-half, -height + chamfer),
    ]
    edge = LENS_EDGE * height
    sag = height - LENS_RECESS - edge
    lens = []
    for k in range(LENS_STEPS + 1):
        y = -inner + 2.0 * inner * k / LENS_STEPS
        lens.append((y, -edge - sag * (1.0 - (y / inner) ** 2)))
    return profile, lens


def build_strip(
    scene: bpy.types.Scene,
    model_id: str = "led_strip",
    color: str = DEFAULT_COLOR,
    kind: str = "led_strip",
    length: float = STRIP_LENGTH,
    width: float = STRIP_WIDTH,
    height: float = STRIP_HEIGHT,
) -> list[bpy.types.Object]:
    """Perfil em U (paint_main) com a lente (emissive_strip) e uma tampa em cada ponta."""
    check_strip(length, width, height)
    paint = sk.paint_main(color, roughness=0.6, metallic=0.2)
    cap = sk.material(f"{model_id}_cap", "neutral_gray", roughness=0.7)
    led = sk.emissive("emissive_strip")
    profile, lens = strip_section(width, height)
    body = sk.MeshBuilder()
    inside = length / 2.0 - STRIP_CAP
    # As pontas do perfil e da lente ficam dentro das tampas.
    body.prism(profile, 2.0 * inside, (0.0, 0.0, 0.0), paint, axis="x", drop=("+x", "-x"))
    sweep(body, lens, -inside, inside, led)
    for side in (-1.0, 1.0):
        body.box(
            (STRIP_CAP, width, height),
            (side * (length - STRIP_CAP) / 2.0, 0.0, -height / 2.0),
            cap,
            drop=("-x" if side > 0 else "+x",),
        )
    objects = [body.to_object(f"{model_id}_body", scene)]
    limit = sk.TRIANGLE_BUDGET["led_strip"]
    triangles = sk.count_triangles(objects)
    if triangles > limit:
        raise RuntimeError(f"{model_id}: {triangles} triângulos, acima do orçamento de {limit}")
    return objects


# ---------------------------------------------------------------------------
# Barra de luz do monitor
# ---------------------------------------------------------------------------


def check_bar(length: float, diameter: float, grip: float) -> None:
    """Recusa medidas fora da faixa (roda antes de limpar a cena de trabalho)."""
    sk.finite_positive(length=length, diameter=diameter, grip=grip)
    if not 0.30 <= length <= 0.70:
        raise ValueError("length fora de 0,30 a 0,70 m")
    if not 0.018 <= diameter <= 0.032:
        raise ValueError("diameter fora de 0,018 a 0,032 m")
    if not 0.012 <= grip <= 0.032:
        raise ValueError("grip (abertura do grampo) fora de 0,012 a 0,032 m")


def bar_axis(diameter: float, grip: float) -> tuple[float, float]:
    """Centro (y, z) da seção da barra no Blender: acima da sela, logo à frente do lábio."""
    radius = diameter / 2.0
    return -grip / 2.0 - BAR_AHEAD, SADDLE_T + BAR_GAP + radius


def bar_section(diameter: float, grip: float) -> tuple[list[tuple[float, float]], list[tuple[float, float]]]:
    """(arco, face de luz) da seção da barra, anti-horários no plano (y, z): o arco vai da
    ponta de trás da face de luz, por cima, até a ponta da frente; a face de luz fecha."""
    radius = diameter / 2.0
    cy, cz = bar_axis(diameter, grip)
    normal = math.radians(270.0 - FACET_TILT)  # para baixo, inclinada para a frente (-y)
    half = math.radians(FACET_HALF_ANGLE)
    start = normal + half
    step = (2.0 * math.pi - 2.0 * half) / BAR_SEGMENTS
    arc = [
        (cy + radius * math.cos(start + k * step), cz + radius * math.sin(start + k * step))
        for k in range(BAR_SEGMENTS + 1)
    ]
    return arc, [arc[-1], arc[0]]


def facet_site(diameter: float, grip: float, length: float = BAR_LENGTH) -> dict:
    """Centro, normal e tamanho da face de luz no sistema do site (relativos à origem)."""
    radius = diameter / 2.0
    cy, cz = bar_axis(diameter, grip)
    tilt = math.radians(FACET_TILT)
    inset = radius * math.cos(math.radians(FACET_HALF_ANGLE))
    center = Vector((0.0, cy - inset * math.sin(tilt), cz - inset * math.cos(tilt)))
    return {
        "center": tuple(round(c, 4) for c in (center.x, center.z, -center.y)),
        "normal": tuple(round(c, 3) for c in (0.0, -math.cos(tilt), math.sin(tilt))),
        "size": (round(length - 2.0 * BAR_CAP, 3), round(2.0 * radius * math.sin(math.radians(FACET_HALF_ANGLE)), 4)),
    }


def clamp_profile(grip: float) -> list[tuple[float, float]]:
    """Grampo em C no plano (y, z), anti-horário: lábio na frente, sela sobre a borda (a
    face de baixo em z = 0, apoiada no monitor) e contrapeso atrás."""
    half = grip / 2.0
    return [
        (-half - LIP_T, -LIP_DROP),
        (-half, -LIP_DROP),
        (-half, 0.0),
        (half, 0.0),
        (half, -WEIGHT_DROP),
        (half + WEIGHT_T, -WEIGHT_DROP),
        (half + WEIGHT_T, SADDLE_T),
        (-half - LIP_T, SADDLE_T),
    ]


def build_bar(
    scene: bpy.types.Scene,
    model_id: str = "monitor_light_bar",
    color: str = DEFAULT_COLOR,
    kind: str = "monitor_light_bar",
    length: float = BAR_LENGTH,
    diameter: float = BAR_DIAMETER,
    grip: float = GRIP,
) -> list[bpy.types.Object]:
    """Barra com a face de luz, tampas, articulação e o grampo em C, num objeto só."""
    check_bar(length, diameter, grip)
    paint = sk.paint_main(color, roughness=0.6, metallic=0.1)
    trim = sk.material(f"{model_id}_trim", "neutral_gray", roughness=0.6, metallic=0.2)
    light = sk.emissive("emissive_bar")
    arc, facet = bar_section(diameter, grip)
    body = sk.MeshBuilder()

    # Barra: corpo entre as tampas (arco suave em paint_main e a face de luz) e as tampas.
    inside = length / 2.0 - BAR_CAP
    sweep(body, arc, -inside, inside, paint)
    sweep(body, facet, -inside, inside, light)
    for x0, x1, outer, facing in ((-length / 2.0, -inside, -length / 2.0, "-x"), (inside, length / 2.0, length / 2.0, "+x")):
        sweep(body, arc, x0, x1, trim)
        sweep(body, facet, x0, x1, trim)
        end_face(body, arc, outer, trim, facing)

    # Articulação: cilindro em X que entra na sela e na barra, atrás da face de luz.
    radius = diameter / 2.0
    cy, _cz = bar_axis(diameter, grip)
    body.cylinder(
        0.4 * radius,
        KNUCKLE_LENGTH,
        (0.0, cy + 0.6 * radius, SADDLE_T + 0.002),
        trim,
        KNUCKLE_SEGMENTS,
        axis="x",
    )
    body.prism(clamp_profile(grip), CLAMP_WIDTH, (0.0, 0.0, 0.0), paint, axis="x", bevel=CLAMP_BEVEL)
    objects = [body.to_object(f"{model_id}_body", scene)]
    limit = sk.TRIANGLE_BUDGET["monitor_light_bar"]
    triangles = sk.count_triangles(objects)
    if triangles > limit:
        raise RuntimeError(f"{model_id}: {triangles} triângulos, acima do orçamento de {limit}")
    return objects


# ---------------------------------------------------------------------------
# Prévias e conferência
# ---------------------------------------------------------------------------


def model_objects(scene: bpy.types.Scene) -> list[bpy.types.Object]:
    """Objetos do modelo recém-publicado, na pose do GLB (desfaz o giro da prévia)."""
    model = [o for o in scene.objects if o.get(sk.TAG)]
    for obj in model:
        obj.matrix_basis = Matrix.Identity(4)
    scene.view_layers[0].update()
    return model


@contextmanager
def placed(scene: bpy.types.Scene, objects: Sequence[bpy.types.Object], matrix: Matrix) -> Iterator[None]:
    """Põe os objetos (na pose do GLB) em matrix e os devolve à origem na saída."""
    for obj in objects:
        obj.matrix_basis = matrix
    scene.view_layers[0].update()
    try:
        yield
    finally:
        for obj in objects:
            obj.matrix_basis = Matrix.Identity(4)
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


def desk_builder() -> sk.MeshBuilder:
    """Mesa genérica: tampo de madeira (centro em y = 0) com quatro pernas escuras."""
    width, depth, thick, top = DESK
    wood = sk.material(PREVIEW_DESK, "wood")
    frame = sk.material(PREVIEW_FRAME, "body_dark")
    desk = sk.MeshBuilder()
    desk.box((width, depth, thick), (0.0, 0.0, top - thick / 2.0), wood, bevel=0.004)
    leg = 0.05
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            center = (sx * (width / 2.0 - 0.04), sy * (depth / 2.0 - 0.04), (top - thick) / 2.0)
            desk.box((leg, leg, top - thick), center, frame, drop=("+z",))
    return desk


def wall_builder(y: float, width: float = 1.2, height: float = 0.9) -> sk.MeshBuilder:
    wall = sk.MeshBuilder()
    wall.box((width, 0.01, height), (0.0, y + 0.005, height / 2.0), sk.material(PREVIEW_WALL, "wall"))
    return wall


def shot(name: str, objects: Sequence[bpy.types.Object], scene: bpy.types.Scene, **options):
    """Pixels de uma prévia intermediária (argumentos de render_preview), para um mosaico."""
    return sk.take_pixels(sk.render_preview(name, objects, scene, **options))


def tiles(name: str, objects: Sequence[bpy.types.Object], scene: bpy.types.Scene, shots: Sequence[dict]) -> str:
    """Uma prévia por tomada (argumentos de render_preview) e o mosaico em previews/<name>.png."""
    images = [shot(f"{name}_{k}", objects, scene, **options) for k, options in enumerate(shots)]
    return sk.save_mosaic(images, name, columns=len(images))


def strip_previews(model_id: str, scene: bpy.types.Scene) -> None:
    """Prévia da fita (inteira e a ponta de perto, viradas) e no contexto: sob um tampo
    genérico, de dia e de noite, e atrás do monitor_27_flat, de noite, com a parede."""
    model = model_objects(scene)
    flip = Matrix.Rotation(math.pi, 4, "X")  # difusor para cima: a lente aparece
    with placed(scene, model, flip):
        tiles(model_id, model, scene, [{}, {"camera_at": STRIP_CLOSE}])

    inset, scale = STRIP_UNDER_DESK
    under = Matrix.Translation((0.0, DESK[1] / 2.0 - inset, DESK[3] - DESK[2])) @ Matrix.Diagonal((scale, 1.0, 1.0, 1.0))
    with preview_objects(scene, (PREVIEW_DESK, desk_builder())) as desk, placed(scene, model, under):
        images = [
            shot(f"{model_id}_context_0", [*model, *desk], scene, view=UNDER_DESK_VIEW),
            shot(f"{model_id}_context_1", [*model, *desk], scene, view=UNDER_DESK_VIEW, night=True),
        ]

    path = os.path.join(sk.MODELS_DIR, "monitor_27_flat.glb")
    vesa = arm.measure_vesa("monitor_27_flat", scene)
    above, scale = STRIP_BEHIND_MONITOR
    housing_back = -vesa["vesa"][2]  # y do Blender da traseira da carcaça
    behind = (
        Matrix.Translation((0.0, housing_back, vesa["panel_center_y"] + above))
        @ Matrix.Rotation(math.radians(90.0), 4, "X")
        @ Matrix.Diagonal((scale, 1.0, 1.0, 1.0))
    )
    with arm.imported_glb(path, scene) as monitor, placed(scene, model, behind):
        with preview_objects(scene, (PREVIEW_WALL, wall_builder(housing_back + WALL_BEHIND))) as wall:
            framed = [*model, *monitor, *wall]
            images.append(shot(f"{model_id}_context_2", framed, scene, view=BEHIND_MONITOR_VIEW, night=True))
    sk.save_mosaic(images, f"{model_id}_context", columns=len(images))


def measure_support(monitor_id: str, objects: Sequence[bpy.types.Object]) -> dict:
    """Ponto de apoio do monitor importado (sistema do site, escala 1, paisagem): o centro
    da borda de cima no meio da espessura, na face de cima. Mede também a espessura da
    borda e quanto abaixo do topo começa a carcaça (o contrapeso precisa caber antes)."""
    body = arm.monitor_body(objects, monitor_id)
    verts, polys = arm.mesh_world(body)
    top = max(v.z for v in verts)
    probe = top - PROBE_BELOW_TOP
    tree = BVHTree.FromPolygons(verts, polys)
    front, *_ = tree.ray_cast(Vector((0.0, -2.0, probe)), Vector((0.0, 1.0, 0.0)))
    back, *_ = tree.ray_cast(Vector((0.0, 2.0, probe)), Vector((0.0, -1.0, 0.0)))
    if front is None or back is None:
        raise RuntimeError(f"{monitor_id}: as sondas não acharam a borda de cima")
    housing = max(v.z for v in verts if v.y > back.y + 0.001)
    center_y = (front.y + back.y) / 2.0
    return {
        "id": monitor_id,
        "support": (0.0, round(top, 4), round(-center_y, 4)),
        "edge": round(back.y - front.y, 4),
        "housing_below_top": round(top - housing, 4),
        "blender": Vector((0.0, center_y, top)),
    }


def bar_previews(model_id: str, scene: bpy.types.Scene) -> None:
    """Prévia da barra (3/4 e o grampo de perto) e no contexto, sobre o monitor_27_flat com um
    tampo genérico (frente, trás e noite). Confere a barra nos cinco monitores."""
    model = model_objects(scene)
    tiles(model_id, model, scene, [{}, {"camera_at": BAR_CLOSE}])

    print("ponto de apoio da barra nos monitores (site: x, y, z; escala 1, paisagem):")
    for monitor_id in MONITORS:
        path = os.path.join(sk.MODELS_DIR, f"{monitor_id}.glb")
        with arm.imported_glb(path, scene) as monitor:
            support = measure_support(monitor_id, monitor)
            found = []
            for scale in CHECK_SCALES:
                lifted = Matrix.Translation(support["blender"] + Vector((0.0, 0.0, CHECK_LIFT)))
                with placed(scene, model, lifted @ Matrix.Diagonal((scale, 1.0, 1.0, 1.0))):
                    pairs = arm.crossings({"monitor": monitor, "barra": model}, [("monitor", "barra")])
                found += [f"{pair} (escala x {scale})" for pair in pairs]
            print(
                f"  {monitor_id}: apoio {support['support']}, borda de {support['edge']} m, "
                f"carcaça {support['housing_below_top']} m abaixo do topo, "
                f"cruzamentos (escala x {' e '.join(map(str, CHECK_SCALES))}): {', '.join(found) or 'nenhum'}"
            )
            if found:
                raise RuntimeError(f"{model_id}: o grampo atravessa o {monitor_id}")
            if support["edge"] > GRIP - 2.0 * CHECK_LIFT:
                raise RuntimeError(f"{model_id}: a borda do {monitor_id} não cabe na abertura de {GRIP} m")
            if support["housing_below_top"] <= WEIGHT_DROP:
                raise RuntimeError(f"{model_id}: o contrapeso bate na carcaça do {monitor_id}")
    print("face de luz:", facet_site(BAR_DIAMETER, GRIP))

    path = os.path.join(sk.MODELS_DIR, "monitor_27_flat.glb")
    with arm.imported_glb(path, scene) as monitor:
        support = measure_support("monitor_27_flat", monitor)
        slab = sk.MeshBuilder()
        slab.box((1.2, 0.6, 0.03), (0.0, -0.12, -0.015), sk.material(PREVIEW_DESK, "wood"), bevel=0.004)
        on_top = Matrix.Translation(support["blender"])
        with preview_objects(scene, (PREVIEW_DESK, slab)) as desk, placed(scene, model, on_top):
            framed = [*model, *monitor]
            images = [
                shot(f"{model_id}_context_0", framed, scene),
                shot(f"{model_id}_context_1", framed, scene, view=BACK_VIEW),
                shot(f"{model_id}_context_2", [*framed, *desk], scene, night=True),
            ]
    sk.save_mosaic(images, f"{model_id}_context", columns=len(images))


# ---------------------------------------------------------------------------
# Parâmetros e execução
# ---------------------------------------------------------------------------

BUILDERS = {"led_strip": (check_strip, build_strip), "monitor_light_bar": (check_bar, build_bar)}
PREVIEWS = {"led_strip": strip_previews, "monitor_light_bar": bar_previews}


def make_parser(kind: str = DEFAULT_KIND) -> sk.ArgumentParser:
    """Parâmetros do modelo de kind (os nomes são os argumentos de build). --kind entra com
    o próprio kind como padrão: escolher o modelo nunca conta como variante."""
    parser = sk.base_parser(
        SPECS[kind],
        "Luzes da rodada 3b do Setupscape: --kind led_strip (fita de LED, padrão) ou "
        "monitor_light_bar (barra de luz sobre o monitor). Cada tipo é um modelo-base.",
        color=DEFAULT_COLOR,
    )
    parser.prog = "light_fixtures.py"
    parser.add_argument("--kind", choices=KINDS, default=kind, help="o modelo: fita de LED ou barra do monitor")
    if kind == "led_strip":
        parser.add_argument("--length", type=float, default=STRIP_LENGTH, help="comprimento em X (m); o site estica em X")
        parser.add_argument("--width", type=float, default=STRIP_WIDTH, help="largura do perfil (m)")
        parser.add_argument("--height", type=float, default=STRIP_HEIGHT, help="altura do perfil (m)")
    else:
        parser.add_argument("--length", type=float, default=BAR_LENGTH, help="comprimento da barra em X (m)")
        parser.add_argument("--diameter", type=float, default=BAR_DIAMETER, help="diâmetro da barra (m)")
        parser.add_argument("--grip", type=float, default=GRIP, help="abertura do grampo (m): espessura da borda + folga")
    return parser


def pick_kind(argv: Sequence[str]) -> str:
    """O tipo pedido em --kind; sem ele, o do --id (modelo-base ou variante registrada em
    variants.json), senão o padrão."""
    pre = sk.ArgumentParser(prog="light_fixtures.py", add_help=False)
    pre.add_argument("--kind", choices=KINDS, default=None)
    pre.add_argument("--id", dest="model_id", default=None)
    known, _rest = pre.parse_known_args(list(argv))
    if known.kind is not None:
        return known.kind
    owner = sk.read_variants().get(known.model_id, known.model_id)
    return owner if owner in KINDS else DEFAULT_KIND


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica o modelo de --kind; com prévia, grava também as prévias de
    perto e no contexto. Devolve None quando só a ajuda (--help) foi pedida."""
    args = list(sk.script_args() if argv is None else argv)
    kind = pick_kind(args)
    check, build = BUILDERS[kind]
    result = sk.run(SPECS[kind], make_parser(kind), check, build, args)
    if result is not None and result["preview"] is not None:
        PREVIEWS[kind](result["entry"]["id"], bpy.data.scenes[sk.BUILD_SCENE])
    return result


if __name__ == "__main__":
    main()
