# Backlog

Status: `todo`, `doing`, `done`, `blocked`. O orquestrador cria, reordena e atualiza as linhas (com tarefas em paralelo, os subagentes devolvem a nota e o orquestrador escreve aqui, para que duas tarefas nunca editem o mesmo arquivo). Dependências entre parênteses.

Contratos fixos: formato do `public/models/manifest.json` e posições dos slots da mesa estão no `STYLE_KIT.md`, seção "Contrato com o site". Só o `blender-modeler` escreve no manifesto; o site só lê.

| ID | Tarefa | Responsável | Status | Notas |
| --- | --- | --- | --- | --- |
| T00 | Testar a conexão com o Blender pelo MCP | blender-modeler | done | Blender 5.3, exportador glTF e Draco disponíveis, EEVEE e Cycles |
| T01 | Criar o projeto Next.js + TypeScript estrito, R3F, drei, Zustand, Zod, Vitest, ESLint, `.env.example`, todas as dependências previstas e scripts `lint`, `typecheck`, `test` | frontend-dev | done | Base Next.js 16.5 (App Router, src/), TS estrito, R3F/drei/Zustand/Zod, Vitest, ESLint, `.env.example` e rodapé com atribuição |
| T02 | Schema Zod da cena (versão, quarto, mesa, itens por slot) e testes | frontend-dev | done | `parseScene` com erros curtos em pt-BR, objetos estritos, um item por slot (extra até 3, máx. 8 itens); 114 testes |
| T08 | Importar a buildcores-open-db para JSON do catálogo (com itens manuais para extras), atribuição e script de seed; testes de importação | frontend-dev | done | Commit fixo ODC-By `2ec9462`; 17.426 peças + 7 manuais, 5,5 MB; download só de `open-db/` e `LICENSE.txt`, árvore conferida; overrides e manual editáveis; 292 testes |
| T03 | Cena 3D: quarto, mesa, 5 slots clicáveis, luz suave | frontend-dev | done | Quarto em canto (chão 4x4, paredes de 2,8 m), mesa provisória, luz hemisférica + sol com sombra 1024, marcadores com rótulos acessíveis, error boundary, cena separada da camada de edição; caixas genéricas movidas para a T11 |
| T09 | Interfaces `CatalogRepository`, `SetupRepository` e `MailSender` com adaptadores em arquivo | frontend-dev | doing | (T02, T08) |
| T04 | Dois ângulos fixos de câmera (frontal e 3/4) com botão para alternar | frontend-dev | done | Vistas tipadas, transição de 350 ms (corte com movimento reduzido), controle acessível "Frente / 3/4", testes de enquadramento em 5 formatos de tela |
| T07 | Carregador de GLB pelo `manifest.json`, com cor (`paint_main`), escala por eixo e partes `part_`; fallback para caixa | frontend-dev | done | Manifesto validado no servidor e passado por props; `ModelInstance` com clone por instância, Suspense e error boundary por modelo; Draco local em `/draco/`; mesa do `desk_120` e quarto `room_basic` quando existir |
| T10 | Estado da cena (Zustand) e painel de slots: clicar no slot, buscar e escolher item do catálogo | frontend-dev | todo | (T04, T09) Extras por superfície: no máximo um na mesa (luminária, headset), um no chão (planta) e um na parede (pôster); o painel desabilita o que não cabe |
| T20 | Painel de configuração do PC: CPU, GPU, RAM, armazenamento, fonte e cor do gabinete | frontend-dev | todo | (T10) |
| T11 | Montar a cena a partir das peças escolhidas e dos modelos (com fallback para caixa genérica na cor da categoria), com testes da montagem | frontend-dev | todo | (T07, T10) Subir o rótulo do monitor (`MARKER_STYLES.monitor.labelHeight`) acima do topo do monitor (~1,22 m); pôster afastado da parede metade da profundidade; gabinete + GPU espelhados juntos (`scale.x = -1`) para o vidro ficar virado para a câmera 3/4; GPU girada -90° em Y no `socket_gpu`, sem herdar a escala do gabinete; vidro sem `castShadow`; materiais fora do `paint_main` são compartilhados (clonar antes de mudar); retentar GLB com falha com `useGLTF.clear` no boundary |
| T12 | Lista das peças escolhidas, sem preços nem links | frontend-dev | todo | (T20) |
| T13 | Salvar setup, link público `/s/[slug]` somente leitura, botão "montar o meu" que copia, expiração de 7 dias sem conta | frontend-dev | todo | (T09, T11) Limitar o tamanho do corpo e do arquivo (~16 KB) antes do `JSON.parse`; garantir que `public/models/manifest.json` e `data/catalog` entram no build de produção (`outputFileTracingIncludes`) |
| T14 | Login por link mágico (adaptador de desenvolvimento) e dono do setup; com conta o link não expira | frontend-dev | todo | (T13) |
| T15 | Card de imagem (captura do canvas) em formato story e feed, e imagem Open Graph | frontend-dev | todo | (T11, T13) |
| T17 | Visual minimalista do site (tipografia, painéis, rodapé com atribuição ODC-By) | frontend-dev | todo | (T12) |
| T05 | Kit de estilo (`style_kit.py`) e modelo da mesa `desk_120` | blender-modeler | done | Kit com paleta, materiais, export Draco com conferência antes de publicar; mesa com 156 triângulos, 3,6 KB, 6 sockets |
| T06 | Modelos do piloto: `monitor_27_flat`, `keyboard_full`, `pc_case_mid`, `chair_gaming` | blender-modeler | done | 140 a 1.596 triângulos, até 18 KB cada; prévia do conjunto coerente. Vidro do gabinete ainda opaco (ver T16) |
| T16 | Kit: parser e execução comuns, material de vidro translúcido; refazer `pc_case_mid` com lateral aberta, vidro translúcido e lateral sólida; modelos `gpu_2fan` e `gpu_3fan` | blender-modeler | done | Kit com `ModelSpec`/`run` e trava de variante; gabinete 312 triângulos; GPUs 898 e 1.264; monitor com escala x e y; prévias do conjunto escura e clara |
| T21 | Modelos `mouse_basic`, `headset_basic` e `lamp_desk` | blender-modeler | doing | (T16) |
| T22 | Modelos `room_basic`, `plant_small` e `poster_frame` | blender-modeler | todo | (T21, T03) Medidas do quarto iguais às constantes da cena |
| T23 | Ajustes do catálogo (re-revisão da T08): variantes de cor em GPU e monitor, regex de UUID única, data da troca de licença por constante, exports sem uso, `cwd` desnecessário no git, teste do manifesto usando o schema da T07, faixa de escala única entre catálogo e site, `ModelParams` derivado de `Params3d`, alias de `server-only` no Vitest | frontend-dev | todo | (T07, T08) |
| T18 | Testes de ponta a ponta do fluxo principal (Playwright), se sobrar tempo | tester | todo | (T14) |
| T19 | README, `RELATORIO.md` e revisão final do reviewer sobre o projeto inteiro | orquestrador | todo | Última tarefa |
