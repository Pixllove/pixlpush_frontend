import { Body, Callout, DataTable, List, Section } from "./DocsPrimitives";

// One list for every platform's Events guide and the AI setup prompts, so they suggest the same names.
// Names are only suggestions: PixlPush accepts any snake_case name, but journeys work best when the
// event that starts a journey has a matching event that ends it.
export const suggestedEvents: [name: string, when: string, journey: string][] = [
  ["registration_started", "Right after identify(), when the signed-in user starts sign-up (their profile is not finished yet). Never before identify(), never for a returning user who already finished. Send it once per user: eventId registration_started_<userId>.", "Moves the user from User identified to Registration started: nudge users who do not finish."],
  ["signed_up", "Registration is finished, together with registration_completed. Never send it with registration_started: it ends that segment.", "Starts a welcome / onboarding journey; ends the Registration started segment."],
  ["registration_completed", "The last sign-up step succeeds (profile complete), and once for a returning user whose profile is already complete. Send it once per user: eventId registration_completed_<userId>.", "Moves the user to Registration completed; ends the Registration started segment."],
  ["onboarding_completed", "The user finishes your setup flow.", "Goal of the onboarding journey: users who send it leave."],
  ["feature_used", "A key feature is used (property: feature).", "Branch an Events step: nudge users who never tried it."],
  ["begin_checkout", "The user starts the checkout flow (properties: plan, placement).", "Entry event of Paywall drop-off; starts an abandoned checkout journey. trial_started or a purchase (purchase_completed, subscription_started, or the webhook purchase event) is its exit event."],
  ["cart_item_added", "An item is added to the cart.", "Starts an abandoned-cart journey."],
  ["purchase_completed", "Payment is confirmed (properties: amount, currency, plan).", "Exit event of Paywall drop-off; ends checkout journeys; starts a post-purchase journey."],
  ["checkout_completed", "Website: checkout finishes.", "Ends the Paywall drop-off segment on the web."],
  ["restore_purchases_completed", "App: the user restores earlier purchases.", "Ends the Paywall drop-off segment in the app."],
  ["trial_started", "A free trial begins (properties: plan, trial_days).", "Enters the Trial segment; exit event of Paywall drop-off."],
  ["trial_canceled", "The user cancels a running trial.", "Moves users from Trial to Trial cancelled."],
  ["trial_converted", "A trial turns into a paid subscription.", "Ends the Trial segments."],
  ["trial_expired", "A trial ends without converting.", "Ends the Trial segments; starts a win-back journey."],
  ["subscription_started", "A paid subscription begins (properties: plan, billing_period).", "Enters the Active subscription segment; exit event of Paywall drop-off; ends trial journeys."],
  ["subscription_canceled", "A subscription is cancelled while access remains.", "Enters the Cancelled subscription segment; starts a win-back journey."],
  ["subscription_expired", "A subscription ends.", "Enters the Expired subscription segment; subscription_started is its goal."],
  ["account_paused", "The user pauses their account. Also send accountStatus: \"paused\" with identify() or updateUser().", "Sets the account status to paused; entry event of Paused account."],
  ["account_resumed", "The user reactivates a paused account. Also send accountStatus: \"active\".", "Sets the account status back to active; exit event of Paused account. The user is then in no segment until a newer entry event."],
];

