import { GROUP_OPTIONAL_SLOTS, type SLOT_GROUPS, type SlotId } from "@/lib/scene/slots";
import { ExtrasCard } from "./ExtrasCard";
import panel from "./panel.module.css";
import { PcConfig } from "./PcConfig";
import { SlotCard } from "./SlotCard";

interface GroupPanelProps {
  group: (typeof SLOT_GROUPS)[number];
  productsLoading: boolean;
}

/**
 * Um cartão por slot do grupo, e depois os opcionais dele (o tapete em
 * "Teclado e mouse"); os extras têm cartão próprio e o PC, um por peça.
 */
export function GroupPanel({ group, productsLoading }: GroupPanelProps) {
  const slots: readonly SlotId[] = [...group.slots, ...(GROUP_OPTIONAL_SLOTS[group.id] ?? [])];
  return (
    <div className={panel.cards}>
      {slots.map((slot) =>
        slot === "extra" ? (
          <ExtrasCard key={slot} productsLoading={productsLoading} />
        ) : (
          <SlotCard
            key={slot}
            slot={slot}
            groupLabel={group.label}
            productsLoading={productsLoading}
          />
        ),
      )}
      {group.id === "pc" && <PcConfig productsLoading={productsLoading} />}
    </div>
  );
}
