// Where the single binary starts. It carries the viewer inside.
import { getAsset } from "node:sea";
import { main } from "./main.ts";
import type { Viewer } from "./viewer.ts";

const viewer: Viewer = async (path) => {
  try {
    return new Uint8Array(getAsset(path));
  } catch {
    // It has no such file.
    return undefined;
  }
};

void main(process.argv.slice(2), async () => viewer).then((code) => {
  process.exitCode = code;
});
