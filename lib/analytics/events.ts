import { logFirebaseEvent, type FirebaseEventProperties } from './firebase';
import { trackPixlPushEvent } from './pixlpush';

export type WebsiteAnalyticsEvents = {
  pricing_interval_changed: { interval: 'month' | 'year'; source: string };
  pricing_plan_selected: { plan: string; interval: 'month' | 'year'; source: string; auth_state: 'authenticated' | 'anonymous' };
  paywall_viewed: { placement: string; current_plan: string; required_plan: string };
  sign_up_submitted: { method: 'email' | 'google'; source: string };
  signed_up: { method: 'email' | 'google'; source: string };
  sign_up_failed: { method: 'email' | 'google'; error_category: string };
  login_submitted: { method: 'email' | 'google'; source: string };
  login_failed: { method: 'email' | 'google'; error_category: string };
  mfa_submitted: { method: 'totp' | 'recovery' };
  mfa_failed: { method: 'totp' | 'recovery'; error_category: string };
  email_verification_completed: { flow_name: string };
  email_verification_failed: { error_category: string };
  email_verification_resend_requested: { flow_name: string };
  password_reset_submitted: { step_name: 'request' | 'set_new_password' };
  password_reset_completed: { step_name: 'request' | 'set_new_password' };
  password_reset_failed: { step_name: 'request' | 'set_new_password'; error_category: string };
  contact_sales_submitted: { source: string };
  contact_sales_succeeded: { source: string };
  contact_sales_failed: { source: string; error_category: string };
  onboarding_step_viewed: { step_name: string; step_number: number; total_steps: number };
  onboarding_step_submitted: { step_name: string; step_number: number; action: string; result: string };
  onboarding_step_deferred: { step_name: string; step_number: number };
  onboarding_links_checked: { result: 'found' | 'not_found' | 'error'; platform_count: number };
  onboarding_domain_verification_started: { step_name: string };
  onboarding_domain_verification_result: { result: 'started' | 'failed'; error_category?: string };
  sdk_instructions_requested: { platform: string; result: 'success' | 'failed'; error_category?: string };
  project_created: { source: string };
  onboarding_completed: { platform_count: number; channel_count: number };
  ai_interaction_started: { interaction_type: string; source: string };
  ai_interaction_step_submitted: { interaction_type: string; step_number: number; action: string; result: string };
  ai_interaction_completed: { interaction_type: string };
  ai_interaction_failed: { interaction_type: string; error_category: string };
  ai_interaction_cancelled: { interaction_type: string; step_number: number };
  checkout_started: { plan: string; interval: string; source: string };
  checkout_submitted: { plan: string; interval: string };
  checkout_failed: { plan: string; interval: string; error_category: string };
  checkout_cancelled: { plan: string; interval: string };
  subscription_started: { plan: string; interval: string };
  subscription_cancelled: { plan: string; interval: string };
  subscription_cancel_failed: { plan: string; interval: string; error_category: string };
  firebase_connection_started: { source: string };
  firebase_connection_succeeded: { source: string };
  firebase_connection_failed: { source: string; error_category: string };
  firebase_connection_cancelled: { source: string };
  apns_connection_started: { source: string };
  apns_connection_succeeded: { source: string };
  apns_connection_failed: { source: string; error_category: string };
  apns_connection_cancelled: { source: string };
  sdk_key_creation_started: { platform: string };
  sdk_key_creation_succeeded: { platform: string };
  sdk_key_creation_failed: { platform: string; error_category: string };
  developer_instructions_submitted: { platform: string };
  developer_instructions_succeeded: { platform: string };
  developer_instructions_failed: { platform: string; error_category: string };
  sdk_support_request_submitted: { platform: string };
  sdk_support_request_succeeded: { platform: string };
  sdk_support_request_failed: { platform: string; error_category: string };
  integration_connection_started: { provider: string; method: string };
  integration_connection_succeeded: { provider: string; method: string };
  integration_connection_failed: { provider: string; method: string; error_category: string };
  integration_disconnection_succeeded: { provider: string };
  integration_disconnection_failed: { provider: string; error_category: string };
  integration_sync_started: { provider: string };
  integration_sync_succeeded: { provider: string };
  integration_sync_failed: { provider: string; error_category: string };
  data_sync_publish_started: { source: string };
  data_sync_publish_succeeded: { source: string };
  data_sync_publish_failed: { source: string; error_category: string };
  user_import_started: { method: string };
  user_import_succeeded: { method: string; row_count: number };
  user_import_failed: { method: string; error_category: string };
  user_import_cancelled: { method: string; step_name: string };
  push_action_started: { action: string; channel: string };
  push_action_succeeded: { action: string; channel: string };
  push_action_failed: { action: string; channel: string; error_category: string };
  form_action_succeeded: { action: string };
  form_action_failed: { action: string; error_category: string };
  analytics_range_changed: { range_days: number };
  analytics_metric_changed: { metric: 'sends' | 'engagement' };
  analytics_export_started: { range_days: number };
  analytics_export_succeeded: { range_days: number };
  analytics_export_failed: { range_days: number; error_category: string };
  analytics_widget_picker_opened: { current_widget_count: number };
  analytics_widget_picker_closed: { current_widget_count: number; close_reason: 'close' | 'done' | 'backdrop' };
  analytics_widget_added: { widget_type: string; range_days: number };
  analytics_widget_add_failed: { widget_type: string; range_days: number; error_category: string };
  analytics_widget_removed: { widget_type: string; range_days: number };
  analytics_widget_remove_failed: { widget_type: string; range_days: number; error_category: string };
  analytics_delivery_channel_changed: { channel: 'email' | 'push' };
  analytics_journey_selected: { has_journey: boolean };
  analytics_data_load_failed: { scope: 'overview' | 'widgets' | 'supporting_data' | 'journey_activity'; error_category: string };
  roadmap_suggestion_dialog_opened: {};
  roadmap_suggestion_cancelled: { has_content: boolean };
  roadmap_suggestion_submitted: { has_area: boolean };
  roadmap_suggestion_succeeded: { has_area: boolean };
  roadmap_suggestion_failed: { has_area: boolean; error_category: string };
  project_settings_tab_changed: { tab_name: string };
};

