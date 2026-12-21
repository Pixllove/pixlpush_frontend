import { emailApi } from "@/lib/projects/api";

/**
 * Completes the current frontend draft -> reusable-email conversion flow.
 *
 * The backend currently exposes create-template and delete-campaign as
 * separate operations. If deleting the source draft fails, remove the newly
 * created template as a best-effort rollback so the user is not left with two
 * copies after a failed conversion.
 */
export async function finalizeReusableEmailConversion(
  projectId: string,
  draftId: string,
  templateId: string,
) {
  try {
    await emailApi.campaigns.delete(projectId, draftId);
  } catch (error) {
    await emailApi.templates.delete(projectId, templateId).catch(() => undefined);
    throw error;
  }
}
