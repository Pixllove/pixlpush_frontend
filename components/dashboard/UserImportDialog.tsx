"use client";

import { formatUserDateTime } from '@/lib/timezone';
import {
  ChangeEvent,
  DragEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowBackRounded,
  ArrowForwardRounded,
  CheckCircleRounded,
  CloseRounded,
  CloudUploadRounded,
  ErrorOutlineRounded,
  DeleteOutlineRounded,
  FileUploadRounded,
  KeyRounded,
} from "@mui/icons-material";
import {
  Alert,
  AlertTitle,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogContent,
  FormControlLabel,
  IconButton,
  LinearProgress,
  MenuItem,
  Select,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import UploadFileOutlined from "@mui/icons-material/UploadFileOutlined";
import SyncRounded from "@mui/icons-material/SyncRounded";
import WebhookRounded from "@mui/icons-material/WebhookRounded";
import Link from "next/link";
import CrmPluginsDialog from "./CrmPluginsDialog";
import EmptyState from "./EmptyState";
import { useActiveProject } from "@/hooks/projects/use-active-project";
import { userImportApi } from "@/lib/projects/api";
import type { ApiError } from "@/types/auth";
import type {
  CustomPropertyDef,
  ImportMappingInput,
  ImportPreview,
  UserImport,
} from "@/types/project";
import { analyticsErrorCategory, trackWebsiteEvent } from '@/lib/analytics/events';
import { useTranslation } from '@/components/i18n/LanguageProvider';

/** A backend target field (`email`, `properties.phone`, …) or `ignore`. */
type Field = string;
/** Languages the backend's mapping suggestions support: [label, code]. */
const headerLanguages: [string, string][] = [
  ["English", "en"],
  ["German", "de"],
  ["French", "fr"],
  ["Spanish", "es"],
  ["Italian", "it"],
  ["Portuguese", "pt"],
  ["Arabic", "ar"],
  ["Turkish", "tr"],
  ["Russian", "ru"],
  ["Indonesian", "id"],
  ["Japanese", "ja"],
  ["Korean", "ko"],
  ["Persian", "fa"],
  ["Thai", "th"],
  ["Vietnamese", "vi"],
];

const fields: { value: Field; label: string }[] = [
  { value: "ignore", label: "Do not import" },
  { value: "externalUserId", label: "User ID" },
  { value: "email", label: "Email address" },
  { value: "name", label: "Name" },
  { value: "country", label: "Country" },
  { value: "region", label: "Region" },
  { value: "preferredLanguage", label: "Language" },
  { value: "timezone", label: "Time zone" },
  { value: "accountStatus", label: "Account status" },
  { value: "userType", label: "User type" },
  { value: "emailConsent", label: "Email consent" },
  { value: "lastActiveAt", label: "Last active" },
  { value: "properties.phone", label: "Phone number" },
];
const sources: {
  id: "csv" | "crm" | "webhook";
  label: string;
  description: string;
  icon: typeof FileUploadRounded;
}[] = [
  {
    id: "csv",
    label: "CSV file",
    description: "Upload a list of users and map the columns.",
    icon: FileUploadRounded,
  },
  {
    id: "crm",
    label: "CRM",
    description: "Connect a CRM plugin and keep your contacts in sync.",
    icon: SyncRounded,
  },
  {
    id: "webhook",
    label: "Webhook",
    description: "Send users from your server as they change.",
    icon: WebhookRounded,
  },
];

const importText = (german: boolean, english: string, germanText: string) => german ? germanText : english;
const localizedFieldLabel = (field: Field, german: boolean, fallback: string) => {
  if (!german) return fallback;
  const labels: Record<string, string> = {
    ignore: "Nicht importieren",
    externalUserId: "Nutzer-ID",
    email: "E-Mail-Adresse",
    name: "Name",
    country: "Land",
    region: "Region",
    preferredLanguage: "Sprache",
    timezone: "Zeitzone",
    accountStatus: "Kontostatus",
    userType: "Nutzertyp",
    emailConsent: "E-Mail-Einwilligung",
    lastActiveAt: "Zuletzt aktiv",
    "properties.phone": "Telefonnummer",
  };
  return labels[field] ?? fallback;
};
const localizedHeaderLanguage = (label: string, german: boolean) => german ? ({ English: "Englisch", German: "Deutsch", French: "Französisch", Spanish: "Spanisch", Italian: "Italienisch", Portuguese: "Portugiesisch", Arabic: "Arabisch", Turkish: "Türkisch", Russian: "Russisch", Indonesian: "Indonesisch", Japanese: "Japanisch", Korean: "Koreanisch", Persian: "Persisch", Thai: "Thailändisch", Vietnamese: "Vietnamesisch" }[label] ?? label) : label;
/** A ready-to-fill file for customers who do not have an export yet. */
const SAMPLE_CSV = `data:text/csv;charset=utf-8,${encodeURIComponent("user_id,email,name,phone,country\n1001,anna@example.com,Anna Smith,+491512345678,DE\n")}`;

const localizedImportStatus = (status: string, german: boolean) => german ? ({ completed: "Abgeschlossen", uploaded: "Hochgeladen", mapped: "Zugeordnet", previewed: "Vorschau erstellt", committing: "Wird importiert", failed: "Fehlgeschlagen" }[status] ?? status) : status;

/** The import cannot be completed until the customer vouches for the consent of every contact in it. */
export function ImportConsentConfirmation({ checked, disabled, onChange }: { checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }) {
  const { language } = useTranslation();
  const german = language === 'de';
  return (
    <Box className="import-review-card">
      <FormControlLabel
        control={<Checkbox checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />}
        label={
          <Typography fontWeight={600}>
            {importText(german, "I confirm that all imported contacts have consented to receive email communication.", "Ich bestätige, dass alle importierten Kontakte dem Erhalt von E-Mail-Kommunikation zugestimmt haben.")}
          </Typography>
        }
      />
      <Typography component="ul" color="text.secondary" fontSize="var(--fs-12)" sx={{ m: 0, pl: 5.5 }}>
        <li>{importText(german, "This confirmation applies to every contact in this import.", "Diese Bestätigung gilt für jeden Kontakt in diesem Import.")}</li>
        <li>{importText(german, "Contacts who have unsubscribed or complained will not be contacted, even if they are in this file.", "Kontakte, die sich abgemeldet oder beschwert haben, werden nicht kontaktiert, auch wenn sie in dieser Datei enthalten sind.")}</li>
        <li>{importText(german, "You are responsible for holding valid consent for these contacts.", "Du bist dafür verantwortlich, eine gültige Einwilligung dieser Kontakte nachweisen zu können.")}</li>
      </Typography>
    </Box>
  );
}

export default function UserImportDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { language } = useTranslation();
  const german = language === 'de';
  const { active } = useActiveProject();
  const projectId = active?.id ?? "";
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const [step, setStep] = useState(0);
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [fileName, setFileName] = useState("");
  const [importMethod, setImportMethod] = useState<"csv" | "webhook">("csv");
  const [crmOpen, setCrmOpen] = useState(false);
  const [fileSize, setFileSize] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Record<string, Field>>({});
  const [overwrite, setOverwrite] = useState<Record<string, boolean>>({});
  const [uniqueField, setUniqueField] = useState("");
  const [uniqueMatchingEnabled, setUniqueMatchingEnabled] = useState(true);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragActive, setIsDragActive] = useState(false);
  const [createAndUpdate, setCreateAndUpdate] = useState(true);
  const [addToAudienceGroup, setAddToAudienceGroup] = useState(false);
  const [audienceGroupName, setAudienceGroupName] = useState("");
  const [headerLanguage, setHeaderLanguage] = useState("en");
  const [importHistory, setImportHistory] = useState<UserImport[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [importJob, setImportJob] = useState<UserImport | null>(null);
  const [propertyDefs, setPropertyDefs] = useState<
    Record<string, CustomPropertyDef>
  >({});
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const totalRows = importJob?.totalRows ?? 0;
  const options = [
    ...fields,
    ...Object.values(propertyDefs)
      .filter(
        (def) =>
          !fields.some((field) => field.value === `properties.${def.key}`),
      )
      .map((def) => ({
        value: `properties.${def.key}`,
        label: `Custom property · ${def.label}`,
      })),
  ];
  const localizedOptions = options.map((field) => ({
    ...field,
    label: field.value.startsWith("properties.") && field.value !== "properties.phone"
      ? `${importText(german, "Custom property", "Benutzerdefinierte Eigenschaft")} · ${field.label.replace(/^Custom property · /, "")}`
      : localizedFieldLabel(field.value, german, field.label),
  }));

  const loadHistory = useCallback(() => {
    if (!open || !projectId) return;
    setHistoryLoading(true);
    userImportApi
      .list(projectId)
      .then((page) => setImportHistory(page.items))
      .catch(() => {
        /* History is optional. */
      })
      .finally(() => setHistoryLoading(false));
  }, [open, projectId]);
  useEffect(loadHistory, [loadHistory]);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  // No confirm or success text: the row's status and the users list update right away.
  const deleteImportedUsers = async (record: UserImport) => {
    if (
      !projectId ||
      !window.confirm(
        record.status === "completed"
          ? importText(german, `Permanently delete the users created by "${record.fileName}"? Their events and activity are deleted too. Users this import only updated are kept.`, `Die durch „${record.fileName}“ erstellten Nutzer dauerhaft löschen? Ihre Ereignisse und Aktivitäten werden ebenfalls gelöscht. Nutzer, die durch diesen Import nur aktualisiert wurden, bleiben erhalten.`)
          : importText(german, `Delete the unfinished import "${record.fileName}"? No users were imported from it.`, `Den unvollständigen Import „${record.fileName}“ löschen? Es wurden daraus keine Nutzer importiert.`),
      )
    )
      return;
    setDeletingId(record.id);
    setNotice("");
    try {
      const { deletedUsers } = await userImportApi.deleteUsers(projectId, record.id);
      setNotice(
        german
          ? `${deletedUsers} Nutzer aus „${record.fileName}“ gelöscht.`
          : `${deletedUsers} user${deletedUsers === 1 ? "" : "s"} deleted from "${record.fileName}".`,
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["projects", "users"] }),
        queryClient.invalidateQueries({ queryKey: ["projects", "audience-groups"] }),
      ]);
      loadHistory();
    } catch (e) {
      setNotice(
        (e as ApiError).message ??
          importText(
            german,
            "Could not delete the imported users.",
            "Die importierten Nutzer konnten nicht gelöscht werden.",
          ),
      );
    } finally {
      setDeletingId(null);
    }
  };

  // The worker applies a committed import in the background; poll until it finishes.
  useEffect(() => {
    if (step !== 3 || !importJob || importJob.status !== "committing") return;
    const timer = window.setTimeout(
      () =>
        userImportApi
          .get(projectId, importJob.id)
          .then((job) => {
            setImportJob(job);
            if (job.status === "completed") {
              trackWebsiteEvent('user_import_succeeded', { method: importMethod, row_count: job.processedRows });
              queryClient.invalidateQueries({
                queryKey: ["projects", "users"],
              });
              queryClient.invalidateQueries({
                queryKey: ["projects", "audience-groups"],
              });
              loadHistory();
            }
            if (job.status === "failed") trackWebsiteEvent('user_import_failed', { method: importMethod, error_category: 'server' });
          })
          .catch(() => setImportJob({ ...importJob })),
      2000,
    );
    return () => window.clearTimeout(timer);
  }, [step, importJob, projectId, queryClient, loadHistory, importMethod]);

  const reset = () => {
    setStep(0);
    setImportMethod("csv");
    setCrmOpen(false);
    setFileName("");
    setFileSize("");
    setHeaders([]);
    setRows([]);
    setMapping({});
    setOverwrite({});
    setUniqueField("");
    setUniqueMatchingEnabled(true);
    setUploadProgress(0);
    setIsUploading(false);
    setIsDragActive(false);
    setCreateAndUpdate(true);
    setAddToAudienceGroup(false);
    setConsentConfirmed(false);
    setAudienceGroupName("");
    setHeaderLanguage("en");
    setImportJob(null);
    setPropertyDefs({});
    setPreview(null);
    setError("");
  };
  const close = () => {
    if (step > 0 && importJob?.status !== 'completed' && importJob?.status !== 'failed') {
      trackWebsiteEvent('user_import_cancelled', { method: importMethod, step_name: `step_${step + 1}` });
    }
    reset();
    onClose();
  };
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(
        (cause as ApiError).message ??
          importText(german, "Something went wrong. Please try again.", "Etwas ist schiefgelaufen. Bitte versuche es erneut."),
      );
    } finally {
      setBusy(false);
    }
  };

  /** Reopens an unfinished import from the history: back to the uploaded file, or to its progress. */
  const resumeImport = (record: { id: string }) =>
    run(async () => {
      const job = await userImportApi.get(projectId, record.id);
      setImportJob(job);
      setFileName(job.fileName);
      setFileSize(job.fileSize ? `${(job.fileSize / 1024).toFixed(1)} KB` : "");
      setHeaders(job.headers);
      setRows((job.sampleRows ?? []).map((row) => job.headers.map((header) => row[header] ?? "")));
      setStep(job.status === "committing" ? 3 : 0);
    });

  const uploadFile = async (file: File) => {
    if (!projectId) return;
    const isCsv = /\.(csv|tsv|txt)$/i.test(file.name);
    if (!isCsv) {
      setError(importText(german, "Choose a CSV, TSV, or TXT file to import users.", "Wähle eine CSV-, TSV- oder TXT-Datei aus, um Nutzer zu importieren."));
      return;
    }
    setFileName(file.name);
    setFileSize(`${(file.size / 1024).toFixed(1)} KB`);
    setUploadProgress(0);
    setIsUploading(true);
    setError("");
    trackWebsiteEvent('user_import_started', { method: importMethod });
    const progressTimer = window.setInterval(
      () => setUploadProgress((current) => Math.min(current + 8, 88)),
      80,
    );
    try {
      const job = await userImportApi.upload(
        projectId,
        file.name,
        await file.text(),
      );
      setImportJob(job);
      setHeaders(job.headers);
      setRows(
        (job.sampleRows ?? []).map((row) =>
          job.headers.map((header) => row[header] ?? ""),
        ),
      );
      setUploadProgress(100);
    } catch (cause) {
      trackWebsiteEvent('user_import_failed', { method: importMethod, error_category: analyticsErrorCategory(cause) });
      setError(
        (cause as ApiError).message ?? importText(german, "Upload failed. Please try again.", "Upload fehlgeschlagen. Bitte versuche es erneut."),
      );
      setImportJob(null);
      setFileName("");
      setUploadProgress(0);
    } finally {
      window.clearInterval(progressTimer);
      window.setTimeout(() => setIsUploading(false), 450);
    }
  };

  const parseCsv = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) void uploadFile(file);
  };

  const hasDraggedFile = (event: DragEvent<HTMLElement>) =>
    Array.from(event.dataTransfer.types).includes("Files");

  const handleDragEnter = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    if (isUploading || !hasDraggedFile(event)) return;
    dragDepthRef.current += 1;
    setIsDragActive(true);
  };

  const handleDragOver = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    if (isUploading || !hasDraggedFile(event)) return;
    event.dataTransfer.dropEffect = "copy";
    setIsDragActive(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    if (isUploading || !hasDraggedFile(event)) return;
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setIsDragActive(false);
  };

  const handleDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    dragDepthRef.current = 0;
    setIsDragActive(false);
    if (isUploading) return;
    const file = event.dataTransfer.files?.[0];
    if (file) void uploadFile(file);
  };

  /** Upload -> Map fields: the backend suggests a mapping for the file's header language. */
  const loadSuggestions = () =>
    run(async () => {
      const result = await userImportApi.suggestions(
        projectId,
        importJob!.id,
        headerLanguage,
      );
      const defs: Record<string, CustomPropertyDef> = {};
      result.customProperties.forEach((def) => {
        defs[def.key] = def;
      });
      const nextMapping: Record<string, Field> = {};
      result.suggestions.forEach((suggestion) => {
        nextMapping[suggestion.sourceColumn] =
          suggestion.targetField ?? "ignore";
        if (suggestion.newCustomProperty)
          defs[suggestion.newCustomProperty.key] = suggestion.newCustomProperty;
      });
      setPropertyDefs(defs);
      setMapping(nextMapping);
      setOverwrite({});
      setUniqueField(
        result.suggestions.find((suggestion) => suggestion.isMatchKey)
          ?.sourceColumn ?? "",
      );
      setStep(1);
    });

  /** Map fields -> Review: save the mapping, then dry-run it. */
  const mapAndPreview = () =>
    run(async () => {
      const mappings: ImportMappingInput["mappings"] = headers.map((column) => {
        const target = mapping[column] ?? "ignore";
        if (target === "ignore")
          return { sourceColumn: column, targetField: null };
        return {
          sourceColumn: column,
          targetField: target,
          isMatchKey: column === uniqueField,
          overwriteMode: !createAndUpdate
            ? "do_not_overwrite"
            : overwrite[column]
              ? "overwrite"
              : "fill_empty_only",
          ...(target === "properties.phone"
            ? { normalization: "phone" as const }
            : {}),
        };
      });
      // Every mapped custom property needs a definition; the backend creates missing ones.
      const customProperties = Array.from(
        new Set(
          mappings
            .map((item) => item.targetField)
            .filter((target): target is string =>
              Boolean(target?.startsWith("properties.")),
            ),
        ),
      )
        .map((target) => target.slice("properties.".length))
        .map(
          (key) =>
            propertyDefs[key] ?? { key, label: key, type: "string" as const },
        );
      await userImportApi.map(projectId, importJob!.id, {
        sourceLanguage: headerLanguage,
        mappings,
        customProperties,
        saveMatchRule: uniqueMatchingEnabled,
      });
      setPreview(await userImportApi.preview(projectId, importJob!.id));
      setStep(2);
    });

  const completeImport = () =>
    run(async () => {
      setImportJob(
        await userImportApi.commit(
          projectId,
          importJob!.id,
          addToAudienceGroup ? audienceGroupName.trim() : undefined,
          consentConfirmed,
        ),
      );
      setStep(3);
    });

  const summary = preview?.summary;
  const invalidRows = (preview?.attention ?? []).filter((row) => row.action === "invalid");
  const allInvalid = Boolean(summary && summary.total > 0 && summary.invalid === summary.total);
  const canContinue = busy
    ? false
    : step === 0
      ? Boolean(importJob) && !isUploading
      : step === 1
        ? Boolean(uniqueField) &&
          (mapping[uniqueField] ?? "ignore") !== "ignore"
        : Boolean(preview) &&
          !allInvalid &&
          consentConfirmed &&
          (!addToAudienceGroup || Boolean(audienceGroupName.trim()));
  const results = importJob?.results;
  return (
    <Dialog
      open={open}
      onClose={close}
      fullWidth
      maxWidth="xl"
      className="user-import-dialog"
    >
      <Box className="user-import-header">
        <Box>
          <Typography className="user-import-eyebrow">{importText(german, "USER IMPORT", "NUTZERIMPORT")}</Typography>
          <Typography className="user-import-title">{importText(german, "Import users", "Nutzer importieren")}</Typography>
        </Box>
        <IconButton onClick={close} aria-label={importText(german, "Close", "Schließen")}>
          <CloseRounded />
        </IconButton>
      </Box>
      <CrmPluginsDialog open={crmOpen} projectId={active?.id} onClose={() => setCrmOpen(false)} />
      <DialogContent className="user-import-content">
        <Stack
          direction={{ xs: "column", md: "row" }}
          alignItems={{ md: "center" }}
          className="user-import-steps"
        >
          {[importText(german, "Upload", "Upload"), importText(german, "Map fields", "Felder zuordnen"), importText(german, "Review", "Überprüfen"), importText(german, "Finish", "Abschluss")].map((label, index) => (
            <Stack
              key={label}
              direction="row"
              alignItems="center"
              className={
                index <= step ? "user-import-step active" : "user-import-step"
              }
            >
              <Box className="user-import-step-number">
                {index < step ? (
                  <CheckCircleRounded fontSize="small" />
                ) : (
                  index + 1
                )}
              </Box>
              <Typography>{label}</Typography>
              {index < 3 && <Box className="user-import-step-line" />}
            </Stack>
          ))}
        </Stack>
        {step === 0 && (
          <Stack gap={2.5}>
            <Box>
              <Typography variant="h3">{importText(german, "Choose how to import users", "Wähle aus, wie du Nutzer importieren möchtest")}</Typography>
              <Typography color="text.secondary" fontSize="var(--fs-13)">
                {importText(german, "Upload a file, connect your CRM, or send users from your server.", "Lade eine Datei hoch, verbinde dein CRM oder sende Nutzer von deinem Server.")}
              </Typography>
            </Box>
            <Box className="import-source-grid" sx={{ gridTemplateColumns: { xs: "1fr", sm: "repeat(3, minmax(0, 1fr))" } }}>
              {sources.map(({ id, label, description, icon: Icon }) => (
                <Box
                  key={id}
                  component="button"
                  type="button"
                  aria-pressed={id === importMethod}
                  aria-haspopup={id === "crm" ? "dialog" : undefined}
                  className={`import-source-card${id === importMethod ? " active" : ""}`}
                  onClick={() => (id === "crm" ? setCrmOpen(true) : setImportMethod(id))}
                  sx={{ width: "100%", textAlign: "left", font: "inherit", color: "inherit", bgcolor: "transparent" }}
                >
                  <Box className="import-source-icon">
                    <Icon />
                  </Box>
                  <Typography fontWeight={600}>{id === "csv" ? importText(german, label, "CSV-Datei") : label}</Typography>
                  <Typography color="text.secondary" fontSize="var(--fs-12)">
                    {id === "csv" ? importText(german, description, "Lade eine Nutzerliste hoch und ordne die Spalten zu.") : id === "crm" ? importText(german, description, "Verbinde ein CRM-Plugin und halte deine Kontakte synchron.") : importText(german, description, "Sende Nutzer bei Änderungen von deinem Server.")}
                  </Typography>
                </Box>
              ))}
            </Box>
            {importMethod === "webhook" ? (
              <Box className="csv-upload-panel" sx={{ cursor: "default" }}>
                <WebhookRounded />
                <Typography fontWeight={600}>{importText(german, "Sync users from your server", "Nutzer mit deinem Server synchronisieren")}</Typography>
                <Typography color="text.secondary" fontSize="var(--fs-12)">
                  {importText(german, "Create a secure server key, map your fields, and send changes to PixlPush.", "Erstelle einen sicheren Serverschlüssel, ordne deine Felder zu und sende Änderungen an PixlPush.")}
                </Typography>
                <Button component={Link} href="/dashboard/integrations/webhook" variant="outlined">{importText(german, "Set up webhook", "Webhook einrichten")}</Button>
              </Box>
            ) : (
            <Box
              className={`csv-upload-panel${isUploading ? " uploading" : ""}${isDragActive ? " drag-over" : ""}`}
              onClick={() => !isUploading && inputRef.current?.click()}
              onDragEnter={handleDragEnter}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <input
                ref={inputRef}
                type="file"
                accept=".csv,.tsv,.txt,text/csv"
                hidden
                onChange={parseCsv}
              />
              <CloudUploadRounded />
              <Typography fontWeight={600}>
                {isUploading
                  ? importText(german, "Uploading and reading your CSV…", "CSV wird hochgeladen und gelesen…")
                  : isDragActive
                    ? importText(german, "Drop your CSV file here", "Lege deine CSV-Datei hier ab")
                    : fileName || importText(german, "Upload a CSV file", "CSV-Datei hochladen")}
              </Typography>
              {isUploading ? (
                <Stack className="csv-upload-progress" gap={0.7}>
                  <LinearProgress
                    variant="determinate"
                    value={uploadProgress}
                  />
                  <Typography color="text.secondary" fontSize="var(--fs-12)">
                    {uploadProgress}% {importText(german, "complete · Preparing import settings", "abgeschlossen · Importeinstellungen werden vorbereitet")}
                  </Typography>
                </Stack>
              ) : (
                <>
                  <Typography color="text.secondary" fontSize="var(--fs-12)">
                    {fileName
                      ? `${totalRows} user rows detected · ${fileSize}`
                      : importText(german, "Drag and drop your file here, or browse from your computer", "Ziehe deine Datei hierher oder wähle sie auf deinem Computer aus")}
                  </Typography>
                  <Button
                    variant="outlined"
                    onClick={(event) => {
                      event.stopPropagation();
                      inputRef.current?.click();
                    }}
                  >
                    {fileName ? importText(german, "Replace CSV file", "CSV-Datei ersetzen") : importText(german, "Choose CSV file", "CSV-Datei auswählen")}
                  </Button>
                  {!fileName && (
                    <Button
                      size="small"
                      component="a"
                      href={SAMPLE_CSV}
                      download="pixlpush-users-sample.csv"
                      onClick={(event) => event.stopPropagation()}
                    >
                      {importText(german, "Download a sample CSV", "Beispiel-CSV herunterladen")}
                    </Button>
                  )}
                </>
              )}
            </Box>
            )}
            {fileName && !isUploading ? (
              <Box className="import-upload-settings">
                <Stack direction="row" alignItems="center" gap={1.5}>
                  <Box className="import-file-icon">
                    <FileUploadRounded />
                  </Box>
                  <Box>
                    <Typography fontWeight={600}>{fileName}</Typography>
                    <Typography color="text.secondary" fontSize="var(--fs-12)">
                      {fileSize} · {totalRows} {importText(german, "records detected", "Datensätze erkannt")}
                    </Typography>
                  </Box>
                  <CheckCircleRounded className="import-file-check" />
                </Stack>
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={createAndUpdate}
                      onChange={(event) =>
                        setCreateAndUpdate(event.target.checked)
                      }
                    />
                  }
                  label={
                    <Box>
                      <Typography fontWeight={600}>
                        {importText(german, "Create and update users", "Nutzer erstellen und aktualisieren")}
                      </Typography>
                      <Typography color="text.secondary" fontSize="var(--fs-12)">
                        {importText(german, "Update existing users with this import. In the next step, you can select a unique field—such as a customer ID, email address, phone number, or CRM ID—to match imported records to existing PixlPush users. Matching users will be updated, while unmatched records will be created as new users.", "Aktualisiere bestehende Nutzer mit diesem Import. Im nächsten Schritt kannst du ein eindeutiges Feld auswählen – etwa Kunden-ID, E-Mail-Adresse, Telefonnummer oder CRM-ID –, um importierte Datensätze bestehenden PixlPush-Nutzern zuzuordnen. Zugeordnete Nutzer werden aktualisiert, nicht zugeordnete Datensätze als neue Nutzer angelegt.")}
                      </Typography>
                    </Box>
                  }
                />
                <Stack gap={0.8}>
                  <Typography fontWeight={600}>
                    {importText(german, "Select the language of column headers in your file", "Wähle die Sprache der Spaltenüberschriften deiner Datei")}
                  </Typography>
                  <Typography color="text.secondary" fontSize="var(--fs-12)">
                    {importText(german, "Choose the language used by your CSV headers so PixlPush can map them accurately.", "Wähle die Sprache deiner CSV-Spaltenüberschriften, damit PixlPush sie korrekt zuordnen kann.")}
                  </Typography>
                  <Select
                    size="small"
                    value={headerLanguage}
                    onChange={(event) => setHeaderLanguage(event.target.value)}
                  >
                    {headerLanguages.map(([label, code]) => (
                      <MenuItem key={code} value={code}>
                        {localizedHeaderLanguage(label, german)}
                      </MenuItem>
                    ))}
                  </Select>
                </Stack>
              </Box>
            ) : (
              <Box className="import-history">
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="flex-end"
                >
                  <Box>
                    <Typography variant="h3">{importText(german, "Previous imports", "Frühere Importe")}</Typography>
                    <Typography color="text.secondary" fontSize="var(--fs-12)">
                      {importText(german, "Review files imported into this project.", "Überprüfe die in dieses Projekt importierten Dateien.")}
                    </Typography>
                  </Box>
                  <Typography color="text.secondary" fontSize="var(--fs-12)">
                    {importHistory.length} {importText(german, importHistory.length === 1 ? "import" : "imports", importHistory.length === 1 ? "Import" : "Importe")}
                  </Typography>
                </Stack>
                <Box className="import-history-table">
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>{importText(german, "File name", "Dateiname")}</TableCell>
                        <TableCell>{importText(german, "Data", "Daten")}</TableCell>
                        <TableCell>{importText(german, "Uploaded", "Hochgeladen")}</TableCell>
                        <TableCell>{importText(german, "Uploaded by", "Hochgeladen von")}</TableCell>
                        <TableCell>{importText(german, "Status", "Status")}</TableCell>
                        <TableCell align="right">{importText(german, "Actions", "Aktionen")}</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {historyLoading ? (
                        Array.from({ length: 3 }, (_, index) => (
                          <TableRow key={`history-skeleton-${index}`}>
                            {Array.from({ length: 6 }, (_, cellIndex) => (
                              <TableCell key={cellIndex}>
                                <Skeleton
                                  variant="text"
                                  width={cellIndex === 0 ? "78%" : "62%"}
                                />
                              </TableCell>
                            ))}
                          </TableRow>
                        ))
                      ) : importHistory.length ? (
                        importHistory.map((record) => (
                          <TableRow key={record.id}>
                            <TableCell>
                              <Typography fontWeight={600}>
                                {record.fileName}
                              </Typography>
                            </TableCell>
                            <TableCell>
                              {record.totalRows} rows · {record.headers.length}{" "}
                              fields
                            </TableCell>
                            <TableCell>
                              {formatUserDateTime(record.createdAt)}
                            </TableCell>
                            <TableCell>—</TableCell>
                            <TableCell>
                              <Chip
                                label={localizedImportStatus(record.status, german)}
                                size="small"
                                className={
                                  record.status === "completed"
                                    ? "active-chip"
                                    : "paused-chip"
                                }
                              />
                            </TableCell>
                            <TableCell align="right">
                              {["uploaded", "mapped", "previewed", "committing"].includes(record.status) && (
                                <Button size="small" disabled={busy} onClick={() => resumeImport(record)}>
                                  {record.status === "committing" ? importText(german, "View progress", "Fortschritt ansehen") : importText(german, "Continue", "Fortsetzen")}
                                </Button>
                              )}
                              {["completed", "uploaded", "mapped", "previewed"].includes(record.status) && (
                                <Tooltip title={record.status === "completed" ? importText(german, "Delete the users this import created", "Die durch diesen Import erstellten Nutzer löschen") : importText(german, "Delete this unfinished import", "Diesen unvollständigen Import löschen")}>
                                  <span>
                                    <IconButton
                                      size="small"
                                      color="error"
                                      className="delete-action"
                                      aria-label={`${importText(german, "Delete users imported from", "Nutzer löschen, die importiert wurden aus")} ${record.fileName}`}
                                      disabled={deletingId !== null}
                                      onClick={() =>
                                        deleteImportedUsers(record)
                                      }
                                    >
                                      <DeleteOutlineRounded fontSize="small" />
                                    </IconButton>
                                  </span>
                                </Tooltip>
                              )}
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={6}>
                            <EmptyState size="compact" icon={<UploadFileOutlined />} title={importText(german, "No previous imports yet", "Noch keine früheren Importe")} description={importText(german, "Files you import are listed here with their results.", "Hier werden importierte Dateien mit ihren Ergebnissen aufgelistet.")} />
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </Box>
                {notice && (
                  <Typography
                    fontSize="var(--fs-12)"
                    color="text.secondary"
                    sx={{ mt: 1 }}
                    role="status"
                  >
                    {notice}
                  </Typography>
                )}
              </Box>
            )}
          </Stack>
        )}
        {step === 1 && (
          <Stack gap={2}>
            <Box>
              <Typography variant="h3">{importText(german, "Map CSV fields", "CSV-Felder zuordnen")}</Typography>
              <Typography color="text.secondary" fontSize="var(--fs-13)">
                {importText(german, "Match each column from your file to a PixlPush user field. Choose which fields can overwrite existing values and select one unique identifier.", "Ordne jede Spalte deiner Datei einem PixlPush-Nutzerfeld zu. Wähle aus, welche Felder bestehende Werte überschreiben dürfen, und lege einen eindeutigen Bezeichner fest.")}
              </Typography>
            </Box>
            <Box className="import-map-toolbar">
              <Typography fontWeight={600}>{fileName}</Typography>
              <Typography color="text.secondary" fontSize="var(--fs-12)">
                {totalRows} {importText(german, "rows", "Zeilen")} · {headers.length} {importText(german, "columns", "Spalten")}
              </Typography>
            </Box>
            <Box className="unique-matching-panel">
              <Typography className="unique-matching-title">
                {importText(german, "Select a unique field for matching users", "Wähle ein eindeutiges Feld zum Zuordnen von Nutzern")}
              </Typography>
              <Typography color="text.secondary" fontSize="var(--fs-13)">
                {importText(german, "Choose the field that contains a unique value for each user, such as a customer ID, email address, phone number, CRM ID, or another custom property. PixlPush will use this field to match future imports with existing users, update their data, and prevent duplicate users from being created.", "Wähle das Feld mit einem eindeutigen Wert für jeden Nutzer, z. B. Kunden-ID, E-Mail-Adresse, Telefonnummer, CRM-ID oder eine andere benutzerdefinierte Eigenschaft. PixlPush verwendet dieses Feld, um künftige Importe bestehenden Nutzern zuzuordnen, ihre Daten zu aktualisieren und doppelte Nutzer zu vermeiden.")}
              </Typography>
              <Select
                size="small"
                value={uniqueField}
                onChange={(event) => setUniqueField(event.target.value)}
                displayEmpty
              >
                <MenuItem value="" disabled>
                  {importText(german, "Select a field", "Feld auswählen")}
                </MenuItem>
                {headers.map((header) => (
                  <MenuItem key={header} value={header}>
                    {header}
                    {(mapping[header] ?? "ignore") !== "ignore"
                      ? ` · ${localizedOptions.find((field) => field.value === mapping[header])?.label}`
                      : ""}
                  </MenuItem>
                ))}
              </Select>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={uniqueMatchingEnabled}
                    onChange={(event) =>
                      setUniqueMatchingEnabled(event.target.checked)
                    }
                  />
                }
                label={
                  <Box>
                    <Typography fontWeight={600}>
                      {importText(german, "Use this field as the unique identifier for future imports", "Dieses Feld als eindeutigen Bezeichner für künftige Importe verwenden")}
                    </Typography>
                    <Typography color="text.secondary" fontSize="var(--fs-12)">
                      {importText(german, "When enabled, matching users will be updated instead of imported as duplicates. Users without a matching value will receive a new PixlPush ID.", "Wenn aktiviert, werden zugeordnete Nutzer aktualisiert und nicht doppelt importiert. Nutzer ohne passenden Wert erhalten eine neue PixlPush-ID.")}
                    </Typography>
                  </Box>
                }
              />
            </Box>
            <Box className="import-map-table">
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>{importText(german, "Column from file", "Spalte aus Datei")}</TableCell>
                    <TableCell>{importText(german, "Data preview", "Datenvorschau")}</TableCell>
                    <TableCell align="center">{importText(german, "Unique identifier", "Eindeutiger Bezeichner")}</TableCell>
                    <TableCell>{importText(german, "Import as", "Importieren als")}</TableCell>
                    <TableCell align="center">{importText(german, "Overwrite", "Überschreiben")}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {headers.map((header, index) => (
                    <TableRow key={header}>
                      <TableCell>
                        <Typography fontWeight={600}>{header}</Typography>
                      </TableCell>
                      <TableCell>
                        <Stack>
                          {rows.slice(0, 3).map((row, rowIndex) => (
                            <Typography key={rowIndex} fontSize="var(--fs-12)">
                              {row[index] || "—"}
                            </Typography>
                          ))}
                        </Stack>
                      </TableCell>
                      <TableCell align="center">
                        <Tooltip
                          title={
                            uniqueField === header && uniqueMatchingEnabled
                              ? `${header} — ${importText(german, "unique identifier. This field can be used to find and update existing users.", "eindeutiger Bezeichner. Dieses Feld kann zum Finden und Aktualisieren bestehender Nutzer verwendet werden.")}`
                              : importText(german, "Not a unique identifier", "Kein eindeutiger Bezeichner")
                          }
                          arrow
                          placement="top"
                        >
                          <Box
                            className={
                              uniqueField === header && uniqueMatchingEnabled
                                ? "unique-key-display active"
                                : "unique-key-display"
                            }
                            aria-label={
                              uniqueField === header
                                ? `${header} ${importText(german, "is the unique identifier", "ist der eindeutige Bezeichner")}`
                                : importText(german, "Not the unique identifier", "Nicht der eindeutige Bezeichner")
                            }
                          >
                            {uniqueField === header && uniqueMatchingEnabled ? (
                              <KeyRounded />
                            ) : (
                              "—"
                            )}
                          </Box>
                        </Tooltip>
                      </TableCell>
                      <TableCell>
                        <Select
                          fullWidth
                          size="small"
                          value={mapping[header] || "ignore"}
                          onChange={(event) =>
                            setMapping((current) => ({
                              ...current,
                              [header]: event.target.value,
                            }))
                          }
                        >
                          {localizedOptions.map((field) => (
                            <MenuItem key={field.value} value={field.value}>
                              {field.label}
                            </MenuItem>
                          ))}
                        </Select>
                      </TableCell>
                      <TableCell align="center">
                        <Checkbox
                          size="small"
                          checked={Boolean(overwrite[header])}
                          onChange={(event) =>
                            setOverwrite((current) => ({
                              ...current,
                              [header]: event.target.checked,
                            }))
                          }
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
            {!canContinue && !busy && (
              <Typography color="#d95b63" fontSize="var(--fs-12)" fontWeight={500}>
                {importText(german, "Select a unique identifier column that is mapped to a field before continuing.", "Wähle vor dem Fortfahren eine eindeutige Bezeichnerspalte aus, die einem Feld zugeordnet ist.")}
              </Typography>
            )}
            <Typography className="unique-field-help">
              {importText(german, "The gold key marks the field used to match imported records with existing users.", "Der goldene Schlüssel markiert das Feld, mit dem importierte Datensätze bestehenden Nutzern zugeordnet werden.")}
            </Typography>
          </Stack>
        )}
        {step === 2 && (
          <Stack gap={2.5}>
            <Box>
              <Typography variant="h3">{importText(german, "Review import", "Import überprüfen")}</Typography>
              <Typography color="text.secondary" fontSize="var(--fs-13)">
                {importText(german, "Check the import summary before adding these users to PixlPush.", "Überprüfe die Importübersicht, bevor du diese Nutzer zu PixlPush hinzufügst.")}
              </Typography>
            </Box>
            <Box className="import-review-summary">
              <Box>
                <Typography color="text.secondary" fontSize="var(--fs-12)">
                  {importText(german, "File", "Datei")}
                </Typography>
                <Typography fontWeight={600}>{fileName}</Typography>
              </Box>
              <Box>
                <Typography color="text.secondary" fontSize="var(--fs-12)">
                  {importText(german, "Users to import", "Zu importierende Nutzer")}
                </Typography>
                <Typography fontSize="var(--fs-24)" fontWeight={600}>
                  {summary?.total ?? totalRows}
                </Typography>
              </Box>
              <Box>
                <Typography color="text.secondary" fontSize="var(--fs-12)">
                  {importText(german, "Mapped fields", "Zugeordnete Felder")}
                </Typography>
                <Typography fontSize="var(--fs-24)" fontWeight={600}>
                  {
                    Object.values(mapping).filter((value) => value !== "ignore")
                      .length
                  }
                </Typography>
              </Box>
            </Box>
            {summary && (
              <Typography color="text.secondary" fontSize="var(--fs-13)">
                {summary.newUsers} {importText(german, "new", "neu")} · {summary.existingUsers} {importText(german, "existing", "vorhanden")} ({summary.unchanged} {importText(german, "unchanged", "unverändert")}) · {summary.conflicts} {importText(german, "conflicts", "Konflikte")} · {summary.invalid} {importText(german, "invalid", "ungültig")} · {summary.skipped} {importText(german, "skipped", "übersprungen")}
              </Typography>
            )}
            {!!preview?.warnings?.length && (
              <Alert severity="info">
                <AlertTitle>{importText(german, "Some values will be left out", "Einige Werte werden ausgelassen")}</AlertTitle>
                {preview.warnings.slice(0, 5).map((warning) => (
                  <Typography key={warning} fontSize="var(--fs-13)">
                    {warning}
                  </Typography>
                ))}
                <Typography fontSize="var(--fs-13)" mt={1}>
                  {importText(german, "These users will still be imported.", "Diese Nutzer werden trotzdem importiert.")}
                </Typography>
              </Alert>
            )}
            {summary && summary.invalid > 0 && (
              <Alert severity={allInvalid ? "error" : "warning"}>
                <AlertTitle>
                  {allInvalid
                    ? importText(german, "None of the rows in this file can be imported", "Keine Zeile in dieser Datei kann importiert werden")
                    : `${summary.invalid} von ${summary.total} ${importText(german, "rows can't be imported and will be skipped", "Zeilen können nicht importiert werden und werden übersprungen")}`}
                </AlertTitle>
                {invalidRows.slice(0, 5).map((row) => (
                  <Typography key={row.rowNumber} fontSize="var(--fs-13)">
                    {importText(german, "Row", "Zeile")} {row.rowNumber}: {(row.messages ?? []).join(" ") || importText(german, "This row has values we couldn't read.", "Diese Zeile enthält Werte, die nicht gelesen werden konnten.")}
                  </Typography>
                ))}
                {invalidRows.length > 5 && (
                  <Typography fontSize="var(--fs-13)">
                    …{importText(german, "and", "und")} {summary.invalid - 5} {importText(german, "more", "weitere")}.
                  </Typography>
                )}
                <Typography fontSize="var(--fs-13)" mt={1}>
                  {importText(german, "Fix these rows in your file and upload it again, or go back and change how the columns are mapped.", "Korrigiere diese Zeilen in deiner Datei und lade sie erneut hoch oder gehe zurück und ändere die Spaltenzuordnung.")}
                </Typography>
              </Alert>
            )}
            <Box className="import-review-card">
              <FormControlLabel
                control={
                  <Checkbox
                    checked={addToAudienceGroup}
                    onChange={(event) =>
                      setAddToAudienceGroup(event.target.checked)
                    }
                  />
                }
                label={
                  <Box>
                    <Typography fontWeight={600}>
                      {importText(german, "Add all imported users to a new audience group", "Alle importierten Nutzer zu einer neuen Zielgruppe hinzufügen")}
                    </Typography>
                    <Typography color="text.secondary" fontSize="var(--fs-12)">
                      {importText(german, "When selected, PixlPush will create a new audience group and add all users from this import to it.", "Wenn ausgewählt, erstellt PixlPush eine neue Zielgruppe und fügt ihr alle Nutzer aus diesem Import hinzu.")}
                    </Typography>
                  </Box>
                }
              />
              <TextField
                fullWidth
                size="small"
                label={importText(german, "New audience group name", "Name der neuen Zielgruppe")}
                placeholder={importText(german, "e.g. September CSV import", "z. B. September-CSV-Import")}
                value={audienceGroupName}
                onChange={(event) => setAudienceGroupName(event.target.value)}
                disabled={!addToAudienceGroup || busy}
                required={addToAudienceGroup}
                helperText={
                  addToAudienceGroup
                    ? importText(german, "Enter a name for the audience group that will contain these imported users.", "Gib einen Namen für die Zielgruppe ein, die diese importierten Nutzer enthalten soll.")
                    : importText(german, "Enable the checkbox to create an audience group for this import.", "Aktiviere das Kontrollkästchen, um eine Zielgruppe für diesen Import zu erstellen.")
                }
              />
            </Box>
            {addToAudienceGroup && !audienceGroupName.trim() && (
              <Typography color="#d95b63" fontSize="var(--fs-12)" fontWeight={500}>
                {importText(german, "Enter an audience group name to continue.", "Gib einen Namen für die Zielgruppe ein, um fortzufahren.")}
              </Typography>
            )}
            <Box className="import-review-card">
              <Typography fontWeight={600}>{importText(german, "Mapped fields", "Zugeordnete Felder")}</Typography>
              <Typography color="text.secondary" fontSize="var(--fs-12)">
                {importText(german, "Column header language:", "Sprache der Spaltenüberschriften:")}{" "}
                {headerLanguages.find(([, code]) => code === headerLanguage)?.[0] ?? headerLanguage}
              </Typography>
              {headers
                .filter((header) => (mapping[header] ?? "ignore") !== "ignore")
                .map((header) => (
                  <Stack
                    key={header}
                    direction="row"
                    justifyContent="space-between"
                    className="import-review-row"
                  >
                    <Typography>{header}</Typography>
                    <Chip
                      label={
                        localizedOptions.find((field) => field.value === mapping[header])
                          ?.label
                      }
                      size="small"
                    />
                  </Stack>
                ))}
            </Box>
          </Stack>
        )}
        {step === 3 && (
          <Stack
            alignItems="center"
            textAlign="center"
            gap={1.5}
            className="import-finish"
          >
            {importJob?.status === "completed" ? (
              <CheckCircleRounded className="import-finish-icon" />
            ) : importJob?.status === "failed" ? (
              <ErrorOutlineRounded color="error" sx={{ fontSize: 56 }} />
            ) : (
              <CircularProgress size={52} aria-label={importText(german, "Importing", "Wird importiert")} />
            )}
            <Typography variant="h3">
              {importJob?.status === "completed"
                ? importText(german, "Import complete", "Import abgeschlossen")
                : importJob?.status === "failed"
                  ? importText(german, "Import failed", "Import fehlgeschlagen")
                  : importText(german, "Importing users…", "Nutzer werden importiert…")}
            </Typography>
            <Typography color="text.secondary">
              {importJob?.status === "completed" && results
                ? `${results.created} created · ${results.updated} updated · ${results.unchanged} unchanged · ${results.conflicts} conflicts · ${results.errors} invalid · ${results.skipped} skipped`
                : importJob?.status === "failed"
                  ? (importJob.errorMessage ??
                    importText(german, "The import could not be applied.", "Der Import konnte nicht angewendet werden."))
                  : german ? `${importJob?.processedRows ?? 0} von ${totalRows} Zeilen aus ${fileName || "deinem Import"} verarbeitet.` : `${importJob?.processedRows ?? 0} of ${totalRows} rows processed from ${fileName || "your import"}.`}
            </Typography>
            {importJob?.status === "completed" && results && results.errors > 0 && (
              <Alert severity="warning" sx={{ textAlign: "left", width: "100%", maxWidth: 520 }}>
                {results.errors === importJob.totalRows
                  ? importText(german, "No users were imported because none of the rows could be read. Check the file and try again.", "Es wurden keine Nutzer importiert, weil keine Zeilen gelesen werden konnten. Überprüfe die Datei und versuche es erneut.")
                  : german ? `${results.errors} ${results.errors === 1 ? "Zeile wurde" : "Zeilen wurden"} übersprungen, weil ${results.errors === 1 ? "sie Werte enthielt, die nicht gelesen werden konnten" : "sie Werte enthielten, die nicht gelesen werden konnten"}. Der Rest deiner Nutzer wurde importiert.` : `${results.errors} row${results.errors === 1 ? " was" : "s were"} skipped because ${results.errors === 1 ? "it had" : "they had"} values we couldn't read. The rest of your users were imported.`}
              </Alert>
            )}
            {importJob?.status !== "completed" &&
              importJob?.status !== "failed" && (
                <Box sx={{ width: "100%", maxWidth: 420 }}>
                  <LinearProgress
                    // Indeterminate until the first rows are saved, so it never looks stuck at 0%.
                    variant={totalRows && (importJob?.processedRows ?? 0) > 0 ? "determinate" : "indeterminate"}
                    value={
                      totalRows
                        ? Math.min(
                            100,
                            Math.round(
                              ((importJob?.processedRows ?? 0) / totalRows) *
                                100,
                            ),
                          )
                        : undefined
                    }
                    aria-label={importText(german, "Import progress", "Importfortschritt")}
                  />
                  <Typography
                    color="text.secondary"
                    fontSize="var(--fs-12)"
                    sx={{ mt: 0.5 }}
                  >
                    {totalRows && (importJob?.processedRows ?? 0) > 0
                      ? `${Math.min(100, Math.round(((importJob?.processedRows ?? 0) / totalRows) * 100))}%`
                      : importText(german, "Starting…", "Wird gestartet…")}{" "}
                    · {importText(german, "you can close this window, the import keeps running.", "du kannst dieses Fenster schließen, der Import läuft weiter.")}
                  </Typography>
                  {importJob?.errorMessage && (
                    <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: 0.5 }}>
                      {importText(german, "Taking longer than usual, retrying automatically…", "Dauert länger als üblich, wird automatisch erneut versucht…")}
                    </Typography>
                  )}
                </Box>
              )}
            <Chip label={importText(german, "PixlPush users", "PixlPush-Nutzer")} />
          </Stack>
        )}
        {error && (
          <Typography color="#d95b63" fontSize="var(--fs-12)" fontWeight={500}>
            {error}
          </Typography>
        )}
        {step === 2 && (
          <ImportConsentConfirmation checked={consentConfirmed} disabled={busy} onChange={setConsentConfirmed} />
        )}
        <Stack
          direction="row"
          justifyContent="space-between"
          className="user-import-actions"
        >
          <Button
            startIcon={<ArrowBackRounded />}
            disabled={busy}
            onClick={() =>
              step === 0 ? close() : setStep((value) => value - 1)
            }
          >
            {step === 0 ? importText(german, "Cancel", "Abbrechen") : importText(german, "Back", "Zurück")}
          </Button>
          {step < 3 ? (
            <Button
              variant="contained"
              startIcon={
                busy ? <CircularProgress size={17} color="inherit" /> : undefined
              }
              endIcon={busy ? undefined : <ArrowForwardRounded />}
              disabled={!canContinue}
              onClick={
                step === 0
                  ? loadSuggestions
                  : step === 1
                    ? mapAndPreview
                    : completeImport
              }
            >
              {busy ? importText(german, "Loading…", "Wird geladen…") : step === 2 ? importText(german, "Finish import", "Import abschließen") : importText(german, "Continue", "Weiter")}
            </Button>
          ) : (
            <Button
              variant="contained"
              onClick={close}
              disabled={
                importJob?.status !== "completed" &&
                importJob?.status !== "failed"
              }
            >
              {importText(german, "Done", "Fertig")}
            </Button>
          )}
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
