'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useCurrentUser } from '@/hooks/auth/use-current-user';
import { setFirebaseAnalyticsConsent, setFirebaseUserId } from '@/lib/analytics/firebase';
import { trackNamedWebsiteEvent } from '@/lib/analytics/events';

const CONSENT_EVENT = 'cookieyes_consent_update';
const INTERACTIVE_CONTROL_SELECTOR = [
  'button',
  'a[href]',
  'summary',
  '[role="button"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="option"]',
  '[role="switch"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="combobox"]',
  '[data-firebase-control]',
].join(', ');
const CHANGE_CONTROL_SELECTOR = [
  'select',
  'input[type="checkbox"]',
  'input[type="radio"]',
  'input[type="file"]',
  'input[type="color"]',
  'input[type="range"]',
  '[role="tab"]',
  '[role="switch"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="combobox"]',
].join(', ');
const TEXT_FIELD_SELECTOR = [
  'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="color"]):not([type="range"])',
  'textarea',
].join(', ');

export default function FirebaseAnalyticsProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '/';
  const { account } = useCurrentUser();
  const localDebugMode = process.env.NODE_ENV !== 'production'
    && (process.env.NEXT_PUBLIC_FIREBASE_ANALYTICS_DEBUG === 'true'
      || (typeof window !== 'undefined' && window.location.hostname === 'localhost'));

  useEffect(() => {
    // CookieYes is the source of truth. Until it reports a choice, keep
    // Analytics collection disabled. An explicit local debug switch exists
    // only for development validation on localhost.
    setFirebaseAnalyticsConsent(localDebugMode);
    const consent = readCookieYesAnalyticsConsent();
    if (consent !== null) setFirebaseAnalyticsConsent(consent);

    const onConsent = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      const next = consentFromValue(detail) ?? readCookieYesAnalyticsConsent();
      if (next !== null) setFirebaseAnalyticsConsent(next);
    };
    window.addEventListener(CONSENT_EVENT, onConsent);
    return () => window.removeEventListener(CONSENT_EVENT, onConsent);
  }, [localDebugMode]);

  useEffect(() => {
    const page = pageDefinitionForPath(pathname);
    trackNamedWebsiteEvent(page.eventName, {
      page_name: page.pageName,
      page_path: pathname,
      page_title: document.title,
      source: 'route_change',
    });
  }, [pathname]);

  useEffect(() => {
    setFirebaseUserId(account?.id ?? null);
  }, [account?.id]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest(INTERACTIVE_CONTROL_SELECTOR) : null;
      if (!(target instanceof HTMLElement) || target.dataset.firebaseIgnore === 'true') return;
      const buttonName = target.dataset.firebaseButton || safeAccessibleControlName(target);
      if (!buttonName) return;
      const href = target instanceof HTMLAnchorElement ? target.getAttribute('href') : null;
      const editor = editorNameFor(target);
      const eventName = target.dataset.firebaseEvent
        || scopedControlEventName(editor, buttonName, 'clicked');
      const page = pageDefinitionForPath(window.location.pathname);
      trackNamedWebsiteEvent(eventName, {
        button_name: buttonName.slice(0, 80),
        editor_name: editor,
        source_page: page.pageName,
        source_path: window.location.pathname,
        source_section: target.dataset.firebaseSection
          || target.closest<HTMLElement>('[data-firebase-section]')?.dataset.firebaseSection
          || 'page',
        control_type: controlType(target),
        destination: href ? classifyDestination(href) : undefined,
      });
    };
    const onChange = (event: Event) => {
      const source = event.target instanceof Element ? event.target : null;
      const target = source?.closest<HTMLElement>(CHANGE_CONTROL_SELECTOR);
      if (!target || target.dataset.firebaseIgnore === 'true') return;
      const controlName = target.dataset.firebaseButton || safeAccessibleControlName(target);
      if (!controlName) return;
      const editor = editorNameFor(target);
      const page = pageDefinitionForPath(window.location.pathname);
      const isFile = target instanceof HTMLInputElement && target.type === 'file';
      const state = isFile
        ? 'selected'
        : target instanceof HTMLInputElement && (target.type === 'checkbox' || target.type === 'radio')
          ? target.checked ? 'checked' : 'unchecked'
          : target.getAttribute('aria-selected') === 'true' ? 'selected' : 'changed';
      trackNamedWebsiteEvent(target.dataset.firebaseEvent || scopedControlEventName(editor, controlName, isFile ? 'selected' : 'changed'), {
        control_name: controlName,
        control_state: state,
        editor_name: editor,
        source_page: page.pageName,
        source_path: window.location.pathname,
        source_section: target.dataset.firebaseSection
          || target.closest<HTMLElement>('[data-firebase-section]')?.dataset.firebaseSection
          || 'page',
      });
    };
    const onFocusOut = (event: FocusEvent) => {
      const source = event.target instanceof Element ? event.target : null;
      const target = source?.closest<HTMLElement>('[contenteditable="true"][data-firebase-field], ' + TEXT_FIELD_SELECTOR);
      if (!target || target.dataset.firebaseIgnore === 'true') return;
      if (event.relatedTarget instanceof Node && target.contains(event.relatedTarget)) return;
      const fieldName = target.dataset.firebaseField
        || target.dataset.firebaseButton
        || safeAccessibleControlName(target);
      if (!fieldName) return;
      const editor = editorNameFor(target);
      const page = pageDefinitionForPath(window.location.pathname);
      trackNamedWebsiteEvent(target.dataset.firebaseEvent || scopedControlEventName(editor, fieldName, 'changed'), {
        field_name: fieldName,
        control_state: 'changed',
        editor_name: editor,
        source_page: page.pageName,
        source_path: window.location.pathname,
        source_section: target.dataset.firebaseSection
          || target.closest<HTMLElement>('[data-firebase-section]')?.dataset.firebaseSection
          || 'editor',
      });
    };
    const onSubmit = (event: SubmitEvent) => {
      const form = event.target instanceof HTMLFormElement ? event.target : null;
      if (!form || form.dataset.firebaseIgnore === 'true') return;
      const page = pageDefinitionForPath(window.location.pathname);
      trackNamedWebsiteEvent('form_submitted', {
        form_name: form.dataset.firebaseForm || form.id || 'form',
        source_page: page.pageName,
        source_path: window.location.pathname,
      });
    };
    document.addEventListener('click', onClick, true);
    document.addEventListener('change', onChange, true);
    document.addEventListener('focusout', onFocusOut, true);
    document.addEventListener('submit', onSubmit, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('change', onChange, true);
      document.removeEventListener('focusout', onFocusOut, true);
      document.removeEventListener('submit', onSubmit, true);
    };
  }, []);

  return <>{children}</>;
}

