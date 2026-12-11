export type SegmentSource = 'sdk' | 'webhook';

/** Server events that add users to a segment and remove them from it. */
export type ServerCondition = { enter: string[]; exit: string[]; /** The exit list in plain words. */ leaves: string };

export type SegmentPurpose = {
  key: string;
  label: string;
  /** Null: ask what the segment should identify, then let the customer pick. */
  source: SegmentSource | null;
  why: string;
  suggestedName: string;
  /** Webhook purposes: the standard event names that drive membership. */
  server?: ServerCondition;
  /** SDK event recommendations. These are suggested only; customers select them explicitly. */
  sdk?: { enter: string[]; exit: string[] };
};

// An event adds users to at most one segment, so trial and paid-subscription events stay separate.
const ACTIVE = ['trial_converted', 'subscription_started', 'subscription_renewed', 'subscription_upgraded', 'subscription_product_changed', 'subscription_renew_restored', 'subscription_restored'];
const CANCELLED = ['subscription_canceled', 'subscription_cancelled'];
const ENDED = ['subscription_expired', 'subscription_refunded', 'subscription_revoked'];
const TRIAL_ACTIVE = ['trial_started'];
const TRIAL_CANCELLED = ['trial_canceled'];
const TRIAL_OVER = ['trial_converted', 'trial_expired'];
const PAYWALL_EXIT = ['trial_started', 'purchase', 'purchase_completed', 'subscription_started'];
const TRIAL_WHY = 'Trial status is managed by your billing system, so PixlPush recommends syncing it from your server.';

/** Other (non-Purchase) defaults that also have an exit event: users leave when a newer exit event arrives. */
export const OTHER_EXIT_PRESETS = new Set(['paywall_drop_off', 'account_paused']);
/** Whether a segment shows an exit event: Purchase segments, the subscription/trial defaults, and Paywall drop-off / Paused account. Takes a preset key or label. */
export function hasExitEvent(keyOrLabel: string | undefined | null, purchase = false): boolean {
  if (purchase) return true;
  const key = SEGMENT_PURPOSES.find((p) => p.key === keyOrLabel || p.label === keyOrLabel)?.key;
  return !!key && (OTHER_EXIT_PRESETS.has(key) || /^(subscription|trial)_/.test(key));
}

/** PixlPush's predefined lifecycle segments, in the order they are listed and offered (labels = preset names). */
export const SEGMENT_PURPOSES: SegmentPurpose[] = [
  { key: 'user_identified', label: 'User identified', source: 'sdk', why: 'PixlPush records user_identified once per user, when identify() first links your own user id or the webhook creates the user.', suggestedName: 'User identified', sdk: { enter: ['user_identified'], exit: [] } },
  { key: 'registration_started', label: 'Registration started', source: 'sdk', why: 'The app or website can track when someone starts registration.', suggestedName: 'Registration started', sdk: { enter: ['registration_started'], exit: ['registration_completed', 'signed_up', 'signup_completed', 'account_created'] } },
  { key: 'registration_completed', label: 'Registration completed', source: 'sdk', why: 'Track when sign-up finishes (registration_completed, signed_up, signup_completed or account_created) in the app, website or webhook.', suggestedName: 'Registration completed', sdk: { enter: ['registration_completed'], exit: [] } },
  { key: 'paywall_drop_off', label: 'Paywall drop-off', source: 'sdk', why: 'Track the checkout flow and users who begin checkout but do not purchase.', suggestedName: 'Paywall drop-off', server: { enter: ['begin_checkout'], exit: PAYWALL_EXIT, leaves: 'when they start a trial or purchase' }, sdk: { enter: ['begin_checkout'], exit: ['purchase_completed', 'subscription_started', 'trial_started'] } },
  { key: 'subscription_active', label: 'Uncancelled active subscription', source: 'webhook', why: 'The billing backend can confirm the current subscription status.', suggestedName: 'Active subscription', server: { enter: ACTIVE, exit: [...CANCELLED, ...ENDED], leaves: 'when they cancel, or the subscription ends' } },
  { key: 'subscription_cancelled', label: 'Cancelled active subscription', source: 'webhook', why: 'The billing backend can report cancellation while access remains active.', suggestedName: 'Cancelled, still active', server: { enter: CANCELLED, exit: [...ENDED, ...ACTIVE], leaves: 'when the subscription ends or they renew' } },
  { key: 'subscription_expired', label: 'Expired subscription', source: 'webhook', why: 'The billing backend can confirm that the subscription has expired.', suggestedName: 'Expired subscription', server: { enter: ENDED, exit: ACTIVE, leaves: 'when they subscribe again' } },
  { key: 'trial_active', label: 'Uncancelled trial user', source: 'webhook', why: TRIAL_WHY, suggestedName: 'Trial, not cancelled', server: { enter: TRIAL_ACTIVE, exit: [...TRIAL_CANCELLED, ...TRIAL_OVER], leaves: 'when they cancel the trial, or the trial ends or turns into a subscription' } },
  { key: 'trial_cancelled', label: 'Cancelled trial user', source: 'webhook', why: TRIAL_WHY, suggestedName: 'Trial cancelled', server: { enter: TRIAL_CANCELLED, exit: [...TRIAL_ACTIVE, ...TRIAL_OVER], leaves: 'when the trial ends, turns into a subscription or starts again' } },
  { key: 'account_paused', label: 'Paused account', source: 'sdk', why: 'The app can track when a user pauses or reactivates their account.', suggestedName: 'Paused account', server: { enter: ['account_paused'], exit: ['account_resumed'], leaves: 'when they resume their account' }, sdk: { enter: ['account_paused'], exit: ['account_resumed'] } },
  { key: 'other', label: 'Something else', source: null, why: '', suggestedName: '' },
];

