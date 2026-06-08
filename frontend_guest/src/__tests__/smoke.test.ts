import { describe, expect, it } from "vitest";

import { cn, formatMoney } from "@/lib/utils";

// Smoke test: proves the Vitest runner, the "@/" path alias and the TypeScript
// build are all wired up. Add real *.test.ts files next to the code they cover
// to grow the suite from here.
describe("cn", () => {
  it("joins truthy class names and drops falsy ones", () => {
    expect(cn("a", false && "b", undefined, "c")).toBe("a c");
  });
});

describe("formatMoney", () => {
  it("formats UZS with no decimal places", () => {
    expect(formatMoney(1234, "UZS")).toBe("1,234 UZS");
  });

  it("formats other currencies with two decimal places", () => {
    expect(formatMoney(10, "USD")).toBe("10.00 USD");
  });

  it("falls back to zero for non-numeric input", () => {
    expect(formatMoney("not-a-number")).toBe("UZS 0");
  });
});
