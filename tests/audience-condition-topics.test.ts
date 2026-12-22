import { describe, expect, it } from 'vitest';
import type { AudienceGroupSchemaField } from '@/types/project';
import { audienceConditionLabel, audienceFieldTopic, audienceOptionDisplayLabel, audienceOptionLabel, audiencePickerFields, groupAudienceFields, isNotificationRecencyField, isRuleComplete, localizedAudienceLabel, notificationRecencyGermanSuffix, notificationRecencyPhrase, toBackendRules, withAppNotificationTokenField } from '@/components/dashboard/audienceGroupRules';

const field = (key: string, label: string, category: string, topic?: string, options: string[] = []): AudienceGroupSchemaField => ({
  key,
  label,
  category,
  topic,
  operators: ['is_any_of'],
  conditions: [{ key: 'is_any_of', label: 'Is any of', value: { type: 'reference', required: true, multiple: true, options: options.map(value => ({ key: value, label: value })) } }],
});

describe('audience condition topics and serialization', () => {
  it('uses the backend topic and keeps the requested picker order', () => {
    const fields = [
      field('emailCampaign', 'Email Campaign', 'email', 'automation_campaigns', ['email-1']),
      field('mobileAppUserEvents', 'Mobile App User Events', 'event', 'engagement', ['purchase']),
      field('country', 'Country', 'location', 'account_details', ['PK']),
      field('email', 'Email', 'email', 'reachability'),
      field('audienceGroup', 'Audience Group', 'group', 'groups_segments', ['group-1']),
    ];

    expect(audienceFieldTopic(fields[0])).toBe('Automation & Campaigns');
    expect(groupAudienceFields(fields).map(group => group.label)).toEqual([
      'Reachability',
      'Engagement',
      'Groups & Segments',
      'Automation & Campaigns',
      'Account Details',
    ]);
  });

  it('hides deprecated fields from new pickers but preserves a selected legacy field', () => {
    const fields = [field('email', 'Email', 'email'), { ...field('lastNotified', 'Last Notified', 'account'), deprecated: true }];
    expect(audiencePickerFields(fields).map(item => item.key)).toEqual(['email']);
    expect(audiencePickerFields(fields, 'lastNotified').map(item => item.key)).toEqual(['email', 'lastNotified']);
  });

  it('exposes channel event fields and event recency fields in engagement', () => {
    const fields = [
      field('email', 'Email', 'email'),
      field('performedEvent', 'Performed Event', 'event', 'engagement', ['purchase']),
      field('mobileAppUserEvents', 'Mobile App User Events', 'event', 'engagement', ['purchase']),
      field('webUserEvents', 'Web User Events', 'event', 'engagement', ['page_viewed']),
      field('mobileEvent', 'Mobile event', 'event', 'engagement', ['purchase']),
      field('webEvent', 'Web event', 'event', 'engagement', ['page_viewed']),
      { key: 'lastMobileEvent', label: 'Last performed Mobile event', category: 'event', operators: ['exclude_in_last_days'], conditions: [{ key: 'exclude_in_last_days', label: 'Exclude users who performed a mobile event in the last X days', value: { type: 'integer' as const, min: 1, unit: 'days' } }] },
      { key: 'lastWebEvent', label: 'Last performed Web event', category: 'event', operators: ['exclude_in_last_days'], conditions: [{ key: 'exclude_in_last_days', label: 'Exclude users who performed a web event in the last X days', value: { type: 'integer' as const, min: 1, unit: 'days' } }] },
    ];

    expect(audiencePickerFields(fields).map(item => item.key)).toEqual([
      'email',
      'mobileEvent',
      'webEvent',
      'lastMobileEvent',
      'lastWebEvent',
    ]);
    expect(audienceFieldTopic(fields[4])).toBe('Engagement');
    expect(isNotificationRecencyField(fields[4])).toBe(false);
    expect(isNotificationRecencyField(fields[6])).toBe(true);
    expect(notificationRecencyPhrase(fields[6])).toBe('Exclude users who performed a mobile event in the last');
    expect(notificationRecencyGermanSuffix(fields[7])).toBe('ein Web-Ereignis ausgeführt haben');
  });

  it('uses the requested event operator labels without changing API operator keys', () => {
    const mobile = field('mobileEvent', 'Mobile event', 'event', 'engagement', ['purchase']);
    expect(['is_any_of', 'is_none_of', 'is', 'is_not'].map(key => audienceConditionLabel(mobile, key, key))).toEqual([
      'Has performed one of',
      'Has never performed one of',
      'Has performed',
      'Has never performed',
    ]);
    expect(audienceConditionLabel(mobile, 'is_any_of', 'Is any of', true)).toBe('Hat eines davon ausgeführt');
  });

  it('translates account field labels used by the picker', () => {
    expect(localizedAudienceLabel('Platform', true)).toBe('Plattform');
    expect(localizedAudienceLabel('Imported In', true)).toBe('Importiert in');
    expect(localizedAudienceLabel('Created At', true)).toBe('Erstellt am');
  });

  it('serializes multi-select event and campaign values as arrays', () => {
    const schema = {
      levels: [],
      fields: [
        field('mobileAppUserEvents', 'Mobile App User Events', 'event', 'engagement', ['purchase', 'signup']),
        field('emailCampaign', 'Email Campaign', 'email', 'automation_campaigns', ['campaign-1', 'campaign-2']),
      ],
      fieldKeys: ['mobileAppUserEvents', 'emailCampaign'],
      logicalOperators: ['AND', 'OR'] as Array<'AND' | 'OR'>,
      limits: { maxConditions: 30, maxDepth: 3 },
    };
    expect(toBackendRules([{ id: 1, rules: [{ id: 1, filter: 'mobileAppUserEvents', operator: 'is_any_of', value: 'purchase,signup' }] }], schema)).toEqual({
      operator: 'AND',
      conditions: [{ field: 'mobileAppUserEvents', operator: 'is_any_of', value: ['purchase', 'signup'] }],
    });
  });

  it('normalizes the legacy combined app-token label for the picker', () => {
    const schema = {
      levels: [],
      fields: [field('appNotificationToken', 'App Notification Token (FCM & APNs)', 'push', 'reachability')],
      fieldKeys: ['appNotificationToken'],
      logicalOperators: ['AND', 'OR'] as Array<'AND' | 'OR'>,
      limits: { maxConditions: 30, maxDepth: 3 },
    };

    expect(withAppNotificationTokenField(schema).fields[0]).toMatchObject({
      key: 'appNotificationToken',
      label: 'App Notification',
      topic: 'reachability',
    });
  });

  it('does not treat an event value as valid when the project has no matching event options', () => {
    const schema = {
      levels: [],
      fields: [field('mobileAppUserEvents', 'Mobile App User Events', 'event', 'engagement')],
      fieldKeys: ['mobileAppUserEvents'],
      logicalOperators: ['AND', 'OR'] as Array<'AND' | 'OR'>,
      limits: { maxConditions: 30, maxDepth: 3 },
    };

    expect(isRuleComplete({ id: 1, filter: 'mobileAppUserEvents', operator: 'is', value: 'checkout' }, schema)).toBe(false);
  });

  it('renders language option names while preserving their stored codes', () => {
    expect(audienceOptionLabel(field('language', 'App Language', 'device'), { key: 'en', label: 'en' })).toBe('English');
    expect(audienceOptionLabel(field('language', 'App Language', 'device'), { key: 'ur', label: 'ur' })).toBe('Urdu');
  });

  it('does not expose a saved backend option key before options resolve', () => {
    const journey = field('journeyAutomation', 'Journey Automation', 'journey', 'automation_campaigns', ['journey-1']);
    const options = [{ key: 'journey-1', label: 'test' }];

    expect(audienceOptionDisplayLabel(journey, options, 'journey-1')).toBe('test');
    expect(audienceOptionDisplayLabel(journey, options, 'deleted-or-still-loading-id')).toBe('');
    expect(audienceOptionDisplayLabel(journey, undefined, 'journey-1')).toBe('');
  });
});
