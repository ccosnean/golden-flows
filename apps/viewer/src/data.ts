import {
  type Flow,
  formatProblem,
  type History,
  type Index,
  type Projects,
  type Pull,
  paths,
  type Read,
  type Report,
  readFlow,
  readHistory,
  readIndex,
  readProjects,
  readPulls,
  readReport,
  readSearch,
  type Search,
} from "@golden-flows/core";

/** Data that can't be shown, in words for the person looking. */
export class DataError extends Error {
  override readonly name = "DataError";
  readonly title: string;
  readonly details: readonly string[];

  constructor(title: string, message: string, details: readonly string[] = []) {
    super(message);
    this.title = title;
    this.details = details;
  }
}

/** Everything is read from `data/`, next to the page. */
const address = (path: string): string => new URL(`data/${path}`, document.baseURI).href;

export const pictureAddress = (image: string): string => address(paths.picture(image));

async function load<T>(path: string, reader: (document: unknown) => Read<T>): Promise<T> {
  let response: Response;
  try {
    response = await fetch(address(path));
  } catch {
    throw new DataError("The flows can't be reached", "Check the connection and try again.");
  }
  if (response.status === 404) {
    throw missing(path);
  }
  if (response.status === 401) {
    // The session ran out. This address asks to sign in now, and comes back here.
    location.reload();
    throw new DataError("You were signed out", "Sign in again to go on.");
  }
  if (!response.ok) {
    const reason = (await response.json().catch(() => undefined)) as { error?: string } | undefined;
    throw new DataError(
      "The flows could not be loaded",
      reason?.error ?? `The server answered ${response.status}.`,
    );
  }
  let document: unknown;
  try {
    document = await response.json();
  } catch {
    throw new DataError("The data is damaged", "It isn't JSON. Publish the flows again.", [path]);
  }
  const result = reader(document);
  if (result.ok) return result.value;
  throw new DataError(
    "The data doesn't follow the format",
    "The viewer and the data may be of different versions.",
    result.problems.slice(0, 20).map(formatProblem),
  );
}

function missing(path: string): DataError {
  if (path === paths.index("main")) {
    return new DataError(
      "Nothing is recorded yet",
      "Record the flows of the project, then open this again.",
    );
  }
  const pull = /^index\/pull-(\d+)\.json$/.exec(path)?.[1];
  return pull === undefined
    ? new DataError(
        "A part of the data is missing",
        "Publishing the flows again should bring it back.",
        [path],
      )
    : new DataError(
        `Pull request ${pull} isn’t here`,
        "Its flows were not recorded yet, or they were cleaned up after it was closed.",
      );
}

const kept = new Map<string, Promise<unknown>>();

/** Loads an object once: its name is its content, so it never changes. */
function loadObject<T>(id: string, reader: (document: unknown) => Read<T>): Promise<T> {
  const known = kept.get(id);
  // An id is only ever asked for with one reader: it names one document.
  if (known !== undefined) return known as Promise<T>;
  const loading = load(paths.document(id), reader);
  kept.set(id, loading);
  loading.catch(() => kept.delete(id));
  return loading;
}

/** `line` is `main` or `pull-<number>`. */
export const loadIndex = (line = "main"): Promise<Index> => load(paths.index(line), readIndex);

/** What a pull request changes, held against what it said it would. An old one has no report. */
export async function loadReport(pull: number | undefined): Promise<Report | undefined> {
  if (pull === undefined) return undefined;
  try {
    return await load(paths.report(pull), readReport);
  } catch {
    // What it changes can be seen without it.
    return undefined;
  }
}

/** The pull requests someone can look at. A project without any has no list. */
export async function loadPulls(): Promise<readonly Pull[]> {
  try {
    return (await load(paths.pullList, readPulls)).pulls;
  } catch {
    // The flows can be read without it.
    return [];
  }
}

/** Every project of the site, by title. Only a site that several share has a list. */
export async function loadProjects(): Promise<Projects> {
  try {
    return await load(paths.projectList, readProjects);
  } catch {
    // This one can be read without it.
    return { schema: 2, projects: [] };
  }
}

/** Which of them this is: the last folder of the address. */
export const projectHere = (): string | undefined =>
  new URL(".", document.baseURI).pathname.split("/").at(-2);

export const loadSearch = (id: string): Promise<Search> => loadObject(id, readSearch);
export const loadHistory = (id: string): Promise<History> => loadObject(id, readHistory);
export const loadFlow = (id: string): Promise<Flow> =>
  loadObject(id, (document) => readFlow(document));
