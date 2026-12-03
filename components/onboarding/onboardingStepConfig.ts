import type { OnboardingStepKind } from '@/lib/onboarding';
import { LanguageRounded, MailOutlineRounded, NotificationsActiveRounded, PhoneIphoneRounded } from '@mui/icons-material';
import type { ProjectPlatform } from '@/types/project';
import { aiPrompt as reactNativeAiPrompt } from '@/components/docs/react-native/content';
import { aiPrompt as webAiPrompt } from '@/components/docs/web/content';

export const platformOptions: Array<{ id: ProjectPlatform; title: string; detail: string; icon: typeof LanguageRounded }> = [
  { id: 'web', title: 'Website', detail: 'For websites and web-based products.', icon: LanguageRounded },
  { id: 'mobile', title: 'Mobile App', detail: 'For apps available on iOS or Android.', icon: PhoneIphoneRounded },
];

export const channelOptions: Array<{ id: string; title: string; detail: string; icon: typeof LanguageRounded; platform?: ProjectPlatform }> = [
  { id: 'web-push', title: 'Web push', detail: 'Reach opted-in visitors in their browser.', icon: NotificationsActiveRounded, platform: 'web' },
  { id: 'mobile-push', title: 'Mobile push', detail: 'Reach opted-in users on iOS and Android.', icon: NotificationsActiveRounded, platform: 'mobile' },
  { id: 'email', title: 'Email', detail: 'Send lifecycle and product updates.', icon: MailOutlineRounded },
  { id: 'in-app', title: 'In-app messages', detail: 'Show timely messages inside your mobile app.', icon: PhoneIphoneRounded, platform: 'mobile' },
];

export type SdkId = 'react-native' | 'flutter' | 'web' | 'wordpress' | 'php' | 'other';
export const sdkOptions: Array<{ id: SdkId; title: string; detail: string; guide?: string }> = [
  { id: 'react-native', title: 'React Native / Expo', detail: 'Mobile apps with React Native or Expo.', guide: '/dashboard/integrations/react-native/quickstart' },
  { id: 'flutter', title: 'Flutter', detail: 'Cross-platform mobile apps built with Flutter.', guide: '/dashboard/integrations/flutter/quickstart' },
  { id: 'web', title: 'Web / JavaScript', detail: 'Websites and JavaScript applications.', guide: '/dashboard/integrations/web/quickstart' },
  { id: 'wordpress', title: 'WordPress', detail: 'WordPress sites and WooCommerce stores.', guide: '/dashboard/integrations/wordpress/quickstart' },
  { id: 'php', title: 'PHP', detail: 'PHP applications and server-rendered products.', guide: '/dashboard/integrations/php/quickstart' },
  { id: 'other', title: 'Other framework', detail: 'Request guidance for another framework.' },
];

export const mobileSdkOptions = sdkOptions.filter((option) => ['react-native', 'flutter', 'other'].includes(option.id));
export const websiteSdkOption = sdkOptions.find((option) => option.id === 'web') ?? sdkOptions[0];

export const sdkPromptFor = (sdk: SdkId, projectName: string) => {
  const framework = sdkOptions.find((option) => option.id === sdk)?.title ?? 'your framework';
  if (sdk === 'react-native') return `${reactNativeAiPrompt}\n\nPixlPush project name: ${projectName || 'the current project'}.`;
  return `You are a senior ${framework} engineer. Integrate PixlPush into the existing ${projectName || 'app'} for analytics, user identity, and push notifications.\n\nIMPORTANT — READ BEFORE CODING\n1. Inspect the repository to identify its framework, versions, package manager, app entry point, authentication flow, and existing Firebase or push setup.\n2. Use the official PixlPush SDK for ${framework} and follow the manual integration guide.\n3. Initialize it safely, register push permissions only when enabled, and track one first test event.\n4. Keep credentials and private keys out of source control, logs, and client-visible code.\n5. Explain the files changed and the verification steps when the integration is complete.`;
};

export const websitePromptFor = (projectName: string) => `${webAiPrompt}\n\nPixlPush project name: ${projectName || 'the current project'}.`;

export const onboardingHeadingByKind = {
  basics: 'What should we call your project?',
  products: 'Tell us about your products',
  channels: 'Which channels do you want to use?',
  domain: 'Let’s get your domain ready.',
  'mobile-push': 'Set up push for your app.',
  'app-sdk': 'Add the PixlPush SDK to your app.',
  'web-sdk': 'Add PixlPush to your website.',
} as const satisfies Record<OnboardingStepKind, string>;

