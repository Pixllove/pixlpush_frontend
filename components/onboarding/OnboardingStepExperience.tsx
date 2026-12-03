'use client';

import { ArrowForwardRounded, AutoAwesomeRounded, CheckRounded, CloseRounded, ContentCopyRounded, KeyRounded, LanguageRounded, MailOutlineRounded, OpenInNewRounded } from '@mui/icons-material';
import { Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, Paper, Stack, TextField, Typography } from '@mui/material';
import { useEffect, useState } from 'react';
import { mobileSdkOptions, sdkOptionCopyDe, sdkPromptFor, type SdkId, websitePromptFor, websiteSdkOption } from './onboardingStepConfig';
import { supportApi } from '@/lib/support/api';
import { sdkKeyApi } from '@/lib/projects/api';
import type { ApiError } from '@/types/auth';
import type { CreatedSdkKey, SdkKey } from '@/types/project';
import { analyticsErrorCategory, trackWebsiteEvent } from '@/lib/analytics/events';
import { useTranslation } from '@/components/i18n/LanguageProvider';

export type DeveloperInstructionsInput = { developerEmail: string; sdk: string; prompt: string; guideUrl?: string };

type Props = {
  kind: 'mobile-push' | 'app-sdk' | 'web-sdk';
  projectName?: string;
  projectId?: string;
  projectSlug?: string;
  canCreateSdkKey?: boolean;
  /** The active project SDK key, shared by the mobile and web onboarding steps. */
  sdkKey?: SdkKey | CreatedSdkKey;
  /** Raw key value is kept in the parent so mobile and web steps share it. */
  sdkKeyValue?: string;
  onSdkKeyCreated?: (key: CreatedSdkKey) => void;
  onRevealSdkKey?: () => Promise<string>;
  sdkKeyRevealBusy?: boolean;
  firebaseConnected?: boolean;
  apnsConnected?: boolean;
  onFirebase?: () => void;
  onApns?: () => void;
  onRequestSdk?: () => void;
  onSendDeveloperInstructions?: (input: DeveloperInstructionsInput) => Promise<{ sent: boolean }>;
  disabled?: boolean;
};

