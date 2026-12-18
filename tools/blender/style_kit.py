"""Kit de estilo dos modelos 3D do Setupscape (Blender 5.x, bpy).

Todo script de modelo em tools/blender/<id>.py importa este módulo, para que os
modelos sejam da mesma família. Regras completas em STYLE_KIT.md, na raiz.

PALETA FINAL (hex em sRGB; convertida para linear ao entrar no Principled BSDF)
    body_light    #f1f1f1   corpo claro (cor padrão de paint_main nas peças)
    body_dark     #1e1f24   corpo escuro (opção das peças; estrutura da mesa, moldura do pôster)
    neutral_gray  #8a8d93   cinza neutro
    wood          #c9a47c   madeira da mesa
    screen_off    #0b0c0f   tela desligada
    accent        #3d5afe   detalhe (acento)
    glass_tint    #46546b   vidro fumê translúcido (com alfa GLASS_ALPHA, só em glass())
    wall          #2b2d42   parede do quarto (cor padrão do paint_main de room_basic)
    floor         #d6d1c7   chão do quarto (claro e neutro)
    window_glass  #d3e3ee   vidro opaco claro da janela (sem transparência)
    leaf_green    #4f9a66   folhagem da planta
    soil          #3b2f29   terra do vaso
    paper         #ece7dc   papel do pôster
    coral         #e8735c   acento quente (arte do pôster)
    screen_glow   #b8c4ff   emissão da tela (emissive_screen)
    led_warm      #fff1d6   emissão da lâmpada (emissive_led)

MATERIAIS
    Principled BSDF sem texturas, rugosidade 0,6 a 0,9, metal 0 a 0,2,
    face única (backface culling ligado, exporta doubleSided = false).
    paint_main: corpo principal que o site recolore.
    Demais materiais: <id do modelo>_<uso>, por exemplo desk_120_wood.
    Materiais que acendem (emissive()): nomes exatos emissive_screen, emissive_rgb,
    emissive_led, emissive_strip, emissive_bar e emissive_hex, com cor base escura e Emission Color na cor padrão do STYLE_KIT,
    Emission Strength 1 (o glTF sai com emissiveFactor; o site controla a intensidade).
    Os outros materiais saem sem emissão; publish() confere isso no GLB.
    Vidro (glass): o mesmo Principled com alfa constante menor que 1, que o
    exportador glTF grava como alphaMode BLEND. Sem textura e sem transmissão.
    O kit só reaproveita dados que ele mesmo criou (marcados com TAG): materiais,
    a cena de trabalho e o mundo da prévia. Um homônimo que não é do kit nunca é
    alterado: o modelo para com erro.

SCRIPTS DE MODELO
    MODEL = ModelSpec(id, categoria, scale_axes, vista da prévia)
    check(medidas): recusa medidas fora da faixa sem tocar no Blender; build() a chama
        primeiro, e run() a chama antes de limpar a cena de trabalho.
    make_parser(): base_parser(MODEL, ...) com --id, --color e --no-preview, mais
        os parâmetros do modelo, cujos nomes são os argumentos de build(). Cores
        passam por color_arg, que recusa cor inválida já na leitura dos argumentos.
    main(argv): run(MODEL, make_parser(), check, build, argv) lê os argumentos,
        confere, monta, confere de novo e publica. --help só imprime a ajuda e devolve None.
    Variante: qualquer parâmetro fora do padrão exige --id diferente do id do
    modelo-base, para que uma variante nunca sobrescreva o GLB do modelo-base.
    O --id também nunca pode ser de outro script: ids planejados no STYLE_KIT
    (PLANNED_IDS), ids com script próprio (tools/blender/<id>.py) e variantes que
    outro script registrou em tools/blender/variants.json.

COORDENADAS
    Blender: Z para cima, frente do objeto virada para -Y.
    Site (three.js, depois da exportação glTF): Y para cima, frente para +Z.
    site (x, y, z)    -> Blender (x, -z, y)
    Blender (x, y, z) -> site (x, z, -y)
    Origem no centro da base do objeto, no chão (z = 0 no Blender).
    Hierarquia só em modelos com juntas (braço de monitor): cada filho com a origem no
    pivô, posição relativa ao pai e sem rotação (apply_transforms).

CENA DE TRABALHO
    Os modelos são montados só na cena "setupscape_build", que o kit cria, torna
    ativa na janela e limpa a cada modelo. Nenhum outro objeto do arquivo é tocado.
"""

from __future__ import annotations

import argparse
import inspect
import itertools
import json
import math
import os
import re
import struct
import sys
from collections.abc import Callable, Iterable, Iterator, Sequence
from contextlib import contextmanager
from dataclasses import dataclass

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Quaternion, Vector

KIT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.dirname(os.path.dirname(KIT_DIR))
MODELS_DIR = os.path.join(REPO_ROOT, "public", "models")
PREVIEWS_DIR = os.path.join(KIT_DIR, "previews")
MANIFEST_PATH = os.path.join(MODELS_DIR, "manifest.json")
# Variantes publicadas e o modelo-base (script) de cada uma: {"variants": {"desk_140": "desk_120"}}.
VARIANTS_PATH = os.path.join(KIT_DIR, "variants.json")

BUILD_SCENE = "setupscape_build"
PREVIEW_WORLD = "setupscape_preview_world"
# Objetos auxiliares da prévia (a câmera e o sol usam o mesmo nome nos dados; o chão, no material).
PREVIEW_CAMERA = "setupscape_preview_camera"
PREVIEW_SUN = "setupscape_preview_sun"
PREVIEW_GROUND = "setupscape_preview_ground"
PREVIEW_BLOOM = "setupscape_preview_bloom"  # compositor da prévia noturna (só durante o render)
PREVIEW_GLOW = "setupscape_preview_glow"  # luzes de brilho da prévia noturna: <este nome>_<material>
TAG = "setupscape"  # propriedade que marca os dados criados pelo kit
PAINT_MAIN = "paint_main"
MAX_GLB_KB = 150.0

PALETTE = {
    "body_light": "#f1f1f1",
    "body_dark": "#1e1f24",
    "neutral_gray": "#8a8d93",
    "wood": "#c9a47c",
    "screen_off": "#0b0c0f",
    "accent": "#3d5afe",
    "glass_tint": "#46546b",
    "wall": "#2b2d42",
    "floor": "#d6d1c7",
    "window_glass": "#d3e3ee",
    "leaf_green": "#4f9a66",
    "soil": "#3b2f29",
    "paper": "#ece7dc",
    "coral": "#e8735c",
    "screen_glow": "#b8c4ff",
    "led_warm": "#fff1d6",
}
GLASS_ALPHA = 0.3  # opacidade do vidro: o interior aparece escurecido pela cor glass_tint

# Materiais que acendem no site (STYLE_KIT, "Rodada 2: materiais emissivos"): nome exato ->
# (cor base, cor de emissão). O site acha cada um pelo nome e controla a intensidade.
EMISSIVE_PREFIX = "emissive_"
EMISSIVE = {
    "emissive_screen": ("screen_off", "screen_glow"),
    "emissive_rgb": ("screen_off", "accent"),
    "emissive_led": ("screen_off", "led_warm"),
    "emissive_strip": ("screen_off", "led_warm"),  # lente da fita de LED (rodada 3b)
    "emissive_bar": ("screen_off", "led_warm"),  # face de luz da barra do monitor (rodada 3b)
    "emissive_hex": ("screen_off", "accent"),  # face da frente dos hexágonos do painel de LED (rodada 3b)
    # Brilho decorativo dos acessórios (rodada 3b): cúpula da lamp_small e olhos da figure. Base
    # clara (a cúpula parece vidro fosco) e cor do site; NÃO move luz nenhuma (sem NIGHT_GLOW).
    "emissive_accent": ("paper", "coral"),
}
EMISSION_STRENGTH = 1.0  # nunca acima de 1: o exportador gravaria KHR_materials_emissive_strength

# GPUs (gpu_2fan.py, gpu_3fan.py) e o gabinete que as recebe (pc_case_mid.py): passo de um
# slot PCIe e a maior espessura aceita, em slots. O gabinete deixa espaço para a mais grossa.
GPU_SLOT_PITCH = 0.02032
GPU_MAX_SLOTS = 3.5

# Direção (no Blender) do centro do modelo até a câmera da prévia: 3/4 frente-direita, de cima.
PREVIEW_VIEW = (0.9, -1.5, 0.85)
# Direção (no Blender) de onde vem o sol da prévia: frente-esquerda, de cima.
PREVIEW_SUN_FROM = (-0.55, -0.8, 1.3)
# Luz da prévia: (energia do sol, cor do sol, cor do céu, força do céu). A noite é baixa e
# azulada, para as partes emissive_* aparecerem com o bloom do compositor.
PREVIEW_DAY = (2.2, "#ffffff", "#d9dade", 0.55)
PREVIEW_NIGHT = (0.25, "#8b9fe0", "#1c2238", 0.35)
# Bloom da prévia noturna (nó Glare): limiar, força e tamanho.
NIGHT_BLOOM = (0.35, 0.9, 0.7)
# Prévia noturna: luz pontual sem sombra perto das faces de cada emissive_*, na cor da
# emissão (como as luzes de brilho do site): potência em W e alcance em metros. A luz sai
# do centro das faces até GLOW_OFFSET pela normal média delas (uma tela plana a afasta
# inteira; uma lâmpada redonda a deixa no meio), para não queimar um ponto na superfície.
NIGHT_GLOW = {
    "emissive_screen": (4.0, 1.5),
    "emissive_rgb": (1.5, 0.8),
    "emissive_led": (6.0, 1.0),
    "emissive_strip": (6.0, 1.0),
    "emissive_bar": (6.0, 1.2),
    "emissive_hex": (4.0, 1.0),
}
GLOW_OFFSET = 0.12

CATEGORIES = (
    "desk",
    "room",
    "pc_case",
    "monitor",
    "keyboard",
    "mouse",
    "chair",
    "gpu",
    "headset",
    "lamp",
    "plant",
    "poster",
    "deskmat",
    "monitor_arm",
    "led_strip",
    "monitor_light_bar",
    "wall_shelf",
    "hex_panel",
    "clock",  # acessórios da rodada 3b (accessories.py); lamp_small e as plantas usam lamp e plant
    "speaker",
    "mic_arm",
    "webcam",
    "headset_stand",
    "gamepad",
    "figure",
    "rug",  # quarto vestido e apoio de pulso da rodada 3b (room_decor.py), uma por tipo
    "stool",
    "slat_panel",
    "dreamcatcher",
    "star_projector",
    "wrist_rest",
    "motherboard",  # peças internas do PC (tarefa 012): montadas como instaladas no gabinete
    "cpu_cooler",
    "radiator",
    "ram",
    "psu",
    "case_fan",
    "cable",
    "gpu_riser",
)

