import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Problem } from "../src/index.ts";

const root = fileURLToPath(new URL("../../../spec/", import.meta.url));

export interface Sample {
  readonly file: string;
  readonly description: string;
  readonly document: unknown;
  readonly problems?: readonly Problem[];
  readonly feature?: string;
  readonly upgraded?: unknown;
}

export function samples(format: string, group: "valid" | "invalid" | "old"): Sample[] {
  const dir = `${root}conformance/${format}/${group}/`;
  return readdirSync(dir)
    .sort()
    .map((file) => ({ file, ...JSON.parse(readFileSync(dir + file, "utf8")) }) as Sample);
}

export function schemaFile(format: string): object {
  return JSON.parse(readFileSync(`${root}schema/${format}.schema.json`, "utf8")) as object;
}

export function recordings(): { file: string; expected: { flow?: unknown; error?: string } }[] {
  const dir = `${root}conformance/recording/`;
  return readdirSync(dir).map((file) => ({
    file,
    ...JSON.parse(readFileSync(dir + file, "utf8")),
  }));
}
