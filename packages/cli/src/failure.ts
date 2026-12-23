/** Exit codes are part of the CLI's interface: scripts and CI rely on them. */
export const exit = {
  ok: 0,
  /** The command ran and found something wrong: an invalid recording, a missing build. */
  failed: 1,
  /** The command was called or set up wrong. */
  usage: 2,
} as const;

/** Something the person who ran the command can fix. The message says how. */
export class Failure extends Error {
  override readonly name = "Failure";
  readonly code: number;

  constructor(message: string, code: number = exit.failed) {
    super(message);
    this.code = code;
  }
}
