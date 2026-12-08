import { describe, expect, it } from "vitest";
import { enableBlocker } from "@/components/integrations/SegmentMembership";

const rules = (products: string[], signals: string[], userTypes: string[] = []) => ({ products, signals, userTypes });

describe("webhook segment: when it can be enabled", () => {
  it("allows complete rules (user type may stay Any)", () => {
    expect(enableBlocker(rules(["vip_weekly"], ["subscription_expired"], ["paidfreemium"]), null)).toBeNull();
    expect(enableBlocker(rules(["vip_weekly"], ["subscription_expired"]), null)).toBeNull();
  });
  it("blocks rules missing a product or an event", () => {
    expect(enableBlocker(rules([], ["subscription_expired"]), null)).toMatch(/product/);
    expect(enableBlocker(rules(["vip_weekly"], [], ["premium"]), null)).toMatch(/event/);
    expect(enableBlocker(rules([], [], ["premium"]), null)).toMatch(/product/);
  });
  it("blocks a row with no rules and no relevant webhook data, and says why", () => {
    const note = "Not enough webhook data to prefill: no matching subscription event received yet.";
    expect(enableBlocker(undefined, { enteredUsers: 0, note })).toBe(note);
    expect(enableBlocker(undefined, null)).toMatch(/No webhook data/);
  });
  it("allows a row once its segment_entered events arrive", () => {
    expect(enableBlocker(undefined, { enteredUsers: 0, note: "" })).not.toBeNull();
    expect(enableBlocker(undefined, { enteredUsers: 12, note: "" })).toBeNull();
  });
});
