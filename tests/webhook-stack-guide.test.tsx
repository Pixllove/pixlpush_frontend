import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import WebhookStackGuide from "@/components/integrations/WebhookStackGuide";
import { BACKEND_REALTIME, BACKEND_ROUTE, DB_INDEXES, DB_PROFILES, DB_QUERY, DB_SCHEMA } from "@/lib/webhook-snippets";

describe("WebhookStackGuide", () => {
  it("has a snippet for every backend and every database", () => {
    expect(BACKEND_ROUTE.map((b) => b.key)).toEqual(BACKEND_REALTIME.map((b) => b.key));
    for (const list of [DB_SCHEMA, DB_INDEXES, DB_PROFILES]) expect(list.map((d) => d.key)).toEqual(DB_QUERY.map((d) => d.key));
    expect(BACKEND_ROUTE.length).toBeGreaterThanOrEqual(12);
    expect(DB_QUERY.length).toBeGreaterThanOrEqual(8);
  });

  it("a tab on one snippet switches every snippet of that kind", () => {
    render(<WebhookStackGuide />);
    expect(screen.getAllByText(/timingSafeEqual/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole("tab", { name: "Go · net/http" })[0]);
    expect(screen.queryByText(/timingSafeEqual/)).toBeNull();
    expect(screen.getAllByText(/ConstantTimeCompare/).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("tab", { name: "Go · net/http", selected: true })).toHaveLength(2);
    fireEvent.click(screen.getAllByRole("tab", { name: "MongoDB" })[0]);
    expect(screen.getAllByText(/\$unionWith/).length).toBeGreaterThan(0);
  });
});
