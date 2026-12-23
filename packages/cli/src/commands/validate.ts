import { resolve } from "node:path";
import { joinRecordings, type Recording, readRecording } from "@golden-flows/store";
import { exit, Failure } from "../failure.ts";
import { count } from "../publish.ts";

/** The recording in a folder, or a failure with everything that is wrong with it. */
export async function validRecording(folder: string): Promise<Recording> {
  const result = await readRecording(resolve(folder));
  if (result.ok) return result.recording;
  throw new Failure(
    `The recording in ${folder} doesn't follow the format:\n${result.problems.map((problem) => `  ${problem}`).join("\n")}`,
  );
}

/** One recording from its parts. Whether they are all there is told apart from what is in them. */
export async function joinedRecording(
  folders: readonly string[],
  shards: number | undefined,
): Promise<{ readonly recording: Recording; readonly missing: number }> {
  if (shards !== undefined && folders.length > shards) {
    throw new Failure(
      `${folders.length} parts were given, and --shards says there are ${shards}.`,
      exit.usage,
    );
  }
  const parts = await Promise.all(folders.map(validRecording));
  return { recording: joinRecordings(parts), missing: (shards ?? parts.length) - parts.length };
}

export async function validate(folder: string): Promise<string> {
  const { flows } = await validRecording(folder);
  const screens = flows.reduce((sum, { flow }) => sum + flow.steps.length, 0);
  return `${count(flows.length, "flow")} and ${count(screens, "screen")}. All follow the format.`;
}
