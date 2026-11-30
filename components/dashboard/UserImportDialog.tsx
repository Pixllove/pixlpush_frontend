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

/** The import cannot be completed until the customer vouches for the consent of every contact in it. */
export function ImportConsentConfirmation({ checked, disabled, onChange }: { checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }) {
  return (
    <Box className="import-review-card">
      <FormControlLabel
        control={<Checkbox checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />}
        label={
          <Typography fontWeight={600}>
            I confirm that all imported contacts have consented to receive email communication.
          </Typography>
        }
      />
      <Typography component="ul" color="text.secondary" fontSize="var(--fs-12)" sx={{ m: 0, pl: 5.5 }}>
        <li>This confirmation applies to every contact in this import.</li>
        <li>Contacts who have unsubscribed or complained will not be contacted, even if they are in this file.</li>
        <li>You are responsible for holding valid consent for these contacts.</li>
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
  const deleteImportedUsers = async (record: UserImport) => {
    if (
      !projectId ||
      !window.confirm(
        record.status === "completed"
          ? `Permanently delete the users created by "${record.fileName}"? Their events and activity are deleted too. Users this import only updated are kept.`
          : `Delete the unfinished import "${record.fileName}"? No users were imported from it.`,
      )
    )
      return;
    setDeletingId(record.id);
    setNotice("");
    try {
      const { deletedUsers } = await userImportApi.deleteUsers(
        projectId,
        record.id,
      );
      setNotice(
        `${deletedUsers} user${deletedUsers === 1 ? "" : "s"} deleted from "${record.fileName}".`,
      );
      queryClient.invalidateQueries({ queryKey: ["projects", "users"] });
      loadHistory();
    } catch (e) {
      setNotice(
        (e as ApiError).message ?? "Could not delete the imported users.",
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
  }, [step, importJob, projectId, queryClient, loadHistory]);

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
          "Something went wrong. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const uploadFile = async (file: File) => {
    if (!projectId) return;
    const isCsv = /\.(csv|tsv|txt)$/i.test(file.name);
    if (!isCsv) {
      setError("Choose a CSV, TSV, or TXT file to import users.");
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
        (cause as ApiError).message ?? "Upload failed. Please try again.",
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
          <Typography className="user-import-eyebrow">USER IMPORT</Typography>
          <Typography className="user-import-title">Import users</Typography>
        </Box>
        <IconButton onClick={close} aria-label="Close">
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
          {["Upload", "Map fields", "Review", "Finish"].map((label, index) => (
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
              <Typography variant="h3">Choose how to import users</Typography>
              <Typography color="text.secondary" fontSize="var(--fs-13)">
                Upload a file, connect your CRM, or send users from your server.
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
                  <Typography fontWeight={600}>{label}</Typography>
                  <Typography color="text.secondary" fontSize="var(--fs-12)">
                    {description}
                  </Typography>
                </Box>
              ))}
            </Box>
            {importMethod === "webhook" ? (
              <Box className="csv-upload-panel" sx={{ cursor: "default" }}>
                <WebhookRounded />
                <Typography fontWeight={600}>Sync users from your server</Typography>
                <Typography color="text.secondary" fontSize="var(--fs-12)">
                  Create a secure server key, map your fields, and send changes to PixlPush.
                </Typography>
                <Button component={Link} href="/dashboard/integrations/webhook" variant="outlined">Set up webhook</Button>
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
                  ? "Uploading and reading your CSV…"
                  : isDragActive
                    ? "Drop your CSV file here"
                    : fileName || "Upload a CSV file"}
              </Typography>
              {isUploading ? (
                <Stack className="csv-upload-progress" gap={0.7}>
                  <LinearProgress
                    variant="determinate"
                    value={uploadProgress}
                  />
                  <Typography color="text.secondary" fontSize="var(--fs-12)">
                    {uploadProgress}% complete · Preparing import settings
                  </Typography>
                </Stack>
              ) : (
                <>
                  <Typography color="text.secondary" fontSize="var(--fs-12)">
                    {fileName
                      ? `${totalRows} user rows detected · ${fileSize}`
                      : "Drag and drop your file here, or browse from your computer"}
                  </Typography>
                  <Button
                    variant="outlined"
                    onClick={(event) => {
                      event.stopPropagation();
                      inputRef.current?.click();
                    }}
                  >
                    {fileName ? "Replace CSV file" : "Choose CSV file"}
                  </Button>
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
                      {fileSize} · {totalRows} records detected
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
                        Create and update users
                      </Typography>
                      <Typography color="text.secondary" fontSize="var(--fs-12)">
                        Update existing users with this import. In the next
                        step, you can select a unique field—such as a customer
                        ID, email address, phone number, or CRM ID—to match
                        imported records to existing PixlPush users. Matching
                        users will be updated, while unmatched records will be
                        created as new users.
                      </Typography>
                    </Box>
                  }
                />
                <Stack gap={0.8}>
                  <Typography fontWeight={600}>
                    Select the language of column headers in your file
                  </Typography>
                  <Typography color="text.secondary" fontSize="var(--fs-12)">
                    Choose the language used by your CSV headers so PixlPush can
                    map them accurately.
                  </Typography>
                  <Select
                    size="small"
                    value={headerLanguage}
                    onChange={(event) => setHeaderLanguage(event.target.value)}
                  >
                    {headerLanguages.map(([label, code]) => (
                      <MenuItem key={code} value={code}>
                        {label}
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
                    <Typography variant="h3">Previous imports</Typography>
                    <Typography color="text.secondary" fontSize="var(--fs-12)">
                      Review files imported into this project.
                    </Typography>
                  </Box>
                  <Typography color="text.secondary" fontSize="var(--fs-12)">
                    {importHistory.length} import
                    {importHistory.length === 1 ? "" : "s"}
                  </Typography>
                </Stack>
                <Box className="import-history-table">
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>File name</TableCell>
                        <TableCell>Data</TableCell>
                        <TableCell>Uploaded</TableCell>
                        <TableCell>Uploaded by</TableCell>
                        <TableCell>Status</TableCell>
                        <TableCell align="right">Actions</TableCell>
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
                                label={record.status}
                                size="small"
                                className={
                                  record.status === "completed"
                                    ? "active-chip"
                                    : "paused-chip"
                                }
                              />
                            </TableCell>
                            <TableCell align="right">
                              {["completed", "uploaded", "mapped", "previewed"].includes(record.status) && (
                                <Tooltip title={record.status === "completed" ? "Delete the users this import created" : "Delete this unfinished import"}>
                                  <span>
                                    <IconButton
                                      size="small"
                                      color="error"
                                      className="delete-action"
                                      aria-label={`Delete users imported from ${record.fileName}`}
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
                            <EmptyState size="compact" icon={<UploadFileOutlined />} title="No previous imports yet" description="Files you import are listed here with their results." />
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
              <Typography variant="h3">Map CSV fields</Typography>
              <Typography color="text.secondary" fontSize="var(--fs-13)">
                Match each column from your file to a PixlPush user field.
                Choose which fields can overwrite existing values and select one
                unique identifier.
              </Typography>
            </Box>
            <Box className="import-map-toolbar">
              <Typography fontWeight={600}>{fileName}</Typography>
              <Typography color="text.secondary" fontSize="var(--fs-12)">
                {totalRows} rows · {headers.length} columns
              </Typography>
            </Box>
            <Box className="unique-matching-panel">
              <Typography className="unique-matching-title">
                Select a unique field for matching users
              </Typography>
              <Typography color="text.secondary" fontSize="var(--fs-13)">
                Choose the field that contains a unique value for each user,
                such as a customer ID, email address, phone number, CRM ID, or
                another custom property. PixlPush will use this field to match
                future imports with existing users, update their data, and
                prevent duplicate users from being created.
              </Typography>
              <Select
                size="small"
                value={uniqueField}
                onChange={(event) => setUniqueField(event.target.value)}
                displayEmpty
              >
                <MenuItem value="" disabled>
                  Select a field
                </MenuItem>
                {headers.map((header) => (
                  <MenuItem key={header} value={header}>
                    {header}
                    {(mapping[header] ?? "ignore") !== "ignore"
                      ? ` · ${options.find((field) => field.value === mapping[header])?.label}`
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
                      Use this field as the unique identifier for future imports
                    </Typography>
                    <Typography color="text.secondary" fontSize="var(--fs-12)">
                      When enabled, matching users will be updated instead of
                      imported as duplicates. Users without a matching value
                      will receive a new PixlPush ID.
                    </Typography>
                  </Box>
                }
              />
            </Box>
            <Box className="import-map-table">
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Column from file</TableCell>
                    <TableCell>Data preview</TableCell>
                    <TableCell align="center">Unique identifier</TableCell>
                    <TableCell>Import as</TableCell>
                    <TableCell align="center">Overwrite</TableCell>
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
                              ? `${header} — unique identifier. This field can be used to find and update existing users.`
                              : "Not a unique identifier"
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
                                ? `${header} is the unique identifier`
                                : "Not the unique identifier"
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
                          {options.map((field) => (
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
                Select a unique identifier column that is mapped to a field
                before continuing.
              </Typography>
            )}
            <Typography className="unique-field-help">
              The gold key marks the field used to match imported records with
              existing users.
            </Typography>
          </Stack>
        )}
        {step === 2 && (
          <Stack gap={2.5}>
            <Box>
              <Typography variant="h3">Review import</Typography>
              <Typography color="text.secondary" fontSize="var(--fs-13)">
                Check the import summary before adding these users to PixlPush.
              </Typography>
            </Box>
            <Box className="import-review-summary">
              <Box>
                <Typography color="text.secondary" fontSize="var(--fs-12)">
                  File
                </Typography>
                <Typography fontWeight={600}>{fileName}</Typography>
              </Box>
              <Box>
                <Typography color="text.secondary" fontSize="var(--fs-12)">
                  Users to import
                </Typography>
                <Typography fontSize="var(--fs-24)" fontWeight={600}>
                  {summary?.total ?? totalRows}
                </Typography>
              </Box>
              <Box>
                <Typography color="text.secondary" fontSize="var(--fs-12)">
                  Mapped fields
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
                {summary.newUsers} new · {summary.existingUsers} existing (
                {summary.unchanged} unchanged) · {summary.conflicts} conflicts ·{" "}
                {summary.invalid} invalid · {summary.skipped} skipped
              </Typography>
            )}
            {!!preview?.warnings?.length && (
              <Alert severity="info">
                <AlertTitle>Some values will be left out</AlertTitle>
                {preview.warnings.slice(0, 5).map((warning) => (
                  <Typography key={warning} fontSize="var(--fs-13)">
                    {warning}
                  </Typography>
                ))}
                <Typography fontSize="var(--fs-13)" mt={1}>
                  These users will still be imported.
                </Typography>
              </Alert>
            )}
            {summary && summary.invalid > 0 && (
              <Alert severity={allInvalid ? "error" : "warning"}>
                <AlertTitle>
                  {allInvalid
                    ? "None of the rows in this file can be imported"
                    : `${summary.invalid} of ${summary.total} rows can't be imported and will be skipped`}
                </AlertTitle>
                {invalidRows.slice(0, 5).map((row) => (
                  <Typography key={row.rowNumber} fontSize="var(--fs-13)">
                    Row {row.rowNumber}: {(row.messages ?? []).join(" ") || "This row has values we couldn't read."}
                  </Typography>
                ))}
                {invalidRows.length > 5 && (
                  <Typography fontSize="var(--fs-13)">
                    …and {summary.invalid - 5} more.
                  </Typography>
                )}
                <Typography fontSize="var(--fs-13)" mt={1}>
                  Fix these rows in your file and upload it again, or go back and change how the columns are mapped.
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
                      Add all imported users to a new audience group
                    </Typography>
                    <Typography color="text.secondary" fontSize="var(--fs-12)">
                      When selected, PixlPush will create a new audience group
                      and add all users from this import to it.
                    </Typography>
                  </Box>
                }
              />
              <TextField
                fullWidth
                size="small"
                label="New audience group name"
                placeholder="e.g. September CSV import"
                value={audienceGroupName}
                onChange={(event) => setAudienceGroupName(event.target.value)}
                disabled={!addToAudienceGroup || busy}
                required={addToAudienceGroup}
                helperText={
                  addToAudienceGroup
                    ? "Enter a name for the audience group that will contain these imported users."
                    : "Enable the checkbox to create an audience group for this import."
                }
              />
            </Box>
            {addToAudienceGroup && !audienceGroupName.trim() && (
              <Typography color="#d95b63" fontSize="var(--fs-12)" fontWeight={500}>
                Enter an audience group name to continue.
              </Typography>
            )}
            <Box className="import-review-card">
              <Typography fontWeight={600}>Mapped fields</Typography>
              <Typography color="text.secondary" fontSize="var(--fs-12)">
                Column header language:{" "}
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
                        options.find((field) => field.value === mapping[header])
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
            <CheckCircleRounded className="import-finish-icon" />
            <Typography variant="h3">
              {importJob?.status === "completed"
                ? "Import complete"
                : importJob?.status === "failed"
                  ? "Import failed"
                  : "Importing users…"}
            </Typography>
            <Typography color="text.secondary">
              {importJob?.status === "completed" && results
                ? `${results.created} created · ${results.updated} updated · ${results.unchanged} unchanged · ${results.conflicts} conflicts · ${results.errors} invalid · ${results.skipped} skipped`
                : importJob?.status === "failed"
                  ? (importJob.errorMessage ??
                    "The import could not be applied.")
                  : `${importJob?.processedRows ?? 0} of ${totalRows} rows processed from ${fileName || "your import"}.`}
            </Typography>
            {importJob?.status === "completed" && results && results.errors > 0 && (
              <Alert severity="warning" sx={{ textAlign: "left", width: "100%", maxWidth: 520 }}>
                {results.errors === importJob.totalRows
                  ? "No users were imported because none of the rows could be read. Check the file and try again."
                  : `${results.errors} row${results.errors === 1 ? " was" : "s were"} skipped because ${results.errors === 1 ? "it had" : "they had"} values we couldn't read. The rest of your users were imported.`}
              </Alert>
            )}
            {importJob?.status !== "completed" &&
              importJob?.status !== "failed" && (
                <Box sx={{ width: "100%", maxWidth: 420 }}>
                  <LinearProgress
                    variant={totalRows ? "determinate" : "indeterminate"}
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
                    aria-label="Import progress"
                  />
                  <Typography
                    color="text.secondary"
                    fontSize="var(--fs-12)"
                    sx={{ mt: 0.5 }}
                  >
                    {totalRows
                      ? `${Math.min(100, Math.round(((importJob?.processedRows ?? 0) / totalRows) * 100))}%`
                      : "Starting…"}{" "}
                    · you can close this window, the import keeps running.
                  </Typography>
                </Box>
              )}
            <Chip label="PixlPush users" />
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
            {step === 0 ? "Cancel" : "Back"}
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
              {busy ? "Loading…" : step === 2 ? "Finish import" : "Continue"}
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
              Done
            </Button>
          )}
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
