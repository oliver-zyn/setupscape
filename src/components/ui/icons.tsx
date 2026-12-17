import type { ReactNode } from "react";

/** O tamanho de partida, o mesmo do `--icon-size` (20 px): quem usa pode mudar no CSS. */
const ICON_SIZE = 20;

/**
 * Os ícones da interface, de traço, na cor do texto (`currentColor`) e
 * sempre decorativos: o nome vem do texto ou do `aria-label` de quem usa.
 */
function Icon({ children, weight = 1.7 }: { children: ReactNode; weight?: number }) {
  return (
    <svg
      width={ICON_SIZE}
      height={ICON_SIZE}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export function GridIcon() {
  return (
    <Icon>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.6" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.6" />
    </Icon>
  );
}

export function EyeIcon() {
  return (
    <Icon>
      <path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="3" />
    </Icon>
  );
}

export function GearIcon() {
  return (
    <Icon weight={1.6}>
      <path d="M12.2 2.5h-.4a1.8 1.8 0 0 0-1.8 1.8v.2a1.8 1.8 0 0 1-.9 1.5l-.4.2a1.8 1.8 0 0 1-1.8 0l-.1-.1a1.8 1.8 0 0 0-2.5.7l-.2.3a1.8 1.8 0 0 0 .7 2.5l.1.1a1.8 1.8 0 0 1 .9 1.5v.5a1.8 1.8 0 0 1-.9 1.6l-.1.1a1.8 1.8 0 0 0-.7 2.5l.2.3a1.8 1.8 0 0 0 2.5.7l.1-.1a1.8 1.8 0 0 1 1.8 0l.4.2a1.8 1.8 0 0 1 .9 1.6v.2a1.8 1.8 0 0 0 1.8 1.8h.4a1.8 1.8 0 0 0 1.8-1.8v-.2a1.8 1.8 0 0 1 .9-1.6l.4-.2a1.8 1.8 0 0 1 1.8 0l.1.1a1.8 1.8 0 0 0 2.5-.7l.2-.3a1.8 1.8 0 0 0-.7-2.5l-.1-.1a1.8 1.8 0 0 1-.9-1.6v-.5a1.8 1.8 0 0 1 .9-1.5l.1-.1a1.8 1.8 0 0 0 .7-2.5l-.2-.3a1.8 1.8 0 0 0-2.5-.7l-.1.1a1.8 1.8 0 0 1-1.8 0l-.4-.2a1.8 1.8 0 0 1-.9-1.5v-.2a1.8 1.8 0 0 0-1.8-1.8z" />
      <circle cx="12" cy="12" r="3" />
    </Icon>
  );
}

export function SunIcon() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
    </Icon>
  );
}

export function MoonIcon() {
  return (
    <Icon>
      <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
    </Icon>
  );
}

export function UserIcon() {
  return (
    <Icon>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
    </Icon>
  );
}

export function TrashIcon() {
  return (
    <Icon>
      <path d="M4 6.5h16M9.5 6.5V4.5h5v2M6 6.5l1 13.5h10l1-13.5M10 10.5v6M14 10.5v6" />
    </Icon>
  );
}

export function PlusIcon() {
  return (
    <Icon weight={1.9}>
      <path d="M12 5v14M5 12h14" />
    </Icon>
  );
}

export function CheckIcon() {
  return (
    <Icon weight={3}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </Icon>
  );
}

export function CloseIcon() {
  return (
    <Icon weight={1.9}>
      <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
    </Icon>
  );
}

export function ChevronRightIcon() {
  return (
    <Icon weight={1.9}>
      <path d="M9 5.5l6.5 6.5L9 18.5" />
    </Icon>
  );
}

export function ExitIcon() {
  return (
    <Icon>
      <path d="M9.5 20.5H5.5a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2h4M16 16.5l4.5-4.5L16 7.5M20.5 12H9.5" />
    </Icon>
  );
}

export function PencilIcon() {
  return (
    <Icon>
      <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />
    </Icon>
  );
}

export function DeskIcon() {
  return (
    <Icon>
      <path d="M2.5 8.5h19M4 8.5l1.5-3h13l1.5 3M5 8.5V20M19 8.5V20M5 13h14" />
    </Icon>
  );
}

export function PcIcon() {
  return (
    <Icon>
      <rect x="6.5" y="2.5" width="11" height="19" rx="2" />
      <circle cx="12" cy="14.5" r="2.8" />
      <path d="M9.5 6h5" />
    </Icon>
  );
}

export function MonitorIcon() {
  return (
    <Icon>
      <rect x="2.5" y="3.5" width="19" height="13" rx="2" />
      <path d="M12 16.5V20M8 20.5h8" />
    </Icon>
  );
}

export function PeripheralsIcon() {
  return (
    <Icon>
      <rect x="1.5" y="9" width="14.5" height="9" rx="1.8" />
      <path d="M4.5 12h.01M7.5 12h.01M10.5 12h.01M13 12h.01M5 15h8" />
      <rect x="18" y="8" width="4.5" height="9" rx="2.25" />
      <path d="M20.25 8v3" />
    </Icon>
  );
}

export function ChairIcon() {
  return (
    <Icon>
      <path d="M8 2.5h8l-.5 9.5H8.5z" />
      <path d="M6 12h12l-1 3H7z" />
      <path d="M12 15v4M7.5 21.5 12 19l4.5 2.5" />
    </Icon>
  );
}

export function RoomIcon() {
  return (
    <Icon>
      <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.1v.1h5v-.1c0-.8.4-1.6 1.1-2.1A6 6 0 0 0 12 3z" />
    </Icon>
  );
}

export function DecorIcon() {
  return (
    <Icon>
      <path d="M6.5 14h11l-1.3 7H7.8z" />
      <path d="M12 14V8.5M12 10c0-3.3 2.2-5.5 5.5-5.5 0 3.3-2.2 5.5-5.5 5.5zM12 12c0-2.8-1.9-4.8-4.8-4.8 0 2.8 1.9 4.8 4.8 4.8z" />
    </Icon>
  );
}
