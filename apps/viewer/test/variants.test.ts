import type { Index } from "@goldenflows/core";
import { describe, expect, it } from "vitest";
import { axisChoices, closest, nextOn, variantTitle } from "../src/variants.ts";

const screens = {
  phone: { width: 393, height: 852 },
  tablet: { width: 834, height: 1194 },
};
const variant = (screen: keyof typeof screens, theme: string, text: string) => ({
  ...screens[screen],
  density: 1,
  options: { screen, theme, text },
});
const index: Pick<Index, "axes" | "variants"> = {
  axes: [
    {
      id: "screen",
      options: [
        { id: "phone", ...screens.phone },
        { id: "tablet", title: "Large tablet", ...screens.tablet },
      ],
    },
    { id: "theme", options: [{ id: "light" }, { id: "dark" }] },
    { id: "text", title: "Text size", options: [{ id: "normal" }, { id: "very-large" }] },
    { id: "browser", options: [{ id: "chrome" }] },
  ],
  variants: {
    default: variant("phone", "light", "normal"),
    dark: variant("phone", "dark", "normal"),
    large: variant("phone", "light", "very-large"),
    tablet: variant("tablet", "light", "normal"),
    "tablet-large": variant("tablet", "light", "very-large"),
  },
};
const all = Object.keys(index.variants);
const pick = (shown: string, axis: string, option: string, recorded = all) =>
  axisChoices(index, recorded, shown)
    .find(({ id }) => id === axis)
    ?.choices.find(({ id }) => id === option);

describe("what can be picked", () => {
  it("has a control for each axis with a choice, named for people", () => {
    const axes = axisChoices(index, all, "tablet");
    expect(axes.map(({ title, size, chosen }) => [title, size, chosen])).toEqual([
      ["Screen", "834 × 1194", "tablet"],
      ["Theme", undefined, "light"],
      ["Text size", undefined, "normal"],
    ]);
    expect(axes[2]?.choices.map(({ title }) => title)).toEqual(["Normal", "Very large"]);
    expect(axisChoices({ variants: index.variants }, all, "default")).toEqual([]);
  });

  it("keeps the other options where it can", () => {
    expect(pick("large", "screen", "tablet")).toEqual({
      id: "tablet",
      title: "Large tablet",
      variant: "tablet-large",
    });
  });

  it("never changes another axis, and says what isn't recorded together", () => {
    expect(pick("dark", "screen", "tablet")).toEqual({
      id: "tablet",
      title: "Large tablet",
      notWith: "Dark",
    });
    expect(pick("tablet", "theme", "dark")).toMatchObject({ notWith: "Large tablet" });
    expect(pick("dark", "text", "very-large")?.variant).toBeUndefined();
  });

  it("still leads to a recording that differs on every axis, when nothing is in between", () => {
    const recorded = ["dark", "tablet"];
    expect(pick("dark", "screen", "tablet", recorded)).toMatchObject({
      variant: "tablet",
      instead: "Light",
    });
  });

  it("has nothing to go to for what a flow isn't recorded in", () => {
    expect(pick("default", "theme", "dark", ["default", "tablet"])?.variant).toBeUndefined();
  });

  it("still offers what is recorded when the variant shown is unknown", () => {
    expect(pick("gone", "theme", "dark")?.variant).toBe("dark");
    const [screen] = axisChoices(index, all, "gone");
    expect(screen).toMatchObject({ chosen: undefined });
    expect(screen && nextOn(screen)).toBe("default");
  });

  it("goes around, past what isn't recorded", () => {
    const next = (shown: string, axis: number, recorded = all): string | undefined => {
      const found = axisChoices(index, recorded, shown)[axis];
      return found && nextOn(found);
    };
    expect(next("default", 1)).toBe("dark");
    expect(next("dark", 1)).toBe("default");
    expect(next("default", 1, ["default", "tablet"])).toBeUndefined();
  });
});

it("finds what is most like the wanted one", () => {
  const wanted = index.variants["tablet-large"]?.options;
  expect(closest(index, all, wanted)).toBe("tablet-large");
  expect(closest(index, ["default", "dark", "large"], wanted)).toBe("large");
  expect(closest(index, [], wanted)).toBeUndefined();
});

it("names a variant as people call it", () => {
  expect(variantTitle(index, "tablet-large")).toBe("Large tablet, Light, Very large");
  expect(variantTitle({ variants: { "very-dark": {} } } as never, "very-dark")).toBe("Very dark");
  expect(variantTitle(index, "small_phone")).toBe("Small phone");
});