export function trackWebsiteEvent<Name extends keyof WebsiteAnalyticsEvents>(
  name: Name,
  properties: WebsiteAnalyticsEvents[Name],
) {
  logFirebaseEvent(name, properties as FirebaseEventProperties);
  trackPixlPushEvent(name, properties);
}

/**
 * Tracks a stable, UI-facing event name such as `forms_tab_clicked`.
 * These names intentionally bypass the flow registry because navigation and
 * controls are defined by the page surface rather than a product workflow.
 */
export function trackNamedWebsiteEvent(name: string, properties: FirebaseEventProperties = {}) {
  if (!/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(name)) return;
  logFirebaseEvent(name, properties);
}

export type AnalyticsEditor = 'push' | 'email' | 'journey';
export type EditorActionOutcome = 'started' | 'succeeded' | 'failed' | 'cancelled';

export function trackEditorAction(
  editor: AnalyticsEditor,
  action: string,
  outcome: EditorActionOutcome,
  properties: FirebaseEventProperties = {},
) {
  trackNamedWebsiteEvent(`${editor}_editor_action_${outcome}`, {
    action,
    ...properties,
  });
}

export type ProfileActionOutcome = 'started' | 'succeeded' | 'failed' | 'cancelled';

export function trackProfileAction(
  action: string,
  outcome: ProfileActionOutcome,
  properties: FirebaseEventProperties = {},
) {
  trackNamedWebsiteEvent(`profile_action_${outcome}`, {
    action,
    ...properties,
  });
}

export function analyticsErrorCategory(error: unknown): string {
  const value = error as { code?: unknown; status?: unknown } | null;
  const code = typeof value?.code === 'string' ? value.code.toLowerCase() : '';
  const status = typeof value?.status === 'number' ? value.status : 0;
  if (code.includes('network') || code.includes('timeout') || (typeof navigator !== 'undefined' && !navigator.onLine)) return 'network';
  if (status === 401 || status === 403 || code.includes('auth')) return 'authentication';
  if (status >= 400 && status < 500) return 'validation';
  if (status >= 500) return 'server';
  if (code.includes('config') || code.includes('configured')) return 'configuration';
  return 'unknown';
}
