import { FEED_FETCH, FEED_FETCH_SIZE, FEED_MAX_MB, FEED_PAGE, FEED_TIMEOUT_SECONDS } from "@/lib/webhook-feed";
import { ArrowBackRounded } from "@mui/icons-material";
import { Box, Button, Card, CardContent, Stack, Typography } from "@mui/material";
import DashboardFrame from "@/components/dashboard/DashboardFrame";
import { Body, Callout, DataTable, Section } from "@/components/docs/DocsPrimitives";
import CodeBlock from "@/components/docs/CodeBlock";
import { LinkButton } from "@/components/docs/links";
import WebhookStackGuide from "@/components/integrations/WebhookStackGuide";

export const metadata = { title: "Webhook Integration — Developer Documentation — PixlPush" };

const responseExample = `{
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


const fields = [
  [<code key="id">id</code>, "Required", "Stable unique event id (8–160 characters). Keep it unchanged on retries."],
  [<code key="event_name">event_name</code>, "Required", "Event name (1–120 characters). Use a supported lifecycle name or your own event name."],
  [<code key="user_id">user_id</code>, "Required", "User identifier in the billing provider or your application."],
  [<code key="custom_user_id">custom_user_id</code>, "Optional", "Your application's user id. When provided and non-empty, it takes precedence over user_id."],
  [<code key="time">time</code>, "Required in feed", "Event occurrence time as an ISO date, Unix seconds, or Unix milliseconds."],
  [<code key="user">user</code>, "Recommended", "The user’s current profile as flat scalar values. See Profile fields. Send it on every event; only keys you include are changed."],
  [<code key="devices">devices</code>, "Recommended", "The user’s complete current device list. Each device needs push_token and push_provider (fcm or apns). Optional: platform (ios, android, web), device_model, os_version, app_version, push_permission (granted, denied, provisional, not_determined) and last_active_at. Maximum 20. Tokens no longer in the list are removed; leave the key out to change nothing."],
  [<code key="properties">properties</code>, "Optional", "Flat event properties with string, number, boolean, or null values."],
  [<code key="product_id">product_id</code>, "Conditional", "Required for subscription and trial lifecycle events."],
  [<code key="expires_at">expires_at</code>, "Optional", "Entitlement access end time. transaction.expires is also accepted."],
  [<code key="billing_period">billing_period</code>, "Optional", "weekly, monthly, quarterly, yearly or one_time. Tells PixlPush whether the product is a subscription or a one-time payment. Detected from product_id or the paid length when left out."],
  [<code key="segment">segment</code>, "Conditional", "Required for segment_entered and segment_exited."],
  [<code key="channel">channel</code>, "Conditional", "email or push. Required for message_* history events."],
  [<code key="message_id">message_id</code>, "Conditional", "Your id for one delivered message. Required for message_* history events."],
  [<code key="campaign_id">campaign_id</code>, "Conditional", "Your campaign id for message_* history events; campaign_name helps PixlPush suggest a match."],
  [<code key="journey_id">journey_id, step_id</code>, "Conditional", "Required for journey_step_entered; journey_name and step_name help PixlPush suggest a match."],
];

const profileFields = [
  [<code key="contact">email, name</code>, "Contact details. An invalid email rejects that one event."],
  [<code key="language">language</code>, "Language code, e.g. en or de."],
  [<code key="country">country, region</code>, "Country and region or city."],
  [<code key="timezone">timezone</code>, "IANA name such as Asia/Karachi. An invalid value is skipped; the rest of the profile still syncs."],
  [<code key="user_type">user_type</code>, "Your plan or user type, e.g. free, premium, trial."],
  [<code key="account_status">account_status</code>, "e.g. active, paused, blocked, deleted. paused puts the user in the Paused account segment until it is active again."],
  [<code key="platform">platform</code>, "ios, android or web. Shown on the user profile until the PixlPush SDK registers a device."],
  [<code key="consent">email_consent, push_consent</code>, "true or false. Leave the key out when the user never made a choice."],
  ["Any other key", "Saved as a custom property and available in segments."],
];

const lifecycleEvents = [
  ["Trial", "trial_started, trial_canceled, trial_cancelled, trial_converted, trial_expired, trial_billing_retry, trial_billing_retry_entered"],
  ["One-time payment", "purchase, one_time_purchase, purchase_restored (coin packs, credits, lifetime unlocks; send product_id)"],
  ["Subscription", "subscription_started, subscription_renewed, subscription_restored, subscription_upgraded, subscription_downgraded, subscription_product_changed"],
  ["Cancellation and access", "subscription_canceled, subscription_cancelled, subscription_renew_restored, will_renew, subscription_expired, subscription_refunded, in_app_refunded, subscription_revoked"],
  ["Billing retry", "subscription_billing_retry, subscription_billing_retry_entered"],
  ["Account and segments", "account_paused, account_resumed, account_deleted, segment_entered, segment_exited"],
  ["Profile only", "user_updated (updates user and devices; no activity, event or journey)"],
  ["History (optional)", "message_sent, message_delivered, message_opened, message_clicked, message_bounced, message_failed, message_unsubscribed, message_complained, journey_step_entered"],
];

export default function WebhookDeveloperDocsPage() {
  return <DashboardFrame requiresProject active="Developer documentation" title="Webhook integration" description="Build a secure, paginated event feed that PixlPush can sync from your backend.">
    <Stack gap={2.5} sx={{ maxWidth: 980 }}>
      <LinkButton href="/dashboard/developer-docs" startIcon={<ArrowBackRounded />} sx={{ alignSelf: "flex-start" }}>Developer documentation</LinkButton>
      <Card className="saas-card"><CardContent sx={{ p: { xs: 2.5, md: 4 } }}>
        <Typography variant="h3">Connect events from your server</Typography>
        <Typography color="text.secondary" sx={{ mt: 1, maxWidth: 760 }}>The Webhook integration is a server-to-server pull feed. PixlPush makes authenticated GET requests to an endpoint in your application and imports the returned user, subscription, and event data.</Typography>
        <Stack direction="row" gap={1} flexWrap="wrap" sx={{ mt: 2 }}>
          <LinkButton href="/dashboard/integrations/webhook" variant="contained">Open Webhook setup</LinkButton>
          <Button href="#manual-setup" variant="outlined">Step-by-step setup</Button>
          <Button href="#endpoint" variant="outlined">Read endpoint contract</Button>
        </Stack>
      </CardContent></Card>

      <Section id="manual-setup" title="Set up step by step (any backend, any database)">
        <WebhookStackGuide />
      </Section>

      <Section id="sync-flow" title="How the sync works">
        <Box component="ol" sx={{ pl: 2.5, m: 0, color: "text.secondary", "& li": { mb: 1 } }}>
          <li><strong>Import.</strong> PixlPush calls your endpoint with <code>limit={FEED_FETCH_SIZE}</code>, one request at a time, following <code>next</code>, and stores each page. It stays up to {FEED_PAGE} events ahead of what it has applied.</li>
          <li><strong>Apply.</strong> In parallel, stored events become users, subscriptions, segment changes and events. A record that hits a short conflict is retried after 15 seconds.</li>
          <li><strong>One time.</strong> When your endpoint returns <code>next: null</code>, the import is done. After that PixlPush stops calling your feed on its own. The owner presses <strong>Sync now</strong> to read only the changes since the last read (<code>since</code>), for example fresh journey counts. Live changes keep arriving through the real-time webhook and the SDK. Disconnecting pauses the import; connecting again with the same URL continues where it stopped (a different URL starts a new import). Event ids prevent duplicates: users already in PixlPush are never added twice. When a new import reads users that are already here, the Webhook page shows two parts: users imported, and how many users have their journey data, with the time left.</li>
          <li><strong>After the import.</strong> New purchases and subscription changes arrive through the <a href="#push">real-time webhook</a>; new users and app events come from the PixlPush SDK. Use the same user id in all three (feed <code>user_id</code>, webhook <code>user_id</code>, SDK <code>identify(externalUserId)</code>): PixlPush matches by it and keeps one user with every source.</li>
          <li><strong>Where each user is.</strong> Send <code>segment_entered</code> for each segment, group or tag a user is in and <code>journey_step_entered</code> for the journey step they are on, from whatever stores it (your own tables, OneSignal, MailerLite, Customer.io…). Include people who already finished or left a journey: send them at the journey&apos;s last step (its exit), so they count as completed. In the users stage, send each user&apos;s current segment and journey step right after their <code>user_updated</code> event, with the same ids as in the history stage, so every user arrives complete. Imported journeys stay drafts and keep updating from your feed. A journey that starts from a segment is imported with <em>Exit when the segment changes</em> on, like most messaging tools: someone whose segment changes leaves it and can enter the journey of their new segment (change it in the journey&apos;s exit settings); their Started and Completed counts on the journey list and the counters in the builder include these users. When the import is complete and applied, the Webhook page offers <em>Switch journeys to PixlPush</em>, one press: PixlPush checks every imported journey can run, pauses them on your server (<code>POST &lt;feed URL&gt;/hold</code>, below), reads who is still in each journey (<code>GET &lt;feed URL&gt;/participants</code>), adds each of them once per journey at their step (messages they already got count as sent, never sent again; people who already finished are left out) and resumes the journeys in PixlPush. <em>Switch back to your server</em> pauses them in PixlPush and calls <code>POST &lt;feed URL&gt;/release</code>. Imported journeys show these users in their normal counters (Users entered, Waiting, Sent, Completed); nobody is entered into a PixlPush journey and nothing is sent by an import.</li>
          <li><strong>Plan limit.</strong> New reachable users beyond your plan are not added (the Webhook page shows a notice with an upgrade link); users already in PixlPush keep syncing.</li>
        </Box>
        <DataTable headers={["Webhook page shows", "Meaning"]} rows={[
          ["Syncing…", "A request to your endpoint is running, or a sync is due and about to start."],
          ["Applying N…", "N fetched records are being applied."],
          ["Sync now · Next sync: time", "Up to date; the next check runs at that time, or now if you click Sync now."],
        ]} />
      </Section>

      <Section id="endpoint" title="Endpoint and authentication">
        <Body><p>Implement a read-only <code>GET</code> route such as <code>https://api.example.com/pixlpush/events</code>. It must be reachable over public HTTPS. Localhost, private network addresses, redirects, and invalid TLS certificates are rejected.</p></Body>
        <CodeBlock language="HTTP" code={`GET /pixlpush/events?limit=${FEED_FETCH_SIZE}&since=2026-11-24T10%3A00%3A00.000Z&cursor=eyJ... HTTP/1.1\nHost: api.example.com\nAuthorization: Bearer <your-token>\nAccept: application/json`} />
        <Callout tone="warning" title="Keep the feed token private">Generate a unique high-entropy token, store it in your server’s secret manager or environment, and compare it as a bearer credential. Do not put it in browser or mobile code, source control, or application logs. Rotate it by reconnecting with the replacement token.</Callout>
        <Body><p>Return <code>401</code> or <code>403</code> for invalid credentials. Return a successful JSON response only after the page has been read from your data store. The request has a {FEED_TIMEOUT_SECONDS} second timeout, and each response is limited to {FEED_MAX_MB} MB.</p></Body>
      </Section>

      <Section id="pagination" title="Request parameters and pagination">
        <DataTable headers={["Parameter", "Meaning"]} rows={[
          [<code key="limit">limit</code>, `Events per request. PixlPush asks for ${FEED_FETCH_SIZE} at a time and follows next until it reaches your last page. Never return more than limit events, and keep each page under ${FEED_MAX_MB} MB. Use limit as-is in your database LIMIT; do not cap or hardcode a page size. Reject only a value that is not a positive integer.`],
          [<code key="since">since</code>, "ISO timestamp checkpoint. Filter inclusively so events at the boundary are not lost."],
          [<code key="cursor">cursor</code>, "Opaque cursor returned in next. Use it to continue the same query on the next page."],
          [<code key="protocol">protocol</code>, "Always 2. Feeds that support it run the first import in stages and report progress (see First import in stages). Feeds that ignore it keep working."],
        ]} />
        <Body><p>Return events in stable chronological order. Use a deterministic tie-breaker such as event id when timestamps match. Keep cursor values opaque to the caller. If a page has more events, return a non-empty <code>next</code> cursor; return <code>null</code> when it is the final page. PixlPush may re-read an overlapping time range, so keep event ids stable and make reading the feed safe to repeat.</p></Body>
        <CodeBlock language="JSON" code={responseExample} />
      </Section>

      <Section id="staged-import" title="First import in stages (progress and time estimate)">
        <Body><p>With <code>protocol=2</code>, a request with no <code>since</code> and no <code>cursor</code> starts the first import. Take <code>snapshot_at</code> = now and count, once, all users, deleted ones included, which your users stage will send (deleted users with <code>account_status</code> deleted): the same filter as that stage, with <code>updated_at &lt;= snapshot_at</code>. That count is the total PixlPush shows as &quot;x of N users&quot;. Send the same count on every page, never a recount: PixlPush freezes it when the import starts and stops reading once <code>users_processed</code> reaches it. Users who register during the import arrive through the real-time webhook and the SDK. Above about a million rows you may send a fast estimate with <code>source_user_total_exact: false</code>.</p></Body>
        <DataTable headers={["Stage", "What it sends", "User data"]} rows={[
          ["1. templates, segments, campaigns, journeys", "push_template_updated, email_template_updated, segment_definition_updated, push/email_campaign_updated, journey_updated (with the journey's own counts in stats and its source audience in journey.segments)", "None. Imported first, as completed campaigns and draft journeys showing the old tool's counts. Each segment becomes a Lifecycle segment of the same name that users join on segment_entered and leave on segment_exited."],
          ["2. users", "One complete user at a time: user_updated (profile and devices, updated_at ≤ snapshot_at) followed directly by all of that user's purchases, segment_entered / segment_exited, journey_step_entered for every journey they take part in, and message_* for campaigns sent to them", "A user with more events than fit on one page continues on the next page from where it stopped (keep the count in the cursor). Progress is an exact \"x of N users\", the same with or without journeys."],
          ["End", "After the last user: next: null and phase: complete", "PixlPush stops once users_processed reaches source_user_total, so there is no catch-up stage. A feed without protocol 2 is read until its events reach the time the import started."],
        ]} />
        <Body><p><b>Sync journey audiences.</b> On every <code>journey_updated</code>, include <code>journey.segments</code> as an array of the source segment names or stable keys/ids that the journey targets, read from the customer&apos;s real journey configuration. For example: <code>segments: [&quot;paid members&quot;, &quot;trial users&quot;]</code>. Use the same values your feed uses for <code>segment_definition_updated</code> and the Webhook mapping; do not send PixlPush lifecycle-segment ids or guess. If the customer stores journey targeting in another service, read the relationship from that service&apos;s API/export. The active mapping links source names/keys to Lifecycle segments; an exact existing Lifecycle segment name can also match. Unmatched values stay unassigned until the segment or mapping arrives, and PixlPush fills the audience for imported drafts then. Activated journeys keep their audience. Send this field in the initial staged definitions and later content updates, including <code>content=1</code> Sync now requests; that content-only request returns content definitions, not users or history.</p></Body>
        <Body><p>Skip stages you have no data for. Keep the state in the opaque <code>next</code> cursor (stage, keyset position, total, users sent, snapshot), so your server stores nothing and a retry resumes exactly. After the first import, PixlPush pulls with <code>since</code> every 2 minutes: answer those as a normal incremental feed. Add this to every first-import page:</p></Body>
        <CodeBlock language="JSON" code={`"sync": {
  "protocol_version": 2,
  "phase": "users",
  "phase_label": "Importing user profiles and devices",
  "source_user_total": 120000,
  "source_user_total_exact": true,
  "users_processed": 104952,
  "snapshot_at": "2026-12-04T10:00:00.000Z",
  "updated_at": "2026-12-04T11:52:10.000Z"
}`} />
        <Callout title="Time estimate">Do not calculate a time estimate. PixlPush measures how fast your users are actually imported (shared fairly with other imports) and shows the remaining time and finish time.</Callout>
      </Section>

      <Section id="performance" title="Make the feed fast">
        <Body><p>PixlPush waits up to {FEED_TIMEOUT_SECONDS} seconds for each page. Aim for about a second per {FEED_FETCH}-event request:</p></Body>
        <Box component="ul" sx={{ pl: 2.5, m: 0, color: "text.secondary", "& li": { mb: 1 } }}>
          <li>Index the columns you order and filter by, for example <code>(occurred_at, id)</code>.</li>
          <li>Use a keyset cursor: <code>WHERE (occurred_at, id) &gt; (:time, :id) ORDER BY occurred_at, id LIMIT :limit</code>. Never use <code>OFFSET</code>; it gets slower on every page.</li>
          <li>Select only the columns you send, and load each user’s profile in one query for the whole page, not one query per event.</li>
          <li>Give <code>journey_updated</code> an id that changes only when the journey itself changes (steps, name, segments), never when people move through it, and compute journey stats only on journey pages. Otherwise every page carries fresh journey events and the import never catches up.</li>
          <li><strong>Fresh journey counts on every Sync now: <code>GET &lt;feed URL&gt;?content=1&amp;limit&amp;cursor</code>.</strong> Return every template, segment, campaign and journey (no user events) with its current <code>stats</code>, whatever its time, paged with <code>next</code>; ignore <code>since</code>. Here a journey&apos;s id and time do include its latest run or stats change (e.g. <code>journey_&lt;id&gt;_&lt;latest run update ms&gt;</code>), so new counts are a new event; an unchanged id is skipped as a duplicate. PixlPush reads it at the start of each Sync now, so journey counts match your own screens even though a pass only reads changes up to its start. A feed without it still works: PixlPush skips the step when the answer contains user events.</li>
          <li><strong>Switch journeys: <code>POST &lt;feed URL&gt;/hold</code> and <code>POST &lt;feed URL&gt;/release</code>.</strong> Same Bearer token, body <code>{"{"}&quot;journey_ids&quot;: [&quot;12&quot;, &quot;15&quot;]{"}"}</code> (your journey ids, as sent in <code>journey_updated</code>). <code>/hold</code> pauses those journeys exactly like your own Pause button (the journey and its running runs, so nobody moves on) and answers <code>{"{"}&quot;held_at&quot;: &quot;&lt;ISO time&gt;&quot;, &quot;paused&quot;: [ids it paused now]{"}"}</code>; journeys already paused are not listed. <code>/release</code> resumes the given journeys like your Resume button. Both must be safe to repeat.</li>
          <li><strong>Who is still in a journey: <code>GET &lt;feed URL&gt;/participants?journey_ids=12,15&amp;limit=1000&amp;cursor=</code>.</strong> Answer <code>{"{"}&quot;data&quot;: [{"{"}&quot;user_id&quot;, &quot;journey_id&quot;, &quot;step_id&quot;, &quot;status&quot;, &quot;entered_at&quot;{"}"}], &quot;next&quot;{"}"}</code> with only the people still inside (active or paused) at the step they are on now; never people who finished, exited, failed or were deleted. Page by a stable cursor such as the participant row id. PixlPush reads it right after <code>/hold</code>, so it moves exactly the people your journeys held. Without it PixlPush falls back to each user&apos;s latest step from the feed, which is only exact if finished people are sent at the journey&apos;s exit. With <code>finished=1</code> the same endpoint lists <strong>everyone who was ever</strong> in those journeys (any status; <code>step_id</code> may be null) and adds <code>&quot;finished&quot;: true</code> to the answer. PixlPush reads it before the journeys go live and records each of them as an earlier entry, so nobody starts a journey a second time in PixlPush, even when your history feed missed someone.</li>
          <li>Keep times in UTC when comparing with <code>since</code> and the cursor. On PostgreSQL cast them with <code>{"($1::timestamptz AT TIME ZONE 'UTC')"}</code>, not a plain <code>::timestamp</code>, which uses the database timezone and skips rows.</li>
          <li>Compare text ids byte by byte (<code>{'COLLATE "C"'}</code> on PostgreSQL), so many rows with the same time page correctly.</li>
        </Box>
      </Section>

      <Section id="event-schema" title="Event fields">
        <DataTable headers={["Field", "Requirement", "Description"]} rows={fields} code={false} minWidth={760} />
        <Body><p>Each <code>data</code> item is one event. Profile and property objects must be flat maps of scalar values: strings (up to 2,000 characters), numbers, booleans, or null. Unknown top-level event fields are ignored. The event <code>time</code> must represent when it actually occurred, not when this endpoint was queried.</p></Body>
        <Callout title="Identity matching">Set <code>custom_user_id</code> to your stable application user id when a billing provider supplies a different <code>user_id</code>. PixlPush uses the non-empty <code>custom_user_id</code> as the user identity.</Callout>
      </Section>

      <Section id="profile" title="Profile fields">
        <DataTable headers={["Key inside user", "What to send"]} rows={profileFields} code={false} minWidth={760} />
        <Body><p>Send the user’s current profile on every event. A key you leave out never clears anything, so you can send only what you have. Put push tokens in <code>devices</code>, next to <code>user</code>, never inside it. PixlPush stores them but sends to them only after <code>push_consent: true</code>, or once the PixlPush SDK registers the device; what the SDK reports always wins. FCM tokens work only if PixlPush uses the same Firebase project as your app. OneSignal, Expo and browser push ids cannot be transferred. An invalid device is skipped; the rest of the event still syncs.</p></Body>
        <Body><p>Use <code>user_updated</code> for users without other events and for changed profiles or tokens. Its <code>time</code> is the moment of the change and its id is <code>user_&lt;userId&gt;_&lt;change time&gt;</code>. Avoid a timestamp that moves on every request, which would send the same users again and again.</p></Body>
        <Callout title="Consent is never guessed">Only <code>email_consent</code> and <code>push_consent</code> change consent, and only when the key is present. Do not send <code>false</code> for users who were never asked.</Callout>
      </Section>

      <Section id="events" title="Lifecycle event names">
        <DataTable headers={["Category", "Accepted event names"]} rows={lifecycleEvents} code={false} minWidth={760} />
        <Body><p>Every <code>product_id</code> is processed automatically: PixlPush keeps each user&apos;s current subscription state per product, with no setup. In 3.1 Segments, membership rules pick the exact products and entry and exit events that put users in a lifecycle segment and take them out, so Premium and VIP never mix.</p></Body>
        <Body><p>Segments your server sends (<code>segment_entered</code> / <code>segment_exited</code>) are listed under Integrations → Webhook → 3.1, <b>turned off</b>, with three columns: your segment, the PixlPush lifecycle segment, and its membership rules. For the PixlPush lifecycle segment, pick a predefined one (for example “Expired subscription” or “Paywall drop-off”) or create a custom one, such as “VIP Cancelled”, and rename it with the pencil.</p></Body>
        <Body><p>The predefined segments are offered in this order: User identified, Registration started, Registration completed, Paywall drop-off, Uncancelled active subscription, Cancelled active subscription, Expired subscription, Uncancelled trial user, Cancelled trial user, Paused account. PixlPush marks one as <b>(suggested)</b> from the subscription or trial events your server sends for that segment, or from its name; it is only linked once you choose it (a segment named exactly like a predefined one is linked right away). Choosing a predefined segment reuses it, so no second copy is created; your segment keeps its own name, and choosing “Not associated” gives the predefined segment its default rules back.</p><p><b>Row switch = segment switch.</b> When you publish, each PixlPush lifecycle segment is switched on if any row that feeds it is on, and off if all its rows are off; a switched-off segment keeps its rules, and its users move to whatever else matches. A row pointed at a different segment drops its old one. Users are re-sorted once in the background after a publish. Purchase rules place users first, then <code>account_status</code> paused (Paused account), then the newest entry event from any source.</p><p>PixlPush first checks whether an external segment means one of the predefined segments. Case, spacing, punctuation, underscores, “cancelled”/“canceled” and plurals are ignored, and clear equivalents count too: “Paywall Drop Off” or “paywall_dropoff” → Paywall drop-off, “Expired Subscribers” → Expired subscription, “Onboarding Incomplete” → Registration started. A match is selected and labelled <b>Predefined</b>, even over an automatic custom copy saved earlier under the external name; that copy is removed when you publish. Names with extra qualifiers, such as “Premium Canceled”, are not matched automatically: the closest predefined segment is only marked as suggested in the picker. A custom segment is used only when nothing predefined fits. Your external segment name is kept, and you can always pick another segment.</p><p>Each row shows a label next to the chosen PixlPush segment: <b>Predefined</b> when it is one of the segments above, <b>Custom</b> when it is a segment you created, and <b>Not associated</b> when none is chosen. The label comes from the PixlPush segment you pick, not from the external segment’s name, and changes as soon as you pick another one.</p><p>What a row needs depends on the PixlPush segment you pick, never on a name. A <b>predefined</b> segment shows its own events (“Joins on” and “Leaves on”, with ✓ for those your webhook already sent) and keeps them, also following <code>segment_entered</code> for your external segment; it needs no product and no webhook data, and unlinking it gives it back its default rules. A segment with <b>product rules</b> shows the Product field and needs a product, an entry event and an exit event. The Product field appears only once a rule uses products. A <b>custom</b> segment without product rules follows your server’s <code>segment_entered</code>, so it needs that event (from this sample or from earlier syncs). Suggestions use only what your webhook actually sent; standard event names you have not sent are never filled in.</p><p><b>Segments that aren’t purchase or trial based</b> show three event fields: <b>Web SDK event</b>, <b>App SDK event</b> and <b>Webhook event</b>. Each lists only events actually received from that source, names exactly as sent (custom events, purchases and subscription events alike). Any one chosen event puts users in (OR). Pick from one source per external segment: the other fields lock until you clear the selection. These rules need no product. Other rows have only an entry event, except rows linked to <b>Paywall drop-off</b> (entry <code>begin_checkout</code>; exit <code>trial_started</code> or <code>purchase</code>) and <b>Paused account</b> (entry <code>account_paused</code>; exit <code>account_resumed</code>), which also have an exit event; if you leave it empty, those default exit events are used. Purchase segments always have product, entry event and exit event fields.</p><p>When something required is missing, the row is switched off, the switch is locked, and the row says what is missing; publishing saves it off. It stays listed, and unlocks when the data arrives or you complete the rule. Your own edits are never replaced.</p></Body>
        <Body><p><b>Membership rules</b> decide who is in the segment from your subscription data: <b>Product</b> (exact <code>product_id</code>s), <b>Entry event</b> (for example <code>subscription_canceled</code> and <code>billing_retry</code>) and <b>Exit event</b>. PixlPush prefills them from the events your server actually sent; review them, turn the row on and publish. A user enters and stays while one of those products is in a matching state, and leaves as soon as that product&apos;s state changes or an exit event arrives. Other products never change the segment, so Premium and VIP stay separate. A row without rules follows your <code>segment_entered</code> and <code>segment_exited</code> events instead.</p></Body>
        <Body><p>Subscription and trial events update the user’s subscription entitlement and are also recorded as events. They require <code>product_id</code>. PixlPush keeps a separate current state for each product, and an older event never replaces newer state. Cancellation, billing retry and grace period keep access until <code>expires_at</code>; when that time passes PixlPush marks the subscription expired on its own, never earlier. Send <code>subscription_expired</code> when access ends early or when there is no end date. <code>account_deleted</code> removes the user. <code>segment_entered</code> and <code>segment_exited</code> require a <code>segment</code> name.</p></Body>
        <Body><p>Custom event names are also accepted and stored as events. Include the same event id and event data if you retry a read or replay an event.</p></Body>
      </Section>

      <Section id="push" title="Real-time webhook">
        <Body><p>The feed above is a one-time history import. Everything that happens after it, especially purchases, your server <b>pushes</b> to PixlPush the moment it happens. The real-time webhook works on its own: you can create a push key without connecting a history feed. Accepted events are stored and applied immediately; users, plans, segments and journeys can update within seconds. Retry failed pushes with the same event id; <em>Sync now</em> on the feed can recover anything missed.</p></Body>
        <DataTable headers={["Item", "Value"]} rows={[
          ["URL", "The push URL shown on Integrations → Webhook (POST)."],
          ["Authentication", "Authorization: Bearer <push key>. Create a named key on the Webhook page; it is scoped to records:write. Reveal or copy it from the active key list (reveals are audited), then store it in server-side secret storage. It is separate from the token PixlPush uses to read your feed. Never put it in a browser or mobile app. Revoke keys that are no longer needed."],
          ["Body and limits", "One event in the feed format, or {\"data\": [...]} with 1–500 events. Maximum request size is 2 MB; rate limit is 1,000 requests per minute per key. The endpoint rejects browser-origin requests."],
          ["Duplicates", "Use the same stable event id and payload in your feed and push. PixlPush deduplicates by event id across push, pull and retries. Do not make a new id per attempt, change the event under an existing id, or send the same business action from multiple hooks/SDKs."],
          ["Delivery", "A 202 response means valid events were stored and applied immediately. Inspect accepted, duplicates, rejected and each result; a mixed batch can return 202 with some rejected events."],
        ]} code={false} minWidth={640} />
        <CodeBlock language="HTTP" code={'POST /server/v1/webhook/events HTTP/1.1\nHost: <PixlPush API host from the Webhook page>\nAuthorization: Bearer pp_srv_live_...\nContent-Type: application/json\n\n{"id":"pur_123","event_name":"purchase","user_id":"42","time":"2026-11-26T10:00:00Z","product_id":"coins_500","billing_period":"one_time","user":{"email":"ana@example.com"}}'} />
        <DataTable headers={["Response", "Meaning"]} rows={[
          ["202", "Valid events were stored and applied. The response includes accepted / duplicates / rejected counts and one result per event. Do not retry accepted or duplicate events."],
          ["400", "Every event in the request is invalid; each result names the field to fix. Correct the payload before retrying."],
          ["401", "Missing, wrong or revoked push key."],
          ["403", "A key from another source, or the request came from a browser. Push keys are for servers only."],
          ["409", "The Webhook connection is paused or has no active mapping; resume/connect it in PixlPush."],
          ["422", "The batch is empty or has more than 500 events."],
          ["413", "The request body exceeds 2 MB; split it into smaller batches without changing event ids."],
          ["429 / 5xx / network failure", "Retry with capped backoff and the exact same event ids and payloads. Do not retry 401/403/409 until the configuration is fixed."],
        ]} code={false} minWidth={640} />
        <Callout tone="warning" title="Forward events; do not create another send">Use one canonical server-side producer for each business action. Push and pull can carry the same event safely when its id and payload stay identical. Do not also emit the same action from another hook or SDK, and do not send a customer notification from the forwarding handler. A PixlPush event can affect configured journeys; duplicate event ids are ignored to prevent duplicate downstream processing.</Callout>
      </Section>

      <Section id="history" title="Campaign and journey history (optional)">
        <Body><p>If you are moving from another messaging tool, you can include its history in the same feed. Message events (<code>message_sent</code>, <code>message_delivered</code>, <code>message_opened</code>, <code>message_clicked</code>, <code>message_bounced</code>, <code>message_failed</code>, <code>message_unsubscribed</code>, <code>message_complained</code>) need <code>channel</code>, <code>message_id</code> and <code>campaign_id</code>. <code>journey_step_entered</code> needs <code>journey_id</code> and <code>step_id</code>.</p></Body>
        <Body><p>On the Webhook page, step 3.3 maps your campaigns to PixlPush email and push campaigns, and your journeys and steps to PixlPush journeys. The history then appears on user profiles, campaign reports and journey pages, marked as imported.</p></Body>
        <Callout tone="warning" title="History never sends">Imported history is never counted as a PixlPush send, never sends a message, and never moves anyone through a journey. PixlPush records push opens but not push clicks, so push click events are not stored.</Callout>
      </Section>

      <Section id="matching" title="How PixlPush matches your data">
        <Body><p>After connecting, PixlPush reads a sample of your feed and compares each profile field and event name with what it already knows: standard fields, standard Webhook events, and the events already in your project. Each item gets one of these states on the Webhook page under Map data.</p></Body>
        <DataTable code={false} headers={["State", "Meaning"]} rows={[
          ["Matched", "An exact match, or a mapping someone confirmed. Applied to new data."],
          ["Suggested", "A close match, such as a different spelling. Not applied until someone confirms it."],
          ["Needs mapping", "Nothing close. The data is still stored: fields as custom properties, events under their own name."],
        ]} />
        <Body><p>Click the pencil next to an event to pick a suggestion, choose another PixlPush event, or create a custom event. A custom event needs a description of what it means and when it happens, so your team and PixlPush AI features understand it. PixlPush refuses a name that already exists, including the same name in another spelling.</p></Body>
        <Callout title="Consent and identity are never guessed">Only <code>email_consent</code> and <code>push_consent</code> are treated as consent, and users are always matched by <code>custom_user_id</code> or <code>user_id</code>. Confirmed mappings apply to new data only; they do not change data already synced or send messages.</Callout>
      </Section>

      <Section id="journey-migrations" title="Journey migration and message content">
        <Callout tone="warning" title="The event feed does not import journey definitions">The Webhook feed imports user, subscription, segment, and event data. Journey migration is a separate staged workflow under Integrations → Webhook. It maps participants to journeys and steps that already exist in the PixlPush project.</Callout>
        <Body><p>A staged participant row is associated with an existing PixlPush user by <code>externalUserId</code>, an existing target journey by <code>journeyId</code>, and a target step by <code>resumeAtStepKey</code>. <code>enteredAt</code>, <code>nextRunAt</code>, and <code>entryNumber</code> are retained. Each <code>completedSteps</code> item records the target <code>stepKey</code>, one supported outcome (<code>sent</code>, <code>delivered</code>, <code>opened</code>, or <code>clicked</code>), timestamps, and optional <code>sourceMessageId</code>. These outcomes are stored against the staged participant and step so the journey runner can skip messages already sent.</p></Body>
        <Body><p>PixlPush email templates store subject, preview text, HTML/text bodies, editor design, and translations. Push templates store title, body, image URL, deep link, data payload, and translations. A migration can reuse templates already in the project by their PixlPush template IDs; the migration does not import external template content or preserve external campaign/template IDs. Email and push campaigns reference those templates, but standalone campaign records are not imported. Journey steps support email and push plus delay, condition, repeat, A/B test, and exit behavior; there is no in-app journey step.</p></Body>
        <Callout title="Staging never sends">Imported participants remain staged and imported step outcomes are migration records. Importing users, content references, or history does not activate a journey or send a message. A manual migration run requires the separate drain, source-hold, comparison, and approval steps, and a project owner resumes the journey after cutover; <em>Switch journeys to PixlPush</em> does all of these in one press for journeys imported from the Webhook feed. Completion, pause, and exit states from the source are not represented by the participant import and must be reconciled manually.</Callout>
      </Section>


      <Section id="verify" title="Test before connecting">
        <Box component="ol" sx={{ pl: 2.5, m: 0, color: "text.secondary", "& li": { mb: 1 } }}>
          <li>Call the endpoint with the bearer token and verify it returns valid JSON in the documented shape.</li>
          <li>Check that an incorrect token receives 401 or 403, and that the token is absent from logs and responses.</li>
          <li>Request a small limit, follow the returned cursor, and confirm pages contain no gaps or duplicates and never more than limit events.</li>
          <li>Replay the same page and confirm every event keeps the same id and occurrence time.</li>
          <li>Open Integrations → Webhook in PixlPush, paste the public URL and token, and connect. The connection check requests one event before it is saved.</li>
        </Box>
        <Callout tone="success" title="After connecting">While importing, PixlPush reads your feed continuously ({FEED_FETCH} events per request, one at a time) up to {FEED_PAGE} events ahead of what it has applied, and applies them in parallel. After the import it reads only changes until you switch your journeys to PixlPush, then stops. Import time depends mostly on applying your data and grows with the number of events; after that, new data arrives through the real-time webhook and the SDK. The status shows “Importing” until it is up to date. Check profile fields and plans under Map data, and turn on the segments you want.</Callout>
      </Section>
    </Stack>
  </DashboardFrame>;
}
