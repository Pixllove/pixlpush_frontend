/** Mirrors the backend's ProjectRole enum. */
export type ProjectRole =
  "owner" | "admin" | "developer" | "analyst" | "read_only" | "billing";

export type ProjectStatus = "active" | "suspended" | "deactivated" | "deleted";

export type ProjectEnvironment = "development" | "staging" | "production";

export type PlanName = "free" | "starter" | "pro" | "enterprise";

/** A Project as returned by GET /projects and POST /projects. */
export interface Project {
  id: string;
  name: string;
  slug: string;
  logoUrl?: string | null;
  status: ProjectStatus;
  suspensionReason?: string | null;
  role: ProjectRole;
  /** Same as role; present on list responses. */
  myRole?: ProjectRole;
  isOwner?: boolean;
  createdAt: string;
  updatedAt: string;
  deactivatedAt: string | null;
  recoveryUntil: string | null;
  subscription?: { plan: PlanName; status: string } | null;
  /** Payment state: grace (payment failed, access kept until graceEndsAt) or locked (workspace paused). */
  billing?: BillingAccess;
}

/** GET /projects/:projectId adds the settings fields, plan period and counts. */
export interface ProjectDetail extends Project {
  description: string | null;
  environment: ProjectEnvironment;
  subscription: {
    plan: PlanName;
    status: string;
    currentPeriodStart: string;
  } | null;
  _count?: { endUsers: number; members: number };
}

export interface BillingContact {
  email: string;
  name?: string | null;
  company?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  postalCode?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  region?: string | null;
  vatId?: string | null;
  /** After a save: whether the VAT id could be put on Stripe invoices (false for a country Stripe has no type for here). */
  taxIdSent?: boolean;
}

export type PaidPlan = "starter" | "pro";
export type BillingInterval = "month" | "year";
/** The billing state the backend keeps in step with Stripe (by webhook). */
export type BillingStatus =
  | "active" | "trialing" | "cancel_at_period_end" | "billing_attention"
  | "past_due" | "incomplete" | "paused" | "unpaid";
export type BillingProblem =
  | "payment_failed" | "payment_action_required" | "tax_location_missing"
  | "invoice_finalization_failed" | "dispute";

export interface SubscriptionState {
  plan: PlanName;
  status: BillingStatus;
  stripeStatus: string | null;
  /** A Stripe customer exists, so saved cards stay usable after a plan ends. */
  hasBillingAccount?: boolean;
  billingInterval: BillingInterval | null;
  currency: string | null;
  /** Smallest currency unit, for one interval, before tax. */
  unitAmount: number | null;
  taxExclusive: boolean;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  canceledAt: string | null;
  pendingPlan: PlanName | null;
  pendingInterval: BillingInterval | null;
  billingProblem: BillingProblem | null;
}

export interface BillingSubscription {
  /** null for a Project that never had a subscription: treat as Free. */
  subscription: SubscriptionState | null;
  billingContact: BillingContact | null;
}

/** One price that can be bought. Amounts are in the smallest currency unit, before tax. */
export interface BillingPrice {
  plan: PaidPlan;
  interval: BillingInterval;
  unitAmount: number;
  currency: string;
  taxExclusive: boolean;
}

export interface PlanLimits {
  reachableUsers: number | null;
  emailSendsPerMonth: number | null;
  pushSendsPerMonth: number | null;
  activeJourneys: number | null;
  aiCreditsPerMonth: number | null;
  eventsPerMonth: number | null;
}

export type BillingAdditionalUsageMode = "rate" | "upgrade" | "included" | "custom";

/** Additional usage pricing is returned in major currency units for display. */
export interface BillingAdditionalUsagePrice {
  mode: BillingAdditionalUsageMode;
  amount: number | null;
  unitSize: number | null;
}

export interface BillingAdditionalUsagePricing {
  currency: string;
  users: BillingAdditionalUsagePrice;
  events: BillingAdditionalUsagePrice;
  emails: BillingAdditionalUsagePrice;
}

/** Current usage above each plan allowance, measured in the same units as the pricing cards. */
export interface BillingAdditionalUsageCounts {
  users: number;
  events: number;
  emails: number;
}

