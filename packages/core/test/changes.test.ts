import { describe, expect, it } from "vitest";
import { compareFlows, compareSteps, sameScreen } from "../src/index.ts";
import { flow, step } from "./made_up.ts";

const statuses = (...args: Parameters<typeof compareSteps>): string[] =>
  compareSteps(...args).map(
    ({ status, before, after, number }) => `${number} ${(after ?? before)?.name} ${status}`,
  );

describe("compareSteps", () => {
  const before = [step("form", "white", "Tap"), step("home", "blue")];

  it("matches steps by name, so one added in the middle doesn't shift the rest", () => {
    const after = [
      step("form", "white", "Tap"),
      step("terms", "grey", "Tap"),
      step("home", "blue"),
    ];
    expect(statuses(before, after)).toEqual(["1 form same", "2 terms added", "3 home same"]);
    expect(statuses(after, before)).toEqual(["1 form same", "2 terms removed", "2 home same"]);
  });

  it("matches a repeated name with its own repeat", () => {
    const visits = [step("home", "blue"), step("card", "red"), step("home", "green")];
    expect(statuses(visits, [step("home", "blue"), step("home", "green")])).toEqual([
      "1 home same",
      "2 card removed",
      "2 home same",
    ]);
  });

  it("names the most important change of a step", () => {
    const now = [step("form", "black", "Press"), step("home", "blue")];
    expect(statuses(before, now)[0]).toBe("1 form screen");
    expect(statuses(before, now, { pictures: false })[0]).toBe("1 form action");
    const noted = [{ ...step("form", "white", "Tap"), note: "New" }, step("home", "blue")];
    expect(statuses(before, noted)[0]).toBe("1 form notes");
  });

  it("compares files when a picture was not measured", () => {
    const plain = (image: string) => ({ name: "home", image });
    expect(statuses([plain("a.webp")], [plain("b.webp")])).toEqual(["1 home screen"]);
    expect(sameScreen(plain("a.webp"), plain("a.webp"))).toBe(true);
    expect(sameScreen(undefined, plain("a.webp"))).toBe(false);
  });
});

describe("compareFlows", () => {
  const before = flow([step("home", "blue")]);

  it("says what happened to the flow", () => {
    expect(compareFlows(undefined, before).status).toBe("new");
    expect(compareFlows(before, undefined).status).toBe("removed");
    expect(compareFlows(undefined, undefined).status).toBe("same");
    expect(compareFlows(before, before)).toMatchObject({ status: "same", fields: [] });
  });

  it("names what changed outside the screens", () => {
    const after = { ...before, title: "Log in", outcome: "Signed in" };
    expect(compareFlows(before, after)).toMatchObject({
      status: "changed",
      fields: ["title", "outcome"],
    });
  });
});
