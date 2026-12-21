import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/i18n/LanguageProvider";

const mocks = vi.hoisted(() => {
  const templates = [
    {
      id: "template-1",
      projectId: "project-1",
      name: "First template",
      subject: "First subject",
      editor: "simple",
      createdAt: "2026-12-21T00:00:00.000Z",
      updatedAt: "2026-12-21T00:00:00.000Z",
    },
    {
      id: "template-2",
      projectId: "project-1",
      name: "Second template",
      subject: "Second subject",
      editor: "simple",
      createdAt: "2026-12-21T00:00:00.000Z",
      updatedAt: "2026-12-21T00:00:00.000Z",
    },
  ];

  const api = {
    templates: {
      list: vi.fn(async () => ({ items: templates, total: templates.length })),
      get: vi.fn(async (_projectId: string, templateId: string) => {
        const template = templates.find((item) => item.id === templateId)!;
        return { ...template, html: "<p>Email content</p>", text: null };
      }),
      delete: vi.fn(async (_projectId: string, templateId: string) => {
        const index = templates.findIndex((item) => item.id === templateId);
        if (index >= 0) templates.splice(index, 1);
      }),
      duplicate: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      uploadAsset: vi.fn(),
      deleteAsset: vi.fn(),
    },
    campaigns: {
      list: vi.fn(async () => ({ items: [], total: 0, tabCounts: { send: 0, drafts: 0 } })),
      get: vi.fn(),
      delete: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    languages: { get: vi.fn(), setDefault: vi.fn() },
    suggest: vi.fn(),
    deliverabilityCheck: vi.fn(),
  };

  return { api, templates };
});

vi.mock("@/lib/projects/api", () => ({ emailApi: mocks.api }));
vi.mock("@/hooks/projects/use-active-project", () => ({
  useActiveProject: () => ({ active: { id: "project-1" } }),
}));

const router = { replace: vi.fn(), push: vi.fn() };
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams("tab=templates"),
}));

import EmailWorkspace from "@/components/dashboard/EmailWorkspace";

function renderWorkspace() {
  return render(
    <LanguageProvider>
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <EmailWorkspace />
      </QueryClientProvider>
    </LanguageProvider>,
  );
}

describe("email workspace toast lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.templates.splice(
      0,
      mocks.templates.length,
      {
        id: "template-1",
        projectId: "project-1",
        name: "First template",
        subject: "First subject",
        editor: "simple",
        createdAt: "2026-12-21T00:00:00.000Z",
        updatedAt: "2026-12-21T00:00:00.000Z",
      },
      {
        id: "template-2",
        projectId: "project-1",
        name: "Second template",
        subject: "Second subject",
        editor: "simple",
        createdAt: "2026-12-21T00:00:00.000Z",
        updatedAt: "2026-12-21T00:00:00.000Z",
      },
    );
  });

  it("does not show the delete toast after discarding another template editor", async () => {
    const user = userEvent.setup();
    renderWorkspace();

    await waitFor(() => expect(screen.getByText("First template")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: "Delete First template" }));
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Are you sure you want to delete this email?" }),
      ).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(screen.getByText("Reusable email deleted successfully.")).toBeInTheDocument(),
    );

    await user.click(screen.getByRole("button", { name: "Open Second template" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Close editor" })).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: "Close editor" }));
    await user.click(screen.getByRole("button", { name: "Discard" }));

    await waitFor(() =>
      expect(screen.queryByText("Reusable email deleted successfully.")).not.toBeInTheDocument(),
    );
  });
});
