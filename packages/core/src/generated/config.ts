// Generated from spec/schema by `pnpm generate`. Do not edit.

/**
 * goldenflows.json at the top of a project: what the CLI has to know about it.
 */
export interface Config {
  /**
   * For editors.
   */
  $schema?: string;
  /**
   * The project's id.
   */
  project: string;
  /**
   * The name people see.
   */
  title: string;
  /**
   * Where the project lives, http or https. On GitHub, pull requests and commits are linked from it.
   */
  url?: string;
  /**
   * The branch whose flows the site shows, where work is merged: dev. One for now. The default branch of the repository when left out. The workflows name it too: init --branch writes both.
   *
   * @minItems 1
   * @maxItems 1
   */
  branches?: string[];
  /**
   * The folder the SDK writes to. .goldenflows/recording when left out.
   */
  recording?: string;
  /**
   * The command that records every flow, run in the project's folder with GOLDENFLOWS_OUT set: flutter test --tags flow. check and stable run it.
   */
  record?: string;
  /**
   * What a fresh copy of the project needs before that: flutter pub get. check runs it in a copy of the commit it compares with.
   */
  setup?: string;
  /**
   * Where builds are kept: a folder, or gs://<bucket>/<project>. .goldenflows/store when left out.
   */
  store?: string;
  /**
   * Which tags are releases that customers use, such as production/*. A * stands for any text.
   */
  live?: string[];
  /**
   * Where the flows can be looked at, http or https. Reports link to it.
   */
  site?: string;
  /**
   * The files that draw screens, such as lib/*. When some of them change and no flow shows a difference, the report says so. A * stands for any text.
   */
  screens?: string[];
  /**
   * The files that decide what is recorded and how: test data, the setup of tests, workflows. The report names the ones a pull request edits. goldenflows.json and .github/workflows/* always count.
   */
  guarded?: string[];
  /**
   * For pictures that are committed to git: where they are and how they were recorded. import-git reads them.
   */
  committed?: {
    /**
     * The folder with <feature>/goldens/<flow>/ in it, such as test/flows.
     */
    folder: string;
    /**
     * What drew them: <operating system>/<engine>.
     */
    renderer: string;
    /**
     * The screen they were recorded on. They become the variant "default".
     */
    variant: {
      width: number;
      height: number;
      density: number;
    };
  };
}
