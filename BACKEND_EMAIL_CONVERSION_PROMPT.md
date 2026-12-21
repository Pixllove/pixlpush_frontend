# Backend prompt: make draft-to-reusable-email conversion atomic

PixlPush currently has separate frontend calls for creating a reusable email and deleting the source draft. Implement a backend conversion operation so the two records cannot become duplicated or inconsistent.

## Required behavior

Add an authenticated endpoint such as:

`POST /projects/:projectId/email-campaigns/:campaignId/convert-to-template`

The endpoint must:

1. Verify the campaign belongs to the project and is still a draft.
2. Copy the campaign's current subject, HTML/text content, editor, design, source language, translations, fallback language, and name into a new reusable email/template.
3. Remove the source draft from the draft campaign list in the same database transaction. Prefer a soft-delete/status transition if that is the existing campaign retention policy.
4. Return the created reusable email plus `sourceCampaignId`.
5. Be idempotent. Repeating the request for a campaign that was already converted must return the original reusable email and must not create a second template.
6. Reject sent, scheduled, archived, deleted, or foreign-project campaigns with the existing structured error contract.

## List and data requirements

- Draft campaign listings must exclude converted/deleted source campaigns.
- Reusable-email listings must contain the created template exactly once.
- Persist a durable relation such as `convertedToTemplateId` on the campaign or `sourceCampaignId` on the template so the UI and repair tooling can identify conversions without comparing names or subjects.
- Add a one-time repair/migration command for legacy duplicate pairs where the relation is known. Do not infer identity solely from matching names or subjects unless the product owner explicitly approves that cleanup rule.

## Tests

Add unit/integration coverage for:

- Successful conversion removes the draft and creates one reusable email.
- Transaction rollback leaves no orphan template or partially converted draft.
- Repeating the same conversion is idempotent.
- A non-draft or foreign-project campaign is rejected.
- Draft and reusable list endpoints return the correct records after conversion.
- Existing journeys/campaigns that reference the original content continue to work.

After implementation, expose the endpoint in the frontend API client as `emailApi.campaigns.convertToTemplate(projectId, campaignId)`. The frontend can then replace its temporary create-template/delete-draft sequence with this single operation.
