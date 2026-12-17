import CodeBlock from "../CodeBlock";
import CodeTabs from "../CodeTabs";
import { Body, Callout, Checklist, DataTable, List, Section, SubHeading } from "../DocsPrimitives";
import { LinkBox } from "../links";
import { SuggestedEvents } from "../SuggestedEvents";
import { code } from "./content";
import { rn, type GuideProps } from "./guides-setup";

export function Identity({ base }: GuideProps) {
  return <>
    <Section id="model" title="Users, installations, IDs">
      <DataTable headers={["ID", "What it identifies", "Lifetime"]} rows={[
        ["deviceId", "This install. A cuid created on first launch — not a hardware ID (installs from older SDKs keep their UUID).", "Until the app is uninstalled or its storage cleared."],
        ["anonymousId", "The PixlPush user of this install while nobody is logged in.", "Until identify() or reset()."],
        ["pixlpushId", "The permanent PixlPush user ID (pixlpush_…).", "Kept across launches and logins; replaced by reset(), or by the existing user’s ID when a login matches someone already known."],
        ["externalUserId", "Your user’s ID, set by identify().", "Until reset()."],
      ]} />
      <Body>Every install has a user from its first launch, so pre-login behaviour is never lost.</Body>
    </Section>
    <Section id="identify" title="Identify after login">
      <CodeBlock code={code.identify} filename="src/auth/pixlpush-session.ts" highlight={[4, 13, 18]} />
      <List items={[
        "Use your stable internal user ID (1–255 characters), never reused: a cuid such as cmw4tzovh05ivbpm0nt3r26vp is ideal. Not an email or phone number: those change.",
        "Call it after every successful login or signup, and on app start when a session is restored. Repeating it is safe.",
        "Profile fields you omit are left as they are on the server.",
      ]} />
    </Section>
    <Section id="update" title="Update user properties">
      <CodeBlock code={code.updateUser} />
      <Body>Works for anonymous and identified users. Property values are strings, numbers, booleans or null (dates become ISO strings).</Body>
    </Section>
    <Section id="merge" title="Anonymous to identified">
      <DataTable code={false} headers={["When identify() runs for…", "PixlPush"]} rows={[
        ["A user PixlPush hasn’t seen", "Attaches your ID to this install’s anonymous user. Same row, same pixlpushId, history kept."],
        ["A user already known (other device, reinstall)", "Moves this install’s anonymous activity into the existing user and returns that user’s pixlpushId, which the SDK stores."],
      ]} />
    </Section>
    <Section id="switch" title="Switching accounts">
      <Body>If <code>identify()</code> is called for a different user while one is logged in, the SDK starts a fresh device user first so the new account can’t inherit the previous one. Still, call <code>reset()</code> at logout: it is what unlinks the device on the server.</Body>
    </Section>
    <Section id="reset" title="Reset on logout">
      <List ordered items={[
        "Queues an unlink of this installation on the server, which also deactivates its push tokens — the former user stops receiving notifications on this device.",
        "Clears the external ID and the session.",
        "Creates a new anonymous user and pixlpushId, and queues its identity.",
        "Flushes.",
      ]} />
      <Callout tone="note" title="History is retained">The former user, their events and their other devices stay in PixlPush. The profile shows “Logged out”.</Callout>
      <Body>The token is re-registered for the new anonymous user the next time <code>syncPushToken()</code> runs (automatically on the next foreground).</Body>
    </Section>
    <Section id="delete" title="Account deletion">
      <CodeBlock code={"// After your server deleted the account:\nawait PixlPush.deleteUser();"} />
      <Body>PixlPush keeps the history but unlinks every device and stops push and email; the profile shows Deleted. Logging in again with the same id restores the profile and its history; an identify queued before the deletion is ignored. The request proves itself with the <code>userHash</code> from <code>identify()</code>, or with this install being signed in as the user. This install then starts over as a new anonymous user, as after <code>reset()</code>, so do not call <code>reset()</code> afterwards: every <code>reset()</code> creates another anonymous user. If your logout handler can run again (pause or delete, then 401s from in-flight requests), guard it with <code>PixlPush.getStatus().identified</code>.</Body>
      <DataTable code={false} headers={["Your app", "Call", "Profile"]} rows={[
        ["Sign up / log in", "identify()", "Active · “Logged in” (once per sign-in on a device)"],
        ["Log out", "reset(), only while getStatus().identified", "Logged out (when no device is still signed in) · “Logged out”"],
        ["Delete account", "deleteUser()", "Deleted · “Account deleted”"],
      ]} />
    </Section>
  </>;
}

