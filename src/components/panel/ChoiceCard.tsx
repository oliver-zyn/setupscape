"use client";

import { useEffect, useId, useRef, useState, type ReactNode, type Ref } from "react";
import { Button } from "@/components/ui/Button";
import { categoryName } from "@/lib/panel/categories";
import { CATEGORIES, type CategoryId } from "@/lib/pieces/categories";
import type { PieceText } from "@/lib/pieces/describe";
import { ItemSummary, type SummarySize } from "./ItemSummary";
import panel from "./panel.module.css";

interface ChoiceCardProps {
  /** O que o cartão põe na cena: dá o título e o nome nos botões. */
  categoria: CategoryId;
  /** Título no lugar do nome da categoria ("Monitor 2"). */
  title?: string;
  /** Título só para leitores de tela, quando o grupo já tem o mesmo nome. */
  hideLabel?: boolean;
  /** A peça principal do grupo tem o nome grande; a placa de vídeo, o da lista. */
  size?: SummarySize;
  /** A peça na cena, descrita pelas opções; sem ela, o cartão vazio. */
  text: PieceText | undefined;
  /** Texto do cartão sem peça. */
  emptyText?: string;
  /** "Adicionar": põe a peça padrão, que as opções do cartão ajustam. */
  onAdd: () => void;
  onRemove: () => void;
  /** Texto visível do botão de remover ("Remover segundo monitor"). */
  removeLabel?: string;
  /** Aviso ao lado de "Remover", ligado ao botão. */
  removeNotice?: string | null;
  /** Aviso sobre o cartão inteiro, abaixo do resumo e lido junto com o título. */
  cardNotice?: string | null;
  /** O cartão, para quem precisa pôr o foco nele depois de criá-lo. */
  sectionRef?: Ref<HTMLElement>;
  /** Nível do título: `h4` dentro de uma seção do grupo (o interior do PC). */
  headingLevel?: "h3" | "h4";
  /** As opções da peça na cena (formato, tamanho, cor). */
  children?: ReactNode;
}

/**
 * Um lugar de peça única no detalhe do grupo: título, o nome da peça em
 * português com as características, adicionar ou remover e, embaixo, as
 * opções dela. "Adicionar" põe a peça padrão; o botão vira "Remover" (e o
 * contrário), e o foco fica nele.
 */
export function ChoiceCard({
  categoria,
  title = CATEGORIES[categoria].label,
  hideLabel = false,
  size = "lead",
  text,
  emptyText = "Nenhuma peça escolhida.",
  onAdd,
  onRemove,
  removeLabel,
  removeNotice = null,
  cardNotice = null,
  sectionRef,
  headingLevel: Heading = "h3",
  children,
}: ChoiceCardProps) {
  const headingId = useId();
  const noticeId = useId();
  const cardNoticeId = useId();
  const actionsRef = useRef<HTMLDivElement>(null);
  const [focusRequest, setFocusRequest] = useState<object | null>(null);
  const name = categoryName(categoria);

  // O botão trocou de nome (e de elemento): o foco vai para o novo, depois que o React o põe na página.
  useEffect(() => {
    if (focusRequest) actionsRef.current?.querySelector("button")?.focus();
  }, [focusRequest]);

  function act(apply: () => void) {
    apply();
    setFocusRequest({});
  }

  return (
    <section
      ref={sectionRef}
      className={panel.card}
      aria-labelledby={headingId}
      aria-describedby={cardNotice ? cardNoticeId : undefined}
    >
      <Heading id={headingId} className={hideLabel ? "visually-hidden" : panel.cardTitle}>
        {title}
      </Heading>
      {text === undefined ? <p className={panel.muted}>{emptyText}</p> : <ItemSummary text={text} size={size} />}
      {cardNotice && (
        <p id={cardNoticeId} className={panel.notice}>
          {cardNotice}
        </p>
      )}
      <div ref={actionsRef} className={panel.actions}>
        {text === undefined ? (
          <Button variant="secondary" onClick={() => act(onAdd)}>
            Adicionar
            <span className="visually-hidden"> {name}</span>
          </Button>
        ) : (
          <Button
            variant="ghost"
            aria-describedby={removeNotice ? noticeId : undefined}
            onClick={() => act(onRemove)}
          >
            {removeLabel ?? (
              <>
                Remover
                <span className="visually-hidden"> {name}</span>
              </>
            )}
          </Button>
        )}
      </div>
      {text !== undefined && removeNotice && (
        <p id={noticeId} className={panel.notice}>
          {removeNotice}
        </p>
      )}
      {children}
    </section>
  );
}
