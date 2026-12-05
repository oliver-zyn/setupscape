"""Gera as instâncias estáticas da Archivo que a imagem do link usa.

O `next/og` não lê woff2 nem aplica os eixos de fonte variável: a imagem do
link (`src/app/s/[slug]/opengraph-image.tsx`) desenha com estas instâncias da
mesma Archivo variável do site, uma por largura e peso do card
(`CARD_TYPE` em `src/lib/share-card/card-style.ts`).

Uso (fontTools 4.60.1 e brotli, num ambiente à parte):
    python -m venv .venv-fontes
    .venv-fontes/Scripts/pip install fonttools==4.60.1 brotli
    .venv-fontes/Scripts/python tools/fonts/archivo-instancias.py

Lê src/app/fonts/archivo-latin-wdth-wght.woff2 e grava os .ttf ao lado.
"""
import pathlib

from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

FONTS = pathlib.Path(__file__).resolve().parents[2] / "src" / "app" / "fonts"
SOURCE = FONTS / "archivo-latin-wdth-wght.woff2"

# Arquivo, peso e largura (%), as mesmas palavras-chave do canvas:
# expanded 125, semi-expanded 112,5, normal 100, semi-condensed 87,5.
INSTANCES = [
    ("archivo-expanded-900.ttf", 900, 125),
    ("archivo-semiexpanded-650.ttf", 650, 112.5),
    ("archivo-semicondensed-600.ttf", 600, 87.5),
    ("archivo-500.ttf", 500, 100),
]

for name, weight, width in INSTANCES:
    # Sem trocar a data do cabeçalho: o mesmo comando gera os mesmos bytes.
    font = TTFont(SOURCE, recalcTimestamp=False)
    instance = instantiateVariableFont(font, {"wght": weight, "wdth": width}, updateFontNames=False)
    instance.flavor = None
    instance.save(FONTS / name)
    print(FONTS / name)
