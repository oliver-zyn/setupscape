"""pilot_set: prévia do conjunto montado (não exporta nem mexe no manifesto).

Monta a mesa desk_120 e põe monitor, teclado, mouse, gabinete, luminária e cadeira
nos encaixes socket_* da mesa, com a cadeira girada 180 graus para encarar a mesa, e
a GPU de 3 ventoinhas no socket_gpu do gabinete, girada -90 graus no eixo vertical
(no site, rotation.y = -Math.PI / 2), como o site fará. O headset fica de fora: o
socket_extra da mesa é um só e está com a luminária. O gabinete aparece com o vidro
(part_glass_panel) e sem a tampa sólida (part_side_panel), para a GPU aparecer, e o
grupo gabinete + GPU é espelhado em x em volta da origem do gabinete (scale.x = -1),
como no site: o vidro fica virado para a câmera 3/4.
Serve para conferir se os modelos parecem da mesma família.

O quarto room_basic entra na origem da mesa, a planta plant_small no encaixe do chão
(0,85, 0, -0,10) com a escala 1,4 da planta média e o pôster poster_frame no encaixe da
parede (-0,50, 1,30, -0,32), afastado metade da profundidade, como o site fará. Sem
--view, a prévia sai por uma das duas câmeras fixas do site (--camera tres_quartos, o
padrão, ou frontal; CAMERAS) com o sol pela frente-direita (os lados abertos do
quarto); com --view, enquadra o conjunto inteiro nessa direção.

Cada modelo mantém o próprio paint_main (com a cor e o acabamento padrão dele):
o material compartilhado é copiado por modelo só nesta cena de prévia. Com --color,
todas as cópias recebem essa cor (por exemplo body_light), sem mudar o acabamento;
só a parede do quarto fica sempre na cor padrão dela.

Saída: tools/blender/previews/<--name>.png (padrão pilot_set.png), 1200 x 900. O
--name nunca pode ser id de modelo (planejado, com script ou no manifesto), para não
sobrescrever a prévia de um modelo.

Executar: veja tools/blender/README.md.
    blender --background --factory-startup --python tools/blender/pilot_set.py
    blender --background --factory-startup --python tools/blender/pilot_set.py -- --color body_light --name pilot_set_light
    blender --background --factory-startup --python tools/blender/pilot_set.py -- --camera frontal --name pilot_set_frontal
    blender --background --factory-startup --python tools/blender/pilot_set.py -- --night --name pilot_set_noite
"""

from __future__ import annotations

import importlib
import math
import os
import runpy
import sys
from collections.abc import Sequence

import bpy
from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

SET_ID = "pilot_set"
DESK_ID = "desk_120"
# (modelo, modelo onde encaixa, encaixe, giro em graus em torno do eixo vertical).
# A ordem importa: o gabinete vem antes da GPU, que encaixa nele.
PLACEMENTS = (
    ("monitor_27_flat", DESK_ID, "socket_monitor", 0.0),
    ("keyboard_full", DESK_ID, "socket_keyboard", 0.0),
    ("mouse_basic", DESK_ID, "socket_mouse", 0.0),
    ("pc_case_mid", DESK_ID, "socket_pc", 0.0),
    ("lamp_desk", DESK_ID, "socket_extra", 0.0),
    ("gpu_3fan", "pc_case_mid", "socket_gpu", -90.0),
    ("chair_gaming", DESK_ID, "socket_chair", 180.0),
)
# Peças fora da mesa, no sistema do site: (modelo, posição da origem, escala uniforme).
ROOM_ID = "room_basic"
POSTER_DEPTH = 0.02  # poster_frame: a origem fica no meio da profundidade
ROOM_PLACEMENTS = (
    ("plant_small", (0.85, 0.0, -0.10), 1.4),
    ("poster_frame", (-0.50, 1.30, -0.32 + POSTER_DEPTH / 2.0), 1.0),
)
HIDDEN_PARTS = ("part_side_panel",)
# Espelhados juntos em x, em volta da origem do gabinete (o site usa scale.x = -1 no grupo).
MIRRORED = ("pc_case_mid", "gpu_3fan")
# Câmeras fixas do site (three.js): posição, alvo e fov vertical em graus. Fonte:
# CAMERA_VIEWS de src/components/scene/camera.ts (copiar de lá se mudar).
CAMERAS = {
    "tres_quartos": ((2.1, 1.8, 2.75), (-0.08, 0.74, 0.12), 40.0),
    "frontal": ((-0.06, 2.15, 3.3), (-0.06, 0.95, -0.05), 42.0),
}
# Sol pela frente-direita, os lados abertos do quarto (as paredes não sombreiam a mesa).
SUN_FROM = (0.7, -0.9, 1.4)
# Maior que as prévias individuais (800 x 600), para a GPU aparecer pelo vidro.
RESOLUTION = (1200, 900)


