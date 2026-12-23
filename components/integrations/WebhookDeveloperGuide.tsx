"use client";

import { useState, type FormEvent } from "react";
import {
  CloseRounded,
  EmailRounded,
  OpenInNewRounded,
  SmartToyRounded,
} from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Drawer,
  IconButton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import Link from "next/link";
import { onboardingApi } from "@/lib/projects/api";
import { FEED_FETCH, FEED_FETCH_SIZE, FEED_MAX_MB, FEED_PAGE, FEED_TIMEOUT_SECONDS } from "@/lib/webhook-feed";
import { useTranslation } from "@/components/i18n/LanguageProvider";
import WebhookStackGuide, { referenceSteps } from "./WebhookStackGuide";
import CodeBlock from "@/components/docs/CodeBlock";

const guideText = (isGerman: boolean, key: string) => {
  const en: Record<string, string> = {
    emailDeveloper: "Email developer", copied: "AI prompt copied", copyPrompt: "Copy AI prompt", docs: "Go to developer docs", hide: "Hide instructions", preview: "Preview instructions", emailTitle: "Email your developer", close: "Close email panel", emailIntro: "We’ll email the Webhook setup steps and developer documentation link for this project.", sent: "Instructions sent to {{email}}.", done: "Done", developerEmail: "Developer email", cancel: "Cancel", sending: "Sending…", sendEmail: "Send email", setup: "Step-by-step setup (without the AI prompt)", response: "Response format", fields: "Fields", field: "Field", required: "Required", what: "What it is", profile: "Profile fields (inside user)", key: "Key", send: "What to send", events: "Event names", when: "When this happens", sendEvent: "Send event_name", anything: "Anything else", anythingHelp: "Any other name is saved too and can be used in segments and journeys.", history: "History from your previous tool (optional)", paging: "Paging", emailError: "The email could not be sent. Please try again.",
  };
  const de: Record<string, string> = {
    emailDeveloper: "Entwickler per E-Mail informieren", copied: "KI-Prompt kopiert", copyPrompt: "KI-Prompt kopieren", docs: "Entwicklerdokumentation öffnen", hide: "Anleitung ausblenden", preview: "Anleitung anzeigen", emailTitle: "Deinem Entwickler eine E-Mail senden", close: "E-Mail-Bereich schließen", emailIntro: "Wir senden die Webhook-Einrichtungsschritte und den Link zur Entwicklerdokumentation für dieses Projekt per E-Mail.", sent: "Anleitung an {{email}} gesendet.", done: "Fertig", developerEmail: "E-Mail des Entwicklers", cancel: "Abbrechen", sending: "Wird gesendet…", sendEmail: "E-Mail senden", setup: "Schritt-für-Schritt-Einrichtung (ohne KI-Prompt)", response: "Antwortformat", fields: "Felder", field: "Feld", required: "Erforderlich", what: "Bedeutung", profile: "Profilfelder (innerhalb von user)", key: "Schlüssel", send: "Was gesendet wird", events: "Ereignisnamen", when: "Wenn dies passiert", sendEvent: "event_name senden", anything: "Sonstiges", anythingHelp: "Jeder andere Name wird ebenfalls gespeichert und kann in Segmenten und Journeys verwendet werden.", history: "Verlauf aus deinem vorherigen Tool (optional)", paging: "Seitennavigation", emailError: "Die E-Mail konnte nicht gesendet werden. Bitte versuche es erneut.",
  };
  return (isGerman ? de : en)[key];
};

/** One source for the on-screen guide and the copied AI prompt, so they never drift apart. */
const EXAMPLE = `{
  "data": [
    {
      "id": "evt_1001",
      "event_name": "subscription_canceled",
      "user_id": "12345",
      "time": "2026-11-24T10:00:00Z",
      "product_id": "premium_monthly",
      "billing_period": "monthly",
      "transaction": { "expires": "2026-12-24T10:00:00Z" },
      "user": {
        "email": "ana@example.com",
        "name": "Ana",
        "language": "en",
        "country": "DE",
        "region": "Berlin",
        "timezone": "Europe/Berlin",
        "user_type": "premium",
        "account_status": "active",
        "platform": "ios",
        "email_consent": true,
        "push_consent": true
      },
      "devices": [
        {
          "push_token": "<the stored FCM registration token>",
          "push_provider": "fcm",
          "platform": "android",
          "device_model": "Pixel 9",
          "os_version": "16",
          "app_version": "2.1.0",
          "push_permission": "granted",
          "last_active_at": "2026-11-24T09:58:00Z"
        }
      ]
    },
    {
      "id": "msg_2001_opened",
      "event_name": "message_opened",
      "user_id": "12345",
      "time": "2026-11-20T09:15:00Z",
      "channel": "email",
      "message_id": "msg_2001",
      "campaign_id": "spring_sale",
      "campaign_name": "Spring Sale"
    }
  ],
  "next": null
}`;

