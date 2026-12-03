"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowBackRounded,
  BatteryFullRounded,
  CameraAltRounded,
  CalendarTodayRounded,
  CheckRounded,
  ChevronRightRounded,
  CloseRounded,
  DeleteOutlineRounded,
  EditRounded,
  FlashlightOnRounded,
  LanguageRounded,
  LinkRounded,
  NotificationsActiveRounded,
  PeopleAltRounded,
  PhoneIphoneRounded,
  SignalCellularAltRounded,
  TrendingUpRounded,
  WifiRounded,
  SaveRounded,
  SendRounded,
  TranslateRounded,
} from "@mui/icons-material";
import {
  Box,
  Button,
  Card,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  Grid,
  IconButton,
  MenuItem,
  Radio,
  RadioGroup,
  Select,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Typography,
  Alert,
} from "@mui/material";
import {
  audienceGroupsApi,
  lifecycleSegmentsApi,
  pushApi,
  effectivePushCampaignChannels,
  type PushAudience,
  type PushDeliveryChannel,
  type PushTranslation,
} from "@/lib/projects/api";
import type { ApiError } from "@/types/auth";
import { useActiveProject } from "@/hooks/projects/use-active-project";
import { useFirebaseSettings } from "@/hooks/projects/use-project-settings";
import { Toast } from "@/components/auth/AuthFeedback";
import DeleteConfirmDialog from "@/components/dashboard/DeleteConfirmDialog";
import { analyticsErrorCategory, trackEditorAction, trackNamedWebsiteEvent, trackWebsiteEvent } from '@/lib/analytics/events';
import { useTranslation } from "@/components/i18n/LanguageProvider";
import { pushLanguageLabel, pushText } from "@/components/dashboard/pushI18n";

type Mode = "campaign" | "template";
type SaveTarget = "send" | "drafts" | "templates";

const channelLabel = (channel: PushDeliveryChannel, german = false) =>
  pushText(channel === "web" ? "Web Notification" : "Mobile Push", german);

function pushErrorMessage(cause: unknown, fallback: string, german = false): string {
  const error = cause as Partial<ApiError> | undefined;
  const details = error?.details;
  const missingChannels =
    details && typeof details === "object" && !Array.isArray(details) &&
    Array.isArray((details as { missingChannels?: unknown }).missingChannels)
      ? (details as { missingChannels: unknown[] }).missingChannels.filter(
          (value): value is PushDeliveryChannel => value === "mobile" || value === "web",
        )
      : [];

  if (error?.code === "MOBILE_PUSH_NOT_READY") {
    return pushText("Mobile Push is not ready. Connect Firebase or APNs in Push setup before sending this notification.", german);
  }
  if (error?.code === "WEB_PUSH_NOT_READY") {
    return pushText("Web Notification is not ready. Set up Web Push and VAPID configuration before sending this notification.", german);
  }
  if (error?.code === "PUSH_CHANNELS_NOT_READY") {
    const labels = (missingChannels.length ? missingChannels : ["mobile", "web"])
      .map((channel) => channelLabel(channel as PushDeliveryChannel, german));
    if (german) {
      return `${labels.join(" und ")} ${labels.length === 1 ? "ist" : "sind"} nicht bereit. Schließe die erforderliche Kanaleinrichtung vor dem Senden ab.`;
    }
    return `${labels.join(" and ")} ${labels.length === 1 ? "is" : "are"} not ready. Complete the required channel setup before sending.`;
  }
  return pushText(error?.message || fallback, german);
}

function pushTestResultMessage(
  result: {
    delivered: number;
    failed: number;
    error?: string | null;
    channelResults?: Partial<Record<PushDeliveryChannel, { delivered: number; failed: number; lastError?: string | null }>>;
  },
  selectedChannels: PushDeliveryChannel[],
  german = false,
) {
  const results = selectedChannels.map((channel) => ({
    channel,
    result: result.channelResults?.[channel],
  }));
  const delivered = results.filter(({ result: channelResult }) => (channelResult?.delivered ?? 0) > 0);
  const failed = results.filter(({ result: channelResult }) => (channelResult?.failed ?? 0) > 0 || (channelResult && channelResult.delivered === 0));

  if (delivered.length && !failed.length) {
    return delivered.length === 1
      ? german
        ? `Testbenachrichtigung über ${channelLabel(delivered[0]!.channel, german)} zugestellt.`
        : `${channelLabel(delivered[0]!.channel)} test notification delivered.`
      : `${german ? "Testbenachrichtigung über" : "Test notification delivered through"} ${delivered.map(({ channel }) => channelLabel(channel, german)).join(german ? " und " : " and ")}.`;
  }
  if (delivered.length && failed.length) {
    return german
      ? `${delivered.map(({ channel }) => channelLabel(channel, german)).join(" und ")} zugestellt; ${failed.map(({ channel }) => channelLabel(channel, german)).join(" und ")} fehlgeschlagen.`
      : `${delivered.map(({ channel }) => channelLabel(channel)).join(" and ")} delivered; ${failed.map(({ channel }) => channelLabel(channel)).join(" and ")} failed.`;
  }
  return result.error || pushText("The test notification could not be delivered through the selected channels.", german);
}

