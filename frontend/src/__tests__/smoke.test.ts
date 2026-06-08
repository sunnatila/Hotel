import { describe, expect, it } from "vitest";

import { cn } from "@/lib/utils";

// Smoke test: proves the Vitest runner, the "@/" path alias and the TypeScript
// build are all wired up. Add real *.test.ts files next to the code they cover
// to grow the suite from here.
describe("cn", () => {
  it("joins truthy class names", () => {
    expect(cn("a", "b")).toBe("a b");
  });

  it("drops falsy values", () => {
    expect(cn("a", false && "b", undefined, "c")).toBe("a c");
  });

  it("lets the last conflicting tailwind class win", () => {
    expect(cn("p-2", "p-4")).toBe("p-4");
  });
});
