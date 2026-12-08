import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SourceEventsEditor, enableBlocker } from "@/components/integrations/SegmentMembership";

vi.mock("@/components/i18n/LanguageProvider", () => ({ useTranslation: () => ({ language: "en", t: (k: string) => k }) }));

const received = { web: ["page_viewed"], mobile: ["playlist_created", "purchase", "subscription_started"], webhook: [] };
const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;

describe("Web SDK / App SDK / Webhook event fields", () => {
  it("offers subscription, purchase and custom SDK events exactly as received", () => {
    render(<SourceEventsEditor segmentName="Explorers" membership={undefined} received={received} onChange={() => {}} />);
    fireEvent.mouseDown(field("App SDK event"));
    const list = screen.getByRole("listbox");
    for (const name of ["playlist_created", "purchase", "subscription_started"]) expect(within(list).getByText(name)).toBeTruthy();
  });

  it("locks the other sources once one has events, and records the source", () => {
    const onChange = vi.fn();
    const { rerender } = render(<SourceEventsEditor segmentName="E" membership={undefined} received={received} onChange={onChange} />);
    fireEvent.mouseDown(field("App SDK event"));
    fireEvent.click(within(screen.getByRole("listbox")).getByText("playlist_created"));
    const picked = onChange.mock.calls.at(-1)![0];
    expect(picked).toEqual({ products: [], signals: ["playlist_created"], userTypes: [], eventSource: "mobile" });
    rerender(<SourceEventsEditor segmentName="E" membership={picked} received={received} onChange={onChange} />);
    expect(field("Web SDK event").disabled).toBe(true);
    expect(field("Webhook event").disabled).toBe(true);
    expect(field("App SDK event").disabled).toBe(false);
  });

  it("shows an empty state when a source has sent nothing yet", () => {
    render(<SourceEventsEditor segmentName="E" membership={undefined} received={received} onChange={() => {}} />);
    expect(field("Webhook event").placeholder).toMatch(/Appears once events are received/);
  });

  it("an event rule needs only an event, never a product", () => {
    expect(enableBlocker({ products: [], signals: ["playlist_created"], userTypes: [], eventSource: "mobile" }, null)).toBeNull();
    expect(enableBlocker({ products: [], signals: [], userTypes: [], eventSource: "web" }, null)).not.toBeNull();
  });
});