def build_model(model_id: str, scene: bpy.types.Scene, paint_color: str | None) -> list[bpy.types.Object]:
    """Roda o build() padrão de tools/blender/<id>.py e isola o paint_main dele."""
    namespace = runpy.run_path(os.path.join(HERE, f"{model_id}.py"))
    objects = namespace["build"](scene)
    own_paint = None
    for obj in objects:
        if obj.type != "MESH":
            continue
        for index, mat in enumerate(obj.data.materials):
            if mat is not None and mat.name == sk.PAINT_MAIN:
                if own_paint is None:
                    own_paint = mat.copy()
                    own_paint.name = f"{model_id}_paint_preview"
                    if paint_color is not None:
                        bsdf = next(n for n in own_paint.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
                        bsdf.inputs["Base Color"].default_value = sk.color(paint_color)
                        own_paint.diffuse_color = sk.color(paint_color)
                obj.data.materials[index] = own_paint
    return objects


def place(objects: Sequence[bpy.types.Object], location, turn_degrees: float = 0.0, scale: float = 1.0) -> None:
    """Leva os objetos (montados na origem) até location (Blender), girando em torno do
    eixo vertical e escalando por igual."""
    matrix = (
        Matrix.Translation(location)
        @ Matrix.Rotation(math.radians(turn_degrees), 4, "Z")
        @ Matrix.Diagonal((scale, scale, scale, 1.0))
    )
    for obj in objects:
        # matrix_basis (sem pai, é a posição no mundo): matrix_world de objeto recém-criado
        # só é atualizada na próxima avaliação da cena.
        obj.matrix_basis = matrix @ obj.matrix_basis


def mirror_x(objects: Sequence[bpy.types.Object], pivot) -> None:
    """Espelha os objetos em x em volta de pivot (Blender), como scale.x = -1 no site."""
    matrix = Matrix.Translation(pivot) @ Matrix.Diagonal((-1.0, 1.0, 1.0, 1.0)) @ Matrix.Translation(-pivot)
    for obj in objects:
        obj.matrix_basis = matrix @ obj.matrix_basis


def make_parser() -> sk.ArgumentParser:
    parser = sk.ArgumentParser(prog="pilot_set.py", description="Prévia do conjunto montado")
    parser.add_argument(
        "--view",
        type=float,
        nargs=3,
        default=None,
        metavar=("X", "Y", "Z"),
        help="direção do centro do conjunto até a câmera, no Blender (Z para cima, frente -Y); "
        "sem ela, a câmera do site escolhida em --camera",
    )
    parser.add_argument(
        "--camera",
        default="tres_quartos",
        choices=sorted(CAMERAS),
        help="câmera fixa do site usada sem --view (padrão: tres_quartos)",
    )
    parser.add_argument(
        "--color",
        default=None,
        type=sk.color_arg,
        help="cor de todos os paint_main (paleta ou hex); padrão: a de cada modelo",
    )
    parser.add_argument(
        "--night",
        action="store_true",
        help="luz baixa e azulada com bloom, para ver o brilho das partes emissive_*",
    )
    parser.add_argument("--name", default=SET_ID, help="nome do PNG em previews/ (snake_case, nunca id de modelo)")
    return parser


def check_name(name: str) -> None:
    """Recusa nome fora de snake_case ou que seja id de modelo (sobrescreveria a prévia dele)."""
    sk.require_snake_case(name)
    owner = sk.id_owner(name)
    if owner is not None and owner != SET_ID:
        raise ValueError(f"pilot_set: {name!r} é id de modelo ({owner}.py); escolha outro --name")


def main(argv: Sequence[str] | None = None) -> str | None:
    """Monta o conjunto e renderiza a prévia. Devolve o caminho do PNG (None com --help)."""
    args = sk.parse_args(make_parser(), argv)
    if args is None:
        return None
    check_name(args.name)
    sk.check_preview_names()  # antes de limpar a cena de trabalho
    scene = sk.build_scene()
    objects = build_model(ROOM_ID, scene, None)  # a parede fica na cor dela, mesmo com --color
    desk = build_model(DESK_ID, scene, args.color)
    objects.extend(desk)
    sockets = {DESK_ID: {obj.name: obj for obj in desk if obj.name.startswith("socket_")}}
    mirrored: list[bpy.types.Object] = []
    for model_id, host_id, socket_name, turn in PLACEMENTS:
        host_sockets = sockets.get(host_id, {})
        if socket_name not in host_sockets:
            raise RuntimeError(f"{host_id} não tem o encaixe {socket_name}")
        parts = build_model(model_id, scene, args.color)
        place(parts, host_sockets[socket_name].location, turn)
        sockets[model_id] = {obj.name: obj for obj in parts if obj.name.startswith("socket_")}
        objects.extend(parts)
        if model_id in MIRRORED:
            mirrored.extend(parts)
    mirror_x(mirrored, sockets[DESK_ID]["socket_pc"].location.copy())
    for model_id, position, scale in ROOM_PLACEMENTS:
        parts = build_model(model_id, scene, args.color)
        place(parts, sk.site_to_blender(position), scale=scale)
        objects.extend(parts)
    scene.view_layers[0].update()
    view = {"camera_at": CAMERAS[args.camera]} if args.view is None else {"view": tuple(args.view)}
    path = sk.render_preview(
        args.name, objects, scene, RESOLUTION, hide=HIDDEN_PARTS, sun_from=SUN_FROM, night=args.night, **view
    )
    print(path)
    return path


if __name__ == "__main__":
    main()