const FIELDS: [string, string, string][] = [
  ["id", "Yes", "A unique, stable id for this event. If the same id is sent again, PixlPush ignores the repeat."],
  ["event_name", "Yes", "What happened. Use a name from the lists below, or your own name."],
  ["user_id", "Yes", "The user’s id in your system."],
  ["custom_user_id", "No", "Your app’s own user id, when user_id comes from a billing tool. It wins when set."],
  ["time", "Yes", "When it really happened: ISO date, or Unix seconds or milliseconds."],
  ["product_id", "For subscription events", "Which plan or product, e.g. premium_monthly."],
  ["billing_period", "Recommended", "weekly, monthly, quarterly, yearly or one_time (coin packs and other one-time payments)."],
  ["transaction.expires", "No", "When access ends, for cancellations and expiries."],
  ["segment", "For segment events", "The segment name for segment_entered and segment_exited."],
  ["user", "Recommended", "The user’s current profile. See Profile fields."],
  ["devices", "Recommended", "The user’s complete current device list. Each device needs push_token and push_provider (fcm or apns). Optional: platform (ios, android, web), device_model, os_version, app_version, push_permission (granted, denied, provisional, not_determined) and last_active_at. Maximum 20. Tokens no longer in the list are removed; leave the key out to change nothing."],
  ["properties", "No", "Extra event details as a flat object of text, numbers or true/false."],
];

const PROFILE: [string, string][] = [
  ["email, name", "Contact details."],
  ["language", "e.g. en, de."],
  ["country, region", "Country and region or city."],
  ["timezone", "An IANA name like Asia/Karachi. Invalid values are skipped; the rest of the profile still syncs."],
  ["user_type", "e.g. free, premium, vip. Used by segment membership rules; keep the values consistent."],
  ["account_status", "e.g. active, paused, blocked, deleted. paused puts the user in the Paused account segment until it is active again."],
  ["platform", "ios, android or web. Shown until the PixlPush SDK registers the user’s device."],
  ["email_consent, push_consent", "true or false. Leave the key out when the user was never asked; PixlPush never guesses consent."],
  ["anything else", "Saved as a custom property you can use in segments."],
];

const EVENTS: [string, string][] = [
  ["A free trial starts", "trial_started"],
  ["The user cancels the trial", "trial_canceled"],
  ["The trial ends, or turns into a paid subscription", "trial_expired, trial_converted"],
  ["A paid subscription starts or renews", "subscription_started, subscription_renewed, subscription_upgraded, subscription_product_changed"],
  ["The user cancels but still has access", "subscription_canceled"],
  ["The subscription ends or is refunded", "subscription_expired, subscription_refunded"],
  ["A payment fails", "subscription_billing_retry"],
  ["The user buys something once (coins, credits, lifetime)", "purchase"],
  ["The account is paused, resumed or deleted (also send account_status: paused / active on the user)", "account_paused, account_resumed, account_deleted"],
  ["A profile, device or push token changed, or the user has no other event", "user_updated"],
  ["The user enters or leaves one of your segments (send segment)", "segment_entered, segment_exited"],
];

const HISTORY: [string, string][] = [
  ["An email or push from your previous tool was sent, delivered, opened, clicked, bounced or failed", "message_sent, message_delivered, message_opened, message_clicked, message_bounced, message_failed"],
  ["The user unsubscribed or complained (email)", "message_unsubscribed, message_complained"],
  ["The user reached a step in a journey of your previous tool", "journey_step_entered"],
];

const HISTORY_NOTE =
  "Optional. Message events need channel (email or push), message_id and campaign_id (campaign_name helps matching). journey_step_entered needs journey_id and step_id (journey_name and step_name help matching). This history is shown in PixlPush as imported: it is never counted as a PixlPush send and never sends anything. Push has no clicks in PixlPush, so push clicks are not stored.";


const DEVELOPER_DOCS = "/dashboard/developer-docs/webhook";

