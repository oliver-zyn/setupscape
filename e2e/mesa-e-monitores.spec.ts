import { test } from "./fixtures";

// Fluxos que dependem da T35 (mesas no site) e da T38 (segundo monitor e
// retrato), ainda em andamento: os passos ficam descritos para completar depois.
test.describe("mesa e monitores", () => {
  test.fixme("troca o modelo da mesa e as peças continuam sobre o tampo", async () => {
    // 1. Abrir "/" e esperar a cena desenhada (waitForSceneDrawn).
    // 2. Escolher monitor, teclado e mouse, gabinete e um extra de mesa (pickProduct).
    // 3. No painel "Cores do quarto", região "Mesa", grupo "Modelo": marcar cada radio
    //    ("140 × 70 cm", "160 × 70 cm", "120 × 60 cm com gaveteiro", "Em L (160 cm, braço à esquerda)").
    // 4. A cada troca: o radio fica marcado, os marcadores de slot cheio continuam com as
    //    mesmas peças (filledMarkerNames) e o canvas redesenha (canvasStats muda).
    // 5. Trocar a cor da estrutura ("Preta") e conferir aria-pressed.
    // 6. Salvar e compartilhar: o /s abre com a mesma mesa (lista de peças ou descrição da mesa)
    //    e "Montar o meu" volta com o mesmo radio marcado.
  });

  test.fixme("adiciona um segundo monitor e põe um em retrato", async () => {
    // 1. Abrir "/" e escolher um monitor pelo marcador "Adicionar monitor".
    // 2. Clicar no botão "Adicionar segundo monitor" (T38) e escolher outro monitor.
    // 3. Mudar a orientação de um deles para retrato e o outro manter paisagem.
    // 4. Conferir o marcador "Monitor: ..." com os dois nomes e a cena redesenhada.
    // 5. Salvar: no /s a lista de peças mostra os dois monitores; "Montar o meu" mantém a
    //    orientação de cada um.
    // 6. Abrir /s/Vitrine002 (cena versão 1 com 2× LG 27GN950-B) e conferir que abre igual,
    //    pela migração da versão 1 para a 2.
  });
});