const languages = [
  "English",
  "Arabic",
  "French",
  "Korean",
  "Japanese",
  "Italian",
  "Indonesian",
  "German",
  "Persian",
  "Portuguese",
  "Russian",
  "Spanish",
  "Thai",
  "Turkish",
  "Vietnamese",
];
const languageCodes: Record<string, string> = {
  English: "en",
  Arabic: "ar",
  French: "fr",
  Korean: "ko",
  Japanese: "ja",
  Italian: "it",
  Indonesian: "id",
  German: "de",
  Persian: "fa",
  Portuguese: "pt",
  Russian: "ru",
  Spanish: "es",
  Thai: "th",
  Turkish: "tr",
  Vietnamese: "vi",
};
const languageNamesByCode = Object.fromEntries(
  Object.entries(languageCodes).map(([name, code]) => [code, name]),
) as Record<string, string>;
const countries = [
  "All Countries",
  "United States",
  "United Kingdom",
  "Germany",
  "France",
  "Italy",
];
export default function PushComposer({
  mode,
  onBack,
  onSaved,
  templateId,
  draftId,
}: {
  mode: Mode;
  onBack: () => void;
  onSaved: (target: SaveTarget) => void;
  templateId?: string | null;
  draftId?: string | null;
}) {
  const { language } = useTranslation();
  const german = language === "de";
  const pt = (value: string) => pushText(value, german);
  const pl = (value: string) => pushLanguageLabel(value, german);
  const { active } = useActiveProject();
  const { query: pushSettingsQuery } = useFirebaseSettings(active?.id);
  const queryClient = useQueryClient();
  const editingTemplate = Boolean(templateId);
  const editingDraft = Boolean(draftId);
  const [currentMode, setCurrentMode] = useState<Mode>(
    editingTemplate ? "template" : mode,
  );
  const isTemplate = currentMode === "template";
  const [name, setName] = useState("");
  const [country, setCountry] = useState("All Countries");
  const [group, setGroup] = useState("Select group");
  const [selectedLanguages, setSelectedLanguages] = useState(["English"]);
  const [activeLanguage, setActiveLanguage] = useState("English");
  const [fallbackLanguage, setFallbackLanguage] = useState("English");
  const [translations, setTranslations] = useState<
    Record<string, PushTranslation>
  >({});
  const [title, setTitle] = useState("Welcome to PixlPush 🎉");
  const [message, setMessage] = useState(
    "Start your first match now — exciting profiles are waiting for you! ❤️",
  );
  const [deepLink, setDeepLink] = useState("");
  const [deepLinkDialogOpen, setDeepLinkDialogOpen] = useState(false);
  const [newDeepLink, setNewDeepLink] = useState("");
  const [ios, setIos] = useState(true);
  const [android, setAndroid] = useState(false);
  const [web, setWeb] = useState(false);
  const [previewChannel, setPreviewChannel] = useState<PushDeliveryChannel>("mobile");
  const [delivery, setDelivery] = useState("immediately");
  const [scheduledDate, setScheduledDate] = useState("");
  const [scheduledTime, setScheduledTime] = useState("");
  const [timezone, setTimezone] = useState("user");
  const [testOpen, setTestOpen] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [translationNotice, setTranslationNotice] = useState("");
  const [toast, setToast] = useState<{ message: string; severity: "success" | "error" } | null>(null);
  const [deepLinkDeleteTarget, setDeepLinkDeleteTarget] = useState<{ id: string; url: string } | null>(null);
  const [testUserId, setTestUserId] = useState("");
  const [error, setError] = useState("");
  const selectedChannels: PushDeliveryChannel[] = [];
  if (ios || android) selectedChannels.push("mobile");
  if (web) selectedChannels.push("web");
  const templateQuery = useQuery({
    queryKey: ["push", "template", active?.id, templateId],
    queryFn: () => {
      if (!active?.id || !templateId)
        throw new Error(pt("The reusable notification is not available."));
      return pushApi.templates.get(active.id, templateId);
    },
    enabled: Boolean(active?.id && templateId),
  });
  const draftQuery = useQuery({
    queryKey: ["push", "campaign", active?.id, draftId],
    queryFn: () => {
      if (!active?.id || !draftId)
        throw new Error(pt("The draft notification is not available."));
      return pushApi.campaigns.get(active.id, draftId);
    },
    enabled: Boolean(active?.id && draftId),
  });
  useEffect(() => {
    const template = templateQuery.data;
    if (!template) return;
    const loadedTranslations = template.translations ?? {};
    const translatedLanguages = Object.keys(loadedTranslations)
      .map((code) => languageNamesByCode[code])
      .filter((language): language is string => Boolean(language));
    setName(template.name);
    setTitle(template.title);
    setMessage(template.body);
    setDeepLink(template.deepLink ?? "");
    setTranslations(loadedTranslations);
    setSelectedLanguages(["English", ...translatedLanguages.filter((language) => language !== "English")]);
    setActiveLanguage("English");
    setFallbackLanguage(
      languageNamesByCode[template.fallbackLanguage ?? "en"] ?? "English",
    );
  }, [templateQuery.data]);
  useEffect(() => {
    const draft = draftQuery.data;
    if (!draft) return;
    const draftTemplate = draft.template;
    const loadedTranslations = draftTemplate?.translations ?? {};
    const translatedLanguages = Object.keys(loadedTranslations)
      .map((code) => languageNamesByCode[code])
      .filter((language): language is string => Boolean(language));
    const channels = effectivePushCampaignChannels(draft) ?? ["mobile"];
    const audience = draft.audience ?? {};
    const audienceGroupId = audience.audienceGroupIds?.[0];
    const lifecycleSegmentId = audience.lifecycleSegmentIds?.[0];

    setCurrentMode("campaign");
    setName(draft.name);
    setTitle(draftTemplate?.title ?? "");
    setMessage(draftTemplate?.body ?? "");
    setDeepLink(draftTemplate?.deepLink ?? "");
    setTranslations(loadedTranslations);
    setSelectedLanguages(["English", ...translatedLanguages.filter((language) => language !== "English")]);
    setActiveLanguage("English");
    setFallbackLanguage(
      languageNamesByCode[draftTemplate?.fallbackLanguage ?? "en"] ?? "English",
    );
    setIos(channels.includes("mobile"));
    setAndroid(false);
    setWeb(channels.includes("web"));
    setPreviewChannel(channels.includes("web") && !channels.includes("mobile") ? "web" : "mobile");
    setCountry("All Countries");
    setGroup(
      audienceGroupId
        ? `group:${audienceGroupId}`
        : lifecycleSegmentId
          ? `segment:${lifecycleSegmentId}`
          : "Select group",
    );
    if (draft.scheduledAt) {
      const scheduled = new Date(draft.scheduledAt);
      if (!Number.isNaN(scheduled.getTime())) {
        setDelivery("specific");
        setScheduledDate(scheduled.toISOString().slice(0, 10));
        setScheduledTime(scheduled.toTimeString().slice(0, 5));
      }
    }
  }, [draftQuery.data]);
  const groupsQuery = useQuery({
    queryKey: ["projects", "audience-groups", active?.id],
    queryFn: () => audienceGroupsApi.list(active!.id),
    enabled: Boolean(active?.id),
  });
  const segmentsQuery = useQuery({
    queryKey: ["projects", "lifecycle-segments", active?.id],
    queryFn: () => lifecycleSegmentsApi.list(active!.id),
    enabled: Boolean(active?.id),
  });
  const deepLinksQuery = useQuery({
    queryKey: ["projects", "push-deeplinks", active?.id],
    queryFn: () => pushApi.deepLinks.list(active!.id),
    enabled: Boolean(active?.id),
  });
  const deepLinkCreateMutation = useMutation({
    mutationFn: async (url: string) => {
      if (!active?.id)
        throw new Error(pt("Select a project before creating a deeplink."));
      return pushApi.deepLinks.create(active.id, url);
    },
    onSuccess: (createdLink) => {
      trackEditorAction('push', 'deeplink_create', 'succeeded');
      trackWebsiteEvent('push_action_succeeded', { action: 'deeplink_create', channel: 'push' });
      trackNamedWebsiteEvent('push_deep_link_created');
      setDeepLink(createdLink.url);
      setNewDeepLink("");
      setDeepLinkDialogOpen(false);
      setToast({ message: pt("Deeplink created successfully."), severity: "success" });
      queryClient.invalidateQueries({
        queryKey: ["projects", "push-deeplinks", active?.id],
      });
    },
    onError: (cause: Error) => {
      trackEditorAction('push', 'deeplink_create', 'failed', { error_category: analyticsErrorCategory(cause) });
      trackWebsiteEvent('push_action_failed', { action: 'deeplink_create', channel: 'push', error_category: analyticsErrorCategory(cause) });
      trackNamedWebsiteEvent('push_deep_link_create_failed', { error_category: analyticsErrorCategory(cause) });
      const message = pt(cause.message || "Could not create the deeplink.");
      setError(message);
      setToast({ message, severity: "error" });
    },
  });
  const deepLinkDeleteMutation = useMutation({
    mutationFn: async (deepLinkId: string) => {
      if (!active?.id)
        throw new Error(pt("Select a project before deleting a deeplink."));
      return pushApi.deepLinks.delete(active.id, deepLinkId);
    },
    onSuccess: (_, deepLinkId) => {
      trackEditorAction('push', 'deeplink_delete', 'succeeded');
      trackWebsiteEvent('push_action_succeeded', { action: 'deeplink_delete', channel: 'push' });
      trackNamedWebsiteEvent('push_deep_link_deleted');
      if (
        deepLinksQuery.data?.find((item) => item.id === deepLinkId)?.url ===
        deepLink
      )
        setDeepLink("");
      setDeepLinkDeleteTarget(null);
      setToast({ message: pt("Deeplink deleted successfully."), severity: "success" });
      queryClient.invalidateQueries({
        queryKey: ["projects", "push-deeplinks", active?.id],
      });
    },
    onError: (cause: Error) => {
      trackEditorAction('push', 'deeplink_delete', 'failed', { error_category: analyticsErrorCategory(cause) });
      trackWebsiteEvent('push_action_failed', { action: 'deeplink_delete', channel: 'push', error_category: analyticsErrorCategory(cause) });
      trackNamedWebsiteEvent('push_deep_link_delete_failed', { error_category: analyticsErrorCategory(cause) });
      const message = pt(cause.message || "Could not delete the deeplink.");
      setError(message);
      setToast({ message, severity: "error" });
    },
  });
  const translateMutation = useMutation({
    mutationFn: async () => {
      if (!active?.id) throw new Error(pt("Select a project before translating."));
      if (!title.trim() || !message.trim())
        throw new Error(
          pt("Enter an English title and message before translating."),
        );
      const languages = selectedLanguages
        .map((language) => languageCodes[language])
        .filter((code): code is string => Boolean(code));
      return pushApi.templates.translate(active.id, {
        title: title.trim(),
        body: message.trim(),
        languages,
      });
    },
    onSuccess: (result) => {
      trackEditorAction('push', 'translate', 'succeeded', { language_count: selectedLanguages.length });
      trackWebsiteEvent('push_action_succeeded', { action: 'translate', channel: 'push' });
      trackNamedWebsiteEvent('push_translation_succeeded', { language_count: selectedLanguages.length });
      const selectedCodes = new Set(
        selectedLanguages
          .map((language) => languageCodes[language])
          .filter((code) => code && code !== "en"),
      );
      const nextTranslations: Record<string, PushTranslation> = {};
      Object.entries(result.translations ?? {}).forEach(([code, value]) => {
        if (code === "en" || selectedCodes.has(code))
          nextTranslations[code] = value;
      });
      setTranslations(nextTranslations);
      const message = german
        ? `${selectedCodes.size} ausgewählte Sprache${selectedCodes.size === 1 ? "" : "n"} übersetzt. Klicke auf einen Sprachreiter, um die Übersetzung zu prüfen.`
        : `Translated into ${selectedCodes.size} selected language${selectedCodes.size === 1 ? "" : "s"}. Click a language tab to review it.`;
      setTranslationNotice(message);
      setToast({ message, severity: "success" });
    },
    onError: (cause: Error) => {
      trackEditorAction('push', 'translate', 'failed', { error_category: analyticsErrorCategory(cause) });
      trackWebsiteEvent('push_action_failed', { action: 'translate', channel: 'push', error_category: analyticsErrorCategory(cause) });
      trackNamedWebsiteEvent('push_translation_failed', { error_category: analyticsErrorCategory(cause) });
      const message = pt(cause.message || "Could not translate the notification.");
      setError(message);
      setToast({ message, severity: "error" });
    },
  });
  const previewMutation = useMutation({
    mutationFn: async () => {
      if (!active?.id)
        throw new Error(pt("Select a project before previewing the audience."));
      const audience: PushAudience = group.startsWith("segment:")
        ? { lifecycleSegmentIds: [group.slice(8)] }
        : group.startsWith("group:")
          ? { audienceGroupIds: [group.slice(6)] }
          : { allUsers: true };
      return pushApi.campaigns.audiencePreview(active.id, audience, selectedChannels);
    },
    onSuccess: (result) => {
      trackEditorAction('push', 'audience_preview', 'succeeded', { channel: selectedChannels.join('_') || 'none' });
      trackWebsiteEvent('push_action_succeeded', { action: 'audience_preview', channel: selectedChannels.join('_') || 'none' });
      trackNamedWebsiteEvent('push_audience_preview_succeeded', { channel: selectedChannels.join('_') || 'none' });
      setNotice(german
        ? `${result.matching.toLocaleString()} Nutzer entsprechen dieser Zielgruppe · ${result.reachable.toLocaleString()} sind erreichbar${selectedChannels.length > 1 ? " über die ausgewählten Kanäle" : ""}.`
        : `${result.matching.toLocaleString()} users match this audience · ${result.reachable.toLocaleString()} are reachable${selectedChannels.length > 1 ? " across the selected channels" : ""}.`);
    },
    onError: (cause: Error) => {
      trackEditorAction('push', 'audience_preview', 'failed', { channel: selectedChannels.join('_') || 'none', error_category: analyticsErrorCategory(cause) });
      trackWebsiteEvent('push_action_failed', { action: 'audience_preview', channel: selectedChannels.join('_') || 'none', error_category: analyticsErrorCategory(cause) });
      trackNamedWebsiteEvent('push_audience_preview_failed', { channel: selectedChannels.join('_') || 'none', error_category: analyticsErrorCategory(cause) });
      setError(pushErrorMessage(cause, pt("Could not preview the audience."), german));
    },
  });
  const saveMutation = useMutation({
    mutationFn: async ({ target }: { target: SaveTarget }) => {
      if (!active?.id)
        throw new Error(pt("Select a project before saving a notification."));
      if (!name.trim()) throw new Error(pt("Enter a notification name."));
      if (target !== "templates" && selectedChannels.length === 0)
        throw new Error(pt("Select at least one delivery platform."));
      if (
        !isTemplate &&
        country !== "All Countries" &&
        group === "Select group"
      )
        throw new Error(
          pt("Select an audience group for country targeting before sending."),
        );
      if (
        target === "send" &&
        delivery === "specific" &&
        (!scheduledDate || !scheduledTime)
      )
        throw new Error(
          pt("Choose a date and time for the scheduled notification."),
        );
      const content = {
        title,
        body: message,
        deepLink: deepLink || null,
        imageUrl: null,
        data: {},
        translations: Object.keys(sentTranslations).length ? sentTranslations : null,
        fallbackLanguage: languageCodes[effectiveFallback] ?? "en",
      };
      if (target === "templates") {
        const template = editingTemplate
          ? await pushApi.templates.update(active.id, templateId!, {
              name: name.trim(),
              ...content,
              category: "template",
            })
          : await pushApi.templates.create(active.id, {
              name: name.trim(),
              ...content,
              category: "template",
            });
        return { target: "templates" as const, template };
      }
      const audience: PushAudience = group.startsWith("segment:")
        ? { lifecycleSegmentIds: [group.slice(8)] }
        : group.startsWith("group:")
          ? { audienceGroupIds: [group.slice(6)] }
          : { allUsers: true };
      const scheduledAt =
        target === "send" && delivery === "specific"
          ? new Date(`${scheduledDate}T${scheduledTime}`).toISOString()
          : undefined;
      if (editingDraft) {
        const updated = await pushApi.campaigns.update(active.id, draftId!, {
          name: name.trim(),
          content,
          channels: selectedChannels,
          ...(selectedChannels.length === 1 ? { channel: selectedChannels[0] } : {}),
          audience,
        });
        if (target === "send") {
          const sent = scheduledAt
            ? await pushApi.campaigns.schedule(active.id, draftId!, scheduledAt)
            : await pushApi.campaigns.sendNow(active.id, draftId!);
          return { target, campaign: sent ?? updated };
        }
        return { target: "drafts" as const, campaign: updated };
      }
      const campaign = await pushApi.campaigns.create(active.id, {
        name: name.trim(),
        content,
        category: isTemplate ? "template" : "push_notification",
        channels: selectedChannels,
        ...(selectedChannels.length === 1 ? { channel: selectedChannels[0] } : {}),
        audience,
        sendNow: target === "send" && delivery === "immediately",
        scheduledAt,
      });
      return { target, campaign };
    },
    onSuccess: ({ target }) => {
      const actionName = target === 'send' ? 'send_notification' : target === 'drafts' ? 'save_draft' : 'save_reusable_notification';
      trackEditorAction('push', actionName, 'succeeded', { channel: selectedChannels.join('_') || 'none' });
      trackWebsiteEvent('push_action_succeeded', { action: actionName, channel: selectedChannels.join('_') || 'none' });
      trackNamedWebsiteEvent(
        target === 'send' ? 'push_notification_send_succeeded' : target === 'drafts' ? 'push_draft_saved' : 'push_reusable_notification_saved',
        { channel: selectedChannels.join('_') || 'none' },
      );
      queryClient.invalidateQueries({ queryKey: ["push"] });
      setNotice(
        target === "send"
          ? pt("Notification scheduled successfully.")
          : target === "drafts"
            ? pt("Saved as a draft.")
            : editingTemplate
              ? pt("Reusable notification updated successfully.")
              : pt("Reusable notification saved."),
      );
      window.setTimeout(() => onSaved(target), 500);
    },
    onError: (cause: Error, variables) => {
      const actionName = variables.target === 'send' ? 'send_notification' : variables.target === 'drafts' ? 'save_draft' : 'save_reusable_notification';
      const errorCategory = analyticsErrorCategory(cause);
      trackEditorAction('push', actionName, 'failed', { channel: selectedChannels.join('_') || 'none', error_category: errorCategory });
      trackWebsiteEvent('push_action_failed', { action: actionName, channel: selectedChannels.join('_') || 'none', error_category: errorCategory });
      trackNamedWebsiteEvent(
        variables.target === 'send' ? 'push_notification_send_failed' : variables.target === 'drafts' ? 'push_draft_save_failed' : 'push_reusable_notification_save_failed',
        { channel: selectedChannels.join('_') || 'none', error_category: errorCategory },
      );
      setError(pushErrorMessage(cause, pt("Could not save the notification."), german));
    },
  });
  const testMutation = useMutation({
    mutationFn: async () => {
      if (!active?.id)
        throw new Error(pt("Select a project before sending a test."));
      if (!testUserId.trim())
        throw new Error(pt("Enter an end-user ID for the test device."));
      if (selectedChannels.length === 0)
        throw new Error(pt("Select at least one delivery platform before sending a test."));
      const template = await pushApi.templates.create(active.id, {
        name: `${name || pt("Test notification")} · test`,
        title,
        body: message,
        deepLink: deepLink || null,
        imageUrl: null,
        data: {},
        translations: Object.keys(sentTranslations).length ? sentTranslations : null,
        fallbackLanguage: languageCodes[effectiveFallback] ?? "en",
        category: "push_notification",
      });
      return pushApi.templates.test(active.id, template.id, testUserId.trim(), selectedChannels);
    },
    onSuccess: (result) => {
      trackEditorAction('push', 'send_test_notification', 'succeeded', { channel: selectedChannels.join('_') || 'none' });
      trackWebsiteEvent('push_action_succeeded', { action: 'send_test_notification', channel: selectedChannels.join('_') || 'none' });
      trackNamedWebsiteEvent('push_test_notification_succeeded', { channel: selectedChannels.join('_') || 'none' });
      setTestOpen(false);
      setNotice(pushTestResultMessage(result, selectedChannels, german));
    },
    onError: (cause: Error) => {
      const errorCategory = analyticsErrorCategory(cause);
      trackEditorAction('push', 'send_test_notification', 'failed', { channel: selectedChannels.join('_') || 'none', error_category: errorCategory });
      trackWebsiteEvent('push_action_failed', { action: 'send_test_notification', channel: selectedChannels.join('_') || 'none', error_category: errorCategory });
      trackNamedWebsiteEvent('push_test_notification_failed', { channel: selectedChannels.join('_') || 'none', error_category: errorCategory });
      setError(pushErrorMessage(cause, pt("Could not send the test notification."), german));
    },
  });

  const toggleLanguage = (language: string) => {
    setSelectedLanguages((current) => {
      const next = current.includes(language)
        ? current.filter((item) => item !== language)
        : [...current, language];
      trackNamedWebsiteEvent('push_language_selection_changed', {
        language,
        selected: next.includes(language),
      });
      if (!next.includes(activeLanguage)) setActiveLanguage("English");
      return next;
    });
  };
  // Only languages still selected are sent; a removed one falls back like any other.
  const sentTranslations = Object.fromEntries(
    Object.entries(translations).filter(([code]) =>
      selectedLanguages.some((language) => languageCodes[language] === code),
    ),
  );
  // The fallback must always have a version: English (the original) or a finished translation.
  const fallbackOptions = selectedLanguages.filter((language) => {
    const code = languageCodes[language];
    return code === "en" || Boolean(sentTranslations[code]?.title?.trim() && sentTranslations[code]?.body?.trim());
  });
  const effectiveFallback = fallbackOptions.includes(fallbackLanguage) ? fallbackLanguage : "English";
  const activeCode = languageCodes[activeLanguage] ?? "en";
  const activeTranslation =
    activeCode === "en"
      ? { title, body: message }
      : (translations[activeCode] ?? { title: "", body: "" });
  const updateActiveTitle = (value: string) => {
    if (activeCode === "en") {
      setTitle(value);
      setTranslations({});
    } else
      setTranslations((current) => ({
        ...current,
        [activeCode]: {
          ...(current[activeCode] ?? { title: "", body: "" }),
          title: value,
        },
      }));
  };
  const updateActiveBody = (value: string) => {
    if (activeCode === "en") {
      setMessage(value);
      setTranslations({});
    } else
      setTranslations((current) => ({
        ...current,
        [activeCode]: {
          ...(current[activeCode] ?? { title: "", body: "" }),
          body: value,
        },
      }));
  };
  const disabled = isTemplate;
  const action = (target: SaveTarget) => {
    setError("");
    const actionName = target === 'send' ? 'send_notification' : target === 'drafts' ? 'save_draft' : 'save_reusable_notification';
    trackEditorAction('push', actionName, 'started', { channel: selectedChannels.join('_') || 'none' });
    trackWebsiteEvent('push_action_started', { action: actionName, channel: selectedChannels.join('_') || 'none' });
    trackNamedWebsiteEvent(`push_${actionName}_clicked`, { channel: selectedChannels.join('_') || 'none' });
    saveMutation.mutate({ target });
  };
  const previewAudience = () => {
    setError("");
    trackEditorAction('push', 'audience_preview', 'started', { channel: selectedChannels.join('_') || 'none' });
    trackWebsiteEvent('push_action_started', { action: 'audience_preview', channel: selectedChannels.join('_') || 'none' });
    trackNamedWebsiteEvent('push_preview_audience_clicked', { channel: selectedChannels.join('_') || 'none' });
    previewMutation.mutate();
  };
  const groupOptions = groupsQuery.data ?? [];
  const segmentOptions = segmentsQuery.data ?? [];
  const deepLinks = deepLinksQuery.data ?? [];
  const saveDeepLink = () => {
    const value = newDeepLink.trim();
    if (!value) return;
    const existing = deepLinks.find(
      (item) => item.url.toLowerCase() === value.toLowerCase(),
    );
    if (existing) {
      trackNamedWebsiteEvent('push_existing_deep_link_selected');
      setDeepLink(existing.url);
      setNewDeepLink("");
      setDeepLinkDialogOpen(false);
      return;
    }
    setError("");
    trackEditorAction('push', 'deeplink_create', 'started');
    trackNamedWebsiteEvent('push_deep_link_save_clicked');
    deepLinkCreateMutation.mutate(value);
  };
  const deleteDeepLink = (item: { id: string; url: string }) => {
    trackEditorAction('push', 'deeplink_delete', 'started');
    trackNamedWebsiteEvent('push_deep_link_delete_requested');
    setDeepLinkDeleteTarget(item);
  };

  if ((editingTemplate && templateQuery.isPending) || (editingDraft && draftQuery.isPending)) {
    return (
      <Stack className="push-composer" data-firebase-editor="push" gap={2.5}>
        <Button
          startIcon={<ArrowBackRounded />}
          onClick={onBack}
          className="group-back-button"
          aria-label={pt("Back to push notifications")}
        >
          {pt("Back to push notifications")}
        </Button>
        <Card sx={{ p: 3 }}>
          <Typography color="text.secondary">
            {editingDraft ? pt("Loading draft notification…") : pt("Loading reusable notification…")}
          </Typography>
        </Card>
      </Stack>
    );
  }

  if ((editingTemplate && templateQuery.isError) || (editingDraft && draftQuery.isError)) {
    return (
      <Stack className="push-composer" data-firebase-editor="push" gap={2.5}>
        <Button
          startIcon={<ArrowBackRounded />}
          onClick={onBack}
          className="group-back-button"
          aria-label={pt("Back to push notifications")}
        >
          {pt("Back to push notifications")}
        </Button>
        <Card sx={{ p: 3 }}>
          <Typography color="error">
            {pt(editingDraft ? "Could not load this draft notification. Please go back and try again." : "Could not load this reusable notification. Please go back and try again.")}
          </Typography>
        </Card>
      </Stack>
    );
  }

  return (
    <Stack className="push-composer" data-firebase-editor="push" gap={2.5}>
      {error && (
        <Typography color="error" fontSize="var(--fs-12)">
          {error}
        </Typography>
      )}
      <Stack
        direction={{ xs: "column", md: "row" }}
        justifyContent="space-between"
        alignItems={{ md: "center" }}
        gap={1.5}
      >
        <Stack direction="row" alignItems="center" gap={1.5} flexWrap="wrap">
          <Button
            startIcon={<ArrowBackRounded />}
            onClick={() => { trackNamedWebsiteEvent('push_composer_back_clicked'); onBack(); }}
            className="group-back-button"
            aria-label={pt("Back to push notifications")}
          >
            {pt("Back to push notifications")}
          </Button>
        </Stack>
        <Button
          variant="outlined"
          startIcon={<NotificationsActiveRounded />}
          onClick={() => { trackNamedWebsiteEvent('push_test_dialog_opened', { source: 'header' }); setTestOpen(true); }}
        >
          {pt("Test notification")}
        </Button>
      </Stack>

      <Card className="push-type-card">
        <Typography fontSize="var(--fs-12)" fontWeight={500} color="text.secondary">
          {pt("Notification type")}
        </Typography>
        <Stack direction="row" className="push-type-toggle">
          <Button
            onClick={() => { trackNamedWebsiteEvent('push_notification_type_changed', { notification_type: 'campaign' }); setCurrentMode("campaign"); }}
            className={!isTemplate ? "active" : ""}
            startIcon={<SendRounded />}
            disabled={editingTemplate}
          >
            {pt("Push notification")}
          </Button>
          <Button
            onClick={() => { trackNamedWebsiteEvent('push_notification_type_changed', { notification_type: 'reusable' }); setCurrentMode("template"); }}
            className={isTemplate ? "active" : ""}
            startIcon={<SaveRounded />}
            disabled={editingTemplate}
          >
            {pt("Reusable notifications")}
          </Button>
        </Stack>
      </Card>

      <Grid container spacing={2.5} alignItems="flex-start">
        <Grid item xs={12} lg={7}>
          <Card className="push-form-card">
            <PushHeading number="N" color="#477fe4" title={pt("Name")} />
            <TextField
              fullWidth
              required
              label={pt("Push notification name")}
              placeholder={pt("Enter push notification name...")}
              value={name}
              onChange={(event) => setName(event.target.value)}
              onBlur={() => trackNamedWebsiteEvent('push_name_completed', { has_value: Boolean(name.trim()) })}
              sx={{ mb: 3 }}
            />

            <Box className={disabled ? "push-disabled-section" : ""}>
              <PushHeading
                number="1"
                color="#477fe4"
                title={pt("Audience")}
                disabled={disabled}
              />
              <Grid container spacing={1.5}>
                <Grid item xs={12} sm={6}>
                  <Select
                    fullWidth
                    size="small"
                    value={country}
                    onChange={(event) => { trackNamedWebsiteEvent('push_country_targeting_changed', { country: event.target.value, is_global: event.target.value === 'All Countries' }); setCountry(event.target.value); }}
                    disabled={disabled}
                  >
                    {countries.map((item) => (
                      <MenuItem key={item} value={item}>
                        {pt(item)}
                      </MenuItem>
                    ))}
                  </Select>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Select
                    fullWidth
                    size="small"
                    value={group}
                    onChange={(event) => { const value = event.target.value; trackNamedWebsiteEvent('push_audience_selected', { audience_type: value.startsWith('group:') ? 'audience_group' : value.startsWith('segment:') ? 'lifecycle_segment' : 'all_users' }); setGroup(value); }}
                    disabled={disabled}
                  >
                    {
                      <MenuItem value="Select group">
                        {groupsQuery.isLoading
                          ? pt("Loading audience groups…")
                          : pt("Select group")}
                      </MenuItem>
                    }
                    {groupOptions.map((item) => (
                      <MenuItem key={item.id} value={`group:${item.id}`}>
                        {item.name}{" "}
                        {item.memberCount !== undefined
                          ? `(${item.memberCount})`
                          : ""}
                      </MenuItem>
                    ))}
                    {segmentOptions.map((item) => (
                      <MenuItem
                        key={`segment-${item.id}`}
                        value={`segment:${item.id}`}
                      >
                        {item.name} · {pt("lifecycle segment")}
                      </MenuItem>
                    ))}
                  </Select>
                </Grid>
              </Grid>
              {!disabled && (
                <Button
                  size="small"
                  variant="text"
                  onClick={previewAudience}
                  disabled={previewMutation.isPending}
                >
                  {previewMutation.isPending
                    ? pt("Checking audience…")
                    : pt("Preview audience")}
                </Button>
              )}
              {country !== "All Countries" && (
                <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: 1 }}>
                  {pt("Country targeting is managed through an audience group. Select a group that contains this country before sending.")}
                </Typography>
              )}
            </Box>

            <Divider sx={{ my: 3 }} />
            <PushHeading number="2" color="#9c43e8" title={pt("Message")} />
            <Stack direction="row" flexWrap="wrap" gap={0.5} sx={{ mb: 1.5 }}>
              {selectedLanguages.map((language) => (
                <Button
                  key={language}
                  size="small"
                  className={`push-language ${activeLanguage === language ? "active" : ""}`}
                  onClick={() => { trackNamedWebsiteEvent('push_language_tab_selected', { language }); setActiveLanguage(language); }}
                >
                  {pl(language)}
                </Button>
              ))}
              <Button
                size="small"
                startIcon={<EditRounded />}
                onClick={() => { trackNamedWebsiteEvent('push_language_dialog_opened'); setLanguageOpen(true); }}
              >
                {pt("Add language")}
              </Button>
            </Stack>
            <TextField
              select
              fullWidth
              size="small"
              label={pt("Fallback language")}
              value={effectiveFallback}
              onChange={(event) => { trackNamedWebsiteEvent('push_fallback_language_changed', { language: event.target.value }); setFallbackLanguage(event.target.value); }}
              helperText={pt("Recipients receive notifications in their device language when available. Otherwise, the selected fallback language is used.")}
              sx={{ mb: 1.5 }}
            >
              {selectedLanguages.map((language) => {
                const ready = fallbackOptions.includes(language);
                return (
                  <MenuItem key={language} value={language} disabled={!ready}>
                    {pl(language)}
                    {ready ? "" : ` (${pt("translate first")})`}
                  </MenuItem>
                );
              })}
            </TextField>
            {translationNotice && (
              <Typography className="push-form-notice push-translation-notice">
                {translationNotice}
              </Typography>
            )}
            <Button
              fullWidth
              startIcon={<TranslateRounded />}
              className="push-translate-button"
              onClick={() => {
                setError("");
                trackEditorAction('push', 'translate', 'started', { language_count: selectedLanguages.length });
                trackNamedWebsiteEvent('push_translation_started', { language_count: selectedLanguages.length });
                translateMutation.mutate();
              }}
              disabled={
                translateMutation.isPending || selectedLanguages.length < 2
              }
            >
              {translateMutation.isPending
                ? pt("Translating selected languages…")
                : pt("Auto translate to all selected languages")}
            </Button>
            <TextField
              fullWidth
              label={`${pt("Title")} (${pl(activeLanguage)})`}
              required
              value={activeTranslation.title}
              onChange={(event) => updateActiveTitle(event.target.value)}
              onBlur={() => trackNamedWebsiteEvent('push_title_completed', { language: activeLanguage, has_value: Boolean(activeTranslation.title.trim()) })}
              sx={{ mt: 2 }}
            />
            <TextField
              fullWidth
              multiline
              minRows={3}
              label={`${pt("Message")} (${pl(activeLanguage)})`}
              required
              value={activeTranslation.body}
              onChange={(event) => updateActiveBody(event.target.value)}
              onBlur={() => trackNamedWebsiteEvent('push_message_completed', { language: activeLanguage, has_value: Boolean(activeTranslation.body.trim()) })}
              sx={{ mt: 2 }}
            />
            <TextField
              fullWidth
              select
              label={pt("Deep link")}
              value={deepLink}
              onChange={(event) => { trackNamedWebsiteEvent('push_deep_link_selected', { has_deep_link: Boolean(event.target.value) }); setDeepLink(event.target.value); }}
              sx={{ mt: 2 }}
              InputLabelProps={{ shrink: true }}
              SelectProps={{
                displayEmpty: true,
                renderValue: (value) =>
                  typeof value === "string" && value ? (
                    value
                  ) : (
                    <Typography color="text.secondary">
                      {pt("Select a deeplink...")}
                    </Typography>
                  ),
              }}
            >
              <MenuItem value="">{pt("Select a deeplink...")}</MenuItem>
              {deepLinks.map((item) => (
                <MenuItem key={item.id} value={item.url} sx={{ pr: 1 }}>
                  <Box
                    sx={{
                      flex: 1,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {item.url}
                  </Box>
                  <IconButton
                    size="small"
                    color="error"
                    aria-label={`${pt("Delete")} ${item.url}`}
                    onMouseDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.stopPropagation();
                      deleteDeepLink(item);
                    }}
                    sx={{ ml: 1 }}
                  >
                    <DeleteOutlineRounded fontSize="small" />
                  </IconButton>
                </MenuItem>
              ))}
              <Divider />
              <MenuItem
                component="div"
                disableRipple
                onClick={(event) => {
                  event.stopPropagation();
                  trackNamedWebsiteEvent('push_deep_link_dialog_opened');
                  setDeepLinkDialogOpen(true);
                }}
                sx={{
                  color: "primary.main",
                  fontWeight: 500,
                  justifyContent: "center",
                }}
              >
                {pt("Create deeplink")}
              </MenuItem>
            </TextField>

            <Divider sx={{ my: 3 }} />
            <Box className={disabled ? "push-disabled-section" : ""}>
              <PushHeading
                number="▣"
                color="#ef7049"
                title={pt("Platforms")}
                disabled={disabled}
              />
              <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mb: 1.5 }}>
                {pt("Select one or more delivery platforms for this notification.")}
              </Typography>
              <Grid container spacing={1.5}>
                <Grid item xs={12} sm={4}>
                  <PlatformCard
                    icon={<PhoneIphoneRounded />}
                    title={pt("Apple iOS")}
                    subtitle={pt("iPhone & iPad users")}
                    checked={ios}
                    onChange={(value) => { trackNamedWebsiteEvent('push_platform_changed', { platform: 'ios', enabled: value }); setIos(value); }}
                    disabled={disabled}
                  />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <PlatformCard
                    icon={<PhoneIphoneRounded />}
                    title={pt("Google Android")}
                    subtitle={pt("Android phone users")}
                    checked={android}
                    onChange={(value) => { trackNamedWebsiteEvent('push_platform_changed', { platform: 'android', enabled: value }); setAndroid(value); }}
                    disabled={disabled}
                  />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <PlatformCard
                    icon={<LanguageRounded />}
                    title={pt("Web Notification")}
                    subtitle={pt("Browser subscribers")}
                    checked={web}
                    onChange={(value) => { trackNamedWebsiteEvent('push_platform_changed', { platform: 'web', enabled: value }); setWeb(value); }}
                    disabled={disabled}
                  />
                </Grid>
              </Grid>
              {web && (
                <Alert
                  severity={
                    pushSettingsQuery.data?.webPush?.activeBrowsers
                      ? "success"
                      : "warning"
                  }
                  sx={{ mt: 1.5 }}
                  action={
                    <Button
                      component="a"
                      href="/dashboard/integrations/web/quickstart"
                      size="small"
                      color="inherit"
                      onClick={() => trackNamedWebsiteEvent('push_web_sdk_guide_clicked')}
                    >
                      {pt("Open Web SDK guide")}
                    </Button>
                  }
                >
                  {pushSettingsQuery.isPending
                    ? pt("Checking Web Push setup…")
                    : pushSettingsQuery.isError
                      ? pt("Web Push setup could not be checked. Verify the Web SDK, service worker, and browser subscription before sending.")
                      : pushSettingsQuery.data?.platforms?.length &&
                          !pushSettingsQuery.data.platforms.includes("web")
                        ? pt("Website is not enabled for this project. Enable the Website platform in Push setup before sending Web Notifications.")
                        : pushSettingsQuery.data?.webPush?.activeBrowsers
                          ? german
                            ? `${pushSettingsQuery.data.webPush.activeBrowsers} ${pushSettingsQuery.data.webPush.activeBrowsers === 1 ? pt("active browser subscription") : pt("active browser subscriptions")} erkannt. Ausgewählte Web-Benachrichtigungen können an diese Browser zugestellt werden.`
                            : `${pushSettingsQuery.data.webPush.activeBrowsers} active browser subscription${pushSettingsQuery.data.webPush.activeBrowsers === 1 ? "" : "s"} detected. Selected Web Notifications can be delivered to these browsers.`
                          : pt("No active browser subscription is detected yet. Integrate @pixlpush/web, serve /pixlpush-sw.js from the website root, and call requestPushPermission() from a user click before sending.")}
                </Alert>
              )}
            </Box>

            <Divider sx={{ my: 3 }} />
            <Box className={disabled ? "push-disabled-section" : ""}>
              <PushHeading
                number="3"
                color="#1eac5f"
                title={pt("Delivery schedule")}
                disabled={disabled}
              />
              <RadioGroup
                value={delivery}
                onChange={(event) => { trackNamedWebsiteEvent('push_delivery_schedule_changed', { schedule_type: event.target.value }); setDelivery(event.target.value); }}
              >
                <FormControlLabel
                  disabled={disabled}
                  value="immediately"
                  control={<Radio />}
                  label={pt("Immediately")}
                />
                <FormControlLabel
                  disabled={disabled}
                  value="specific"
                  control={<Radio />}
                  label={pt("Specific date")}
                />
              </RadioGroup>
              {delivery === "specific" && (
                <Box className="push-schedule-card">
                  <RadioGroup
                    row
                    value={timezone}
                    onChange={(event) => { trackNamedWebsiteEvent('push_schedule_timezone_changed', { timezone: event.target.value }); setTimezone(event.target.value); }}
                  >
                    <FormControlLabel
                      disabled={disabled}
                      value="global"
                      control={<Radio />}
                      label={pt("Global time (UTC+1)")}
                    />
                    <FormControlLabel
                      disabled={disabled}
                      value="user"
                      control={<Radio />}
                      label={pt("User time zone")}
                    />
                  </RadioGroup>
                  <Grid container spacing={1.5}>
                    <Grid item xs={12} sm={7}>
                      <TextField
                        fullWidth
                        type="date"
                        label={pt("Select date")}
                        value={scheduledDate}
                        onChange={(event) => { trackNamedWebsiteEvent('push_schedule_date_changed', { has_value: Boolean(event.target.value) }); setScheduledDate(event.target.value); }}
                        InputLabelProps={{ shrink: true }}
                        disabled={disabled}
                      />
                    </Grid>
                    <Grid item xs={12} sm={5}>
                      <TextField
                        fullWidth
                        type="time"
                        label={pt("Time")}
                        value={scheduledTime}
                        onChange={(event) => { trackNamedWebsiteEvent('push_schedule_time_changed', { has_value: Boolean(event.target.value) }); setScheduledTime(event.target.value); }}
                        InputLabelProps={{ shrink: true }}
                        disabled={disabled}
                      />
                    </Grid>
                  </Grid>
                </Box>
              )}
            </Box>

            <Divider sx={{ my: 3 }} />
            <Stack
              direction={{ xs: "column", sm: "row" }}
              gap={1.2}
              className="push-action-row"
            >
              {!isTemplate && (
                <Button
                  variant="contained"
                  startIcon={<SendRounded />}
                  disabled={saveMutation.isPending}
                  onClick={() => action("send")}
                >
                  {saveMutation.isPending ? pt("Sending…") : pt("Send notification")}
                </Button>
              )}
              <Button
                variant={isTemplate || editingDraft ? "contained" : "outlined"}
                startIcon={<SaveRounded />}
                disabled={saveMutation.isPending}
                onClick={() => action(editingDraft ? "drafts" : "templates")}
              >
                {editingTemplate
                  ? pt("Save changes")
                  : editingDraft
                    ? pt("Update draft")
                    : pt("Save reusable notification")}
              </Button>
              {editingDraft && (
                <Button
                  variant="outlined"
                  startIcon={<SaveRounded />}
                  disabled={saveMutation.isPending}
                  onClick={() => action("templates")}
                >
                  {pt("Save reusable notification")}
                </Button>
              )}
              {!editingTemplate && !editingDraft && (
                <Button
                  variant="outlined"
                  startIcon={<SaveRounded />}
                  disabled={saveMutation.isPending}
                  onClick={() => action("drafts")}
                >
                  {pt("Save as draft")}
                </Button>
              )}
            </Stack>
            {notice && (
              <Typography className="push-form-notice">{notice}</Typography>
            )}
          </Card>
        </Grid>
        <Grid item xs={12} lg={5}>
          <Box className="push-preview-panel">
            <Stack
              className="push-preview-header"
              direction="row"
              justifyContent="space-between"
              alignItems="center"
            >
              <Box>
                <Typography className="push-preview-title" variant="h3">
                  {pt("Live preview")}
                </Typography>
                <Tabs
                  className="push-preview-tabs"
                  value={previewChannel}
                  onChange={(_, value: PushDeliveryChannel) => {
                    trackNamedWebsiteEvent('push_preview_channel_changed', { channel: value });
                    setPreviewChannel(value);
                  }}
                  aria-label={pt("Notification preview")}
                  sx={{ minHeight: 34, mt: 0.5 }}
                >
                  <Tab value="mobile" label={pt("App preview")} />
                  <Tab value="web" label={pt("Web preview")} />
                </Tabs>
              </Box>
              <Button
                className="push-preview-test-button"
                onClick={() => {
                  trackNamedWebsiteEvent('push_test_dialog_opened', { source: 'preview' });
                  setTestOpen(true);
                }}
                startIcon={<NotificationsActiveRounded />}
              >
                {pt("Test notification")}
              </Button>
            </Stack>
            {previewChannel === "web" ? (
              <WebNotificationPreview
                title={activeTranslation.title || pt("Your notification title")}
                body={activeTranslation.body || pt("Your notification message will appear here.")}
              />
            ) : <Box className="ios-device">
              <i className="ios-btn ios-btn-action" />
              <i className="ios-btn ios-btn-vol-up" />
              <i className="ios-btn ios-btn-vol-down" />
              <i className="ios-btn ios-btn-power" />
              <Box className="ios-screen">
                <Box className="ios-island" />
                <Box className="ios-status">
                  <span className="ios-carrier">9:41</span>
                  <Box className="ios-status-icons">
                    <SignalCellularAltRounded />
                    <WifiRounded />
                    <span className="ios-battery">
                      <i />
                    </span>
                  </Box>
                </Box>
                <Box className="ios-lock-icon">
                  <svg viewBox="0 0 24 24" width="14" height="14">
                    <path
                      fill="currentColor"
                      d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5Zm-3 8V7a3 3 0 1 1 6 0v3H9Z"
                    />
                  </svg>
                </Box>
                <Box className="ios-date">{german ? "Dienstag, 30. September" : "Tuesday, September 30"}</Box>
                <Box className="ios-time">9:41</Box>
                <Box className="ios-stack">
                  <Box className="ios-notif">
                    <Box className="ios-app-icon">
                      <Image src="/assets/site-icon.webp" alt="PixlPush" width={24} height={36} />
                    </Box>
                    <Box className="ios-notif-body">
                      <Box className="ios-notif-head">
                        <b>{activeTranslation.title || pt("Your notification title")}</b>
                        <span>{pt("now")}</span>
                      </Box>
                      <p>
                        {activeTranslation.body ||
                          pt("Your notification message will appear here")}
                      </p>
                    </Box>
                  </Box>
                </Box>
                <Box className="ios-lock-controls">
                  <Box className="ios-lock-control">
                    <FlashlightOnRounded />
                  </Box>
                  <Box className="ios-lock-control">
                    <CameraAltRounded />
                  </Box>
                </Box>
                <Box className="ios-home-indicator" />
              </Box>
            </Box>}
          </Box>
        </Grid>
      </Grid>

      <Dialog
        open={testOpen}
        onClose={() => {
          trackNamedWebsiteEvent('push_test_dialog_cancelled', { source: 'dialog' });
          setTestOpen(false);
        }}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>
          {pt("Send test notification")}
          <IconButton
            onClick={() => {
              trackNamedWebsiteEvent('push_test_dialog_cancelled', { source: 'close_button' });
              setTestOpen(false);
            }}
            sx={{ position: "absolute", right: 8, top: 8 }}
          >
            <CloseRounded />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mb: 1 }}>
            {pt("The backend sends the test to an end user with an active push subscription.")}
          </Typography>
          <Stack gap={2} sx={{ pt: 1 }}>
            <TextField
              label={pt("End-user ID")}
              placeholder="customer_123"
              value={testUserId}
              onChange={(event) => setTestUserId(event.target.value)}
              onBlur={() => trackNamedWebsiteEvent('push_test_recipient_completed', { has_value: Boolean(testUserId.trim()) })}
              fullWidth
            />
            <TextField
              label={pt("Title")}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              onBlur={() => trackNamedWebsiteEvent('push_test_title_completed', { has_value: Boolean(title.trim()) })}
              fullWidth
            />
            <TextField
              label={pt("Message")}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              onBlur={() => trackNamedWebsiteEvent('push_test_message_completed', { has_value: Boolean(message.trim()) })}
              multiline
              minRows={3}
              fullWidth
            />
            <TextField
              fullWidth
              select
              label={pt("Deep link")}
              value={deepLink}
              onChange={(event) => {
                trackNamedWebsiteEvent('push_test_deep_link_selected', { has_deep_link: Boolean(event.target.value) });
                setDeepLink(event.target.value);
              }}
              InputLabelProps={{ shrink: true }}
              SelectProps={{
                displayEmpty: true,
                renderValue: (value) =>
                  typeof value === "string" && value ? (
                    value
                  ) : (
                    <Typography color="text.secondary">
                      {pt("Select a deeplink...")}
                    </Typography>
                  ),
              }}
            >
              <MenuItem value="">{pt("Select a deeplink...")}</MenuItem>
              {deepLinks.map((item) => (
                <MenuItem
                  key={`test-${item.id}`}
                  value={item.url}
                  sx={{ pr: 1 }}
                >
                  <Box
                    sx={{
                      flex: 1,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {item.url}
                  </Box>
                  <IconButton
                    size="small"
                    color="error"
                    aria-label={`${pt("Delete")} ${item.url}`}
                    onMouseDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.stopPropagation();
                      deleteDeepLink(item);
                    }}
                    sx={{ ml: 1 }}
                  >
                    <DeleteOutlineRounded fontSize="small" />
                  </IconButton>
                </MenuItem>
              ))}
              <Divider />
              <MenuItem
                component="div"
                disableRipple
                onClick={(event) => {
                  event.stopPropagation();
                  trackNamedWebsiteEvent('push_deep_link_dialog_opened', { source: 'test_dialog' });
                  setDeepLinkDialogOpen(true);
                }}
                sx={{
                  color: "primary.main",
                  fontWeight: 500,
                  justifyContent: "center",
                }}
              >
                {pt("Create deeplink")}
              </MenuItem>
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => {
            trackNamedWebsiteEvent('push_test_dialog_cancelled', { source: 'cancel_button' });
            setTestOpen(false);
          }}>{german ? "Abbrechen" : "Cancel"}</Button>
          <Button
            variant="contained"
            disabled={testMutation.isPending}
            onClick={() => {
              setError("");
              trackNamedWebsiteEvent('push_test_notification_clicked', { channel: selectedChannels.join('_') || 'none' });
              trackEditorAction('push', 'send_test_notification', 'started', { channel: selectedChannels.join('_') || 'none' });
              testMutation.mutate();
            }}
          >
            {testMutation.isPending ? pt("Sending…") : pt("Send test")}
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={deepLinkDialogOpen}
        onClose={() => {
          trackNamedWebsiteEvent('push_deep_link_dialog_cancelled', { source: 'dialog' });
          setDeepLinkDialogOpen(false);
          setNewDeepLink("");
        }}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>
          {pt("Create deeplink")}
          <IconButton
            onClick={() => {
              trackNamedWebsiteEvent('push_deep_link_dialog_cancelled', { source: 'close_button' });
              setDeepLinkDialogOpen(false);
              setNewDeepLink("");
            }}
            sx={{ position: "absolute", right: 8, top: 8 }}
          >
            <CloseRounded />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            fullWidth
            label={pt("Deep link URL")}
            placeholder="myapp://screen"
            value={newDeepLink}
            onChange={(event) => setNewDeepLink(event.target.value)}
            onBlur={() => trackNamedWebsiteEvent('push_deep_link_completed', { has_value: Boolean(newDeepLink.trim()) })}
            onKeyDown={(event) => {
              if (event.key === "Enter") saveDeepLink();
            }}
            helperText={pt("Enter the URL users should open from this notification.")}
            sx={{ mt: 1 }}
          />
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() => {
              trackNamedWebsiteEvent('push_deep_link_dialog_cancelled', { source: 'cancel_button' });
              setDeepLinkDialogOpen(false);
              setNewDeepLink("");
            }}
          >
            {german ? "Abbrechen" : "Cancel"}
          </Button>
          <Button
            variant="contained"
            onClick={saveDeepLink}
            disabled={!newDeepLink.trim()}
          >
            {pt("Save deeplink")}
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={languageOpen}
        onClose={() => {
          trackNamedWebsiteEvent('push_language_dialog_cancelled', { source: 'dialog' });
          setLanguageOpen(false);
        }}
        maxWidth="md"
        fullWidth
        className="push-language-dialog"
      >
        <DialogTitle>
          {pt("Add languages")}
          <IconButton
            onClick={() => {
              trackNamedWebsiteEvent('push_language_dialog_cancelled', { source: 'close_button' });
              setLanguageOpen(false);
            }}
            sx={{ position: "absolute", right: 8, top: 8 }}
          >
            <CloseRounded />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          <Typography color="text.secondary" fontSize="var(--fs-13)" sx={{ mb: 2 }}>
            {pt("English is the default language. Add translations for the languages your audience uses.")}
          </Typography>
          <Grid container spacing={1}>
            {languages.map((language) => (
              <Grid item xs={12} sm={6} md={4} key={language}>
                <Card variant="outlined" className="push-language-option" sx={{ p: 0.5 }}>
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={selectedLanguages.includes(language)}
                        onChange={() => toggleLanguage(language)}
                        disabled={language === "English"}
                      />
                    }
                    label={pl(language)}
                  />
                </Card>
              </Grid>
            ))}
          </Grid>
        </DialogContent>
        <DialogActions className="push-language-dialog-actions">
          <Button onClick={() => {
            trackNamedWebsiteEvent('push_language_dialog_cancelled', { source: 'cancel_button' });
            setLanguageOpen(false);
          }}>{german ? "Abbrechen" : "Cancel"}</Button>
          <Button variant="contained" onClick={() => {
            trackNamedWebsiteEvent('push_language_dialog_confirmed', { language_count: selectedLanguages.length });
            setLanguageOpen(false);
          }}>
            {pt("Select languages")}
          </Button>
        </DialogActions>
      </Dialog>
      <DeleteConfirmDialog
        open={Boolean(deepLinkDeleteTarget)}
        onClose={() => {
          trackNamedWebsiteEvent('push_deep_link_delete_cancelled');
          setDeepLinkDeleteTarget(null);
        }}
        loading={deepLinkDeleteMutation.isPending}
        onConfirm={() => {
          if (deepLinkDeleteTarget) {
            setError("");
            deepLinkDeleteMutation.mutate(deepLinkDeleteTarget.id);
          }
        }}
        title={pt("Are you sure you want to delete this deeplink?")}
        description={pt("This deeplink will be removed from the project and cannot be used in future notifications.")}
      />
      <Toast message={toast?.message ?? null} severity={toast?.severity} onClose={() => setToast(null)} />
    </Stack>
  );
}

