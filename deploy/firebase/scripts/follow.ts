/** Something that has to be there. It looks first, so doing it all again does only what is missing. */
export interface Step {
  readonly title: string;
  readonly isDone: () => Promise<boolean>;
  readonly make: () => Promise<unknown>;
}

/** What is there can't be used, and making it again wouldn't help. */
export class Stop extends Error {}

/** Does what is missing, or only says what that is. Returns how many steps were missing. */
export async function follow(
  steps: readonly Step[],
  say: (line: string) => void,
  change: boolean,
): Promise<number> {
  let missing = 0;
  for (const { title, isDone, make } of steps) {
    // A question about what isn't there yet can fail: then it is missing.
    const done = await isDone().catch((error: Error) => {
      if (error instanceof Stop) throw error;
      return false;
    });
    if (done) {
      say(`✓ ${title}`);
      continue;
    }
    missing++;
    if (!change) {
      say(`+ ${title}`);
      continue;
    }
    say(`… ${title}`);
    await make().catch((error: Error) => {
      throw new Error(`${title}: ${error.message}\nWhat is done stays. Run this again to go on.`);
    });
  }
  return missing;
}
