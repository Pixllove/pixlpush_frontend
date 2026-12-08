import { describe, expect, it } from "vitest";
import { enableBlocker } from "@/components/integrations/SegmentMembership";

const rules = (products: string[], signals: string[], userTypes: string[] = []) => ({ products, signals, userTypes });

describe("webhook segment: what a row needs before it can be on", () => {
  it("custom product rules: product and event required, user type may stay Any", () => {
    expect(enableBlocker(rules(["vip_weekly"], ["subscription_expired"], ["paidfreemium"]), null)).toBeNull();
    expect(enableBlocker(rules(["vip_weekly"], ["subscription_expired"]), null)).toBeNull();
    expect(enableBlocker(rules([], ["subscription_expired"]), null)).toMatch(/product/);
    expect(enableBlocker(rules(["vip_weekly"], [], ["premium"]), null)).toMatch(/event/);
  });

  it("predefined segment without product rules: no product or webhook data needed", () => {
    expect(enableBlocker(undefined, null, true)).toBeNull();
    expect(enableBlocker(undefined, { enteredUsers: 0 }, true)).toBeNull();
  });

  it("predefined segment with product rules added by hand: those rules must be complete", () => {
    expect(enableBlocker(rules([], ["subscription_expired"]), null, true)).toMatch(/product/);
    expect(enableBlocker(rules(["weekly"], ["subscription_expired"]), null, true)).toBeNull();
  });

  it("custom segment following the server: blocked until segment_entered arrives, then allowed", () => {
    expect(enableBlocker(undefined, { enteredUsers: 0 })).toMatch(/segment_entered/);
    expect(enableBlocker(undefined, null)).toMatch(/segment_entered/);
    expect(enableBlocker(undefined, { enteredUsers: 1 })).toBeNull();
  });
});