function aiPrompt() {
  const docs = typeof window === "undefined" ? DEVELOPER_DOCS : `${window.location.origin}${DEVELOPER_DOCS}`;
  return [
    "You are a senior backend engineer working in this repository. Implement the PixlPush server event feed in the existing application, using its actual language, framework, database, authentication and conventions.",
    "",
    "Read the PixlPush Webhook developer documentation before making changes:",
    docs,
    "",
    "Step 1 — inspect before you change anything (do not edit files yet):",
    "- Identify the language, framework, router/route layout, ORM or query builder, database engine and version, migration tool, auth middleware, logger, env/secret handling, test runner and lint/type-check commands actually used here.",
    "- Find an existing route of the same kind and copy its structure, naming, error handling and registration pattern. Reuse existing helpers (auth, logging, pagination, db client) instead of adding new ones.",
    "- Open the real schema (migrations, ORM models, or the schema file) and list the exact table and column names, their types and timezone handling for users, devices, sessions, push tokens, settings/preferences, consent, purchases/subscriptions, billing history and any message/journey history. This applies to any database: for MongoDB, Firestore, DynamoDB and similar, read the models, validators and the code that writes each collection, including nested objects and arrays. Never guess column names; quote identifiers the way this codebase does.",
    "- Build a field inventory before planning. For EVERY field below write the exact source (table.column, collection.path or relation), or \"not stored\" with the places you searched: email, name, language, country, region, timezone, user_type, account_status (map this app's own account states, e.g. a status enum, is_active, paused_at, banned, deleted_at, to active / paused / blocked / deleted), platform, email_consent, push_consent; and for each device push_token, push_provider, platform, device_model, os_version, app_version, push_permission, last_active_at. Do not stop at the users table: follow every relation, search the whole repository for writes, and look for other names, e.g. fcm_token, fcmToken, firebase_token, registration_id, device_token, push_token, apns_token, locale, app_language, lang, tz, os, device_type, is_active, deleted_at, banned, plan, role, marketing_opt_in, notifications_enabled. A field may be marked \"not stored\" only after this search.",
    "- Identify the push provider from the code that SENDS notifications (Firebase Admin, APNs, OneSignal, Expo, Web Push), not from the column name.",
    "- Find out how this backend separates apps/projects/tenants (several apps in one database, a tenant or app id column, separate deployments). Never assume there is only one.",
    "- Report a short plan with that inventory as a table: which tables become which events, the exact columns used for id/time/user_id, where each profile field comes from, which files you will add or change, and anything missing. Then implement it following that plan and the existing conventions.",
    "",
    "Requirements:",
    "- The flow has three separate parts: (1) this GET feed is a ONE-TIME history import of data that already exists (users, their purchases, segment memberships, journey steps, templates, campaigns, journeys); PixlPush reads it until next is null, then stops calling it; afterwards it reads only the changes (since) when the owner presses Sync now. (2) New purchases and subscription changes go to PixlPush through the real-time POST webhook below. (3) New users and app events come from the PixlPush SDK in the app. If the owner gives a cutoff date (e.g. PIXLPUSH_HISTORY_UNTIL), the feed returns only events before it and the real-time webhook sends everything from it.",
    "- One user, every source: user_id in the feed and in the real-time webhook must be exactly the externalUserId the app passes to PixlPush SDK identify() (usually your users table primary key). Never use an email, a device id or a provider id (OneSignal player id, RevenueCat app user id) when the SDK uses your own user id: PixlPush matches users by this id, so a different value creates a second user.",
    "- Per user, include where they are today, not only purchases: segment_entered (and segment_exited) for each segment/group/tag the user is in, and journey_step_entered for the journey and step they are on. Include people who already finished or left the journey, not only those still in it: send them at the journey's last step (its exit), so completed users are counted. Read this from whatever this app uses: its own tables, OneSignal (tags, segments, journeys), MailerLite (groups, automations), Customer.io, Braze or similar exports. Send each as a normal feed event with user_id, so PixlPush shows the segment and the journey step counts per user. In the users stage, put each user's current segment_entered and journey_step_entered events on the same page right after their user_updated event (same event ids as in the history stage), so a user arrives complete; never exceed limit, move a user that does not fit to the next page. Keep sending journey_updated when a journey changes and journey_step_entered when a user moves (with a new id per move), so the PixlPush drafts and their Started/Completed counts stay current until the owner switches the journeys to PixlPush. At the switch-over PixlPush continues each user from their latest journey_step_entered (once per journey, earlier messages marked as sent, finished users left out), so the step ids must be accurate and every move must be sent.",
    "- Add a public HTTPS GET endpoint for the PixlPush event feed. PixlPush reads it for the one-time import; do not build an outbound callback.",
    "- Require Authorization: Bearer <token>. Compare it in constant time, keep the token in environment/secret storage, and never log or return it. Return 401 for a missing or wrong token.",
    `- Accept limit, since (ISO timestamp, inclusive) and cursor query parameters. Return {"data":[...events],"next":"opaque-cursor"}; use next:null on the last page. Return 400 for invalid parameters.`,
    "- Use the limit query parameter PixlPush sends directly as your database LIMIT (limit + 1 to detect a next page); do not hardcode or cap a page size. Only reject a limit that is missing or not a positive integer, with 400.",
    `- Make each page fast: index (time, id), use a keyset query (WHERE (time, id) > cursor ORDER BY time, id LIMIT limit), never OFFSET, and select only the columns you send. A ${FEED_FETCH}-event request should return in about a second, and must finish within ${FEED_TIMEOUT_SECONDS} seconds.`,
    "- If you merge several tables with UNION / UNION ALL, give every branch identical column aliases (AS id, AS event_name, AS time, ...), not just the first one. Inside each branch, ORDER BY the real source columns (e.g. ORDER BY p.\"expirationDate\", id_expr) or wrap the union in an outer SELECT and order there; never ORDER BY an alias a branch does not define, or Postgres fails with: column \"time\" does not exist. Test the query once with since, once with a cursor, and once with limit=1 before shipping.",
    "- Return every error as JSON with a precise, human-readable reason: {\"error\":{\"code\":\"INVALID_CURSOR\",\"message\":\"cursor is not valid\"}}. Use 400 for bad parameters (name the parameter and the value rule), 401 for a missing or wrong token, and 500 only for real server failures (message like \"database query failed\", never stack traces, SQL, tokens or user data). PixlPush shows this message to the developer exactly as sent.",
    "- Order events by (time, id). Make the cursor opaque and stable, and never skip or repeat events at page boundaries or at the since boundary. If the database stores times without a timezone, compare in UTC: cast cursor and since values explicitly to UTC (e.g. ($1::timestamptz AT TIME ZONE 'UTC')), never with a plain ::timestamp cast, which uses the database session timezone and silently skips rows. Compare text ids byte by byte (on PostgreSQL add COLLATE \"C\" to the id in the keyset and in ORDER BY), so many rows sharing one timestamp page correctly. Verify: read the whole feed with limit=50 and confirm every user arrives exactly once.",
    "- Build events only from real data that already exists. Do not create new tables. Every event needs a stable unique id of at least 8 characters (derive it from the source row, e.g. purchase_<rowId>), event_name, user_id and the real time it happened.",
    "- Map billing data to the documented lifecycle events, one event per change, with the exact product_id (e.g. premium_monthly, vip_monthly), billing_period (weekly, monthly, quarterly, yearly, or one_time for one-time payments such as coin packs) and expires_at when access has an end date: start, renewal, one-time purchase (purchase), cancellation (subscription_canceled), payment failure (subscription_billing_retry), restore (subscription_restored, or purchase_restored for one-time purchases), expiry (subscription_expired / trial_expired) and refund (subscription_refunded). Use these exact event names; any other name shows as \"needs mapping\" in PixlPush until someone maps it by hand. PixlPush keeps a separate state per product and uses these for segment membership rules, so send cancellations and renewals, not only purchases. Map segment changes to segment_entered/segment_exited with segment (the segment’s name).",
    `- Always honour limit: never return more than limit events per page (the sample request uses ${FEED_FETCH_SIZE}; runtime limits are 50 on Edge and up to 2500 in Node) and keep each page under ${FEED_MAX_MB} MB.`,
    "- On every event, include user with the user’s current profile from the database: email, name, language, country, region, timezone, user_type, account_status, platform, email_consent, push_consent. Use every field the inventory found. Leave out keys you do not have; do not send null or empty strings. Send email_consent/push_consent only when the user actually made a choice (never guess). Other useful non-secret profile values may be added to user as flat custom properties; never send passwords, tokens, secrets, payment details or government ids.",
    "- On every event, also send devices next to user (not inside it) when the app stores push tokens: the user’s complete current device list, as [{push_token, push_provider, platform, device_model, os_version, app_version, push_permission, last_active_at}], at most 20, newest first. push_token and push_provider are required; include the others only when stored. Send every device when a separate table holds several per user. Send [] when the user is known to have no device, and leave devices out when the app does not store tokens.",
    "- Finding push tokens (required search; apps name and store them in many ways): (1) names: fcm_token, fcmToken, fcm, firebase_token, firebaseToken, registration_id, registrationToken, device_token, deviceToken, push_token, pushToken, notification_token, notificationToken, gcm_token, apns_token, apnsToken, expo_push_token, onesignal_id, player_id, token; (2) places: the users table, but also devices, user_devices, sessions, installations, push_subscriptions, notification_settings or preferences tables, JSON/JSONB columns, document sub-collections (Firestore, MongoDB arrays), and caches; (3) proof: find the API route the mobile app calls to save the token (often register-device, login, update-profile or a notifications endpoint) and the code that SENDS pushes (firebase-admin messaging, APNs, OneSignal, Expo); follow both to the exact storage. A user may have several tokens (one per device): send all of them, newest first. Report the exact source and how many users have at least one token.",
    "- push_provider is fcm for a Firebase registration token (Android, and iOS or web through Firebase) or apns for a raw Apple device token. Never send OneSignal player/subscription ids, Expo push tokens or browser PushSubscription objects as fcm or apns: they cannot be used; report them as not transferable (the PixlPush SDK registers those users). FCM tokens work only if PixlPush uses the same Firebase project as the app; state the app’s Firebase project id in your summary if it is in the repository, so the owner can compare.",
    "- Never put a push token in user, properties, the cursor, event ids, logs or error messages. Tokens are credentials; PixlPush removes them from user.",
    "- Push consent: PixlPush stores server-sent tokens but sends to them only after push_consent: true (or once its SDK registers the device). Send push_consent from real data, in this order: (1) the app's own setting for promotional or marketing notifications, if it has one; (2) otherwise, if the app saves the push token only AFTER the user granted the notification permission prompt (read the code that requests permission and calls getToken, and confirm a denied prompt stores no token), send push_consent: true and push_permission: \"granted\" for every user with a stored token, and say in your summary which code proves it. If the app can store a token without permission, send neither. Never send push_consent for deleted users.",
    "- Do not infer anything else: a device id format does not prove the platform, and an IP or language does not prove a country.",
    "- If several users hold the same token (shared or reinstalled device), send last_active_at; PixlPush keeps it on the latest user. Do not send devices for deleted users.",
    "- Import EVERY user, not only buyers (required): add one user_updated event per non-deleted user, including users who never purchased, are inactive, or have no push token (it updates the profile and devices and creates no activity, journey or message). Its time is when the profile or devices last changed; its id is user_<userId>_<that time in ms since 1970>, so a later change (new token, new consent, new name) is a new event and an unchanged profile is ignored. This is what keeps PixlPush current without ever re-importing history. Use a real change timestamp (e.g. updated_at). If the only timestamp also moves on every request or login, use the created time instead, and report that changes to a token will not be detected without a dedicated change timestamp; do not add one without approval. Send account_deleted for deleted users. Index the keyset for this branch: on PostgreSQL index (updated_at, id expression) and build the id from IMMUTABLE functions only (e.g. (extract(epoch from updated_at) * 1000)::bigint::text, never to_char, which cannot be indexed). Verify before shipping: read the whole feed once and confirm the number of distinct user_id values equals the number of non-deleted users. Report that count: PixlPush imports up to the plan's reachable-user limit and pauses there until the owner upgrades.",
    "- Real-time delivery (required for purchases after the import): keep the GET feed for history only, and POST each live business event to the exact Push URL displayed in Integrations → Webhook. Use POST <push URL> with Content-Type: application/json and Authorization: Bearer <push key>. Create a separate Push key on that Webhook page; it is scoped to records:write and must stay in server-side secret storage. Never put it in a browser, mobile app, logs, or source control. The feed token and Push key are different credentials for different directions.",
    "- Send one event object or {\"data\":[...]} with 1–500 events per request (2 MB request limit). Use the same complete event payload and stable id in the push request and GET feed. PixlPush deduplicates by event id across push, pull, and retries. Do not generate a new id per delivery attempt, alter an event under an existing id, or emit the same business action from multiple hooks/SDKs; this can create duplicate activity and downstream journey/notification effects. Choose one canonical event producer and use a durable outbox with a unique event id if this app already has one.",
    "- A 202 response means the valid events were stored and applied immediately; read data.accepted, data.duplicates, data.rejected, and per-event results. A mixed batch can return 202 with rejected events, so inspect those results. Do not resend a successful or duplicate event. Fix invalid payloads before retrying a 400. Retry network failures, 429, and 5xx with capped exponential backoff and jitter, always reusing the exact same ids and payloads; split requests that exceed 2 MB, without changing event ids. Handle 401/403/409 as credential or connection configuration errors, not transient retries. The endpoint rejects browser-origin requests, so call it only from your server. Never send a second notification or track the same business event again in a client SDK just because it was pushed to PixlPush.",
    "- Templates, campaigns and journeys (send them if this app has its own push or email tool): first find where the app stores them (template, notification, campaign, journey, flow, automation tables; read the admin routes that create them and the code that sends). Then add content events, which have NO user_id: push_template_updated with push_template {id, name, title, body, image_url, deep_link, translations: {\"de\": {title, body}}}; email_template_updated with email_template {id, name, subject, preview_text, html, text}; segment_definition_updated with segment_definition {id, name, namespace} when the source stores named segments (PixlPush makes each one a Lifecycle segment of the same name; send segment_entered/segment_exited with segment = that exact name); push_campaign_updated / email_campaign_updated with push_campaign / email_campaign {id, name, template_id, sent_at} for campaigns already sent to an audience; journey_updated with journey {id, name, steps: [{id, type: send_push | send_email | wait | exit | (anything else, listed as not imported), template_id, amount, unit: minutes | hours | days}], stats: {started, completed, active, paused, deleted, steps: {<step id>: {active, paused, deleted, completed, sent, clicks, opened, email_clicks}}}}. stats are the journey's own totals exactly as this app's journey screens show them (started = everyone who ever entered, completed = finished, sent/clicks per message step); PixlPush shows them as they are, so read them from the same tables and code the admin screens use. Also add three endpoints on the same feed route (same Bearer token): (1) GET <feed URL>?content=1&limit&cursor returns ONLY content events (templates, segments, campaigns, journeys with their current stats, no user events), whatever their time, paged with next, ignoring since; there a journey's id and time include its latest run or stats change (e.g. journey_<id>_<latest run update in ms>), so new counts are a new event. PixlPush reads it at the start of every Sync now so journey counts stay fresh. (2) POST <feed URL>/hold with body {journey_ids: [...]} pauses those journeys exactly the way the app's own Pause button does (the journey and its running runs) and answers {held_at: ISO time, paused: [ids this call paused; not ones already paused]}. (3) POST <feed URL>/release with the same body resumes those journeys the way the app's own Resume button does. Both are safe to repeat. (4) GET <feed URL>/participants?journey_ids=1,2&limit=1000&cursor= returns {data: [{user_id, journey_id, step_id, status, entered_at}], next} listing ONLY people still inside those journeys (active or paused) at the step they are on now, never people who finished, exited, failed or were deleted; paged by a stable cursor (e.g. the participant row id). PixlPush reads it right after /hold so it moves exactly the people the journeys held. With finished=1 the same endpoint lists EVERYONE who was ever in those journeys (any status, step_id may be null) and adds finished: true to the answer; PixlPush records each of them as an earlier entry so nobody starts a journey a second time, even if the history feed missed them. PixlPush calls /hold when the owner presses Switch journeys to PixlPush (then reads /participants and resumes each of them at the step they stopped on) and /release on Switch back. Use the item's real id, and the change time for time; build the event id from both (e.g. tpl_<id>_<updated_at in ms>) so an edit is a new event and an unchanged item is ignored. Text stored per language goes in translations, with the main language in title/body. PixlPush imports templates, imports campaigns as already completed (never sent again) and journeys as drafts (nothing runs until someone activates them); a template must be sent (any time) for the journeys and campaigns that use it.",
    "- Include journey audiences in every journey_updated content event: journey.segments is an array of the source system's segment names or stable keys/ids that this journey targets. Inspect the actual journey audience configuration and the source app's schema or API; if the app gets journeys or segments from an existing CRM or messaging tool, read their real relationship there. Do not invent names, use PixlPush ids, or assume PixlPush-owned tables. Use values that match the segment_definition_updated id/name or the active Webhook mapping's sourceName/key. If the journey has no saved segment audience, omit segments or send an empty array. This works with any customer backend and provider. PixlPush resolves values through the active mapping to the selected Lifecycle segment, or by matching an existing Lifecycle segment name; if the segment or mapping arrives later, PixlPush resolves imported drafts when it becomes available. Existing journey audiences and activated journeys are not overwritten.",
    "- Who received what: for each recipient of those campaigns and journeys send message_sent, message_delivered, message_opened, message_clicked, message_bounced or message_failed with user_id, channel, a stable message_id (one per recipient and campaign) and the campaign's campaign_id, plus journey_step_entered with journey_id and step_id. PixlPush attaches each to the imported campaign by campaign_id. Do NOT send the app's automatic one-person notifications (e.g. 'you got a like', password resets) as campaigns or history: only real campaigns sent to an audience and journey messages.",
    "- Optional, only if this app has message or journey history: send message_sent/_delivered/_opened/_clicked/_bounced/_failed/_unsubscribed/_complained with channel, message_id, campaign_id, campaign_name, and journey_step_entered with journey_id, journey_name, step_id, step_name.",
    "- First import in stages (protocol 2, required for the progress bar and time estimate). PixlPush adds protocol=2 to every pull. Treat a request with protocol=2 and no since and no cursor as the start of the first import: take snapshot_at = now, and count ALL users, deleted ones and users without an updated time included (use the created time for them; the users stage sends every one, deleted users with account_status deleted; skip no user), and send that same source_user_total on every page of the import, never a recount: PixlPush freezes the count when the import starts and stops reading once users_processed reaches it (users who register later arrive through the real-time webhook and the SDK); on the last page (next null) send sync { phase: complete, source_user_total: the same count, users_processed: the same count }, and on a protocol=2 pull that carries an older time-ordered cursor (an import that began before protocol 2) keep that cursor and still send sync { phase: users, source_user_total: all users, users_processed: users whose time <= the last event time on this page } (cache both counts 30 seconds), so a running import shows progress without restarting, with exactly the same WHERE as that stage and updated_at <= snapshot_at (one COUNT, only at this start; above ~1M rows you may use a fast estimate and send source_user_total_exact: false). Then return the import in this order, one stage after another, each with keyset paging: (1) definitions without user data: push/email templates, segment_definition_updated, push/email campaigns, journeys; (2) users, one complete user at a time: for each user (updated_at <= snapshot_at) send their user_updated (profile and devices) followed directly by ALL of that user's data: purchases and subscription events, segment_entered and segment_exited for their segments, journey_step_entered for every journey they take or took part in (their participant record and current step), and message_* for campaigns sent to them. Load that data for the whole page of users at once (one query per kind with user_id IN (...)), never one query per user. Never return more than limit events: if a user and their data do not fit, end the page and keep in the cursor how many of that user's events were already sent, so the next page continues the same user exactly where it stopped (order each user's events by time, id). A user counts as processed only once all their data has been sent. After the last user, return next: null with phase complete: PixlPush stops when users_processed reaches source_user_total, so there is no catch-up stage (changes made during the import arrive through the real-time webhook). A feed without protocol 2 is read until its events reach the time the import started. There is no separate history stage: a customer without journeys and one with journeys get the same exact x-of-N-users progress. Skip stages your app has no data for. Keep the state in the opaque next cursor (stage, keyset position, source_user_total, users_processed, snapshot_at), so your server stores nothing and a retry resumes exactly. A request with since and no cursor is the normal 2-minute incremental pull: answer it as before.",
    "- With protocol=2, add to every first-import page: sync: { protocol_version: 2, phase: templates | segments | campaigns | journeys | users | complete (the stage the next cursor continues), phase_label, source_user_total, source_user_total_exact, users_processed (complete users sent so far in the users stage), snapshot_at, updated_at }. Send the same source_user_total on every page. On the last users page return next: null and phase: complete. Speed: give journey_updated an id that changes only when the journey definition changes (its steps, name or segments), never when people move through it, and compute journey stats only on journey pages, never on user pages; otherwise every page carries fresh journey events and the import slows down. Do not calculate a time estimate: PixlPush measures the import speed and shows it. Feeds that ignore protocol keep working without the progress bar.",
    "- Use only fields and event names from the PixlPush documentation. Do not add a second poller for real-time delivery, trigger notifications from the event-forwarding handler, or create duplicate event producers. Reuse the application's existing durable outbox/queue when available; otherwise add only the smallest server-side retry mechanism that follows the idempotency rules above. Never hold the customer's main request open while calling PixlPush.",
    "- Add focused tests for auth, serialization (including every profile field, devices with none, one and several tokens, tokens never appearing in user or properties, and consent rules), since filtering, page boundaries, stable ordering and the final-page response. Add the route and the token variable to the project’s setup docs.",
    "- Finish with a coverage report from a read-only count on a non-production database when one is available: for each inventory field, the source, how many users have it out of the total, and whether it is sent, e.g. \"push_token: users.fcm_token, 66,647 of 86,534, sent as devices\". List separately every field that is not stored. If you found a stored field that is not sent, fix it before finishing. Compare one real event with its database row, with tokens masked.",
    "- After implementing, run the relevant checks and summarize changed files, configuration and deployment steps. Do not claim checks passed unless you ran them.",
    "",
    "Several PixlPush projects (one customer can connect many):",
    "- Each PixlPush project is connected to its own feed URL and its own token, and PixlPush syncs every project independently and at the same time. Never hardcode one project/app id and never reuse one token for several projects.",
    "- If this backend serves several apps or tenants, either deploy one feed per app or route by a path segment (e.g. /pixlpush/<appKey>/events), each with its own secret (e.g. PIXLPUSH_FEED_TOKEN_<APP>). Resolve the app from the URL, check the token that belongs to that app only, and filter every query by that app, so one project can never receive another project's users.",
    "- Event ids must be unique within a feed; prefixing them with the source table (purchase_<rowId>) is enough. Cursors are per feed: never share cursor state, caches or global variables between apps.",
    "- Test two apps side by side: each URL with its own token returns only its own users, and a token of app A is rejected (401) on app B's URL.",
    "",
    "Plan limits (enforced by PixlPush, not by your feed):",
    "- PixlPush stops importing as soon as the project's plan reaches its reachable-user limit: it stops calling your feed, keeps no queue of extra users, and asks the owner to upgrade. After an upgrade it calls your feed again with since=<time of the first user it could not import> and continues from there.",
    "- So your feed must return the same events again for an earlier since, with the same ids (PixlPush ignores the ones it already has). Do not track what PixlPush has imported, do not skip events you sent before, and do not add your own throttling, queue or limit logic.",
    "",
    "PixlPush endpoint contract:",
    `GET https://your-domain.example/pixlpush/events?limit=${FEED_FETCH_SIZE}&since=<ISO timestamp>&cursor=<opaque cursor>`,
    "Authorization: Bearer <secret token>",
    "Accept: application/json",
    "POST <exact Push URL copied from Integrations → Webhook>",
    "Authorization: Bearer <server-only Push key for the Webhook source, records:write>",
    "Content-Type: application/json",
    "Body: one event object or {\"data\":[...]} (1–500 events; max request size 2 MB)",
    "",
    "Example response:",
    EXAMPLE,
    "",
    "Reference implementation (Node.js + Express + PostgreSQL; the Webhook page and the developer docs show the same steps for Python, PHP, Ruby, Go, Java, Kotlin, C#, Rust, Elixir and MySQL, SQL Server, SQLite, Oracle, MongoDB, Firestore, DynamoDB). It shows the shape only: adapt it to this codebase's real framework, tables and columns found in Step 1, and keep every requirement above.",
    ...referenceSteps().flatMap((step, i) => [`${i + 1}. ${step.title}: ${step.text}`, ...(step.code ? ["```" + (step.lang ?? ""), step.code, "```"] : []), ""]),
  ].join("\n");
}

