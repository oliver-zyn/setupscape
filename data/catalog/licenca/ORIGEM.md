# Origem da licença da base de peças

Cópias exatas de dois arquivos da [buildcores-open-db](https://github.com/buildcores/buildcores-open-db), tiradas do mesmo commit de onde vem o catálogo. Nesse commit, a base ainda era publicada sob a Open Data Commons Attribution License (ODC-By) 1.0.

- Commit: `2ec94628fa91bcd175742da900b89d56ddcb810d` (4 de setembro de 2026, "Normalize Logitech manufacturers across setup categories")
- Obtidos em: 4 de dezembro de 2026, do clone local fixado nesse commit (`npm run fetch:opendb`), com `git cat-file blob`, sem conversão de fim de linha.
- Nada de commits mais novos foi baixado. A partir de 5 de outubro de 2026, o conteúdo novo da base passou a usar CC BY-NC-SA 4.0 (veja o `RELATORIO.md` da rodada 1).

| Arquivo | Blob git (SHA-1) | SHA-256 |
| --- | --- | --- |
| `LICENSE.txt` | `c689af831388d77e3f8e13688e6ea499aab0995b` | `d56ae0d9ee04b7b71b6e789211652c0105f0adf93d0027e10918c8572e5b714f` |
| `README.md` | `5d44d507bca6c34ae2f18d130334ab6c0456bf24` | `189bcb5435b7a6bd7d47c31202c1d2ed9ecae81cb904aa1be87cade013053845` |

Para conferir: `git hash-object data/catalog/licenca/LICENSE.txt` deve dar o blob da tabela, que é o mesmo de `git ls-tree 2ec94628fa91bcd175742da900b89d56ddcb810d LICENSE.txt` no repositório da base.

Os dois links do aviso no rodapé do site foram conferidos em 4 de dezembro de 2026 e respondem 200:

- a base no commit: https://github.com/buildcores/buildcores-open-db/tree/2ec94628fa91bcd175742da900b89d56ddcb810d
- o texto da licença: https://opendatacommons.org/licenses/by/1-0/

O `README.md` copiado cita imagens (`assets/opendb.png`, `assets/gpu.png`) que não foram copiadas: só o texto interessa como registro da licença.
