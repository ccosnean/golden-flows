import { useNavigate, useRouterState } from "@tanstack/react-router";
import { type KeyboardEvent, useRef, useState } from "react";
import { textOf } from "../address.ts";
import { loadSearch } from "../data.ts";
import { focusFirst } from "../focus.ts";
import { usePage } from "../line.ts";
import { useShortcuts } from "../shortcuts.ts";
import { CloseIcon, SearchIcon } from "./icons.tsx";
import { Key } from "./key.tsx";

/** Searches the flow list, from any page. `/` moves to it. */
export function SearchBox({ searchId }: { searchId: string }) {
  const inAddress = useRouterState({
    select: ({ location }) => textOf((location.search as Record<string, unknown>)["q"]),
  });
  // It searches the list someone is at. From a flow it goes to all of them.
  const page = usePage();
  const onChanges = page === "changes";
  const onList = onChanges || page === "flows";
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  // What is typed is shown at once; the address follows.
  const [text, setText] = useState(inAddress);
  const [seen, setSeen] = useState(inAddress);
  if (seen !== inAddress) {
    setSeen(inAddress);
    setText(inAddress);
  }

  useShortcuts("Search", [
    { keys: ["/", "mod+k"], does: "Search, from any page", run: () => input.current?.select() },
    { keys: ["Enter", "ArrowDown"], does: "From the search to the first result" },
  ]);

  const search = (q: string): void => {
    setText(q);
    setSeen(q);
    void navigate({
      to: onChanges ? "/{-$line}/changes" : "/{-$line}",
      search: (before: Record<string, unknown>) => ({ ...(onList && before), q }),
      replace: onList,
      resetScroll: !onList,
    });
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      if (text === "") input.current?.blur();
      else search("");
    } else if (event.key !== "Enter" && event.key !== "ArrowDown") {
      return;
    } else if (!focusFirst()) {
      return;
    }
    event.preventDefault();
  };

  return (
    <search className="relative order-last w-full sm:order-none sm:w-auto sm:min-w-40 sm:max-w-80 sm:flex-1">
      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-quiet">
        <SearchIcon />
      </span>
      <input
        ref={input}
        type="search"
        value={text}
        aria-label="Search flows"
        aria-keyshortcuts="/"
        placeholder="Search screens, actions…"
        autoComplete="off"
        spellCheck={false}
        className="search-field h-9 w-full rounded-lg border border-line bg-well pr-9 pl-9 text-sm placeholder:text-quiet hover:border-edge"
        // The words load before the first letter is typed. If that fails, the list says so.
        onFocus={() => void loadSearch(searchId).catch(() => undefined)}
        onChange={(event) => search(event.target.value)}
        onKeyDown={onKeyDown}
      />
      {text === "" ? (
        <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-quiet">
          <Key name="/" />
        </span>
      ) : (
        <button
          type="button"
          aria-label="Clear the search"
          className="absolute inset-y-0 right-1.5 my-auto grid size-7 place-items-center rounded-md text-quiet hover:text-ink"
          onClick={() => {
            search("");
            input.current?.focus();
          }}
        >
          <CloseIcon />
        </button>
      )}
    </search>
  );
}
