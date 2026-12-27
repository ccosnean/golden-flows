import type { Listed } from "@golden-flows/core";
import { Link, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { projectHere } from "../data.ts";
import { focusItem, moveFocus } from "../focus.ts";
import { dateOf, plural } from "../format.ts";
import { useProjects } from "../line.ts";
import { useShortcuts } from "../shortcuts.ts";
import { BrandIcon, DownIcon } from "./icons.tsx";
import { Key } from "./key.tsx";
import { Modal } from "./modal.tsx";
import { RowTitle } from "./row_title.tsx";

interface Props {
  /** The title of the project that is shown. */
  readonly title: string;
}

/**
 * Which project this is. When there are others, settings to change, or an account to sign out of, its name
 * opens the list. Else it leads to the first page.
 */
export function ProjectSwitcher({ title }: Props) {
  const { projects, owner, account } = useProjects();
  if (projects.length > 1 || (projects.length > 0 && (owner || account !== undefined)))
    return <Choice title={title} />;
  return (
    <Link to="/{-$line}" className="flex items-center gap-2.5 rounded font-semibold">
      <BrandIcon />
      {title}
    </Link>
  );
}

function Choice({ title }: Props) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const label = useProjects().projects.length > 1 ? "Another project" : "Your account";
  const show = (): void => {
    setOpen(true);
    // There may be a new one since the page was opened.
    void router.invalidate({ filter: ({ routeId }) => routeId === "__root__" });
  };
  useShortcuts("Go to", [{ keys: ["o"], does: label, run: show }]);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        title={label}
        className="control min-w-0 font-semibold"
        onClick={show}
      >
        <BrandIcon />
        <span className="truncate">{title}</span>
        <DownIcon />
        <Key name="o" />
      </button>
      {open && <ProjectList onClose={() => setOpen(false)} />}
    </>
  );
}

function ProjectList({ onClose }: { readonly onClose: () => void }) {
  const { projects, owner, account } = useProjects();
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
              <span className="min-w-0 flex-1">
                <RowTitle current={project.id === here}>{project.title}</RowTitle>
                <span className="block text-quiet text-sm">{factsOf(project)}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-1 flex flex-wrap text-quiet text-sm">
        {/* With only one, the first page leads back here. */}
        {(owner || projects.length > 1) && (
          <a href="../" className="rounded-lg px-3 py-2.5 hover:text-ink">
            All projects
          </a>
        )}
        {owner && here !== undefined && (
          <a href="settings" className="rounded-lg px-3 py-2.5 hover:text-ink">
            Settings of this project
          </a>
        )}
        {account !== undefined && (
          <a
            href="../_auth/logout"
            title={`Signed in as ${account}`}
            className="ml-auto rounded-lg px-3 py-2.5 hover:text-ink"
          >
            Sign out
          </a>
        )}
      </p>
    </Modal>
  );
}

function factsOf({ flows, pulls, updated }: Listed): string {
  if (updated === undefined) return "Nothing on its main line yet";
  const open = pulls > 0 ? `, ${plural(pulls, "open pull request")}` : "";
  return `${plural(flows, "flow")}${open}, updated ${dateOf(updated)}`;
}
