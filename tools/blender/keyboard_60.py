"""keyboard_60: teclado 60% (só o bloco principal, sem setas nem fileira F), ~0,29 x 0,10 m.

Mesmo desenho de tools/blender/keyboard_full.py (corpo em cunha paint_main na cor
padrão clara, teclas <id>_keys em cinza neutro, uma caixa por tecla, sem emissão), com
a mesma tecla, altura, origem (centro da base) e frente (barra de espaço para -Y no
Blender, +Z no site) e os mesmos scale_axes ["x"]: o site troca um formato pelo outro
sem ajuste. Este script só fixa o id e o padrão de --layout (60).

Executar: veja tools/blender/README.md.
    blender --background --factory-startup --python tools/blender/keyboard_60.py
"""

from __future__ import annotations

import os
import runpy

KEYBOARD = runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), "keyboard_full.py"))

MODEL_ID = "keyboard_60"
build, main = KEYBOARD["layout_entry"](MODEL_ID, "60")

if __name__ == "__main__":
    main()
