import { describe, expect, it } from "vitest";
import { accountStatusInfo as f } from "@/lib/account-status";

describe("accountStatusInfo", () => {
  it("falls back to PixlPush's status when the app sent none", () => {
    expect(f(null, "active")).toEqual({ label: "Active", tone: "active" });
    expect(f(null, null).label).toBe("Active");
    expect(f("  ", "deleted").label).toBe("Deleted");
    expect(f(null, "logged_out").label).toBe("Logged out");
  });
  it("normalizes any app's free-text status", () => {
    expect(f("ACTIVE", null).label).toBe("Active");
    expect(f("Paused", "active", true)).toEqual({ label: "Pausiert", tone: "paused" });
    expect(f("on_hold", null).tone).toBe("paused");
    expect(f("banned", null)).toEqual({ label: "Blocked", tone: "danger" });
    expect(f("deactivated", null).label).toBe("Deleted");
    expect(f("pending_verification", null)).toEqual({ label: "Pending Verification", tone: "neutral" });
  });
});
