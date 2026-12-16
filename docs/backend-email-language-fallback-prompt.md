# Backend implementation prompt: email language fallback

Implement the email-language delivery behavior used by the PixlPush frontend.

## Required behavior

Each email has:

- `sourceLanguage`: the language represented by the top-level `subject` and `html` fields.
- `subject` and `html`: the canonical source-language version.
- `translations`: a map of language code to `{ subject, html }`. It must include the source version after normalization/saving.
- `fallbackLanguage`: an optional explicit per-email fallback override. `null` means “use the project policy”; it must never silently become the editor’s currently selected language.

The project language settings are:

- `defaultLanguageEnabled: boolean`
- `defaultLanguage: string | null`

When the project default is enabled, `defaultLanguage` is the project delivery fallback and may also be used by the frontend as the default language for newly created editors.

Resolve the final email version separately for every recipient, in this order:

1. Normalize the recipient’s preferred language/locale (`fr-FR` should match `fr`) and use that translation when it exists and has a non-empty subject and HTML.
2. If `fallbackLanguage` is explicitly set for the email and has a valid non-empty version, use it.
3. If the project default is enabled and `defaultLanguage` has a valid non-empty version, use it.
4. If no previous choice is available, randomly select one valid non-empty language version from the email. Do not fail the send because the recipient language is missing. The random choice must be made separately for each recipient resolution and must include only valid versions. If there is only one valid version, use it directly.

Random selection must happen in the backend, never in the frontend. The frontend represents this policy by sending `fallbackLanguage: null`. Use an unbiased selection method such as `crypto.randomInt(0, validVersions.length)`, and record the selected language.

The currently selected language in the frontend editor must never control delivery routing. Delivery must use `sourceLanguage`, `translations`, the recipient language, the optional per-email override, and the project default policy.

## API and persistence changes

Update email template, email campaign, journey-email, preview/test-send, scheduled-send, and worker contracts to accept and return `sourceLanguage`.

The existing frontend endpoints are:

- `GET /api/projects/:projectId/email-templates/languages`
- `PATCH /api/projects/:projectId/email-templates/default-language`
- `POST /api/projects/:projectId/email-templates`
- `PATCH /api/projects/:projectId/email-templates/:templateId`
- `POST /api/projects/:projectId/email-campaigns`
- `PATCH /api/projects/:projectId/email-campaigns/:campaignId`
- `POST /api/projects/:projectId/email-templates/test`

Keep `fallbackLanguage: null` as a meaningful value. Do not replace it with `sourceLanguage`, `en`, or the language selected in the editor.

Validate on create/update:

- `sourceLanguage` is a supported language code, or derive it only for legacy records.
- Every translation has a supported language code and non-empty subject/HTML before it can be selected for delivery.
- An explicit `fallbackLanguage` must point to a valid stored version; otherwise return a validation error or ignore it consistently, but never send an empty version.
- If the source version is missing from `translations`, add/normalize it from top-level `subject` and `html`.

Return `sourceLanguage`, `translations`, and `fallbackLanguage` from template and campaign detail/list responses wherever the frontend edits or sends the content.

## Legacy-data migration

Backfill `sourceLanguage` for existing records. Prefer, in order:

1. A translation whose subject and HTML exactly match the existing top-level subject and HTML.
2. The existing valid `fallbackLanguage` if that version matches the top-level content.
3. The enabled project default if that version matches the top-level content.
4. A deterministic first valid translation by language code.

Then ensure the top-level content is copied into `translations[sourceLanguage]`. Do not discard existing translations.

## Delivery integration

Use one shared resolver in every path that renders or sends an email:

- immediate campaign sends;
- scheduled campaign workers;
- journey email steps;
- reusable-template sends;
- preview/test sends;
- retries and idempotent reprocessing.

Resolve the language at render/send time from the recipient, not when the campaign is created. For queued jobs, either resolve at send time or persist the selected language and resolved content in the send snapshot so retries use the same content.

Record delivery metadata such as `requestedLanguage`, `selectedLanguage`, and `fallbackReason` (`recipient_translation`, `explicit_email_fallback`, `project_default`, or `any_available`) for debugging and analytics. Do not log message bodies or personal data unnecessarily.

## Tests required

Add unit and integration tests covering:

1. Project default `de`, versions `de`, `fr`, and `ar`; recipient `fr` receives French.
2. Project default `de`, recipient `es` with no Spanish version receives German.
3. Project default `de`, recipient `ar` receives Arabic.
4. Project default disabled, recipient `es` with no Spanish version receives any valid available version and the send succeeds.
5. Project default enabled but its version is missing/empty; the resolver falls through to any valid version and never sends empty content.
6. `fr-FR` matches `fr`; language matching is case/format normalized.
7. An explicit valid per-email fallback is honored after the recipient version and before the project default.
8. An invalid per-email fallback cannot select an empty or missing version.
9. Changing the frontend editor from German to French does not change `sourceLanguage` or delivery routing.
10. Preview/test sends and journey sends use the same resolver as normal campaign sends.
11. Legacy records are normalized without losing translations.
12. Retries are idempotent and do not choose a different language after a language has been persisted in a send snapshot.
13. With no recipient translation, no explicit fallback, and no project default, multiple valid versions are eligible and the resolver selects from them randomly; the selected language and resolved content are then persisted for retry consistency.

Run the complete backend typecheck, lint, unit tests, integration tests, and migration validation with PostgreSQL available.