/** The order the default Lifecycle segments expect, the same for every SDK (docs and AI prompts). */
export const registrationFlow: string[] = [
  "SDK starts: call identify() as soon as the user is known (after login/sign-up, and on app start for a restored session). PixlPush records user_identified, so the user is in User identified.",
  "Sign-up begins: right after that identify(), if the user still has to finish registration, track registration_started. The user moves to Registration started.",
  "Sign-up finishes: when the last registration step succeeds, track registration_completed (and signed_up). The user moves to Registration completed. Never track signed_up at the start of sign-up: it is an exit event of Registration started.",
  "Returning users: when sign-in returns a user whose profile is already complete (they registered before PixlPush was added, or reinstalled the app), track registration_completed right after identify(). Without it, users who registered before the integration stay in User identified forever, because their sign-up step never runs again.",
  "Send each registration event once per user with a stable eventId built from the user ID, e.g. registration_completed_<userId>. PixlPush drops an event whose eventId it already has, so re-logins, reinstalls and cleared app data never move a user back into an earlier segment (out of Paywall drop-off, say), while existing users are still backfilled once. Never use a random or timestamp-based id for these.",
  "Decide \"profile complete\" from a field the sign-in response itself returns for every user (for example a stored onboarding level or profileCompletedAt), not from a field only the profile endpoint returns; otherwise a returning user looks unfinished and gets registration_started. \"Complete\" means every required onboarding field is saved, not just the first one.",
  "Track registration events only from the sign-in response (registration_started, or registration_completed for a returning user) and from the last registration step. Never from a profile refetch (app start, profile screen, after a purchase): it can run in the middle of onboarding, when a half-filled profile looks finished, and registration_completed would land before registration_started and the user would end up back in Registration started.",
  "Do not track registration_started before identify(): it would belong to an anonymous profile and the user would stay in User identified. Do not pass a custom source option on these events.",
];

/** How PixlPush places a user in one Lifecycle segment, the same for every SDK (docs and AI prompts). */
export const segmentRules: string[] = [
  "A user is in one Lifecycle segment at a time. Every event moves its user right away.",
  "Purchase rules win first (current subscription or purchase state). Then account status: accountStatus \"paused\" puts the user in Paused account until it is \"active\" again.",
  "Otherwise the newest entry event wins, whichever source sent it (app SDK, website SDK or webhook).",
  "Entry and exit events: Purchase segments, Paywall drop-off and Paused account have both. A newer exit event removes the user. Paywall drop-off: begin_checkout enters; trial_started or a purchase (purchase_completed, subscription_started, or the webhook purchase event) exits. Paused account: account_paused enters; account_resumed exits. Other segments have only entry events.",
  "A new project starts with 4 default segments on: User identified, Registration started, Registration completed and Paywall drop-off. Any other default segment switches on the first time PixlPush receives one of its entry events.",
  "Pausing: track account_paused and send accountStatus \"paused\"; resuming: track account_resumed and send accountStatus \"active\". Either one alone also works, but send both.",
  "After account_resumed the user is in no Lifecycle segment until a newer entry event arrives; events from before the resume never place them again. Purchase rules still apply.",
];
export const segmentRulesText = segmentRules.map((line) => `- ${line}`).join("\n");

/** The same list as plain text, for the AI setup prompts. */
export const suggestedEventsText = suggestedEvents.map(([name, when, journey]) => `- ${name}: ${when} ${journey}`).join("\n");

export function SuggestedEvents({ automatic }: { automatic: string }) {
  return (
    <Section id="suggested" title="Suggested events for journeys">
      <Body>Journeys start when a user sends an event, branch on events they send, and end when they send a goal event. Track these where they apply to your product, and you can build the common journeys without another release.</Body>
      <Callout tone="note" title="Registration flow: User identified → Registration started → Registration completed">
        <List items={registrationFlow} />
      </Callout>
      <Callout tone="note" title="How a user's Lifecycle segment is chosen">
        <List items={segmentRules} />
      </Callout>
      <DataTable headers={["Event", "Send it when", "What it unlocks"]} rows={suggestedEvents} />
      <List items={[
        "Track both ends of a journey: the event that starts it and the goal that ends it. Without the goal, people who already bought keep getting reminders.",
        "Keep names stable. A journey matches the exact name, so renaming an event stops the journeys that use it.",
        "Put variable details in properties (plan, placement, feature), not in the name.",
        "Send purchase and subscription events only after payment is confirmed.",
      ]} />
      <Callout tone="note" title="Already tracked for you">{automatic} No code needed: use them for re-engagement segments such as “not active in the last 7 days”.</Callout>
    </Section>
  );
}
