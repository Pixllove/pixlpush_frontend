'use client';

import { AutoAwesomeRounded, CheckCircleRounded, CheckRounded, LanguageRounded, PhoneIphoneRounded, SearchRounded, WarningAmberRounded } from '@mui/icons-material';
import { Alert, Box, Button, Stack, TextField, Typography } from '@mui/material';
import type { ProjectPlatform } from '@/types/project';
import type { OnboardingUrlField } from '@/lib/onboarding';
import { channelOptions, platformOptions } from './onboardingStepConfig';
import { useTranslation } from '@/components/i18n/LanguageProvider';

export type CommonOnboardingStepKind = 'basics' | 'products' | 'channels' | 'domain';
export type CommonOnboardingLinkCheckState = 'idle' | 'checking' | 'found' | 'not-found' | 'error';
export type DetectedOnboardingLinks = { androidAppUrl: string | null; iosAppUrl: string | null };
export type WebsiteCheckState = 'idle' | 'checking' | 'valid' | 'not_found' | 'unknown';

type Props = {
  kind: CommonOnboardingStepKind;
  projectName?: string;
  platforms?: ProjectPlatform[];
  websiteUrl?: string;
  androidAppUrl?: string;
  iosAppUrl?: string;
  channels?: string[];
  senderEmail?: string;
  urlErrors?: Partial<Record<OnboardingUrlField, string>>;
  websiteCheckState?: WebsiteCheckState;
  websiteCheckMessage?: string;
  productsError?: string;
  linkCheckState?: CommonOnboardingLinkCheckState;
  linkCheckError?: string;
  detectedLinks?: DetectedOnboardingLinks;
  domainVerificationBusy?: boolean;
  domainVerificationError?: string;
  disabled?: boolean;
  onProjectNameChange?: (value: string) => void;
  onPlatformToggle?: (platform: ProjectPlatform) => void;
  onChannelToggle?: (channel: string) => void;
  onUrlChange?: (field: OnboardingUrlField, value: string) => void;
  onUrlBlur?: (field: OnboardingUrlField) => void;
  onCheckLinks?: () => void;
  onApplyDetectedLink?: (field: 'androidAppUrl' | 'iosAppUrl') => void;
  onSenderEmailChange?: (value: string) => void;
  onVerifyDomain?: () => void;
};