const code = {
  fontFamily: "var(--pp-mono)",
  fontSize: "var(--fs-12)",
} as const;


export default function WebhookDeveloperGuide({
  projectId,
}: {
  projectId?: string;
}) {
  const { language } = useTranslation();
  const de = language === "de";
  const [open, setOpen] = useState(false);
  const [promptCopied, setPromptCopied] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [developerEmail, setDeveloperEmail] = useState("");
  const [emailSending, setEmailSending] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [emailError, setEmailError] = useState("");
  const validDeveloperEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
    developerEmail.trim(),
  );
  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(aiPrompt());
      setPromptCopied(true);
      setTimeout(() => setPromptCopied(false), 2000);
    } catch {
      setOpen(true);
    }
  };
  const sendEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!projectId || emailSending) return;
    setEmailSending(true);
    setEmailError("");
    try {
      await onboardingApi.sendWebhookInstructions(
        projectId,
        developerEmail.trim(),
      );
      setEmailSent(true);
    } catch (error) {
      setEmailError(
        error instanceof Error
          ? error.message
          : guideText(de, "emailError"),
      );
    } finally {
      setEmailSending(false);
    }
  };
  const openEmailPanel = () => {
    setEmailSent(false);
    setEmailError("");
    setEmailOpen(true);
  };

  return (
    <Stack gap={1.5} sx={{ mt: 1 }}>
      <Stack direction="row" gap={1} flexWrap="wrap">
        <Button
          size="small"
          variant="contained"
          startIcon={<EmailRounded />}
          onClick={openEmailPanel}
          disabled={!projectId}
        >
          {guideText(de, "emailDeveloper")}
        </Button>
        <Button
          size="small"
          startIcon={<SmartToyRounded />}
          onClick={() => void copyPrompt()}
        >
          {promptCopied ? guideText(de, "copied") : guideText(de, "copyPrompt")}
        </Button>
        <Button
          size="small"
          component={Link}
          href={DEVELOPER_DOCS}
          endIcon={<OpenInNewRounded />}
        >
          {guideText(de, "docs")}
        </Button>
        <Button size="small" onClick={() => setOpen((value) => !value)}>
          {open ? guideText(de, "hide") : guideText(de, "preview")}
        </Button>
      </Stack>
      <Drawer
        anchor="right"
        open={emailOpen}
        onClose={() => !emailSending && setEmailOpen(false)}
        PaperProps={{
          sx: {
            width: { xs: "100%", sm: 460 },
            p: { xs: 2.5, sm: 3 },
            boxSizing: "border-box",
          },
        }}
      >
        <Stack
          component="form"
          onSubmit={sendEmail}
          gap={2}
          sx={{ height: "100%" }}
        >
          <Stack
            direction="row"
            alignItems="center"
            justifyContent="space-between"
          >
            <Typography variant="h5">{guideText(de, "emailTitle")}</Typography>
            <IconButton
              aria-label={guideText(de, "close")}
              onClick={() => setEmailOpen(false)}
              disabled={emailSending}
            >
              <CloseRounded />
            </IconButton>
          </Stack>
          <Typography variant="body2" color="text.secondary">
            {guideText(de, "emailIntro")}
          </Typography>
          {emailError && <Alert severity="error">{emailError}</Alert>}
          {emailSent ? (
            <Stack gap={2}>
              <Alert severity="success">
                {guideText(de, "sent").replace("{{email}}", developerEmail.trim())}
              </Alert>
              <Button
                variant="contained"
                onClick={() => setEmailOpen(false)}
                sx={{ alignSelf: "flex-start" }}
              >
                {guideText(de, "done")}
              </Button>
            </Stack>
          ) : (
            <>
              <TextField
                label={guideText(de, "developerEmail")}
                type="email"
                required
                autoFocus
                fullWidth
                value={developerEmail}
                onChange={(event) => setDeveloperEmail(event.target.value)}
                placeholder="developer@example.com"
              />
              <Box sx={{ flex: 1 }} />
              <Stack direction="row" justifyContent="flex-end" gap={1}>
                <Button
                  onClick={() => setEmailOpen(false)}
                  disabled={emailSending}
                >
                  {guideText(de, "cancel")}
                </Button>
                <Button
                  type="submit"
                  variant="contained"
                  startIcon={<EmailRounded />}
                  disabled={!projectId || emailSending || !validDeveloperEmail}
                >
                  {emailSending ? guideText(de, "sending") : guideText(de, "sendEmail")}
                </Button>
              </Stack>
            </>
          )}
        </Stack>
      </Drawer>
      {open && (
        <Stack
          gap={2.5}
          sx={{
            p: { xs: 2, sm: 2.5 },
            border: "1px solid",
            borderColor: "divider",
            borderRadius: 2,
            bgcolor: "background.paper",
          }}
        >
          <Box>
            <Typography variant="subtitle1">{guideText(de, "setup")}</Typography>
            <Box sx={{ mt: 1.5 }}><WebhookStackGuide /></Box>
          </Box>

          <Box>
            <Typography variant="subtitle1" sx={{ mb: 1 }}>
              {guideText(de, "response")}
            </Typography>
            <CodeBlock code={EXAMPLE} language="JSON" />
          </Box>

          <Box sx={{ overflowX: "auto" }}>
            <Typography variant="subtitle1" sx={{ mb: 1 }}>
              {guideText(de, "fields")}
            </Typography>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>{guideText(de, "field")}</TableCell>
                  <TableCell>{guideText(de, "required")}</TableCell>
                  <TableCell>{guideText(de, "what")}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {FIELDS.map(([name, required, about]) => (
                  <TableRow key={name}>
                    <TableCell sx={code}>{name}</TableCell>
                    <TableCell>{required}</TableCell>
                    <TableCell>{about}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>

          <Box sx={{ overflowX: "auto" }}>
            <Typography variant="subtitle1" sx={{ mb: 1 }}>
              {guideText(de, "profile")}
            </Typography>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>{guideText(de, "key")}</TableCell>
                  <TableCell>{guideText(de, "send")}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {PROFILE.map(([key, about]) => (
                  <TableRow key={key}>
                    <TableCell sx={code}>{key}</TableCell>
                    <TableCell>{about}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>

          <Box sx={{ overflowX: "auto" }}>
            <Typography variant="subtitle1" sx={{ mb: 1 }}>
              {guideText(de, "events")}
            </Typography>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>{guideText(de, "when")}</TableCell>
                  <TableCell>{guideText(de, "sendEvent")}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {EVENTS.map(([when, names]) => (
                  <TableRow key={when}>
                    <TableCell>{when}</TableCell>
                    <TableCell sx={{ ...code, overflowWrap: "anywhere" }}>
                      {names}
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow>
                  <TableCell>{guideText(de, "anything")}</TableCell>
                  <TableCell>
                    {guideText(de, "anythingHelp")}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </Box>

          <Box sx={{ overflowX: "auto" }}>
            <Typography variant="subtitle1" sx={{ mb: 1 }}>
              {guideText(de, "history")}
            </Typography>
            <Table size="small">
              <TableBody>
                {HISTORY.map(([when, names]) => (
                  <TableRow key={when}>
                    <TableCell>{when}</TableCell>
                    <TableCell sx={{ ...code, overflowWrap: "anywhere" }}>
                      {names}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              {HISTORY_NOTE}
            </Typography>
          </Box>

        </Stack>
      )}
    </Stack>
  );
}