export function Events({ base }: GuideProps) {
  return <>
    <Section id="track" title="Track an event">
      <CodeBlock code={code.track} />
      <Body>Each event is enriched with the current user, installation ID, session ID, environment, platform and timestamp, queued, and its client-generated ID returned.</Body>
    </Section>
    <Section id="rules" title="Names and properties">
      <DataTable headers={["Rule", "Limit"]} code={false} rows={[
        ["Event name", "Non-empty, at most 120 characters, no “@” or “://”. Use past-tense snake_case: checkout_completed."],
        ["Properties", "At most 100 keys. Values: string (≤ 2,000 chars), number, boolean, null or Date. No nested objects or arrays."],
        ["Blocked keys", "Keys matching password, secret, access_token, refresh_token, api_key, auth_token, credit_card, cvv or ssn throw VALIDATION_ERROR."],
      ]} />
      <Callout tone="danger" title="Minimize what you send">The key filter is a safety net, not a policy. Don’t send passwords, tokens, card data, credentials, health data, or free text that may contain personal data.</Callout>
      <Body>Don’t track <code>app_opened</code>, <code>app_backgrounded</code> or notification opens yourself: the SDK records the first two, and opens are attributed through a separate request.</Body>
    </Section>
    <SuggestedEvents automatic="app_opened and app_backgrounded are sent by the SDK." />
    <Section id="options" title="TrackOptions & idempotency">
      <DataTable headers={["Option", "Default", "Use"]} rows={[
        ["eventId", "a new cuid", "Stable ID for a business action, so a retried action can be de-duplicated."],
        ["timestamp", "now", "When it happened (Date or ISO string)."],
        ["sessionId", "current session", "Override only if you manage sessions yourself."],
        ["source", "—", "Where in the app it happened, e.g. checkout_screen."],
      ]} />
      <CodeBlock code={code.idempotent} />
      <Callout tone="tip" title="Duplicates in development">React Strict Mode runs effects twice. Track from user actions (handlers), not from mount effects.</Callout>
    </Section>
    <Section id="batch" title="trackBatch">
      <CodeBlock code={code.batch} />
    </Section>
    <Section id="typed" title="A typed tracking helper">
      <CodeBlock code={code.typed} filename="src/analytics/events.ts" />
    </Section>
    <Section id="consent" title="Consent">
      <CodeBlock code={code.consent} />
      <List items={[
        <>Analytics consent is allowed until set to <code>false</code>. Then <code>track()</code> drops events (still returning an ID) — they are not queued for later.</>,
        "Email and push marketing consent are saved and sent to PixlPush, for the anonymous or identified user.",
        "Choices persist across launches and merge with earlier ones.",
        <>Marketing push consent is not the OS notification permission. Ask for that separately (<LinkBox href={rn(base, "push", "permission")} sx={{ color: "inherit" }}>Ask for permission</LinkBox>).</>,
      ]} />
    </Section>
    <Section id="queue" title="Offline queue & retries">
      <List items={[
        "Every call is queued and persisted (with AsyncStorage) before sending, in FIFO order. Consecutive events are sent together, up to 100 per request.",
        "The queue flushes every 15 seconds, when the app comes to the foreground, and when it goes to the background.",
        "Network errors, timeouts, 5xx and 429 are retried with exponential backoff (2 s doubling to 60 s, ±20% jitter; Retry-After is honoured).",
        <>Rejected items (401, 403, 413, 422) are discarded, not retried. A rejected batch is retried one event at a time so valid events survive. <code>SDK_KEY_INVALID</code>, <code>SDK_KEY_PROJECT_MISMATCH</code> and <code>PROJECT_INACTIVE</code> also stop the current flush.</>,
        "Up to 1,000 items, for 7 days. When full, the oldest event or open is dropped first and QUEUE_FULL is reported to onError.",
        "Without AsyncStorage the queue is in memory and lost when the app closes.",
        "If the OS kills the app before a flush finishes, the remaining items are sent on the next launch.",
      ]} />
      <CodeBlock code={code.flush} />
    </Section>
    <Section id="lifecycle" title="Lifecycle & sessions">
      <DataTable headers={["Event", "When", "Properties"]} rows={[
        ["app_opened", "configure(), and each return to the foreground", "from_background: boolean"],
        ["app_backgrounded", "Each move to the background", "session_duration_seconds: number"],
      ]} />
      <Body>Turn both off with <code>trackLifecycleEvents: false</code>. A session ends after 30 minutes without activity (<code>sessionInactivityTimeoutMs</code>).</Body>
      <Callout tone="warning" title="There is no ‘app killed’ event">Mobile OSes don’t tell apps when they’re force-quit, so the SDK never reports one. Treat app_backgrounded as the last reliable signal.</Callout>
    </Section>
  </>;
}