export interface BillingUsage {
  plan: PlanName;
  periodStart: string;
  usage: { reachable_users: number; email_sends: number; push_sends: number; event_ingestion: number; active_journeys: number; ai_credits: number };
  limits: PlanLimits;
  overLimit: { reachableUsers: boolean; emailSends: boolean; pushSends: boolean; activeJourneys: boolean };
  /** Optional during the backend rollout; the UI falls back to the public pricing values. */
  additionalUsagePricing?: BillingAdditionalUsagePricing;
  /** Optional during the backend rollout; the UI derives these from usage and limits when absent. */
  additionalUsage?: BillingAdditionalUsageCounts;
}

export type AiCreditPackageName = "starter" | "growth" | "scale";
export type BillingCurrency = "aed" | "usd" | "eur";

export interface AiCreditPackage {
  package: AiCreditPackageName;
  credits: number;
  /** Amount in the currency's smallest unit, supplied by the billing backend. */
  unitAmount: number;
  currency: BillingCurrency;
  taxExclusive: boolean;
}

export interface AiCreditBalance {
  /** Unspent credits from confirmed one-time purchases; monthly included credits are reported separately in usage. */
  balance: number;
  /** Monthly plan allowance (null = unlimited) and purchased credits left; AI requests spend 1 credit each. */
  usage?: { periodStart: string; monthlyAllowance: number | null; usedThisPeriod: number; monthlyRemaining: number | null; purchasedBalance: number; available: number | null };
  packages: AiCreditPackage[];
}

export interface AiCreditPurchase {
  id: string;
  package: AiCreditPackageName;
  credits: number;
  currency: BillingCurrency;
  amountSubtotal: number;
  amountTax: number | null;
  amountTotal: number | null;
  paymentStatus: "pending" | "paid" | "failed" | "expired" | "refunded" | "partially_refunded" | "disputed" | "dispute_lost";
  creditStatus: "pending" | "not_granted" | "granted";
  grantedAt: string | null;
  createdAt: string;
}

export interface BillingInvoice {
  id: string;
  number: string | null;
  status: "draft" | "open" | "paid" | "uncollectible" | "void";
  currency: string;
  subtotalExcludingTax: number;
  tax: number;
  total: number;
  amountPaid: number;
  createdAt: string;
  hostedInvoiceUrl: string | null;
  invoicePdf: string | null;
}

export interface ProjectMember {
  id: string;
  role: ProjectRole;
  joinedAt?: string;
  state?: string;
  account: { id: string; email: string; name: string | null; avatarUrl?: string | null; twoFactorEnabled?: boolean };
  invitedBy?: { id: string; email: string; name: string | null } | null;
}

export type InvitationStatus = 'pending' | 'accepted' | 'expired' | 'revoked';

export interface ProjectInvitation {
  id: string;
  email: string;
  role: ProjectRole;
  status: InvitationStatus;
  expiresAt: string;
  acceptedAt?: string | null;
  createdAt: string;
  invitedBy?: { id: string; email: string; name: string | null } | null;
}

/** POST /invitations: an existing account is added at once, a new one is invited. */
export type InviteResult =
  | { type: 'member'; emailSent: boolean; member: { id: string; role: ProjectRole; account: { id: string; email: string; name: string | null } } }
  | ({ type: 'invitation'; emailSent: boolean } & ProjectInvitation);

export type AuditCategory = 'auth' | 'project' | 'team' | 'settings' | 'integration' | 'workspace';

export interface AuditLogEntry {
  id: string;
  action: string;
  category: AuditCategory;
  entityType: string;
  entityId: string | null;
  description: string;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
  project: { id: string; name: string } | null;
  actor: { id: string; name: string | null; email: string } | null;
}

export interface AuditLogPage {
  items: AuditLogEntry[];
  nextCursor: string | null;
}

export interface AuditLogFilters {
  projects: { id: string; name: string; status?: ProjectStatus }[];
  actors: { id: string; name: string | null; email: string }[];
  categories: AuditCategory[];
  actions: string[];
}