export const SOURCE_COPY: Record<SegmentSource, { title: string; detail: string }> = {
  sdk: { title: 'SDK', detail: 'This is an app action. Track the event in your app so PixlPush can add users to the segment when it happens.' },
  webhook: { title: 'Webhook/API', detail: 'This status is managed by your billing system or backend. Connect that system so PixlPush can receive status changes and keep this segment current.' },
};

/** Recommendations are only active in the draft after explicit selection. */
export function classifyRecommendedEvents(recommended: string[], observed: Set<string>, selected: string[]) {
  return {
    active: recommended.filter((name) => selected.includes(name) && observed.has(name)),
    selectedPending: recommended.filter((name) => selected.includes(name) && !observed.has(name)),
    inactive: recommended.filter((name) => !selected.includes(name)),
    hasObservedRecommendation: recommended.some((name) => observed.has(name)),
  };
}

/** Same words, ignoring case, spacing, punctuation, underscores, "cancelled"/"canceled" and plurals. */
const normalizeSegmentName = (value: string) =>
  value
    .toLowerCase()
    .replace(/cancell/g, "cancel")
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((word) => (word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word))
    .join("");

/** Clear equivalents of each predefined segment's name (whole names only; anything looser is just suggested). */
const PREDEFINED_SYNONYMS: Record<string, string[]> = {
  user_identified: ["identified users", "known users", "identified"],
  registration_started: ["signup started", "sign up started", "onboarding started", "onboarding incomplete", "registration incomplete", "signup incomplete"],
  registration_completed: ["signed up", "registered users", "signup completed", "sign up completed", "account created", "onboarding completed"],
  paywall_drop_off: ["paywall dropoff", "paywall abandoned", "paywall abandonment", "paywall bounced"],
  subscription_active: ["active subscription", "active subscribers", "uncancelled subscription", "uncancelled subscribers"],
  subscription_cancelled: ["cancelled subscription", "cancelled subscribers"],
  subscription_expired: ["expired subscribers", "lapsed subscribers", "lapsed subscription"],
  trial_active: ["active trial", "trial users", "uncancelled trial", "in trial"],
  trial_cancelled: ["cancelled trial", "trial cancelled"],
  account_paused: ["paused account", "paused users"],
};

/**
 * The predefined segment an external segment name clearly means, or undefined. Exact names
 * match regardless of formatting ("Paywall Drop Off" → Paywall drop-off), and so do the clear
 * equivalents above. Names with extra qualifiers ("Premium Cancelled") never match here.
 */
