import { expect, it, vi } from "vitest";
vi.mock("@/components/i18n/LanguageProvider", () => ({ useTranslation: () => ({ language: "en" }) }));
import { purchaseExitSuggestions } from "@/components/integrations/SegmentMembership";
it("exit for canceled", () => { const r = purchaseExitSuggestions(["subscription_canceled"]); expect(r).toContain("subscription_expired"); expect(r).toContain("subscription_renew_restored"); expect(r).not.toContain("subscription_canceled"); expect(r).not.toContain("subscription_cancelled"); });
