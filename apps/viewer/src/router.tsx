import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  notFound,
  Outlet,
} from "@tanstack/react-router";
import { parseQuery, textOf, writeQuery } from "./address.ts";
import { Failed, Loading, NotFound } from "./components/states.tsx";
import { loadIndex, loadProjects, loadPulls, loadReport } from "./data.ts";
import { filtersFrom, queryOf } from "./filters.ts";
import { ChangesPage } from "./pages/changes.tsx";
import { type ChangesQuery, loadChanges } from "./pages/changes_data.ts";
import { FlowPage } from "./pages/flow.tsx";
import { compareViews, type FlowQuery, loadFlowPage } from "./pages/flow_data.ts";
import { FlowsPage } from "./pages/flows.tsx";
import { pullOf } from "./pull.ts";
import { Shell } from "./shell.tsx";

const rootRoute = createRootRoute({
  loader: async () => {
    const [pulls, projects] = await Promise.all([loadPulls(), loadProjects()]);
    return { pulls, projects };
  },
  component: Outlet,
  pendingComponent: Loading,
  errorComponent: Failed,
  notFoundComponent: NotFound,
});

/**
 * Every address starts with the line it is about: nothing for main, `pull-<number>` for a pull
 * request. A link goes on in the same line unless it names another, so no link can lose it.
 */
const lineRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/{-$line}",
  loader: async ({ params: { line } }) => {
    const pull = line === undefined ? undefined : pullOf(line);
    if (line !== undefined && pull === undefined) throw notFound();
    const [index, report] = await Promise.all([loadIndex(line), loadReport(pull)]);
    return { index, report };
  },
  component: Shell,
});

const flowsRoute = createRoute({
  getParentRoute: () => lineRoute,
  path: "/",
  validateSearch: (query: Record<string, unknown>) => queryOf(filtersFrom(query)),
  component: FlowsPage,
});

const changesRoute = createRoute({
  getParentRoute: () => lineRoute,
  path: "/changes",
  validateSearch: (query: Record<string, unknown>): ChangesQuery => ({
    ...queryOf({ ...filtersFrom(query), removed: false }),
    ...texts(query, ["from", "to"]),
    ...oneOf(query, "show", ["changed", "new", "removed", "unexpected"]),
  }),
  loaderDeps: ({ search: { from, to } }) => ({ ...(from && { from }), ...(to && { to }) }),
  loader: async ({ deps, parentMatchPromise }) => {
    const index = (await parentMatchPromise).loaderData?.index;
    return index && loadChanges(index, deps);
  },
  component: ChangesPage,
});

const flowRoute = createRoute({
  getParentRoute: () => lineRoute,
  path: "/flow/$feature/$name",
  validateSearch: (query: Record<string, unknown>): FlowQuery => {
    const step = /^[1-9]\d{0,3}$/.exec(textOf(query["step"]))?.[0];
    return {
      ...texts(query, ["version", "variant", "with"]),
      ...oneOf(query, "compare", compareViews),
      ...oneOf(query, "same", ["yes"]),
      ...(step && { step }),
    };
  },
  // Going to another step, or comparing in another way, loads nothing.
  loaderDeps: ({ search }) => texts(search, ["version", "variant", "with"]),
  loader: async ({ params, deps, parentMatchPromise }) => {
    const index = (await parentMatchPromise).loaderData?.index;
    if (index === undefined) return undefined;
    return loadFlowPage(index, `${params.feature}/${params.name}`, deps);
  },
  component: FlowPage,
});

/** The ones of `names` that an address has. */
function texts<K extends string>(
  query: Readonly<Partial<Record<K, unknown>>>,
  names: readonly K[],
): Partial<Record<K, string>> {
  const found = names.map((name) => [name, textOf(query[name])]);
  return Object.fromEntries(found.filter(([, value]) => value !== "")) as Partial<
    Record<K, string>
  >;
}

/** Something an address can only have certain values for. Any other is as if it weren't there. */
function oneOf<K extends string, const T extends string>(
  query: Record<string, unknown>,
  name: K,
  values: readonly T[],
): Partial<Record<K, T>> {
  const value = values.find((one) => one === textOf(query[name]));
  return (value === undefined ? {} : { [name]: value }) as Partial<Record<K, T>>;
}

export const router = createRouter({
  routeTree: rootRoute.addChildren([lineRoute.addChildren([flowsRoute, changesRoute, flowRoute])]),
  // The part after # needs nothing from the server, so the site works wherever its files are put.
  history: createHashHistory(),
  parseSearch: parseQuery,
  stringifySearch: writeQuery,
  scrollRestoration: true,
  defaultPreload: "intent",
  defaultStaleTime: Number.POSITIVE_INFINITY,
  defaultPreloadStaleTime: Number.POSITIVE_INFINITY,
  defaultPendingComponent: Loading,
  defaultErrorComponent: Failed,
  defaultNotFoundComponent: NotFound,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
