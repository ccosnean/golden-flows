import { expect, it } from "vitest";
import { reductionText } from "../src/words.ts";

it("says what is checked less, about one flow or about all of them", () => {
  const flow = "checkout/pay";
  expect(reductionText({ what: "not_run", flow })).toContain("was not recorded this time");
  expect(reductionText({ what: "not_run" })).toBe("Not every flow ran to its end");
  expect(reductionText({ what: "variant_removed", flow })).toContain("in some variants");
  expect(reductionText({ what: "variant_removed" })).toBe("No flow is recorded anymore in");
  expect(reductionText({ what: "file_edited", file: "a.yml" })).toContain("was edited");
});
