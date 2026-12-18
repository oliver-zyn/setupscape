"""desk_160_drawers: mesa de 1,60 x 0,70 m sobre dois gaveteiros altos, um sob cada ponta
do tampo, sem pernas nem travessas.

Mesmo tampo de tools/blender/desk_120.py (<id>_wood com chanfro leve, a 0,75 m) e os
encaixes da desk_160. Cada gaveteiro tem 0,38 x 0,58 m, fica a 3 cm da borda do lado e a
4 cm da de trás (x de 0,39 a 0,77 de cada lado do meio, z de -0,31 a 0,27 relativos à
origem, no site), com cinco gavetas de alturas parecidas, rodapé recuado e o puxador
cavado na borda de cima de cada frente; caixa e frentes em paint_main (a cor da mesa).
Origem no centro da base do tampo e scale_axes ["x", "z"]. O contrato (posição no site,
encaixes, espaços livres) está no STYLE_KIT.md, "Rodada 2: contrato das mesas". Este
script só fixa o id.

Executar: veja tools/blender/README.md.
    blender --background --factory-startup --python tools/blender/desk_160_drawers.py
"""

from __future__ import annotations

import os
import runpy

DESK = runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), "desk_120.py"))

MODEL_ID = "desk_160_drawers"
build, main = DESK["desk_entry"](MODEL_ID)

if __name__ == "__main__":
    main()
