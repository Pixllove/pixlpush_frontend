import { describe, expect, it } from "vitest";
import { matchPredefined } from "@/lib/lifecycle-purposes";

describe("matching external segment names to predefined segments", () => {
  it("exact names", () => {
    expect(matchPredefined("Paywall drop-off")).toBe("Paywall drop-off");
    expect(matchPredefined("User identified")).toBe("User identified");
  });
  it("formatting variations: case, spacing, punctuation, underscores, cancelled/canceled, plurals", () => {
    expect(matchPredefined("Paywall Drop Off")).toBe("Paywall drop-off");
    expect(matchPredefined("paywall_drop_off")).toBe("Paywall drop-off");
    expect(matchPredefined("  PAYWALL   DROP-OFF ")).toBe("Paywall drop-off");
    expect(matchPredefined("Cancelled Trial Users")).toBe("Cancelled trial user");
    expect(matchPredefined("Canceled trial user")).toBe("Cancelled trial user");
  });
  it("clear semantic equivalents", () => {
    expect(matchPredefined("Paywall Dropoff")).toBe("Paywall drop-off");
    expect(matchPredefined("Expired Subscribers")).toBe("Expired subscription");
    expect(matchPredefined("Onboarding Incomplete")).toBe("Registration started");
    expect(matchPredefined("Paused Accounts")).toBe("Paused account");
  });
  it("ambiguous names with qualifiers are not matched (only suggested in the picker)", () => {
    expect(matchPredefined("Premium Uncanceled")).toBeUndefined();
    expect(matchPredefined("VIP Canceled")).toBeUndefined();
  });
  it("names with no predefined match stay custom", () => {
    expect(matchPredefined("Existing Free Users")).toBeUndefined();
    expect(matchPredefined("Coins Only Users")).toBeUndefined();
    expect(matchPredefined("Journey Completed")).toBeUndefined();
    expect(matchPredefined("")).toBeUndefined();
  });
});