# Orçamento de triângulos do STYLE_KIT. publish() recusa categoria sem limite aqui.
TRIANGLE_BUDGET = {
    "keyboard": 2000,  # todos os formatos
    "mouse": 1500,
    "headset": 1500,
    "lamp": 1500,
    "monitor": 2500,
    "gpu": 2500,
    "pc_case": 4000,
    "chair": 4000,
    "desk": 3000,
    "room": 3000,
    "plant": 1500,
    "poster": 500,
    "deskmat": 300,
    "monitor_arm": 1500,  # braço simples (rodada 3b); o duplo tem limite próprio
    "led_strip": 300,  # fita de LED (rodada 3b)
    "monitor_light_bar": 500,  # barra de luz do monitor (rodada 3b)
    "wall_shelf": 800,  # prateleira flutuante (rodada 3b)
    "hex_panel": 600,  # painel hexagonal de LED (rodada 3b)
    "clock": 1200,  # acessórios (rodada 3b, accessories.py)
    "speaker": 1200,  # cada caixa; o site põe um par espelhado
    "mic_arm": 1800,
    "webcam": 600,
    "headset_stand": 700,
    "gamepad": 1500,
    "figure": 1200,
    "rug": 400,  # quarto vestido (rodada 3b, room_decor.py)
    "stool": 900,
    "slat_panel": 600,
    "dreamcatcher": 800,
    "star_projector": 600,
    "wrist_rest": 300,  # apoio de pulso (T90)
    # Peças internas (tarefa 012, STYLE_KIT "Interior do PC"): só aparecem com a câmera de dentro.
    "motherboard": 3000,
    "cpu_cooler": 2500,
    "radiator": 3000,  # com as ventoinhas
    "ram": 400,  # cada pente (até 4)
    "psu": 1200,
    "case_fan": 800,  # cada ventoinha (até ~8 num gabinete)
    "cable": 1500,
    "gpu_riser": 800,
}
# Modelos com limite próprio, diferente do da categoria (STYLE_KIT). O de um modelo-base vale
# também para as variantes dele; uma variante com limite próprio aqui usa o dela.
MODEL_BUDGET = {
    "desk_120_drawers": 4500,
    "desk_l": 4500,
    "chair_ergonomic": 5500,
    "case_panoramic": 4500,  # variantes de pc_case_mid (STYLE_KIT, "Rodada 3c: gabinetes por tipo")
    "case_full": 5000,
    "monitor_arm_double": 2500,  # variante de monitor_arm.py (STYLE_KIT, "Rodada 3b: braço de monitor")
    "lamp_small": 1000,  # acessórios de accessories.py (STYLE_KIT, "Rodada 3b: acessórios")
    "plant_hanging": 2000,
    "plant_shelf": 1200,
    "cooler_tower_dual": 3500,  # variantes das peças internas (STYLE_KIT, "Interior do PC")
    "cooler_low": 1500,
    "aio_pump": 1500,
    "aio_rad_120": 1500,
    "aio_rad_240": 2200,
    "cable_pcie": 1200,
    "cable_pcie_angled": 1200,
    "cable_pcie_vertical": 1200,
}

# Ids planejados no STYLE_KIT ("Contrato com o site" e "Rodada 2: modelos novos"): cada um
# é o modelo-base de um script.
PLANNED_IDS = (
    "desk_120",
    "desk_120_drawers",
    "desk_140",
    "desk_160",
    "desk_160_drawers",
    "desk_l",
    "room_basic",
    "pc_case_mid",
    "monitor_27_flat",
    "keyboard_full",
    "keyboard_60",
    "keyboard_65",
    "keyboard_75",
    "keyboard_tkl",
    "mouse_basic",
    "chair_gaming",
    "chair_ergonomic",
    "gpu_2fan",
    "gpu_3fan",
    "headset_basic",
    "lamp_desk",
    "plant_small",
    "poster_frame",
    "deskmat",
    "monitor_arm_single",  # modelo-base de monitor_arm.py (rodada 3b)
    "led_strip",  # modelos-base de light_fixtures.py (rodada 3b), um por --kind
    "monitor_light_bar",
    "wall_shelf",  # modelos-base de wall_decor.py (rodada 3b), um por --kind
    "hex_panel",
    "clock_retro",  # modelos-base de accessories.py (rodada 3b), um por --kind
    "lamp_small",
    "speaker",
    "mic_arm",
    "webcam",
    "headset_stand",
    "gamepad",
    "figure",
    "plant_hanging",
    "plant_shelf",
    "rug_fluffy",  # modelos-base de room_decor.py (rodada 3b), um por --kind
    "stool",
    "slat_panel",
    "dreamcatcher",
    "star_projector",
    "wrist_rest",
    "mb_atx",  # modelos-base das peças internas (tarefa 012), um por script
    "cooler_tower",
    "aio_rad_240",
    "ram_stick",
    "gpu_riser",
    "psu_atx",
    "fan_120",
    "cable_24pin",
)

SNAKE_CASE = re.compile(r"^[a-z0-9]+(_[a-z0-9]+)*$")

# Cantos de perfil (lathe) que viram mais que isto ficam vivos; os outros, suaves.
SHARP_TURN = 40.0

# Direções locais (drop=, side=, facing= do MeshBuilder), em coordenadas do Blender.
FACE_DIRECTIONS = {
    "+x": Vector((1, 0, 0)),
    "-x": Vector((-1, 0, 0)),
    "+y": Vector((0, 1, 0)),
    "-y": Vector((0, -1, 0)),
    "+z": Vector((0, 0, 1)),
    "-z": Vector((0, 0, -1)),
}

# Giro que leva o eixo Z local de cylinder ao eixo pedido.
AXIS_ROTATION = {
    "x": Matrix.Rotation(math.radians(90), 4, "Y"),
    "y": Matrix.Rotation(math.radians(90), 4, "X"),
    "z": Matrix.Identity(4),
}


# ---------------------------------------------------------------------------
# Argumentos, coordenadas e cores
# ---------------------------------------------------------------------------


def script_args(argv: Sequence[str] | None = None) -> list[str]:
    """Argumentos depois de "--" (blender --background --python x.py -- --width 1.4)."""
    argv = list(sys.argv if argv is None else argv)
    return argv[argv.index("--") + 1 :] if "--" in argv else []


class HelpShown(Exception):
    """O usuário pediu --help; a ajuda já foi impressa e nada deve ser gerado."""


class ArgumentParser(argparse.ArgumentParser):
    """ArgumentParser que nunca chama sys.exit, para não derrubar o Blender aberto.

    --help imprime a ajuda e levanta HelpShown; argumento inválido levanta ValueError.
    """

    def exit(self, status: int = 0, message: str | None = None) -> None:  # type: ignore[override]
        if status == 0:
            raise HelpShown()
        raise ValueError((message or "").strip() or f"{self.prog}: saída com código {status}")

    def error(self, message: str) -> None:  # type: ignore[override]
        raise ValueError(f"{self.prog}: {message}")


def finite_positive(**measures: float) -> None:
    """Recusa medidas NaN, infinitas, zero ou negativas."""
    for name, value in measures.items():
        if not math.isfinite(value) or value <= 0.0:
            raise ValueError(f"{name} precisa ser um número finito maior que zero, recebi {value!r}")


def site_to_blender(position: Sequence[float]) -> Vector:
    x, y, z = position
    return Vector((x, -z, y))


def _srgb_to_linear(channel: float) -> float:
    if channel <= 0.04045:
        return channel / 12.92
    return ((channel + 0.055) / 1.055) ** 2.4


def color(value: str) -> tuple[float, float, float, float]:
    """Nome da paleta ou hex sRGB (#rrggbb) -> RGBA linear para o Blender."""
    hex_value = PALETTE.get(value, value).lstrip("#")
    if not re.fullmatch(r"[0-9a-fA-F]{6}", hex_value):
        raise ValueError(f"cor inválida: {value!r}")
    r, g, b = (int(hex_value[i : i + 2], 16) / 255.0 for i in (0, 2, 4))
    return (_srgb_to_linear(r), _srgb_to_linear(g), _srgb_to_linear(b), 1.0)


def color_arg(value: str) -> str:
    """type= de argparse para cores: devolve o texto se color() o aceita."""
    try:
        color(value)
    except ValueError as error:
        raise argparse.ArgumentTypeError(str(error)) from None
    return value


def require_snake_case(name: str) -> str:
    if not SNAKE_CASE.match(name):
        raise ValueError(f"nome fora de snake_case: {name!r}")
    return name


def require_category(category: str) -> int:
    """Confere a categoria e devolve o orçamento de triângulos dela."""
    if category not in CATEGORIES:
        raise ValueError(f"categoria desconhecida: {category!r}")
    budget = TRIANGLE_BUDGET.get(category)
    if budget is None:
        raise ValueError(f"categoria {category!r} sem orçamento de triângulos definido")
    return budget


def require_scale_axes(scale_axes: Sequence[str]) -> None:
    if any(axis not in ("x", "y", "z") for axis in scale_axes):
        raise ValueError(f"scale_axes inválido: {scale_axes!r}")


# ---------------------------------------------------------------------------
# Cena de trabalho
# ---------------------------------------------------------------------------


def _tag(datablock: bpy.types.ID) -> bpy.types.ID:
    datablock[TAG] = True
    return datablock


def _kit_datablock(collection: bpy.types.bpy_prop_collection, name: str, kind: str) -> bpy.types.ID:
    """Dado do kit com esse nome: o existente (se o kit o criou) ou um novo, marcado com TAG.

    Um homônimo que não é do kit nunca é tocado: para com erro, porque um dado novo
    ganharia o sufixo .001 e o nome que o kit (ou o site) procura não bateria mais.
    """
    datablock = collection.get(name)
    if datablock is not None and not datablock.get(TAG):
        raise RuntimeError(f"já existe {kind} {name!r} que o kit não criou; renomeie antes")
    if datablock is None:
        datablock = collection.new(name)
        if datablock.name != name:
            raise RuntimeError(f"o Blender renomeou {kind} {name!r} para {datablock.name!r}")
    return _tag(datablock)


def _purge_tagged() -> None:
    """Remove só os dados criados pelo kit que ficaram sem uso."""
    for collection in (
        bpy.data.meshes,
        bpy.data.cameras,
        bpy.data.lights,
        bpy.data.materials,
    ):
        for datablock in list(collection):
            if datablock.get(TAG) and datablock.users == 0:
                collection.remove(datablock)


def clear_scene(scene: bpy.types.Scene) -> None:
    """Esvazia a cena de trabalho sem tocar em objetos que vivem em outras cenas."""
    for obj in list(scene.collection.objects):
        if all(user == scene for user in obj.users_scene):
            bpy.data.objects.remove(obj, do_unlink=True)
        else:
            scene.collection.objects.unlink(obj)
    _purge_tagged()


