import { describe, expect, it } from "vitest";
import {
  SEGMENT_PURPOSES,
  classifyRecommendedEvents,
  matchPredefined,
  predefinedAssociationsToPublish,
} from "@/lib/lifecycle-purposes";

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
    expect(matchPredefined("Paywall abandoned")).toBe("Paywall drop-off");
    expect(matchPredefined("Registration incomplete")).toBe("Registration started");
  });
  it("marks every clear alias for publishing while preserving deliberate custom choices", () => {
    expect(predefinedAssociationsToPublish([
      { sourceName: "Paywall Drop Off", lifecycle: "Paywall Drop Off" },
      { sourceName: "Onboarding Incomplete" },
      { sourceName: "Expired Subscribers", lifecycle: "Expired Subscribers" },
      { sourceName: "Premium Canceled", lifecycle: "Premium Canceled" },
      { sourceName: "Paywall Abandoned", lifecycle: "My custom paywall group" },
    ])).toEqual(["Paywall Drop Off", "Onboarding Incomplete", "Expired Subscribers"]);
  });
  it("keeps source-specific recommendations separate and optional", () => {
    const paywall = SEGMENT_PURPOSES.find((item) => item.key === "paywall_drop_off")!;
    expect(paywall.source).toBe("sdk");
    expect(paywall.sdk?.enter).toContain("begin_checkout");
    expect(paywall.sdk?.enter).not.toContain("paywall_viewed");
    expect(paywall.sdk?.enter).not.toContain("subscription_started");
    expect(paywall.sdk?.exit).toContain("purchase_completed");
    expect(paywall.server).toBeUndefined();
    expect(paywall.sdk?.enter).not.toContain("all_received_events");
    const custom = SEGMENT_PURPOSES.find((item) => item.key === "other")!;
    expect(custom.source).toBeNull();
    expect(custom.sdk).toBeUndefined();
    expect(custom.server).toBeUndefined();
  });
  it("keeps observed recommendations inactive until configured, including when no matching events arrived", () => {
    const observed = new Set(["paywall_viewed"]);
    expect(classifyRecommendedEvents(["paywall_viewed", "paywall_closed"], observed, [])).toEqual({
      active: [], selectedPending: [], inactive: ["paywall_viewed", "paywall_closed"], hasObservedRecommendation: true,
    });
    expect(classifyRecommendedEvents(["paywall_viewed"], new Set(), ["paywall_viewed"])).toEqual({
      active: [], selectedPending: ["paywall_viewed"], inactive: [], hasObservedRecommendation: false,
    });
    expect(classifyRecommendedEvents(["purchase_completed"], new Set(["purchase_completed"]), ["purchase_completed"]).active).toEqual(["purchase_completed"]);
    expect(classifyRecommendedEvents(["purchase_completed"], observed, []).inactive).toEqual(["purchase_completed"]);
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
