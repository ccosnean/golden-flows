import { Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Help } from "./components/help.tsx";
import { BrandIcon } from "./components/icons.tsx";
import { Key } from "./components/key.tsx";
import { ProjectSwitcher } from "./components/project_switcher.tsx";
import { SearchBox } from "./components/search_box.tsx";
import { Switcher } from "./components/switcher.tsx";
import { dateOf } from "./format.ts";
import { useIndex, usePage } from "./line.ts";
import {
  activeGroups,
  onShortcutKey,
  releaseAfterClick,
  type ShortcutGroup,
  useShortcuts,
} from "./shortcuts.ts";

/** What is on every page: the project, the search and how recent the flows are. */
export function Shell() {
  const index = useIndex();
  const loading = useRouterState({ select: (state) => state.isLoading });
  const newest = index.versions.at(-1);
  const [help, setHelp] = useState<readonly ShortcutGroup[]>();
  const toggleHelp = (): void => setHelp(help === undefined ? activeGroups() : undefined);
  useShortcuts("Everywhere", [{ keys: ["?"], does: "Show these shortcuts", run: toggleHelp }], {
    always: true,
  });
  useEffect(() => {
    const clicks = ["pointerdown", "keydown", "click", "change"];
    // Before anything else sees them, so nothing can keep them from being noticed.
    for (const type of clicks) addEventListener(type, releaseAfterClick, { capture: true });
    addEventListener("keydown", onShortcutKey);
    return () => {
      for (const type of clicks) removeEventListener(type, releaseAfterClick, { capture: true });
      removeEventListener("keydown", onShortcutKey);
    };
  }, []);
  return (
    <div className="flex min-h-dvh flex-col">
      <button
        type="button"
        className="control sr-only z-20 focus:not-sr-only focus:absolute focus:m-2"
        onClick={() => document.getElementById("main")?.focus()}
      >
        Skip to the flows
      </button>
      <header className="sticky top-0 z-10 border-line border-b bg-sheet">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2.5 sm:px-6">
          <Link to="/{-$line}" className="flex items-center gap-2.5 rounded font-semibold">
            <BrandIcon />
            {index.project.title}
          </Link>
          <ProjectSwitcher />
          <Tabs />
          <SearchBox searchId={index.search} />
          <div className="ml-auto flex min-w-0 items-center gap-4 max-sm:order-last max-sm:ml-0 max-sm:w-full">
            {index.line === "main" && newest && (
              <p className="hidden whitespace-nowrap text-quiet text-sm xl:block">
                <span className="text-ink">{newest.label}</span>, {dateOf(newest.date)}
              </p>
            )}
            <Switcher />
          </div>
          <button
            type="button"
            className="hidden items-center gap-2 rounded text-quiet text-sm hover:text-ink pointer-fine:flex"
            aria-label="Shortcuts"
            title="Shortcuts"
            onClick={toggleHelp}
          >
            <span className="hidden xl:inline">Shortcuts</span> <Key name="?" />
          </button>
        </div>
      </header>
      <main id="main" tabIndex={-1} aria-busy={loading} className="flex-1 outline-none">
        <Outlet />
      </main>
      {help !== undefined && <Help groups={help} onClose={() => setHelp(undefined)} />}
    </div>
  );
}

/** The two ways to look at a line: everything in it, or what is different. */
function Tabs() {
  const present = useIndex().flows.filter((flow) => !flow.removed).length;
  const page = usePage();
  const navigate = useNavigate();
  const onChanges = page === "changes";
  const onFlows = page === "flows";
  useShortcuts("Go to", [
    {
      keys: ["w"],
      does: onChanges ? "All flows" : "What changed",
      run: () => void navigate({ to: onChanges ? "/{-$line}" : "/{-$line}/changes" }),
    },
  ]);
  const look = (on: boolean): string =>
    `whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm ${on ? "bg-well font-medium" : "text-quiet hover:text-ink"}`;
  return (
    <nav aria-label="Pages" className="flex items-center gap-1">
      <Link
        to="/{-$line}"
        activeOptions={{ exact: true }}
        aria-current={onFlows ? "page" : undefined}
        className={look(onFlows)}
      >
        Flows <span className="font-normal text-quiet tabular-nums">{present}</span>
      </Link>
      <Link
        to="/{-$line}/changes"
        aria-current={onChanges ? "page" : undefined}
        className={look(onChanges)}
      >
        What changed
      </Link>
    </nav>
  );
}
