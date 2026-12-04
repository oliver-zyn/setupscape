# Backlog

Status: `todo`, `doing`, `done`, `blocked`. O orquestrador cria, reordena e atualiza as linhas (com tarefas em paralelo, os subagentes devolvem a nota e o orquestrador escreve aqui, para que duas tarefas nunca editem o mesmo arquivo). Dependências entre parênteses.

Contratos fixos: formato do `public/models/manifest.json` e posições dos slots da mesa estão no `STYLE_KIT.md`, seção "Contrato com o site". Só o `blender-modeler` escreve no manifesto; o site só lê.

| ID | Tarefa | Responsável | Status | Notas |
| --- | --- | --- | --- | --- |
| T00 | Testar a conexão com o Blender pelo MCP | blender-modeler | done | Blender 5.3, exportador glTF e Draco disponíveis, EEVEE e Cycles |
| T01 | Criar o projeto Next.js + TypeScript estrito, R3F, drei, Zustand, Zod, Vitest, ESLint, `.env.example`, todas as dependências previstas e scripts `lint`, `typecheck`, `test` | frontend-dev | done | Base Next.js 16.5 (App Router, src/), TS estrito, R3F/drei/Zustand/Zod, Vitest, ESLint, `.env.example` e rodapé com atribuição |
| T02 | Schema Zod da cena (versão, quarto, mesa, itens por slot) e testes | frontend-dev | done | `parseScene` com erros curtos em pt-BR, objetos estritos, um item por slot (extra até 3, máx. 8 itens); 114 testes |
| T08 | Importar a buildcores-open-db para JSON do catálogo (com itens manuais para cadeira, mesa e extras), atribuição e script de seed; testes de importação | frontend-dev | doing | (T01) Registrar cobertura (quantas CPUs e GPUs) no relatório |
| T03 | Cena 3D: quarto, mesa, 5 slots clicáveis, caixas genéricas por categoria, luz suave | frontend-dev | doing | (T02) |
| T09 | Interfaces `CatalogRepository`, `SetupRepository` e `MailSender` com adaptadores em arquivo | frontend-dev | todo | (T02, T08) |
| T04 | Dois ângulos fixos de câmera (frontal e 3/4) com botão para alternar | frontend-dev | todo | (T03) |
| T07 | Carregador de GLB pelo `manifest.json`, com cor (`paint_main`), escala por eixo e partes `part_`; fallback para caixa | frontend-dev | todo | (T03) Não depende dos modelos: usa o contrato do manifesto |
| T10 | Estado da cena (Zustand) e painel de slots: clicar no slot, buscar e escolher item do catálogo | frontend-dev | todo | (T04, T09) |
| T20 | Painel de configuração do PC: CPU, GPU, RAM, armazenamento, fonte e cor do gabinete | frontend-dev | todo | (T10) |
| T11 | Montar a cena a partir das peças escolhidas e dos modelos (com fallback para caixa), com testes da montagem | frontend-dev | todo | (T07, T10) |
| T12 | Lista das peças escolhidas, sem preços nem links | frontend-dev | todo | (T20) |
| T13 | Salvar setup, link público `/s/[slug]` somente leitura, botão "montar o meu" que copia, expiração de 7 dias sem conta | frontend-dev | todo | (T09, T11) Limitar o tamanho do corpo e do arquivo (~16 KB) antes do `JSON.parse` |
| T14 | Login por link mágico (adaptador de desenvolvimento) e dono do setup; com conta o link não expira | frontend-dev | todo | (T13) |
| T15 | Card de imagem (captura do canvas) em formato story e feed, e imagem Open Graph | frontend-dev | todo | (T11, T13) |
| T17 | Visual minimalista do site (tipografia, painéis, rodapé com atribuição ODC-By) | frontend-dev | todo | (T12) |
| T05 | Kit de estilo (`style_kit.py`) e modelo da mesa `desk_120` | blender-modeler | done | Kit com paleta, materiais, export Draco com conferência antes de publicar; mesa com 156 triângulos, 3,6 KB, 6 sockets |
| T06 | Modelos do piloto: `monitor_27_flat`, `keyboard_full`, `pc_case_mid`, `chair_gaming` | blender-modeler | done | 140 a 1.596 triângulos, até 18 KB cada; prévia do conjunto coerente. Vidro do gabinete ainda opaco (ver T16) |
| T16 | Modelos extras: GPU (2 e 3 coolers), mouse, headset, luminária, quarto básico; refazer o vidro do `pc_case_mid` translúcido com interior visível e `part_side_panel` | blender-modeler | todo | (T06) Revisão da T06: cor do vidro na paleta, orientação do `socket_gpu` documentada, variante sem `--id` não pode sobrescrever o modelo-base, parser e execução comuns no kit, prévia do conjunto também em cor clara |
| T18 | Testes de ponta a ponta do fluxo principal (Playwright), se sobrar tempo | tester | todo | (T14) |
| T19 | README, `RELATORIO.md` e revisão final do reviewer sobre o projeto inteiro | orquestrador | todo | Última tarefa |
