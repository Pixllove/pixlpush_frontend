import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { SourceEventsEditor, enableBlocker } from "@/components/integrations/SegmentMembership";

vi.mock("@/components/i18n/LanguageProvider", () => ({ useTranslation: () => ({ language: "en", t: (k: string) => k }) }));

const sourceField = (side: string) => screen.getByLabelText(`Explorers ${side} source field`);
const received = { web: ["page_viewed"], mobile: ["playlist_created", "purchase", "subscription_started"], webhook: ["account_deleted"] };
const sources = ["web", "mobile", "webhook"] as const;

function Harness({ onChange = () => {}, entrySuggestionsBySource = {} }: { onChange?: (membership: unknown) => void; entrySuggestionsBySource?: Record<string, string[]> }) {
  const [membership, setMembership] = useState<any>();
  return <SourceEventsEditor segmentName="Explorers" membership={membership} received={received} sourceOptions={[...sources]} entrySuggestionsBySource={entrySuggestionsBySource} onChange={(next) => { setMembership(next); onChange(next); }} />;
}

describe("segment event source mappings", () => {
  it("lists only the chosen source's events plus its suggestions", async () => {
    render(<Harness entrySuggestionsBySource={{ mobile: ["registration_started"] }} />);
    fireEvent.mouseDown(sourceField("Entry event"));
    await userEvent.click(screen.getByRole("option", { name: /App SDK/ }));
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Entry event events" }));
    const list = screen.getByRole("listbox");
    for (const name of ["playlist_created", "purchase"]) expect(within(list).getByText(name)).toBeTruthy();
    expect(within(list).queryByText("account_deleted")).toBeNull();
    // The suggestion is prefilled, and marked inactive because App SDK has not sent it yet.
    expect(screen.getByText("registration_started · inactive")).toBeTruthy();
  });

  it("stores separate entry and exit sources and selected events", async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    fireEvent.mouseDown(sourceField("Entry event"));
    await userEvent.click(screen.getByRole("option", { name: /App SDK/ }));
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Entry event events" }));
    await userEvent.click(await screen.findByText("playlist_created"));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ products: [], signals: ["playlist_created"], entrySource: "mobile" }));
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Exit event events" }));
    await userEvent.click(await screen.findByText("account_deleted"));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ signals: ["playlist_created"], exitSignals: ["account_deleted"], entrySource: "mobile", exitSource: "webhook" }));
  });

  it("requires source and at least one event on both sides for a new Other rule", () => {
    expect(enableBlocker({ products: [], signals: ["registration_started"], exitSignals: ["account_deleted"], userTypes: [], entrySource: "mobile", exitSource: "webhook" }, null, false, "other")).toBeNull();
    expect(enableBlocker({ products: [], signals: ["registration_started"], exitSignals: [], userTypes: [], entrySource: "mobile" }, null, false, "other")).toMatch(/exit event/);
  });
});
