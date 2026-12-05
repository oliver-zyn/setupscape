"""monitor_arm: braço articulado de monitor (simples e duplo) do Setupscape (rodada 3b).

Um script para os dois modelos: --kind single (padrão, o monitor_arm_single) e --kind
double (o monitor_arm_double, dois braços no mesmo poste). Contrato completo no STYLE_KIT,
seção "Rodada 3b: braço de monitor".

Não é um modelo rígido: o site posa as juntas. Origem no eixo do poste, na superfície de
cima do tampo (z = 0 no Blender). Frente para -Y no Blender (+Z no site). Nós, cada um com
a origem no pivô dele e, no GLB, só translação (sem rotação nem escala):

    <id>_body                 grampo em C na borda de trás do tampo e o poste (fixo)
      arm_<i>_lower           colar em volta do poste e o segmento de baixo (L1)
        arm_<i>_upper         cotovelo: segmento de cima (L2), guinada e arfagem
          arm_<i>_head        punho: giro, suporte e placa VESA 100 x 100
            socket_vesa_<i>   centro da face da frente da placa

Pose de repouso: braços esticados para a frente e nivelados (no duplo, o braço 2 acima do
1, longe o bastante para os dois apontarem para a frente sem se cruzar).

Materiais: paint_main (o site recolore) no grampo, no poste, nos segmentos e na cabeça;
juntas (flange, tampa do poste, colar, cotovelo, punho), parafuso do grampo e placa VESA em
<id>_metal (cinza neutro). Sem emissivo. scale_axes vazio: o site não escala o braço.

O grampo serve em todas as mesas do contrato (tampo de 0,03 m; travessa de trás a 0,03 m
da borda; parede 0,02 m atrás da borda): ocupa BACK_T atrás da borda e, embaixo do tampo,
só os JAW_REACH primeiros metros a partir da borda, à frente da travessa.

Depois de publicar (com prévia), o script também grava prévias posadas pela cinemática
inversa de pose_arm (a mesma conta que o site pode usar): o braço dobrado, o duplo aberto
e o braço segurando monitores de verdade (GLBs do manifesto importados, sem o part_stand,
com a traseira da carcaça no socket_vesa), e imprime a tabela do ponto VESA dos monitores.

Executar: veja tools/blender/README.md. Exemplos:
    blender --background --factory-startup --python tools/blender/monitor_arm.py -- --kind single
    blender --background --factory-startup --python tools/blender/monitor_arm.py -- --kind double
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

MODEL_ID = "monitor_arm_single"
MODEL = sk.ModelSpec(MODEL_ID, "monitor_arm", scale_axes=())

KINDS = {"single": 1, "double": 2}  # tipo -> número de braços
DEFAULT_KIND = "single"
DEFAULT_COLOR = "body_light"
DEFAULT_LOWER = 0.25  # L1: do eixo do poste ao pivô do cotovelo
DEFAULT_UPPER = 0.25  # L2: do pivô do cotovelo ao pivô do punho
DEFAULT_POLE_HEIGHT = 0.50  # topo do poste acima do tampo

# Variantes publicadas: id -> parâmetros fora do padrão (nomes de build).
FAMILY = {"monitor_arm_double": {"kind": "double"}}
# Orçamento de triângulos (STYLE_KIT): simples 1.500 (o da categoria), duplo 2.500.
BUDGET = {"monitor_arm_single": 1500, "monitor_arm_double": 2500}

# Mesas (STYLE_KIT, contrato das mesas): todas com tampo de 0,03 m, parede de fundo 0,02 m
# atrás da borda de trás e a travessa de trás com a face de fora a 0,03 m da borda.
DESK_TOP = 0.03
WALL_GAP = 0.02
APRON_INSET = 0.03

# Grampo em C, em metros. A borda de trás do tampo fica EDGE_OFFSET atrás do eixo do poste.
EDGE_OFFSET = 0.035
CLAMP_WIDTH = 0.07
CLAMP_FRONT = 0.042  # a placa de cima vai até aqui à frente do eixo do poste
PLATE_T = 0.010  # placa de cima, sobre o tampo
BACK_T = 0.008  # placa de trás, atrás da borda (no máximo 0,01: a parede fica a 0,02)
JAW_GAP = 0.006  # do lado de baixo do tampo ao mordente
JAW_T = 0.012
JAW_REACH = 0.024  # mordente embaixo do tampo, a partir da borda (travessa a 0,03)
CLAMP_BEVEL = 0.0015
SCREW_INSET = 0.013  # eixo do parafuso à frente da borda
PAD = (0.009, 0.004)  # sapata do parafuso: raio e espessura (encosta no tampo por baixo)
ROD_R = 0.0035
KNOB = (0.011, 0.016)  # manípulo: raio e altura
KNOB_GAP = 0.004  # do mordente ao manípulo

# Poste.
POLE_R = 0.0175  # 35 mm de diâmetro
FLANGE = (0.026, 0.014)  # pé do poste sobre a placa: raio e altura
CAP = (0.019, 0.010)  # tampa do topo: raio e altura

# Braço.
COLLAR_R = 0.028
COLLAR_H = 0.05
COLLAR_CLEAR = 0.002  # folga do colar até o pé, a tampa e o outro colar
LOWER_W = 0.038
UPPER_W = 0.036
BAR_H = 0.030
BAR_BEVEL = 0.005
BAR_INTO_COLLAR = 0.015  # o segmento de baixo começa dentro do colar
ELBOW_R = 0.024
ELBOW_RISE = 0.036  # pivô do upper acima do eixo do lower (o upper passa por cima ao dobrar)
ELBOW_BELOW = 0.017  # o cotovelo desce abaixo do eixo do lower
ELBOW_ABOVE = 0.028  # e sobe acima do pivô do upper
WRIST_R = 0.021
WRIST_HALF = 0.026  # meia altura do punho
NECK = (0.03, 0.034)  # largura e altura do pescoço da cabeça
NECK_START = 0.010  # o pescoço sai de dentro do punho
BRACKET = (0.07, 0.012, 0.075)  # suporte atrás da placa: largura, espessura, altura
VESA_PLATE = (0.11, 0.008, 0.11)  # placa VESA 100 x 100: largura, espessura, altura
HEAD_REACH = 0.06  # do pivô do punho à face da frente da placa
HEAD_BEVEL = 0.004
PLATE_BEVEL = 0.002
PITCH_LIMIT = 35.0  # arfagem do upper, graus, para cima e para baixo

POLE_SEGMENTS = 20
JOINT_SEGMENTS = 16
SMALL_SEGMENTS = 12

# Altura do colar (centro, = origem do arm_<i>_lower) na pose de repouso. No duplo, 0,12 m
# entre os dois: com os dois braços para a frente, nada se cruza (placas a 1 cm).
REST_COLLARS = {1: (0.25,), 2: (0.19, 0.31)}
# Distância mínima entre os centros dos colares no duplo (colares sem se sobrepor).
COLLAR_PITCH_MIN = COLLAR_H + COLLAR_CLEAR

# Prévias posadas (depois de publicar). Monitores medidos para a tabela do ponto VESA.
MONITORS = (
    "monitor_27_flat",
    "monitor_27_curved",
    "monitor_ultrawide_flat",
    "monitor_ultrawide_curved",
    "monitor_superwide_curved",
)
PREVIEW_FRONT = (0.9, -1.5, 0.85)
PREVIEW_BACK = (1.0, 1.4, 0.9)
PREVIEW_TOP = (0.55, -0.9, 1.5)
PREVIEW_DESK = "monitor_arm_preview_desk"


def collar_range(pole_height: float) -> tuple[float, float]:
    """Faixa da altura do centro do colar (origem do lower) sobre o tampo, de um braço só:
    do pé do poste à tampa do topo, com COLLAR_CLEAR de folga."""
    low = PLATE_T + FLANGE[1] + COLLAR_CLEAR + COLLAR_H / 2.0
    high = pole_height - CAP[1] - COLLAR_CLEAR - COLLAR_H / 2.0
    return low, high


def check(kind: str, lower_length: float, upper_length: float, pole_height: float) -> None:
    """Recusa medidas fora da faixa (roda antes de limpar a cena de trabalho)."""
    if kind not in KINDS:
        raise ValueError(f"kind inválido: {kind!r} (use {', '.join(KINDS)})")
    sk.finite_positive(lower_length=lower_length, upper_length=upper_length, pole_height=pole_height)
    if not 0.18 <= lower_length <= 0.35:
        raise ValueError("lower_length fora de 0,18 a 0,35 m")
    if not 0.18 <= upper_length <= 0.35:
        raise ValueError("upper_length fora de 0,18 a 0,35 m")
    if not 0.40 <= pole_height <= 0.70:
        raise ValueError("pole_height fora de 0,40 a 0,70 m")
    low, high = collar_range(pole_height)
    rest = REST_COLLARS[KINDS[kind]]
    if rest[0] < low or rest[-1] > high:
        raise ValueError(f"poste baixo demais para o colar de repouso em {rest[-1]} m")
    # Desenho: o atrás da borda e embaixo do tampo cabem em todas as mesas, e o segmento de
    # cima entra no cotovelo e no punho em qualquer arfagem até PITCH_LIMIT.
    if BACK_T > WALL_GAP / 2.0 or JAW_REACH > APRON_INSET - 0.004:
        raise ValueError("grampo grande demais para a parede ou a travessa de trás")
    pitch = math.radians(PITCH_LIMIT)
    if ELBOW_R * math.sin(pitch) + BAR_H / 2.0 * math.cos(pitch) > ELBOW_ABOVE:
        raise ValueError("cotovelo baixo demais para a arfagem máxima")
    if WRIST_R * math.sin(pitch) + BAR_H / 2.0 * math.cos(pitch) > WRIST_HALF:
        raise ValueError("punho baixo demais para a arfagem máxima")


def build_body(model_id: str, scene: bpy.types.Scene, paint, metal, pole_height: float) -> bpy.types.Object:
    """Grampo em C na borda de trás do tampo, parafuso com sapata e manípulo, e o poste."""
    body = sk.MeshBuilder()
    e = EDGE_OFFSET
    jaw_top = -(DESK_TOP + JAW_GAP)
    jaw_bottom = jaw_top - JAW_T
    # Perfil em C no plano (y, z), extrudado em x: placa de cima sobre o tampo, placa de trás
    # descendo atrás da borda e mordente embaixo do tampo, aberto para a frente.
    profile = [
        (-CLAMP_FRONT, 0.0),
        (e, 0.0),
        (e, jaw_top),
        (e - JAW_REACH, jaw_top),
        (e - JAW_REACH, jaw_bottom),
        (e + BACK_T, jaw_bottom),
        (e + BACK_T, PLATE_T),
        (-CLAMP_FRONT, PLATE_T),
    ]
    body.prism(profile, CLAMP_WIDTH, (0.0, 0.0, 0.0), paint, axis="x", bevel=CLAMP_BEVEL)

    # Parafuso: sapata encostada no tampo por baixo, haste aparente acima e abaixo do
    # mordente (a parte de dentro não existe) e manípulo.
    screw_y = e - SCREW_INSET
    pad_r, pad_t = PAD
    body.cylinder(pad_r, pad_t, (0.0, screw_y, -DESK_TOP - pad_t / 2.0), metal, SMALL_SEGMENTS, drop=("+z",))
    rod_top = -DESK_TOP - pad_t
    body.cylinder(ROD_R, rod_top - jaw_top, (0.0, screw_y, (rod_top + jaw_top) / 2.0), metal, 8, drop=("+z", "-z"))
    knob_top = jaw_bottom - KNOB_GAP
    body.cylinder(ROD_R, KNOB_GAP, (0.0, screw_y, jaw_bottom - KNOB_GAP / 2.0), metal, 8, drop=("+z", "-z"))
    knob_r, knob_h = KNOB
    body.cylinder(knob_r, knob_h, (0.0, screw_y, knob_top - knob_h / 2.0), metal, SMALL_SEGMENTS)

    # Poste: pé sobre a placa de cima, tubo e tampa no topo.
    flange_r, flange_h = FLANGE
    body.cylinder(flange_r, flange_h, (0.0, 0.0, PLATE_T + flange_h / 2.0), metal, POLE_SEGMENTS, drop=("-z",))
    cap_r, cap_h = CAP
    pole_bottom = PLATE_T + flange_h - 0.002
    pole_top = pole_height - cap_h + 0.002
    body.cylinder(POLE_R, pole_top - pole_bottom, (0.0, 0.0, (pole_bottom + pole_top) / 2.0), paint, POLE_SEGMENTS, drop=("+z", "-z"))
    body.cylinder(cap_r, cap_h, (0.0, 0.0, pole_height - cap_h / 2.0), metal, POLE_SEGMENTS)
    return body.to_object(f"{model_id}_body", scene)


def build_arm(
    index: int,
    scene: bpy.types.Scene,
    parent: bpy.types.Object,
    paint,
    metal,
    collar: float,
    lower_length: float,
    upper_length: float,
) -> list[bpy.types.Object]:
    """Um braço em repouso (esticado para a frente, nivelado): lower, upper, head e o
    socket_vesa, em hierarquia sob parent, cada nó com a origem no pivô dele."""
    # Lower: colar (origem no eixo do poste, no meio da altura do colar), segmento e a
    # coluna do cotovelo, que sobe até acima do pivô do upper.
    lower = sk.MeshBuilder()
    lower.cylinder(COLLAR_R, COLLAR_H, (0.0, 0.0, 0.0), metal, POLE_SEGMENTS)
    lower.box(
        (LOWER_W, lower_length - BAR_INTO_COLLAR, BAR_H),
        (0.0, -(BAR_INTO_COLLAR + lower_length) / 2.0, 0.0),
        paint,
        bevel=BAR_BEVEL,
        drop=("+y", "-y"),
    )
    elbow_low, elbow_high = -ELBOW_BELOW, ELBOW_RISE + ELBOW_ABOVE
    lower.cylinder(
        ELBOW_R,
        elbow_high - elbow_low,
        (0.0, -lower_length, (elbow_low + elbow_high) / 2.0),
        metal,
        JOINT_SEGMENTS,
    )
    lower_obj = lower.to_object(f"arm_{index}_lower", scene)

    # Upper: só o segmento, do pivô do cotovelo ao do punho (as pontas ficam dentro das juntas).
    upper = sk.MeshBuilder()
    upper.box(
        (UPPER_W, upper_length, BAR_H),
        (0.0, -upper_length / 2.0, 0.0),
        paint,
        bevel=BAR_BEVEL,
        drop=("+y", "-y"),
    )
    upper_obj = upper.to_object(f"arm_{index}_upper", scene)

    # Head: punho (giro), pescoço, suporte e placa VESA; o centro da placa na altura do pivô.
    head = sk.MeshBuilder()
    head.cylinder(WRIST_R, 2.0 * WRIST_HALF, (0.0, 0.0, 0.0), metal, JOINT_SEGMENTS)
    plate_w, plate_t, plate_h = VESA_PLATE
    bracket_w, bracket_t, bracket_h = BRACKET
    plate_back = HEAD_REACH - plate_t
    bracket_front = plate_back - bracket_t
    neck_w, neck_h = NECK
    head.box(
        (neck_w, bracket_front - NECK_START, neck_h),
        (0.0, -(NECK_START + bracket_front) / 2.0, 0.0),
        paint,
        bevel=HEAD_BEVEL,
        drop=("+y", "-y"),
    )
    head.box(
        (bracket_w, bracket_t, bracket_h),
        (0.0, -(bracket_front + plate_back) / 2.0, 0.0),
        paint,
        bevel=HEAD_BEVEL,
        drop=("-y",),
    )
    head.box(
        (plate_w, plate_t, plate_h),
        (0.0, -(plate_back + HEAD_REACH) / 2.0, 0.0),
        metal,
        bevel=PLATE_BEVEL,
    )
    head_obj = head.to_object(f"arm_{index}_head", scene)
    socket = sk.socket(f"socket_vesa_{index}", (0.0, 0.0, HEAD_REACH), scene)

    for child, owner, location in (
        (lower_obj, parent, (0.0, 0.0, collar)),
        (upper_obj, lower_obj, (0.0, -lower_length, ELBOW_RISE)),
        (head_obj, upper_obj, (0.0, -upper_length, 0.0)),
        (socket, head_obj, (0.0, -HEAD_REACH, 0.0)),
    ):
        child.parent = owner
        child.location = location
    return [lower_obj, upper_obj, head_obj, socket]


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    color: str = DEFAULT_COLOR,
    kind: str = DEFAULT_KIND,
    lower_length: float = DEFAULT_LOWER,
    upper_length: float = DEFAULT_UPPER,
    pole_height: float = DEFAULT_POLE_HEIGHT,
) -> list[bpy.types.Object]:
    """Cria o grampo com o poste e os braços em repouso; devolve os objetos do modelo."""
    check(kind, lower_length, upper_length, pole_height)
    paint = sk.paint_main(color, roughness=0.6, metallic=0.1)
    metal = sk.material(f"{model_id}_metal", "neutral_gray", roughness=0.6, metallic=0.2)
    body = build_body(model_id, scene, paint, metal, pole_height)
    objects = [body]
    for index, collar in enumerate(REST_COLLARS[KINDS[kind]], start=1):
        objects += build_arm(index, scene, body, paint, metal, collar, lower_length, upper_length)

    limit = BUDGET.get(model_id)
    triangles = sk.count_triangles(objects)
    if limit is not None and triangles > limit:
        raise RuntimeError(f"{model_id}: {triangles} triângulos, acima do orçamento de {limit}")
    return objects


# ---------------------------------------------------------------------------
# Pose (cinemática inversa) e prévias posadas
# ---------------------------------------------------------------------------


def arm_nodes(scene: bpy.types.Scene, index: int) -> tuple[bpy.types.Object, ...]:
    names = (f"arm_{index}_lower", f"arm_{index}_upper", f"arm_{index}_head", f"socket_vesa_{index}")
    return tuple(scene.objects[name] for name in names)


def rest_pose(scene: bpy.types.Scene) -> None:
    """Volta os braços da cena à pose de repouso do GLB."""
    for index, collar in enumerate(REST_COLLARS[2 if "arm_2_lower" in scene.objects else 1], start=1):
        lower, upper, head, _socket = arm_nodes(scene, index)
        lower.location.z = collar
        for node in (lower, upper, head):
            node.rotation_mode = "XYZ"
            node.rotation_euler = (0.0, 0.0, 0.0)
    scene.view_layers[0].update()


def pose_arm(
    scene: bpy.types.Scene,
    index: int,
    vesa_site: Sequence[float],
    collar: float,
    facing_deg: float = 0.0,
    elbow: str = "back",
) -> dict:
    """Posa o braço index para a face da placa ficar em vesa_site (sistema do site, relativo
    à origem do braço) virada para facing_deg (guinada do site; 0 = para a frente), com o
    centro do colar em collar. É a conta que o site faz:

        punho W = vesa - HEAD_REACH * frente(facing)
        arfagem p = asin((W.y - collar - ELBOW_RISE) / L2), até PITCH_LIMIT
        no plano: dois segmentos L1 e L2 cos p até W (lei dos cossenos), cotovelo para
        trás (elbow="back") ou para a frente, sem o cotovelo passar da parede
        lower.rotation.y = guinada do lower; upper (ordem YXZ) y = guinada relativa,
        x = -p; head (ordem XYZ) x = +p, y = facing - guinada do upper

    No Blender a guinada do site é o giro em Z e a arfagem o giro em X (mesmo sinal).
    """
    lower, upper, head, socket = arm_nodes(scene, index)
    l1 = -upper.location.y
    rise = upper.location.z
    l2 = -head.location.y
    reach = -socket.location.y
    target = sk.site_to_blender(vesa_site)
    psi = math.radians(facing_deg)
    forward = Vector((math.sin(psi), -math.cos(psi), 0.0))
    wrist = target - reach * forward
    rise_ratio = (wrist.z - collar - rise) / l2
    if abs(rise_ratio) > math.sin(math.radians(PITCH_LIMIT)) + 1e-9:
        raise ValueError(f"braço {index}: arfagem acima de {PITCH_LIMIT} graus")
    pitch = math.asin(rise_ratio)
    l2_flat = l2 * math.cos(pitch)
    distance = math.hypot(wrist.x, wrist.y)
    if not abs(l1 - l2_flat) - 1e-9 <= distance <= l1 + l2_flat + 1e-9:
        raise ValueError(f"braço {index}: punho a {distance:.3f} m, fora do alcance")
    heading = math.atan2(wrist.x, -wrist.y)
    cos_beta = (l1 * l1 + distance * distance - l2_flat * l2_flat) / (2.0 * l1 * distance)
    beta = math.acos(max(-1.0, min(1.0, cos_beta)))
    wall_limit = EDGE_OFFSET + WALL_GAP - ELBOW_R  # y máximo (Blender) do eixo do cotovelo
    options = [
        (theta, Vector((l1 * math.sin(theta), -l1 * math.cos(theta), 0.0)))
        for theta in (heading + beta, heading - beta)
    ]
    options = [option for option in options if option[1].y <= wall_limit + 1e-9]
    if not options:
        raise ValueError(f"braço {index}: o cotovelo bateria na parede")
    options.sort(key=lambda option: option[1].y, reverse=(elbow == "back"))
    theta_lower, elbow_xy = options[0]
    span = wrist.to_2d() - elbow_xy.to_2d()
    theta_upper = math.atan2(span.x, -span.y)

    lower.location.z = collar
    lower.rotation_mode = "XYZ"
    lower.rotation_euler = (0.0, 0.0, theta_lower)
    upper.rotation_mode = "XYZ"  # Rz @ Rx: arfagem local, depois a guinada
    upper.rotation_euler = (-pitch, 0.0, theta_upper - theta_lower)
    head.rotation_mode = "ZYX"  # Rx @ Rz: desfaz a arfagem, depois a guinada
    head.rotation_euler = (pitch, 0.0, psi - theta_upper)
    scene.view_layers[0].update()
    miss = (socket.matrix_world.translation - target).length
    if miss > 1e-6:
        raise RuntimeError(f"braço {index}: socket_vesa a {miss:.2e} m do alvo")
    plate_normal = head.matrix_world.to_3x3() @ Vector((0.0, -1.0, 0.0))
    if abs(plate_normal.z) > 1e-6:
        raise RuntimeError(f"braço {index}: placa fora da vertical")
    return {
        "lower_deg": round(math.degrees(theta_lower), 1),
        "upper_deg": round(math.degrees(theta_upper - theta_lower), 1),
        "pitch_deg": round(math.degrees(pitch), 1),
        "head_deg": round(math.degrees(psi - theta_upper), 1),
        "elbow_site": tuple(round(c, 3) for c in (elbow_xy.x, collar + rise, -elbow_xy.y)),
    }


DATA_KINDS = ("objects", "meshes", "materials", "images", "textures", "node_groups", "collections", "actions")


@contextmanager
def imported_glb(path: str, scene: bpy.types.Scene) -> Iterator[list[bpy.types.Object]]:
    """Importa o GLB na cena de trabalho e apaga tudo o que a importação criou na saída
    (nada fica para a próxima execução nem para o arquivo aberto)."""
    before = {kind: {d.as_pointer() for d in getattr(bpy.data, kind)} for kind in DATA_KINDS}
    try:
        with bpy.context.temp_override(scene=scene, view_layer=scene.view_layers[0]):
            result = bpy.ops.import_scene.gltf(filepath=path)
        if "FINISHED" not in result:
            raise RuntimeError(f"importação de {path} falhou: {result}")
        objects = [o for o in bpy.data.objects if o.as_pointer() not in before["objects"]]
        for obj in objects:
            if scene.collection.all_objects.get(obj.name) is None:
                for owner in list(obj.users_collection):
                    owner.objects.unlink(obj)
                scene.collection.objects.link(obj)
        scene.view_layers[0].update()
        yield objects
    finally:
        for kind in DATA_KINDS:
            collection = getattr(bpy.data, kind)
            for datablock in [d for d in collection if d.as_pointer() not in before[kind]]:
                collection.remove(datablock)


def mesh_world(obj: bpy.types.Object) -> tuple[list[Vector], list[tuple[int, ...]]]:
    verts = [obj.matrix_world @ v.co for v in obj.data.vertices]
    return verts, [tuple(p.vertices) for p in obj.data.polygons]


def monitor_body(objects: Sequence[bpy.types.Object], monitor_id: str) -> bpy.types.Object:
    return next(o for o in objects if o.type == "MESH" and o.name.startswith(f"{monitor_id}_body"))


def measure_vesa(monitor_id: str, scene: bpy.types.Scene) -> dict:
    """Ponto VESA do monitor no sistema do site (origem no centro da base, y para cima, +Z
    para a frente, escala 1, paisagem): o centro da traseira da carcaça atrás do centro do
    painel (raio de trás para a frente em x do centro, na altura do centro do painel)."""
    path = os.path.join(sk.MODELS_DIR, f"{monitor_id}.glb")
    with imported_glb(path, scene) as objects:
        body = monitor_body(objects, monitor_id)
        verts, polys = mesh_world(body)
        xs = [v.x for v in verts]
        zs = [v.z for v in verts]
        center_x = (min(xs) + max(xs)) / 2.0
        center_z = (min(zs) + max(zs)) / 2.0
        tree = BVHTree.FromPolygons(verts, polys)
        hit, _normal, _index, _distance = tree.ray_cast(Vector((center_x, 2.0, center_z)), Vector((0.0, -1.0, 0.0)))
        front, _normal, _index, _distance = tree.ray_cast(Vector((center_x, -2.0, center_z)), Vector((0.0, 1.0, 0.0)))
        if hit is None or front is None:
            raise RuntimeError(f"{monitor_id}: o raio não achou a carcaça ou a tela")
    return {
        "id": monitor_id,
        "vesa": (round(center_x, 4), round(center_z, 4), round(-hit.y, 4)),
        "panel_center_y": round(center_z, 4),
        "screen_front_z": round(-front.y, 4),
        "panel_height": round(max(zs) - min(zs), 4),
    }


def vesa_table(scene: bpy.types.Scene) -> dict[str, dict]:
    table = {monitor_id: measure_vesa(monitor_id, scene) for monitor_id in MONITORS}
    print("ponto VESA dos monitores (site: x, y, z; escala 1, paisagem):")
    for row in table.values():
        print(
            f"  {row['id']}: VESA {row['vesa']}, centro do painel y = {row['panel_center_y']}, "
            f"frente da tela no centro z = {row['screen_front_z']}, altura do painel {row['panel_height']}"
        )
    return table


@contextmanager
def held_monitor(
    monitor_id: str, scene: bpy.types.Scene, vesa: dict, socket: bpy.types.Object, facing_deg: float = 0.0
) -> Iterator[list[bpy.types.Object]]:
    """Importa o monitor sem o part_stand, com a traseira da carcaça (ponto VESA) no socket."""
    path = os.path.join(sk.MODELS_DIR, f"{monitor_id}.glb")
    with imported_glb(path, scene) as objects:
        for stand in [o for o in objects if o.name.startswith("part_stand")]:
            objects.remove(stand)
            bpy.data.objects.remove(stand, do_unlink=True)
        vesa_blender = sk.site_to_blender(vesa["vesa"])
        turn = Matrix.Rotation(math.radians(facing_deg), 4, "Z")
        place = Matrix.Translation(socket.matrix_world.translation) @ turn @ Matrix.Translation(-vesa_blender)
        for obj in objects:
            if obj.parent is None:
                obj.matrix_world = place @ obj.matrix_world
        scene.view_layers[0].update()
        yield objects


@contextmanager
def desk_slab(scene: bpy.types.Scene, width: float, depth: float = 0.60) -> Iterator[bpy.types.Object]:
    """Pedaço do tampo (0,03 m, madeira) com a borda de trás EDGE_OFFSET atrás do poste."""
    slab = sk.MeshBuilder()
    wood = sk.material(PREVIEW_DESK, "wood")
    slab.box((width, depth, DESK_TOP), (0.0, EDGE_OFFSET - depth / 2.0, -DESK_TOP / 2.0), wood, bevel=0.006)
    obj = slab.to_object(PREVIEW_DESK, scene)
    try:
        yield obj
    finally:
        bpy.data.objects.remove(obj, do_unlink=True)


def crossings(groups: dict[str, Sequence[bpy.types.Object]], pairs: Sequence[tuple[str, str]]) -> list[str]:
    """Pares (de pairs) de grupos de malhas que se cruzam (BVH, triângulo contra triângulo)."""
    trees = {}
    for name, objects in groups.items():
        verts: list[Vector] = []
        polys: list[tuple[int, ...]] = []
        for obj in objects:
            if obj.type != "MESH":
                continue
            v, p = mesh_world(obj)
            polys += [tuple(i + len(verts) for i in poly) for poly in p]
            verts += v
        trees[name] = BVHTree.FromPolygons(verts, polys)
    return [f"{a} x {b}" for a, b in pairs if trees[a].overlap(trees[b])]


def arm_groups(scene: bpy.types.Scene, index: int) -> dict[str, list[bpy.types.Object]]:
    lower, upper, head, _socket = arm_nodes(scene, index)
    return {f"lower_{index}": [lower], f"upper_{index}": [upper], f"head_{index}": [head]}


def render_views(name: str, objects: Sequence[bpy.types.Object], scene: bpy.types.Scene, views: Sequence) -> str:
    """Uma prévia por vista; com mais de uma, junta lado a lado em previews/<name>.png."""
    if len(views) == 1:
        return sk.render_preview(name, objects, scene, view=views[0])
    tiles = [sk.take_pixels(sk.render_preview(f"{name}_{k}", objects, scene, view=v)) for k, v in enumerate(views)]
    return sk.save_mosaic(tiles, name, columns=len(views))


def posed_previews(model_id: str, scene: bpy.types.Scene) -> None:
    """Prévias posadas do modelo recém-publicado e a tabela do ponto VESA dos monitores."""
    model = [o for o in scene.objects if o.get(sk.TAG)]
    arms = 2 if "arm_2_lower" in scene.objects else 1
    table = vesa_table(scene)
    single_vesa = table["monitor_27_flat"]
    vesa_height = single_vesa["panel_center_y"]  # a tela na mesma altura que no pé
    try:
        if arms == 1:
            # Dobrado: placa logo à frente do poste (0,12 m), cotovelo para o lado.
            print("dobrado:", pose_arm(scene, 1, (0.0, vesa_height, 0.12), collar=0.20))
            with desk_slab(scene, 1.0) as slab:
                render_views(f"{model_id}_folded", [*model, slab], scene, [PREVIEW_TOP])
            # Segurando o monitor_27_flat à frente do poste, na altura do pé.
            print("com monitor:", pose_arm(scene, 1, (0.0, vesa_height, 0.16), collar=0.20))
            socket = scene.objects["socket_vesa_1"]
            with desk_slab(scene, 1.2) as slab, held_monitor("monitor_27_flat", scene, single_vesa, socket) as monitor:
                groups = {"monitor": monitor, "body": [scene.objects[f"{model_id}_body"]], **arm_groups(scene, 1)}
                pairs = [("monitor", "body"), ("monitor", "lower_1"), ("monitor", "upper_1")]
                print("cruzamentos:", crossings(groups, pairs) or "nenhum")
                render_views(f"{model_id}_monitor", [*model, slab, *monitor], scene, [PREVIEW_FRONT, PREVIEW_BACK])
            return
        # Duplo aberto: dois ultrawides de 0,814 m lado a lado com o poste no meio (centros
        # a +-0,412 m), placa 0,25 m à frente do poste; colares a 0,052 m um do outro.
        wide = table["monitor_ultrawide_flat"]
        height = wide["panel_center_y"]
        collars = (0.20, 0.20 + COLLAR_PITCH_MIN)
        half = 0.814 / 2.0 + 0.005
        for index, (x, collar) in enumerate(zip((-half, half), collars, strict=True), start=1):
            print(f"aberto, braço {index}:", pose_arm(scene, index, (x, height, 0.25), collar=collar))
        with desk_slab(scene, 1.6) as slab:
            render_views(f"{model_id}_open", [*model, slab], scene, [PREVIEW_FRONT])
            sockets = [scene.objects["socket_vesa_1"], scene.objects["socket_vesa_2"]]
            groups = {"body": [scene.objects[f"{model_id}_body"]], **arm_groups(scene, 1), **arm_groups(scene, 2)}
            arm_pairs = [(f"{a}_1", f"{b}_2") for a in ("lower", "upper", "head") for b in ("lower", "upper", "head")]
            print("cruzamentos entre os braços:", crossings(groups, arm_pairs) or "nenhum")
            with held_monitor("monitor_ultrawide_flat", scene, wide, sockets[0]) as left:
                with held_monitor("monitor_ultrawide_flat", scene, wide, sockets[1]) as right:
                    groups.update({"esquerdo": left, "direito": right})
                    pairs = [("esquerdo", "direito")] + [
                        (monitor, part)
                        for monitor in ("esquerdo", "direito")
                        for part in ("body", "lower_1", "upper_1", "lower_2", "upper_2")
                    ] + [("esquerdo", "head_2"), ("direito", "head_1")]
                    print("cruzamentos com os monitores:", crossings(groups, pairs) or "nenhum")
                    render_views(f"{model_id}_monitors", [*model, slab, *left, *right], scene, [PREVIEW_FRONT, PREVIEW_BACK])
    finally:
        rest_pose(scene)


def make_parser() -> sk.ArgumentParser:
    """Parâmetros do braço (os nomes são os argumentos de build)."""
    parser = sk.base_parser(
        MODEL,
        "Braço articulado de monitor do Setupscape: --kind single (monitor_arm_single) ou "
        "double (monitor_arm_double, dois braços no mesmo poste).",
        color=DEFAULT_COLOR,
    )
    parser.prog = "monitor_arm.py"
    parser.add_argument("--kind", choices=tuple(KINDS), default=DEFAULT_KIND, help="um braço ou dois no mesmo poste")
    parser.add_argument("--lower-length", type=float, default=DEFAULT_LOWER, help="L1, do poste ao cotovelo (m)")
    parser.add_argument("--upper-length", type=float, default=DEFAULT_UPPER, help="L2, do cotovelo ao punho (m)")
    parser.add_argument("--pole-height", type=float, default=DEFAULT_POLE_HEIGHT, help="topo do poste acima do tampo (m)")
    return parser


def kind_args(parser: sk.ArgumentParser, argv: list[str]) -> list[str]:
    """--kind sem --id publica monitor_arm_<kind>: `-- --kind double` gera o duplo."""
    args = sk.parse_args(parser, argv)
    if args is None or args.model_id is not None or args.kind == DEFAULT_KIND:
        return argv
    return [*argv, "--id", f"monitor_arm_{args.kind}"]


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica o braço; com prévia, grava também as prévias posadas.
    Devolve None quando só a ajuda (--help) foi pedida."""
    parser = make_parser()
    args = list(sk.script_args() if argv is None else argv)
    if not {"-h", "--help"} & set(args):
        args = sk.family_args(parser, kind_args(parser, args), FAMILY)
    result = sk.run(MODEL, parser, check, build, args)
    if result is not None and result["preview"] is not None:
        posed_previews(result["entry"]["id"], bpy.data.scenes[sk.BUILD_SCENE])
    return result


if __name__ == "__main__":
    main()
