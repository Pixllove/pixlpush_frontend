import { describe, expect, it } from "vitest";
import { entryExitChoices } from "@/lib/lifecycle-purposes";

const states = (list: { name: string; state: string }[]) => Object.fromEntries(list.map((c) => [c.name, c.state]));

describe("entry and exit choices when creating a lifecycle segment", () => {
  it("predefined: configured events are active, recommendations inactive, for entry and exit", () => {
    const { entry, exit } = entryExitChoices("paywall_drop_off", "mobile", { enter: ["paywall_viewed"], exit: ["purchase_completed"] }, ["paywall_viewed", "app_opened"]);
    expect(states(entry)).toMatchObject({ paywall_viewed: "active", paywall_closed: "recommended", paywall_dismissed: "recommended", app_opened: "received" });
    expect(states(exit)).toMatchObject({ purchase_completed: "active", subscription_started: "recommended", trial_started: "recommended" });
    expect(entry.find((c) => c.name === "paywall_viewed")!.received).toBe(true);
    expect(entry.find((c) => c.name === "paywall_closed")!.received).toBe(false);
  });

  it("observed events are never active unless configured", () => {
    const { entry } = entryExitChoices("paywall_drop_off", "mobile", { enter: [], exit: [] }, ["paywall_viewed"]);
    expect(entry.find((c) => c.name === "paywall_viewed")!.state).toBe("recommended");
    expect(entry.some((c) => c.state === "active")).toBe(false);
  });

  it("source-specific suggestions: paywall SDK events, not subscription webhook events", () => {
    const web = entryExitChoices("paywall_drop_off", "web", undefined, []).entry.map((c) => c.name);
    const app = entryExitChoices("paywall_drop_off", "mobile", undefined, []).entry.map((c) => c.name);
    expect(web).toContain("pricing_page_viewed");
    expect(app).not.toContain("pricing_page_viewed");
    expect(app).toContain("paywall_dismissed");
    expect(web).not.toContain("subscription_renewed");
  });

  it("no matching events received: recommendations still shown, all inactive", () => {
    const { entry, exit } = entryExitChoices("account_paused", "web", undefined, []);
    expect(entry).toEqual([{ name: "account_paused", state: "recommended", received: false }]);
    expect(exit).toEqual([{ name: "account_resumed", state: "recommended", received: false }]);
  });

  it("custom: only received events, no recommendations, nothing active", () => {
    const { entry, exit } = entryExitChoices(undefined, "mobile", undefined, ["playlist_created", "playlist_deleted"]);
    expect(entry.map((c) => c.state)).toEqual(["received", "received"]);
    expect(exit.map((c) => c.name)).toEqual(["playlist_created", "playlist_deleted"]);
  });
});