export interface AuditLogQuery {
  projectId?: string;
  actorAccountId?: string;
  category?: string;
  from?: string;
  to?: string;
  q?: string;
  cursor?: string | null;
  limit?: number;
}

export type UserSource = "sdk" | "webhook" | "import";

export interface EndUser {
  id: string;
  /** Where the user came from; a user can have several. */
  sources?: UserSource[];
  /** Only users that exist purely because of a CSV import can be deleted. */
  deletable?: boolean;
  externalUserId: string | null;
  email: string | null;
  name: string | null;
  country: string | null;
  preferredLanguage: string | null;
  lastActiveAt: string | null;
  createdAt: string;
  lifecycleSegment: { id: string; name: string } | null;
  /** Segment picked by hand on the user page; automatic sorting leaves it alone. */
  lifecycleSegmentPinned?: boolean;
  /** Deleted (deleteUser), logged out on every device (reset), or active. */
  status?: EndUserStatus;
  loggedOutAt?: string | null;
  accountDeletedAt?: string | null;
  pixlpushId?: string;
  accountStatus?: string | null;
  userType?: string | null;
  region?: string | null;
  timezone?: string | null;
  emailConsent?: boolean | null;
  emailStatus?: "subscribed" | "unsubscribed" | "bounced" | "complained" | string;
  firstSeenAt?: string | null;
  properties?: Record<string, unknown> | null;
  /** List: the latest device only. Profile: every device. */
  installations?: Array<{ installationId?: string; platform: string | null; osVersion?: string | null; appVersion?: string | null; deviceModel?: string | null; pushPermission?: string | null; lastActiveAt?: string | null }>;
  /** List: the active one only. */
  pushSubscriptions?: Array<{ id?: string; provider: string; active?: boolean; permission: string | null; lastSeenAt?: string | null; invalidatedAt?: string | null; installation?: { installationId: string } }>;
}

export type EndUserStatus = "active" | "logged_out" | "deleted" | "anonymous";

/** Per-user delivery performance from GET /users/:id. Rates are percentages. */
export interface UserEngagement {
  email: {
    sent: number;
    delivered: number;
    opened: number;
    clicked: number;
    openRate: number;
    clickRate: number;
    deliveryRate: number;
    bounceRate: number;
    unsubscribeRate: number;
    complaintRate: number;
  };
  push: {
    sent: number;
    delivered: number;
    failed: number;
    clicked: number;
    clickRate: number;
    noToken: number;
    noTokenRate: number;
  };
  sdkEvents: number;
}

/** A journey the user is in (their latest entry), with the step they are on or finished at. */
export interface UserJourney {
  journeyId: string;
  journeyName: string;
  journeyStatus: string;
  status: "active" | "staged" | "completed" | "exited" | "failed";
  entryNumber: number;
  nextRunAt: string | null;
  enteredAt: string;
  completedAt: string | null;
  exitedAt: string | null;
  exitReason: string | null;
  fromOldTool: boolean;
  step: { key: string; type: string; position: number; title: string | null } | null;
  /** Every step in the builder's order: where the user is and what happened there. */
  path: UserJourneyStep[];
}

export interface UserJourneyStep {
  key: string;
  type: string;
  /** The builder block when it differs from the step type (web push, event branch). */
  block: string | null;
  position: number;
  branch: "yes" | "no" | null;
  title: string | null;
  /** Push "title\nbody", email subject, or a wait's "5 minutes". */
  detail: string | null;
  /** done: went past · here: on it now (or where they finished) · next: ahead · skipped: not on their path. */
  state: "done" | "here" | "next" | "skipped";
  outcome: { status: string; by: "pixlpush" | "old_tool"; at: string | null; opened: boolean; error: string | null } | null;
}

