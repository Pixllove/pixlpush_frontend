import { describe, expect, it } from "vitest";
import { entryExitChoices } from "@/lib/lifecycle-purposes";

const states = (list: { name: string; state: string }[]) => Object.fromEntries(list.map((c) => [c.name, c.state]));

describe("entry and exit choices when creating a lifecycle segment", () => {
  it("predefined: configured events are active, recommendations inactive, for entry and exit", () => {
    const { entry, exit } = entryExitChoices("paywall_drop_off", "mobile", { enter: ["paywall_viewed"], exit: ["purchase_completed"] }, ["paywall_viewed", "app_opened"]);
    expect(states(entry)).toMatchObject({ paywall_viewed: "active", begin_checkout: "recommended", app_opened: "received" });
    expect(states(exit)).toMatchObject({ purchase_completed: "active", subscription_started: "recommended", trial_started: "recommended" });
    expect(entry.find((c) => c.name === "paywall_viewed")!.received).toBe(true);
    expect(entry.find((c) => c.name === "begin_checkout")!.received).toBe(false);
  });

  it("observed events are never active unless configured", () => {
    const { entry } = entryExitChoices("paywall_drop_off", "mobile", { enter: [], exit: [] }, ["begin_checkout", "paywall_viewed"]);
    expect(entry.find((c) => c.name === "begin_checkout")!.state).toBe("recommended");
    expect(entry.find((c) => c.name === "paywall_viewed")!.state).toBe("received");
    expect(entry.some((c) => c.state === "active")).toBe(false);
  });

  it("paywall drop-off suggests begin_checkout on both SDKs, and source-specific exits", () => {
    const web = entryExitChoices("paywall_drop_off", "web", undefined, []);
    const app = entryExitChoices("paywall_drop_off", "mobile", undefined, []);
    expect(web.entry.map((c) => c.name)).toEqual(["begin_checkout"]);
    expect(app.entry.map((c) => c.name)).toEqual(["begin_checkout"]);
    expect(web.exit.map((c) => c.name)).toContain("checkout_completed");
    expect(app.exit.map((c) => c.name)).toContain("restore_purchases_completed");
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
