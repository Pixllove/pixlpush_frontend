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
  ["account_status", "e.g. active, paused, blocked, deleted."],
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
  ["The account is paused, resumed or deleted", "account_paused, account_resumed, account_deleted"],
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

/** Step-by-step setup with code. Example stack: Node.js + Express + PostgreSQL; the same shape works in any backend. */
const GUIDE: { title: string; text: string; code?: string; lang?: string }[] = [
  {
    title: "Know your data",
    text: "Open your real schema and note the tables PixlPush needs. Most apps have something like this; use your own table and column names in every step below.",
    lang: "sql",
    code: `-- Example tables (yours will differ)
users      (id, email, name, language, country, timezone, plan,
            is_deleted, push_opt_in, created_at, updated_at)
devices    (id, user_id, fcm_token, platform, app_version, updated_at)
purchases  (id, user_id, product_id, billing_period, status,
            created_at, updated_at, expires_at)`,
  },
  {
    title: "Create a secret token",
    text: "PixlPush sends this token on every request. Keep it in your server's secrets, never in app code or git.",
    lang: "bash",
    code: `openssl rand -hex 32

# .env
PIXLPUSH_FEED_TOKEN=<the value above>`,
  },
  {
    title: "Add the route and check the token",
    text: "One public GET route next to your other routes. Compare the token in constant time and answer 401 as JSON when it is wrong.",
    lang: "js",
    code: `import crypto from "node:crypto";

function pixlpushAuth(req, res, next) {
  const sent = Buffer.from((req.headers.authorization ?? "").replace(/^Bearer /, ""));
  const real = Buffer.from(process.env.PIXLPUSH_FEED_TOKEN);
  if (sent.length !== real.length || !crypto.timingSafeEqual(sent, real)) {
    return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "token is missing or wrong" } });
  }
  next();
}

app.get("/pixlpush/events", pixlpushAuth, feed);`,
  },
  {
    title: "Read limit, since and cursor",
    text: "limit is the page size PixlPush asks for: use it as your LIMIT. since (optional) is an ISO time, inclusive. cursor is the value you returned as next. Bad values get a 400 that names the parameter.",
    lang: "js",
    code: `async function feed(req, res) {
  const limit = Number(req.query.limit);
  if (!Number.isInteger(limit) || limit < 1) {
    return res.status(400).json({ error: { code: "INVALID_LIMIT", message: "limit must be a positive integer" } });
  }
  const since = req.query.since ? new Date(req.query.since) : new Date(0);
  let after = { time: new Date(0).toISOString(), id: "" };
  if (req.query.cursor) {
    try { after = JSON.parse(Buffer.from(req.query.cursor, "base64url").toString()); }
    catch { return res.status(400).json({ error: { code: "INVALID_CURSOR", message: "cursor is not valid" } }); }
  }
  // …steps 5–7
}`,
  },
  {
    title: "Query one page (keyset, no OFFSET)",
    text: "Turn every row into an event with a stable id, an event_name, user_id and the real time. One user_updated per user (so users without purchases come too) plus one event per purchase. Every UNION part uses the same column names.",
    lang: "sql",
    code: `SELECT * FROM (
  SELECT 'user_' || u.id || '_' || (extract(epoch from u.updated_at) * 1000)::bigint AS id,
         CASE WHEN u.is_deleted THEN 'account_deleted' ELSE 'user_updated' END AS event_name,
         u.id::text AS user_id, u.updated_at AS time,
         NULL AS product_id, NULL AS billing_period, NULL AS expires_at
  FROM users u
  UNION ALL
  SELECT 'purchase_' || p.id || '_' || p.status,
         CASE p.status WHEN 'active'   THEN 'subscription_started'
                       WHEN 'renewed'  THEN 'subscription_renewed'
                       WHEN 'canceled' THEN 'subscription_canceled'
                       WHEN 'expired'  THEN 'subscription_expired'
                       ELSE 'purchase' END,
         p.user_id::text, p.updated_at,    -- when the status last changed
         p.product_id, p.billing_period, p.expires_at
  FROM purchases p
) e
WHERE e.time >= $1                       -- since
  AND (e.time, e.id) > ($2, $3)          -- cursor time, cursor id
ORDER BY e.time, e.id
LIMIT $4 + 1;                            -- limit + 1 tells you if there is a next page`,
  },
  {
    title: "Add the profile and devices",
    text: "Load the profiles and push tokens for the whole page in one query each, never one per event. Leave out what you don't store; send consent only if the user really chose.",
    lang: "js",
    code: `const page = rows.slice(0, limit);
const ids = [...new Set(page.map((e) => e.user_id))];
const users = await db.query("SELECT * FROM users WHERE id = ANY($1)", [ids]);
const devices = await db.query(
  "SELECT * FROM devices WHERE user_id = ANY($1) ORDER BY updated_at DESC", [ids]);

const data = page.map((e) => {
  const u = users.rows.find((x) => String(x.id) === e.user_id);
  return {
    ...e,
    user: u && {
      email: u.email, name: u.name, language: u.language, country: u.country,
      timezone: u.timezone, user_type: u.plan,
      account_status: u.is_deleted ? "deleted" : "active",
      ...(u.push_opt_in != null && !u.is_deleted && { push_consent: u.push_opt_in }),
    },
    devices: devices.rows.filter((d) => String(d.user_id) === e.user_id).slice(0, 20)
      .map((d) => ({ push_token: d.fcm_token, push_provider: "fcm", platform: d.platform, app_version: d.app_version })),
  };
});`,
  },
  {
    title: "Return the page",
    text: "next is the last event's time and id, encoded. Return next: null on the last page. Errors are always JSON, never stack traces, SQL or tokens.",
    lang: "js",
    code: `const last = data[data.length - 1];
const next = rows.length > limit
  ? Buffer.from(JSON.stringify({ time: last.time, id: last.id })).toString("base64url")
  : null;
res.json({ data, next });`,
  },
  {
    title: "Add indexes",
    text: "So each page answers in about a second, even with millions of rows.",
    lang: "sql",
    code: `CREATE INDEX ON users (updated_at, id);
CREATE INDEX ON purchases (updated_at, id);
CREATE INDEX ON devices (user_id, updated_at DESC);`,
  },
  {
    title: "Test it",
    text: "Check a page, a wrong token (401), since, and the returned cursor. Pages must have no gaps or repeats, and ids must never change.",
    lang: "bash",
    code: `URL=https://api.yourapp.com/pixlpush/events
curl -H "Authorization: Bearer $PIXLPUSH_FEED_TOKEN" "$URL?limit=1"
curl -H "Authorization: Bearer wrong" "$URL?limit=1"            # 401
curl -H "Authorization: Bearer $PIXLPUSH_FEED_TOKEN" "$URL?limit=50&since=2026-01-01T00:00:00Z"
curl -H "Authorization: Bearer $PIXLPUSH_FEED_TOKEN" "$URL?limit=50&cursor=<next from the last call>"`,
  },
  {
    title: "Connect it in PixlPush (step 3 on this page)",
    text: `Deploy on public HTTPS, then paste the URL and the token into Connect your data and click Connect. PixlPush imports your history once, ${FEED_FETCH} events per request. Reconnecting continues where it stopped. For the progress bar ("x of N users"), also support protocol=2: see the developer docs or the AI prompt.`,
  },
  {
    title: "Real-time webhook (step 2 on this page)",
    text: "For everything new: POST each purchase or subscription change from your server to the Push URL, with a Push key created on this page. Same event format and id as the feed; PixlPush ignores repeats. Retry on network errors, 429 and 5xx with the same id.",
    lang: "js",
    code: `await fetch(process.env.PIXLPUSH_PUSH_URL, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: \`Bearer \${process.env.PIXLPUSH_PUSH_KEY}\`,
  },
  body: JSON.stringify({
    id: \`purchase_\${purchase.id}_renewed\`,
    event_name: "subscription_renewed",
    user_id: String(purchase.user_id),
    time: new Date().toISOString(),
    product_id: purchase.product_id,
    billing_period: "monthly",
  }),
});`,
  },
  {
    title: "Use the same user id in the app (SDK)",
    text: "The feed's user_id, the real-time webhook's user_id and the id your app passes to the PixlPush SDK must be the same value. Then PixlPush keeps one user, never a duplicate.",
    lang: "dart",
    code: `// In the Flutter app, after login
await PixlPush.instance.identify(EndUserIdentity(externalUserId: user.id.toString()));`,
  },
];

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
    "- Build a field inventory before planning. For EVERY field below write the exact source (table.column, collection.path or relation), or \"not stored\" with the places you searched: email, name, language, country, region, timezone, user_type, account_status, platform, email_consent, push_consent; and for each device push_token, push_provider, platform, device_model, os_version, app_version, push_permission, last_active_at. Do not stop at the users table: follow every relation, search the whole repository for writes, and look for other names, e.g. fcm_token, fcmToken, firebase_token, registration_id, device_token, push_token, apns_token, locale, app_language, lang, tz, os, device_type, is_active, deleted_at, banned, plan, role, marketing_opt_in, notifications_enabled. A field may be marked \"not stored\" only after this search.",
    "- Identify the push provider from the code that SENDS notifications (Firebase Admin, APNs, OneSignal, Expo, Web Push), not from the column name.",
    "- Find out how this backend separates apps/projects/tenants (several apps in one database, a tenant or app id column, separate deployments). Never assume there is only one.",
    "- Report a short plan with that inventory as a table: which tables become which events, the exact columns used for id/time/user_id, where each profile field comes from, which files you will add or change, and anything missing. Then implement it following that plan and the existing conventions.",
    "",
    "Requirements:",
    "- The flow has three separate parts: (1) this GET feed is a ONE-TIME history import of data that already exists (users, their purchases, segment memberships, journey steps, templates, campaigns, journeys); PixlPush reads it until next is null, then only asks for changes (since) every 2 minutes until the owner switches the journeys to PixlPush, then stops. (2) New purchases and subscription changes go to PixlPush through the real-time POST webhook below. (3) New users and app events come from the PixlPush SDK in the app. If the owner gives a cutoff date (e.g. PIXLPUSH_HISTORY_UNTIL), the feed returns only events before it and the real-time webhook sends everything from it.",
    "- One user, every source: user_id in the feed and in the real-time webhook must be exactly the externalUserId the app passes to PixlPush SDK identify() (usually your users table primary key). Never use an email, a device id or a provider id (OneSignal player id, RevenueCat app user id) when the SDK uses your own user id: PixlPush matches users by this id, so a different value creates a second user.",
    "- Per user, include where they are today, not only purchases: segment_entered (and segment_exited) for each segment/group/tag the user is in, and journey_step_entered for the journey and step they are on. Include people who already finished or left the journey, not only those still in it: send them at the journey's last step (its exit), so completed users are counted. Read this from whatever this app uses: its own tables, OneSignal (tags, segments, journeys), MailerLite (groups, automations), Customer.io, Braze or similar exports. Send each as a normal feed event with user_id, so PixlPush shows the segment and the journey step counts per user. In the users stage, put each user's current segment_entered and journey_step_entered events on the same page right after their user_updated event (same event ids as in the history stage), so a user arrives complete; never exceed limit, move a user that does not fit to the next page. Keep sending journey_updated when a journey changes and journey_step_entered when a user moves (with a new id per move), so the PixlPush drafts and their Started/Completed counts stay current until the owner switches the journeys to PixlPush. At the switch-over PixlPush continues each user from their latest journey_step_entered (once per journey, earlier messages marked as sent, finished users left out), so the step ids must be accurate and every move must be sent.",
    "- Add a public HTTPS GET endpoint for the PixlPush event feed. PixlPush reads it for the one-time import; do not build an outbound callback.",
    "- Require Authorization: Bearer <token>. Compare it in constant time, keep the token in environment/secret storage, and never log or return it. Return 401 for a missing or wrong token.",
    `- Accept limit, since (ISO timestamp, inclusive) and cursor query parameters. Return {"data":[...events],"next":"opaque-cursor"}; use next:null on the last page. Return 400 for invalid parameters.`,
    "- Use the limit query parameter PixlPush sends directly as your database LIMIT (limit + 1 to detect a next page); do not hardcode or cap a page size. Only reject a limit that is missing or not a positive integer, with 400.",
    `- Make each page fast: index (time, id), use a keyset query (WHERE (time, id) > cursor ORDER BY time, id LIMIT limit), never OFFSET, and select only the columns you send. A ${FEED_FETCH}-event request should return in about a second, and must finish within ${FEED_TIMEOUT_SECONDS} seconds.`,
    "- If you merge several tables with UNION / UNION ALL, give every branch identical column aliases (AS id, AS event_name, AS time, ...), not just the first one. Inside each branch, ORDER BY the real source columns (e.g. ORDER BY p.\"expirationDate\", id_expr) or wrap the union in an outer SELECT and order there; never ORDER BY an alias a branch does not define, or Postgres fails with: column \"time\" does not exist. Test the query once with since, once with a cursor, and once with limit=1 before shipping.",
    "- Return every error as JSON with a precise, human-readable reason: {\"error\":{\"code\":\"INVALID_CURSOR\",\"message\":\"cursor is not valid\"}}. Use 400 for bad parameters (name the parameter and the value rule), 401 for a missing or wrong token, and 500 only for real server failures (message like \"database query failed\", never stack traces, SQL, tokens or user data). PixlPush shows this message to the developer exactly as sent.",
    "- Order events by (time, id). Make the cursor opaque and stable, and never skip or repeat events at page boundaries or at the since boundary. If the database stores times without a timezone, compare in UTC.",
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
    "- Templates, campaigns and journeys (send them if this app has its own push or email tool): first find where the app stores them (template, notification, campaign, journey, flow, automation tables; read the admin routes that create them and the code that sends). Then add content events, which have NO user_id: push_template_updated with push_template {id, name, title, body, image_url, deep_link, translations: {\"de\": {title, body}}}; email_template_updated with email_template {id, name, subject, preview_text, html, text}; segment_definition_updated with segment_definition {id, name, namespace} when the source stores named segments; push_campaign_updated / email_campaign_updated with push_campaign / email_campaign {id, name, template_id, sent_at} for campaigns already sent to an audience; journey_updated with journey {id, name, steps: [{id, type: send_push | send_email | wait | exit | (anything else, listed as not imported), template_id, amount, unit: minutes | hours | days}]}. Use the item's real id, and the change time for time; build the event id from both (e.g. tpl_<id>_<updated_at in ms>) so an edit is a new event and an unchanged item is ignored. Text stored per language goes in translations, with the main language in title/body. PixlPush imports templates, imports campaigns as already completed (never sent again) and journeys as drafts (nothing runs until someone activates them); a template must be sent (any time) for the journeys and campaigns that use it.",
    "- Who received what: for each recipient of those campaigns and journeys send message_sent, message_delivered, message_opened, message_clicked, message_bounced or message_failed with user_id, channel, a stable message_id (one per recipient and campaign) and the campaign's campaign_id, plus journey_step_entered with journey_id and step_id. PixlPush attaches each to the imported campaign by campaign_id. Do NOT send the app's automatic one-person notifications (e.g. 'you got a like', password resets) as campaigns or history: only real campaigns sent to an audience and journey messages.",
    "- Optional, only if this app has message or journey history: send message_sent/_delivered/_opened/_clicked/_bounced/_failed/_unsubscribed/_complained with channel, message_id, campaign_id, campaign_name, and journey_step_entered with journey_id, journey_name, step_id, step_name.",
    "- First import in stages (protocol 2, required for the progress bar and time estimate). PixlPush adds protocol=2 to every pull. Treat a request with protocol=2 and no since and no cursor as the start of the first import: take snapshot_at = now, and count ALL users, deleted ones and users without an updated time included (use the created time for them; the users stage sends every one, deleted users with account_status deleted; skip no user), and on every last page (next null) of any protocol=2 pull recount and send sync { phase: complete, source_user_total: count, users_processed: count } so new registrations raise the total, and on a protocol=2 pull that carries an older time-ordered cursor (an import that began before protocol 2) keep that cursor and still send sync { phase: users, source_user_total: all users, users_processed: users whose time <= the last event time on this page } (cache both counts 30 seconds), so a running import shows progress without restarting, with exactly the same WHERE as that stage and updated_at <= snapshot_at (one COUNT, only at this start; above ~1M rows you may use a fast estimate and send source_user_total_exact: false). Then return the import in this order, one stage after another, each with keyset paging: (1) definitions without user data: push/email templates, segment_definition_updated, push/email campaigns, journeys; (2) users: one user_updated per user with the profile and devices, updated_at <= snapshot_at; (3) history linked to users: segment memberships, journey_step_entered for journey participants, message_* for sent campaigns, purchases; (4) catch-up: every event changed since snapshot_at. Skip stages your app has no data for. Keep the state in the opaque next cursor (stage, keyset position, source_user_total, users_processed, snapshot_at), so your server stores nothing and a retry resumes exactly. A request with since and no cursor is the normal 2-minute incremental pull: answer it as before.",
    "- With protocol=2, add to every first-import page: sync: { protocol_version: 2, phase: templates | segments | campaigns | journeys | users | history | catchup | complete (the stage the next cursor continues), phase_label, source_user_total, source_user_total_exact, users_processed (user_updated events sent so far in the users stage), snapshot_at, updated_at }. Send the same source_user_total on every page. On the last catch-up page return next: null and phase: complete. Do not calculate a time estimate: PixlPush measures the import speed and shows it. Feeds that ignore protocol keep working without the progress bar.",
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
    "Reference implementation (Node.js + Express + PostgreSQL, the same steps the owner sees on the Webhook page). It shows the shape only: adapt it to this codebase's real framework, tables and columns found in Step 1, and keep every requirement above.",
    ...GUIDE.flatMap((step, i) => [`${i + 1}. ${step.title}: ${step.text}`, ...(step.code ? ["```" + (step.lang ?? ""), step.code, "```"] : []), ""]),
  ].join("\n");
}

