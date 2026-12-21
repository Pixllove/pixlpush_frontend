import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/projects/api", () => ({
  emailApi: {
    campaigns: { delete: vi.fn() },
    templates: { delete: vi.fn() },
  },
}));

import { emailApi } from "@/lib/projects/api";
import { finalizeReusableEmailConversion } from "@/lib/projects/email-conversion";

const deleteDraft = vi.mocked(emailApi.campaigns.delete);
const deleteTemplate = vi.mocked(emailApi.templates.delete);

describe("reusable email conversion", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    deleteDraft.mockResolvedValue(undefined);
    deleteTemplate.mockResolvedValue(undefined);
  });

  it("removes the source draft after creating its reusable email", async () => {
    await finalizeReusableEmailConversion("project-1", "draft-1", "template-1");

    expect(deleteDraft).toHaveBeenCalledWith("project-1", "draft-1");
    expect(deleteTemplate).not.toHaveBeenCalled();
  });

  it("rolls back the reusable email when the source draft cannot be removed", async () => {
    const failure = new Error("Draft could not be removed");
    deleteDraft.mockRejectedValueOnce(failure);

    await expect(
      finalizeReusableEmailConversion("project-1", "draft-1", "template-1"),
    ).rejects.toBe(failure);

    expect(deleteTemplate).toHaveBeenCalledWith("project-1", "template-1");
  });
});