export interface UserProfile extends EndUser {
  journeys?: UserJourney[];
  engagement?: UserEngagement;
  emailConsent?: boolean | null;
  /** Marketing push choice sent by the customer's server (Webhook). */
  pushMarketingConsent?: boolean | null;
  accountStatus?: string | null;
  userType?: string | null;
  region?: string | null;
  timezone?: string | null;
  platform?: string | null;
  emailVerified?: boolean | null;
  deletedAt?: string | null;
  device?: Record<string, unknown> | null;
  push?: Record<string, unknown> | null;
  installations?: Array<{ installationId: string; platform: string | null; osVersion?: string | null; appVersion?: string | null; deviceModel?: string | null; pushPermission?: string | null; lastActiveAt?: string | null }>;
  pushSubscriptions?: Array<{ id: string; provider: string; active: boolean; permission: string | null; lastSeenAt?: string | null; invalidatedAt?: string | null; installation?: { installationId: string } }>;
  reachable?: boolean;
  /** manual: a group without conditions, so the user can be added and removed by hand. */
  audienceGroups?: Array<{ id: string; name: string; manual?: boolean }>;
  properties?: Record<string, unknown> | null;
  [key: string]: unknown;
}

export interface UserActivity {
  id: string;
  type?: string;
  category?: string;
  title?: string;
  description?: string | null;
  /** Label/value lines, e.g. { label: "Title", value: "Complete your profile" }. */
  details?: Array<{ label: string; value: string }> | null;
  occurredAt?: string;
  createdAt?: string;
  [key: string]: unknown;
}

export interface UserEvent {
  id: string;
  eventId?: string;
  name: string;
  userId: string;
  externalUserId?: string | null;
  sessionId?: string | null;
  environment?: string | null;
  platform?: string | null;
  properties?: Record<string, unknown>;
  occurredAt: string;
  receivedAt?: string;
}

export interface UsersPage {
  users: EndUser[];
  nextCursor: string | null;
}

/** GET /projects/:projectId/lifecycle-segments returns an array in `data`. */
export interface LifecycleSegment {
  /** From the backend: subscription/trial presets and product rules are "purchase". */
  segmentType?: "purchase" | "other";
  id: string;
  name: string;
  description: string | null;
  rules: Record<string, unknown>;
  userCount?: number;
  usersCount?: number;
  /** Predefined segment key; null for the project's own segments. */
  preset?: string | null;
  /** Off = not evaluated; its users leave it. New projects start with the 4 default segments on. */
  enabled?: boolean;
  requiredEvents?: string[];
  exitEvents?: string[];
  /** Presets: users whose events match, even when one of the project's own segments holds them. */
  matchingUsers?: number;
  sources?: ("sdk" | "webhook")[];
  createdAt: string;
  updatedAt: string;
}

export interface LifecycleSegmentMember {
  id: string;
  externalUserId: string | null;
  email: string | null;
  name: string | null;
  country?: string | null;
  region?: string | null;
  accountStatus?: string | null;
  /** PixlPush's own status from login, logout and deletion. */
  status?: "active" | "logged_out" | "deleted" | "anonymous";
  createdAt: string;
  lastActiveAt?: string | null;
}

export interface LifecycleSegmentSchemaEvent {
  name: string;
  tracked?: boolean;
  eventCount: number;
  lastSeenAt: string | null;
  assignedSegment: { id: string; name: string } | null;
}

export interface LifecycleSegmentSchema {
  logicalOperators: Array<"AND" | "OR">;
  condition: {
    key: string;
    label: string;
    value: { type: string; required?: boolean };
  };
  limits: { maxConditions: number };
  allowCustomEvent: boolean;
  events: LifecycleSegmentSchemaEvent[];
}

export interface ProjectEventCatalogEntry {
  name: string;
  firstSeenAt: string | null;
  lastSeenAt: string | null;
  eventCount: number;
  active: boolean;
  assignedSegment: { id: string; name: string } | null;
}

export interface AudienceGroup {
  id: string;
  name: string;
  description: string | null;
  rules: Record<string, unknown> | null;
  memberCount?: number;
  /** Current audience refresh state, when the backend exposes queued refreshes. */
  refreshStatus?: 'queued' | 'running' | 'completed' | 'failed';
  refreshError?: string | null;
  /** Aggregate engagement for the current audience members. */
  engagement?: UserEngagement;
  createdAt: string;
  updatedAt: string;
}

