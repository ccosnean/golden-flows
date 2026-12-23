import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { files } from "../src/files.ts";

it("finds the files of a folder, and nothing outside of it", async () => {
  const read = files(fileURLToPath(new URL("../src/login", import.meta.url)).replace(/\/$/, ""));
  expect(Buffer.from((await read("page.html")) ?? []).toString()).toContain("Sign in");
  expect(await read("page.html")).toBe(await read("page.html"));
  for (const path of ["../app.ts", "/etc/passwd", "", "nothing"]) {
    expect(await read(path)).toBeUndefined();
  }
});
