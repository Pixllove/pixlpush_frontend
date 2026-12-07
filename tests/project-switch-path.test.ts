import { describe, expect, it } from "vitest";
import { pathAfterProjectSwitch } from "@/hooks/projects/use-active-project";

describe("pathAfterProjectSwitch", () => {
  it("leaves a record of the old project for its list", () => {
    expect(pathAfterProjectSwitch("/dashboard/users/cmx123", "")).toBe("/dashboard/users");
    expect(pathAfterProjectSwitch("/dashboard/users/segments/s1", "")).toBe("/dashboard/users");
    expect(pathAfterProjectSwitch("/dashboard/forms/f1/edit", "?step=2")).toBe("/dashboard/forms");
  });
  it("drops a query string, keeps list pages", () => {
    expect(pathAfterProjectSwitch("/dashboard/journeys", "?journey=j1")).toBe("/dashboard/journeys");
    expect(pathAfterProjectSwitch("/dashboard/users", "")).toBeNull();
    expect(pathAfterProjectSwitch("/dashboard/integrations/webhook", "")).toBeNull();
  });
});
