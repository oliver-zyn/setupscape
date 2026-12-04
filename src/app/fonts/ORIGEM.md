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
