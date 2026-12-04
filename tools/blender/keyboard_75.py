"""keyboard_75: teclado 75% (fileira F compacta, setas e a coluna da direita), ~0,32 x 0,126 m.

Mesmo desenho de tools/blender/keyboard_full.py (corpo em cunha paint_main na cor
padrão clara, teclas <id>_keys em cinza neutro, uma caixa por tecla, sem emissão), com
a mesma tecla, altura, origem (centro da base) e frente (barra de espaço para -Y no
Blender, +Z no site) e os mesmos scale_axes ["x"]: o site troca um formato pelo outro
sem ajuste. Este script só fixa o id e o padrão de --layout (75).

Executar: veja tools/blender/README.md.
    blender --background --factory-startup --python tools/blender/keyboard_75.py
"""

from __future__ import annotations

import os
import runpy

KEYBOARD = runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), "keyboard_full.py"))

MODEL_ID = "keyboard_75"
build, main = KEYBOARD["layout_entry"](MODEL_ID, "75")

if __name__ == "__main__":
    main()
