'use client';

import { useState, type DragEvent } from 'react';
import Image from 'next/image';
import { CloudUploadRounded, CloseRounded, LockRounded, OpenInNewRounded } from '@mui/icons-material';
import { Alert, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Stack, TextField, Typography } from '@mui/material';
import { firebaseApi } from '@/lib/projects/api';
import type { FirebaseSettings } from '@/types/project';
import type { ApiError } from '@/types/auth';
import { analyticsErrorCategory, trackWebsiteEvent } from '@/lib/analytics/events';
import { useTranslation } from '@/components/i18n/LanguageProvider';

export default function FirebaseConnectDialog({ open, onClose, projectId, existing, onConnected }: {
  open: boolean;
  onClose: () => void;
  projectId?: string;
  existing?: FirebaseSettings;
  onConnected?: () => void;
}) {
  const { language } = useTranslation();
  const de = language === 'de';
  const [file, setFile] = useState<{ name: string; text: string; projectId?: string; adminKey?: boolean }>();
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [dropActive, setDropActive] = useState(false);
  const firebaseProjectChange = Boolean(existing?.firebaseProjectId && file?.projectId && existing.firebaseProjectId !== file.projectId);
  const closeDialog = () => {
    trackWebsiteEvent('firebase_connection_cancelled', { source: 'firebase_connect_dialog' });
    onClose();
  };

  const pick = async (picked?: File) => {
    setError('');
    setFile(undefined);
    if (!picked) return;
    const text = await picked.text();
    let projectIdFromFile: string | undefined;
    let adminKey = false;
    try {
      const parsed = JSON.parse(text) as { project_id?: unknown; client_email?: unknown; project_info?: unknown };
      projectIdFromFile = typeof parsed.project_id === 'string' ? parsed.project_id : undefined;
      adminKey = typeof parsed.client_email === 'string' && parsed.client_email.startsWith('firebase-adminsdk');
      if (!projectIdFromFile) setError(parsed.project_info ? (de ? 'Dies ist google-services.json. Lade stattdessen die JSON-Datei des Firebase-Service-Account-Schlüssels hoch.' : 'This is google-services.json. Upload the Firebase service-account key JSON instead.') : (de ? 'Diese Datei ist kein gültiger Service-Account-Schlüssel, weil project_id fehlt.' : 'This file is not a valid service-account key because it has no project_id.'));
    } catch {
      setError(de ? 'Diese Datei enthält kein gültiges JSON.' : 'This file is not valid JSON.');
    }
    setFile({ name: picked.name, text, projectId: projectIdFromFile, adminKey });
  };

  const upload = async () => {
    if (!projectId || !file?.projectId) return;
    setError('');
    setUploading(true);
    trackWebsiteEvent('firebase_connection_started', { source: 'firebase_connect_dialog' });
    try {
      if (firebaseProjectChange && confirm.trim() !== file.projectId) {
        trackWebsiteEvent('firebase_connection_failed', { source: 'firebase_connect_dialog', error_category: 'validation' });
        setError(de ? `Gib ${file.projectId} ein, um den Wechsel des Firebase-Projekts zu bestätigen.` : `Type ${file.projectId} to confirm changing Firebase projects.`);
        return;
      }
      await firebaseApi.upload(projectId, { serviceAccount: file.text, ...(firebaseProjectChange ? { confirmFirebaseProjectId: confirm.trim() } : {}) });
      setFile(undefined);
      setConfirm('');
      onConnected?.();
      trackWebsiteEvent('firebase_connection_succeeded', { source: 'firebase_connect_dialog' });
      onClose();
    } catch (cause) {
      trackWebsiteEvent('firebase_connection_failed', { source: 'firebase_connect_dialog', error_category: analyticsErrorCategory(cause) });
      setError((cause as ApiError).message || (de ? 'Firebase konnte nicht verbunden werden. Bitte versuche es erneut.' : 'Could not connect Firebase. Please try again.'));
    } finally {
      setUploading(false);
    }
  };

  const drop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDropActive(false);
    void pick(event.dataTransfer.files?.[0]);
  };

  return <Dialog className="firebase-max-dialog" open={open} onClose={closeDialog} fullWidth maxWidth="lg" aria-labelledby="firebase-max-title">
    <DialogTitle id="firebase-max-title" className="firebase-max-dialog-title">
      <div className="firebase-max-title-main"><span className="max-avatar"><Image src="/assets/agent-avatar-max-v4.webp" alt="Max" width={52} height={52} /></span><span><strong>{de ? 'Firebase mit Max verbinden' : 'Connect Firebase with Max'}</strong><small>{de ? 'PUSH-BENACHRICHTIGUNGEN · SICHERE VERBINDUNG' : 'PUSH NOTIFICATIONS · SECURE CONNECTION'}</small></span></div>
      <IconButton aria-label={de ? 'Firebase-Einrichtung schließen' : 'Close Firebase setup'} onClick={closeDialog}><CloseRounded /></IconButton>
    </DialogTitle>
    <DialogContent dividers className="firebase-max-dialog-content">
      <Typography className="firebase-guide-heading">{de ? 'So findest du deine Firebase-Service-Account-JSON' : 'How to find your Firebase Service Account JSON'}</Typography>
      <div className="firebase-guide-layout">
        <div className="firebase-guide-steps">
          <div className="firebase-guide-step"><span>1</span><div><strong>{de ? 'Firebase Console öffnen' : 'Open Firebase Console'}</strong><p>{de ? <>Öffne <a href="https://console.firebase.google.com" target="_blank" rel="noreferrer">console.firebase.google.com</a> und wähle dein Firebase-Projekt aus.</> : <>Go to <a href="https://console.firebase.google.com" target="_blank" rel="noreferrer">console.firebase.google.com</a> and select your Firebase project.</>}</p></div></div>
          <div className="firebase-guide-step"><span>2</span><div><strong>{de ? 'Projekteinstellungen öffnen' : 'Open Project Settings'}</strong><p>{de ? <>Klicke neben „Project Overview“ auf das Zahnrad und wähle <b>Project settings</b>.</> : <>Click the gear icon next to Project Overview and select <b>Project settings</b>.</>}</p></div></div>
          <div className="firebase-guide-step"><span>3</span><div><strong>{de ? 'Zu Service Accounts wechseln' : 'Go to Service Accounts'}</strong><p>{de ? <>Wähle oben den Tab <b>Service accounts</b> aus.</> : <>Select the <b>Service accounts</b> tab at the top.</>}</p></div></div>
          <div className="firebase-guide-step"><span>4</span><div><strong>{de ? 'JSON-Datei herunterladen' : 'Download your JSON file'}</strong><p>{de ? <>Wenn du bereits eine Firebase-Service-Account-JSON-Datei hast, kannst du sie verwenden. Andernfalls klicke auf <b>Generate new private key</b>, um eine Datei herunterzuladen.</> : <>If you already have a Firebase Service Account JSON file, you can use it. Otherwise, click <b>Generate new private key</b> to download one.</>}</p><div className="firebase-guide-note"><b>{de ? 'Keine Sorge:' : 'Don’t worry:'}</b> {de ? 'Das Erstellen eines neuen privaten Schlüssels macht vorhandene Schlüssel nicht ungültig und unterbricht deine aktuellen Firebase-Integrationen nicht.' : 'Generating a new private key won’t invalidate your existing keys or interrupt your current Firebase integrations.'}</div></div></div>
          <div className="firebase-guide-step"><span>5</span><div><strong>{de ? 'Datei in PixlPush hochladen' : 'Upload the file to PixlPush'}</strong><p>{de ? 'Kehre hierher zurück und lade deine Service-Account-JSON hoch, um dein Projekt sicher zu verbinden.' : 'Return here and upload your Service Account JSON file to securely connect your project.'}</p></div></div>
        </div>
        <div className="firebase-guide-gallery" aria-label="Firebase setup screenshots">
          <figure><span className="firebase-guide-image-number">1</span><Image src="/assets/firebase-guide-console-v2.png" alt="Firebase Console project selector" width={2172} height={724} /></figure>
          <figure><span className="firebase-guide-image-number">2</span><Image src="/assets/firebase-guide-settings-v2.png" alt="Firebase Project settings and Service accounts" width={2043} height={770} /></figure>
          <figure><span className="firebase-guide-image-number">3</span><Image src="/assets/firebase-guide-service-account-v2.png" alt="Firebase Generate new private key button" width={2172} height={724} /></figure>
        </div>
      </div>
      <div className="firebase-upload-panel">
        <div className="firebase-upload-panel-head"><div><strong>{de ? 'Firebase-Service-Account-JSON auswählen' : 'Choose your Firebase Service Account JSON'}</strong><span>{de ? 'Deine Datei wird vor dem Verbinden geprüft.' : 'Your file will be validated before connecting.'}</span></div><Chip size="small" label={de ? 'Sicherer Upload' : 'Secure upload'} /></div>
        <div className={`firebase-dropzone${dropActive ? ' is-active' : ''}${file ? ' has-file' : ''}`} onDragOver={(event) => { event.preventDefault(); setDropActive(true); }} onDragLeave={() => setDropActive(false)} onDrop={drop}>
          <CloudUploadRounded /><strong>{file ? file.name : (de ? 'Ziehe deine JSON-Datei hierher' : 'Drag and drop your JSON file here')}</strong><span>{file ? (de ? 'Bereit zur Prüfung dieses Service-Account-Schlüssels.' : 'Ready to validate this service-account key.') : (de ? 'oder wähle eine Datei von deinem Gerät' : 'or choose a file from your device')}</span><Button component="label" variant="outlined">{de ? 'Datei durchsuchen' : 'Browse file'}<input type="file" accept="application/json,.json" hidden onChange={(event) => void pick(event.target.files?.[0])} /></Button>
        </div>
        {file?.projectId && <Typography className="firebase-file-meta">{de ? 'Firebase-Projekt in dieser Datei' : 'Firebase project in this file'}: <b>{file.projectId}</b></Typography>}
        {file?.adminKey && <Alert severity="warning">{de ? 'Dies ist der standardmäßige Firebase-Administratorschlüssel. Er funktioniert, aber ein auf das Push-Senden beschränkter Schlüssel ist sicherer.' : 'This is Firebase’s default Admin key. It works, but a key limited to push sending is safer.'}</Alert>}
        {firebaseProjectChange && <TextField label={de ? `Gib „${file?.projectId}“ zur Bestätigung ein` : `Type "${file?.projectId}" to confirm`} value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="off" fullWidth />}
        {error && <Alert severity="error">{error}</Alert>}
        <Alert severity="info" icon={<LockRounded />}>{de ? 'Dein privater Schlüssel ist vertraulich. Die Zugangsdaten werden verschlüsselt und ausschließlich im PixlPush-Backend gespeichert. Sie werden niemals im Browser-Speicher abgelegt.' : 'Your private key is sensitive. Credentials are encrypted and stored only in the PixlPush backend. They are never saved in browser storage.'}</Alert>
      </div>
    </DialogContent>
    <DialogActions className="firebase-max-dialog-actions"><Button href="https://console.firebase.google.com" target="_blank" startIcon={<OpenInNewRounded />}>{de ? 'Firebase Console öffnen' : 'Open Firebase Console'}</Button><Button variant="contained" disabled={!file?.projectId || uploading || (firebaseProjectChange && confirm.trim() !== file?.projectId)} onClick={() => void upload()}>{uploading ? (de ? 'Wird geprüft …' : 'Validating…') : (de ? 'Prüfen und verbinden' : 'Validate & connect')}</Button></DialogActions>
  </Dialog>;
}
