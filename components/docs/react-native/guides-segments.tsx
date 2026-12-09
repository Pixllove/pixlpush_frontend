import CodeBlock from "../CodeBlock";
import { Body, Callout, DataTable, Expect, List, Section, Step } from "../DocsPrimitives";
import { LinkBox } from "../links";
import { rn, type GuideProps } from "./guides-setup";

const howSegmentsWork = <Callout tone="note" title="How lifecycle segments decide">
  Any selected entry event can add a user, and any selected exit event can remove them. If a segment has no exit event, it stays matched until another lifecycle segment takes the user. Each user belongs to <b>one</b> segment: PixlPush checks custom segments before predefined segments.
</Callout>;

const createSteps = (event: string, name: string) => [
  <>Open <LinkBox href="/dashboard/users" sx={{ color: "inherit" }}><b>Users</b></LinkBox> → <b>Lifecycle segments</b> tab → <b>Create segment</b>.</>,
  <>Choose the <b>Mobile App</b> SDK. Select <code>{event}</code> as an entry event; choose exit events if users should leave this segment on another event. Lists show events received from that SDK, and any selected recommendation stays optional until selected.</>,
  <><b>Add segment details</b>: enter <b>Segment name</b> “{name}” and a short description.</>,
  <>Click <b>Create segment</b>.</>,
];

export function EngagementSegment({ base }: GuideProps) {
  return <>
    <Section id="goal" title="What you’ll build">
      <Body>A lifecycle segment of people who have used your app, built from events the SDK already records — no extra tracking code. You then use it as the audience of a return-engagement journey.</Body>
      {howSegmentsWork}
      <Callout tone="note" title="Event name ideas">
        For product actions, common names include <code>onboarding_started</code>, <code>onboarding_completed</code>, <code>begin_checkout</code>, <code>purchase_completed</code>, <code>subscription_started</code>, <code>trial_started</code>, and <code>subscription_canceled</code>. Track only the actions that fit your app. They appear in the segment picker after this SDK sends them.
      </Callout>
    </Section>

    <Step id="events" number={1} title="Check the events">
      <Body>With the SDK configured, these are recorded automatically (unless you set <code>trackLifecycleEvents: false</code>):</Body>
      <DataTable headers={["Event", "Sent when", "Properties"]} rows={[
        ["app_opened", "The app starts, and each time it returns to the foreground", "from_background"],
        ["app_backgrounded", "The user leaves the app (home, app switch, lock)", "session_duration_seconds"],
      ]} />
      <Callout tone="note" title="Events are not default segments"><code>app_opened</code> is a normal event: the SDK records it and you can map it in the webhook. It no longer drives a predefined segment (“First app open” was removed). The predefined <b>User identified</b> segment follows <code>user_identified</code>, which PixlPush records once per user when <code>identify()</code> first links your own user id or the webhook creates the user.</Callout>
      <Callout tone="warning" title="Don’t track app_closed">Phones don’t tell apps when they’re swiped away or killed, so an <code>app_closed</code> event can’t be sent reliably. <code>app_backgrounded</code> is the last signal you reliably get.</Callout>
      <Body>Want a narrower audience, such as people who actually used a core feature? Track that action yourself and build the segment on it instead:</Body>
      <CodeBlock code={`await PixlPush.track("feature_used", { feature: "playlist_created" });`} />
    </Step>

    <Step id="segment" number={2} title="Create the segment">
      <List ordered items={createSteps("app_backgrounded", "Left the app")} />
      <Body>Because <code>app_backgrounded</code> is sent by almost every user, this segment is broad. Create it <b>after</b> your more specific segments (such as “Paid Customer”), or it will claim their users first.</Body>
    </Step>

    <Section id="inactive" title="Option: only users who stopped coming back">
      <Body>A lifecycle segment means “has ever done it”. To reach people who <b>left and haven’t returned</b>, use an audience group, which supports time windows:</Body>
      <List ordered items={[
        <>Open <b>Users</b> → <b>Audience groups</b> tab → <b>Create group</b>, name it “Inactive for 7 days”, and open it.</>,
        <>Under <b>Group conditions</b>, add: <b>Choose a filter</b> → <b>Performed Event</b>, <b>Choose an operator</b> → <b>Performed in the last 30 days</b>, <b>Choose a value</b> → <code>app_backgrounded</code>.</>,
        <>Add a second condition: <b>Performed Event</b> → <b>Not performed in the last 7 days</b> → <code>app_opened</code>.</>,
        <>Conditions are joined with <b>AND</b>. Click <b>Save conditions</b>.</>,
      ]} />
      <Body>Result: users active in the last month who haven’t opened the app for a week. Use this group as the journey entrance instead of the segment.</Body>
    </Section>

    <Step id="journey" number={3} title="Use it in a journey">
      <Body>Open <LinkBox href="/dashboard/journeys" sx={{ color: "inherit" }}><b>Journey Automations</b></LinkBox>, create a journey and set its entrance to the lifecycle segment <b>Left the app</b> — or to the audience group <b>Inactive for 7 days</b>. Push messages reach users with an active device token; see <A base={base} />.</Body>
    </Step>

    <Step id="verify" number={4} title="Verify">
      <List ordered items={["Open your development build, then send it to the background.", "In Users, open your test user and confirm app_opened and app_backgrounded appear.", "In Lifecycle segments, open “Left the app” and check that your test user is listed."]} />
      <Expect>The test user is in <b>Left the app</b> — unless an older segment matched them first.</Expect>
    </Step>
  </>;
}