export interface AudienceGroupUpdateResult extends AudienceGroup {
  rulesSaved?: boolean;
  refreshJobId?: string | null;
}

export interface AudienceGroupMember {
  id: string;
  externalUserId: string | null;
  email: string | null;
  name: string | null;
  lastActiveAt: string | null;
  enteredAt: string;
}

export interface AudienceGroupSchemaOption {
  key: string;
  label: string;
}
export interface AudienceGroupSchemaCondition {
  key: string;
  label: string;
  value: {
    type: string;
    required?: boolean;
    multiple?: boolean;
    freeText?: boolean;
    min?: number;
    unit?: string;
    /** Present when a project-backed dropdown has no selectable values. */
    emptyReason?: string;
    options?: AudienceGroupSchemaOption[];
  };
}
export interface AudienceGroupSchemaField {
  key: string;
  label: string;
  category?: string;
  /** Backend-owned picker topic. Older backend responses may omit it. */
  topic?: 'reachability' | 'engagement' | 'groups_segments' | 'automation_campaigns' | 'account_details' | string;
  /** Frontend-only marker for the temporary combined FCM/APNs fallback field. */
  synthetic?: boolean;
  /** Legacy fields remain readable for saved rules but are not offered to new rules. */
  deprecated?: boolean;
  operators: string[];
  property?: { required?: boolean; options?: AudienceGroupSchemaOption[] };
  conditions: AudienceGroupSchemaCondition[];
}
export interface AudienceGroupSchema {
  levels: Array<Record<string, unknown>>;
  fields: AudienceGroupSchemaField[];
  fieldKeys: string[];
  logicalOperators: Array<"AND" | "OR">;
  limits: { maxConditions: number; maxDepth: number };
}

/** PATCH /projects/:projectId. Omitted keys are left unchanged. */
/** Where a Project sends push: websites (Web Push, no setup) and/or mobile apps (Firebase). */
export type ProjectPlatform = 'web' | 'mobile';

export interface UpdateProjectInput {
  name?: string;
  platforms?: ProjectPlatform[];
  logoUrl?: string | null;
  description?: string | null;
  environment?: ProjectEnvironment;
}

/** GET /projects/:id/firebase. Credentials themselves are never returned. */
/** Integration ids; the backend registry (src/modules/integrations/registry.ts) has the same list. */
export type IntegrationProvider = 'hubspot' | 'salesforce' | 'pipedrive';
/** Every connection the integrations API serves; the customer's backend has its own page. */
export type ConnectionProvider = IntegrationProvider | 'webhook';