function PushHeading({
  number,
  color,
  title,
  disabled,
}: {
  number: string;
  color: string;
  title: string;
  disabled?: boolean;
}) {
  const { language } = useTranslation();
  const german = language === "de";
  return (
    <Stack
      direction="row"
      alignItems="center"
      gap={1}
      sx={{ mb: 1.5, opacity: disabled ? 0.5 : 1 }}
    >
      <Box className="push-number-badge" sx={{ bgcolor: color }}>
        {number}
      </Box>
      <Typography fontSize="var(--fs-20)" fontWeight={600}>
        {title}
      </Typography>
      {disabled && (
        <Typography fontSize="var(--fs-12)" color="text.secondary">
          ({pushText("disabled for reusable notifications", german)})
        </Typography>
      )}
    </Stack>
  );
}
function WebNotificationPreview({ title, body }: { title: string; body: string }) {
  const { language } = useTranslation();
  const german = language === "de";
  const pt = (value: string) => pushText(value, german);
  return (
    <Box className="macbook-preview" aria-label={pt("Web notification preview")}>
      <Box className="macbook-screen">
        <Box className="macbook-camera" />
        <Box className="browser-toolbar">
          <Stack direction="row" gap={0.55} className="browser-window-dots">
            <i />
            <i />
            <i />
          </Stack>
          <Box className="browser-address">pixlpush.com</Box>
          <LanguageRounded className="browser-toolbar-icon" />
        </Box>
        <Box className="pixlpush-site">
          <Stack direction="row" alignItems="center" justifyContent="space-between" className="pixlpush-site-nav">
            <Stack direction="row" alignItems="center" gap={0.7}>
              <Image src="/assets/site-icon.webp" alt="PixlPush" width={22} height={22} />
              <Typography fontWeight={700} fontSize="var(--fs-12)">PixlPush</Typography>
            </Stack>
            <Stack direction="row" gap={1.2} className="pixlpush-site-links">
              <span>{pt("Overview")}</span>
              <span>{pt("Analytics")}</span>
              <span>{pt("Account")}</span>
            </Stack>
          </Stack>
          <Box className="pixlpush-site-content">
            <Typography className="pixlpush-site-eyebrow">{pt("GROWTH CONCIERGE")}</Typography>
            <Typography className="pixlpush-site-heading">{pt("Build better customer journeys.")}</Typography>
            <Typography className="pixlpush-site-copy">{pt("Create engaging experiences with PixlPush.")}</Typography>
            <Box className="pixlpush-site-card-row"><i /><i /><i /></Box>
          </Box>
          <Box className="web-browser-notification">
            <Stack direction="row" gap={1} alignItems="flex-start">
              <Box className="web-browser-notification-icon">
                <Image src="/assets/site-icon.webp" alt="PixlPush" width={12} height={12} />
              </Box>
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Stack direction="row" justifyContent="space-between" gap={1}>
                  <Typography fontSize="7px" fontWeight={700} noWrap>PixlPush</Typography>
                  <Typography fontSize="6px" color="text.secondary">{pt("now")}</Typography>
                </Stack>
                <Typography className="web-browser-notification-title" fontSize="var(--fs-12)" fontWeight={700} sx={{ mt: 0.35 }}>{title}</Typography>
                <Typography fontSize="var(--fs-11)" color="text.secondary" className="web-browser-notification-body">{body}</Typography>
              </Box>
            </Stack>
          </Box>
        </Box>
      </Box>
      <Box className="macbook-base"><Box className="macbook-base-notch" /></Box>
    </Box>
  );
}

function PlatformCard({
  icon,
  title,
  subtitle,
  checked,
  onChange,
  disabled,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled: boolean;
}) {
  const { language } = useTranslation();
  const german = language === "de";
  return (
    <Card className="push-platform-card" variant="outlined">
      <Stack direction="row" alignItems="center" gap={1.2}>
        <Box className="push-platform-icon">{icon}</Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography fontWeight={600} fontSize="var(--fs-13)">
            {title}
          </Typography>
          <Typography color="text.secondary" fontSize="var(--fs-12)">
            {subtitle}
          </Typography>
        </Box>
        <Switch
          checked={checked}
          disabled={disabled}
          inputProps={{ "aria-label": `${german ? (checked ? "Deaktivieren" : "Aktivieren") : (checked ? "Disable" : "Enable")} ${title}` }}
          onChange={(event) => onChange(event.target.checked)}
        />
      </Stack>
    </Card>
  );
}