export default function OnboardingStepExperience({
  kind,
  projectName = '',
  projectId,
  projectSlug,
  canCreateSdkKey = false,
  sdkKey,
  sdkKeyValue,
  onSdkKeyCreated,
  onRevealSdkKey,
  sdkKeyRevealBusy = false,
  firebaseConnected = false,
  apnsConnected = false,
  onFirebase,
  onApns,
  onRequestSdk,
  onSendDeveloperInstructions,
  disabled = false,
}: Props) {
  const { language } = useTranslation();
  const de = language === 'de';
  const isWebsite = kind === 'web-sdk';
  const [selectedSdk, setSelectedSdk] = useState<SdkId>('react-native');
  const [copied, setCopied] = useState(false);
  const [developerEmail, setDeveloperEmail] = useState('');
  const [developerEmailBusy, setDeveloperEmailBusy] = useState(false);
  const [developerEmailMessage, setDeveloperEmailMessage] = useState('');
  const [sdkKeyName, setSdkKeyName] = useState('PixlPush SDK – Development');
  const [createdSdkKey, setCreatedSdkKey] = useState<CreatedSdkKey>();
  const [sdkKeyBusy, setSdkKeyBusy] = useState(false);
  const [sdkKeyError, setSdkKeyError] = useState('');
  const [includeSdkKeyInPrompt, setIncludeSdkKeyInPrompt] = useState(false);
  const [revealedSdkKey, setRevealedSdkKey] = useState('');
  const [projectIdCopied, setProjectIdCopied] = useState(false);
  const selectedSdkOption = isWebsite ? websiteSdkOption : (mobileSdkOptions.find((option) => option.id === selectedSdk) ?? mobileSdkOptions[0]);
  const projectIdentifier = projectSlug || projectId || 'YOUR_PROJECT_ID';
  const effectiveSdkKey = createdSdkKey ?? sdkKey;
  const effectiveSdkKeyValue = createdSdkKey?.key ?? sdkKeyValue ?? revealedSdkKey;
  const hasExistingSdkKey = effectiveSdkKey?.status === 'active';
  const showCreateSdkKeyCard = !hasExistingSdkKey || Boolean(createdSdkKey);
  const sdkPromptBase = isWebsite ? websitePromptFor(projectName) : sdkPromptFor(selectedSdkOption.id, projectName);
  const sdkPrompt = `${sdkPromptBase}\n\nPixlPush project ID: \`${projectIdentifier}\`\n\nInitialize the SDK with:\n\`\`\`js\n{\n  sdkKey: '${includeSdkKeyInPrompt && effectiveSdkKeyValue ? effectiveSdkKeyValue : '[ADD SDK KEY MANUALLY]'}',\n  projectId: '${projectIdentifier}',\n}\n\`\`\``;

  useEffect(() => {
    if (kind === 'web-sdk') setSelectedSdk('web');
  }, [kind]);

  const copySdkPrompt = async () => {
    try {
      await navigator.clipboard.writeText(sdkPrompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const copyProjectId = async () => {
    if (!projectIdentifier || projectIdentifier === 'YOUR_PROJECT_ID') return;
    try {
      await navigator.clipboard.writeText(projectIdentifier);
      setProjectIdCopied(true);
      window.setTimeout(() => setProjectIdCopied(false), 1800);
    } catch {
      setProjectIdCopied(false);
    }
  };

  const createSdkKey = async () => {
    if (!projectId || !sdkKeyName.trim() || sdkKeyBusy || !canCreateSdkKey) return;
    setSdkKeyBusy(true);
    setSdkKeyError('');
    const platform = isWebsite ? 'web' : selectedSdkOption.id;
    trackWebsiteEvent('sdk_key_creation_started', { platform });
    try {
      const created = await sdkKeyApi.create(projectId, sdkKeyName.trim());
      setCreatedSdkKey(created);
      setRevealedSdkKey(created.key);
      onSdkKeyCreated?.(created);
      setIncludeSdkKeyInPrompt(false);
      trackWebsiteEvent('sdk_key_creation_succeeded', { platform });
    } catch (cause) {
      trackWebsiteEvent('sdk_key_creation_failed', { platform, error_category: analyticsErrorCategory(cause) });
      setSdkKeyError((cause as Partial<ApiError>)?.message || (de ? 'Der SDK-Schlüssel konnte nicht erstellt werden. Bitte versuche es erneut.' : 'Could not create the SDK key. Please try again.'));
    } finally {
      setSdkKeyBusy(false);
    }
  };

  const handleIncludeSdkKeyChange = async (checked: boolean) => {
    if (!checked) {
      setIncludeSdkKeyInPrompt(false);
      return;
    }
    if (effectiveSdkKeyValue) {
      setIncludeSdkKeyInPrompt(true);
      return;
    }
    if (!onRevealSdkKey || sdkKeyRevealBusy) return;
    setSdkKeyError('');
    try {
      const revealed = await onRevealSdkKey();
      setRevealedSdkKey(revealed);
      setIncludeSdkKeyInPrompt(true);
    } catch (cause) {
      setSdkKeyError((cause as Partial<ApiError>)?.message || (de ? 'Der vorhandene SDK-Schlüssel konnte nicht angezeigt werden. Kopiere ihn manuell aus den Projekteinstellungen.' : 'Could not reveal the existing SDK key. Copy it manually from Project Settings.'));
    }
  };

  const sendDeveloperInstructions = async () => {
    if (!onSendDeveloperInstructions || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(developerEmail.trim())) return;
    setDeveloperEmailBusy(true);
    setDeveloperEmailMessage('');
    const platform = isWebsite ? 'web' : selectedSdkOption.id;
    trackWebsiteEvent('developer_instructions_submitted', { platform });
    try {
      const result = await onSendDeveloperInstructions({
        developerEmail: developerEmail.trim(),
        sdk: isWebsite ? 'PixlPush Web SDK & Web Push' : selectedSdkOption.title,
        prompt: sdkPrompt,
        ...(selectedSdkOption.guide ? { guideUrl: `${window.location.origin}${selectedSdkOption.guide}` } : {}),
      });
      setDeveloperEmailMessage(result.sent ? (de ? 'Die Anweisungen wurden an deinen Entwickler gesendet.' : 'Instructions sent to your developer.') : (de ? 'Die Anweisungen konnten nicht gesendet werden. Bitte versuche es erneut.' : 'We could not send the instructions. Please try again.'));
      if (result.sent) trackWebsiteEvent('developer_instructions_succeeded', { platform });
      else trackWebsiteEvent('developer_instructions_failed', { platform, error_category: 'provider' });
      if (result.sent) setDeveloperEmail('');
    } catch (cause) {
      trackWebsiteEvent('developer_instructions_failed', { platform, error_category: analyticsErrorCategory(cause) });
      const message = cause instanceof Error ? cause.message : (cause as Partial<ApiError> | undefined)?.message;
      setDeveloperEmailMessage(message || (de ? 'Die Anweisungen konnten nicht gesendet werden. Bitte versuche es erneut.' : 'Could not send the instructions. Please try again.'));
    } finally {
      setDeveloperEmailBusy(false);
    }
  };

  if (kind === 'mobile-push') return <Stack gap={2} data-testid="onboarding-mobile-push-experience">
    <Paper elevation={0} className="onboarding-guidance"><strong>Firebase Cloud Messaging (Mobile Apps)</strong><span>{de ? 'Lade die für dieses Projekt verwendete Firebase-Service-Account-JSON hoch. PixlPush prüft sie bei Google, bevor sie verschlüsselt gespeichert wird.' : 'Upload the Firebase service-account JSON used by this Project. PixlPush validates it with Google before encrypting and storing it.'}</span></Paper>
    {onFirebase ? <Button variant="contained" onClick={onFirebase} disabled={disabled}>{firebaseConnected ? (de ? 'Firebase prüfen' : 'Review Firebase') : (de ? 'Firebase verbinden' : 'Connect Firebase')}</Button> : null}
    {firebaseConnected && <Alert severity="success">{de ? 'Firebase ist für dieses Projekt verbunden.' : 'Firebase is connected for this Project.'}</Alert>}
    <Paper elevation={0} className="onboarding-guidance"><strong>{de ? 'iOS-App ohne Firebase?' : 'iOS app without Firebase?'}</strong><span>{de ? 'Sende Push direkt über Apple Push (APNs) mit dem .p8-Schlüssel aus deinem Apple-Developer-Konto. Android-Apps benötigen weiterhin Firebase.' : 'Send through Apple Push (APNs) directly with the .p8 key from your Apple Developer account. Android apps still need Firebase.'}</span></Paper>
    {onApns ? <Button variant="outlined" onClick={onApns} disabled={disabled}>{apnsConnected ? (de ? 'Apple Push (APNs) prüfen' : 'Review Apple Push (APNs)') : (de ? 'Apple Push (APNs) verbinden' : 'Connect Apple Push (APNs)')}</Button> : null}
    {apnsConnected && <Alert severity="success">{de ? 'Apple Push ist für dieses Projekt verbunden.' : 'Apple Push is connected for this Project.'}</Alert>}
  </Stack>;

  return <Stack gap={2.5} className="onboarding-sdk-step" data-testid={`onboarding-${kind}-experience`}>
    <Typography className="onboarding-sdk-intro">{isWebsite ? (de ? 'Integrieren wir PixlPush jetzt in deine Website. Web-SDK und Web-Push werden gemeinsam in einem geführten Ablauf eingerichtet. Kopiere den KI-fertigen Prompt, folge dem Leitfaden oder teile die Anweisungen mit deinem Entwickler.' : 'Now let’s integrate PixlPush into your website. The Web SDK and Web Push are set up together in one guided flow. Copy the AI-ready prompt, follow the guide, or share the instructions with your developer.') : (de ? 'Verbinden wir deine Mobile App mit PixlPush. Kopiere den KI-fertigen Prompt in deinen Coding-Assistenten, folge dem manuellen Leitfaden oder teile die Anweisungen mit deinem Entwickler.' : 'Let’s connect your mobile app to PixlPush. Copy the AI-ready prompt into your coding assistant, follow the manual guide, or share the instructions with your developer.')}</Typography>
    {isWebsite ? <>
      <Typography className="onboarding-website-subtitle" color="text.secondary">{de ? 'Richte Analytics, Nutzertracking und Web-Push-Benachrichtigungen mit einer geführten Integration ein.' : 'Set up analytics, user tracking, and Web Push notifications with one guided integration.'}</Typography>
      <div className="onboarding-website-overview">
        <div className="onboarding-website-overview-label"><LanguageRounded /><strong>{de ? <>Eine Integration.<br />Zwei Schritte.</> : <>One integration.<br />Two steps.</>}</strong></div>
        <div className="onboarding-website-overview-step"><span>1</span><div><strong>{de ? 'Web-SDK-Integration' : 'Web SDK Integration'}</strong><small>{de ? 'Installiere das PixlPush Web-SDK, initialisiere es, identifiziere Nutzer und erfasse Events.' : 'Install the PixlPush Web SDK, initialize it, identify users and track events.'}</small></div></div>
        <ArrowForwardRounded className="onboarding-website-overview-arrow" />
        <div className="onboarding-website-overview-step"><span>2</span><div><strong>{de ? 'Web-Push-Integration' : 'Web Push Integration'}</strong><small>{de ? 'Konfiguriere Service Worker, Push-Abonnement und Benachrichtigungsberechtigungen und teste anschließend eine echte Browser-Benachrichtigung.' : 'Configure the service worker, push subscription and notification permissions, then test a real browser notification.'}</small></div></div>
      </div>
    </> : <>
      <div className="onboarding-sdk-selector">
        <div className="onboarding-sdk-section-heading"><span>1</span><div><strong>{de ? 'Wähle dein Framework' : 'Choose your framework'}</strong><small>{de ? 'Wähle dein Framework, um die passenden Integrationsanweisungen und den richtigen KI-Prompt zu erhalten.' : 'Select your framework to get the right integration instructions and AI prompt.'}</small></div></div>
        <div className="onboarding-sdk-options">
          {mobileSdkOptions.map((option) => <button key={option.id} type="button" className={`onboarding-sdk-option${selectedSdk === option.id ? ' selected' : ''}`} onClick={() => { setSelectedSdk(option.id); if (option.id === 'other') onRequestSdk?.(); }} disabled={disabled}>
            <span className="onboarding-sdk-radio" aria-hidden="true">{selectedSdk === option.id && <span />}</span>
            <span><strong>{de ? sdkOptionCopyDe[option.id][0] : option.title}</strong><small>{de ? sdkOptionCopyDe[option.id][1] : option.detail}</small></span>
          </button>)}
        </div>
      </div>
      <div className="onboarding-sdk-request-card"><div><strong>{de ? 'Brauchst du ein anderes SDK?' : 'Need another SDK?'}</strong><small>{de ? 'Fordere ein SDK für dein Framework an. Wir leiten die Anfrage an Hilfe & Support weiter.' : 'Request an SDK for your framework. We’ll route it to Help & Support.'}</small></div><Button variant="outlined" onClick={onRequestSdk} disabled={disabled} endIcon={<ArrowForwardRounded />}>{de ? 'SDK anfordern' : 'Request SDK'}</Button></div>
    </>}
    {showCreateSdkKeyCard ? <div className="onboarding-sdk-key-card">
      <div className="onboarding-sdk-section-heading"><span>2</span><div><strong>{de ? 'SDK-Schlüssel erstellen' : 'Create an SDK key'}</strong><small>{de ? 'Erstelle einen Projektschlüssel für diese SDK-Integration.' : 'Create a project key for this SDK integration.'}</small></div></div>
      <Alert severity="warning" className="onboarding-sdk-security-note">
        {de ? 'Aus Sicherheitsgründen empfehlen wir, den Schlüssel hier zu erstellen und manuell in dein Projekt einzufügen. Füge ihn nur in den KI-Prompt ein, wenn du das Risiko der Weitergabe an deinen Coding-Assistenten verstehst.' : 'For security, we recommend creating the key here and adding it manually to your project. Only include it in the AI prompt if you understand the risk of sharing the key with your coding assistant.'}
      </Alert>
      {!projectId ? <Alert severity="info">{de ? 'Wähle ein Projekt aus, bevor du einen SDK-Schlüssel erstellst.' : 'Select a project before creating an SDK key.'}</Alert> : !canCreateSdkKey ? <Alert severity="info">{de ? 'Nur Projekteigentümer, Administratoren und Entwickler können SDK-Schlüssel erstellen.' : 'Only project owners, admins, and developers can create SDK keys.'}</Alert> : null}
      <TextField fullWidth size="small" label={de ? 'Schlüsselname' : 'Key name'} value={sdkKeyName} onChange={(event) => setSdkKeyName(event.target.value)} disabled={disabled || sdkKeyBusy || !canCreateSdkKey} inputProps={{ maxLength: 80 }} />
      <Stack direction={{ xs: 'column', sm: 'row' }} gap={1}>
        <TextField fullWidth size="small" label="SDK-Schlüssel" value={createdSdkKey?.key ?? ''} placeholder={de ? 'Dein Schlüssel wird nach der Erstellung hier angezeigt' : 'Your key will appear here after creation'} InputProps={{ readOnly: true }} />
        {createdSdkKey ? (
          <Box aria-label="SDK key created" title="SDK key created" sx={{ minWidth: { sm: 52 }, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'success.main' }}>
            <CheckRounded fontSize="medium" />
          </Box>
        ) : (
          <Button variant="outlined" onClick={() => void createSdkKey()} disabled={disabled || sdkKeyBusy || !projectId || !canCreateSdkKey || !sdkKeyName.trim()} startIcon={sdkKeyBusy ? undefined : <KeyRounded />} sx={{ minWidth: { sm: 142 }, whiteSpace: 'nowrap' }}>
            {sdkKeyBusy ? (de ? 'Wird erstellt …' : 'Creating…') : (de ? 'Schlüssel erstellen' : 'Create key')}
          </Button>
        )}
      </Stack>
      <Stack direction={{ xs: 'column', sm: 'row' }} gap={1}>
        <TextField fullWidth size="small" label="Projekt-ID" value={projectIdentifier} InputProps={{ readOnly: true, endAdornment: projectId && <IconButton size="small" onClick={() => void copyProjectId()} aria-label={de ? 'Projekt-ID kopieren' : 'Copy project ID'}>{projectIdCopied ? <CheckRounded color="success" fontSize="small" /> : <ContentCopyRounded fontSize="small" />}</IconButton> }} />
      </Stack>
      <FormControlLabel
        control={<Checkbox size="small" checked={includeSdkKeyInPrompt} onChange={(event) => { void handleIncludeSdkKeyChange(event.target.checked); }} disabled={disabled || !effectiveSdkKeyValue} />}
        label={<span><strong>{de ? 'SDK-Schlüssel in den KI-Prompt aufnehmen' : 'Include the SDK key in the AI prompt'}</strong><small className="onboarding-sdk-checkbox-help">{de ? 'Aus Sicherheitsgründen standardmäßig deaktiviert. Du kannst den Schlüssel manuell in deine App kopieren.' : 'Off by default for security. You can copy the key into your app manually.'}</small></span>}
      />
      {includeSdkKeyInPrompt && effectiveSdkKeyValue ? <Alert severity="warning">{de ? 'Der erstellte Schlüssel wird beim Kopieren oder Senden dieser Anweisungen eingefügt.' : 'The generated key will be included when you copy or send these instructions.'}</Alert> : null}
      {sdkKeyError ? <Alert severity="error">{sdkKeyError}</Alert> : null}
    </div> : <div className="onboarding-sdk-existing-key-card">
      <FormControlLabel
        control={<Checkbox size="small" checked={includeSdkKeyInPrompt} onChange={(event) => { void handleIncludeSdkKeyChange(event.target.checked); }} disabled={disabled || sdkKeyRevealBusy || !onRevealSdkKey} />}
        label={<span><strong>{de ? 'Vorhandenen SDK-Schlüssel in den KI-Prompt aufnehmen' : 'Include the existing SDK key in the AI prompt'}</strong><small className="onboarding-sdk-checkbox-help">{de ? 'Aus Sicherheitsgründen standardmäßig deaktiviert. Du kannst den Schlüssel manuell in deine App kopieren.' : 'Off by default for security. You can copy the key into your app manually.'}</small></span>}
      />
      {sdkKeyRevealBusy ? <Typography variant="body2" color="text.secondary">{de ? 'Schlüssel für diesen Prompt wird vorbereitet …' : 'Preparing the key for this prompt…'}</Typography> : null}
      {includeSdkKeyInPrompt && effectiveSdkKeyValue ? <Alert severity="warning">{de ? 'Der vorhandene Projektschlüssel wird beim Kopieren oder Senden dieser Anweisungen eingefügt.' : 'The existing project SDK key will be included when you copy or send these instructions.'}</Alert> : null}
      {sdkKeyError ? <Alert severity="error">{sdkKeyError}</Alert> : null}
    </div>}
    <Paper elevation={0} className="onboarding-sdk-prompt-panel">
      <div className="onboarding-sdk-prompt-head"><div><strong>3 · {isWebsite ? 'PIXLPUSH WEB SDK & WEB PUSH' : `PIXLPUSH ${(de ? sdkOptionCopyDe[selectedSdkOption.id][0] : selectedSdkOption.title).toUpperCase()} SDK`}</strong><small>{de ? 'Kopiere diesen Prompt in deinen Coding-Assistenten, um die Integration abzuschließen.' : 'Copy this prompt into your coding assistant to complete the integration.'}</small></div><Button size="small" onClick={() => void copySdkPrompt()} startIcon={<ContentCopyRounded />} disabled={disabled}>{copied ? (de ? 'Kopiert' : 'Copied') : (de ? 'Kopieren' : 'Copy')}</Button></div>
      <code>{sdkPrompt}</code>
    </Paper>
    <Button variant="outlined" className="onboarding-sdk-copy-button" onClick={() => void copySdkPrompt()} startIcon={<ContentCopyRounded />} disabled={disabled}>{copied ? (de ? 'Prompt kopiert' : 'Prompt copied') : (de ? 'KI-Integrations-Prompt kopieren' : 'Copy AI Integration Prompt')}</Button>
    <div className="onboarding-sdk-guide-row"><span><strong>{de ? 'Manuelle Einrichtung bevorzugt?' : 'Prefer manual setup?'}</strong><small>{de ? `Öffne den ${isWebsite ? 'Website-' : 'SDK-'}Integrationsleitfaden.` : `Open the ${isWebsite ? 'website' : 'SDK'} integration guide.`}</small></span><Button component="a" href={selectedSdkOption.guide ?? '/dashboard/integrations'} target="_blank" rel="noreferrer" variant="outlined" endIcon={<OpenInNewRounded />} disabled={disabled}>{de ? `${isWebsite ? 'Website-' : 'SDK-'}Integrationsleitfaden anzeigen` : `View ${isWebsite ? 'Website' : 'SDK'} integration guide`}</Button></div>
    {onSendDeveloperInstructions ? <div className="onboarding-sdk-developer"><Typography variant="h6">{de ? 'Oder sende die Anweisungen an deinen Entwickler' : 'Or send instructions to your developer'}</Typography><Typography variant="body2" color="text.secondary">{de ? `Teile die Einrichtungshinweise mit der für deine ${isWebsite ? 'Website' : 'App'} verantwortlichen Person.` : `Share the setup instructions with the person responsible for your ${isWebsite ? 'website' : 'app'}.`}</Typography><div className="onboarding-sdk-email-row"><TextField fullWidth type="email" placeholder="developer@company.com" value={developerEmail} disabled={disabled || developerEmailBusy} onChange={(event) => { setDeveloperEmail(event.target.value); setDeveloperEmailMessage(''); }} /><Button variant="contained" disabled={disabled || developerEmailBusy || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(developerEmail.trim())} onClick={() => void sendDeveloperInstructions()} endIcon={<MailOutlineRounded />}>{developerEmailBusy ? (de ? 'Wird gesendet …' : 'Sending…') : (de ? 'Senden' : 'Send')}</Button></div>{developerEmailMessage && <Alert severity={developerEmailMessage.includes(de ? 'gesendet' : 'sent') ? 'success' : 'error'}>{developerEmailMessage}</Alert>}</div> : null}
  </Stack>;
}

export function SdkRequestDialog({ open, onClose, projectId }: { open: boolean; onClose: () => void; projectId?: string }) {
  const { language } = useTranslation();
  const de = language === 'de';
  const [framework, setFramework] = useState('');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const request = async () => {
    if (!projectId || !framework.trim() || !details.trim()) return;
    setBusy(true);
    setMessage('');
    trackWebsiteEvent('sdk_support_request_submitted', { platform: 'sdk_request' });
    try {
      await supportApi.create({ projectId, topic: 'technical', source: 'dashboard', subject: `SDK request: ${framework.trim()}`, message: `Please add support for ${framework.trim()}.\n\nRequest details:\n${details.trim()}` });
      trackWebsiteEvent('sdk_support_request_succeeded', { platform: 'sdk_request' });
      setMessage(de ? 'Anfrage gesendet. Das PixlPush-Team meldet sich über Hilfe & Support.' : 'Request sent. The PixlPush team will follow up in Help & Support.');
      setFramework('');
      setDetails('');
    } catch (cause) {
      trackWebsiteEvent('sdk_support_request_failed', { platform: 'sdk_request', error_category: analyticsErrorCategory(cause) });
      setMessage(cause instanceof Error ? cause.message : (de ? 'Die SDK-Anfrage konnte nicht gesendet werden. Bitte versuche es erneut.' : 'Could not send the SDK request. Please try again.'));
    } finally {
      setBusy(false);
    }
  };
  return <Dialog open={open} onClose={() => { if (!busy) onClose(); }} fullWidth maxWidth="sm" aria-labelledby="sdk-request-title">
    <DialogTitle id="sdk-request-title" className="sdk-request-dialog-title"><div><AutoAwesomeRounded /><span><strong>{de ? 'SDK anfordern' : 'Request an SDK'}</strong><small>{de ? 'Teile uns mit, welches Framework du benötigst. Der PixlPush-Support meldet sich anschließend.' : 'Tell us which framework you need and PixlPush support will follow up.'}</small></span></div><IconButton aria-label={de ? 'SDK-Anfrage schließen' : 'Close SDK request'} onClick={onClose} disabled={busy}><CloseRounded /></IconButton></DialogTitle>
    <DialogContent dividers><Stack gap={2}><TextField autoFocus fullWidth required label={de ? 'Framework oder Plattform' : 'Framework or platform'} placeholder="z. B. Vue, Angular, Kotlin" value={framework} onChange={(event) => { setFramework(event.target.value); setMessage(''); }} /><TextField fullWidth required multiline minRows={4} label={de ? 'Was sollen wir unterstützen?' : 'What should we support?'} placeholder={de ? 'Erzähl uns von deiner App und der benötigten SDK-Integration.' : 'Tell us about your app and the SDK integration you need.'} value={details} onChange={(event) => { setDetails(event.target.value); setMessage(''); }} />{message && <Alert severity={message.startsWith(de ? 'Anfrage gesendet' : 'Request sent') ? 'success' : 'error'}>{message}</Alert>}</Stack></DialogContent>
    <DialogActions><Button onClick={onClose} disabled={busy}>{de ? 'Abbrechen' : 'Cancel'}</Button><Button variant="contained" disabled={busy || !framework.trim() || !details.trim() || !projectId} onClick={() => void request()}>{busy ? (de ? 'Wird gesendet …' : 'Sending…') : (de ? 'Anfrage senden' : 'Send request')}</Button></DialogActions>
  </Dialog>;
}