export function matchPredefined(name: string): string | undefined {
  const target = normalizeSegmentName(name);
  if (!target) return undefined;
  return SEGMENT_PURPOSES.find(
    (item) =>
      item.key !== "other" &&
      [item.label, ...(PREDEFINED_SYNONYMS[item.key] ?? [])].some((candidate) => normalizeSegmentName(candidate) === target),
  )?.label;
}

export type SdkSource = "mobile" | "web";
type EventSet = { enter: string[]; exit: string[] };

/**
 * SDK events that help each predefined segment reach its goal, per SDK. Only suggestions: they
 * are shown unticked and added only when the customer selects them.
 */
const SDK_RECOMMENDATIONS: Record<string, { both: EventSet; mobile?: Partial<EventSet>; web?: Partial<EventSet> }> = {
  user_identified: { both: { enter: ["user_identified"], exit: [] } },
  registration_started: {
    both: { enter: ["registration_started"], exit: ["registration_completed", "signup_completed", "signed_up", "account_created", "onboarding_completed"] },
  },
  registration_completed: { both: { enter: ["registration_completed"], exit: [] } },
  paywall_drop_off: {
    both: { enter: ["begin_checkout"], exit: ["purchase_completed", "subscription_started", "trial_started"] },
    web: { exit: ["checkout_completed"] },
    mobile: { exit: ["restore_purchases_completed"] },
  },
  subscription_active: { both: { enter: ["subscription_started", "purchase_completed"], exit: ["subscription_canceled", "subscription_expired"] } },
  subscription_cancelled: { both: { enter: ["subscription_canceled"], exit: ["subscription_expired", "subscription_started"] } },
  subscription_expired: { both: { enter: ["subscription_expired"], exit: ["subscription_started", "purchase_completed"] } },
  trial_active: { both: { enter: ["trial_started"], exit: ["trial_canceled", "trial_converted", "trial_expired"] } },
  trial_cancelled: { both: { enter: ["trial_canceled"], exit: ["trial_converted", "trial_expired", "trial_started"] } },
  account_paused: { both: { enter: ["account_paused"], exit: ["account_resumed"] } },
};

export type EventChoice = {
  name: string;
  /** active: configured for the segment now · recommended: suggested, off until selected · received: other events this SDK sent. */
  state: "active" | "recommended" | "received";
  /** This SDK has sent the event. */
  received: boolean;
};

/**
 * Entry and exit choices for one segment and SDK. For a predefined segment: its configured events
 * (active), then its recommendations for that SDK (inactive), then any other events the SDK sent.
 * For a custom segment (no key): only events the SDK sent, none active and none recommended.
 */
export function entryExitChoices(presetKey: string | undefined, source: SdkSource, configured: EventSet | undefined, observed: string[]): { entry: EventChoice[]; exit: EventChoice[] } {
  const rec = presetKey ? SDK_RECOMMENDATIONS[presetKey] : undefined;
  const seen = new Set(observed);
  const build = (side: keyof EventSet): EventChoice[] => {
    const active = configured?.[side] ?? [];
    const recommended = rec ? [...rec.both[side], ...(rec[source]?.[side] ?? [])] : [];
    const names = [...new Set([...active, ...recommended, ...observed])];
    return names.map((name) => ({
      name,
      state: active.includes(name) ? "active" : recommended.includes(name) ? "recommended" : "received",
      received: seen.has(name),
    }));
  };
  return { entry: build("enter"), exit: build("exit") };
}

/** External segments still saved under their own alias that need a real published association. */
export function predefinedAssociationsToPublish(
  segments: { sourceName: string; lifecycle?: string }[],
): string[] {
  return segments.flatMap(({ sourceName, lifecycle }) => {
    const predefined = matchPredefined(sourceName);
    if (!predefined || lifecycle === predefined) return [];
    // Respect an explicit custom choice or an explicit unlink.
    if (lifecycle !== undefined && lifecycle !== sourceName) return [];
    return [sourceName];
  });
}
