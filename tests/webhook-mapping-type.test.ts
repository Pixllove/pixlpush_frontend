import { describe, expect, it } from "vitest";
import { mappingType } from "@/components/integrations/WebhookMapping";

describe("webhook segment mapping type", () => {
  it("is predefined for PixlPush's default segments", () => {
    expect(mappingType("Expired subscription")).toBe("predefined");
    expect(mappingType("User identified")).toBe("predefined");
  });
  it("is custom for customer-created segments, whatever the external name suggests", () => {
    expect(mappingType("Expired Subscribers")).toBe("custom");
    expect(mappingType("Coins Only Users")).toBe("custom");
  });
  it("is empty when nothing is selected", () => {
    expect(mappingType(undefined)).toBeNull();
    expect(mappingType("")).toBeNull();
  });
});
