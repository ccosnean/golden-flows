import type { Action } from "@golden-flows/core";
import type { ReactNode } from "react";

function Icon({ children, size = 16 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      {children}
    </svg>
  );
}

export const BrandIcon = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" className="shrink-0">
    <rect x="2" y="3" width="8.5" height="14.5" rx="2.2" className="fill-ink" />
    <rect x="13.5" y="6.5" width="8.5" height="14.5" rx="2.2" className="fill-ink" />
    <circle cx="6.25" cy="13" r="2.2" className="fill-mark" />
  </svg>
);

export const SearchIcon = () => (
  <Icon>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-4-4" />
  </Icon>
);
export const ArrowIcon = () => (
  <Icon size={14}>
    <path d="M4 12h15M13 6l6 6-6 6" />
  </Icon>
);
export const BackIcon = () => (
  <Icon>
    <path d="m15 6-6 6 6 6" />
  </Icon>
);
export const NextIcon = () => (
  <Icon>
    <path d="m9 6 6 6-6 6" />
  </Icon>
);
export const CloseIcon = () => (
  <Icon size={12}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Icon>
);
const actions: Record<NonNullable<Action["type"]>, ReactNode> = {
  tap: <path d="m5 4 5.5 15 2.2-6.3L19 10.5zM13.5 13.5 19 19" />,
  type: (
    <path d="M9 5h2a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9M15 5h-2a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h2" />
  ),
  scroll: <path d="M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4" />,
  swipe: <path d="M4 12h16M8 8l-4 4 4 4M16 8l4 4-4 4" />,
  wait: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  other: <path d="M4 12h15M13 6l6 6-6 6" />,
};
/** What kind of thing the user does. */
export const ActionIcon = ({ type = "other" }: { type: Action["type"] }) => (
  <Icon size={18}>{actions[type]}</Icon>
);
export const UpIcon = () => (
  <Icon>
    <path d="m6 15 6-6 6 6" />
  </Icon>
);
export const DownIcon = () => (
  <Icon>
    <path d="m6 9 6 6 6-6" />
  </Icon>
);
export const PlayIcon = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" className="shrink-0">
    <path d="M7 4.5v15l12-7.5z" fill="currentColor" />
  </svg>
);
export const PullIcon = () => (
  <Icon>
    <circle cx="6" cy="6" r="2.5" />
    <circle cx="6" cy="18" r="2.5" />
    <circle cx="18" cy="18" r="2.5" />
    <path d="M6 8.5v7M18 15.5V10a4 4 0 0 0-4-4h-2.5M14 3.5 11.5 6 14 8.5" />
  </Icon>
);
export const OutsideIcon = () => (
  <Icon size={14}>
    <path d="M9 5H5v14h14v-4M13 5h6v6M19 5l-9 9" />
  </Icon>
);
export const CheckIcon = () => (
  <Icon size={14}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Icon>
);
export const FilterIcon = () => (
  <Icon>
    <path d="M4 6h16M7 12h10M10 18h4" />
  </Icon>
);
