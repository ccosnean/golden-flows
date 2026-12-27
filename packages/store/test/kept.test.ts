import { expect, it } from "vitest";
import { KeptStore } from "../src/kept.ts";
import { MemoryStore } from "../src/memory.ts";

const flow = `objects/${"a".repeat(64)}.json`;
const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

/** A store that writes down what it was asked. */
class Asked extends MemoryStore {
  readonly asked: string[] = [];
  broken = false;

  override async read(path: string): Promise<Uint8Array | undefined> {
    this.asked.push(`read ${path}`);
    if (this.broken) throw new Error("away");
    return super.read(path);
  }

  override async has(path: string): Promise<boolean> {
    this.asked.push(`has ${path}`);
    return super.has(path);
  }
}

it("asks once for what never changes, also when it is asked at the same time", async () => {
  const base = new Asked();
  await base.write(flow, bytes("1"));
  const store = new KeptStore(base);
  expect(await Promise.all([store.read(flow), store.read(flow)])).toEqual([bytes("1"), bytes("1")]);
  expect([await store.read(flow), await store.has(flow)]).toEqual([bytes("1"), true]);
  expect(base.asked).toEqual([`read ${flow}`]);
});

it("asks every time for what changes, and for pictures, which are large", async () => {
  for (const path of ["refs/main.json", "index/main.json", `objects/${"a".repeat(64)}.png`]) {
    const base = new Asked();
    const store = new KeptStore(base);
    for (const text of ["1", "2"]) {
      await base.write(path, bytes(text));
      expect(await store.read(path)).toEqual(bytes(text));
    }
    expect(base.asked).toHaveLength(2);
  }
});

it("knows what it wrote, and doesn't remember what was missing or went wrong", async () => {
  const base = new Asked();
  const store = new KeptStore(base);
  expect([await store.read(flow), await store.has(flow)]).toEqual([undefined, false]);
  base.broken = true;
  await expect(store.read(flow)).rejects.toThrow("away");
  base.broken = false;
  await store.write(flow, bytes("1"));
  base.asked.length = 0;
  expect([await store.read(flow), await store.has(flow)]).toEqual([bytes("1"), true]);
  expect(base.asked).toEqual([]);
  expect(await base.read(flow)).toEqual(bytes("1"));
});
