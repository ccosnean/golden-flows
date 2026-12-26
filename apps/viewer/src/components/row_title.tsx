import type { ReactNode } from "react";
import { CheckIcon } from "./icons.tsx";

/** The first line of a row to choose. The one that is shown now has a check after it. */
export function RowTitle({
  current,
  children,
}: {
  readonly current: boolean;
  readonly children: ReactNode;
}) {
  return (
    <span className="flex items-center gap-2 font-medium">
      <span className="truncate">{children}</span>
      {current && <CheckIcon />}
    </span>
  );
}