const code = {
  fontFamily: "var(--pp-mono)",
  fontSize: "var(--fs-12)",
} as const;

function CodeBlock({ code: text, lang }: { code: string; lang?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Box sx={{ position: "relative", borderRadius: 1.5, bgcolor: "#1e1b2e", color: "#ece8ff", overflow: "hidden" }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 1.5, py: 0.5, bgcolor: "rgba(255,255,255,0.06)" }}>
        <Typography sx={{ ...code, color: "#a59fc7" }}>{lang ?? ""}</Typography>
        <Button size="small" sx={{ color: "#d8ccff", minWidth: 0 }} onClick={() => void navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>
          {copied ? "Copied" : "Copy"}
        </Button>
      </Stack>
      <Box component="pre" sx={{ m: 0, p: 1.5, overflowX: "auto", ...code, lineHeight: 1.6 }}>{text}</Box>
    </Box>
  );
}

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
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Example in Node.js + Express + PostgreSQL. The same steps work in any language or database.
            </Typography>
            <Stack gap={2.5}>
              {GUIDE.map((step, i) => (
                <Stack key={step.title} direction="row" gap={1.5} sx={{ minWidth: 0 }}>
                  <Box sx={{ flexShrink: 0, width: 28, height: 28, borderRadius: "50%", bgcolor: "primary.main", color: "#fff", display: "grid", placeItems: "center", fontWeight: 700, fontSize: "var(--fs-13)" }}>{i + 1}</Box>
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography fontWeight={700}>{step.title}</Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: step.code ? 1 : 0 }}>{step.text}</Typography>
                    {step.code && <CodeBlock code={step.code} lang={step.lang} />}
                  </Box>
                </Stack>
              ))}
            </Stack>
          </Box>

          <Box>
            <Typography variant="subtitle1" sx={{ mb: 1 }}>
              {guideText(de, "response")}
            </Typography>
            <CodeBlock code={EXAMPLE} lang="json" />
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