/** GET /projects/:id/integrations/:provider. Secrets are returned only by explicit, authorized reveal actions. */
export type IntegrationSettings = {
  provider: ConnectionProvider;
  name: string;
  /** "Connect with <CRM>" (OAuth) is set up on the server. */
  oauthAvailable?: boolean;
  /** Something to do in the CRM before signing in (Salesforce: install the PixlPush package). */
  oauthSetupUrl?: string | null;
} & (
  | { connected: false; /** Webhook kept after Disconnect. */ serverUrl?: string; tokenSaved?: boolean }
  | {
      connected: true;
      /** oauth = signed in; token = pasted API token or Service Key; client_credentials = the customer's own app. */
      authType: 'oauth' | 'token' | 'client_credentials';
      status: 'connected' | 'error';
      /** HubSpot portal, Salesforce org or Pipedrive company. */
      accountLabel: string;
      syncEnabled: boolean;
      /** A pass is queued or running. */
      syncing: boolean;
      /** A long import is in progress, one batch per interval (Webhook). */
      importing?: boolean;
      syncStartedAt?: string | null;
      /** Optional v2 source progress; absent for legacy feeds. */
      syncProgress?: {
        protocolVersion?: number;
        phase?: string;
        phaseLabel?: string;
        sourceUserTotal?: number | null;
        sourceUserTotalExact?: boolean;
        usersProcessed?: number;
        phaseProcessed?: number;
        phaseTotal?: number | null;
        snapshotAt?: string;
        estimatedSecondsRemaining?: number | null;
        /** Users per minute, smoothed over recent batches (what the estimate is based on). */
        usersPerMinute?: number | null;
        /** Time-ordered passes: feed ms read per wall ms (the server times them by it). */
        feedRate?: number | null;
        /** Time-ordered passes: how far the feed has read toward the pass start (0-99.9). */
        feedPercent?: number;
        /** Feed time where the current pass began reading. */
        feedFrom?: string;
        /** When the displayed rate was last measured; old rates must not look live. */
        sampledAt?: string;
    phasesSeen?: string[];
        updatedAt?: string;
      } | null;
      /** A batch is being fetched right now. */
      fetching?: boolean;
      /** Webhook: fetched events still being applied; the next fetch waits until this is 0. */
      applying?: number;
      /** One status: disabled, paused_limit, processing, failed, active (importing) or completed. */
      state?: 'disabled' | 'paused_limit' | 'processing' | 'failed' | 'active' | 'completed';
      /** "reachable_limit" while the webhook is stopped at the plan limit. */
      pausedReason?: string | null;
      pausedAt?: string | null;
      /** Webhook stopped at the plan limit: nothing is fetched until the plan has room; it then resumes by itself. */
      syncPaused?: boolean;
      /** The plan's reachable-user limit is full. */
      limitReached?: boolean;
      /** Webhook: users in the project now (the counts above are CRM-only). */
      users?: number;
      reachableUsers?: number;
      /** null = unlimited. */
      reachableLimit?: number | null;
      lastCheckedAt?: string | null;
      nextSyncAt?: string;
      historyImported?: boolean;
      /** False when no journeys were copied from the old tool: nothing to switch over. */
      hasJourneys?: boolean;
      switchedOver?: boolean;
      /** Webhook only: imported journeys and whether the old tool's own counts have arrived. */
      /** Users in this project now (exact), shown as synced. */
      importedUsers?: number;
      importedJourneys?: Array<{ id: string; name: string; synced: boolean; started: number | null; completed: number | null }>;
      journeySwitch?: { id: string; sourceWatermark: string | null } | null;
      switchedRun?: { id: string; cutoverAt: string | null; mode?: string; entriesPending?: boolean } | null;
      /** Webhook only: where the customer's server pushes live events. */
      pushUrl?: string;
      /** Webhook only: the configured purchase history endpoint. */
      serverUrl?: string;
      lastSyncedAt: string | null;
      lastError: string | null;
      counts: { created: number; updated: number; skipped: number; pushed: number };
      connectedAt: string;
    }
);

/** PUT body: whatever the integration's manual connection asks for (Service Key, API token, app credentials). */
export type IntegrationCredentials = Record<string, string>;

export interface FirebaseSettings {
  status: "not_configured" | "connected" | "error";
  platforms?: ProjectPlatform[];
  /** Every chosen platform can send (mobile: Firebase connected; web: always). */
  pushReady?: boolean;
  firebaseProjectId: string | null;
  clientEmail: string | null;
  lastError?: string | null;
  validatedAt?: string | null;
  /** Active device push tokens registered by the SDK for this Project. */
  activeTokens?: number;
  /** Websites: set up automatically by the web SDK, no Firebase needed. */
  webPush?: { enabled: boolean; enabledAt: string | null; activeBrowsers: number };
  /** iOS apps without Firebase: direct Apple push. */
  apns?: ApnsSettings;
}

/** Direct Apple Push (APNs) for iOS apps that do not use Firebase. The .p8 key is never returned. */
export interface ApnsSettings {
  status: "not_configured" | "connected" | "error";
  teamId?: string;
  keyId?: string;
  bundleId?: string;
  lastError?: string | null;
  validatedAt?: string | null;
  /** Active iOS devices registered with an APNs token. */
  activeDevices?: number;
}

export interface ApnsUpload {
  teamId: string;
  keyId: string;
  bundleId: string;
  /** Text of the .p8 file; leave out to keep the stored key and change ids only. */
  privateKey?: string;
  confirmBundleId?: string;
}

