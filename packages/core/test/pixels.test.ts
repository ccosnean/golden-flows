import { expect, it } from "vitest";
import { comparePixels, type Pixels, paths } from "../src/index.ts";

/** A white picture with some black pixels. */
function picture(width: number, height: number, ...black: [x: number, y: number][]): Pixels {
  const data = new Uint8Array(width * height * 4).fill(255);
  for (const [x, y] of black) data.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3);
  return { width, height, data };
}

it("finds nothing between two pictures that are the same", () => {
  expect(comparePixels(picture(20, 20, [3, 3]), picture(20, 20, [3, 3]))).toMatchObject({
    changed: 0,
    areas: [],
  });
});

it("counts changed pixels and outlines them", () => {
  const change = comparePixels(picture(80, 80), picture(80, 80, [16, 16], [17, 16]));
  expect(change.changed).toBe(2);
  expect(change.mask[16 * 80 + 17]).toBe(1);
  // The square from 16 to 24, with 4 around it.
  expect(change.areas).toEqual([{ x: 12 / 80, y: 12 / 80, width: 16 / 80, height: 16 / 80 }]);
});

it("joins changes that are close and keeps others apart, top first", () => {
  const change = comparePixels(
    picture(200, 200),
    picture(200, 200, [0, 150], [20, 150], [180, 10]),
  );
  expect(change.areas.map((area) => Math.round(area.y * 200))).toEqual([4, 140]);
});

it("joins areas whose outlines meet", () => {
  // An L whose box covers a change that no square of it is close to.
  const corner: [number, number][] = [];
  for (let at = 0; at < 160; at += 8) corner.push([0, at], [at, 152]);
  const change = comparePixels(picture(200, 200), picture(200, 200, ...corner, [80, 60]));
  expect(change.areas).toHaveLength(1);
});

it("counts what only one of two sizes has", () => {
  const change = comparePixels(picture(10, 10), picture(10, 12));
  expect(change).toMatchObject({ width: 10, height: 12, changed: 20 });
});

it("names every file of a store", () => {
  expect(paths.object("a1", "png")).toBe("objects/a1.png");
  expect(paths.picture("a1.png")).toBe("objects/a1.png");
  expect(paths.document("a1")).toBe("objects/a1.json");
  expect(paths.build("c1", "b1")).toBe("builds/c1/b1.json");
  expect(paths.index("main")).toBe("index/main.json");
  // A tag can have a slash and stays one file.
  expect(paths.release("app/v1")).toBe("refs/releases/app%2Fv1.json");
});
