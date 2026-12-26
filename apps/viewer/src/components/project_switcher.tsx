import type { Listed } from "@golden-flows/core";
import { useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { projectHere } from "../data.ts";
import { focusItem, moveFocus } from "../focus.ts";
import { dateOf, plural } from "../format.ts";
import { useProjects } from "../line.ts";
import { useShortcuts } from "../shortcuts.ts";
import { CheckIcon, DownIcon } from "./icons.tsx";
import { Key } from "./key.tsx";
import { Modal } from "./modal.tsx";

/** Goes to another project of the same site. With only one there is nothing to choose. */
export function ProjectSwitcher() {
  const several = useProjects().length > 1;
  return several ? <Choice /> : null;
}

function Choice() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const show = (): void => {
    setOpen(true);
    // There may be a new one since the page was opened.
    void router.invalidate({ filter: ({ routeId }) => routeId === "__root__" });
  };
  useShortcuts("Go to", [{ keys: ["o"], does: "Another project", run: show }]);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label="Another project"
        title="Another project"
        className="control -ml-3"
        onClick={show}
      >
        <DownIcon />
        <Key name="o" />
      </button>
      {open && <ProjectList onClose={() => setOpen(false)} />}
    </>
  );
}

function ProjectList({ onClose }: { readonly onClose: () => void }) {
  const projects = useProjects();
  const here = projectHere();
  useShortcuts(
    "Projects",
    [
      { keys: ["j", "ArrowDown"], does: "Next", run: () => moveFocus("next") },
      { keys: ["k", "ArrowUp"], does: "Previous", run: () => moveFocus("previous") },
      { keys: ["Enter"], does: "Go to it" },
      { keys: ["Escape", "o"], does: "Close", run: onClose },
    ],
    { modal: true },
  );
  useEffect(() => {
    if (here !== undefined) focusItem(here);
  }, [here]);
  return (
    <Modal
      label="Projects"
      className="m-auto mt-[12vh] max-h-[70vh] w-[min(32rem,calc(100vw-2rem))] rounded-2xl border border-line bg-sheet p-3 text-ink shadow-2xl backdrop:bg-black/55"
      onClose={onClose}
    >
      <ul aria-label="Projects">
        {projects.map((project) => (
          <li key={project.id}>
            {/* Every project is a page of its own, next to this one. */}
            <a
              href={`../${project.id}/`}
              data-item={project.id}
              aria-current={project.id === here ? "true" : undefined}
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-well focus-visible:bg-well focus-visible:-outline-offset-2"
            >
              <span className="w-4 shrink-0">{project.id === here && <CheckIcon />}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{project.title}</span>
                <span className="block text-quiet text-sm">{factsOf(project)}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      <a href="../" className="mt-1 block rounded-lg px-3 py-2.5 text-quiet text-sm hover:text-ink">
        All projects
      </a>
    </Modal>
  );
}

function factsOf({ flows, pulls, updated }: Listed): string {
  if (updated === undefined) return "Nothing on its main line yet";
  const open = pulls > 0 ? `, ${plural(pulls, "open pull request")}` : "";
  return `${plural(flows, "flow")}${open}, updated ${dateOf(updated)}`;
}
