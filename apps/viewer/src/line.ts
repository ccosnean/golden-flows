import type { Index, Listed, Pull, Report } from "@golden-flows/core";
import { useLoaderData, useRouterState } from "@tanstack/react-router";
import { pullOf } from "./pull.ts";

/** What someone looks at: the main line, or what a pull request would make of it. */
export const useIndex = (): Index =>
  useLoaderData({ from: "/{-$line}", select: ({ index }) => index });

/** What the pull request changes, held against what it said it would. The main line has none. */
export const useReport = (): Report | undefined =>
  useLoaderData({ from: "/{-$line}", select: ({ report }) => report });

export const usePulls = (): readonly Pull[] =>
  useLoaderData({ from: "__root__", select: ({ pulls }) => pulls });

export const useProjects = (): readonly Listed[] =>
  useLoaderData({ from: "__root__", select: ({ projects }) => projects });

/**
 * Which page is shown. Not by matching the address: `/changes` could also be a line by that name.
 */
export function usePage(): "flows" | "changes" | "flow" | undefined {
  const id = useRouterState({ select: ({ matches }) => matches.at(-1)?.routeId });
  if (id === "/{-$line}/") return "flows";
  if (id === "/{-$line}/changes") return "changes";
  return id === "/{-$line}/flow/$feature/$name" ? "flow" : undefined;
}

/** The pull request someone looks at, if any. */
export function usePull(): Pull | undefined {
  const index = useIndex();
  const pulls = usePulls();
  const number = pullOf(index.line);
  if (number === undefined) return undefined;
  const known = pulls.find((pull) => pull.number === number);
  if (known !== undefined) return known;
  const newest = index.versions.at(-1);
  return {
    number,
    title: newest?.summary ?? `Pull request ${number}`,
    state: "open",
    updated: index.updated,
    changes: { changed: 0, new: 0, removed: 0 },
    ...(newest?.url !== undefined && { url: newest.url }),
    ...(newest?.author !== undefined && { author: newest.author }),
  };
}