export interface SdkKey {
  id: string;
  name: string;
  keyPrefix: string;
  status: "active" | "revoked";
  lastUsedAt: string | null;
  createdAt: string;
  revokedAt: string | null;
  /** False for an older key until an app next uses it; revealing it then explains that. */
  revealable: boolean;
}

/** POST /sdk-keys returns the raw key; active keys can be revealed again later. */
export interface CreatedSdkKey extends SdkKey {
  key: string;
}

export interface DnsRecord {
  type: string;
  name: string;
  value: string;
  purpose: string;
  verified: boolean;
}

export interface EmailSettings {
  sendingDomain: string | null;
  senderEmail: string | null;
  senderName: string | null;
  dnsRecords: DnsRecord[];
  status: "not_configured" | "pending_verification" | "verified" | "error";
  lastError: string | null;
  lastCheckedAt: string | null;
  /** True only when the authenticated domain and PixlPush delivery checks pass. */
  productionSendingEnabled: boolean;
  /** The same answer with what is still missing, in the order to fix it. */
  sending?: { ready: boolean; blockers: { code: string; message: string }[] };
}

export type UserImportStatus =
  | "uploaded"
  | "mapped"
  | "previewed"
  | "committing"
  | "completed"
  | "failed"
  | "expired"
  | "deleted";

/** One CSV user import. `sampleRows` are keyed by column header. */
export interface UserImport {
  id: string;
  fileName: string;
  fileSize?: number;
  status: UserImportStatus;
  headers: string[];
  sampleRows?: Record<string, string>[];
  totalRows: number;
  processedRows: number;
  results: {
    created: number;
    updated: number;
    unchanged: number;
    conflicts: number;
    errors: number;
    skipped: number;
  };
  errorMessage: string | null;
  /** When the committing account confirmed email consent for every contact in this import. */
  emailConsentConfirmedAt?: string | null;
  createdAt: string;
}

export interface CustomPropertyDef {
  key: string;
  label: string;
  type: "string" | "number" | "boolean" | "date";
}

export interface ImportSuggestions {
  customProperties: CustomPropertyDef[];
  suggestions: {
    sourceColumn: string;
    targetField: string | null;
    normalization?: "email" | "phone" | "lowercase" | "trim";
    newCustomProperty?: CustomPropertyDef;
    isMatchKey: boolean;
  }[];
}

export interface ImportMappingInput {
  sourceLanguage: string;
  mappings: {
    sourceColumn: string;
    targetField: string | null;
    isMatchKey?: boolean;
    overwriteMode?: "overwrite" | "fill_empty_only" | "do_not_overwrite";
    normalization?: "email" | "phone" | "lowercase" | "trim";
  }[];
  customProperties: CustomPropertyDef[];
  saveMatchRule: boolean;
}

export interface ImportPreview {
  summary: {
    total: number;
    newUsers: number;
    existingUsers: number;
    unchanged: number;
    conflicts: number;
    invalid: number;
    skipped: number;
  };
  /** Rows needing attention (invalid, conflict, skipped, warnings); `messages` are customer-facing. */
  attention?: Array<{ rowNumber: number; action: string; messages?: string[] }>;
  attentionTruncated?: boolean;
  /** Customer-facing notes on values left out (e.g. an unknown time zone); the rows still import. */
  warnings?: string[];
}

/** GET /users/stats: header counts for the Users page. */
export type UserFilterKey =
  | "all"
  | "email-subscribed"
  | "email-unsubscribed"
  | "email-bounced"
  | "email-spam"
  | "push-enabled"
  | "push-unavailable"
  | "billable"
  | "unreachable";
export type UserFilterCounts = Partial<Record<UserFilterKey, number>>;

export interface UserStats {
  /** People (an app user id or an email), not deleted. */
  total: number;
  /** Browsers and installs nobody is logged in on. */
  anonymous?: number;
  /** Accounts deleted through the SDK. */
  deleted?: number;
  /** People or anonymous visitors with an email or an active push subscription. */
  reachable: number;
  /** The anonymous part of reachable: browsers that allowed push with nobody logged in. */
  reachableAnonymous?: number;
  eventsToday: number;
  eventsYesterday: number;
  /** Project-wide distinct-user counts for the Users page filter menu. */
  filterCounts?: UserFilterCounts;
}