const A = ({ base }: { base: string }) => <LinkBox href={rn(base, "push", "tokens")} sx={{ color: "inherit" }}>Token sync</LinkBox>;

export function PaywallSegment({ base }: GuideProps) {
  return <>
    <Section id="goal" title="What you’ll build">
      <Body>A <b>Paywall drop-off</b> segment: people who saw a paywall and haven’t bought. Configure entry and exit events separately: a paywall view adds a user, and a purchase removes them.</Body>
      {howSegmentsWork}
    </Section>

    <Step id="events" number={1} title="Track the paywall events">
      <Body>Send <code>begin_checkout</code> when the user starts the paywall or checkout flow, and send purchase or subscription events only after the store confirms them.</Body>
      <CodeBlock filename="src/paywall/tracking.ts" code={`import PixlPush from "@pixlpush/react-native";

export function onCheckoutStarted(placement: string, plan: string) {
  return PixlPush.track("begin_checkout", { placement, plan });
}

export function onPurchaseConfirmed(purchase: { transactionId: string; plan: string; price: number; currency: string }) {
  return PixlPush.track(
    "purchase_completed",
    { plan: purchase.plan, value: purchase.price, currency: purchase.currency },
    { eventId: \`purchase:\${purchase.transactionId}\` }, // a retried confirmation counts once
  );
}`} />
      <Body>Subscriptions? Send <code>subscription_started</code> instead of (or as well as) <code>purchase_completed</code>. Event names are case-sensitive — use the same names everywhere. See <LinkBox href={rn(base, "events", "rules")} sx={{ color: "inherit" }}>naming rules</LinkBox>.</Body>
    </Step>

    <Step id="segments" number={2} title="Create the segment">
      <Body>Open <b>Users → Lifecycle Segments → Create a lifecycle segment</b>, choose <b>Paywall drop-off</b>, then choose Mobile App or Website. Select <code>begin_checkout</code> under entry events and <code>purchase_completed</code>, <code>subscription_started</code>, and/or <code>trial_started</code> under exit events. Recommendations stay inactive until selected. Any selected entry event adds the user; any selected exit event removes them.</Body>
      <DataTable code={false} headers={["User did", "Lifecycle state"]} rows={[
        ["Viewed the paywall", "Enters Paywall drop-off"],
        ["Bought later", "Leaves Paywall drop-off automatically"],
      ]} />
      <Callout tone="note" title="Choose the events your app sends">PixlPush shows events it has received from the selected SDK as observed. If no matching events have arrived yet, you can select the inactive recommendations and continue; users will match when those events arrive.</Callout>
    </Step>

    <Step id="verify" number={3} title="Verify">
      <List ordered items={["With a test account, start checkout and leave without buying.", "Check Users → your test user shows begin_checkout, and Lifecycle segments → Paywall drop-off lists them.", "Make a sandbox purchase or start a trial/subscription.", "The user leaves Paywall drop-off. If another segment matches them, they move there."]} />
      <Expect>The user leaves Paywall drop-off when a selected exit event arrives; no separate buyer segment is required.</Expect>
    </Step>
  </>;
}