def build_scene(name: str = BUILD_SCENE) -> bpy.types.Scene:
    """Cria (ou reaproveita, se o kit a criou) a cena de trabalho, torna-a ativa e a limpa."""
    scene = _kit_datablock(bpy.data.scenes, name, "cena")
    window = bpy.context.window
    if window is None and bpy.context.window_manager is not None:
        windows = list(bpy.context.window_manager.windows)
        window = windows[0] if windows else None
    if window is not None and window.scene != scene:
        window.scene = scene
    clear_scene(scene)
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    return scene


def new_object(name: str, data: bpy.types.ID | None, scene: bpy.types.Scene) -> bpy.types.Object:
    """Cria um objeto com o nome exato pedido (falha se o nome já estiver em uso)."""
    if bpy.data.objects.get(name) is not None:
        raise RuntimeError(f"já existe um objeto chamado {name!r} fora da cena de trabalho")
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    _tag(obj)
    if obj.name != name:
        raise RuntimeError(f"o Blender renomeou {name!r} para {obj.name!r}")
    return obj


# ---------------------------------------------------------------------------
# Materiais
# ---------------------------------------------------------------------------


def material(name: str, color_value: str, roughness: float = 0.75, metallic: float = 0.0) -> bpy.types.Material:
    """Principled BSDF simples e opaco, reaproveitado pelo nome e sempre reconfigurado.

    Só reaproveita material criado pelo kit (marcado com TAG). Se o arquivo tiver um
    material de mesmo nome que não é do kit, ele não é tocado e o modelo para com erro
    (um material novo ganharia o sufixo .001 e quebraria o nome que o site procura).
    """
    require_snake_case(name)
    if not 0.6 <= roughness <= 0.9:
        raise ValueError(f"{name}: rugosidade {roughness} fora de 0,6 a 0,9")
    if not 0.0 <= metallic <= 0.2:
        raise ValueError(f"{name}: metal {metallic} fora de 0 a 0,2")
    mat = _kit_datablock(bpy.data.materials, name, "material")
    if mat.node_tree is None:
        mat.use_nodes = True  # Blender 4.x; no 5.x a árvore já vem criada
    tree = mat.node_tree
    bsdf = next((n for n in tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf is None:
        bsdf = tree.nodes.new("ShaderNodeBsdfPrincipled")
        output = next((n for n in tree.nodes if n.type == "OUTPUT_MATERIAL"), None)
        if output is None:
            output = tree.nodes.new("ShaderNodeOutputMaterial")
        tree.links.new(bsdf.outputs[0], output.inputs[0])
    rgba = color(color_value)
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Alpha"].default_value = 1.0  # opaco (o glTF sai com alphaMode OPAQUE)
    bsdf.inputs["Emission Strength"].default_value = 0.0  # só emissive() acende
    mat.diffuse_color = rgba
    mat.roughness = roughness
    mat.metallic = metallic
    mat.use_backface_culling = True
    mat.surface_render_method = "DITHERED"
    return mat


def paint_main(color_value: str = "body_light", roughness: float = 0.6, metallic: float = 0.1) -> bpy.types.Material:
    """Material do corpo principal, que o site recolore."""
    return material(PAINT_MAIN, color_value, roughness, metallic)


def glass(name: str, color_value: str = "glass_tint", alpha: float = GLASS_ALPHA) -> bpy.types.Material:
    """Vidro translúcido simples: Principled com alfa constante, sem textura.

    O exportador glTF grava alfa constante menor que 1 como alphaMode BLEND (o three.js
    liga transparent e desliga depthWrite). Face única, como os outros materiais: o
    lado de dentro do vidro não é desenhado. Na prévia (EEVEE), modo BLENDED com
    sombra transparente, para o interior não ficar preto atrás do vidro.
    """
    if not 0.05 <= alpha <= 0.95:
        raise ValueError(f"{name}: alfa {alpha} fora de 0,05 a 0,95")
    mat = material(name, color_value, roughness=0.6, metallic=0.0)
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Alpha"].default_value = alpha
    mat.diffuse_color = (*mat.diffuse_color[:3], alpha)
    mat.surface_render_method = "BLENDED"
    mat.use_transparent_shadow = True
    return mat


def emissive(name: str) -> bpy.types.Material:
    """Material que acende no site: um dos nomes de EMISSIVE (emissive_screen, emissive_rgb, ...).

    Principled BSDF opaco com a cor base escura do contrato e Emission Color na cor
    padrão dele, com Emission Strength 1 (o exportador grava o emissiveFactor). O nome
    é exato e fixo: o kit reaproveita o material que ele mesmo criou com esse nome (o
    mesmo nas duas GPUs e no gabinete) e para com erro se o nome for de outro dado, para
    o GLB nunca sair com sufixo .001. Use só nas partes que acendem, nunca no corpo.
    """
    if name not in EMISSIVE:
        raise ValueError(f"material emissivo desconhecido: {name!r} (use {', '.join(EMISSIVE)})")
    base, glow = EMISSIVE[name]
    mat = material(name, base, roughness=0.6, metallic=0.0)
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Emission Color"].default_value = color(glow)
    bsdf.inputs["Emission Strength"].default_value = EMISSION_STRENGTH
    return mat


# ---------------------------------------------------------------------------
# Geometria
# ---------------------------------------------------------------------------


def sphere_profile(radius: float, steps: int = 5) -> list[tuple[float, float]]:
    """Perfil (r, z) de uma esfera centrada em z = 0 para lathe, de baixo para cima pelo
    lado de fora (normais para fora). Ex.: lâmpada da luminária, cápsula do microfone."""
    return [(radius * math.sin(math.pi * k / steps), -radius * math.cos(math.pi * k / steps)) for k in range(steps + 1)]


def _sharp_corners(points: list[Vector], closed: bool) -> list[int]:
    """Índices dos cantos vivos do perfil (virada maior que SHARP_TURN graus)."""
    count = len(points)

    def turn(k: int) -> float:
        before = points[k] - points[k - 1]
        after = points[(k + 1) % count] - points[k]
        if before.length < 1e-12 or after.length < 1e-12:
            return 0.0
        return math.degrees(before.angle(after))

    return [k for k in (range(count) if closed else range(1, count - 1)) if turn(k) > SHARP_TURN]


def _smooth_runs(points: list[Vector], closed: bool) -> list[list[Vector]]:
    """Corta o perfil nos cantos vivos (virada maior que SHARP_TURN graus) e devolve os
    trechos suaves. Perfil fechado sem canto vivo é cortado no primeiro ponto (fica uma
    emenda ali)."""
    count = len(points)
    corners = _sharp_corners(points, closed)
    if closed:
        start = corners[0] if corners else 0
        points = points[start:] + points[:start] + [points[start]]
        cuts = sorted({0, *((k - start) % count for k in corners)}) + [count]
    else:
        cuts = [0, *corners, count - 1]
    return [points[a : b + 1] for a, b in itertools.pairwise(cuts)]


class MeshBuilder:
    """Junta primitivas simples numa malha só, com um índice de material por peça.

    Coordenadas em metros, no sistema do Blender (Z para cima, frente para -Y).
    """

    def __init__(self) -> None:
        self.bm = bmesh.new()
        self.materials: list[bpy.types.Material] = []

    def _slot(self, mat: bpy.types.Material | None) -> int:
        if mat is None:
            return 0
        if mat not in self.materials:
            self.materials.append(mat)
        return self.materials.index(mat)

    def _merge(self, part: bmesh.types.BMesh, mats: Sequence[bpy.types.Material | None]) -> None:
        """Copia a peça para a malha. O material_index de cada face da peça indexa mats."""
        indices = [self._slot(mat) for mat in mats]
        part.verts.index_update()
        verts = [self.bm.verts.new(v.co) for v in part.verts]
        for face in part.faces:
            new_face = self.bm.faces.new([verts[v.index] for v in face.verts])
            new_face.material_index = indices[face.material_index]
            new_face.smooth = face.smooth
        part.free()

    def box(
        self,
        size: Sequence[float],
        center: Sequence[float],
        mat: bpy.types.Material | None = None,
        bevel: float = 0.0,
        bevel_edges: str = "all",
        drop: Iterable[str] = (),
        side_mats: dict[str, bpy.types.Material] | None = None,
    ) -> None:
        """Caixa com chanfro leve opcional.

        bevel_edges: "all" ou "vertical" (só arestas paralelas a Z).
        drop: faces escondidas a remover, por direção ("+z", "-x", ...).
        side_mats: material próprio das faces viradas para cada direção (o resto usa mat),
        por exemplo a face de dentro de uma parede de gabinete no material do interior.
        """
        sx, sy, sz = size
        part = bmesh.new()
        matrix = Matrix.Translation(Vector(center)) @ Matrix.Diagonal((sx, sy, sz, 1.0))
        bmesh.ops.create_cube(part, size=1.0, matrix=matrix)
        if bevel > 0.0:
            edges = list(part.edges)
            if bevel_edges == "vertical":
                edges = [e for e in edges if abs((e.verts[1].co - e.verts[0].co).normalized().z) > 0.999]
            elif bevel_edges != "all":
                raise ValueError(f"bevel_edges inválido: {bevel_edges!r}")
            bmesh.ops.bevel(
                part,
                geom=edges,
                offset=bevel,
                segments=1,
                profile=0.5,
                affect="EDGES",
                clamp_overlap=True,
            )
        part.normal_update()
        directions = [FACE_DIRECTIONS[d] for d in drop]
        if directions:
            doomed = [f for f in part.faces if any(f.normal.dot(d) > 0.999 for d in directions)]
            bmesh.ops.delete(part, geom=doomed, context="FACES")
        for face in part.faces:
            face.smooth = False
        mats = [mat]
        for direction, side_mat in (side_mats or {}).items():
            mats.append(side_mat)
            for face in part.faces:
                if face.normal.dot(FACE_DIRECTIONS[direction]) > 0.999:
                    face.material_index = len(mats) - 1
        self._merge(part, mats)

    def cylinder(
        self,
        radius: float,
        depth: float,
        center: Sequence[float],
        mat: bpy.types.Material | None = None,
        segments: int = 12,
        axis: str = "z",
        drop: Iterable[str] = (),
    ) -> None:
        """Cilindro de poucos lados ao longo de axis: laterais suaves, tampas planas.

        drop: tampas escondidas a remover, por direção ("+z", "-x", ...), como em box.
        """
        rotation = AXIS_ROTATION[axis]
        part = bmesh.new()
        bmesh.ops.create_cone(
            part,
            cap_ends=True,
            cap_tris=False,
            segments=segments,
            radius1=radius,
            radius2=radius,
            depth=depth,
            matrix=Matrix.Translation(Vector(center)) @ rotation,
        )
        part.normal_update()
        axis_vector = (rotation @ Vector((0, 0, 1, 0))).to_3d()
        for face in part.faces:
            face.smooth = abs(face.normal.dot(axis_vector)) < 0.5
        directions = [FACE_DIRECTIONS[d] for d in drop]
        if directions:
            doomed = [f for f in part.faces if any(f.normal.dot(d) > 0.999 for d in directions)]
            bmesh.ops.delete(part, geom=doomed, context="FACES")
        self._merge(part, [mat])

    def prism(
        self,
        profile: Sequence[Sequence[float]],
        depth: float,
        center: Sequence[float],
        mat: bpy.types.Material | None = None,
        axis: str = "y",
        bevel: float = 0.0,
        drop: Iterable[str] = (),
    ) -> None:
        """Polígono 2D (convexo ou não, sem cruzamentos) extrudado ao longo de axis.

        profile: pontos (u, v) em ordem ao redor do contorno. Para axis "y" são (x, z),
        para "x" são (y, z) e para "z" são (x, y). A extrusão vai de -depth/2 a +depth/2
        em torno de center. As normais saem sempre para fora.
        drop: faces escondidas a remover, por direção ("+z", "-x", ...), como em box (ex.: a
        tampa de uma pá encostada na parede).
        """
        if len(profile) < 3:
            raise ValueError("prism precisa de pelo menos 3 pontos")
        if axis not in ("x", "y", "z"):
            raise ValueError(f"eixo inválido: {axis!r}")

        def point(u: float, v: float, w: float) -> Vector:
            if axis == "x":
                return Vector((w, u, v))
            if axis == "y":
                return Vector((u, w, v))
            return Vector((u, v, w))

        part = bmesh.new()
        near = [part.verts.new(point(u, v, -depth / 2.0)) for u, v in profile]
        far = [part.verts.new(point(u, v, depth / 2.0)) for u, v in profile]
        part.faces.new(near)
        part.faces.new(list(reversed(far)))
        count = len(profile)
        for i in range(count):
            j = (i + 1) % count
            part.faces.new((near[i], near[j], far[j], far[i]))
        bmesh.ops.recalc_face_normals(part, faces=list(part.faces))
        bmesh.ops.translate(part, vec=Vector(center), verts=list(part.verts))
        if bevel > 0.0:
            bmesh.ops.bevel(
                part,
                geom=list(part.edges),
                offset=bevel,
                segments=1,
                profile=0.5,
                affect="EDGES",
                clamp_overlap=True,
            )
        part.normal_update()
        for face in part.faces:
            face.smooth = False
        directions = [FACE_DIRECTIONS[d] for d in drop]
        if directions:
            doomed = [f for f in part.faces if any(f.normal.dot(d) > 0.999 for d in directions)]
            bmesh.ops.delete(part, geom=doomed, context="FACES")
        self._merge(part, [mat])

    def open_box(
        self,
        size: Sequence[float],
        center: Sequence[float],
        mat: bpy.types.Material | None,
        inner_mat: bpy.types.Material | None,
        side: str,
        rim: float,
        wall: float,
        bevel: float = 0.0,
    ) -> None:
        """Caixa oca com a face `side` aberta numa moldura de largura rim.

        A cavidade entra pela abertura até ficar a `wall` da face oposta. As paredes da
        cavidade, viradas para dentro, usam inner_mat; o resto (com a moldura) usa mat.
        bevel chanfra as arestas de fora, como em box; rim conta da aresta da caixa e
        precisa ser maior que bevel. Ex.: gabinete com a lateral -X aberta para o vidro.
        """
        direction = FACE_DIRECTIONS[side]
        axis = next(i for i in range(3) if abs(direction[i]) > 0.5)
        if not 0.0 <= bevel < rim:
            raise ValueError(f"open_box: rim {rim} precisa ser maior que o chanfro {bevel}")
        if not 0.0 < wall < size[axis]:
            raise ValueError(f"open_box: wall {wall} fora de 0 a {size[axis]}")
        sx, sy, sz = size
        part = bmesh.new()
        matrix = Matrix.Translation(Vector(center)) @ Matrix.Diagonal((sx, sy, sz, 1.0))
        bmesh.ops.create_cube(part, size=1.0, matrix=matrix)
        if bevel > 0.0:
            bmesh.ops.bevel(
                part,
                geom=list(part.edges),
                offset=bevel,
                segments=1,
                profile=0.5,
                affect="EDGES",
                clamp_overlap=True,
            )
        part.normal_update()
        opening = next(f for f in part.faces if f.normal.dot(direction) > 0.999)
        bmesh.ops.inset_region(part, faces=[opening], thickness=rim - bevel, depth=0.0, use_even_offset=True)
        extruded = bmesh.ops.extrude_face_region(part, geom=[opening])
        if opening.is_valid:
            bmesh.ops.delete(part, geom=[opening], context="FACES")
        moved = {g for g in extruded["geom"] if isinstance(g, bmesh.types.BMVert)}
        bmesh.ops.translate(part, vec=-direction * (size[axis] - wall), verts=list(moved))
        bmesh.ops.recalc_face_normals(part, faces=list(part.faces))
        for face in part.faces:
            face.smooth = False
            if any(v in moved for v in face.verts):  # fundo e paredes da cavidade
                face.material_index = 1
        # A extrusão devolve as faces novas em ordem que muda a cada execução; ordenar
        # deixa o GLB idêntico entre execuções (mesma geometria, mesma ordem).
        part.verts.index_update()
        for rank, face in enumerate(sorted(part.faces, key=lambda f: sorted(v.index for v in f.verts))):
            face.index = rank
        part.faces.sort(key=lambda f: f.index)
        self._merge(part, [mat, inner_mat])

    def ring(
        self,
        inner: float,
        outer: float,
        depth: float,
        center: Sequence[float],
        mat: bpy.types.Material | None = None,
        segments: int = 24,
        drop: Iterable[str] = (),
    ) -> None:
        """Anel (tubo curto em Z) de raios inner e outer: paredes suaves, pontas planas.

        drop: pontas escondidas a remover, "+z" ou "-z", como em box. Para outro eixo,
        use with builder.transformed(...).
        """
        if not 0.0 < inner < outer:
            raise ValueError(f"ring: raios inválidos {inner} e {outer}")
        part = bmesh.new()
        angles = [2.0 * math.pi * k / segments for k in range(segments)]
        loops = [
            [part.verts.new((radius * math.cos(a), radius * math.sin(a), z)) for a in angles]
            for radius in (outer, inner)
            for z in (-depth / 2.0, depth / 2.0)
        ]
        outer_low, outer_high, inner_low, inner_high = loops
        caps = []
        for k in range(segments):
            j = (k + 1) % segments
            part.faces.new((outer_low[k], outer_low[j], outer_high[j], outer_high[k])).smooth = True
            part.faces.new((inner_low[k], inner_high[k], inner_high[j], inner_low[j])).smooth = True
            caps.append(part.faces.new((outer_high[k], outer_high[j], inner_high[j], inner_high[k])))
            caps.append(part.faces.new((outer_low[k], inner_low[k], inner_low[j], outer_low[j])))
        bmesh.ops.recalc_face_normals(part, faces=list(part.faces))
        bmesh.ops.translate(part, vec=Vector(center), verts=list(part.verts))
        part.normal_update()
        for face in caps:
            face.smooth = False
        directions = [FACE_DIRECTIONS[d] for d in drop]
        if directions:
            doomed = [f for f in caps if any(f.normal.dot(d) > 0.999 for d in directions)]
            bmesh.ops.delete(part, geom=doomed, context="FACES")
        self._merge(part, [mat])

    def disc(
        self,
        radius: float,
        center: Sequence[float],
        mat: bpy.types.Material | None = None,
        segments: int = 24,
        facing: str = "+z",
    ) -> None:
        """Disco plano de um polígono só, visível do lado facing ("+z", "-x", ...)."""
        direction = FACE_DIRECTIONS[facing]
        part = bmesh.new()
        bmesh.ops.create_circle(part, cap_ends=True, cap_tris=False, segments=segments, radius=radius)
        turn = Vector((0.0, 0.0, 1.0)).rotation_difference(direction).to_matrix().to_4x4()
        bmesh.ops.transform(part, matrix=Matrix.Translation(Vector(center)) @ turn, verts=list(part.verts))
        part.normal_update()
        for face in part.faces:
            if face.normal.dot(direction) < 0.0:
                face.normal_flip()
            face.smooth = False
        self._merge(part, [mat])

    def polygon(
        self,
        points: Sequence[Sequence[float]],
        mat: bpy.types.Material | None = None,
        facing: str = "+z",
    ) -> None:
        """Face plana de um polígono só (convexo ou não, sem cruzamentos) pelos pontos 3D em
        ordem, visível do lado facing ("+z", "-y", ...): por exemplo o tampo plano de uma peça
        de contorno irregular (tapete), que fecha uma borda feita com grid."""
        if len(points) < 3:
            raise ValueError("polygon precisa de pelo menos 3 pontos")
        part = bmesh.new()
        face = part.faces.new([part.verts.new(Vector(p)) for p in points])
        face.normal_update()
        if face.normal.dot(FACE_DIRECTIONS[facing]) < 0.0:
            face.normal_flip()
        face.smooth = False
        self._merge(part, [mat])

    def grid(
        self,
        rows: Sequence[Sequence[Sequence[float]]],
        mat: bpy.types.Material | None = None,
        wrap_points: bool = False,
        smooth: bool = True,
    ) -> None:
        """Superfície de quads ligando fileiras de pontos (todas do mesmo tamanho).

        Quad entre os pontos j e j+1 das fileiras i e i+1. Normal: (ponto j -> j+1) x
        (fileira i -> i+1); inverta a ordem das fileiras para virá-la. wrap_points liga o
        último ponto de cada fileira ao primeiro. Fileira com todos os pontos iguais vira
        uma ponta (leque de triângulos). smooth=False deixa as faces planas (arestas
        vivas), para peças facetadas como os hexágonos do painel de LED.
        """
        count = len(rows[0]) if rows else 0
        if len(rows) < 2 or count < 2 or any(len(row) != count for row in rows):
            raise ValueError("grid precisa de 2 ou mais fileiras com o mesmo número (2 ou mais) de pontos")
        part = bmesh.new()
        grid_verts = []
        for row in rows:
            points = [Vector(p) for p in row]
            if all((p - points[0]).length < 1e-9 for p in points):
                grid_verts.append([part.verts.new(points[0])] * count)
            else:
                grid_verts.append([part.verts.new(p) for p in points])
        columns = count if wrap_points else count - 1
        for here, there in itertools.pairwise(grid_verts):
            for j in range(columns):
                k = (j + 1) % count
                corners = list(dict.fromkeys((here[j], here[k], there[k], there[j])))
                if len(corners) >= 3:
                    part.faces.new(corners).smooth = smooth
        self._merge(part, [mat])

    def lathe(
        self,
        profile: Sequence[Sequence[float]],
        center: Sequence[float],
        mat: bpy.types.Material | None = None,
        segments: int = 24,
        angle: float = 360.0,
        closed: bool = False,
    ) -> None:
        """Gira o perfil (pontos (r, z) em ordem, r >= 0) em torno do eixo Z que passa por center.

        Normais à direita de quem percorre o perfil no plano (r para a direita, z para
        cima): perfil subindo pelo lado de fora tem normais para fora. Ponto com r = 0
        fecha a superfície no eixo. Cantos que viram mais que SHARP_TURN graus ficam
        vivos; o resto é suave. angle < 360 gira só de +X até angle graus (anti-horário
        visto de cima). closed (só com angle < 360) liga o último ponto do perfil ao
        primeiro e põe tampa plana nas duas pontas: seção fechada varrida num arco, como
        o arco do headset. Para outro eixo, use with builder.transformed(...).
        """
        if len(profile) < 2 or any(r < 0.0 for r, _z in profile):
            raise ValueError("lathe precisa de 2 ou mais pontos (r, z) com r >= 0")
        if not 0.0 < angle <= 360.0:
            raise ValueError(f"lathe: ângulo {angle} fora de 0 a 360")
        full = angle == 360.0
        if closed and full:
            raise ValueError("lathe: perfil fechado só com angle < 360 (as pontas levam tampa)")
        steps = segments if full else segments + 1
        turns = [math.radians(angle) * k / segments for k in range(steps)]
        origin = Vector(center)

        def ring_at(r: float, z: float) -> list[Vector]:
            return [origin + Vector((r * math.cos(a), r * math.sin(a), z)) for a in turns]

        for run in _smooth_runs([Vector((r, z)) for r, z in profile], closed):
            self.grid([ring_at(p.x, p.y) for p in run], mat, wrap_points=full)
        if closed:
            for a, outward in ((turns[0], -1.0), (turns[-1], 1.0)):
                tangent = Vector((-math.sin(a), math.cos(a), 0.0)) * outward
                points = [origin + Vector((r * math.cos(a), r * math.sin(a), z)) for r, z in profile]
                cap = bmesh.new()
                face = cap.faces.new([cap.verts.new(p) for p in points])
                face.normal_update()
                if face.normal.dot(tangent) < 0.0:
                    face.normal_flip()
                face.smooth = False
                self._merge(cap, [mat])

    def sweep(
        self,
        profile: Sequence[Sequence[float]],
        path: Sequence[Sequence[float]],
        mat: bpy.types.Material | None = None,
        up: Sequence[float] = (0.0, 0.0, 1.0),
        caps: tuple[bool, bool] = (True, True),
        smooth: bool = True,
    ) -> None:
        """Seção fechada varrida ao longo de um caminho: cabos, tubos e mangueiras.

        profile: pontos (u, v) da seção em volta do eixo, em sentido anti-horário (u para a
        direita, v para cima), sem repetir o primeiro. path: pontos 3D do caminho (2 ou mais,
        sem repetidos seguidos). O quadro segue o caminho por transporte paralelo: no
        primeiro ponto, v aponta para up (projetado no plano da seção) e u = v x tangente.
        As normais saem para fora. caps: tampa plana no começo e no fim. smooth: laterais
        suaves (cabo redondo), com aresta viva onde a seção vira mais que SHARP_TURN graus
        (como em lathe: o vão entre dois fios de uma fita), ou todas facetadas (False).
        """
        points = [Vector(p) for p in path]
        if len(points) < 2 or len(profile) < 3:
            raise ValueError("sweep precisa de 2 ou mais pontos no caminho e 3 ou mais na seção")
        tangents = []
        for index in range(len(points)):
            before = points[max(index - 1, 0)]
            after = points[min(index + 1, len(points) - 1)]
            tangent = after - before
            if tangent.length < 1e-12:
                raise ValueError("sweep: pontos repetidos no caminho")
            tangents.append(tangent.normalized())
        normal = Vector(up) - tangents[0] * Vector(up).dot(tangents[0])
        if normal.length < 1e-9:
            raise ValueError("sweep: up paralelo ao começo do caminho")
        normal.normalize()
        frames = []
        for index, (point, tangent) in enumerate(zip(points, tangents, strict=True)):
            if index:
                normal = tangents[index - 1].rotation_difference(tangent) @ normal
                normal = (normal - tangent * normal.dot(tangent)).normalized()
            frames.append((point, normal.cross(tangent), normal))
        rows = [[point + side * u + normal * v for u, v in profile] for point, side, normal in frames]
        section = [Vector((u, v)) for u, v in profile]
        if smooth and _sharp_corners(section, closed=True):
            for run in _smooth_runs(section, closed=True):
                self.grid([[point + side * p.x + normal * p.y for p in run] for point, side, normal in frames], mat)
        else:
            self.grid(rows, mat, wrap_points=True, smooth=smooth)
        for keep, row, outward in ((caps[0], rows[0], -tangents[0]), (caps[1], rows[-1], tangents[-1])):
            if not keep:
                continue
            cap = bmesh.new()
            face = cap.faces.new([cap.verts.new(p) for p in row])
            face.normal_update()
            if face.normal.dot(outward) < 0.0:
                face.normal_flip()
            face.smooth = False
            self._merge(cap, [mat])

    @contextmanager
    def transformed(self, matrix: Matrix) -> Iterator["MeshBuilder"]:
        """Aplica matrix (4x4, coordenadas do Blender) às peças criadas dentro do bloco.

            with builder.transformed(Matrix.Rotation(math.radians(72), 4, "Z")):
                builder.box(...)

        Faces removidas com drop= saem antes da transformação, na direção local da peça.
        Matriz espelhada (determinante negativo) inverte as faces para manter as normais.
        """
        first_vert = len(self.bm.verts)
        first_face = len(self.bm.faces)
        yield self
        self.bm.verts.ensure_lookup_table()
        self.bm.faces.ensure_lookup_table()
        verts = [self.bm.verts[i] for i in range(first_vert, len(self.bm.verts))]
        if verts:
            bmesh.ops.transform(self.bm, matrix=matrix, verts=verts)
        if matrix.to_3x3().determinant() < 0.0:
            faces = [self.bm.faces[i] for i in range(first_face, len(self.bm.faces))]
            bmesh.ops.reverse_faces(self.bm, faces=faces)

    def to_object(self, name: str, scene: bpy.types.Scene) -> bpy.types.Object:
        require_snake_case(name)
        mesh = _tag(bpy.data.meshes.new(name))
        self.bm.to_mesh(mesh)
        self.bm.free()
        for mat in self.materials:
            mesh.materials.append(mat)
        mesh.validate()
        mesh.update()
        return new_object(name, mesh, scene)


def socket(name: str, site_position: Sequence[float], scene: bpy.types.Scene, size: float = 0.05) -> bpy.types.Object:
    """Empty de encaixe na posição dada no sistema do site (Y para cima, frente +Z)."""
    if not name.startswith("socket_"):
        raise ValueError(f"socket precisa começar com 'socket_': {name!r}")
    require_snake_case(name)
    empty = new_object(name, None, scene)
    empty.empty_display_type = "PLAIN_AXES"
    empty.empty_display_size = size
    empty.location = site_to_blender(site_position)
    return empty


# ---------------------------------------------------------------------------
# Exportação e conferência
# ---------------------------------------------------------------------------


def _is_identity(matrix: Matrix) -> bool:
    return all(abs(matrix[i][j] - (1.0 if i == j else 0.0)) < 1e-9 for i in range(4) for j in range(4))


def _is_translation(matrix: Matrix) -> bool:
    return _is_identity(matrix.to_3x3().to_4x4())


def apply_transforms(objects: Iterable[bpy.types.Object]) -> None:
    """Grava posição, rotação e escala na malha (empties guardam só a posição).

    Hierarquia (só em modelos com juntas que o site posa, como o braço de monitor): o
    filho guarda a posição relativa ao pai, que é o pivô da junta e vira a translação do
    nó no glTF, sem rotação nem escala. O pai precisa estar no modelo, e a raiz de uma
    hierarquia fica na origem, sem rotação nem escala. Objeto sem pai nem filhos: como antes.
    """
    objects = list(objects)
    exported = set(objects)
    for obj in objects:
        if obj.parent is not None:
            if obj.parent not in exported:
                raise RuntimeError(f"{obj.name}: o pai {obj.parent.name!r} não faz parte do modelo")
            if not (_is_identity(obj.matrix_parent_inverse) and _is_translation(obj.matrix_basis)):
                raise RuntimeError(f"{obj.name}: filho de hierarquia só com posição (pivô), sem rotação nem escala")
            continue
        if obj.children and not _is_identity(obj.matrix_basis):
            raise RuntimeError(f"{obj.name}: raiz de hierarquia precisa ficar na origem, sem rotação nem escala")
        if obj.type == "MESH":
            obj.data.transform(obj.matrix_basis)
            obj.matrix_basis = Matrix.Identity(4)
        else:
            obj.rotation_euler = (0.0, 0.0, 0.0)
            obj.scale = (1.0, 1.0, 1.0)


def count_triangles(objects: Iterable[bpy.types.Object]) -> int:
    total = 0
    for obj in objects:
        if obj.type == "MESH":
            obj.data.calc_loop_triangles()
            total += len(obj.data.loop_triangles)
    return total


def export_glb(objects: Sequence[bpy.types.Object], scene: bpy.types.Scene, path: str) -> str:
    """Exporta só os objetos do modelo para path (.glb, Y para cima, Draco, sem texturas)."""
    if not path.endswith(".glb"):
        raise ValueError(f"o arquivo precisa terminar em .glb: {path}")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    apply_transforms(objects)
    view_layer = scene.view_layers[0]
    for obj in scene.objects:
        obj.select_set(False, view_layer=view_layer)
    for obj in objects:
        obj.select_set(True, view_layer=view_layer)
    view_layer.objects.active = objects[0]
    with bpy.context.temp_override(scene=scene, view_layer=view_layer):
        result = bpy.ops.export_scene.gltf(
            filepath=path,
            check_existing=False,
            export_format="GLB",
            use_selection=True,
            use_visible=False,
            use_active_scene=True,
            export_yup=True,
            export_apply=True,
            export_cameras=False,
            export_lights=False,
            export_extras=False,
            export_animations=False,
            export_skins=False,
            export_morph=False,
            export_materials="EXPORT",
            export_image_format="NONE",
            export_texcoords=False,
            export_normals=True,
            export_tangents=False,
            export_vertex_color="NONE",
            export_attributes=False,
            export_draco_mesh_compression_enable=True,
            export_draco_mesh_compression_level=6,
            export_draco_position_quantization=14,
            export_draco_normal_quantization=10,
            will_save_settings=False,
        )
    if "FINISHED" not in result:
        raise RuntimeError(f"exportação falhou: {result}")
    return path


def read_glb_json(path: str) -> dict:
    """Lê o bloco JSON de um .glb (sem decodificar a geometria)."""
    with open(path, "rb") as handle:
        data = handle.read()
    magic, _version, _length = struct.unpack_from("<4sII", data, 0)
    if magic != b"glTF":
        raise ValueError(f"{path} não é GLB")
    chunk_length, chunk_type = struct.unpack_from("<I4s", data, 12)
    if chunk_type != b"JSON":
        raise ValueError(f"{path}: primeiro bloco não é JSON")
    return json.loads(data[20 : 20 + chunk_length].decode("utf-8"))


def _node_matrix(node: dict) -> Matrix:
    if "matrix" in node:
        m = node["matrix"]  # coluna a coluna
        return Matrix([m[0:4], m[4:8], m[8:12], m[12:16]]).transposed()
    t = node.get("translation", [0.0, 0.0, 0.0])
    r = node.get("rotation", [0.0, 0.0, 0.0, 1.0])
    s = node.get("scale", [1.0, 1.0, 1.0])
    return Matrix.LocRotScale(Vector(t), Quaternion((r[3], r[0], r[1], r[2])), Vector(s))


def inspect_glb(path: str) -> dict:
    """Confere o GLB como o site o verá (Y para cima): triângulos, caixa, nós e materiais."""
    gltf = read_glb_json(path)
    nodes = gltf.get("nodes", [])
    meshes = gltf.get("meshes", [])
    accessors = gltf.get("accessors", [])
    world: dict[int, Matrix] = {}

    def visit(index: int, parent: Matrix) -> None:
        world[index] = parent @ _node_matrix(nodes[index])
        for child in nodes[index].get("children", []):
            visit(child, world[index])

    for root in gltf["scenes"][gltf.get("scene", 0)]["nodes"]:
        visit(root, Matrix.Identity(4))

    triangles = 0
    low = Vector((math.inf,) * 3)
    high = Vector((-math.inf,) * 3)
    for index, matrix in world.items():
        node = nodes[index]
        if "mesh" not in node:
            continue
        for primitive in meshes[node["mesh"]]["primitives"]:
            if primitive.get("mode", 4) != 4:
                continue
            position = accessors[primitive["attributes"]["POSITION"]]
            counted = accessors[primitive["indices"]] if "indices" in primitive else position
            triangles += counted["count"] // 3
            for corner in itertools.product(*zip(position["min"], position["max"])):
                point = matrix @ Vector(corner)
                low = Vector(map(min, low, point))
                high = Vector(map(max, high, point))

    names = {index: nodes[index].get("name", f"node_{index}") for index in world}
    size = high - low
    return {
        "path": path,
        "size_kb": round(os.path.getsize(path) / 1024.0, 1),
        "triangles": triangles,
        "dimensions_m": {"x": round(size.x, 3), "y": round(size.y, 3), "z": round(size.z, 3)},
        "nodes": {names[i]: tuple(round(c, 4) for c in world[i].to_translation()) for i in world},
        "sockets": sorted(n for n in names.values() if n.startswith("socket_")),
        "parts": sorted(n for n in names.values() if n.startswith("part_")),
        "materials": [m.get("name") for m in gltf.get("materials", [])],
        "double_sided": [m.get("name") for m in gltf.get("materials", []) if m.get("doubleSided")],
        "blend": [m.get("name") for m in gltf.get("materials", []) if m.get("alphaMode") == "BLEND"],
        "emission": {
            m.get("name"): tuple(round(c, 4) for c in m["emissiveFactor"])
            for m in gltf.get("materials", [])
            if any(m.get("emissiveFactor", ()))
        },
        "extensions": gltf.get("extensionsUsed", []),
        "textures": len(gltf.get("textures", [])) + len(gltf.get("images", [])),
    }


def emission_problems(info: dict) -> list[str]:
    """Confere a emissão do GLB: emissive_* com nome do contrato e emissiveFactor na cor
    padrão dele; os outros materiais (paint_main inclusive) sem emissão."""
    problems = []
    if "KHR_materials_emissive_strength" in info["extensions"]:
        problems.append("emissão acima de 1 (KHR_materials_emissive_strength)")
    for name in info["materials"]:
        factor = info["emission"].get(name)
        if not name.startswith(EMISSIVE_PREFIX):
            if factor is not None:
                problems.append(f"{name} tem emissão e não é emissive_*")
            continue
        if name not in EMISSIVE:
            problems.append(f"{name}: nome fora do contrato ({', '.join(EMISSIVE)})")
            continue
        expected = [c * EMISSION_STRENGTH for c in color(EMISSIVE[name][1])[:3]]
        if factor is None or any(abs(a - b) > 1e-3 for a, b in zip(factor, expected, strict=True)):
            problems.append(f"{name}: emissiveFactor {factor}, esperado {tuple(round(c, 4) for c in expected)}")
    return problems


# ---------------------------------------------------------------------------
# Manifesto
# ---------------------------------------------------------------------------


def manifest_entry(model_id: str, category: str, info: dict, scale_axes: Sequence[str]) -> dict:
    return {
        "id": model_id,
        "file": f"{model_id}.glb",
        "category": category,
        "triangles": info["triangles"],
        "size_kb": info["size_kb"],
        "dimensions_m": info["dimensions_m"],
        "params": {
            "color": PAINT_MAIN in info["materials"],
            "scale_axes": list(scale_axes),
            "parts": info["parts"],
        },
        "sockets": info["sockets"],
    }


def _read_manifest_models(path: str) -> list[dict]:
    if not os.path.exists(path):
        return []
    with open(path, encoding="utf-8") as handle:
        return list(json.load(handle).get("models", []))


def manifest_conflict(entry: dict, path: str = MANIFEST_PATH) -> str | None:
    """Motivo para recusar a entrada (id já usado por outra categoria) ou None."""
    for existing in _read_manifest_models(path):
        if existing.get("id") == entry["id"] and existing.get("category") != entry["category"]:
            return (
                f"o id {entry['id']!r} já é um modelo da categoria {existing.get('category')!r}, "
                f"não {entry['category']!r}"
            )
    return None


def read_variants(path: str = VARIANTS_PATH) -> dict[str, str]:
    """Variantes publicadas: id da variante -> id do modelo-base (o script que a gerou)."""
    if not os.path.exists(path):
        return {}
    with open(path, encoding="utf-8") as handle:
        return dict(json.load(handle).get("variants", {}))


def register_variant(model_id: str, base_id: str, path: str = VARIANTS_PATH) -> None:
    """Registra que a variante model_id é do script base_id (só grava se mudou)."""
    variants = read_variants(path)
    if variants.get(model_id) == base_id:
        return
    variants[model_id] = base_id
    with open(path, "w", encoding="utf-8", newline="\n") as handle:
        handle.write(json.dumps({"variants": dict(sorted(variants.items()))}, indent=2) + "\n")


def id_owner(model_id: str) -> str | None:
    """Modelo-base (script) dono do id, ou None se o id está livre.

    Id planejado no STYLE_KIT ou com script próprio (tools/blender/<id>.py) é do próprio
    script; variante é do script registrado em variants.json. Id que está no manifesto
    sem registro tem dono desconhecido: ValueError, para não sobrescrever às cegas.
    """
    if model_id in PLANNED_IDS or os.path.exists(os.path.join(KIT_DIR, f"{model_id}.py")):
        return model_id
    owner = read_variants().get(model_id)
    if owner is not None:
        return owner
    if any(existing.get("id") == model_id for existing in _read_manifest_models(MANIFEST_PATH)):
        raise ValueError(f"o id {model_id!r} já está no manifesto sem script registrado em variants.json")
    return None


def update_manifest(entry: dict, path: str = MANIFEST_PATH) -> None:
    """Substitui (pelo id) ou acrescenta a entrada e grava com indentação de 2 espaços."""
    conflict = manifest_conflict(entry, path)
    if conflict:
        raise ValueError(conflict)
    models = _read_manifest_models(path)
    for index, existing in enumerate(models):
        if existing.get("id") == entry["id"]:
            models[index] = entry
            break
    else:
        models.append(entry)
    with open(path, "w", encoding="utf-8", newline="\n") as handle:
        handle.write(json.dumps({"version": 1, "models": models}, indent=2, ensure_ascii=False) + "\n")


# ---------------------------------------------------------------------------
# Prévia
# ---------------------------------------------------------------------------


def world_bounds(objects: Iterable[bpy.types.Object]) -> tuple[Vector, Vector]:
    low = Vector((math.inf,) * 3)
    high = Vector((-math.inf,) * 3)
    for obj in objects:
        if obj.type != "MESH":
            continue
        for corner in obj.bound_box:
            point = obj.matrix_world @ Vector(corner)
            low = Vector(map(min, low, point))
            high = Vector(map(max, high, point))
    return low, high


def _preview_world(scene: bpy.types.Scene, rgba: tuple[float, float, float, float], strength: float) -> None:
    world = _kit_datablock(bpy.data.worlds, PREVIEW_WORLD, "mundo")
    if world.node_tree is None:
        world.use_nodes = True
    background = next((n for n in world.node_tree.nodes if n.type == "BACKGROUND"), None)
    if background is None:
        background = world.node_tree.nodes.new("ShaderNodeBackground")
        output = next((n for n in world.node_tree.nodes if n.type == "OUTPUT_WORLD"), None)
        if output is None:
            output = world.node_tree.nodes.new("ShaderNodeOutputWorld")
        world.node_tree.links.new(background.outputs[0], output.inputs[0])
    background.inputs["Color"].default_value = rgba
    background.inputs["Strength"].default_value = strength
    world.color = rgba[:3]
    scene.world = world


def check_preview_names() -> None:
    """Para com erro se algum nome que a prévia cria já é de um dado que o kit não criou.

    A prévia cria os objetos PREVIEW_CAMERA, PREVIEW_SUN e PREVIEW_GROUND, o material do
    chão, o mundo PREVIEW_WORLD e, à noite, o compositor PREVIEW_BLOOM e as luzes
    PREVIEW_GLOW_<material>, e recusaria um homônimo do dono. run e publish chamam
    esta conferência antes de limpar a cena e de gravar GLB, manifesto ou variants.json,
    para a recusa não deixar a publicação pela metade.
    """
    taken = [
        f"{kind} {name!r}"
        for collection, name, kind in (
            (bpy.data.objects, PREVIEW_CAMERA, "objeto"),
            (bpy.data.objects, PREVIEW_SUN, "objeto"),
            (bpy.data.objects, PREVIEW_GROUND, "objeto"),
            (bpy.data.materials, PREVIEW_GROUND, "material"),
            (bpy.data.worlds, PREVIEW_WORLD, "mundo"),
            (bpy.data.node_groups, PREVIEW_BLOOM, "compositor"),
            *((bpy.data.objects, f"{PREVIEW_GLOW}_{name}", "objeto") for name in EMISSIVE),
            *((bpy.data.lights, f"{PREVIEW_GLOW}_{name}", "luz") for name in EMISSIVE),
        )
        if (datablock := collection.get(name)) is not None and not datablock.get(TAG)
    ]
    if taken:
        raise RuntimeError(f"a prévia usa nomes que o kit não criou: {', '.join(taken)}; renomeie antes")


def _bloom_on(scene: bpy.types.Scene) -> bpy.types.NodeTree:
    """Liga um compositor só com bloom (nó Glare) na cena; _bloom_off desfaz.

    Chamada depois de check_preview_names, que já recusa um PREVIEW_BLOOM que não é do
    kit; um que sobrou de um render interrompido é apagado antes de criar o novo.
    """
    stale = bpy.data.node_groups.get(PREVIEW_BLOOM)
    if stale is not None:
        bpy.data.node_groups.remove(stale)
    tree = _tag(bpy.data.node_groups.new(PREVIEW_BLOOM, "CompositorNodeTree"))
    tree.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    layers = tree.nodes.new("CompositorNodeRLayers")
    layers.scene = scene
    glare = tree.nodes.new("CompositorNodeGlare")
    sockets = {socket.identifier: socket for socket in glare.inputs}
    threshold, strength, size = NIGHT_BLOOM
    sockets["Type"].default_value = "Bloom"
    sockets["Quality"].default_value = "High"
    sockets["Highlights Threshold"].default_value = threshold
    sockets["Strength"].default_value = strength
    sockets["Size"].default_value = size
    output = tree.nodes.new("NodeGroupOutput")
    tree.links.new(layers.outputs["Image"], sockets["Image"])
    tree.links.new(glare.outputs["Image"], output.inputs[0])
    scene.compositing_node_group = tree
    scene.render.use_compositing = True
    return tree


def _bloom_off(
    scene: bpy.types.Scene,
    tree: bpy.types.NodeTree | None,
    previous: tuple[bpy.types.NodeTree | None, bool],
) -> None:
    """Desliga o bloom: volta o compositor e o use_compositing de antes e apaga a árvore."""
    if tree is None:
        return
    scene.compositing_node_group, scene.render.use_compositing = previous
    bpy.data.node_groups.remove(tree)


def _glow_lights(objects: Sequence[bpy.types.Object], scene: bpy.types.Scene) -> list[bpy.types.Object]:
    """Luz pontual sem sombra perto das faces de cada material emissive_* (prévia noturna)."""
    sums: dict[str, tuple[Vector, Vector, float]] = {}
    for obj in objects:
        if obj.type != "MESH":
            continue
        names = [mat.name if mat is not None else "" for mat in obj.data.materials]
        to_world = obj.matrix_world.to_3x3().inverted().transposed()
        for polygon in obj.data.polygons:
            name = names[polygon.material_index] if polygon.material_index < len(names) else ""
            if name in EMISSIVE:
                center, normal, area = sums.get(name, (Vector(), Vector(), 0.0))
                weight = polygon.area
                sums[name] = (
                    center + (obj.matrix_world @ polygon.center) * weight,
                    normal + (to_world @ polygon.normal).normalized() * weight,
                    area + weight,
                )
    lights = []
    for name, (center, normal, area) in sorted(sums.items()):
        if name not in NIGHT_GLOW:  # brilho só decorativo (emissive_accent): o site não acende luz
            continue
        power, reach = NIGHT_GLOW[name]
        data = _tag(bpy.data.lights.new(f"{PREVIEW_GLOW}_{name}", "POINT"))
        data.energy = power
        data.color = color(EMISSIVE[name][1])[:3]
        data.shadow_soft_size = 0.05
        data.use_shadow = False
        data.specular_factor = 0.0  # só tinge o entorno; sem reflexo na própria peça
        data.use_custom_distance = True
        data.cutoff_distance = reach
        light = new_object(data.name, data, scene)
        light.location = (center + normal * GLOW_OFFSET) / area
        lights.append(light)
    return lights


def _look_at(obj: bpy.types.Object, direction: Vector) -> None:
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def _turn_for_preview(objects: Sequence[bpy.types.Object], scene: bpy.types.Scene, rotation: Sequence[float]) -> None:
    """Gira os objetos (graus, Euler XYZ do Blender, em torno da origem) e os apoia no chão.
    Só as raízes se movem: os filhos de uma hierarquia acompanham o pai."""
    turn = Euler([math.radians(angle) for angle in rotation], "XYZ").to_matrix().to_4x4()
    roots = [obj for obj in objects if obj.parent is None]
    for obj in roots:
        obj.matrix_basis = turn @ obj.matrix_basis
    scene.view_layers[0].update()
    low, _high = world_bounds(objects)
    lift = Matrix.Translation((0.0, 0.0, -low.z))
    for obj in roots:
        obj.matrix_basis = lift @ obj.matrix_basis
    scene.view_layers[0].update()


def render_preview(
    model_id: str,
    objects: Sequence[bpy.types.Object],
    scene: bpy.types.Scene,
    resolution: tuple[int, int] = (800, 600),
    view: Sequence[float] = PREVIEW_VIEW,
    rotation: Sequence[float] = (0.0, 0.0, 0.0),
    hide: Sequence[str] = (),
    sun_from: Sequence[float] = PREVIEW_SUN_FROM,
    camera_at: tuple[Sequence[float], Sequence[float], float] | None = None,
    night: bool = False,
) -> str:
    """Render EEVEE pequeno, salvo em previews/<id>.png.

    view: direção do centro dos objetos até a câmera (padrão 3/4 frente-direita, de cima).
    rotation: giro só da prévia (graus, Euler XYZ), por exemplo (0, 180, 0) para mostrar
    as ventoinhas de baixo da GPU. Chame depois de exportar: os objetos ficam girados.
    hide: nomes de objetos (partes part_*) que a prévia esconde, como o site faria.
    sun_from: direção (Blender) de onde vem o sol; o quarto usa a frente-direita, aberta,
    para as paredes não sombrearem o próprio quarto.
    camera_at: (posição, alvo, fov vertical em graus) no sistema do site, para enxergar
    pela câmera do site em vez de enquadrar sozinho (ignora view).
    night: luz baixa e azulada (PREVIEW_NIGHT), luzes de brilho (NIGHT_GLOW) e bloom no
    compositor, para ver o brilho das partes emissive_*; tudo isso é desfeito depois do render.
    O chão da prévia fica rente ao ponto mais baixo dos objetos (z = 0 ou abaixo), para
    não brigar com um chão que o modelo traz (o do quarto tem a face de cima em z = 0).
    """
    check_preview_names()
    os.makedirs(PREVIEWS_DIR, exist_ok=True)
    path = os.path.join(PREVIEWS_DIR, f"{model_id}.png")
    missing = sorted(set(hide) - {obj.name for obj in objects})
    if missing:
        raise ValueError(f"prévia: objetos para esconder que não existem: {missing}")
    for obj in objects:
        obj.hide_render = obj.name in hide
    objects = [obj for obj in objects if obj.name not in hide]
    if any(rotation):
        _turn_for_preview(objects, scene, rotation)
    scene.view_layers[0].update()
    low, high = world_bounds(objects)
    center = (low + high) / 2.0
    helpers: list[bpy.types.Object] = []

    cam_data = _tag(bpy.data.cameras.new(PREVIEW_CAMERA))
    cam_data.lens = 50.0
    cam_data.sensor_fit = "AUTO"
    camera = new_object(PREVIEW_CAMERA, cam_data, scene)
    helpers.append(camera)
    width, height = resolution
    if camera_at is None:
        direction = Vector(view).normalized()
        _look_at(camera, -direction)
        to_camera = camera.rotation_euler.to_matrix().transposed()
        tan_x = (cam_data.sensor_width / 2.0) / cam_data.lens * 0.88
        tan_y = tan_x * height / width
        distance = 0.0
        for corner in itertools.product(*zip(low, high)):
            p = to_camera @ (Vector(corner) - center)
            distance = max(distance, p.z + abs(p.x) / tan_x, p.z + abs(p.y) / tan_y)
        camera.location = center + direction * distance
    else:
        eye, target, fov = camera_at
        camera.location = site_to_blender(eye)
        _look_at(camera, site_to_blender(target) - camera.location)
        cam_data.sensor_fit = "VERTICAL"
        cam_data.angle_y = math.radians(fov)
        distance = (site_to_blender(target) - camera.location).length + (high - low).length
    cam_data.clip_start = 0.01
    cam_data.clip_end = distance * 10.0
    scene.camera = camera

    sun_energy, sun_color, sky_color, sky_strength = PREVIEW_NIGHT if night else PREVIEW_DAY
    sun_data = _tag(bpy.data.lights.new(PREVIEW_SUN, "SUN"))
    sun_data.energy = sun_energy
    sun_data.color = color(sun_color)[:3]
    sun_data.angle = math.radians(18.0)
    sun = new_object(PREVIEW_SUN, sun_data, scene)
    helpers.append(sun)
    _look_at(sun, -Vector(sun_from).normalized())
    if night:
        helpers.extend(_glow_lights(objects, scene))

    ground_mat = material(PREVIEW_GROUND, "#d9dade", roughness=0.9)
    ground = MeshBuilder()
    ground_top = min(0.0, low.z)
    ground.box((40.0, 40.0, 0.01), (0.0, 0.0, ground_top - 0.005), ground_mat, drop=("-z",))
    helpers.append(ground.to_object(PREVIEW_GROUND, scene))
    _preview_world(scene, color(sky_color), sky_strength)

    render = scene.render
    try:
        render.engine = "BLENDER_EEVEE"
    except TypeError as error:
        print(f"aviso: motor EEVEE indisponível ({error}); usando {render.engine}")
    render.resolution_x, render.resolution_y = resolution
    render.resolution_percentage = 100
    render.film_transparent = False
    render.image_settings.file_format = "PNG"
    render.image_settings.color_mode = "RGB"
    render.image_settings.compression = 100
    render.filepath = path
    try:
        scene.view_settings.view_transform = "Standard"
        scene.view_settings.look = "None"
    except TypeError:
        pass
    if hasattr(scene.eevee, "taa_render_samples"):
        scene.eevee.taa_render_samples = 64

    bloom = None
    compositing = (scene.compositing_node_group, scene.render.use_compositing)
    try:
        bloom = _bloom_on(scene) if night else None
        with bpy.context.temp_override(scene=scene):
            bpy.ops.render.render(write_still=True, scene=scene.name)
    finally:
        _bloom_off(scene, bloom, compositing)
        for helper in helpers:
            bpy.data.objects.remove(helper, do_unlink=True)
        _purge_tagged()
    return path


def take_pixels(path: str) -> np.ndarray:
    """Lê um PNG de prévia (RGBA, de baixo para cima, como o Blender) e apaga o arquivo:
    para as prévias intermediárias que só entram num mosaico (save_mosaic)."""
    image = bpy.data.images.load(path, check_existing=False)
    try:
        width, height = image.size
        pixels = np.array(image.pixels[:], dtype=np.float32).reshape(height, width, 4)
    finally:
        bpy.data.images.remove(image)
        os.remove(path)
    return pixels


def save_mosaic(tiles: Sequence[np.ndarray], name: str, columns: int = 2) -> str:
    """Junta imagens do mesmo tamanho numa grade (a primeira no canto de cima à esquerda) e
    grava em previews/<name>.png. Devolve o caminho."""
    require_snake_case(name)
    height, width = tiles[0].shape[:2]
    if any(tile.shape != tiles[0].shape for tile in tiles):
        raise ValueError("mosaico: as imagens precisam ter o mesmo tamanho")
    rows = -(-len(tiles) // columns)
    mosaic = np.ones((height * rows, width * columns, 4), dtype=np.float32)
    for index, tile in enumerate(tiles):
        row, column = divmod(index, columns)
        bottom = (rows - 1 - row) * height  # os pixels do Blender começam embaixo
        mosaic[bottom : bottom + height, column * width : (column + 1) * width] = tile
    path = os.path.join(PREVIEWS_DIR, f"{name}.png")
    image = _tag(bpy.data.images.new(name, width * columns, height * rows))
    try:
        image.pixels[:] = mosaic.ravel()
        image.filepath_raw = path
        image.file_format = "PNG"
        image.save()
    finally:
        bpy.data.images.remove(image)
    return path


# ---------------------------------------------------------------------------
# Publicação
# ---------------------------------------------------------------------------


def publish(
    model_id: str,
    category: str,
    objects: Sequence[bpy.types.Object],
    scene: bpy.types.Scene,
    scale_axes: Sequence[str] = (),
    preview: bool = True,
    view: Sequence[float] = PREVIEW_VIEW,
    rotation: Sequence[float] = (0.0, 0.0, 0.0),
    hide: Sequence[str] = (),
    base_id: str | None = None,
    sun_from: Sequence[float] = PREVIEW_SUN_FROM,
) -> dict:
    """Exporta, confere e só então publica: GLB, entrada no manifesto e prévia.

    O GLB vai primeiro para public/models/<id>.tmp.glb. Se alguma conferência falhar
    (orçamento, tamanho, texturas, duas faces, id de outra categoria), o <id>.glb e o
    manifesto anteriores ficam intactos e o temporário é apagado. view, rotation, hide e
    sun_from vão para render_preview (só mudam a prévia, nunca o GLB). Com preview, os nomes da
    prévia são conferidos antes de qualquer gravação (check_preview_names). base_id: o
    modelo-base de uma variante, registrado em variants.json junto com a entrada do manifesto.
    """
    require_snake_case(model_id)
    budget = MODEL_BUDGET.get(model_id, MODEL_BUDGET.get(base_id or model_id, require_category(category)))
    require_scale_axes(scale_axes)
    if preview:
        check_preview_names()

    path = os.path.join(MODELS_DIR, f"{model_id}.glb")
    temporary = os.path.join(MODELS_DIR, f"{model_id}.tmp.glb")
    blender_triangles = count_triangles(objects)
    try:
        export_glb(objects, scene, temporary)
        info = inspect_glb(temporary)
        entry = manifest_entry(model_id, category, info, scale_axes)

        problems = []
        if info["triangles"] > budget:
            problems.append(f"{info['triangles']} triângulos, acima do limite de {budget}")
        if info["triangles"] != blender_triangles:
            problems.append(f"GLB tem {info['triangles']} triângulos e a cena tem {blender_triangles}")
        if info["size_kb"] > MAX_GLB_KB:
            problems.append(f"GLB com {info['size_kb']} KB, acima de {MAX_GLB_KB} KB")
        if info["textures"]:
            problems.append("GLB contém texturas")
        if info["double_sided"]:
            problems.append(f"materiais com doubleSided: {info['double_sided']}")
        problems.extend(emission_problems(info))
        conflict = manifest_conflict(entry)
        if conflict:
            problems.append(conflict)
        if problems:
            raise RuntimeError(f"{model_id}: " + "; ".join(problems))

        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.remove(temporary)

    info["path"] = path
    update_manifest(entry)
    if base_id is not None and base_id != model_id:
        register_variant(model_id, base_id)
    preview_path = (
        render_preview(model_id, objects, scene, view=view, rotation=rotation, hide=hide, sun_from=sun_from)
        if preview
        else None
    )
    report = {
        "entry": entry,
        "nodes": info["nodes"],
        "extensions": info["extensions"],
        "blend": info["blend"],
        "emission": info["emission"],
    }
    print(json.dumps(report, indent=2))
    return {"glb": path, "preview": preview_path, "entry": entry, "info": info}


# ---------------------------------------------------------------------------
# Scripts de modelo: parâmetros comuns e execução
# ---------------------------------------------------------------------------

# Opções de execução, que não mudam a forma do modelo nem entram em build().
RUN_OPTIONS = ("model_id", "no_preview")


@dataclass(frozen=True)
class ModelSpec:
    """Dados fixos de um modelo-base: id, categoria, eixos de escala e como fazer a prévia."""

    model_id: str
    category: str
    scale_axes: tuple[str, ...] = ()
    preview_view: tuple[float, float, float] = PREVIEW_VIEW
    preview_rotation: tuple[float, float, float] = (0.0, 0.0, 0.0)
    preview_hide: tuple[str, ...] = ()  # partes que a prévia esconde (ex.: part_side_panel)
    preview_sun_from: tuple[float, float, float] = PREVIEW_SUN_FROM  # de onde vem o sol da prévia

    def __post_init__(self) -> None:
        require_snake_case(self.model_id)
        require_category(self.category)
        require_scale_axes(self.scale_axes)


def base_parser(
    spec: ModelSpec,
    description: str,
    color: str = "body_light",
    color_flags: Sequence[str] = ("--color",),
) -> ArgumentParser:
    """Parser com as opções comuns: --id, --color (cor padrão de paint_main) e --no-preview.

    color_flags permite apelidos (--frame-color). O script acrescenta os parâmetros
    dele; o nome de cada um (dest) é o argumento de build(). Cores extras do script
    usam type=color_arg, como --color.
    """
    parser = ArgumentParser(prog=f"{spec.model_id}.py", description=description)
    parser.add_argument(
        "--id",
        dest="model_id",
        default=None,
        metavar="ID",
        help=(
            f"id da variante e nome do arquivo (snake_case). Sem --id sai o modelo-base "
            f"{spec.model_id}; com qualquer parâmetro fora do padrão, --id é obrigatório "
            f"e diferente de {spec.model_id}. Nunca o id de outro script"
        ),
    )
    parser.add_argument(
        *color_flags,
        dest="color",
        default=color,
        type=color_arg,
        help="cor padrão de paint_main (paleta ou hex #rrggbb)",
    )
    parser.add_argument("--no-preview", action="store_true", help="não renderiza a prévia")
    return parser


def parse_args(parser: argparse.ArgumentParser, argv: Sequence[str] | None = None) -> argparse.Namespace | None:
    """Lê argv (ou os argumentos depois de "--"). Devolve None se só a ajuda foi pedida."""
    try:
        return parser.parse_args(list(script_args() if argv is None else argv))
    except HelpShown:
        return None


def changed_params(parser: argparse.ArgumentParser, args: argparse.Namespace) -> list[str]:
    """Opções (como --nome) com valor diferente do padrão, fora --id e --no-preview."""
    return sorted(
        "--" + dest.replace("_", "-")
        for dest, value in vars(args).items()
        if dest not in RUN_OPTIONS and value != parser.get_default(dest)
    )


def family_args(parser: argparse.ArgumentParser, argv: Sequence[str], family: dict[str, dict]) -> list[str]:
    """Variantes publicadas de uma família (family: id -> parâmetros fora do padrão, pelos
    nomes de build). Com o --id de uma delas, põe os parâmetros dela na frente de argv (os
    de argv ainda valem, por virem depois) e recusa qualquer valor diferente do da
    variante, para o id publicado ter sempre a mesma forma e a mesma cor. Outro id passa
    sem mudança."""
    argv = list(argv)
    args = parse_args(parser, argv)
    if args is None or args.model_id not in family:
        return argv
    preset = family[args.model_id]
    flags = [item for dest, value in preset.items() for item in ("--" + dest.replace("_", "-"), str(value))]
    full = flags + argv
    merged = parse_args(parser, full)
    wrong = sorted(
        "--" + dest.replace("_", "-")
        for dest, value in vars(merged).items()
        if dest not in RUN_OPTIONS and value != preset.get(dest, parser.get_default(dest))
    )
    if wrong:
        raise ValueError(
            f"{args.model_id} é uma variante da família com parâmetros fixos; "
            f"{', '.join(wrong)} fora deles. Use outro --id"
        )
    return full


def resolve_model_id(spec: ModelSpec, parser: argparse.ArgumentParser, args: argparse.Namespace) -> str:
    """Id a publicar. Variante (parâmetro fora do padrão) nunca usa o id do modelo-base,
    e nenhum --id pode ser de outro script (veja id_owner)."""
    changed = changed_params(parser, args)
    if args.model_id is None:
        if changed:
            raise ValueError(
                f"{spec.model_id}: {', '.join(changed)} fora do padrão; passe --id <variante> "
                f"para não sobrescrever o modelo-base"
            )
        return spec.model_id
    require_snake_case(args.model_id)
    owner = id_owner(args.model_id)
    if owner is not None and owner != spec.model_id:
        raise ValueError(f"{spec.model_id}: o id {args.model_id!r} é de {owner}.py; escolha outro --id")
    if args.model_id == spec.model_id and changed:
        raise ValueError(
            f"{spec.model_id}: com {', '.join(changed)} fora do padrão o --id precisa ser "
            f"diferente de {spec.model_id}"
        )
    return args.model_id


def run(
    spec: ModelSpec,
    parser: argparse.ArgumentParser,
    check: Callable[..., None],
    build: Callable[..., list[bpy.types.Object]],
    argv: Sequence[str] | None = None,
) -> dict | None:
    """main() de um script de modelo: lê os argumentos, confere, monta e publica.

    check(...) recebe, pelo nome, os parâmetros que declara (as medidas) e roda antes de
    a cena de trabalho ser limpa: medida inválida não apaga nada. O mesmo vale para os
    nomes da prévia (check_preview_names), quando há prévia. build(scene,
    model_id=..., **parâmetros) recebe cada opção do parser pelo dest.
    Devolve o resultado de publish, ou None quando só a ajuda (--help) foi pedida.
    """
    args = parse_args(parser, argv)
    if args is None:
        return None
    model_id = resolve_model_id(spec, parser, args)
    params = {dest: value for dest, value in vars(args).items() if dest not in RUN_OPTIONS}
    check(**{name: params[name] for name in inspect.signature(check).parameters})
    if not args.no_preview:
        check_preview_names()
    scene = build_scene()
    objects = build(scene, model_id=model_id, **params)
    return publish(
        model_id,
        spec.category,
        objects,
        scene,
        spec.scale_axes,
        preview=not args.no_preview,
        view=spec.preview_view,
        rotation=spec.preview_rotation,
        hide=spec.preview_hide,
        base_id=spec.model_id,
        sun_from=spec.preview_sun_from,
    )