/** What the in-app checkout sends: a plan, an interval and the billing address. Never a price or amount. */
export interface CheckoutInput {
  plan: PaidPlan;
  interval: BillingInterval;
  /// The selected approved Stripe price currency.
  currency?: string;
  address: { name: string; line1: string; line2?: string; city?: string; state?: string; postalCode?: string; country: string };
}

/** The first invoice as Stripe calculates it, in the smallest currency unit. `tax` is null until Stripe can place the address. */
export interface CheckoutTotals {
  currency: string;
  subtotal: number;
  tax: number | null;
  discount: number;
  total: number;
}

export interface BillingPaymentMethod {
  type: string;
  brand: string | null;
  last4: string | null;
  expMonth: number | null;
  expYear: number | null;
}

export interface SavedCard extends BillingPaymentMethod {
  id: string;
  name: string | null;
  isDefault: boolean;
}

/** Journey Automations: mirrors the backend's /journeys contract (see backend.md). */
export type JourneyDisplayStatus = "running" | "scheduled" | "draft" | "paused" | "archived";

/** One step as the API stores it. `meta` is the builder's own settings, returned unchanged. */
export interface JourneyStep {
  id?: string;
  key: string;
  type: "push" | "email" | "delay" | "condition" | "repeat" | "abtest" | "exit";
  /** A/B test: keys of its 2–5 message variants. */
  variants?: string[];
  channel?: "mobile" | "web";
  templateId?: string;
  /** Email steps: replace the template's subject / sender name. */
  subject?: string;
  fromName?: string;
  /** Delay: "HH:MM" in the end user's timezone. */
  time?: string;
  utcOffset?: number;
  useUserTimezone?: boolean;
  /** Message steps can be held until this local delivery window opens. */
  sendWindowStart?: string;
  sendWindowEnd?: string;
  /** Repeat: how many extra runs. */
  count?: number;
  amount?: number;
  unit?: "minutes" | "hours" | "days";
  until?: string;
  condition?: Record<string, unknown>;
  next?: string | null;
  onTrue?: string | null;
  onFalse?: string | null;
  meta?: Record<string, unknown>;
  stats?: { waiting?: number; completed?: number; exitedEarly?: number; sent?: number; opened?: number; clicked?: number; paused?: number; deleted?: number };
  /** Message steps: what the chosen template says. */
  template?: { name: string; title?: string; body?: string; subject?: string } | null;
}

export interface JourneyInput {
  name: string;
  trigger: "audience" | "event";
  entryEvent?: string | null;
  audience: { allUsers?: boolean; lifecycleSegmentIds?: string[]; audienceGroupIds?: string[] };
  exitOnAudienceLeave?: boolean;
  exitRules?: string[];
  steps: JourneyStep[];
}

export interface Journey extends JourneyInput {
  id: string;
  status: "draft" | "active" | "paused" | "archived";
  displayStatus: JourneyDisplayStatus;
  messageType: "push" | "email" | "mixed" | null;
  createdAt: string;
  activatedAt: string | null;
  participants?: Record<string, number>;
  entrance?: { entered: number; unreachable: number; cantReach?: number };
}

/** A row of GET /journeys. */
export interface JourneyListItem extends Omit<Journey, "steps"> {
  started: number;
  active: number;
  completed: number;
  exited: number;
}

/** An Enterprise configuration offered to this project by PixlPush. */
export interface EnterpriseOffer {
  /** The offer's own checkout page (saved card, billing address). Null for older links. */
  payUrl?: string | null;
  code: string;
  name: string;
  version: number;
  annualDiscountPercent: string | null;
  prices: { currency: string; interval: BillingInterval; amount: string; payable: boolean }[];
  features: Record<string, { enabled: false } | { enabled: true; unlimited: true } | { enabled: true; unlimited: false; limit: number }>;
  status: "active" | "awaiting_payment";
}

export interface BillingAccess {
  state: "ok" | "grace" | "locked";
  graceEndsAt: string | null;
  daysLeft: number | null;
  reason: string | null;
}
