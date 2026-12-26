// Where everything is in a store. The CLI writes these paths and the viewer reads them.

export const paths = {
  object: (sha256: string, extension: string): string => `objects/${sha256}.${extension}`,
  document: (sha256: string): string => `objects/${sha256}.json`,
  /** `image` is a stored step's `image`: a SHA-256 and an extension. */
  picture: (image: string): string => `objects/${image}`,
  builds: "builds/",
  build: (commit: string, sha256: string): string => `builds/${commit}/${sha256}.json`,
  /** Builds of pull requests. Apart from the others, so they can never end up on the main line. */
  previews: "previews/",
  preview: (commit: string, sha256: string): string => `previews/${commit}/${sha256}.json`,
  main: "refs/main.json",
  pulls: "refs/pulls/",
  pull: (number: number): string => `refs/pulls/${number}.json`,
  releases: "refs/releases/",
  /** A tag can have a slash in it, and a store has no folders to make. */
  release: (tag: string): string => `refs/releases/${encodeURIComponent(tag)}.json`,
  index: (line: string): string => `index/${line}.json`,
  /** The flows that differ from one recording to the next with the same code. */
  unstable: "refs/unstable.json",
  /** What a pull request changes, held against what it said it would. */
  report: (number: number): string => `index/pull-${number}-report.json`,
  /** The pull requests there are. */
  pullList: "index/pulls.json",
  /** The projects of a shared site. Its server makes it: no store has it. */
  projectList: "index/projects.json",
} as const;

/** What the line of a pull request is called. */
export const pullLine = (number: number): string => `pull-${number}`;