export default function OnboardingCommonStep({
  kind,
  projectName = '',
  platforms = [],
  websiteUrl = '',
  androidAppUrl = '',
  iosAppUrl = '',
  channels = [],
  senderEmail = '',
  urlErrors = {},
  websiteCheckState = 'idle',
  websiteCheckMessage = '',
  productsError = '',
  linkCheckState = 'idle',
  linkCheckError = '',
  detectedLinks = { androidAppUrl: null, iosAppUrl: null },
  domainVerificationBusy = false,
  domainVerificationError = '',
  disabled = false,
  onProjectNameChange,
  onPlatformToggle,
  onChannelToggle,
  onUrlChange,
  onUrlBlur,
  onCheckLinks,
  onApplyDetectedLink,
  onSenderEmailChange,
  onVerifyDomain,
}: Props) {
  const { language, t } = useTranslation();
  const de = language === 'de';
  const localizeUrlError = (error?: string) => {
    if (!error || !de) return error;
    return error
      .replace('Website URL must point to a public website.', 'Die Website-URL muss auf eine öffentlich erreichbare Website verweisen.')
      .replace('Android app link must point to a public app listing.', 'Der Android-App-Link muss auf einen öffentlich erreichbaren App-Eintrag verweisen.')
      .replace('iOS app link must point to a public app listing.', 'Der iOS-App-Link muss auf einen öffentlich erreichbaren App-Eintrag verweisen.')
      .replace('Please enter a valid URL.', 'Bitte gib eine gültige URL ein.')
      .replace('Please enter a URL.', 'Bitte gib eine URL ein.');
  };
  const localizeProductsError = (error?: string) => {
    if (!error || !de) return error;
    return error
      .replace('Add a website URL for the selected Website product.', 'Füge eine Website-URL für das ausgewählte Website-Produkt hinzu.')
      .replace('Add an Android or iOS app link for the selected Mobile App product.', 'Füge einen Android- oder iOS-App-Link für das ausgewählte Mobile-App-Produkt hinzu.');
  };
  const channelText: Record<string, [string, string]> = {
    'web-push': [t('dashboard.settings.webPushChannel'), t('dashboard.settings.webPushChannelDescription')],
    'mobile-push': [t('dashboard.settings.mobilePushChannel'), t('dashboard.settings.mobilePushChannelDescription')],
    email: [t('dashboard.settings.emailChannel'), t('dashboard.settings.emailChannelDescription')],
    'in-app': [t('dashboard.settings.inAppChannel'), t('dashboard.settings.inAppChannelDescription')],
  };
  const platformText = (id: string, title: string, detail: string): [string, string] => id === 'web'
    ? [t('dashboard.settings.websitePlatform'), t('dashboard.settings.websitePlatformDescription')]
    : [t('dashboard.settings.mobileApp'), t('dashboard.settings.mobileAppDescription')];

  if (kind === 'basics') return <TextField autoFocus fullWidth label={t('dashboard.settings.projectName')} placeholder={de ? 'z. B. Northstar Mobile' : 'e.g. Northstar Mobile'} value={projectName} disabled={disabled} onChange={(event) => onProjectNameChange?.(event.target.value)} helperText={de ? 'Du kannst dies jederzeit ändern.' : 'You can change this any time.'} />;

  if (kind === 'channels') return <div className="onboarding-channel-grid">{channelOptions.filter((option) => !option.platform || platforms.includes(option.platform)).map(({ id, title, detail, icon: Icon }) => { const [translatedTitle, translatedDetail] = channelText[id] ?? [title, detail]; return <button key={id} type="button" className={`onboarding-channel${channels.includes(id) ? ' selected' : ''}`} onClick={() => onChannelToggle?.(id)} disabled={disabled} aria-pressed={channels.includes(id)}><span className="onboarding-channel-icon"><Icon /></span><span><strong>{translatedTitle}</strong><small>{translatedDetail}</small></span>{channels.includes(id) && <CheckRounded className="onboarding-channel-check" />}</button>; })}</div>;

  if (kind === 'domain') return <Stack gap={2} className="onboarding-domain-step">
    <Typography className="onboarding-domain-question">{de ? 'Von welcher E-Mail-Adresse möchtest du senden?' : 'Which email address would you like to send from?'}</Typography>
    <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5} alignItems={{ xs: 'stretch', sm: 'flex-start' }}>
      <TextField fullWidth type="email" label={t('dashboard.settings.senderEmail')} placeholder="info@yourproduct.com" value={senderEmail} disabled={disabled} onChange={(event) => onSenderEmailChange?.(event.target.value)} helperText={senderEmail.includes('@') ? `${de ? 'Versanddomain' : 'Sending domain'}: ${senderEmail.split('@').pop()?.trim().toLowerCase() || '—'}` : undefined} />
      <Button type="button" variant="contained" sx={{ flexShrink: 0, px: 3, whiteSpace: 'nowrap' }} onClick={onVerifyDomain} disabled={disabled || domainVerificationBusy || !senderEmail.trim()}>
        {domainVerificationBusy ? (de ? 'Verifizierung wird geöffnet …' : 'Opening verification…') : (de ? 'Inhaberschaft prüfen' : 'Verify ownership')}
      </Button>
    </Stack>
    {domainVerificationError && <Alert severity="error">{de ? domainVerificationError.replace('Could not create the sending domain.', 'Die Versanddomain konnte nicht erstellt werden.') : domainVerificationError}</Alert>}
  </Stack>;

  const hasMobile = platforms.includes('mobile');
  const hasUnappliedDetectedLinks = Boolean(
    (detectedLinks.androidAppUrl && detectedLinks.androidAppUrl !== androidAppUrl.trim())
    || (detectedLinks.iosAppUrl && detectedLinks.iosAppUrl !== iosAppUrl.trim()),
  );
  const appLinkHelper = (error: string | undefined, fallback: string) => error || fallback;
  return <div className="onboarding-product-links">
    <div className="onboarding-product-section-heading"><span className="onboarding-product-section-icon"><AutoAwesomeRounded /></span><span><strong>{t('dashboard.settings.productTypesQuestion')}</strong><small>{t('dashboard.settings.productTypesDescription')}</small></span></div>
    <div className="onboarding-product-options">{platformOptions.map(({ id, title, detail, icon: Icon }) => { const [translatedTitle, translatedDetail] = platformText(id, title, detail); return <button key={id} type="button" role="checkbox" aria-checked={platforms.includes(id)} className={`onboarding-channel${platforms.includes(id) ? ' selected' : ''}`} onClick={() => onPlatformToggle?.(id)} disabled={disabled}><span className="onboarding-channel-icon"><Icon /></span><span><strong>{translatedTitle}</strong><small>{translatedDetail}</small></span>{platforms.includes(id) && <CheckRounded className="onboarding-channel-check" />}</button>; })}</div>
    {platforms.length > 0 && <>
      <div className="onboarding-product-section-heading"><span className="onboarding-product-section-icon"><LanguageRounded /></span><span><strong>{t('dashboard.settings.websitePlatform')}</strong><small>{t('dashboard.settings.addWebsiteDescription')}</small></span></div>
      <TextField fullWidth label={t('dashboard.settings.websiteUrl')} placeholder="https://yourproduct.com" value={websiteUrl} disabled={disabled} error={Boolean(urlErrors.websiteUrl) || websiteCheckState === 'not_found'} helperText={localizeUrlError(urlErrors.websiteUrl) || (websiteCheckState === 'checking' ? t('dashboard.settings.checkDomain') : websiteCheckState === 'valid' ? t('dashboard.settings.domainFound') : websiteCheckState === 'not_found' ? websiteCheckMessage : websiteCheckState === 'unknown' ? websiteCheckMessage : t('dashboard.settings.websiteUrlHint'))} FormHelperTextProps={websiteCheckState === 'valid' && !urlErrors.websiteUrl ? { sx: { color: '#24805d !important', fontWeight: 600 } } : undefined} onChange={(event) => onUrlChange?.('websiteUrl', event.target.value)} onBlur={() => onUrlBlur?.('websiteUrl')} />
    </>}
    {hasMobile && onCheckLinks && <Button type="button" className="onboarding-scan-button" variant="outlined" disabled={disabled || !websiteUrl.trim() || linkCheckState === 'checking'} onClick={onCheckLinks} startIcon={linkCheckState === 'checking' ? <AutoAwesomeRounded className="onboarding-scan-icon" /> : <SearchRounded />}>
      {linkCheckState === 'checking' ? t('dashboard.settings.checkingLinks') : t('dashboard.settings.checkLinks')}
    </Button>}
    {hasMobile && linkCheckState !== 'idle' && <div className={`onboarding-link-scan ${linkCheckState}`} role="status">
      {linkCheckState === 'found' ? <CheckCircleRounded /> : <WarningAmberRounded />}<span><strong>{linkCheckState === 'checking' ? t('dashboard.settings.checkingAppLinks') : linkCheckState === 'found' ? t('dashboard.settings.appLinksFound') : linkCheckState === 'error' ? t('dashboard.settings.appLinksError') : t('dashboard.settings.noAppLinks')}</strong><small>{linkCheckState === 'checking' ? t('dashboard.settings.lookingForStoreLinks') : linkCheckState === 'found' ? t('dashboard.settings.foundLinksAdded') : linkCheckState === 'error' ? linkCheckError || t('dashboard.settings.scanBlockNotice') : t('dashboard.settings.scanNoneNotice')}</small></span>
    </div>}
    {hasMobile && linkCheckState === 'found' && hasUnappliedDetectedLinks && <Stack gap={1} className="onboarding-detected-links">
      {detectedLinks.androidAppUrl && detectedLinks.androidAppUrl !== androidAppUrl.trim() && <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }} gap={1}><Box sx={{ minWidth: 0 }}><Typography variant="caption" color="text.secondary">Google Play</Typography><Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{detectedLinks.androidAppUrl}</Typography></Box><Button type="button" size="small" variant="outlined" onClick={() => onApplyDetectedLink?.('androidAppUrl')}>{androidAppUrl.trim() ? t('dashboard.settings.replaceAndroidLink') : t('dashboard.settings.useAndroidLink')}</Button></Stack>}
      {detectedLinks.iosAppUrl && detectedLinks.iosAppUrl !== iosAppUrl.trim() && <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }} gap={1}><Box sx={{ minWidth: 0 }}><Typography variant="caption" color="text.secondary">Apple App Store</Typography><Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{detectedLinks.iosAppUrl}</Typography></Box><Button type="button" size="small" variant="outlined" onClick={() => onApplyDetectedLink?.('iosAppUrl')}>{iosAppUrl.trim() ? t('dashboard.settings.replaceIosLink') : t('dashboard.settings.useIosLink')}</Button></Stack>}
    </Stack>}
    {hasMobile && <>
      <div className="onboarding-product-section-heading app-links-heading"><span className="onboarding-product-section-icon"><PhoneIphoneRounded /></span><span><strong>{t('dashboard.settings.mobileApp')}</strong><small>{t('dashboard.settings.mobileAppDescription')}</small></span></div>
      <div className="onboarding-app-link-grid"><TextField fullWidth label={t('dashboard.settings.androidAppUrl')} inputProps={{ 'aria-label': t('dashboard.settings.androidAppLink') }} placeholder={t('dashboard.settings.googlePlayStoreUrl')} value={androidAppUrl} disabled={disabled} error={Boolean(urlErrors.androidAppUrl)} helperText={appLinkHelper(localizeUrlError(urlErrors.androidAppUrl), t('dashboard.settings.storeUrlHint'))} onChange={(event) => onUrlChange?.('androidAppUrl', event.target.value)} onBlur={() => onUrlBlur?.('androidAppUrl')} /><TextField fullWidth label={t('dashboard.settings.iosAppUrl')} inputProps={{ 'aria-label': t('dashboard.settings.iosAppLink') }} placeholder={t('dashboard.settings.appleAppStoreUrl')} value={iosAppUrl} disabled={disabled} error={Boolean(urlErrors.iosAppUrl)} helperText={appLinkHelper(localizeUrlError(urlErrors.iosAppUrl), t('dashboard.settings.storeUrlHint'))} onChange={(event) => onUrlChange?.('iosAppUrl', event.target.value)} onBlur={() => onUrlBlur?.('iosAppUrl')} /></div>
    </>}
    {productsError && <Alert severity="warning" sx={{ mt: 1 }}>{localizeProductsError(productsError)}</Alert>}
  </div>;
}