export const onboardingPromptByKind = {
  basics: 'I’m Max, your onboarding guide. Let’s start with a name for the product or workspace you’re setting up.',
  products: 'Select the types of products you already have and add their links. We’ll tailor the next setup steps to your product portfolio.',
  channels: 'Choose every channel you plan to use. We’ll tailor the remaining setup to your selections.',
  domain: 'Enter the email address you want to use for sending emails (e.g., info@yourbrand.com). This is the address your recipients will see when they receive your emails.',
  'mobile-push': 'Mobile apps send push through Firebase Cloud Messaging, or Apple Push (APNs) for iOS apps without Firebase. Upload the key and I’ll validate it securely.',
  'app-sdk': 'Install the SDK in your app when you’re ready to send product events and register devices. Here’s a starter prompt you can share with your coding assistant.',
  'web-sdk': 'Now add PixlPush to your website so it can track visitors and send Web Push. Here’s a starter prompt you can share with your coding assistant.',
} as const satisfies Record<OnboardingStepKind, string>;

export const onboardingTitleByKindDe: Record<OnboardingStepKind, string> = {
  basics: 'Projektgrundlagen',
  products: 'Deine Produkte',
  channels: 'Kanäle',
  domain: 'Domain',
  'mobile-push': 'Mobile-Push-Einrichtung',
  'app-sdk': 'App-SDK',
  'web-sdk': 'Web-SDK',
};

export const onboardingGuideCopyByKindDe: Record<OnboardingStepKind, [string, string]> = {
  basics: ['Wähle einen eindeutigen Namen für diesen Produktarbeitsbereich.', 'Projektname'],
  products: ['Füge einen Website- oder App-Store-Link als Kontext für die Einrichtung hinzu.', 'Produktlink'],
  channels: ['Wähle Push, E-Mail oder In-App-Nachrichten für dein Team.', 'Kanaleinstellungen'],
  domain: ['Bereite eine Versanddomain vor und prüfe die DNS-Schritte.', 'E-Mail-Zustellung'],
  'mobile-push': ['Verbinde Firebase oder einen APNs-Schlüssel für iOS-Apps ohne Firebase, damit deine App Push-Benachrichtigungen senden kann.', 'Push-Zustellung'],
  'app-sdk': ['Installiere das SDK in deiner App und sende dein erstes Produktsignal.', 'Produkt-Events'],
  'web-sdk': ['Füge PixlPush zu deiner Website hinzu, um Events und Web-Push zu nutzen.', 'Produkt-Events'],
};

export const onboardingHeadingByKindDe: Record<OnboardingStepKind, string> = {
  basics: 'Wie soll dein Projekt heißen?',
  products: 'Erzähl uns von deinen Produkten',
  channels: 'Welche Kanäle möchtest du nutzen?',
  domain: 'Bereiten wir deine Domain vor.',
  'mobile-push': 'Richte Push für deine App ein.',
  'app-sdk': 'Füge das PixlPush-SDK zu deiner App hinzu.',
  'web-sdk': 'Füge PixlPush zu deiner Website hinzu.',
};

export const onboardingPromptByKindDe: Record<OnboardingStepKind, string> = {
  basics: 'Ich bin Max, dein Einrichtungsassistent. Beginnen wir mit einem Namen für das Produkt oder den Arbeitsbereich, den du einrichtest.',
  products: 'Wähle die Produkttypen aus, die du bereits hast, und füge ihre Links hinzu. Wir passen die nächsten Einrichtungsschritte an dein Produktportfolio an.',
  channels: 'Wähle alle Kanäle aus, die du verwenden möchtest. Wir passen die restliche Einrichtung an deine Auswahl an.',
  domain: 'Gib die E-Mail-Adresse ein, die du zum Senden verwenden möchtest (z. B. info@deinemarke.de). Diese Adresse sehen deine Empfänger beim Erhalt deiner E-Mails.',
  'mobile-push': 'Mobile Apps senden Push über Firebase Cloud Messaging oder Apple Push (APNs) für iOS-Apps ohne Firebase. Lade den Schlüssel hoch, und ich prüfe ihn sicher.',
  'app-sdk': 'Installiere das SDK in deiner App, sobald du Produktereignisse senden und Geräte registrieren möchtest. Hier ist ein Start-Prompt für deinen Coding-Assistenten.',
  'web-sdk': 'Füge PixlPush jetzt zu deiner Website hinzu, damit Besucher erfasst und Web-Push-Benachrichtigungen gesendet werden können. Hier ist ein Start-Prompt für deinen Coding-Assistenten.',
};

export const sdkOptionCopyDe: Record<SdkId, [string, string]> = {
  'react-native': ['React Native / Expo', 'Mobile Apps mit React Native oder Expo.'],
  flutter: ['Flutter', 'Plattformübergreifende Mobile Apps mit Flutter.'],
  web: ['Web / JavaScript', 'Websites und JavaScript-Anwendungen.'],
  wordpress: ['WordPress', 'WordPress-Websites und WooCommerce-Shops.'],
  php: ['PHP', 'PHP-Anwendungen und serverseitig gerenderte Produkte.'],
  other: ['Anderes Framework', 'Fordere Unterstützung für ein anderes Framework an.'],
};
