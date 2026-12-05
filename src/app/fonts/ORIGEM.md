# Origem das fontes

Os dois arquivos vêm dos pacotes do Fontsource, copiados sem mudança e renomeados. Nenhum pacote fica instalado: o site carrega os `.woff2` desta pasta com `next/font/local`, sem CDN.

| Arquivo aqui | Pacote | Versão | Arquivo no pacote | SHA-256 |
| --- | --- | --- | --- | --- |
| `archivo-latin-wdth-wght.woff2` | `@fontsource-variable/archivo` | 5.3.0 | `archivo-latin-wdth-normal.woff2` | `e3a28eade21a900c7155a247757f4b2834c07bb7ef07ad7efa55cebaac1e8f5e` |
| `martian-mono-latin-wdth-wght.woff2` | `@fontsource-variable/martian-mono` | 5.3.0 | `martian-mono-latin-wdth-normal.woff2` | `f9c1655c2c9d1ed5bb8b301a57d1169a1123ffef1a588dc50a7a487810f7d732` |

- Obtidas em 2026-12-04.
- Subconjunto latino, variáveis em peso e largura: Archivo com peso de 100 a 900 e largura de 62% a 125%; Martian Mono com peso de 100 a 800 e largura de 75% a 112,5%.
- Licença: SIL Open Font License 1.1, copiada ao lado de cada arquivo (`LICENSE-archivo.txt` e `LICENSE-martian-mono.txt`).
- Para conferir: `sha256sum src/app/fonts/*.woff2`.

## Instâncias estáticas da imagem do link

A imagem Open Graph (`src/app/s/[slug]/opengraph-image.tsx`, feita pelo `next/og`) não lê `woff2` nem aplica os eixos de fonte variável. Ela desenha com instâncias estáticas da mesma Archivo variável acima, uma por largura e peso do card (`CARD_TYPE` em `src/lib/share-card/card-style.ts`), lidas do disco pela rota. Nada é baixado em tempo de execução.

| Arquivo | Peso | Largura | Uso | SHA-256 |
| --- | --- | --- | --- | --- |
| `archivo-expanded-900.ttf` | 900 | 125% | marca e títulos | `26c0acc245e6e68eac3334868336039dd8505db31540d4a1b1b27e16ec4b13aa` |
| `archivo-semiexpanded-650.ttf` | 650 | 112,5% | rótulos em caixa alta | `5e4fc5a8f4ae9547961f1bb50956898669f54b84795a20753e3511b7d0bbe370` |
| `archivo-semicondensed-600.ttf` | 600 | 87,5% | nomes das peças | `c8a0c9193d88df6049c6e39a42956a2af1534ef4745b5c3a8cc57af90758c99e` |
| `archivo-500.ttf` | 500 | 100% | link e descrição | `64d64afc198db30fdf759130144c50c21356160031b97c9bde4e73a2c0f9f458` |

- Geradas em 2026-12-05 a partir de `archivo-latin-wdth-wght.woff2` (acima) com o instanciador do fontTools 4.60.1 (`fontTools.varLib.instancer`), pelo script `tools/fonts/archivo-instancias.py` (sem trocar a data do cabeçalho: rodar de novo gera os mesmos bytes). Mesmo subconjunto latino e mesma licença (OFL 1.1, `LICENSE-archivo.txt`).
- O canvas do card (story e feed) usa a fonte variável da página com as mesmas palavras-chave de largura (`expanded`, `semi-expanded`, `normal`, `semi-condensed`); por isso as larguras são 112,5% e 87,5%, as do canvas, e não 112% e 88% dos tokens `--stretch-wide` e `--stretch-condensed` (diferença de meio ponto).
- Para conferir: `sha256sum src/app/fonts/*.ttf`.