function classifyDestination(href: string) {
  if (href.startsWith('/')) return href.split('?')[0].split('#')[0] || '/';
  if (href.startsWith('#')) return 'anchor';
  if (href.startsWith('http')) return 'external';
  return 'other';
}

type PageDefinition = { eventName: string; pageName: string };

const PAGE_DEFINITIONS: Array<{ prefix: string; definition: PageDefinition }> = [
  { prefix: '/dashboard/analytics', definition: { eventName: 'analytics_page_viewed', pageName: 'analytics' } },
  { prefix: '/dashboard/billing/checkout', definition: { eventName: 'checkout_page_viewed', pageName: 'checkout' } },
  { prefix: '/dashboard/billing/enterprise', definition: { eventName: 'enterprise_page_viewed', pageName: 'enterprise' } },
  { prefix: '/dashboard/forms/create', definition: { eventName: 'form_create_page_viewed', pageName: 'form_create' } },
  { prefix: '/dashboard/forms', definition: { eventName: 'forms_page_viewed', pageName: 'forms' } },
  { prefix: '/dashboard/journeys/create', definition: { eventName: 'journey_create_page_viewed', pageName: 'journey_create' } },
  { prefix: '/dashboard/journeys/builder', definition: { eventName: 'journey_builder_page_viewed', pageName: 'journey_builder' } },
  { prefix: '/dashboard/users/segments', definition: { eventName: 'lifecycle_segment_page_viewed', pageName: 'lifecycle_segment' } },
  { prefix: '/dashboard/users/groups', definition: { eventName: 'audience_group_page_viewed', pageName: 'audience_group' } },
  { prefix: '/dashboard/users', definition: { eventName: 'users_page_viewed', pageName: 'users' } },
  { prefix: '/dashboard/email', definition: { eventName: 'email_page_viewed', pageName: 'email' } },
  { prefix: '/dashboard/push', definition: { eventName: 'push_notifications_page_viewed', pageName: 'push_notifications' } },
  { prefix: '/dashboard/journeys', definition: { eventName: 'journey_automations_page_viewed', pageName: 'journey_automations' } },
  { prefix: '/dashboard/onboarding', definition: { eventName: 'onboarding_page_viewed', pageName: 'onboarding' } },
  { prefix: '/dashboard/integrations/webhook/advanced', definition: { eventName: 'webhook_advanced_page_viewed', pageName: 'webhook_advanced' } },
  { prefix: '/dashboard/integrations/webhook', definition: { eventName: 'webhook_page_viewed', pageName: 'webhook' } },
  { prefix: '/dashboard/integrations/react-native', definition: { eventName: 'react_native_sdk_page_viewed', pageName: 'react_native_sdk' } },
  { prefix: '/dashboard/integrations/flutter', definition: { eventName: 'flutter_sdk_page_viewed', pageName: 'flutter_sdk' } },
  { prefix: '/dashboard/integrations/php', definition: { eventName: 'php_sdk_page_viewed', pageName: 'php_sdk' } },
  { prefix: '/dashboard/integrations/web', definition: { eventName: 'web_sdk_page_viewed', pageName: 'web_sdk' } },
  { prefix: '/dashboard/integrations/wordpress', definition: { eventName: 'wordpress_sdk_page_viewed', pageName: 'wordpress_sdk' } },
  { prefix: '/dashboard/integrations', definition: { eventName: 'integrations_page_viewed', pageName: 'integrations' } },
  { prefix: '/dashboard/developer-docs/paywall-drop-off', definition: { eventName: 'paywall_docs_page_viewed', pageName: 'paywall_docs' } },
  { prefix: '/dashboard/developer-docs/engagement', definition: { eventName: 'engagement_docs_page_viewed', pageName: 'engagement_docs' } },
  { prefix: '/dashboard/developer-docs/webhook', definition: { eventName: 'webhook_docs_page_viewed', pageName: 'webhook_docs' } },
  { prefix: '/dashboard/developer-docs', definition: { eventName: 'developer_docs_page_viewed', pageName: 'developer_docs' } },
  { prefix: '/dashboard/notifications', definition: { eventName: 'notifications_page_viewed', pageName: 'notifications' } },
  { prefix: '/dashboard/roadmap', definition: { eventName: 'roadmap_page_viewed', pageName: 'roadmap' } },
  { prefix: '/dashboard/billing', definition: { eventName: 'billing_page_viewed', pageName: 'billing' } },
  { prefix: '/dashboard/team', definition: { eventName: 'team_access_page_viewed', pageName: 'team_access' } },
  { prefix: '/dashboard/audit-logs', definition: { eventName: 'audit_logs_page_viewed', pageName: 'audit_logs' } },
  { prefix: '/dashboard/settings', definition: { eventName: 'project_settings_page_viewed', pageName: 'project_settings' } },
  { prefix: '/dashboard/support', definition: { eventName: 'support_page_viewed', pageName: 'support' } },
  { prefix: '/dashboard/account', definition: { eventName: 'profile_page_viewed', pageName: 'profile' } },
  { prefix: '/dashboard', definition: { eventName: 'dashboard_page_viewed', pageName: 'dashboard' } },
  { prefix: '/login/mfa', definition: { eventName: 'mfa_page_viewed', pageName: 'mfa' } },
  { prefix: '/login', definition: { eventName: 'login_page_viewed', pageName: 'login' } },
  { prefix: '/verify-email', definition: { eventName: 'email_verification_page_viewed', pageName: 'email_verification' } },
  { prefix: '/reset-password', definition: { eventName: 'password_reset_page_viewed', pageName: 'password_reset' } },
  { prefix: '/contact-sales', definition: { eventName: 'contact_sales_page_viewed', pageName: 'contact_sales' } },
  { prefix: '/get-started', definition: { eventName: 'signup_page_viewed', pageName: 'signup' } },
  { prefix: '/onboarding', definition: { eventName: 'onboarding_page_viewed', pageName: 'onboarding' } },
  { prefix: '/pricing', definition: { eventName: 'pricing_page_viewed', pageName: 'pricing' } },
  { prefix: '/plans', definition: { eventName: 'pricing_page_viewed', pageName: 'pricing' } },
  { prefix: '/how-it-works', definition: { eventName: 'how_it_works_page_viewed', pageName: 'how_it_works' } },
  { prefix: '/product', definition: { eventName: 'product_page_viewed', pageName: 'product' } },
  { prefix: '/use-cases', definition: { eventName: 'use_cases_page_viewed', pageName: 'use_cases' } },
  { prefix: '/for-digital-products', definition: { eventName: 'digital_products_page_viewed', pageName: 'for_digital_products' } },
  { prefix: '/customer-case-studies', definition: { eventName: 'customer_case_studies_page_viewed', pageName: 'customer_case_studies' } },
  { prefix: '/why-pixlpush', definition: { eventName: 'why_pixlpush_page_viewed', pageName: 'why_pixlpush' } },
  { prefix: '/roi-if-switching', definition: { eventName: 'roi_page_viewed', pageName: 'roi_if_switching' } },
  { prefix: '/price', definition: { eventName: 'pricing_page_viewed', pageName: 'pricing' } },
  { prefix: '/industries', definition: { eventName: 'industries_page_viewed', pageName: 'industries' } },
  { prefix: '/invitations', definition: { eventName: 'invitation_page_viewed', pageName: 'invitation' } },
  { prefix: '/resources', definition: { eventName: 'resources_page_viewed', pageName: 'resources' } },
  { prefix: '/resource', definition: { eventName: 'resources_page_viewed', pageName: 'resources' } },
  { prefix: '/blog', definition: { eventName: 'blog_page_viewed', pageName: 'blog' } },
  { prefix: '/docs', definition: { eventName: 'documentation_page_viewed', pageName: 'documentation' } },
  { prefix: '/ai-prompts', definition: { eventName: 'ai_prompts_page_viewed', pageName: 'ai_prompts' } },
  { prefix: '/glossary', definition: { eventName: 'glossary_page_viewed', pageName: 'glossary' } },
  { prefix: '/legal', definition: { eventName: 'legal_page_viewed', pageName: 'legal' } },
  { prefix: '/privacy', definition: { eventName: 'legal_page_viewed', pageName: 'legal' } },
  { prefix: '/auth/google', definition: { eventName: 'google_auth_callback_page_viewed', pageName: 'google_auth_callback' } },
  { prefix: '/', definition: { eventName: 'home_page_viewed', pageName: 'home' } },
];

