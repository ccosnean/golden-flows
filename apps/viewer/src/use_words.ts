import type { Index, Search } from "@golden-flows/core";
import { useEffect, useState } from "react";
import { loadSearch } from "./data.ts";

/** The words inside flows, loaded once someone searches. */
export function useWords(index: Index, wanted: boolean): { found?: Search; failed: boolean } {
  const [state, setState] = useState<{ found?: Search; failed: boolean }>({ failed: false });
  useEffect(() => {
    if (!wanted) return;
    let current = true;
    loadSearch(index.search).then(
      (found) => current && setState({ found, failed: false }),
      () => current && setState({ failed: true }),
    );
    return () => {
      current = false;
    };
  }, [index.search, wanted]);
  return state;
}