const IOS_APNS_TOKEN = `import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { PixlPush } from "@pixlpush/react-native";

/** iOS app without Firebase: register the native APNs token with PixlPush. */
export async function registerIosPush() {
  if (Platform.OS !== "ios") return;
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") return;
  // The native device token (hex), NOT getExpoPushTokenAsync().
  const { data: token } = await Notifications.getDevicePushTokenAsync();
  await PixlPush.updatePushToken(token, "apns", "granted");
}`;

export function Push({ base }: GuideProps) {
  return <>
    <Section id="how" title="How push works">
      <List ordered items={[
        <>Your app is configured for Firebase, and PixlPush has the service account (<LinkBox href={rn(base, "firebase")} sx={{ color: "inherit" }}>Firebase & push setup</LinkBox>).</>,
        "The user grants permission; the SDK sends the device’s FCM token, linked to the current user and installation.",
        "PixlPush sends through FCM (FCM relays to APNs on iOS) with a pp_job_id in the data payload.",
        "A tap is reported back with that job ID, which attributes the open to the campaign or journey.",
      ]} />
      <Callout tone="warning" title="Use native device tokens">Send the native FCM token with provider <code>&quot;fcm&quot;</code>, or, for an iOS app without Firebase, the native APNs device token with provider <code>&quot;apns&quot;</code> (<LinkBox href={rn(base, "push", "ios-without-firebase")} sx={{ color: "inherit" }}>iOS without Firebase</LinkBox>). Expo push tokens (<code>ExponentPushToken[…]</code>) work with neither.</Callout>
      <Body>Tokens rotate and can move between users on a shared device. Never use one as a user identifier.</Body>
    </Section>
    <Section id="listeners" title="Register listeners first">
      <CodeBlock code={code.listeners} filename="src/lib/pixlpush-listeners.ts" />
      <Body>Each listener returns an unsubscribe function. Module-level listeners live for the app’s lifetime; inside components, unsubscribe in the effect cleanup.</Body>
    </Section>
    <Section id="permission" title="Ask for permission">
      <CodeBlock code={code.permission} filename="src/notifications/enable-notifications.ts" />
      <List items={[
        "Ask in context (after onboarding, or from a toggle), not at launch: a denied iOS prompt can’t be shown again.",
        "Android 13+ needs the POST_NOTIFICATIONS runtime permission; earlier versions grant it at install.",
        "iOS provisional permission is reported as \"provisional\" and still receives quiet notifications.",
      ]} />
    </Section>
    <Section id="permission-changes" title="Permission changes in Settings">
      <Body>When the user turns notifications on or off in iOS or Android Settings, the SDK notices the next time the app comes to the foreground (it runs <code>syncPushToken()</code> on start and on every foreground) and sends only a change. PixlPush stops sending to a device that is no longer allowed, and the user’s activity shows “Notifications allowed”, “Notifications blocked” or “Notifications permission reset”, with the browser or device.</Body>
      <CodeBlock code={'const off = PixlPush.addPushPermissionListener((permission) => {\n  // "granted" | "provisional" | "denied" | "not_determined", only on a change\n});'} />
    </Section>
    <Section id="tokens" title="Token sync">
      <DataTable headers={["Trigger", "What happens"]} rows={[
        ["configure() with autoPush", "syncPushToken() runs once."],
        ["App returns to foreground", "syncPushToken() runs again — this also catches permission granted later in Settings."],
        ["FCM token refresh", "The new token is sent automatically."],
        ["syncPushToken() yourself", "After your permission prompt, and after identify()/reset()."],
      ]} />
      <Body><code>syncPushToken()</code> reads the Firebase permission: authorized or provisional sends the token; denied sends <code>updatePushPermission(&quot;denied&quot;)</code>. Without React Native Firebase it does nothing.</Body>
    </Section>
    <Section id="states" title="Foreground, background, cold start">
      <DataTable code={false} headers={["App state", "Receipt", "Tap"]} rows={[
        ["Foreground", "PixlPush handles the Firebase message once. It displays one local notification when expo-notifications or an injected CLI notificationModule is available; otherwise use the received listener for in-app UI.", "Automatic when the notification module preserves data.pp_job_id."],
        ["Background", "Shown by the OS.", "Automatic: recorded and notification_opened emitted."],
        ["Quit (cold start)", "Shown by the OS.", "Automatic during configure() — which is why listeners must exist first."],
      ]} />
      <Body>PixlPush registers its own Firebase foreground listener. With <code>expo-notifications</code>, it displays one local notification automatically. A React Native CLI app can provide a <code>NotificationModule</code> to let the SDK display one; without a local notification renderer, use the received listener for an in-app banner.</Body>
      <CodeBlock code={code.foreground} filename="src/notifications/foreground.ts" />
      <Callout tone="warning" title="Do not add a second foreground handler">Do not register another Firebase <code>onMessage</code> listener, call <code>handleNotification()</code> yourself for those messages, or schedule another local notification. The SDK already handles receipt and Expo display; duplicating this path can show duplicate notifications and emit the received event twice.</Callout>
      <Body><code>getInitialNotification()</code> on the SDK only returns a payload you stored with <code>setInitialNotification()</code>; it does not ask Firebase. You don’t need it with React Native Firebase.</Body>
    </Section>
    <Section id="actions" title="Actions and deep links">
      <Body>A plain tap emits <code>notification_opened</code>; an action button emits <code>notification_action</code> with its <code>actionId</code>. The normalized payload exposes <code>deepLink</code> (from <code>deepLink</code>, <code>url</code> or <code>link</code> in data), <code>title</code>, <code>body</code>, <code>campaignId</code>, <code>journeyId</code> and the raw <code>data</code>. On a cold start, queue navigation until your navigator is ready.</Body>
    </Section>
    <Section id="attribution" title="Open attribution">
      <List items={[
        <>An open is recorded only when the payload carries <code>pp_job_id</code> (or <code>notificationJobId</code>) — PixlPush adds it to every notification it sends.</>,
        "Opens are sent immediately (the queue is flushed), separately from your events.",
        "A tap reported by both Firebase and expo-notifications is recorded once per job ID.",
      ]} />
    </Section>
    <Section id="expo-notifications" title="Using expo-notifications">
      <Body>If <code>expo-notifications</code> is installed, the SDK also records taps from its response listener. For tokens, React Native Firebase is the supported path on both platforms. Without it, Android can still register its FCM device token:</Body>
      <CodeBlock code={code.expoToken} />
      <Body>On iOS without Firebase, register the native APNs token instead: see <LinkBox href={rn(base, "push", "ios-without-firebase")} sx={{ color: "inherit" }}>iOS without Firebase</LinkBox>. Never pass an Expo push token to PixlPush.</Body>
    </Section>
    <Section id="ios-without-firebase" title="iOS without Firebase (APNs)">
      <Body>If your iOS app does not include Firebase, PixlPush can send through Apple Push (APNs) directly. Connect your APNs key once in Project settings → Push setup → <b>Apple Push (iOS without Firebase)</b>: upload the <code>.p8</code> file from Apple Developer → Keys with its Key ID, your Team ID and the app’s bundle ID. Android apps still need Firebase.</Body>
      <Body>Then send the native device token (hex) with provider <code>&quot;apns&quot;</code>:</Body>
      <CodeBlock code={IOS_APNS_TOKEN} filename="src/notifications/register-ios-push.ts" />
      <List items={[
        "Development (Xcode) and TestFlight / App Store tokens both work; PixlPush picks the right Apple server per token.",
        "The tap still reports the open: pp_job_id is at the top level of the APNs payload, where the SDK reads it.",
        "Images: add a Notification Service Extension that downloads pp_image_url (PixlPush sets mutable-content).",
        "Project settings → Push setup shows the number of iOS devices on the Apple Push card.",
      ]} />
    </Section>
    <Section id="cli-module" title="React Native CLI adapter">
      <Body>A bare React Native CLI app can use Notifee or another local-notification library. Pass a <code>NotificationModule</code> to <code>configure()</code>; the adapter forwards display and response callbacks to the SDK. Do not call a click endpoint or a manual PixlPush open method.</Body>
      <CodeBlock code={code.cliModule} filename="src/notifications/notification-module.ts" />
      <Callout tone="warning" title="Preserve the PixlPush data">When your local library displays the notification, keep <code>content.data</code> unchanged, especially <code>pp_job_id</code>. The SDK then records the tap automatically.</Callout>
    </Section>
    <Section id="test" title="Test matrix">
        <Checklist items={[
          "Android and iOS release-like builds on physical devices.",
          "Permission granted, denied, and granted later in Settings (then foreground the app).",
          "Foreground receipt shows your in-app UI.",
          "Background tap and cold-start tap both open the deep link and are attributed.",
          "Action buttons reach addNotificationActionListener.",
          "Token refresh (reinstall) re-registers.",
          "Logout: the former user no longer receives pushes on this device.",
        ]} />
      <SubHeading>Verify in PixlPush</SubHeading>
      <Body>Project settings → Push setup shows the Firebase device-token count under <b>Token sync</b> and the iOS device count on the Apple Push card; send a test push to your QA user and confirm its open is counted.</Body>
    </Section>
  </>;
}