function pageDefinitionForPath(pathname: string): PageDefinition {
  if (/^\/dashboard\/forms\/[^/]+\/edit(?:\/|$)/.test(pathname)) return { eventName: 'form_editor_page_viewed', pageName: 'form_editor' };
  if (/^\/dashboard\/forms\/[^/]+(?:\/|$)/.test(pathname) && !pathname.endsWith('/create')) return { eventName: 'form_detail_page_viewed', pageName: 'form_detail' };
  if (/^\/dashboard\/users\/segments\//.test(pathname)) return { eventName: 'lifecycle_segment_page_viewed', pageName: 'lifecycle_segment' };
  if (/^\/dashboard\/users\/groups\//.test(pathname)) return { eventName: 'audience_group_page_viewed', pageName: 'audience_group' };
  if (/^\/dashboard\/users\/[^/]+(?:\/|$)/.test(pathname)) return { eventName: 'user_detail_page_viewed', pageName: 'user_detail' };
  if (/^\/dashboard\/integrations\/(hubspot|salesforce|pipedrive)(?:\/|$)/.test(pathname)) return { eventName: 'integration_provider_page_viewed', pageName: 'integration_provider' };
  if (pathname.startsWith('/blog/')) return { eventName: 'blog_article_page_viewed', pageName: 'blog_article' };
  if (pathname.startsWith('/industries/')) return { eventName: 'industry_page_viewed', pageName: 'industry' };
  if (pathname.startsWith('/legal/')) return { eventName: 'legal_article_page_viewed', pageName: 'legal_article' };
  if (pathname.startsWith('/docs/react-native')) return { eventName: 'react_native_docs_page_viewed', pageName: 'react_native_docs' };
  if (pathname.startsWith('/docs/flutter')) return { eventName: 'flutter_docs_page_viewed', pageName: 'flutter_docs' };
  if (pathname.startsWith('/docs/php')) return { eventName: 'php_docs_page_viewed', pageName: 'php_docs' };
  if (pathname.startsWith('/docs/web')) return { eventName: 'web_docs_page_viewed', pageName: 'web_docs' };
  if (pathname.startsWith('/docs/wordpress')) return { eventName: 'wordpress_docs_page_viewed', pageName: 'wordpress_docs' };
  if (pathname.startsWith('/dashboard/settings/data-sync')) return { eventName: 'data_sync_page_viewed', pageName: 'data_sync' };
  if (pathname.startsWith('/dashboard/settings/domain')) return { eventName: 'domain_settings_page_viewed', pageName: 'domain_settings' };
  if (pathname.startsWith('/dashboard/settings/firebase')) return { eventName: 'firebase_settings_page_viewed', pageName: 'firebase_settings' };
  if (pathname.startsWith('/dashboard/settings/hubspot')) return { eventName: 'hubspot_settings_page_viewed', pageName: 'hubspot_settings' };
  if (pathname.startsWith('/dashboard/settings/sdk-keys')) return { eventName: 'sdk_keys_page_viewed', pageName: 'sdk_keys' };
  if (pathname.startsWith('/dashboard/settings/sending-domains')) return { eventName: 'sending_domains_page_viewed', pageName: 'sending_domains' };
  return PAGE_DEFINITIONS.find(({ prefix }) => prefix === '/'
    ? pathname === '/'
    : pathname === prefix || pathname.startsWith(`${prefix}/`))?.definition
    ?? { eventName: 'other_page_viewed', pageName: 'other' };
}

function eventSlug(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 30) || 'button';
}

function editorNameFor(target: HTMLElement) {
  return target.closest<HTMLElement>('[data-firebase-editor]')?.dataset.firebaseEditor || '';
}

function scopedControlEventName(editor: string, value: string, suffix: 'clicked' | 'changed' | 'selected') {
  if (!editor) return `${eventSlug(value)}_${suffix}`;
  const prefix = `${eventSlug(editor)}_`;
  const maxControlLength = Math.max(8, 40 - prefix.length - suffix.length - 2);
  return `${prefix}${eventSlug(value).slice(0, maxControlLength)}_${suffix}`;
}

function safeAccessibleControlName(target: HTMLElement) {
  const labelledBy = target.getAttribute('aria-labelledby')
    ?.split(/\s+/)
    .map((id) => document.getElementById(id)?.innerText.trim())
    .filter(Boolean)
    .join(' ');
  const explicitLabel = target.getAttribute('aria-label') || target.getAttribute('title') || labelledBy;
  const inputId = target.getAttribute('id');
  const associatedLabel = inputId
    ? Array.from(document.querySelectorAll('label')).find((label) => label.htmlFor === inputId)?.innerText.trim()
    : '';
  const placeholder = target.getAttribute('placeholder') || '';
  const childLabel = target.querySelector<HTMLElement>('strong, [data-firebase-label]')?.innerText.trim();
  const visibleLabel = target.innerText.trim().split(/\r?\n/)[0]?.trim();
  const label = explicitLabel || associatedLabel || placeholder || childLabel || visibleLabel;
  // Only use visible control copy as a fallback. Do not inspect input values or
  // free-form descendants, which could contain user-entered text.
  if (!label || label.length > 48 || /[@]|\d/.test(label) || target.querySelector('input, textarea, [contenteditable="true"]')) return null;
  if (!/^[A-Za-z][A-Za-z &'/_-]*$/.test(label)) return null;
  const slug = eventSlug(label);
  return slug === 'unlabeled_control' ? null : slug;
}

function controlType(target: HTMLElement) {
  if (target instanceof HTMLAnchorElement) return 'link';
  return target.getAttribute('role') || target.tagName.toLowerCase();
}

function readCookieYesAnalyticsConsent(): boolean | null {
  const raw = document.cookie.split('; ').find((item) => item.startsWith('cookieyes-consent='))?.split('=').slice(1).join('=');
  if (!raw) return null;
  try { return consentFromValue(JSON.parse(decodeURIComponent(raw))); } catch { return null; }
}

function consentFromValue(value: unknown): boolean | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const analytics = record.analytics ?? (record.categories as Record<string, unknown> | undefined)?.analytics;
  if (analytics === true || analytics === 'yes' || analytics === 'accepted' || analytics === 'granted') return true;
  if (analytics === false || analytics === 'no' || analytics === 'rejected' || analytics === 'denied') return false;
  return null;
}
